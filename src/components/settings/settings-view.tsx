"use client"

import { useEffect, useState } from "react"
import { FrameTab } from "@/components/settings/tabs/frame-tab"
import { MotorsTab } from "@/components/settings/tabs/motors-tab"
import { RcTab } from "@/components/settings/tabs/rc-tab"
import { PortsTab } from "@/components/settings/tabs/ports-tab"
import { AutotuneTab } from "@/components/settings/tabs/autotune-tab"
import { PidTab } from "@/components/settings/tabs/pid-tab"
import { OsdTab } from "@/components/settings/tabs/osd-tab"
import { EkfTab } from "@/components/settings/tabs/ekf-tab"
import { OtherTab } from "@/components/settings/tabs/other-tab"
import { WriteParamsBar } from "@/components/settings/write-params-bar"
import { requestParamList } from "@/lib/mavlink/session"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"
import { cn } from "@/lib/utils"

const TABS = [
  { id: "frame", label: "Frame Type" },
  { id: "motors", label: "Motors" },
  { id: "rc", label: "RC Input" },
  { id: "ports", label: "Ports" },
  { id: "autotune", label: "Autotune" },
  { id: "pid", label: "PID Tuning" },
  { id: "osd", label: "OSD" },
  { id: "ekf", label: "EKF" },
  { id: "other", label: "Other" },
] as const

type TabId = (typeof TABS)[number]["id"]

export function SettingsView() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const status = useParamStore((s) => s.status)
  const params = useParamStore((s) => s.params)
  const loaded = Object.keys(params).length
  const [tab, setTab] = useState<TabId>("frame")

  useEffect(() => {
    if (connected && status === "idle") void requestParamList()
  }, [connected, status])

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0b0e13] p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-white">Flight Controller Settings</h1>
          <p className="text-xs text-white/40">
            {!connected
              ? "Connect a flight controller to edit settings"
              : loaded === 0
                ? "Loading parameters…"
                : `${loaded} parameters loaded · changes stay local until Write Params`}
          </p>
        </div>
        <WriteParamsBar />
      </div>

      <div className="mb-3 flex flex-wrap gap-1 rounded-lg bg-white/5 p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-md px-2.5 py-1.5 text-[12px] font-medium",
              tab === item.id
                ? "bg-sky-600 text-white"
                : "text-white/50 hover:bg-white/5 hover:text-white/80"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto pr-1">
        {tab === "frame" && <FrameTab />}
        {tab === "motors" && <MotorsTab />}
        {tab === "rc" && <RcTab />}
        {tab === "ports" && <PortsTab />}
        {tab === "autotune" && <AutotuneTab />}
        {tab === "pid" && <PidTab />}
        {tab === "osd" && <OsdTab />}
        {tab === "ekf" && <EkfTab />}
        {tab === "other" && <OtherTab />}
      </div>
    </div>
  )
}
