"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ParamControl, useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { FLTMODE_PWM } from "@/lib/settings/options"
import { classifyVehicle, flightModesFor } from "@/lib/mavlink/vehicle"
import { useParamStore } from "@/lib/stores/param-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

const CHANNEL_NAMES = ["Roll", "Pitch", "Thr", "Yaw"]

function activeFlightModeSlot(
  rc: (number | null)[],
  modeChannel: number | null,
  customMode: number | null,
  assignedModes: (number | null)[]
): number | null {
  const channel = modeChannel != null && modeChannel >= 1 ? Math.round(modeChannel) : null
  const pwm = channel != null ? (rc[channel - 1] ?? null) : null
  if (pwm != null) {
    const byPwm = FLTMODE_PWM.findIndex((range) => pwm >= range.min && pwm <= range.max)
    if (byPwm >= 0) return byPwm
  }
  if (customMode == null) return null
  const byMode = assignedModes.findIndex((value) => value === customMode)
  return byMode >= 0 ? byMode : null
}

export function RcTab() {
  const rc = useTelemetryStore((s) => s.rcChannels)
  const flightMode = useTelemetryStore((s) => s.flightMode)
  const customMode = useTelemetryStore((s) => s.customMode)
  const vehicleType = useTelemetryStore((s) => s.vehicleType)
  const reversePitch = useStagedParam("RC2_REVERSED")
  const modeChannel = useStagedParam("FLTMODE_CH")
  const fltmode1 = useStagedParam("FLTMODE1")
  const fltmode2 = useStagedParam("FLTMODE2")
  const fltmode3 = useStagedParam("FLTMODE3")
  const fltmode4 = useStagedParam("FLTMODE4")
  const fltmode5 = useStagedParam("FLTMODE5")
  const fltmode6 = useStagedParam("FLTMODE6")
  const simpleModes = useStagedParam("SIMPLE")
  const superSimpleModes = useStagedParam("SUPER_SIMPLE")
  const activeSlot = activeFlightModeSlot(rc, modeChannel.value, customMode, [
    fltmode1.value,
    fltmode2.value,
    fltmode3.value,
    fltmode4.value,
    fltmode5.value,
    fltmode6.value,
  ])
  const [calibrating, setCalibrating] = useState(false)
  const extremes = useRef<{ min: number; max: number }[]>([])

  useEffect(() => {
    if (!calibrating) return
    extremes.current = rc.map((value) => ({
      min: value ?? 1500,
      max: value ?? 1500,
    }))
    const timer = window.setInterval(() => {
      const channels = useTelemetryStore.getState().rcChannels
      extremes.current = channels.map((value, i) => {
        const prev = extremes.current[i] ?? { min: 1500, max: 1500 }
        if (value == null) return prev
        return { min: Math.min(prev.min, value), max: Math.max(prev.max, value) }
      })
    }, 80)
    return () => window.clearInterval(timer)
  }, [calibrating, rc.length])

  const startCalibration = () => {
    setCalibrating(true)
    toast.message("Move all sticks and switches to their extremes")
  }

  const finishCalibration = () => {
    setCalibrating(false)
    extremes.current.forEach((range, i) => {
      const n = i + 1
      if (!useParamStore.getState().params[`RC${n}_MIN`]) return
      useParamStore.getState().setDraft(`RC${n}_MIN`, Math.round(range.min))
      useParamStore.getState().setDraft(`RC${n}_MAX`, Math.round(range.max))
      useParamStore.getState().setDraft(
        `RC${n}_TRIM`,
        Math.round((range.min + range.max) / 2)
      )
    })
    toast.success("Calibration staged · review with Write Params")
  }

  const showSimpleModes = classifyVehicle(vehicleType).class === "copter"
  const modes = flightModesFor(vehicleType).map((mode) => ({
    value: mode.customMode,
    label: mode.name,
  }))

  const toggleModeBit = (
    param: ReturnType<typeof useStagedParam>,
    bit: number
  ) => {
    const current = Math.round(param.value ?? 0)
    const on = (current & (1 << bit)) !== 0
    param.stage(on ? current & ~(1 << bit) : current | (1 << bit))
  }

  return (
    <div className="space-y-3">
      <SettingsCard
        title="RC Channels"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={calibrating ? finishCalibration : startCalibration}>
              {calibrating ? "Save Calibration" : "Start Calibration"}
            </Button>
            <label className="flex items-center gap-1.5 text-[11px] text-white/55">
              Pitch Reverse
              <button
                type="button"
                onClick={() => reversePitch.stage(reversePitch.value ? 0 : 1)}
                className={cn(
                  "h-5 w-9 rounded-full",
                  reversePitch.value ? "bg-sky-600" : "bg-white/15"
                )}
              >
                <span
                  className={cn(
                    "block size-4 translate-x-0.5 rounded-full bg-white transition-transform",
                    reversePitch.value && "translate-x-4"
                  )}
                />
              </button>
            </label>
            <div className="w-44">
              <ParamControl name="RSSI_TYPE" label="RSSI" />
            </div>
          </div>
        }
      >
        <div className="grid gap-x-6 gap-y-1.5 md:grid-cols-2">
          {Array.from({ length: 16 }, (_, i) => (
            <RcBar
              key={i}
              label={CHANNEL_NAMES[i] ?? `CH${i + 1}`}
              value={rc[i] ?? null}
            />
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Flight Modes"
        action={
          <div className="flex items-center gap-2">
            <span className="rounded bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white">
              {flightMode}
            </span>
            <div className="w-44">
              <ParamControl name="FLTMODE_CH" label="Mode Channel" />
            </div>
          </div>
        }
      >
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {FLTMODE_PWM.map((range, i) => {
            const active = activeSlot === i
            return (
              <div
                key={i}
                className={cn(
                  "rounded-md border bg-black/20 p-2.5 transition-[border-color,box-shadow,background-color] duration-200",
                  active
                    ? "border-sky-400 bg-sky-500/10 shadow-[0_0_18px_rgba(56,189,246,0.55)]"
                    : "border-white/8"
                )}
              >
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span
                    className={cn(
                      "font-semibold",
                      active ? "text-sky-200" : "text-white/70"
                    )}
                  >
                    Mode {i + 1}
                  </span>
                  <span className="font-mono text-white/35">
                    {range.min}-{range.max}
                  </span>
                </div>
                <ParamControl name={`FLTMODE${i + 1}`} hideLabel options={modes} />
                {showSimpleModes && (
                  <div className="mt-2 flex items-center gap-3 text-[10px] text-white/50">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={((simpleModes.value ?? 0) & (1 << i)) !== 0}
                        disabled={!simpleModes.param}
                        onChange={() => toggleModeBit(simpleModes, i)}
                      />
                      Simple
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={((superSimpleModes.value ?? 0) & (1 << i)) !== 0}
                        disabled={!superSimpleModes.param}
                        onChange={() => toggleModeBit(superSimpleModes, i)}
                      />
                      Super Simple
                    </label>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </SettingsCard>

      <SettingsCard title="RC Channel Functions">
        <div className="grid max-w-3xl grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {Array.from({ length: 8 }, (_, i) => (
            <ParamControl
              key={i}
              name={`RC${i + 5}_OPTION`}
              label={`RC${i + 5}`}
              compact
            />
          ))}
        </div>
      </SettingsCard>
    </div>
  )
}

function RcBar({ label, value }: { label: string; value: number | null }) {
  const filtered = useRef<number | null>(null)
  const [shown, setShown] = useState<number | null>(value)

  useEffect(() => {
    if (value == null) {
      filtered.current = null
      return
    }
    filtered.current =
      filtered.current == null ? value : filtered.current * 0.65 + value * 0.35
  }, [value])

  useEffect(() => {
    const timer = window.setInterval(() => setShown(filtered.current), 120)
    return () => window.clearInterval(timer)
  }, [])

  const ratio =
    shown == null ? 0 : Math.min(1, Math.max(0, (shown - 1000) / 1000))

  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[10px] text-white/45">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/8">
        <div className="h-full bg-sky-400" style={{ width: `${ratio * 100}%` }} />
      </div>
      <span className="w-10 text-right font-mono text-[10px] text-white/40">
        {shown == null ? "—" : Math.round(shown)}
      </span>
    </div>
  )
}
