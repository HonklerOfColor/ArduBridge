"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  ChevronRight,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  formatParamOption,
  getParamDoc,
  matchParamOption,
  parseParamValues,
} from "@/lib/mavlink/param-docs"
import {
  formatParamValue,
  parseParamFile,
  serializeParamFile,
  type VehicleParam,
} from "@/lib/mavlink/params"
import {
  rebootFlightController,
  requestParamList,
  resetParamsToDefault,
  setVehicleParam,
} from "@/lib/mavlink/session"
import { useConnectionStore } from "@/lib/stores/connection-store"
import {
  groupedParams,
  useParamStore,
  type ParamTreeChild,
} from "@/lib/stores/param-store"
import { cn } from "@/lib/utils"

export function ParametersView() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const status = useParamStore((s) => s.status)
  const params = useParamStore((s) => s.params)
  const expectedCount = useParamStore((s) => s.expectedCount)
  const search = useParamStore((s) => s.search)
  const onlyChanged = useParamStore((s) => s.onlyChanged)
  const drafts = useParamStore((s) => s.drafts)
  const fileRef = useRef<HTMLInputElement>(null)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const pending = useMemo(
    () => useParamStore.getState().pendingChanges(),
    [drafts, params]
  )
  const loaded = Object.keys(params).length
  const progress =
    expectedCount > 0
      ? Math.min(100, (loaded / expectedCount) * 100)
      : status === "loading"
        ? 6
        : loaded > 0
          ? 100
          : 0
  const groups = useMemo(
    () => groupedParams(params, search, onlyChanged, drafts),
    [params, search, onlyChanged, drafts]
  )

  useEffect(() => {
    if (connected && status === "idle") void requestParamList()
  }, [connected, status])

  useEffect(() => {
    if (!confirmOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !writing) setConfirmOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [confirmOpen, writing])

  const toggleGroup = (group: string) => {
    setOpenGroups((current) => ({ ...current, [group]: !current[group] }))
  }

  const exportParams = () => {
    const blob = new Blob([serializeParamFile(Object.values(params))], {
      type: "text/plain",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "ardubridge.param"
    link.click()
    URL.revokeObjectURL(url)
  }

  const loadParams = async (file: File) => {
    const rows = parseParamFile(await file.text())
    if (!rows.length) {
      toast.error("No parameters found in file")
      return
    }
    let staged = 0
    for (const row of rows) {
      const current = params[row.name]
      if (!current) continue
      useParamStore.getState().setDraft(row.name, row.value)
      staged += 1
    }
    toast.success(`Staged ${staged} parameters · review with Write Params`)
  }

  const writePending = async () => {
    const changes = useParamStore.getState().pendingChanges()
    if (!changes.length) return
    setWriting(true)
    const written: string[] = []
    try {
      for (const change of changes) {
        await setVehicleParam(change.name, change.newValue, change.type)
        written.push(change.name)
      }
      toast.success(`Wrote ${written.length} parameters`)
      setConfirmOpen(false)
    } catch {
      toast.error("Could not write parameters")
    } finally {
      if (written.length) useParamStore.getState().acceptWritten(written)
      setWriting(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0b0e13] p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-white">Parameters</h1>
          <p className="text-xs text-white/40">
            {loaded === 0
              ? "No parameters loaded"
              : `${loaded}${expectedCount ? ` / ${expectedCount}` : ""} parameters`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={onlyChanged ? "default" : "outline"}
            onClick={() => useParamStore.getState().setOnlyChanged(!onlyChanged)}
          >
            Not Default
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!connected}
            onClick={() => void requestParamList()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!connected}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="size-3.5" />
            Load Params
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loaded === 0}
            onClick={exportParams}
          >
            <Download className="size-3.5" />
            Export Params
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!connected}
            onClick={() => {
              if (!window.confirm("Reset all parameters to firmware defaults?")) return
              void resetParamsToDefault().then(() =>
                toast.message("Reset requested · refresh after reboot")
              )
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset to Defaults
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!connected}
            onClick={() => {
              if (!window.confirm("Reboot the flight controller?")) return
              void rebootFlightController().then(() => toast.message("Reboot sent"))
            }}
          >
            Reboot FC
          </Button>
          <Button
            size="sm"
            disabled={!connected || pending.length === 0 || writing}
            onClick={() => setConfirmOpen(true)}
          >
            Write Params{pending.length > 0 ? ` (${pending.length})` : ""}
          </Button>
        </div>
      </div>

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-white/35" />
        <Input
          value={search}
          onChange={(event) => useParamStore.getState().setSearch(event.target.value)}
          placeholder="Search name, description or value..."
          className="h-9 border-white/10 bg-black/40 pl-8 text-sm"
        />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".param,.txt,.parm"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void loadParams(file)
          event.target.value = ""
        }}
      />

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-white/8 border-t-transparent bg-[#10141c]">
        <div className="absolute inset-x-0 top-0 z-10 h-[2px] overflow-hidden rounded-t-lg bg-white/10">
          <div
            className={cn(
              "h-full transition-[width] duration-200 ease-out",
              progress >= 100 ? "bg-lime-400" : "bg-sky-400"
            )}
            style={{ width: `${connected ? progress : 0}%` }}
          />
        </div>
        <div className="h-full overflow-auto">
        {!connected && (
          <div className="grid h-full place-items-center text-sm text-white/40">
            Connect a flight controller to load parameters
          </div>
        )}
        {connected && status === "loading" && loaded === 0 && (
          <div className="grid h-full place-items-center text-sm text-white/40">
            Requesting parameters…
          </div>
        )}
        {connected && groups.length === 0 && loaded > 0 && (
          <div className="grid h-40 place-items-center text-sm text-white/40">
            No matching parameters
          </div>
        )}
        {connected &&
          groups.map((child) =>
            child.type === "group" ? (
              <ParamGroup
                key={child.id}
                node={child}
                openGroups={openGroups}
                forceOpen={Boolean(search)}
                onToggle={toggleGroup}
              />
            ) : (
              <ParamRow key={child.param.name} param={child.param} />
            )
          )}
        </div>
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
          onClick={() => {
            if (!writing) setConfirmOpen(false)
          }}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-xl flex-col rounded-lg border border-white/10 bg-[#10141c] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-b border-white/8 px-4 py-3">
              <h2 className="text-sm font-semibold text-white">Write Parameters</h2>
              <p className="mt-1 text-xs text-white/45">
                {pending.length} parameter{pending.length === 1 ? "" : "s"} will be
                written to the flight controller.
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-4 py-2">
              <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b border-white/8 py-1.5 text-[10px] font-semibold tracking-wide text-white/40 uppercase">
                <span>Parameter</span>
                <span>Old</span>
                <span>New</span>
              </div>
              {pending.map((change) => (
                <div
                  key={change.name}
                  className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b border-white/5 py-2 text-[11px]"
                >
                  <span className="truncate font-mono font-semibold text-white">
                    {change.name}
                  </span>
                  <span className="truncate font-mono text-white/45">
                    {formatChangeValue(change.name, change.oldValue)}
                  </span>
                  <span className="truncate font-mono text-sky-300">
                    {formatChangeValue(change.name, change.newValue)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-white/8 px-4 py-3">
              <Button
                size="sm"
                variant="outline"
                disabled={writing}
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button size="sm" disabled={writing} onClick={() => void writePending()}>
                {writing ? "Writing…" : `Write ${pending.length} Params`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function formatChangeValue(name: string, value: number): string {
  const options = parseParamValues(getParamDoc(name)?.values)
  return formatParamOption(value, options, formatParamValue)
}

function ParamGroup({
  node,
  openGroups,
  forceOpen,
  onToggle,
  nested = false,
}: {
  node: Extract<ParamTreeChild, { type: "group" }>
  openGroups: Record<string, boolean>
  forceOpen: boolean
  onToggle: (id: string) => void
  nested?: boolean
}) {
  const open = openGroups[node.id] || forceOpen
  return (
    <div className={cn(!nested && "border-b border-white/6")}>
      <button
        type="button"
        onClick={() => onToggle(node.id)}
        className={cn(
          "flex w-full items-center gap-2 py-2 text-left hover:bg-white/4",
          nested ? "px-3 pl-7" : "px-3 py-2.5"
        )}
      >
        <ChevronRight
          className={cn(
            "size-3.5 text-white/40 transition-transform",
            open && "rotate-90"
          )}
        />
        <span
          className={cn(
            "font-semibold tracking-wide text-white",
            nested ? "font-mono text-[12px]" : "text-[13px] uppercase"
          )}
        >
          {node.label}
        </span>
        <span className="ml-auto text-[11px] text-white/35">{node.count}</span>
      </button>
      {open && (
        <div className={cn(nested ? "bg-black/10" : "border-t border-white/5 bg-black/20")}>
          {node.children.map((child) =>
            child.type === "group" ? (
              <ParamGroup
                key={child.id}
                node={child}
                openGroups={openGroups}
                forceOpen={forceOpen}
                onToggle={onToggle}
                nested
              />
            ) : (
              <ParamRow key={child.param.name} param={child.param} nested={nested} />
            )
          )}
        </div>
      )}
    </div>
  )
}

const CUSTOM_VALUE = "__custom__"

function ParamRow({
  param,
  nested = false,
}: {
  param: VehicleParam
  nested?: boolean
}) {
  const staged = useParamStore((s) => s.drafts[param.name])
  const shown = staged ?? param.value
  const [text, setText] = useState(formatParamValue(shown))
  const [forceCustom, setForceCustom] = useState(false)
  const pending = staged != null
  const doc = getParamDoc(param.name)
  const options = parseParamValues(doc?.values)
  const selected = matchParamOption(shown, options)
  const custom = forceCustom || (options.length > 0 && !selected)
  const summary = [doc?.units, doc?.displayName !== param.name ? doc?.displayName : null]
    .filter(Boolean)
    .join(" ")

  useEffect(() => {
    setText(formatParamValue(shown))
    if (matchParamOption(shown, parseParamValues(getParamDoc(param.name)?.values))) {
      setForceCustom(false)
    }
  }, [shown, param.name])

  const stage = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") return
    const value = Number(trimmed)
    if (!Number.isFinite(value)) return
    useParamStore.getState().setDraft(param.name, value)
  }

  return (
    <div
      className={cn(
        "flex items-start gap-3 border-b border-white/4 py-2 last:border-b-0",
        nested ? "pl-10 pr-3" : "px-3"
      )}
    >
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "truncate font-mono text-[12px] font-semibold",
            pending && "text-amber-300"
          )}
        >
          {param.name}
          {summary && (
            <span className="ml-2 font-sans text-[11px] font-normal text-white/40">
              {summary}
            </span>
          )}
        </div>
        {doc?.description && (
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/40">
            {doc.description}
          </p>
        )}
        {doc?.range && (options.length === 0 || custom) && (
          <div className="mt-0.5 text-[10px] text-white/30">Range: {doc.range}</div>
        )}
      </div>
      {options.length > 0 ? (
        <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
          <select
            value={custom ? CUSTOM_VALUE : formatParamValue(selected?.value ?? shown)}
            onChange={(event) => {
              if (event.target.value === CUSTOM_VALUE) {
                setForceCustom(true)
                setText(formatParamValue(shown))
                return
              }
              setForceCustom(false)
              stage(event.target.value)
            }}
            className="h-7 max-w-[200px] rounded-md border border-white/10 bg-[#0b0e13] px-2 font-mono text-[11px] text-sky-300 outline-none focus:border-sky-400/50"
          >
            {options.map((option) => (
              <option key={`${option.value}:${option.label}`} value={formatParamValue(option.value)}>
                {formatParamOption(option.value, [option], formatParamValue)}
              </option>
            ))}
            <option value={CUSTOM_VALUE}>
              {custom ? `${formatParamValue(shown)}: Custom` : "Custom"}
            </option>
          </select>
          {custom && (
            <Input
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                stage(event.target.value)
              }}
              className="h-7 w-24 border-white/10 bg-transparent font-mono text-xs text-sky-300"
            />
          )}
        </div>
      ) : (
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            stage(event.target.value)
          }}
          className="mt-0.5 h-7 w-28 shrink-0 border-white/10 bg-transparent font-mono text-xs text-sky-300"
        />
      )}
    </div>
  )
}
