"use client"

import { useEffect, useMemo, useRef } from "react"
import { AlertTriangle, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { SettingsCard } from "@/components/settings/settings-card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ATC_RAT_PARAM_NAMES,
  axisLabel,
  autotuneModeFor,
  evaluateAutotuneSafety,
  pidDeltaPercent,
  snapshotRatePids,
  type AutotuneAxis,
  type AutotuneStatus,
} from "@/lib/mavlink/autotune"
import { formatParamValue } from "@/lib/mavlink/params"
import {
  requestRatePidParams,
  setFlightMode,
  setVehicleParam,
} from "@/lib/mavlink/session"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import {
  axesFromParamStore,
  useAutotuneStore,
} from "@/lib/stores/useAutotuneStore"
import { cn } from "@/lib/utils"

const STATUS_LABEL: Record<AutotuneStatus, string> = {
  idle: "Idle",
  preparing: "Preparing",
  running: "Running",
  complete: "Complete",
  failed: "Failed",
  cancelled: "Cancelled",
}

function statusBadgeClass(status: AutotuneStatus): string {
  switch (status) {
    case "running":
      return "border-transparent bg-sky-600 text-white"
    case "preparing":
      return "border-transparent bg-amber-500/20 text-amber-200"
    case "complete":
      return "border-transparent bg-emerald-500/20 text-emerald-300"
    case "failed":
      return "border-transparent bg-destructive/20 text-destructive"
    case "cancelled":
      return "border-transparent bg-white/10 text-white/60"
    default:
      return "border-white/15 bg-white/5 text-white/70"
  }
}

function severityClass(severity: number): string {
  if (severity <= 3) return "text-rose-300"
  if (severity === 4) return "text-amber-200"
  if (severity === 5) return "text-sky-300"
  if (severity >= 7) return "text-white/35"
  return "text-white/70"
}

function formatDelta(delta: number | null): string {
  if (delta == null) return "—"
  const rounded = Math.abs(delta) < 0.05 ? 0 : delta
  const sign = rounded > 0 ? "+" : ""
  return `${sign}${rounded.toFixed(1)}%`
}

export function AutotuneTab() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const params = useParamStore((s) => s.params)
  const paramStatus = useParamStore((s) => s.status)
  const armed = useTelemetryStore((s) => s.armed)
  const onGround = useTelemetryStore((s) => s.onGround)
  const altitude = useTelemetryStore((s) => s.altitude)
  const flightMode = useTelemetryStore((s) => s.flightMode)
  const customMode = useTelemetryStore((s) => s.customMode)
  const vehicleType = useTelemetryStore((s) => s.vehicleType)
  const vehicleClass = classifyVehicle(vehicleType).class

  const status = useAutotuneStore((s) => s.status)
  const logs = useAutotuneStore((s) => s.logs)
  const axisProgress = useAutotuneStore((s) => s.axisProgress)
  const currentAxis = useAutotuneStore((s) => s.currentAxis)
  const storedAxes = useAutotuneStore((s) => s.enabledAxes)
  const enabledAxes = status === "idle" ? axesFromParamStore(params) : storedAxes
  const before = useAutotuneStore((s) => s.before)
  const after = useAutotuneStore((s) => s.after)
  const writing = useAutotuneStore((s) => s.writing)
  const logEndRef = useRef<HTMLDivElement>(null)

  const safety = useMemo(
    () =>
      evaluateAutotuneSafety({
        connected,
        onGround,
        armed,
        altitude,
        flightMode,
        vehicleClass,
        paramsReady: paramStatus === "ready" || Object.keys(params).length > 0,
        status,
      }),
    [
      altitude,
      armed,
      connected,
      flightMode,
      onGround,
      paramStatus,
      params,
      status,
      vehicleClass,
    ]
  )

  const rows = useMemo(() => {
    return ATC_RAT_PARAM_NAMES.filter((name) => before[name] != null || after[name] != null).map(
      (name) => {
        const prev = before[name]
        const next = after[name]
        const delta =
          prev != null && next != null ? pidDeltaPercent(prev, next) : null
        return { name, prev, next, delta, changed: delta != null && Math.abs(delta) > 0.05 }
      }
    )
  }, [after, before])

  const changedRows = rows.filter((row) => row.changed)

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: "end" })
  }, [logs])

  useEffect(() => {
    if (status !== "complete") return
    useAutotuneStore.getState().captureAfter(params)
  }, [params, status])

  const startTune = async () => {
    if (!safety.canStart) return
    if (
      !window.confirm(
        "Autotune ändert die Rate-PIDs im Flug und kann den Copter hart zucken lassen.\n\nNur mit ausreichend Platz, guter GPS-Qualität und Bereitschaft zum Eingreifen starten."
      )
    ) {
      return
    }

    const snapshot = snapshotRatePids(params)
    if (Object.keys(snapshot).length === 0) {
      toast.error("Keine ATC_RAT_* Parameter gefunden")
      return
    }

    const mode = autotuneModeFor(vehicleType)
    if (mode == null) {
      toast.error("Autotune-Modus für dieses Fahrzeug unbekannt")
      return
    }

    useAutotuneStore.getState().begin({
      before: snapshot,
      previousMode: customMode,
      enabledAxes: axesFromParamStore(params),
    })

    try {
      await setFlightMode(mode)
      useAutotuneStore
        .getState()
        .appendLog(6, `AUTOTUNE-Modus gesendet (${mode}). Hebe ab, sobald es sicher ist.`)
      toast.message("Autotune vorbereitet — nach dem Start beginnt der Tune")
    } catch {
      useAutotuneStore.getState().appendLog(3, "Moduswechsel fehlgeschlagen")
      toast.error("Autotune-Modus konnte nicht gesetzt werden")
    }
  }

  const cancelTune = async () => {
    const previous = useAutotuneStore.getState().previousMode
    const fallback = vehicleClass === "vtol" ? 18 : 2
    try {
      await setFlightMode(previous ?? fallback)
      useAutotuneStore.getState().markCancelled("Autotune abgebrochen — vorheriger Modus angefordert.")
      toast.message("Autotune abgebrochen")
    } catch {
      toast.error("Moduswechsel fehlgeschlagen")
    }
  }

  const writeSnapshot = async (values: Record<string, number>, label: string) => {
    const store = useAutotuneStore.getState()
    store.setWriting(true)
    try {
      let written = 0
      for (const [name, value] of Object.entries(values)) {
        const param = useParamStore.getState().params[name]
        if (!param) continue
        await setVehicleParam(name, value, param.type)
        written += 1
      }
      toast.success(`${label}: ${written} Parameter geschrieben`)
      store.appendLog(6, `${label}: ${written} ATC_RAT_* Werte via MAVLink geschrieben.`)
    } catch {
      toast.error("Parameter konnten nicht geschrieben werden")
    } finally {
      store.setWriting(false)
    }
  }

  const applyNew = async () => {
    if (changedRows.length === 0) {
      toast.message("Keine geänderten PID-Werte")
      return
    }
    if (!window.confirm("Neue Autotune-PID-Werte auf den Flight Controller schreiben?")) return
    const values = Object.fromEntries(
      changedRows.flatMap((row) => (row.next == null ? [] : [[row.name, row.next]]))
    )
    await writeSnapshot(values, "Neue PID-Werte übernommen")
  }

  const restoreOriginals = async () => {
    if (Object.keys(before).length === 0) return
    if (!window.confirm("Original-PID-Werte wiederherstellen?")) return
    await writeSnapshot(before, "Originalwerte wiederhergestellt")
  }

  useEffect(() => {
    if (status !== "complete") return
    void requestRatePidParams().then(() => {
      window.setTimeout(() => {
        useAutotuneStore.getState().captureAfter(useParamStore.getState().params)
      }, 800)
    })
  }, [status])

  const active = status === "preparing" || status === "running"
  const showResults = status === "complete" || Object.keys(after).length > 0

  return (
    <div className="space-y-3">
      <Alert className="border-amber-500/35 bg-amber-500/8 text-amber-50">
        <ShieldAlert />
        <AlertTitle>Autotune ist gefährlich</AlertTitle>
        <AlertDescription className="text-amber-100/80">
          Der Copter zuckt jede Achse aggressiv. Nur bei Windstille, mit Reservehöhe und
          Platz zum Ausweichen starten. Sei bereit, sofort in Stabilize/AltHold zu wechseln
          oder zu landen. Falsche PIDs können zum Absturz führen.
        </AlertDescription>
      </Alert>

      {safety.blockers.length > 0 && (
        <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
          <AlertTriangle />
          <AlertTitle>Start blockiert</AlertTitle>
          <AlertDescription>
            {safety.blockers.map((item) => (
              <p key={item}>{item}</p>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {safety.warnings.map((item) => (
        <Alert
          key={item}
          className="border-amber-500/30 bg-amber-500/8 text-amber-50"
        >
          <AlertTriangle />
          <AlertTitle>Sicherheitshinweis</AlertTitle>
          <AlertDescription className="text-amber-100/80">{item}</AlertDescription>
        </Alert>
      ))}

      <div className="grid gap-3 xl:grid-cols-[1.1fr_0.9fr]">
        <SettingsCard
          title="Autotune"
          hint="Nur am Boden vorbereiten. Der eigentliche Tune startet nach dem Abheben."
          action={
            <Badge className={statusBadgeClass(status)}>{STATUS_LABEL[status]}</Badge>
          }
        >
          <div className="mb-3 grid gap-2 text-[11px] text-white/45 sm:grid-cols-3">
            <div>
              Verbindung{" "}
              <span className="font-medium text-white/80">
                {connected ? "verbunden" : "getrennt"}
              </span>
            </div>
            <div>
              Boden{" "}
              <span className="font-medium text-white/80">
                {onGround ? "am Boden" : "in der Luft"}
              </span>
            </div>
            <div>
              Höhe{" "}
              <span className="font-medium text-white/80">
                {altitude == null ? "—" : `${altitude.toFixed(1)} m`}
              </span>
            </div>
            <div>
              Modus <span className="font-medium text-white/80">{flightMode}</span>
            </div>
            <div>
              Armed{" "}
              <span className={cn("font-medium", armed ? "text-rose-300" : "text-white/80")}>
                {armed ? "ARMED" : "DISARMED"}
              </span>
            </div>
            <div>
              Achsen{" "}
              <span className="font-medium text-white/80">
                {enabledAxes.map(axisLabel).join(", ")}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              size="lg"
              className="h-12 flex-1 text-base font-semibold"
              disabled={!safety.canStart}
              onClick={() => void startTune()}
            >
              Autotune starten
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 sm:w-40"
              disabled={!active}
              onClick={() => void cancelTune()}
            >
              Abbrechen
            </Button>
          </div>
        </SettingsCard>

        <SettingsCard title="Achsen-Fortschritt" hint="Aus STATUSTEXT und Achsenwechseln geschätzt">
          <div className="space-y-3">
            {(["roll", "pitch", "yaw"] as AutotuneAxis[]).map((axis) => {
              const enabled = enabledAxes.includes(axis)
              const value = enabled ? axisProgress[axis] : 0
              return (
                <Progress key={axis} value={value} className="gap-1.5">
                  <div className="flex w-full items-baseline">
                    <ProgressLabel
                      className={cn(
                        "text-[11px] font-semibold tracking-wide uppercase",
                        currentAxis === axis ? "text-sky-300" : "text-white/50"
                      )}
                    >
                      {axisLabel(axis)}
                      {!enabled && " · aus"}
                      {currentAxis === axis && " · aktiv"}
                    </ProgressLabel>
                    <span className="ml-auto text-[11px] text-white/45 tabular-nums">
                      {enabled ? `${Math.round(value)}%` : "—"}
                    </span>
                  </div>
                  <ProgressTrack className="h-2 bg-white/8">
                    <ProgressIndicator
                      className={cn(
                        currentAxis === axis ? "bg-sky-400" : "bg-primary"
                      )}
                    />
                  </ProgressTrack>
                </Progress>
              )
            })}
          </div>
        </SettingsCard>
      </div>

      <SettingsCard title="Live-Log" hint="Relevante STATUSTEXT-Meldungen während des Autotune">
        <ScrollArea className="h-48 rounded-md border border-white/8 bg-black/30">
          <div className="space-y-1 p-2 font-mono text-[11px]">
            {logs.length === 0 && (
              <p className="text-white/35">Noch keine Meldungen.</p>
            )}
            {logs.map((entry) => (
              <div key={entry.id} className={cn("leading-5", severityClass(entry.severity))}>
                <span className="mr-2 text-white/30">
                  {new Date(entry.at).toLocaleTimeString()}
                </span>
                {entry.text}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </ScrollArea>
      </SettingsCard>

      {showResults && (
        <SettingsCard
          title="PID-Vergleich"
          hint="ATC_RAT_* P / I / D / FF vor und nach dem Autotune"
          action={
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                disabled={writing || changedRows.length === 0 || !connected}
                onClick={() => void applyNew()}
              >
                Neue PID-Werte übernehmen
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={writing || Object.keys(before).length === 0 || !connected}
                onClick={() => void restoreOriginals()}
              >
                Originalwerte wiederherstellen
              </Button>
            </div>
          }
        >
          {rows.length === 0 ? (
            <p className="text-[11px] text-white/40">
              Warte auf aktualisierte Parameter vom Flight Controller…
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-white/8 hover:bg-transparent">
                  <TableHead className="text-[10px] tracking-wide text-white/40 uppercase">
                    Parameter
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wide text-white/40 uppercase">
                    Vorher
                  </TableHead>
                  <TableHead className="text-[10px] tracking-wide text-white/40 uppercase">
                    Nachher
                  </TableHead>
                  <TableHead className="text-right text-[10px] tracking-wide text-white/40 uppercase">
                    Delta
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.name}
                    className={cn(
                      "border-white/5",
                      row.changed ? "bg-sky-500/5" : "opacity-70"
                    )}
                  >
                    <TableCell className="font-mono text-[11px] font-semibold text-white">
                      {row.name}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-white/50">
                      {row.prev == null ? "—" : formatParamValue(row.prev)}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-sky-300">
                      {row.next == null ? "—" : formatParamValue(row.next)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-mono text-[11px]",
                        row.delta == null
                          ? "text-white/35"
                          : row.delta > 0
                            ? "text-emerald-300"
                            : row.delta < 0
                              ? "text-amber-200"
                              : "text-white/45"
                      )}
                    >
                      {formatDelta(row.delta)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SettingsCard>
      )}
    </div>
  )
}
