"use client"

import { padInstrument } from "@/lib/format"
import { useSmoothedValue } from "@/lib/hooks/use-smoothed-value"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

export function DataPanel() {
  const altitude = useSmoothedValue(useTelemetryStore((s) => s.altitude))
  const pressure = useSmoothedValue(useTelemetryStore((s) => s.pressure))
  const climb = useSmoothedValue(useTelemetryStore((s) => s.climb))
  const current = useSmoothedValue(useTelemetryStore((s) => s.batteryCurrent))
  const power = useSmoothedValue(useTelemetryStore((s) => s.batteryPower))
  const vibeX = useSmoothedValue(useTelemetryStore((s) => s.vibeX), 0.12)
  const vibeY = useSmoothedValue(useTelemetryStore((s) => s.vibeY), 0.12)
  const timeInAir = useSmoothedValue(useTelemetryStore((s) => s.timeInAir), 0.35)

  return (
    <div className="grid grid-cols-4 content-start gap-2 p-3">
      <Metric value={padInstrument(altitude)} label="alt(m)" color="text-cyan-300" />
      <Metric value={padInstrument(pressure, 1)} label="press_abs(hPa)" color="text-lime-300" />
      <Metric value={padInstrument(current, 1)} label="current(A)" color="text-amber-300" />
      <Metric value={padInstrument(power, 0)} label="power(W)" color="text-orange-300" />
      <Metric value={padInstrument(climb)} label="climbrate(m/s)" color="text-sky-400" />
      <Metric value={padInstrument(vibeX)} label="vibex" color="text-orange-400" />
      <Metric value={padInstrument(vibeY)} label="vibey" color="text-pink-400" />
      <Metric
        value={timeInAir === null ? "—" : String(Math.round(timeInAir))}
        label="timeInAir(s)"
        color="text-yellow-300"
      />
    </div>
  )
}

function Metric({
  value,
  label,
  color,
}: {
  value: string
  label: string
  color: string
}) {
  return (
    <div className="flex h-14 flex-col items-center justify-center rounded-lg bg-black/35">
      <div className={`font-mono text-lg font-semibold leading-none ${color}`}>{value}</div>
      <div className="mt-1 text-[10px] leading-none text-white/35">{label}</div>
    </div>
  )
}
