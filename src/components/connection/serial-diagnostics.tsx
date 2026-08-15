"use client"

import { useEffect, useState } from "react"
import { AlertTriangle } from "lucide-react"

type Probe = {
  origin: string
  secure: boolean
  hasSerial: boolean
  hasRequestPort: boolean
}

function readProbe(): Probe {
  return {
    origin: window.location.origin,
    secure: window.isSecureContext,
    hasSerial: "serial" in navigator,
    hasRequestPort: typeof navigator.serial?.requestPort === "function",
  }
}

export function SerialDiagnostics() {
  const [probe, setProbe] = useState<Probe | null>(null)

  useEffect(() => {
    setProbe(readProbe())
  }, [])

  if (!probe) return null

  const blocked = !probe.secure || !probe.hasRequestPort

  return (
    <div
      className={
        blocked
          ? "rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-50"
          : "rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
      }
    >
      {blocked && (
        <div className="mb-2 flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Serial picker cannot open here</p>
            <p className="mt-1 text-amber-100/80">
              Web Serial only works on <span className="font-mono">https://</span>{" "}
              or <span className="font-mono">http://localhost</span>. Mico works
              because it is HTTPS. Open{" "}
              <a className="underline" href="http://localhost:3000/connect">
                http://localhost:3000/connect
              </a>
              , not the LAN IP.
            </p>
          </div>
        </div>
      )}
      <div className="grid gap-1 font-mono text-[11px] text-muted-foreground sm:grid-cols-2">
        <div>origin: {probe.origin}</div>
        <div>secureContext: {String(probe.secure)}</div>
        <div>navigator.serial: {String(probe.hasSerial)}</div>
        <div>requestPort: {String(probe.hasRequestPort)}</div>
      </div>
    </div>
  )
}
