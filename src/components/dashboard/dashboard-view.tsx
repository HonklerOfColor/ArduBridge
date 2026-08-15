"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"
import dynamic from "next/dynamic"
import { AttitudeIndicator } from "@/components/dashboard/attitude-indicator"
import { ChannelBars } from "@/components/dashboard/channel-bars"
import { DashPanel } from "@/components/dashboard/dash-panel"
import {
  DEFAULT_DASH_ORDER,
  DEFAULT_DASH_SIZES,
  DASH_PANEL_TITLE,
  GRID_COLS,
  clampSize,
  loadDashLayout,
  movePanelBefore,
  saveDashLayout,
  type DashPanelId,
  type DashSizes,
  type ResizeEdge,
} from "@/components/dashboard/panel-layout"
import { SensorsPanel } from "@/components/dashboard/sensors-panel"
import { Vehicle3d } from "@/components/dashboard/vehicle-3d"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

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

type ResizeSession = {
  id: DashPanelId
  edge: ResizeEdge
  startX: number
  startY: number
  startCols: number
  startRows: number
  colWidth: number
  rowHeight: number
}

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

  const gridRef = useRef<HTMLDivElement>(null)
  const [order, setOrder] = useState<DashPanelId[]>(DEFAULT_DASH_ORDER)
  const [sizes, setSizes] = useState<DashSizes>(DEFAULT_DASH_SIZES)
  const [active, setActive] = useState<DashPanelId | null>(null)
  const [over, setOver] = useState<DashPanelId | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const [resize, setResize] = useState<ResizeSession | null>(null)
  const orderRef = useRef(order)
  const sizesRef = useRef(sizes)
  const activeRef = useRef<DashPanelId | null>(null)
  const overRef = useRef<DashPanelId | null>(null)
  orderRef.current = order
  sizesRef.current = sizes
  activeRef.current = active
  overRef.current = over

  useEffect(() => {
    const layout = loadDashLayout()
    setOrder(layout.order)
    setSizes(layout.sizes)
  }, [])

  useEffect(() => {
    if (!active) return
    const previousUserSelect = document.body.style.userSelect
    const previousCursor = document.body.style.cursor
    document.body.style.userSelect = "none"
    document.body.style.cursor = "grabbing"

    const onMove = (event: PointerEvent) => {
      setPointer({ x: event.clientX, y: event.clientY })
      const node = document.elementFromPoint(event.clientX, event.clientY)
      const panel = node?.closest("[data-dash-panel]")
      const id = panel?.getAttribute("data-dash-panel")
      setOver(id && id !== activeRef.current ? (id as DashPanelId) : null)
    }

    const onUp = () => {
      const from = activeRef.current
      const to = overRef.current
      if (from && to) {
        const next = movePanelBefore(orderRef.current, from, to)
        setOrder(next)
        saveDashLayout(next, sizesRef.current)
      }
      setActive(null)
      setOver(null)
      setPointer(null)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    return () => {
      document.body.style.userSelect = previousUserSelect
      document.body.style.cursor = previousCursor
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }
  }, [active])

  useEffect(() => {
    if (!resize) return
    const previousUserSelect = document.body.style.userSelect
    const previousCursor = document.body.style.cursor
    document.body.style.userSelect = "none"
    document.body.style.cursor =
      resize.edge === "e" ? "ew-resize" : resize.edge === "s" ? "ns-resize" : "nwse-resize"

    const onMove = (event: PointerEvent) => {
      const dx = event.clientX - resize.startX
      const dy = event.clientY - resize.startY
      const next = {
        cols: resize.startCols,
        rows: resize.startRows,
      }
      if (resize.edge !== "s") {
        next.cols = resize.startCols + dx / Math.max(resize.colWidth, 1)
      }
      if (resize.edge !== "e") {
        next.rows = resize.startRows + dy / Math.max(resize.rowHeight, 1)
      }
      const clamped = clampSize(next)
      setSizes((current) => {
        const prev = current[resize.id]
        if (prev.cols === clamped.cols && prev.rows === clamped.rows) return current
        return { ...current, [resize.id]: clamped }
      })
    }

    const onUp = () => {
      saveDashLayout(orderRef.current, sizesRef.current)
      setResize(null)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    return () => {
      document.body.style.userSelect = previousUserSelect
      document.body.style.cursor = previousCursor
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }
  }, [resize])

  const onHandlePointerDown = useCallback(
    (id: DashPanelId) => (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || resize) return
      event.preventDefault()
      event.stopPropagation()
      setActive(id)
      setPointer({ x: event.clientX, y: event.clientY })
    },
    [resize]
  )

  const onResizePointerDown = useCallback(
    (id: DashPanelId) => (edge: ResizeEdge) => (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || active) return
      event.preventDefault()
      event.stopPropagation()
      const grid = gridRef.current
      const panel = event.currentTarget.closest("[data-dash-panel]")
      if (!grid || !(panel instanceof HTMLElement)) return
      const size = sizesRef.current[id]
      const gap = Number.parseFloat(getComputedStyle(grid).rowGap) || 8
      const colWidth = (grid.clientWidth - gap * (GRID_COLS - 1)) / GRID_COLS
      const rowHeight = panel.clientHeight / Math.max(size.rows, 1)
      setResize({
        id,
        edge,
        startX: event.clientX,
        startY: event.clientY,
        startCols: size.cols,
        startRows: size.rows,
        colWidth,
        rowHeight,
      })
    },
    [active]
  )

  const panels: Record<DashPanelId, { bodyClassName?: string; content: ReactNode }> = {
    "3d": { bodyClassName: "bg-[#0c1118]", content: <Vehicle3d /> },
    hud: { bodyClassName: "p-0", content: <AttitudeIndicator /> },
    sensors: { bodyClassName: "p-0", content: <SensorsPanel /> },
    rc: {
      content: (
        <ChannelBars
          values={rcChannels}
          prefix="CH"
          emptyLabel="No RC Receiver Detected"
        />
      ),
    },
    motors: {
      content: <ChannelBars values={motorValues} prefix="M" count={motorCount} />,
    },
    map: { bodyClassName: "p-0", content: <LiveMap /> },
  }

  return (
    <div className="h-full min-h-0 bg-[#0b0e13] p-2">
      <div
        ref={gridRef}
        className="grid h-full min-h-0 grid-cols-1 grid-flow-row auto-rows-auto gap-2 xl:grid-flow-dense xl:grid-cols-12 xl:auto-rows-[minmax(0,1fr)]"
      >
        {order.map((id) => {
          const panel = panels[id]
          const size = sizes[id]
          return (
            <DashPanel
              key={id}
              panelId={id}
              title={DASH_PANEL_TITLE[id]}
              className={cn(
                "h-full min-h-[160px] xl:min-h-0",
                "xl:[grid-column:var(--dash-cols)] xl:[grid-row:var(--dash-rows)]"
              )}
              style={
                {
                  "--dash-cols": `span ${size.cols}`,
                  "--dash-rows": `span ${size.rows}`,
                } as CSSProperties
              }
              bodyClassName={panel.bodyClassName}
              dragging={active === id}
              dropTarget={over === id}
              resizing={resize?.id === id}
              onDragHandlePointerDown={onHandlePointerDown(id)}
              onResizePointerDown={onResizePointerDown(id)}
            >
              {panel.content}
            </DashPanel>
          )
        })}
      </div>

      {active && pointer && (
        <div
          className="pointer-events-none fixed z-50 rounded-md border border-sky-400/40 bg-[#10141c] px-2.5 py-1 text-[11px] tracking-[0.16em] text-white/80 uppercase shadow-lg"
          style={{ left: pointer.x + 14, top: pointer.y + 14 }}
        >
          {DASH_PANEL_TITLE[active]}
        </div>
      )}
    </div>
  )
}
