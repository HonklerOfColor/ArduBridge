import { formatHeading, padInstrument } from "@/lib/format"
import type { TelemetrySnapshot } from "@/lib/stores/telemetry-store"

export type TelemetryFieldId =
  | "altitude"
  | "gpsAltMsl"
  | "airspeed"
  | "groundspeed"
  | "climb"
  | "heading"
  | "roll"
  | "pitch"
  | "yaw"
  | "throttle"
  | "batteryVoltage"
  | "batteryCurrent"
  | "batteryPower"
  | "batteryRemaining"
  | "rssi"
  | "satellites"
  | "pressure"
  | "magField"
  | "vibeX"
  | "vibeY"
  | "vibeZ"
  | "timeInAir"
  | "latitude"
  | "longitude"

export type TelemetryField = {
  id: TelemetryFieldId
  label: string
  format: (t: TelemetrySnapshot) => string
}

function num(value: number | null, digits = 1, unit?: string): string {
  const text = padInstrument(value, digits)
  if (text === "—" || !unit) return text
  return `${text} ${unit}`
}

export const TELEMETRY_FIELDS: TelemetryField[] = [
  { id: "altitude", label: "Altitude", format: (t) => num(t.altitude, 1, "m") },
  { id: "gpsAltMsl", label: "GPS Alt", format: (t) => num(t.gpsAltMsl, 1, "m") },
  { id: "airspeed", label: "Airspeed", format: (t) => num(t.airspeed, 1, "m/s") },
  {
    id: "groundspeed",
    label: "Groundspeed",
    format: (t) => num(t.groundspeed, 1, "m/s"),
  },
  { id: "climb", label: "Climb", format: (t) => num(t.climb, 1, "m/s") },
  { id: "heading", label: "Heading", format: (t) => formatHeading(t.heading) },
  { id: "roll", label: "Roll", format: (t) => `${t.roll.toFixed(1)}°` },
  { id: "pitch", label: "Pitch", format: (t) => `${t.pitch.toFixed(1)}°` },
  { id: "yaw", label: "Yaw", format: (t) => `${t.yaw.toFixed(1)}°` },
  {
    id: "throttle",
    label: "Throttle",
    format: (t) => (t.throttle == null ? "—" : `${Math.round(t.throttle)}%`),
  },
  {
    id: "batteryVoltage",
    label: "Battery V",
    format: (t) => num(t.batteryVoltage, 2, "V"),
  },
  {
    id: "batteryCurrent",
    label: "Current",
    format: (t) => num(t.batteryCurrent, 1, "A"),
  },
  {
    id: "batteryPower",
    label: "Power",
    format: (t) => num(t.batteryPower, 0, "W"),
  },
  {
    id: "batteryRemaining",
    label: "Battery %",
    format: (t) =>
      t.batteryRemaining == null ? "—" : `${t.batteryRemaining}%`,
  },
  { id: "rssi", label: "RSSI", format: (t) => (t.rssi == null ? "—" : `${t.rssi}%`) },
  {
    id: "satellites",
    label: "Satellites",
    format: (t) => (t.satellites == null ? "—" : String(t.satellites)),
  },
  { id: "pressure", label: "Pressure", format: (t) => num(t.pressure, 1, "hPa") },
  { id: "magField", label: "Mag field", format: (t) => num(t.magField, 1) },
  { id: "vibeX", label: "Vibe X", format: (t) => num(t.vibeX) },
  { id: "vibeY", label: "Vibe Y", format: (t) => num(t.vibeY) },
  { id: "vibeZ", label: "Vibe Z", format: (t) => num(t.vibeZ) },
  {
    id: "timeInAir",
    label: "Time in air",
    format: (t) => (t.timeInAir == null ? "—" : `${Math.round(t.timeInAir)} s`),
  },
  {
    id: "latitude",
    label: "Latitude",
    format: (t) => (t.latitude == null ? "—" : t.latitude.toFixed(6)),
  },
  {
    id: "longitude",
    label: "Longitude",
    format: (t) => (t.longitude == null ? "—" : t.longitude.toFixed(6)),
  },
]

export const TELEMETRY_FIELD_MAP = Object.fromEntries(
  TELEMETRY_FIELDS.map((field) => [field.id, field])
) as Record<TelemetryFieldId, TelemetryField>

export const DEFAULT_CUSTOM_SLOTS: TelemetryFieldId[] = [
  "altitude",
  "groundspeed",
  "batteryVoltage",
  "batteryRemaining",
  "throttle",
  "heading",
  "batteryPower",
  "batteryCurrent",
  "climb",
  "rssi",
  "airspeed",
  "satellites",
]

const SLOT_COUNT = 12
const STORAGE_KEY = "ardubridge.sensor-custom-fields"

function normalizeSlot(id: unknown, index: number): TelemetryFieldId {
  return typeof id === "string" && id in TELEMETRY_FIELD_MAP
    ? (id as TelemetryFieldId)
    : DEFAULT_CUSTOM_SLOTS[index]
}

export function loadCustomSlots(): TelemetryFieldId[] {
  if (typeof window === "undefined") return DEFAULT_CUSTOM_SLOTS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_CUSTOM_SLOTS
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed) || parsed.length < 4) return DEFAULT_CUSTOM_SLOTS
    return Array.from({ length: SLOT_COUNT }, (_, index) =>
      normalizeSlot(parsed[index], index)
    )
  } catch {
    return DEFAULT_CUSTOM_SLOTS
  }
}

export function saveCustomSlots(slots: TelemetryFieldId[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots))
}
