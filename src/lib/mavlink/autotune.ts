import { classifyVehicle, type VehicleClass } from "@/lib/mavlink/vehicle"
import type { VehicleParam } from "@/lib/mavlink/params"

export const AUTOTUNE_STATUSES = [
  "idle",
  "preparing",
  "running",
  "complete",
  "failed",
  "cancelled",
] as const

export type AutotuneStatus = (typeof AUTOTUNE_STATUSES)[number]

export type AutotuneAxis = "roll" | "pitch" | "yaw"

export type AxisProgress = Record<AutotuneAxis, number>

export type PidSnapshot = Record<string, number>

export type AutotuneLogEntry = {
  id: number
  at: number
  severity: number
  text: string
}

export type AutotuneEvent =
  | { kind: "started" }
  | { kind: "success" }
  | { kind: "failed" }
  | { kind: "cancelled" }
  | { kind: "axis"; axis: AutotuneAxis; progress: number | null }
  | { kind: "info" }

export const ATC_RAT_AXES = ["RLL", "PIT", "YAW"] as const
export const ATC_RAT_GAINS = ["P", "I", "D", "FF"] as const

export const ATC_RAT_PARAM_NAMES: readonly string[] = ATC_RAT_AXES.flatMap((axis) =>
  ATC_RAT_GAINS.map((gain) => `ATC_RAT_${axis}_${gain}`)
)

const AXIS_FROM_TOKEN: Record<string, AutotuneAxis> = {
  RLL: "roll",
  ROLL: "roll",
  PIT: "pitch",
  PITCH: "pitch",
  YAW: "yaw",
  YAWD: "yaw",
}

const UNSAFE_FLIGHT_MODES = new Set([
  "AUTO",
  "RTL",
  "LAND",
  "BRAKE",
  "SMART_RTL",
  "AUTO_RTL",
  "FOLLOW",
  "THROW",
  "FLIP",
  "CIRCLE",
  "ZIGZAG",
])

const PREFERRED_FLIGHT_MODES = new Set([
  "STABILIZE",
  "ALT_HOLD",
  "LOITER",
  "POSHOLD",
  "QSTABILIZE",
  "QHOVER",
  "QLOITER",
])

export function isAutotuneFlightMode(flightMode: string): boolean {
  return flightMode === "AUTOTUNE" || flightMode === "QAUTOTUNE"
}

export function autotuneSupportedFor(mavType: number | null): boolean {
  const vehicleClass = classifyVehicle(mavType).class
  return vehicleClass === "copter" || vehicleClass === "vtol"
}

export function autotuneModeFor(mavType: number | null): number | null {
  const vehicleClass = classifyVehicle(mavType).class
  if (vehicleClass === "copter") return 15
  if (vehicleClass === "vtol") return 22
  if (vehicleClass === "plane") return 8
  return null
}

export function inferOnGround(
  landedState: number | null,
  armed: boolean,
  altitude: number | null
): boolean {
  // MAV_LANDED_STATE: 1 = ON_GROUND, 2 = IN_AIR, 3 = TAKEOFF, 4 = LANDING
  if (landedState === 1) return true
  if (landedState === 2 || landedState === 3 || landedState === 4) return false
  return !armed && (altitude == null || altitude < 2)
}

export function enabledAxesFromMask(mask: number | null): AutotuneAxis[] {
  const bits = mask == null || mask <= 0 ? 7 : mask
  const axes: AutotuneAxis[] = []
  if (bits & 1) axes.push("roll")
  if (bits & 2) axes.push("pitch")
  if (bits & 4) axes.push("yaw")
  return axes.length > 0 ? axes : ["roll", "pitch", "yaw"]
}

export function snapshotRatePids(
  params: Record<string, VehicleParam>
): PidSnapshot {
  const snapshot: PidSnapshot = {}
  for (const name of ATC_RAT_PARAM_NAMES) {
    const value = params[name]?.value
    if (value != null && Number.isFinite(value)) snapshot[name] = value
  }
  return snapshot
}

export function isAutotuneStatusText(text: string): boolean {
  return /autotune/i.test(text)
}

export function parseAutotuneText(text: string): AutotuneEvent {
  const lower = text.toLowerCase()
  if (/success|saved (gains|pids)/i.test(text)) return { kind: "success" }
  if (/fail/i.test(text)) return { kind: "failed" }
  if (/abort|cancel|stopped|unchanged|pilot override/i.test(text)) {
    return { kind: "cancelled" }
  }
  if (/\bstart(ed)?\b/i.test(text)) return { kind: "started" }

  const percentMatch = text.match(/(\d+(?:\.\d+)?)\s*%/)
  const progress = percentMatch ? Number(percentMatch[1]) : null
  const axisMatch = text.match(/\b(roll|pitch|yawd?|rll|pit)\b/i)
  if (axisMatch) {
    const token = axisMatch[1]?.toUpperCase() ?? ""
    const axis = AXIS_FROM_TOKEN[token]
    if (axis) return { kind: "axis", axis, progress }
  }

  if (lower.includes("autotune")) return { kind: "info" }
  return { kind: "info" }
}

export function advanceAxisProgress(
  current: number,
  explicit: number | null
): number {
  if (explicit != null && Number.isFinite(explicit)) {
    return Math.min(100, Math.max(current, explicit))
  }
  if (current >= 95) return current
  return Math.min(95, current + 14)
}

export type AutotuneSafety = {
  canStart: boolean
  blockers: string[]
  warnings: string[]
}

export function evaluateAutotuneSafety(input: {
  connected: boolean
  onGround: boolean
  armed: boolean
  altitude: number | null
  flightMode: string
  vehicleClass: VehicleClass
  paramsReady: boolean
  status: AutotuneStatus
}): AutotuneSafety {
  const blockers: string[] = []
  const warnings: string[] = []

  if (!input.connected) blockers.push("Kein Flight Controller verbunden.")
  if (input.vehicleClass !== "copter" && input.vehicleClass !== "vtol") {
    blockers.push("Autotune in diesem Reiter ist nur für Copter / QuadPlane vorgesehen.")
  }
  if (input.status === "preparing" || input.status === "running") {
    blockers.push("Ein Autotune läuft bereits.")
  }
  if (input.altitude != null && input.altitude > 2) {
    blockers.push(
      `Höhe ${input.altitude.toFixed(1)} m — Autotune nur am Boden vorbereiten (Grenze 2 m).`
    )
  } else if (!input.onGround) {
    blockers.push("Copter ist nicht am Boden. Autotune nur am Boden starten.")
  }
  if (UNSAFE_FLIGHT_MODES.has(input.flightMode)) {
    blockers.push(
      `Flugmodus ${input.flightMode} ist unsicher für Autotune. Wechsle zu Stabilize, AltHold oder Loiter.`
    )
  }
  if (!input.paramsReady) {
    blockers.push("Parameter sind noch nicht geladen.")
  }

  if (input.armed) {
    warnings.push("Copter ist armed. Props freihalten — Autotune zuckt die Achsen im Flug.")
  }
  if (
    input.flightMode &&
    input.flightMode !== "UNKNOWN" &&
    !PREFERRED_FLIGHT_MODES.has(input.flightMode) &&
    !isAutotuneFlightMode(input.flightMode) &&
    !UNSAFE_FLIGHT_MODES.has(input.flightMode)
  ) {
    warnings.push(
      `Aktueller Modus ist ${input.flightMode}. Empfohlen: Stabilize, AltHold oder Loiter.`
    )
  }

  return { canStart: blockers.length === 0, blockers, warnings }
}

export function pidDeltaPercent(before: number, after: number): number | null {
  if (!Number.isFinite(before) || !Number.isFinite(after)) return null
  if (before === 0) return after === 0 ? 0 : null
  return ((after - before) / Math.abs(before)) * 100
}

export function axisLabel(axis: AutotuneAxis): string {
  if (axis === "roll") return "Roll"
  if (axis === "pitch") return "Pitch"
  return "Yaw"
}
