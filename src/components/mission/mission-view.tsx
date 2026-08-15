"use client"

import { useEffect, type ReactNode } from "react"
import dynamic from "next/dynamic"
import {
  Box,
  Database,
  House,
  TriangleAlert,
  Layers,
  Map as MapIcon,
  Minus,
  Navigation,
  Play,
  Plus,
  Route,
  Trash2,
  Redo2,
  Undo2,
} from "lucide-react"
import { toast } from "sonner"
import { MissionPanel, WpnavFirmwareSync, downloadWpl } from "@/components/mission/mission-panel"
import { SimBar } from "@/components/mission/sim-bar"
import { useSimStore } from "@/lib/stores/sim-store"
import { writeMission } from "@/lib/mavlink/mission-protocol"
import { setFlightMode } from "@/lib/mavlink/session"
import { flightModesFor } from "@/lib/mavlink/vehicle"
import { homeDistance, type MapFollowMode } from "@/lib/stores/mission-store"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

const MissionMap = dynamic(
  () => import("@/components/mission/mission-map").then((m) => m.MissionMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center bg-[#0b1220] text-xs text-white/40">
        Loading map…
      </div>
    ),
  }
)

const MissionScene = dynamic(
  () => import("@/components/mission/mission-scene").then((m) => m.MissionScene),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center bg-[#0b1220] text-xs text-white/40">
        Loading 3D…
      </div>
    ),
  }
)

export function MissionView() {
  const panelOpen = useMissionStore((s) => s.panelOpen)
  const setPanelOpen = useMissionStore((s) => s.setPanelOpen)
  const mapLayer = useMissionStore((s) => s.mapLayer)
  const setMapLayer = useMissionStore((s) => s.setMapLayer)
  const viewMode = useMissionStore((s) => s.viewMode)
  const setViewMode = useMissionStore((s) => s.setViewMode)
  const items = useMissionStore((s) => s.items)
  const pois = useMissionStore((s) => s.pois)
  const clear = useMissionStore((s) => s.clear)
  const undo = useMissionStore((s) => s.undo)
  const redo = useMissionStore((s) => s.redo)
  const canUndo = useMissionStore((s) => s.past.length > 0)
  const canRedo = useMissionStore((s) => s.future.length > 0)
  const transfer = useMissionStore((s) => s.transfer)
  const connected = useConnectionStore((s) => s.status === "connected")
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const gpsAltMsl = useTelemetryStore((s) => s.gpsAltMsl)
  const vehicleType = useTelemetryStore((s) => s.vehicleType)
  const flightMode = useTelemetryStore((s) => s.flightMode)
  const rtlMode = flightModesFor(vehicleType).find((mode) => mode.name === "RTL")
  const rtlActive = flightMode === "RTL"
  const mapFollow = useMissionStore((s) => s.mapFollow)
  const cycleMapFollow = useMissionStore((s) => s.cycleMapFollow)
  const hasFix = latitude != null && longitude != null
  const simActive = useSimStore((s) => s.playing || s.time > 0)
  const followLabel =
    mapFollow === "north" ? "North up" : mapFollow === "heading" ? "Vehicle" : "Unlocked"

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      const key = event.key.toLowerCase()
      if (key !== "z" && key !== "y") return
      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return
      }
      const store = useMissionStore.getState()
      if (key === "y" || (key === "z" && event.shiftKey)) {
        if (!store.future.length) return
        event.preventDefault()
        store.redo()
        return
      }
      if (!store.past.length) return
      event.preventDefault()
      store.undo()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    if (gpsAltMsl == null || !Number.isFinite(gpsAltMsl)) return
    const items = useMissionStore.getState().items
    const home = items.find((item) => item.kind === "home")
    if (!home || home.alt !== 0) return
    useMissionStore.setState({
      items: items.map((item) =>
        item.id === home.id ? { ...item, alt: gpsAltMsl } : item
      ),
    })
  }, [gpsAltMsl])

  return (
    <div className="relative h-full min-h-0 overflow-hidden bg-[#0b1220]">
      <WpnavFirmwareSync />
      {viewMode === "3d" ? <MissionScene /> : <MissionMap />}

      {!hasFix && !simActive && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-[400] -translate-x-1/2">
          <div className="flex items-center gap-2.5 rounded-full border-2 border-amber-200 bg-amber-400 px-4 py-2 text-[13px] font-semibold text-zinc-950 shadow-[0_0_28px_rgba(251,191,36,0.55)]">
            <TriangleAlert className="size-4 shrink-0 animate-pulse" />
            No GPS fix — drone has no satellite reception
          </div>
        </div>
      )}

      <div className="absolute top-3 left-3 z-[500] flex flex-col gap-2">
        <div className="flex overflow-hidden rounded-lg border border-white/10 bg-zinc-950/80 shadow-lg">
          <button
            type="button"
            title="2D map"
            onClick={() => setViewMode("2d")}
            className={cn(
              "flex h-9 items-center gap-1.5 px-2.5 text-[11px] font-semibold",
              viewMode === "2d" ? "bg-blue-500 text-white" : "text-white/60 hover:bg-white/8"
            )}
          >
            <MapIcon className="size-3.5" />
            2D
          </button>
          <button
            type="button"
            title="3D view"
            onClick={() => setViewMode("3d")}
            className={cn(
              "flex h-9 items-center gap-1.5 px-2.5 text-[11px] font-semibold",
              viewMode === "3d" ? "bg-blue-500 text-white" : "text-white/60 hover:bg-white/8"
            )}
          >
            <Box className="size-3.5" />
            3D
          </button>
        </div>
        <ToolGroup>
          <ToolButton
            label="Layers"
            onClick={() =>
              setMapLayer(mapLayer === "satellite" ? "streets" : "satellite")
            }
          >
            <Layers className="size-4" />
          </ToolButton>
          <ToolButton
            label={followLabel}
            active={mapFollow !== "off"}
            onClick={() => {
              if (mapFollow === "off" && !hasFix && !simActive) {
                toast.message("No GPS fix")
                return
              }
              const next = cycleMapFollow()
              if (next === "north") toast.message("North up")
              else if (next === "heading") toast.message("Vehicle heading")
              else toast.message("Map unlocked")
            }}
          >
            <FollowGlyph mode={mapFollow} />
          </ToolButton>
          <div className="flex border-b border-white/8">
            <ToolButton
              label="Undo"
              onClick={() => undo()}
              disabled={!canUndo}
              compact
            >
              <Undo2 className="size-4" />
            </ToolButton>
            <ToolButton
              label="Redo"
              onClick={() => redo()}
              disabled={!canRedo}
              compact
            >
              <Redo2 className="size-4" />
            </ToolButton>
          </div>
          <ToolButton
            label="Clear"
            onClick={() => {
              clear()
              toast.message("Mission cleared")
            }}
          >
            <Trash2 className="size-4" />
          </ToolButton>
          <ToolButton
            label="Export"
            onClick={() => {
              if (items.length === 0) toast.message("Nothing to export")
              else downloadWpl(items, pois)
            }}
          >
            <Database className="size-4" />
          </ToolButton>
        </ToolGroup>

        <button
          type="button"
          title={panelOpen ? "Hide mission panel" : "Show mission panel"}
          onClick={() => setPanelOpen(!panelOpen)}
          className={cn(
            "grid size-11 place-items-center rounded-full shadow-lg",
            panelOpen ? "bg-blue-500 text-white" : "bg-zinc-900/90 text-white/70"
          )}
        >
          <Route className="size-5" />
        </button>
        <button
          type="button"
          title="Write mission"
          disabled={!connected || transfer !== "idle" || items.length === 0}
          onClick={() => void writeMission()}
          className="grid size-11 place-items-center rounded-full bg-emerald-500 text-white shadow-lg disabled:opacity-40"
        >
          <Play className="size-5 fill-current" />
        </button>
        <button
          type="button"
          title="Return to Home"
          disabled={!connected || rtlMode == null}
          onClick={() => {
            if (rtlMode == null) {
              toast.error("RTL mode is not available for this vehicle")
              return
            }
            void setFlightMode(rtlMode.customMode)
              .then(() => toast.message("Return to Home"))
              .catch(() => toast.error("Return to Home failed"))
          }}
          className={cn(
            "grid size-11 place-items-center rounded-full text-white shadow-lg disabled:opacity-40",
            rtlActive ? "bg-amber-400" : "bg-amber-500"
          )}
        >
          <House className="size-5" />
        </button>
      </div>

      <div className="absolute right-3 bottom-24 z-[500] flex flex-col overflow-hidden rounded-md border border-white/10 bg-zinc-950/80">
        <ZoomButton
          label="Zoom in"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("ardubridge-zoom", { detail: 1 }))
          }
        >
          <Plus className="size-4" />
        </ZoomButton>
        <ZoomButton
          label="Zoom out"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("ardubridge-zoom", { detail: -1 }))
          }
        >
          <Minus className="size-4" />
        </ZoomButton>
        <ZoomButton
          label="Fit mission"
          onClick={() => window.dispatchEvent(new Event("ardubridge-fit-mission"))}
        >
          <Navigation className="size-4" />
        </ZoomButton>
      </div>

      <div
        className={cn(
          "pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-col items-center gap-1.5",
          panelOpen ? "right-[352px]" : "right-3"
        )}
      >
        <SimBar />
        <TelemetryStrip />
      </div>

      {panelOpen && (
        <div className="absolute inset-y-0 right-0 z-[600]">
          <MissionPanel />
        </div>
      )}
    </div>
  )
}

function TelemetryStrip() {
  const items = useMissionStore((s) => s.items)
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const altitude = useTelemetryStore((s) => s.altitude)
  const gpsAltMsl = useTelemetryStore((s) => s.gpsAltMsl)
  const groundspeed = useTelemetryStore((s) => s.groundspeed)
  const airspeed = useTelemetryStore((s) => s.airspeed)
  const climb = useTelemetryStore((s) => s.climb)
  const heading = useTelemetryStore((s) => s.heading)
  const pose = useSimStore((s) => s.pose)
  const simActive = useSimStore((s) => s.playing || s.time > 0)
  const useSim = simActive && pose != null
  const showLat = useSim ? pose.lat : latitude
  const showLon = useSim ? pose.lon : longitude
  const showAlt = useSim ? pose.alt : altitude
  const showGs = useSim ? pose.gs : groundspeed
  const showAs = useSim ? pose.gs : airspeed
  const showVs = useSim ? pose.vs : climb
  const showHdg = useSim ? pose.heading : heading
  const distance = homeDistance(items, showLat, showLon)

  return (
    <div className="pointer-events-auto max-w-[560px] rounded-md bg-black/45 px-3 py-1.5 font-mono text-[11px] text-white/90 shadow-md backdrop-blur-[2px]">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Tel label="D" value={distance == null ? "—" : `${distance.toFixed(0)} m`} />
        <Tel label="H" value={showAlt == null ? "—" : `${showAlt.toFixed(1)} m`} />
        <Tel label="GS" value={`${(showGs ?? 0).toFixed(1)} m/s`} />
        <Tel label="AS" value={`${(showAs ?? 0).toFixed(1)} m/s`} />
        <Tel label="VS" value={`${(showVs ?? 0).toFixed(1)} m/s`} />
      </div>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-white/70">
        <Tel label="Lat" value={showLat == null ? "—" : showLat.toFixed(7)} />
        <Tel label="Lon" value={showLon == null ? "—" : showLon.toFixed(7)} />
        <Tel
          label="AMSL Alt"
          value={
            useSim
              ? `${pose.alt.toFixed(1)} m`
              : gpsAltMsl == null
                ? "—"
                : `${gpsAltMsl.toFixed(1)} m`
          }
        />
        <Tel label="Heading" value={`${(((showHdg % 360) + 360) % 360).toFixed(0)}°`} />
        {useSim && <span className="text-lime-400">SIM</span>}
      </div>
    </div>
  )
}

function Tel({ label, value }: { label: string; value: string }) {
  return (
    <span>
      <span className="text-white/45">{label} </span>
      {value}
    </span>
  )
}

function FollowGlyph({ mode }: { mode: MapFollowMode }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.8" />
      {mode === "north" && (
        <path
          d="M12 5.4L14.35 12.2L12 10.55L9.65 12.2Z"
          fill="currentColor"
        />
      )}
      {mode === "heading" && <circle cx="12" cy="12" r="2.15" fill="currentColor" />}
    </svg>
  )
}

function ToolGroup({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-[148px] flex-col self-start overflow-hidden rounded-lg border border-white/10 bg-zinc-950/80 shadow-lg">
      {children}
    </div>
  )
}

function ToolButton({
  children,
  label,
  onClick,
  active = false,
  disabled = false,
  compact = false,
  iconOnly = false,
}: {
  children: ReactNode
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  compact?: boolean
  iconOnly?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-9 items-center gap-2 px-2.5 text-left text-[11px] font-medium text-white/70 hover:bg-white/8 hover:text-white disabled:pointer-events-none disabled:opacity-30",
        compact && "min-w-0 flex-1 px-2",
        iconOnly && "flex-none justify-center px-2.5",
        active && "bg-blue-500/20 text-blue-300"
      )}
    >
      <span className="grid size-4 shrink-0 place-items-center">{children}</span>
      {!iconOnly && label}
    </button>
  )
}

function ZoomButton({
  children,
  label,
  onClick,
}: {
  children: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center text-white/70 hover:bg-white/8 hover:text-white"
    >
      {children}
    </button>
  )
}
