import { useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Section({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2">
        <span className="h-3 w-0.5 rounded-full bg-blue-500" />
        <h3 className="text-[11px] font-semibold tracking-wide text-white/70">
          {title}
        </h3>
      </div>
      {children}
    </section>
  )
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  digits = 1,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: string
  digits?: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value.toFixed(digits)

  const commit = (raw: string) => {
    const parsed = Number(raw.replace(",", "."))
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed))
      const steps = Math.round(clamped / step) * step
      const next = Number(steps.toFixed(6))
      onChange(next)
    }
    setDraft(null)
  }

  return (
    <label className="block space-y-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12px] text-white/70">{label}</span>
        <span className="flex items-baseline gap-1 font-mono text-[12px] font-semibold text-blue-400">
          <input
            type="text"
            inputMode="decimal"
            value={shown}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => {
              setDraft(value.toFixed(digits))
              event.currentTarget.select()
            }}
            onBlur={() => {
              if (draft != null) commit(draft)
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
              if (event.key === "Escape") setDraft(null)
            }}
            className="w-14 bg-transparent text-right tabular-nums outline-none ring-0 focus:rounded-sm focus:bg-white/8 focus:ring-1 focus:ring-blue-500/50"
          />
          <span>{unit}</span>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mission-slider w-full"
      />
    </label>
  )
}

export function CheckRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
      <span className="text-[12px] text-white/70">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 rounded border-white/30 bg-transparent accent-blue-500"
      />
    </label>
  )
}

export function NativeSelect({
  value,
  onChange,
  options,
  className,
}: {
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  className?: string
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        "h-8 w-full rounded-md border border-white/12 bg-white/5 px-2 text-[12px] text-white outline-none",
        className
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} className="bg-zinc-900">
          {option.label}
        </option>
      ))}
    </select>
  )
}
