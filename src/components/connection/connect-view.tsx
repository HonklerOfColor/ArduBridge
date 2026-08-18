"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Activity,
  AlertTriangle,
  Cable,
  Monitor,
  Radio,
  ShieldCheck,
  Usb,
} from "lucide-react"
import { ConnectionControls } from "@/components/connection/connection-controls"
import { SerialDiagnostics } from "@/components/connection/serial-diagnostics"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { AUTO_BAUD } from "@/lib/constants"
import { formatBytes, formatHexPreview } from "@/lib/format"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { cn } from "@/lib/utils"

export function ConnectView() {
  const status = useConnectionStore((s) => s.status)
  const supported = useConnectionStore((s) => s.supported)
  const portLabel = useConnectionStore((s) => s.portLabel)
  const baudRate = useConnectionStore((s) => s.baudRate)
  const detectedBaud = useConnectionStore((s) => s.detectedBaud)
  const error = useConnectionStore((s) => s.error)
  const bytesReceived = useConnectionStore((s) => s.bytesReceived)
  const lastRxAt = useConnectionStore((s) => s.lastRxAt)
  const rxPreview = useConnectionStore((s) => s.rxPreview)
  const messagesDecoded = useConnectionStore((s) => s.messagesDecoded)
  const authorizedPorts = useConnectionStore((s) => s.authorizedPorts)
  const refreshAuthorizedPorts = useConnectionStore(
    (s) => s.refreshAuthorizedPorts
  )
  const connectAuthorized = useConnectionStore((s) => s.connectAuthorized)

  useEffect(() => {
    void refreshAuthorizedPorts()
  }, [refreshAuthorizedPorts])

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (status !== "connected") return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [status])

  const hexPreview = useMemo(() => formatHexPreview(rxPreview), [rxPreview])
  const connected = status === "connected"
  const rxLive = connected && lastRxAt !== null && now - lastRxAt < 800

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline">Web Serial</Badge>
          <Badge variant="secondary">MAVLink 2 next</Badge>
        </div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
          Connect your flight controller
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground md:text-[15px]">
          Pair ArduBridge with an ArduPilot board over USB, or click{" "}
          <span className="font-medium text-foreground">SITL</span> to talk to a
          simulated ArduCopter (no flight controller required).
        </p>
      </div>

      <SerialDiagnostics />

      {!supported && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Web Serial is not available</p>
            <p className="mt-1 text-amber-100/80">
              Chrome and Edge work out of the box. In Brave enable{" "}
              <span className="font-mono">brave://flags/#brave-web-serial-api</span>,
              restart, then allow serial ports under{" "}
              <span className="font-mono">brave://settings/content/serialPorts</span>.
              Safari and Firefox do not support Web Serial.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="bg-card/80">
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2">
              <Usb className="size-4 text-primary" />
              Serial link
            </CardTitle>
            <CardDescription>
              Auto detects MAVLink baud. Telemetry radios are often 57600.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-medium">Port & baud rate</div>
                <p className="text-xs text-muted-foreground">
                  The browser will ask you to pick a serial device.
                </p>
              </div>
              <ConnectionControls />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                label="Status"
                value={connected ? "Connected" : "Idle"}
                accent={connected}
              />
              <Stat
                label="Baud"
                value={
                  detectedBaud
                    ? detectedBaud.toLocaleString("en-US")
                    : baudRate === AUTO_BAUD
                      ? "Auto"
                      : baudRate.toLocaleString("en-US")
                }
              />
              <Stat
                label="Device"
                value={portLabel ?? "None selected"}
                truncate
              />
            </div>

            {error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-medium">Authorized ports</h3>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => void refreshAuthorizedPorts()}
                >
                  Refresh
                </Button>
              </div>
              {authorizedPorts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                  No previously granted ports. Click Connect to choose a device.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {authorizedPorts.map((port, index) => (
                    <li
                      key={port.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {port.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Previously authorized in this browser
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={connected || status === "connecting"}
                        onClick={() => void connectAuthorized(index)}
                      >
                        Open
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="bg-card/80">
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <Activity className="size-4 text-primary" />
                Link monitor
              </CardTitle>
              <CardDescription>
                Raw serial plus decoded MAVLink frames.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-5">
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Received" value={formatBytes(bytesReceived)} />
                <Stat
                  label="Traffic"
                  value={rxLive ? "Receiving" : connected ? "Quiet" : "—"}
                  accent={rxLive}
                />
                <Stat
                  label="MAVLink"
                  value={String(messagesDecoded)}
                  accent={messagesDecoded > 0}
                />
              </div>
              <div
                className={cn(
                  "min-h-[148px] rounded-lg border bg-black/40 p-3 font-mono text-[11px] leading-relaxed break-all text-emerald-300/90",
                  connected ? "border-primary/20" : "border-border text-muted-foreground"
                )}
              >
                {hexPreview ||
                  "Waiting for serial data… MAVLink HEARTBEAT frames will appear here after the parser lands."}
              </div>
            </CardContent>
          </Card>

          <Card size="sm" className="bg-card/80">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="size-4 text-primary" />
                Before you connect
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 text-xs text-muted-foreground">
              <Tip icon={Monitor} text="Chrome, Edge, or Brave with Web Serial enabled" />
              <Tip icon={Cable} text="USB cable to the flight controller, not just power-only" />
              <Tip icon={Radio} text="Keep Mission Planner closed so it does not lock the port" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  accent,
  truncate,
}: {
  label: string
  value: string
  accent?: boolean
  truncate?: boolean
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
      <div className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </div>
      <div
        className={cn(
          "mt-1 text-sm font-medium",
          truncate && "truncate",
          accent && "text-primary"
        )}
      >
        {value}
      </div>
    </div>
  )
}

function Tip({
  icon: Icon,
  text,
}: {
  icon: typeof Monitor
  text: string
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span>{text}</span>
    </div>
  )
}
