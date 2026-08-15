"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ParamControl, useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { motorTest } from "@/lib/mavlink/session"
import { rotorsForClass, SERVO_FUNCTIONS } from "@/lib/settings/options"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

function motorBitmask(rotors: number): number {
  return (1 << rotors) - 1
}

export function MotorsTab() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const armed = useTelemetryStore((s) => s.armed)
  const servos = useTelemetryStore((s) => s.servoOutputs)
  const frameClass = useStagedParam("FRAME_CLASS")
  const bdmask = useStagedParam("SERVO_BLH_BDMASK")
  const rotors = rotorsForClass(frameClass.value)
  const [testOn, setTestOn] = useState(false)
  const [throttles, setThrottles] = useState(() => Array.from({ length: 8 }, () => 0))

  const bidirectional = (bdmask.value ?? 0) > 0

  const autoMap = () => {
    for (let i = 1; i <= 16; i += 1) {
      const name = `SERVO${i}_FUNCTION`
      if (!useParamStore.getState().params[name]) continue
      useParamStore.getState().setDraft(name, i <= rotors ? 32 + i : 0)
    }
    toast.message(`Staged Motor1–${rotors} on CH1–${rotors}`)
  }

  const setAll = (percent: number) => {
    setThrottles(Array.from({ length: 8 }, (_, i) => (i < rotors ? percent : 0)))
    if (testOn && connected && !armed) {
      for (let i = 1; i <= rotors; i += 1) void motorTest(i, percent)
    }
  }

  const setOne = (index: number, percent: number) => {
    setThrottles((current) => current.map((value, i) => (i === index ? percent : value)))
    if (testOn && connected && !armed) void motorTest(index + 1, percent)
  }

  const channels = useMemo(() => Array.from({ length: 16 }, (_, i) => i + 1), [])

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <SettingsCard title="ESC Protocol">
          <ParamControl name="MOT_PWM_TYPE" hideLabel />
          <p className="mt-2 text-[11px] text-white/35">Recommend DShot300</p>
        </SettingsCard>
        <SettingsCard title="Bidirectional DShot">
          <button
            type="button"
            onClick={() => bdmask.stage(bidirectional ? 0 : motorBitmask(rotors))}
            className={cn(
              "h-7 rounded-full px-3 text-[11px] font-semibold",
              bidirectional ? "bg-sky-600 text-white" : "bg-white/10 text-white/50"
            )}
          >
            {bidirectional ? "On" : "Off"}
          </button>
        </SettingsCard>
        <SettingsCard title="ESC Passthrough">
          <ParamControl name="SERVO_BLH_AUTO" hideLabel />
        </SettingsCard>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.1fr_0.9fr]">
        <SettingsCard
          title="Motor Output Channel Mapping"
          hint="View or auto-configure motor-to-output channel mapping (SERVOn_FUNCTION)"
          action={
            <Button size="sm" onClick={autoMap}>
              Guided Auto-Mapping
            </Button>
          }
        >
          <div className="grid grid-cols-[2.5rem_1fr_11rem] gap-2 border-b border-white/8 pb-1 text-[10px] font-semibold tracking-wide text-white/35 uppercase">
            <span>CH</span>
            <span>Output value</span>
            <span>Function</span>
          </div>
          <div className="max-h-[420px] space-y-1 overflow-auto pt-1">
            {channels.map((channel) => {
              const pwm = servos[channel - 1]
              const ratio =
                pwm == null ? 0 : Math.min(1, Math.max(0, (pwm - 1000) / 1000))
              return (
                <div
                  key={channel}
                  className="grid grid-cols-[2.5rem_1fr_11rem] items-center gap-2"
                >
                  <span className="font-mono text-[11px] text-white/50">{channel}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${ratio * 100}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-[10px] text-white/40">
                      {pwm == null ? 0 : Math.round(pwm)}
                    </span>
                  </div>
                  <ParamControl
                    name={`SERVO${channel}_FUNCTION`}
                    fallback={SERVO_FUNCTIONS}
                    hideLabel
                  />
                </div>
              )
            })}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Motor Test"
          hint="Manually control each channel output to verify motor order and direction"
        >
          <div className="mb-3 rounded-md border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-[11px] text-amber-200">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={testOn}
                onChange={(event) => {
                  setTestOn(event.target.checked)
                  if (!event.target.checked) setAll(0)
                }}
              />
              Enable Motor Test
            </label>
            <p className="mt-1 font-medium">Remove ALL propellers first!</p>
            {armed && <p className="mt-1 text-rose-300">Disarm before testing motors.</p>}
          </div>
          <div className="flex items-end gap-3">
            <Slider
              label="ALL"
              value={Math.max(...throttles.slice(0, rotors))}
              accent="orange"
              disabled={!testOn || !connected || armed}
              onChange={setAll}
            />
            {Array.from({ length: rotors }, (_, i) => (
              <Slider
                key={i}
                label={`M${i + 1}`}
                value={throttles[i] ?? 0}
                disabled={!testOn || !connected || armed}
                onChange={(value) => setOne(i, value)}
              />
            ))}
          </div>
        </SettingsCard>
      </div>
    </div>
  )
}

function Slider({
  label,
  value,
  onChange,
  disabled,
  accent = "sky",
}: {
  label: string
  value: number
  onChange: (value: number) => void
  disabled?: boolean
  accent?: "sky" | "orange"
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[10px] font-semibold text-white/45">{label}</span>
      <input
        type="range"
        min={0}
        max={20}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-28 w-6 cursor-pointer appearance-none bg-transparent disabled:opacity-40"
        style={{ writingMode: "vertical-lr", direction: "rtl" }}
      />
      <span className={cn("font-mono text-[10px]", accent === "orange" ? "text-orange-300" : "text-sky-300")}>
        {value}%
      </span>
    </div>
  )
}
