"use client"

import { FRAME_CLASSES, FRAME_TYPES } from "@/lib/settings/options"
import { useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { cn } from "@/lib/utils"

function FrameGlyph({ kind }: { kind: string }) {
  const dots: Record<string, [number, number][]> = {
    quad: [[20, 8], [32, 20], [20, 32], [8, 20]],
    hexa: [[20, 6], [32, 13], [32, 27], [20, 34], [8, 27], [8, 13]],
    octa: [[20, 5], [30, 10], [35, 20], [30, 30], [20, 35], [10, 30], [5, 20], [10, 10]],
    octaquad: [[12, 10], [28, 10], [12, 30], [28, 30], [8, 14], [32, 14], [8, 26], [32, 26]],
    tri: [[20, 8], [8, 30], [32, 30]],
    y6: [[20, 8], [18, 10], [8, 30], [10, 28], [32, 30], [30, 28]],
    plus: [[20, 8], [32, 20], [20, 32], [8, 20]],
    x: [[10, 10], [30, 10], [10, 30], [30, 30]],
    v: [[10, 10], [30, 10], [20, 30]],
    h: [[10, 10], [30, 10], [10, 30], [30, 30]],
  }
  const points = dots[kind] ?? dots.quad
  return (
    <svg viewBox="0 0 40 40" className="size-14">
      <circle cx="20" cy="20" r="3" fill="currentColor" />
      {points.map(([x, y], i) => (
        <g key={i}>
          <line x1="20" y1="20" x2={x} y2={y} stroke="currentColor" strokeWidth="1.4" />
          <circle cx={x} cy={y} r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </g>
      ))}
    </svg>
  )
}

function ChoiceGrid({
  items,
  value,
  onChange,
}: {
  items: { value: number; label: string; icon: string }[]
  value: number | null
  onChange: (value: number) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => {
        const active = value === item.value
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={cn(
              "flex flex-col items-center gap-2 rounded-lg border px-2 py-3 transition-colors",
              active
                ? "border-sky-500 bg-sky-500/10 text-sky-300"
                : "border-white/8 bg-black/20 text-white/45 hover:border-white/20 hover:text-white/70"
            )}
          >
            <FrameGlyph kind={item.icon} />
            <span className="text-[11px] font-medium">{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function FrameTab() {
  const frameClass = useStagedParam("FRAME_CLASS")
  const frameType = useStagedParam("FRAME_TYPE")

  return (
    <div className="space-y-3">
      <SettingsCard title="Frame Class" hint="Select the frame class that matches your drone">
        <ChoiceGrid
          items={FRAME_CLASSES}
          value={frameClass.value}
          onChange={frameClass.stage}
        />
      </SettingsCard>
      <SettingsCard title="Frame Type" hint="Select the motor layout pattern">
        <ChoiceGrid
          items={FRAME_TYPES}
          value={frameType.value}
          onChange={frameType.stage}
        />
      </SettingsCard>
    </div>
  )
}
