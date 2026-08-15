"use client"

import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

const PX_PER_DEG = 2.8
const TAPE_SPAN = 90
const HEADING_LABELS: Record<number, string> = {
  0: "N",
  45: "NE",
  90: "O",
  135: "SE",
  180: "S",
  225: "SW",
  270: "W",
  315: "NW",
}

function wrapHeading(deg: number): number {
  return ((deg % 360) + 360) % 360
}

function headingOffset(deg: number, heading: number): number {
  return ((((deg - heading + 540) % 360) - 180) * PX_PER_DEG)
}

export function AttitudeIndicator() {
  const roll = useTelemetryStore((s) => s.roll)
  const pitch = useTelemetryStore((s) => s.pitch)
  const heading = useTelemetryStore((s) => s.heading)
  const altitude = useTelemetryStore((s) => s.altitude)
  const groundspeed = useTelemetryStore((s) => s.groundspeed)

  const pitchOffset = Math.max(-40, Math.min(40, pitch)) * 2.4

  return (
    <div className="relative h-full min-h-[220px] overflow-hidden bg-[#071018]">
      <svg viewBox="0 0 360 300" className="absolute inset-0 size-full">
        <defs>
          <clipPath id="ai-frame">
            <rect x="0" y="0" width="360" height="300" />
          </clipPath>
          <linearGradient id="ai-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4aa3ff" />
            <stop offset="100%" stopColor="#1a5fad" />
          </linearGradient>
          <linearGradient id="ai-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a7a32" />
            <stop offset="100%" stopColor="#1d3a16" />
          </linearGradient>
        </defs>

        <g clipPath="url(#ai-frame)">
          <g transform={`rotate(${-roll} 180 150)`}>
            <g transform={`translate(0 ${pitchOffset})`}>
              <rect x="-80" y="-260" width="520" height="410" fill="url(#ai-sky)" />
              <rect x="-80" y="150" width="520" height="410" fill="url(#ai-ground)" />
              <line x1="-80" y1="150" x2="440" y2="150" stroke="white" strokeWidth="2" />
              {[-30, -20, -10, 10, 20, 30].map((deg) => {
                const y = 150 - deg * 2.4
                const wide = Math.abs(deg) % 20 === 0
                return (
                  <g key={deg}>
                    <line
                      x1={wide ? 132 : 148}
                      y1={y}
                      x2={wide ? 228 : 212}
                      y2={y}
                      stroke="rgba(255,255,255,0.88)"
                      strokeWidth="1.3"
                    />
                    {wide && (
                      <text
                        x="124"
                        y={y + 3}
                        fill="white"
                        fontSize="10"
                        textAnchor="end"
                        fontFamily="ui-monospace, monospace"
                      >
                        {Math.abs(deg)}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          </g>
        </g>

        <path
          d="M108 150h46 M206 150h46 M172 150h16"
          fill="none"
          stroke="#f4d35e"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="180" cy="150" r="3" fill="#f4d35e" />
      </svg>

      <HeadingTape heading={heading} />
      <SpeedTape value={groundspeed} />
      <AltitudeTape value={altitude} />

      <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 gap-3 font-mono text-[10px] text-white/80">
        <span className="w-[7ch] text-center tabular-nums">R {roll.toFixed(1)}°</span>
        <span className="w-[7ch] text-center tabular-nums">P {pitch.toFixed(1)}°</span>
      </div>
    </div>
  )
}

function HeadingTape({ heading }: { heading: number }) {
  const hdg = wrapHeading(heading)
  const start = Math.floor((hdg - TAPE_SPAN) / 5) * 5
  const marks = Array.from({ length: (TAPE_SPAN * 2) / 5 + 1 }, (_, i) =>
    wrapHeading(start + i * 5)
  )

  return (
    <div className="absolute inset-x-0 top-0 z-20 h-9 overflow-hidden bg-[#6aaee0]/92 shadow-[inset_0_-1px_0_rgba(0,0,0,0.25)]">
      {marks.map((deg, index) => {
        const x = headingOffset(deg, hdg)
        const labeled = deg % 15 === 0
        const major = deg % 5 === 0
        const text = HEADING_LABELS[deg] ?? String(deg)
        const cardinal = deg === 0 || deg === 90 || deg === 180 || deg === 270
        return (
          <div
            key={`${deg}-${index}`}
            className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-between pt-0.5 pb-0"
            style={{ left: `calc(50% + ${x}px)` }}
          >
            {labeled ? (
              <span
                className={
                  cardinal
                    ? "rounded-sm bg-red-600 px-1 text-[10px] leading-none font-bold text-white"
                    : "text-[10px] leading-none font-semibold text-slate-800 [text-shadow:0_1px_0_rgba(255,255,255,0.35)]"
                }
              >
                {text}
              </span>
            ) : (
              <span className="h-2.5" />
            )}
            <span
              className="bg-slate-700/80"
              style={{
                width: labeled ? 2 : 1,
                height: labeled ? 8 : major ? 5 : 3,
              }}
            />
          </div>
        )
      })}

      <div className="absolute top-0 left-1/2 z-20 flex h-full w-9 -translate-x-1/2 flex-col items-center justify-center bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.25)]">
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-slate-400/70" />
        <span className="relative w-[3ch] text-center font-mono text-[12px] leading-none font-semibold text-slate-900 tabular-nums">
          {Math.round(hdg)}
        </span>
      </div>
    </div>
  )
}

function SpeedTape({ value }: { value: number | null }) {
  return (
    <VerticalTape
      side="left"
      label="GS"
      unit="m/s"
      value={value}
      step={2}
      pxPerUnit={8}
      digits={1}
      widthCh={5}
    />
  )
}

function AltitudeTape({ value }: { value: number | null }) {
  return (
    <VerticalTape
      side="right"
      label="ALT"
      unit="m"
      value={value}
      step={5}
      pxPerUnit={3.2}
      digits={1}
      widthCh={6}
    />
  )
}

function VerticalTape({
  side,
  label,
  unit,
  value,
  step,
  pxPerUnit,
  digits,
  widthCh,
}: {
  side: "left" | "right"
  label: string
  unit: string
  value: number | null
  step: number
  pxPerUnit: number
  digits: number
  widthCh: number
}) {
  const shown = value == null || !Number.isFinite(value) ? 0 : value
  const center = Math.round(shown / step) * step
  const marks = Array.from({ length: 17 }, (_, i) => center + (i - 8) * step)

  return (
    <div
      className={cn(
        "pointer-events-none absolute top-9 bottom-6 z-10 w-[4.25rem]",
        side === "left" ? "left-0" : "right-0"
      )}
    >
      <div className="relative h-full overflow-hidden bg-black/45">
        {marks.map((mark) => (
          <div
            key={mark}
            className={cn(
              "absolute flex w-full -translate-y-1/2 items-center",
              side === "left" ? "justify-end pr-1.5" : "justify-start pl-1.5"
            )}
            style={{ top: `calc(50% + ${(shown - mark) * pxPerUnit}px)` }}
          >
            <span className="font-mono text-[10px] text-white/80 tabular-nums">
              {mark.toFixed(0)}
            </span>
            <span
              className={cn(
                "h-px bg-white/50",
                side === "left" ? "ml-1 w-2" : "order-first mr-1 w-2"
              )}
            />
          </div>
        ))}

        <div
          className={cn(
            "absolute top-1/2 z-20 flex h-7 -translate-y-1/2 items-center bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.3)]",
            side === "left" ? "right-0 rounded-l-sm" : "left-0 rounded-r-sm"
          )}
        >
          <span
            className="px-1.5 text-center font-mono text-[12px] leading-none font-semibold text-slate-900 tabular-nums"
            style={{ width: `${widthCh}ch` }}
          >
            {shown.toFixed(digits)}
          </span>
        </div>
      </div>
      <div className="mt-0.5 text-center font-mono text-[9px] tracking-wide text-white/70 uppercase">
        {label} {unit}
      </div>
    </div>
  )
}
