"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  formatParamOption,
  getParamDoc,
  parseParamValues,
} from "@/lib/mavlink/param-docs"
import { formatParamValue } from "@/lib/mavlink/params"
import {
  rebootFlightController,
  setVehicleParam,
} from "@/lib/mavlink/session"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"

function formatChangeValue(name: string, value: number): string {
  const options = parseParamValues(getParamDoc(name)?.values)
  return formatParamOption(value, options, formatParamValue)
}

export function WriteParamsBar() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const drafts = useParamStore((s) => s.drafts)
  const params = useParamStore((s) => s.params)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const pending = useMemo(
    () => useParamStore.getState().pendingChanges(),
    [drafts, params]
  )

  useEffect(() => {
    if (!confirmOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !writing) setConfirmOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [confirmOpen, writing])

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
    <>
      <div className="flex flex-wrap gap-1.5">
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
    </>
  )
}
