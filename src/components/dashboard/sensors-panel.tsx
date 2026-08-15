"use client"

import { useEffect, useState } from "react"
import {
  Check,
  ChevronDown,
  Compass,
  Cpu,
  Gauge,
  Radio,
  Satellite,
  Waves,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  DEFAULT_CUSTOM_SLOTS,
  loadCustomSlots,
  saveCustomSlots,
  TELEMETRY_FIELD_MAP,
  TELEMETRY_FIELDS,
  type TelemetryFieldId,
} from "@/lib/telemetry/fields"
import { setFlightMode } from "@/lib/mavlink/session"
import { flightModesFor } from "@/lib/mavlink/vehicle"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

const ITEMS = [
  { key: "imu", label: "IMU", icon: Cpu },
  { key: "compass", label: "Compass", icon: Compass },
  { key: "barometer", label: "Barometer", icon: Gauge },
  { key: "gps", label: "GPS", icon: Satellite },
  { key: "opticalFlow", label: "Optical Flow", icon: Waves },
  { key: "rangefinder", label: "Rangefinder", icon: Radio },
] as const

type Tone = "ok" | "warn" | "fail" | "idle"

function gpsCard(
  hardwareOk: boolean | null,
  fixType: number | null,
  satellites: number | null
): { tone: Tone; detail: string } {
  const sats = satellites
  const hasLock =
    (fixType != null && fixType >= 3 && (sats ?? 0) > 0) ||
    (fixType == null && (sats ?? 0) >= 4)

  if (hasLock) {
    return {
      tone: "ok",
      detail: sats != null ? `${sats} sats` : "3D fix",
    }
  }

  if (fixType === 2 && (sats ?? 0) > 0) {
    return { tone: "warn", detail: sats != null ? `2D · ${sats} sats` : "2D fix" }
  }

  if (fixType != null || sats != null) {
    if (sats != null && sats > 0) return { tone: "warn", detail: `${sats} sats` }
    return { tone: "warn", detail: "No fix" }
  }

  if (hardwareOk === true) return { tone: "warn", detail: "No fix" }
  if (hardwareOk === false) return { tone: "fail", detail: "Fail" }
  return { tone: "idle", detail: "No data" }
}

function sensorCard(ok: boolean | null): { tone: Tone; detail: string } {
  if (ok === true) return { tone: "ok", detail: "Healthy" }
  if (ok === false) return { tone: "fail", detail: "Fail" }
  return { tone: "idle", detail: "N/A" }
}

export function SensorsPanel() {
  const telemetry = useTelemetryStore()
  const { sensors, satellites, gpsFixType, flightMode, customMode, armed, vehicleType } =
    telemetry
  const connected = useConnectionStore((s) => s.status === "connected")
  const modes = flightModesFor(vehicleType)
  const [slots, setSlots] = useState<TelemetryFieldId[]>(DEFAULT_CUSTOM_SLOTS)

  useEffect(() => {
    setSlots(loadCustomSlots())
  }, [])

  const setSlot = (index: number, id: TelemetryFieldId) => {
    setSlots((current) => {
      const next = [...current]
      next[index] = id
      saveCustomSlots(next)
      return next
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-2">
      <div className="flex items-center justify-between gap-2 rounded-md border border-white/6 bg-black/35 px-2.5 py-1.5">
        <div className="min-w-0">
          <div className="text-[9px] tracking-[0.16em] text-white/35 uppercase">
            Flight mode
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!connected}
              className="inline-flex max-w-full items-center gap-0.5 truncate font-mono text-[13px] text-sky-300 outline-none hover:text-sky-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {flightMode}
              <ChevronDown className="size-3 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-64 min-w-40">
              {modes.map((mode) => (
                <DropdownMenuItem
                  key={mode.customMode}
                  onClick={() => void setFlightMode(mode.customMode)}
                >
                  <span className="flex-1">{mode.name}</span>
                  {customMode === mode.customMode && (
                    <Check className="size-3.5 text-sky-300" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div
          className={cn(
            "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.12em]",
            armed ? "bg-rose-500/15 text-rose-300" : "bg-white/5 text-white/40"
          )}
        >
          {armed ? "ARMED" : "DISARMED"}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {ITEMS.map((item) => {
          const card =
            item.key === "gps"
              ? gpsCard(sensors.gps, gpsFixType, satellites)
              : sensorCard(sensors[item.key])
          const Icon = item.icon
          return (
            <div
              key={item.key}
              className="flex items-center gap-2 rounded-md border border-white/6 bg-black/35 px-2 py-1.5"
            >
              <Icon
                className={cn(
                  "size-3.5 shrink-0",
                  card.tone === "ok" && "text-lime-400",
                  card.tone === "warn" && "text-amber-400",
                  card.tone === "fail" && "text-rose-400",
                  card.tone === "idle" && "text-white/25"
                )}
              />
              <div className="min-w-0">
                <div
                  className={cn(
                    "text-[11px] leading-tight font-medium",
                    card.tone === "ok" && "text-lime-300",
                    card.tone === "warn" && "text-amber-300",
                    card.tone === "fail" && "text-rose-300",
                    card.tone === "idle" && "text-white/35"
                  )}
                >
                  {item.label}
                </div>
                <div className="text-[9px] leading-tight text-white/35">
                  {card.detail}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {slots.map((id, index) => {
          const field = TELEMETRY_FIELD_MAP[id]
          return (
            <div
              key={index}
              className="rounded-md border border-white/6 bg-black/35 px-2 py-1.5"
            >
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex items-center gap-0.5 text-[9px] tracking-[0.14em] text-white/40 uppercase outline-none hover:text-white/70">
                  {field.label}
                  <ChevronDown className="size-2.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="max-h-64 min-w-40"
                >
                  {TELEMETRY_FIELDS.map((option) => (
                    <DropdownMenuItem
                      key={option.id}
                      onClick={() => setSlot(index, option.id)}
                    >
                      {option.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="truncate font-mono text-[13px] text-white">
                {field.format(telemetry)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
