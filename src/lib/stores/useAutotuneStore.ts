"use client"

import { create } from "zustand"
import {
  advanceAxisProgress,
  enabledAxesFromMask,
  isAutotuneFlightMode,
  isAutotuneStatusText,
  parseAutotuneText,
  snapshotRatePids,
  type AutotuneAxis,
  type AutotuneLogEntry,
  type AutotuneStatus,
  type AxisProgress,
  type PidSnapshot,
} from "@/lib/mavlink/autotune"
import type { VehicleParam } from "@/lib/mavlink/params"

const MAX_LOGS = 200

const emptyProgress = (): AxisProgress => ({ roll: 0, pitch: 0, yaw: 0 })

type AutotuneState = {
  status: AutotuneStatus
  logs: AutotuneLogEntry[]
  axisProgress: AxisProgress
  currentAxis: AutotuneAxis | null
  enabledAxes: AutotuneAxis[]
  before: PidSnapshot
  after: PidSnapshot
  previousMode: number | null
  writing: boolean
  logSeq: number
  appendLog: (severity: number, text: string) => void
  begin: (input: {
    before: PidSnapshot
    previousMode: number | null
    enabledAxes: AutotuneAxis[]
  }) => void
  captureAfter: (params: Record<string, VehicleParam>) => void
  ingestStatusText: (severity: number, text: string) => void
  syncFromTelemetry: (input: {
    flightMode: string
    armed: boolean
    onGround: boolean
  }) => void
  setWriting: (writing: boolean) => void
  markCancelled: (reason?: string) => void
  reset: () => void
}

function appendEntry(
  logs: AutotuneLogEntry[],
  id: number,
  severity: number,
  text: string
): AutotuneLogEntry[] {
  return [...logs, { id, at: Date.now(), severity, text }].slice(-MAX_LOGS)
}

export const useAutotuneStore = create<AutotuneState>((set, get) => ({
  status: "idle",
  logs: [],
  axisProgress: emptyProgress(),
  currentAxis: null,
  enabledAxes: ["roll", "pitch", "yaw"],
  before: {},
  after: {},
  previousMode: null,
  writing: false,
  logSeq: 0,

  appendLog: (severity, text) =>
    set((state) => ({
      logSeq: state.logSeq + 1,
      logs: appendEntry(state.logs, state.logSeq + 1, severity, text),
    })),

  begin: ({ before, previousMode, enabledAxes }) =>
    set((state) => ({
      status: "preparing",
      before,
      after: {},
      previousMode,
      enabledAxes,
      currentAxis: null,
      axisProgress: emptyProgress(),
      writing: false,
      logSeq: state.logSeq + 1,
      logs: appendEntry(
        state.logs,
        state.logSeq + 1,
        6,
        "PID-Snapshot gespeichert. Wechsle in AUTOTUNE — der Tune startet nach dem Abheben."
      ),
    })),

  captureAfter: (params) => {
    const after = snapshotRatePids(params)
    if (Object.keys(after).length === 0) return
    set({ after })
  },

  ingestStatusText: (severity, text) => {
    const related = isAutotuneStatusText(text)
    const { status } = get()
    const active = status === "preparing" || status === "running"
    if (!related && !active) return

    set((state) => ({
      logSeq: state.logSeq + 1,
      logs: appendEntry(state.logs, state.logSeq + 1, severity, text),
    }))

    if (!related) return
    const event = parseAutotuneText(text)
    const current = get()

    if (event.kind === "started" && (current.status === "preparing" || current.status === "idle")) {
      set({ status: "running" })
      return
    }
    if (event.kind === "success" && (current.status === "running" || current.status === "preparing")) {
      const axisProgress = { ...current.axisProgress }
      for (const axis of current.enabledAxes) axisProgress[axis] = 100
      set({ status: "complete", axisProgress, currentAxis: null })
      return
    }
    if (event.kind === "failed" && (current.status === "running" || current.status === "preparing")) {
      set({ status: "failed" })
      return
    }
    if (event.kind === "cancelled" && (current.status === "running" || current.status === "preparing")) {
      set({ status: "cancelled" })
      return
    }
    if (event.kind === "axis" && (current.status === "preparing" || current.status === "running")) {
      const axisProgress = { ...current.axisProgress }
      if (current.currentAxis && current.currentAxis !== event.axis) {
        axisProgress[current.currentAxis] = 100
      }
      axisProgress[event.axis] = advanceAxisProgress(
        axisProgress[event.axis],
        event.progress
      )
      set({
        status: current.status === "preparing" ? "running" : current.status,
        currentAxis: event.axis,
        axisProgress,
      })
    }
  },

  syncFromTelemetry: ({ flightMode, armed, onGround }) => {
    const { status } = get()
    if (status !== "preparing" && status !== "running") return
    const inTune = isAutotuneFlightMode(flightMode)

    if (status === "preparing" && inTune && armed && !onGround) {
      set((state) => ({
        status: "running",
        logSeq: state.logSeq + 1,
        logs: appendEntry(
          state.logs,
          state.logSeq + 1,
          6,
          "Copter in der Luft — Autotune läuft."
        ),
      }))
      return
    }

    if (status === "running" && !inTune) {
      set((state) => ({
        status: "cancelled",
        logSeq: state.logSeq + 1,
        logs: appendEntry(
          state.logs,
          state.logSeq + 1,
          4,
          `Flugmodus ${flightMode} — Autotune abgebrochen.`
        ),
      }))
    }
  },

  setWriting: (writing) => set({ writing }),

  markCancelled: (reason) =>
    set((state) => {
      if (state.status !== "preparing" && state.status !== "running") {
        return reason
          ? {
              logSeq: state.logSeq + 1,
              logs: appendEntry(state.logs, state.logSeq + 1, 4, reason),
            }
          : state
      }
      return {
        status: "cancelled" as const,
        logSeq: state.logSeq + 1,
        logs: appendEntry(
          state.logs,
          state.logSeq + 1,
          4,
          reason ?? "Autotune abgebrochen."
        ),
      }
    }),

  reset: () =>
    set({
      status: "idle",
      logs: [],
      axisProgress: emptyProgress(),
      currentAxis: null,
      enabledAxes: ["roll", "pitch", "yaw"],
      before: {},
      after: {},
      previousMode: null,
      writing: false,
    }),
}))

export function axesFromParamStore(params: Record<string, VehicleParam>): AutotuneAxis[] {
  return enabledAxesFromMask(params.AUTOTUNE_AXES?.value ?? null)
}
