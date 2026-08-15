"use client"

import dynamic from "next/dynamic"
import { AttitudeIndicator } from "@/components/dashboard/attitude-indicator"
import { ChannelBars } from "@/components/dashboard/channel-bars"
import { DashPanel } from "@/components/dashboard/dash-panel"
import { DataPanel } from "@/components/dashboard/data-panel"
import { SensorsPanel } from "@/components/dashboard/sensors-panel"
import { Vehicle3d } from "@/components/dashboard/vehicle-3d"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

const LiveMap = dynamic(
  () => import("@/components/dashboard/live-map").then((m) => m.LiveMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-xs text-white/40">
        Loading map…
      </div>
    ),
  }
)

export function DashboardView() {
  const rcChannels = useTelemetryStore((s) => s.rcChannels)
  const servoOutputs = useTelemetryStore((s) => s.servoOutputs)
  const vehicleType = useTelemetryStore((s) => s.vehicleType)
  const armed = useTelemetryStore((s) => s.armed)
  const vehicle = classifyVehicle(vehicleType)
  const motorCount = vehicle.class === "copter" ? vehicle.rotors || 4 : 8
  const motorValues =
    armed || vehicle.class !== "copter"
      ? servoOutputs
      : servoOutputs.map((value) => (value == null ? null : 0))

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 bg-[#0b0e13] p-2">
      <div className="grid min-h-0 flex-[1.15] grid-cols-1 gap-2 xl:grid-cols-3">
        <DashPanel title="3D" bodyClassName="bg-[#0c1118]">
          <Vehicle3d />
        </DashPanel>
        <DashPanel title="HUD" bodyClassName="p-0">
          <AttitudeIndicator />
        </DashPanel>
        <DashPanel title="Sensors" bodyClassName="p-0">
          <SensorsPanel />
        </DashPanel>
      </div>

      <div className="grid min-h-0 flex-[0.85] grid-cols-1 gap-2 xl:grid-cols-2">
        <DashPanel title="RC Channels">
          <ChannelBars
            values={rcChannels}
            prefix="CH"
            emptyLabel="No RC Receiver Detected"
          />
        </DashPanel>
        <DashPanel title="Servo / Motor">
          <ChannelBars values={motorValues} prefix="M" count={motorCount} />
        </DashPanel>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
        <DashPanel title="Data">
          <DataPanel />
        </DashPanel>
        <DashPanel title="Map" bodyClassName="p-0">
          <LiveMap />
        </DashPanel>
      </div>
    </div>
  )
}
