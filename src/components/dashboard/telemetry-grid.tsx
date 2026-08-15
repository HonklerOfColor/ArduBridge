"use client"

import { Battery, Gauge, Navigation, Radio, Satellite, Timer } from "lucide-react"
import { padInstrument } from "@/lib/format"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

export function TelemetryGrid() {
  const groundspeed = useTelemetryStore((s) => s.groundspeed)
  const throttle = useTelemetryStore((s) => s.throttle)
  const satellites = useTelemetryStore((s) => s.satellites)
  const batteryVoltage = useTelemetryStore((s) => s.batteryVoltage)
  const batteryRemaining = useTelemetryStore((s) => s.batteryRemaining)
  const rssi = useTelemetryStore((s) => s.rssi)
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Metric
        icon={Gauge}
        label="Groundspeed"
        value={groundspeed === null ? "—" : `${padInstrument(groundspeed)} m/s`}
      />
      <Metric
        icon={Timer}
        label="Throttle"
        value={throttle === null ? "—" : `${Math.round(throttle)}%`}
      />
      <Metric
        icon={Satellite}
        label="GPS"
        value={satellites === null ? "No fix" : `${satellites} sats`}
      />
      <Metric
        icon={Battery}
        label="Battery"
        value={
          batteryVoltage === null
            ? "—"
            : `${batteryVoltage.toFixed(1)} V · ${batteryRemaining ?? "—"}%`
        }
      />
      <Metric
        icon={Radio}
        label="RSSI"
        value={rssi === null ? "—" : `${rssi}%`}
      />
      <Metric
        icon={Navigation}
        label="Position"
        value={
          latitude === null || longitude === null
            ? "No GPS"
            : `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
        }
      />
    </div>
  )
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Gauge
  label: string
  value: string
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
        <Icon className="size-3" />
        {label}
      </div>
      <div className="mt-1 truncate font-mono text-[13px] text-foreground">
        {value}
      </div>
    </div>
  )
}
