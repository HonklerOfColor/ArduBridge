"use client"

import { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import {
  formatParamOption,
  getParamDoc,
  matchParamOption,
  parseParamValues,
  type ParamValueOption,
} from "@/lib/mavlink/param-docs"
import { formatParamValue } from "@/lib/mavlink/params"
import { useParamStore } from "@/lib/stores/param-store"
import { cn } from "@/lib/utils"

const CUSTOM = "__custom__"

export function useStagedParam(name: string) {
  const param = useParamStore((s) => s.params[name])
  const draft = useParamStore((s) => s.drafts[name])
  const value = draft ?? param?.value ?? null
  const pending = draft != null
  const stage = (next: number) => useParamStore.getState().setDraft(name, next)
  return { param, value, pending, stage }
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === "-" || trimmed === "." || trimmed === "-.") return null
  const hex = trimmed.match(/^0x([0-9a-f]+)$/i)
  if (hex) return Number.parseInt(hex[1], 16)
  const value = Number(trimmed.replace(",", "."))
  return Number.isFinite(value) ? value : null
}

export function ParamControl({
  name,
  fallback,
  options: optionsOverride,
  className,
  hideLabel = false,
  compact = false,
  label,
}: {
  name: string
  fallback?: ParamValueOption[]
  options?: ParamValueOption[]
  className?: string
  hideLabel?: boolean
  compact?: boolean
  label?: string
}) {
  const { param, value, pending, stage } = useStagedParam(name)
  const doc = getParamDoc(name)
  const docOptions = parseParamValues(doc?.values)
  const list = optionsOverride?.length
    ? optionsOverride
    : docOptions.length
      ? docOptions
      : (fallback ?? [])
  const selected = value == null ? undefined : matchParamOption(value, list)
  const [forceCustom, setForceCustom] = useState(false)
  const [text, setText] = useState(value == null ? "" : formatParamValue(value))
  const custom = forceCustom || (list.length > 0 && value != null && !selected)
  const title = label ?? doc?.displayName ?? name

  useEffect(() => {
    if (value == null) return
    setText(formatParamValue(value))
    if (matchParamOption(value, list)) setForceCustom(false)
  }, [value, name, list])

  const labelClass = compact
    ? "w-9 shrink-0 text-[11px] text-white/55"
    : "min-w-0 flex-1 truncate text-[11px] text-white/55"

  if (!param) {
    return (
      <div className={cn("flex min-w-0 items-center gap-2", className)}>
        {!hideLabel && (
          <span className={cn(labelClass, "text-white/45")}>{title}</span>
        )}
        <span className="font-mono text-[11px] text-white/25">—</span>
      </div>
    )
  }

  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {!hideLabel && (
        <span className={labelClass} title={doc?.description}>
          {title}
          {doc?.units ? <span className="text-white/30"> ({doc.units})</span> : null}
        </span>
      )}
      {list.length > 0 ? (
        <div className={cn("flex items-center gap-1.5", compact ? "min-w-0 flex-1" : "shrink-0")}>
          <select
            value={custom ? CUSTOM : formatParamValue(selected?.value ?? value ?? 0)}
            onChange={(event) => {
              if (event.target.value === CUSTOM) {
                setForceCustom(true)
                return
              }
              setForceCustom(false)
              stage(Number(event.target.value))
            }}
            className={cn(
              "h-7 rounded-md border bg-[#0b0e13] px-2 font-mono text-[11px] outline-none",
              compact ? "min-w-0 flex-1" : "max-w-[220px]",
              pending
                ? "border-amber-400/50 text-amber-300"
                : "border-white/10 text-sky-300"
            )}
          >
            {list.map((option) => (
              <option key={`${option.value}:${option.label}`} value={formatParamValue(option.value)}>
                {formatParamOption(option.value, [option], formatParamValue)}
              </option>
            ))}
            <option value={CUSTOM}>
              {custom && value != null ? `${formatParamValue(value)}: Custom` : "Custom"}
            </option>
          </select>
          {custom && (
            <Input
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                const next = parseNumber(event.target.value)
                if (next != null) stage(next)
              }}
              className="h-7 w-20 border-white/10 bg-transparent font-mono text-xs text-sky-300"
            />
          )}
        </div>
      ) : (
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            const next = parseNumber(event.target.value)
            if (next != null) stage(next)
          }}
          className={cn(
            "h-7 w-28 shrink-0 border-white/10 bg-[#0b0e13] font-mono text-xs",
            pending ? "text-amber-300" : "text-sky-300"
          )}
        />
      )}
    </div>
  )
}

export function StepControl({
  name,
  label,
  step = 0.01,
}: {
  name: string
  label: string
  step?: number
}) {
  const { value, pending, stage } = useStagedParam(name)
  const text = value == null ? "—" : formatParamValue(value)
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-[11px] text-white/55">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={value == null}
          onClick={() => value != null && stage(Number((value - step).toPrecision(6)))}
          className="grid size-6 place-items-center rounded border border-white/10 text-white/60 hover:bg-white/5"
        >
          −
        </button>
        <span
          className={cn(
            "w-16 text-center font-mono text-[11px]",
            pending ? "text-amber-300" : "text-sky-300"
          )}
        >
          {text}
        </span>
        <button
          type="button"
          disabled={value == null}
          onClick={() => value != null && stage(Number((value + step).toPrecision(6)))}
          className="grid size-6 place-items-center rounded border border-white/10 text-white/60 hover:bg-white/5"
        >
          +
        </button>
      </div>
    </div>
  )
}
