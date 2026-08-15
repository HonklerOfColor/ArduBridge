"use client"

import Image from "next/image"
import { useRef, useState } from "react"
import {
  OSD_COLS,
  OSD_ROWS,
  osdPreviewText,
  type OsdItem,
} from "@/lib/settings/osd-elements"
import { useParamStore } from "@/lib/stores/param-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

type Placed = {
  key: string
  label: string
  x: number
  y: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function OsdCanvas({
  screen,
  items,
}: {
  screen: number
  items: OsdItem[]
}) {
  const drafts = useParamStore((s) => s.drafts)
  const params = useParamStore((s) => s.params)
  const telemetry = useTelemetryStore((s) => s)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  const placed: Placed[] = items.flatMap((item) => {
    const en =
      drafts[`OSD${screen}_${item.key}_EN`] ?? params[`OSD${screen}_${item.key}_EN`]?.value
    if (en !== 1) return []
    const x =
      drafts[`OSD${screen}_${item.key}_X`] ?? params[`OSD${screen}_${item.key}_X`]?.value ?? 0
    const y =
      drafts[`OSD${screen}_${item.key}_Y`] ?? params[`OSD${screen}_${item.key}_Y`]?.value ?? 0
    return [{ key: item.key, label: item.label, x, y }]
  })

  const moveTo = (key: string, clientX: number, clientY: number) => {
    const box = canvasRef.current?.getBoundingClientRect()
    if (!box) return
    const col = clamp(Math.floor(((clientX - box.left) / box.width) * OSD_COLS), 0, OSD_COLS - 1)
    const row = clamp(Math.floor(((clientY - box.top) / box.height) * OSD_ROWS), 0, OSD_ROWS - 1)
    const store = useParamStore.getState()
    const xName = `OSD${screen}_${key}_X`
    const yName = `OSD${screen}_${key}_Y`
    if (store.params[xName]) store.setDraft(xName, col)
    if (store.params[yName]) store.setDraft(yName, row)
  }

  return (
    <div
      ref={canvasRef}
      className="relative aspect-video w-full select-none overflow-hidden rounded-md bg-black"
    >
      <Image
        src="/osd-background.png"
        alt=""
        fill
        sizes="100vw"
        className="object-cover"
        draggable={false}
        priority
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgb(125 211 252 / 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgb(125 211 252 / 0.28) 1px, transparent 1px)",
          backgroundSize: `calc(100% / ${OSD_COLS}) calc(100% / ${OSD_ROWS})`,
        }}
      />
      {placed.map((item) => {
        const text = osdPreviewText(item.key, telemetry)
        return (
          <button
            key={item.key}
            type="button"
            onPointerDown={(event) => {
              event.preventDefault()
              event.currentTarget.setPointerCapture(event.pointerId)
              setDragging(item.key)
              moveTo(item.key, event.clientX, event.clientY)
            }}
            onPointerMove={(event) => {
              if (dragging !== item.key) return
              moveTo(item.key, event.clientX, event.clientY)
            }}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
            className={cn(
              "absolute z-10 cursor-grab px-[1px] text-left leading-none whitespace-nowrap active:cursor-grabbing",
              dragging === item.key && "z-20"
            )}
            style={{
              left: `${(item.x / OSD_COLS) * 100}%`,
              top: `${(item.y / OSD_ROWS) * 100}%`,
              fontFamily: 'ui-monospace, "Lucida Console", monospace',
              fontSize: "clamp(10px, 1.7vw, 15px)",
              fontWeight: 700,
              color: "#fff",
              textShadow:
                "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 2px #000",
            }}
            title={`${item.label}  ${item.x},${item.y}`}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}
