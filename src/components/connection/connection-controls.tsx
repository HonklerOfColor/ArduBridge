"use client"

import type { MouseEvent } from "react"
import { Loader2, Plane, Plug, Unplug } from "lucide-react"
import { toast } from "sonner"
import { AUTO_BAUD, BAUDRATES } from "@/lib/constants"
import { webSerialHint } from "@/lib/serial/manager"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"
import { cn } from "@/lib/utils"

export function ConnectionControls({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  const status = useConnectionStore((s) => s.status)
  const baudRate = useConnectionStore((s) => s.baudRate)
  const setBaudRate = useConnectionStore((s) => s.setBaudRate)
  const connectWithPort = useConnectionStore((s) => s.connectWithPort)
  const connectSitl = useConnectionStore((s) => s.connectSitl)
  const disconnect = useConnectionStore((s) => s.disconnect)

  const paramStatus = useParamStore((s) => s.status)
  const expectedCount = useParamStore((s) => s.expectedCount)
  const loadedCount = useParamStore((s) => Object.keys(s.params).length)

  const connected = status === "connected"
  const connecting = status === "connecting"
  const loadingParams = connected && paramStatus !== "ready"
  const countWidth = Math.max(String(expectedCount || 0).length, 4)
  const loadingLabel =
    expectedCount > 0
      ? `Loading ${String(loadedCount).padStart(countWidth, "\u2007")}/${expectedCount}`
      : "Loading"

  async function handleConnect(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()

    if (!window.isSecureContext) {
      const message =
        "Open http://localhost:3000 — Web Serial is blocked on LAN IPs like http://192.168.x.x"
      useConnectionStore.setState({ status: "error", error: message })
      toast.error(message)
      return
    }

    if (!navigator.serial?.requestPort) {
      const message = `Web Serial is not available. ${webSerialHint()}`
      useConnectionStore.setState({
        supported: false,
        status: "error",
        error: message,
      })
      toast.error(message)
      return
    }

    try {
      const port = await navigator.serial.requestPort()
      await connectWithPort(port)
    } catch (error) {
      const cancelled =
        error instanceof DOMException && error.name === "NotFoundError"
      const message = cancelled
        ? "No serial port was selected."
        : error instanceof Error
          ? error.message
          : "Could not request a serial port."
      useConnectionStore.setState({ status: "disconnected", error: message })
      toast.error(cancelled ? `${message} ${webSerialHint()}` : message)
    }
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <select
        aria-label="Baud rate"
        value={baudRate}
        disabled={connected || connecting}
        onChange={(event) => setBaudRate(Number(event.target.value))}
        className="h-8 min-w-[118px] rounded-lg border border-input bg-background px-2 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
      >
        <option value={AUTO_BAUD}>Auto</option>
        {BAUDRATES.map((rate) => (
          <option key={rate} value={rate}>
            {rate.toLocaleString("en-US")}
          </option>
        ))}
      </select>

      {connected && !loadingParams ? (
        <button
          type="button"
          onClick={() => void disconnect()}
          className={cn(
            "inline-flex h-8 min-w-[13rem] items-center justify-center gap-1.5 rounded-lg bg-destructive/20 px-2.5 text-sm font-medium text-destructive outline-none hover:bg-destructive/30 focus-visible:ring-3 focus-visible:ring-destructive/40",
            compact && "h-7 text-[0.8rem]"
          )}
        >
          <Unplug className="size-3.5" />
          Disconnect
        </button>
      ) : connected && loadingParams ? (
        <button
          type="button"
          onClick={() => void disconnect()}
          className={cn(
            "inline-flex h-8 min-w-[13rem] items-center justify-center gap-1.5 rounded-lg bg-amber-400/15 px-2.5 font-mono text-sm font-medium text-amber-200 tabular-nums outline-none hover:bg-amber-400/25 focus-visible:ring-3 focus-visible:ring-amber-400/40",
            compact && "h-7 text-[0.8rem]"
          )}
        >
          <Loader2 className="size-3.5 animate-spin" />
          {loadingLabel}
        </button>
      ) : (
        <button
          type="button"
          onClick={(event) => void handleConnect(event)}
          disabled={connecting}
          className={cn(
            "inline-flex h-8 min-w-[13rem] items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
            compact && "h-7 text-[0.8rem]"
          )}
        >
          {connecting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Plug className="size-3.5" />
          )}
          {connecting ? "Connecting" : "Connect"}
        </button>
      )}

      {!connected && (
        <button
          type="button"
          onClick={() => void connectSitl()}
          disabled={connecting}
          className={cn(
            "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 text-sm font-medium text-sky-200 outline-none hover:bg-sky-500/25 focus-visible:ring-3 focus-visible:ring-sky-400/40 disabled:opacity-50",
            compact && "h-7 text-[0.8rem]"
          )}
        >
          {connecting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Plane className="size-3.5" />
          )}
          SITL
        </button>
      )}
    </div>
  )
}

export function ConnectionDot({ className }: { className?: string }) {
  const status = useConnectionStore((s) => s.status)
  const connected = status === "connected"

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium",
        className
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          connected
            ? "animate-pulse bg-emerald-400 shadow-[0_0_8px_var(--color-emerald-400)]"
            : status === "connecting"
              ? "animate-pulse bg-amber-400"
              : "bg-muted-foreground/60"
        )}
      />
      {connected ? "Connected" : status === "connecting" ? "Connecting" : "Offline"}
    </span>
  )
}
