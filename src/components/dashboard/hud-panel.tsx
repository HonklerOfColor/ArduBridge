"use client"

import { formatHeading, padInstrument } from "@/lib/format"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

export function HudPanel() {
  const airspeed = useTelemetryStore((s) => s.airspeed)
  const altitude = useTelemetryStore((s) => s.altitude)
  const climb = useTelemetryStore((s) => s.climb)
  const heading = useTelemetryStore((s) => s.heading)
  const flightMode = useTelemetryStore((s) => s.flightMode)
  const armed = useTelemetryStore((s) => s.armed)
  const isDemo = useTelemetryStore((s) => s.isDemo)

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <HudCell label="Airspeed" value={padInstrument(airspeed)} unit="m/s" />
      <HudCell label="Altitude" value={padInstrument(altitude, 0)} unit="m" />
      <HudCell
        label="Climb"
        value={padInstrument(climb)}
        unit="m/s"
        tone={
          climb === null ? "neutral" : climb > 0.15 ? "up" : climb < -0.15 ? "down" : "neutral"
        }
      />
      <HudCell label="Heading" value={formatHeading(heading)} />
      <HudCell label="Mode" value={flightMode} accent />
      <HudCell
        label="Armed"
        value={armed ? "ARMED" : "DISARMED"}
        tone={armed ? "hot" : "neutral"}
        badge={isDemo ? "DEMO" : undefined}
      />
    </div>
  )
}

function HudCell({
  label,
  value,
  unit,
  accent,
  tone = "neutral",
  badge,
}: {
  label: string
  value: string
  unit?: string
  accent?: boolean
  tone?: "neutral" | "up" | "down" | "hot"
  badge?: string
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-card/80 px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {label}
        </div>
        {badge && (
          <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-primary">
            {badge}
          </span>
        )}
      </div>
      <div
        className={cn(
          "mt-1.5 font-mono text-2xl leading-none font-semibold tracking-tight",
          accent && "text-primary",
          tone === "up" && "text-emerald-400",
          tone === "down" && "text-sky-300",
          tone === "hot" && "text-rose-400"
        )}
      >
        {value}
        {unit && (
          <span className="ml-1.5 align-middle font-sans text-[11px] font-medium text-muted-foreground">
            {unit}
          </span>
        )}
      </div>
    </div>
  )
}
