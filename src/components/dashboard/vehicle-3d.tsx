"use client"

import dynamic from "next/dynamic"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

const VehicleScene = dynamic(
  () =>
    import("@/components/dashboard/vehicle-scene").then((m) => m.VehicleScene),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 grid place-items-center text-xs text-white/35">
        Loading 3D…
      </div>
    ),
  }
)

export function Vehicle3d() {
  const roll = useTelemetryStore((s) => s.roll)
  const pitch = useTelemetryStore((s) => s.pitch)
  const yaw = useTelemetryStore((s) => s.yaw)
  const heading = useTelemetryStore((s) => s.heading)
  const vehicleName = useTelemetryStore((s) => s.vehicleName)
  const hdg = ((heading % 360) + 360) % 360

  return (
    <div className="flex h-full min-h-[220px] flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <VehicleScene />
        <div className="pointer-events-none absolute top-2 left-2 rounded-md bg-black/55 px-2 py-1 text-[10px] tracking-[0.14em] text-white/60 uppercase">
          {vehicleName}
        </div>
        <div className="pointer-events-none absolute top-2 right-2 rounded-md bg-black/55 px-2 py-1 text-right">
          <div className="text-[9px] tracking-[0.16em] text-sky-300/80">HDG</div>
          <div className="font-mono text-[13px] text-white">
            {hdg.toFixed(0).padStart(3, "0")}°
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 p-2">
        <AttitudeChip label="ROLL" value={roll} />
        <AttitudeChip label="PITCH" value={pitch} />
        <AttitudeChip label="YAW" value={yaw} />
      </div>
    </div>
  )
}

function AttitudeChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-black/50 px-2 py-1.5 text-center">
      <div className="text-[9px] tracking-[0.16em] text-white/40">{label}</div>
      <div className="font-mono text-[13px] text-white">{value.toFixed(1)}°</div>
    </div>
  )
}
