"use client"

import { create } from "zustand"
import { paramDocMatches } from "@/lib/mavlink/param-docs"
import {
  paramGroup,
  paramSecondToken,
  sameParamValue,
  type VehicleParam,
} from "@/lib/mavlink/params"

export type ParamChange = {
  name: string
  type: number
  oldValue: number
  newValue: number
}

type ParamState = {
  status: "idle" | "loading" | "ready"
  params: Record<string, VehicleParam>
  drafts: Record<string, number>
  expectedCount: number
  search: string
  onlyChanged: boolean
  setSearch: (search: string) => void
  setOnlyChanged: (onlyChanged: boolean) => void
  setDraft: (name: string, value: number) => void
  clearDrafts: () => void
  acceptWritten: (names: string[]) => void
  pendingChanges: () => ParamChange[]
  startDownload: () => void
  reset: () => void
  applyValue: (incoming: {
    name: string
    value: number
    type: number
    count: number
    index: number
  }) => void
  missingIndices: () => number[]
}

export const useParamStore = create<ParamState>((set, get) => ({
  status: "idle",
  params: {},
  drafts: {},
  expectedCount: 0,
  search: "",
  onlyChanged: false,

  setSearch: (search) => set({ search }),
  setOnlyChanged: (onlyChanged) => set({ onlyChanged }),

  setDraft: (name, value) =>
    set((state) => {
      const current = state.params[name]
      if (!current) return state
      if (sameParamValue(current.value, value)) {
        if (state.drafts[name] == null) return state
        const drafts = { ...state.drafts }
        delete drafts[name]
        return { drafts }
      }
      return { drafts: { ...state.drafts, [name]: value } }
    }),

  clearDrafts: () => set({ drafts: {} }),

  acceptWritten: (names) =>
    set((state) => {
      if (!names.length) return state
      const params = { ...state.params }
      const drafts = { ...state.drafts }
      for (const name of names) {
        const draft = drafts[name]
        const current = params[name]
        if (current && draft != null) {
          params[name] = { ...current, value: draft }
        }
        delete drafts[name]
      }
      return { params, drafts }
    }),

  pendingChanges: () => {
    const { params, drafts } = get()
    return Object.entries(drafts)
      .flatMap(([name, newValue]) => {
        const param = params[name]
        if (!param || sameParamValue(param.value, newValue)) return []
        return [{ name, type: param.type, oldValue: param.value, newValue }]
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  },

  startDownload: () =>
    set({
      status: "loading",
      params: {},
      drafts: {},
      expectedCount: 0,
    }),

  reset: () =>
    set({
      status: "idle",
      params: {},
      drafts: {},
      expectedCount: 0,
      search: "",
      onlyChanged: false,
    }),

  applyValue: (incoming) => {
    if (!incoming.name) return
    set((state) => {
      const previous = state.params[incoming.name]
      const index = incoming.index === 65535 ? (previous?.index ?? -1) : incoming.index
      const next: VehicleParam = {
        name: incoming.name,
        value: incoming.value,
        type: incoming.type,
        index,
        original: previous?.original ?? incoming.value,
      }
      const params = { ...state.params, [incoming.name]: next }
      const expectedCount =
        incoming.count > 0 ? incoming.count : state.expectedCount
      const loaded = Object.keys(params).length
      const draft = state.drafts[incoming.name]
      const drafts =
        draft != null && sameParamValue(draft, incoming.value)
          ? Object.fromEntries(
              Object.entries(state.drafts).filter(([name]) => name !== incoming.name)
            )
          : state.drafts
      return {
        params,
        drafts,
        expectedCount,
        status:
          expectedCount > 0 && loaded >= expectedCount ? "ready" : state.status,
      }
    })
  },

  missingIndices: () => {
    const { params, expectedCount } = get()
    if (expectedCount <= 0) return []
    const seen = new Set(
      Object.values(params)
        .map((param) => param.index)
        .filter((index) => index >= 0)
    )
    const missing: number[] = []
    for (let i = 0; i < expectedCount; i += 1) {
      if (!seen.has(i)) missing.push(i)
    }
    return missing
  },
}))

export type ParamTreeChild =
  | {
      type: "group"
      id: string
      label: string
      count: number
      children: ParamTreeChild[]
    }
  | { type: "param"; param: VehicleParam }

function childName(child: ParamTreeChild): string {
  return child.type === "group" ? child.label : child.param.name
}

function childCount(child: ParamTreeChild): number {
  if (child.type === "param") return 1
  return child.count
}

function sortChildren(children: ParamTreeChild[]): ParamTreeChild[] {
  return [...children].sort((a, b) => childName(a).localeCompare(childName(b)))
}

function buildGroupChildren(group: string, items: VehicleParam[]): ParamTreeChild[] {
  const secondCounts = new Map<string, number>()
  for (const param of items) {
    const second = paramSecondToken(param.name, group)
    if (second) secondCounts.set(second, (secondCounts.get(second) ?? 0) + 1)
  }
  const subgroupNames = new Set(
    [...secondCounts.entries()]
      .filter(([, count]) => count >= 2)
      .map(([name]) => name)
  )
  const leaves: VehicleParam[] = []
  const subMap = new Map<string, VehicleParam[]>()
  for (const param of items) {
    const second = paramSecondToken(param.name, group)
    if (second && subgroupNames.has(second)) {
      const list = subMap.get(second) ?? []
      list.push(param)
      subMap.set(second, list)
    } else {
      leaves.push(param)
    }
  }
  return sortChildren([
    ...[...subMap.entries()].map(([second, subItems]) => {
      const children = sortChildren(
        subItems
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((param) => ({ type: "param" as const, param }))
      )
      return {
        type: "group" as const,
        id: `${group}_${second}`,
        label: `${group}_${second}`,
        count: children.length,
        children,
      }
    }),
    ...leaves.map((param) => ({ type: "param" as const, param })),
  ])
}

export function groupedParams(
  params: Record<string, VehicleParam>,
  search: string,
  onlyChanged: boolean,
  drafts: Record<string, number> = {}
): ParamTreeChild[] {
  const query = search.trim().toLowerCase()
  const items = Object.values(params).filter((param) => {
    const pending = drafts[param.name]
    if (
      onlyChanged &&
      param.value === param.original &&
      pending == null
    ) {
      return false
    }
    if (!query) return true
    return (
      param.name.toLowerCase().includes(query) || paramDocMatches(param.name, query)
    )
  })
  const groups = new Map<string, VehicleParam[]>()
  for (const param of items) {
    const group = paramGroup(param.name)
    const list = groups.get(group) ?? []
    list.push(param)
    groups.set(group, list)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, groupItems]) => {
      const children = buildGroupChildren(group, groupItems)
      return {
        type: "group" as const,
        id: group,
        label: group,
        count: children.reduce((sum, child) => sum + childCount(child), 0),
        children,
      }
    })
}
