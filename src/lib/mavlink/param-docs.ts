import raw from "@/lib/mavlink/param-docs.json"
import { classifyVehicle } from "@/lib/mavlink/vehicle"

type RawDoc = {
  d: string
  n?: string
  r?: string
  u?: string
  v?: string
}

type RawPack = {
  copter: Record<string, RawDoc>
  plane: Record<string, RawDoc>
}

export type ParamDoc = {
  displayName: string
  description: string
  range?: string
  units?: string
  values?: string
}

export type ParamValueOption = {
  value: number
  label: string
}

const pack = raw as RawPack
let mavType: number | null = null

export function setParamDocVehicle(nextType: number | null): void {
  mavType = nextType
}

function prefersPlaneDocs(): boolean {
  const vehicleClass = classifyVehicle(mavType).class
  return vehicleClass === "plane" || vehicleClass === "vtol"
}

function rawDoc(name: string): RawDoc | undefined {
  if (prefersPlaneDocs()) return pack.plane[name] ?? pack.copter[name]
  return pack.copter[name] ?? pack.plane[name]
}

export function getParamDoc(name: string): ParamDoc | undefined {
  const item = rawDoc(name)
  if (!item) return undefined
  return {
    displayName: item.n ?? name,
    description: item.d,
    range: item.r,
    units: item.u,
    values: item.v,
  }
}

export function paramDocNames(): string[] {
  return Object.keys(prefersPlaneDocs() ? { ...pack.copter, ...pack.plane } : pack.copter)
}

export function parseParamValues(raw?: string): ParamValueOption[] {
  if (!raw) return []
  const options: ParamValueOption[] = []
  for (const part of raw.split(",")) {
    const trimmed = part.trim()
    const colon = trimmed.indexOf(":")
    if (colon < 1) continue
    const value = Number(trimmed.slice(0, colon).trim())
    const label = trimmed.slice(colon + 1).trim()
    if (!Number.isFinite(value) || !label) continue
    options.push({ value, label })
  }
  return options
}

export function matchParamOption(
  value: number,
  options: ParamValueOption[]
): ParamValueOption | undefined {
  return options.find((option) => Math.abs(option.value - value) < 1e-6)
}

export function formatParamOption(
  value: number,
  options: ParamValueOption[],
  formatValue: (value: number) => string
): string {
  const match = matchParamOption(value, options)
  if (!match) return formatValue(value)
  return `${formatValue(match.value)}: ${match.label}`
}

export function paramDocMatches(name: string, query: string): boolean {
  if (!query) return true
  const doc = getParamDoc(name)
  if (!doc) return false
  return (
    doc.displayName.toLowerCase().includes(query) ||
    doc.description.toLowerCase().includes(query) ||
    (doc.values?.toLowerCase().includes(query) ?? false)
  )
}
