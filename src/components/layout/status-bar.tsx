"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  Activity,
  BatteryFull,
  Compass,
  Cpu,
  Link2,
  Satellite,
  ShieldCheck,
  Signal,
  Thermometer,
} from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { cn } from "@/lib/utils"

function useSmoothedAltitude(altitude: number | null): number | null {
  const filtered = useRef<number | null>(null)
  const [shown, setShown] = useState<number | null>(altitude)

  useEffect(() => {
    if (altitude == null) {
      filtered.current = null
      return
    }
    filtered.current =
      filtered.current == null ? altitude : filtered.current * 0.85 + altitude * 0.15
  }, [altitude])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setShown(filtered.current)
    }, 500)
    return () => window.clearInterval(timer)
  }, [])

  return shown
}

function gpsFixName(fixType: number | null) {
  switch (fixType) {
    case 2:
      return "2D"
    case 3:
      return "3D"
    case 4:
      return "DGPS"
    case 5:
      return "RTK Float"
    case 6:
      return "RTK Fixed"
    case 7:
      return "Static"
    case 8:
      return "PPP"
    default:
      return "No Fix"
  }
}

function gpsLabel(fixType: number | null, sats: number | null) {
  if (fixType != null && fixType >= 3 && (sats ?? 0) > 0) {
    return { text: gpsFixName(fixType), ok: true }
  }
  if (fixType === 2 && (sats ?? 0) > 0) return { text: "2D", ok: false }
  return { text: "No Fix", ok: false }
}

function formatGpsCoord(value: number | null) {
  return value == null ? "—" : value.toFixed(7)
}

function formatGpsNum(value: number | null, digits: number, unit?: string) {
  if (value == null || !Number.isFinite(value)) return unit ? `— ${unit}` : "—"
  const text = value.toFixed(digits)
  return unit ? `${text} ${unit}` : text
}

function GpsCell({
  label,
  value,
  strong = false,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className="text-[10px] text-white/45">{label}</span>
      <span
        className={cn(
          "font-mono text-[11px] tabular-nums text-white/90",
          strong && "font-semibold"
        )}
      >
        {value}
      </span>
    </div>
  )
}

function ekfTone(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "ok" as const
  if (value >= 0.8) return "bad" as const
  if (value >= 0.5) return "warn" as const
  return "ok" as const
}

function ekfFillClass(tone: ReturnType<typeof ekfTone>) {
  if (tone === "bad") return "bg-rose-400"
  if (tone === "warn") return "bg-amber-400"
  return "bg-lime-400"
}

function formatByteRate(bps: number): string {
  if (bps >= 1000) return `${(bps / 1000).toFixed(1)} KB/s`
  return `${Math.round(bps)} B/s`
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US")
}

function cpuTone(load: number | null) {
  if (load == null) return "muted" as const
  if (load >= 85) return "bad" as const
  if (load >= 70) return "warn" as const
  return "ok" as const
}

function tempTone(temp: number | null) {
  if (temp == null) return "muted" as const
  if (temp >= 85) return "bad" as const
  if (temp >= 70) return "warn" as const
  return "ok" as const
}

function linkTone(quality: number | null) {
  if (quality == null) return "muted" as const
  if (quality < 50) return "bad" as const
  if (quality < 90) return "warn" as const
  return "ok" as const
}

function linkToneClass(tone: ReturnType<typeof linkTone>) {
  if (tone === "bad") return "text-rose-400"
  if (tone === "warn") return "text-amber-400"
  if (tone === "ok") return "text-lime-400"
  return "text-white/40"
}

function StatPill({
  label,
  value,
  warn = false,
}: {
  label: string
  value: string
  warn?: boolean
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-white/[0.06] px-2 py-1.5">
      <span className="min-w-0 truncate text-[10px] text-white/45">{label}</span>
      <span
        className={cn(
          "shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums",
          warn ? "font-semibold text-amber-400" : "text-white/90"
        )}
      >
        {value}
      </span>
    </div>
  )
}

function StatusHover({
  label,
  children,
  content,
  className,
}: {
  label: string
  children: ReactNode
  content: ReactNode
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        className={cn("inline-flex shrink-0 items-center gap-1", className)}
        aria-label={label}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        sideOffset={8}
        className="max-w-none flex-col items-stretch gap-2.5 whitespace-normal rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-white shadow-xl"
        arrowClassName="bg-zinc-950 fill-zinc-950"
      >
        {content}
      </TooltipContent>
    </Tooltip>
  )
}

function EkfBar({ label, value }: { label: string; value: number | null }) {
  const tone = ekfTone(value)
  const ratio =
    value == null || !Number.isFinite(value) ? 0 : Math.min(1, Math.max(0, value))
  return (
    <div className="flex w-7 flex-col items-center gap-1">
      <div className="relative h-12 w-2.5 overflow-hidden rounded-[2px] bg-white/10">
        <div
          className={cn("absolute inset-x-0 bottom-0", ekfFillClass(tone))}
          style={{ height: `${Math.max(ratio * 100, value == null ? 0 : 6)}%` }}
        />
      </div>
      <span className="text-[9px] font-semibold tracking-wide text-white/80">
        {label}
      </span>
    </div>
  )
}

export function StatusBar({ className }: { className?: string }) {
  const connected = useConnectionStore((s) => s.status === "connected")
  const lastRxAt = useConnectionStore((s) => s.lastRxAt)
  const armed = useTelemetryStore((s) => s.armed)
  const flightMode = useTelemetryStore((s) => s.flightMode)
  const satellites = useTelemetryStore((s) => s.satellites)
  const gpsFixType = useTelemetryStore((s) => s.gpsFixType)
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const gpsAltMsl = useTelemetryStore((s) => s.gpsAltMsl)
  const gpsSpeed = useTelemetryStore((s) => s.gpsSpeed)
  const gpsCourse = useTelemetryStore((s) => s.gpsCourse)
  const gpsHdop = useTelemetryStore((s) => s.gpsHdop)
  const gpsVdop = useTelemetryStore((s) => s.gpsVdop)
  const gpsHacc = useTelemetryStore((s) => s.gpsHacc)
  const gpsVacc = useTelemetryStore((s) => s.gpsVacc)
  const voltage = useTelemetryStore((s) => s.batteryVoltage)
  const current = useTelemetryStore((s) => s.batteryCurrent)
  const remaining = useTelemetryStore((s) => s.batteryRemaining)
  const altitudeRaw = useTelemetryStore((s) => s.altitude)
  const altitude = useSmoothedAltitude(altitudeRaw)
  const heading = useTelemetryStore((s) => s.heading)
  const cpuLoad = useTelemetryStore((s) => s.cpuLoad)
  const mcuTemp = useTelemetryStore((s) => s.mcuTemp)
  const mcuVoltage = useTelemetryStore((s) => s.mcuVoltage)
  const rssi = useTelemetryStore((s) => s.rssi)
  const ekfVel = useTelemetryStore((s) => s.ekfVel)
  const ekfPos = useTelemetryStore((s) => s.ekfPos)
  const ekfVert = useTelemetryStore((s) => s.ekfVert)
  const ekfMag = useTelemetryStore((s) => s.ekfMag)
  const ekfTerr = useTelemetryStore((s) => s.ekfTerr)
  const rxPackets = useConnectionStore((s) => s.messagesDecoded)
  const txPackets = useConnectionStore((s) => s.packetsSent)
  const lostPackets = useConnectionStore((s) => s.lostPackets)
  const crcErrors = useConnectionStore((s) => s.crcErrors)
  const [now, setNow] = useState(() => Date.now())
  const [linkRates, setLinkRates] = useState({
    rxBps: 0,
    txBps: 0,
    pktPs: 0,
    lossPct: 0,
    quality: 100,
  })
  const prevLink = useRef({
    t: 0,
    rx: 0,
    tx: 0,
    pkts: 0,
    lost: 0,
    crc: 0,
  })
  const linkWindow = useRef<
    { dt: number; rx: number; tx: number; pkt: number; lost: number; crc: number }[]
  >([])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const t = Date.now()
      const link = useConnectionStore.getState()
      const prev = prevLink.current
      const dt = (t - prev.t) / 1000
      if (prev.t > 0 && dt > 0.2) {
        linkWindow.current.push({
          dt,
          rx: Math.max(0, link.bytesReceived - prev.rx),
          tx: Math.max(0, link.bytesSent - prev.tx),
          pkt: Math.max(0, link.messagesDecoded - prev.pkts),
          lost: Math.max(0, link.lostPackets - prev.lost),
          crc: Math.max(0, link.crcErrors - prev.crc),
        })
        let span = 0
        for (let i = linkWindow.current.length - 1; i >= 0; i -= 1) {
          span += linkWindow.current[i].dt
          if (span >= 2) {
            linkWindow.current = linkWindow.current.slice(i)
            break
          }
        }
        const totals = linkWindow.current.reduce(
          (acc, sample) => ({
            dt: acc.dt + sample.dt,
            rx: acc.rx + sample.rx,
            tx: acc.tx + sample.tx,
            pkt: acc.pkt + sample.pkt,
            lost: acc.lost + sample.lost,
            crc: acc.crc + sample.crc,
          }),
          { dt: 0, rx: 0, tx: 0, pkt: 0, lost: 0, crc: 0 }
        )
        const attempts = totals.pkt + totals.lost + totals.crc
        setLinkRates({
          rxBps: totals.dt > 0 ? totals.rx / totals.dt : 0,
          txBps: totals.dt > 0 ? totals.tx / totals.dt : 0,
          pktPs: totals.dt > 0 ? totals.pkt / totals.dt : 0,
          lossPct: attempts > 0 ? (totals.lost / attempts) * 100 : 0,
          quality: Math.round(attempts > 0 ? (totals.pkt / attempts) * 100 : 100),
        })
      }
      prevLink.current = {
        t,
        rx: link.bytesReceived,
        tx: link.bytesSent,
        pkts: link.messagesDecoded,
        lost: link.lostPackets,
        crc: link.crcErrors,
      }
      setNow(t)
    }, 500)
    return () => window.clearInterval(timer)
  }, [])

  const gps = gpsLabel(gpsFixType, satellites)
  const heartbeatOk = connected && lastRxAt != null && now - lastRxAt < 2500
  const ekfBars = [
    { label: "VEL", value: ekfVel },
    { label: "POS", value: ekfPos },
    { label: "VER", value: ekfVert },
    { label: "MAG", value: ekfMag },
    { label: "TER", value: ekfTerr },
  ]
  const ekfWorst = ekfBars.reduce<"ok" | "warn" | "bad">((worst, bar) => {
    const tone = ekfTone(bar.value)
    if (tone === "bad" || worst === "bad") return "bad"
    if (tone === "warn" || worst === "warn") return "warn"
    return "ok"
  }, "ok")
  const hasEkf = ekfBars.some((bar) => bar.value != null)
  const linkQuality = connected
    ? heartbeatOk
      ? linkRates.quality
      : Math.min(linkRates.quality, 20)
    : null
  const qualityTone = linkTone(linkQuality)
  const linkStatus = !connected
    ? "Offline"
    : !heartbeatOk
      ? "Lost"
      : qualityTone === "warn"
        ? "Degraded"
        : qualityTone === "bad"
          ? "Unstable"
          : "Stable"
  const hdg = ((heading % 360) + 360) % 360
  const battTone =
    remaining == null ? "text-white/70" : remaining < 20 ? "text-rose-400" : remaining < 50 ? "text-amber-300" : "text-lime-400"

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2 overflow-x-auto text-[11px] whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      <ShieldCheck className="size-3.5 shrink-0 text-white/45" />

      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide",
          armed
            ? "border-rose-400/70 text-rose-300"
            : "border-lime-400/70 text-lime-300"
        )}
      >
        {armed ? "ARMED" : "DISARMED"}
      </span>
      <span className="rounded-full border border-lime-400/70 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-lime-300">
        {flightMode}
      </span>

      <Divider />
      <StatusHover
        label="GPS details"
        className="gap-1.5 rounded-md border border-white/12 bg-white/5 px-1.5 py-0.5"
        content={
          <div className="w-[280px] space-y-2">
            <div className="text-center text-[10px] font-semibold tracking-[0.14em] text-white/55">
              GPS DETAILS
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-1.5">
              <GpsCell label="Fix Type" value={gpsFixName(gpsFixType)} strong />
              <GpsCell label="Satellites" value={String(satellites ?? 0)} strong />
              <GpsCell label="Lat" value={formatGpsCoord(latitude)} />
              <GpsCell label="Lon" value={formatGpsCoord(longitude)} />
              <GpsCell label="Alt (MSL)" value={formatGpsNum(gpsAltMsl, 1, "m")} />
              <GpsCell label="Speed" value={formatGpsNum(gpsSpeed, 1, "m/s")} />
              <GpsCell label="HDOP" value={formatGpsNum(gpsHdop, 1)} strong />
              <GpsCell label="VDOP" value={formatGpsNum(gpsVdop, 1)} strong />
              <GpsCell label="HAcc" value={formatGpsNum(gpsHacc, 2, "m")} />
              <GpsCell label="VAcc" value={formatGpsNum(gpsVacc, 2, "m")} />
              <div className="col-span-2">
                <GpsCell
                  label="Course"
                  value={gpsCourse == null ? "—°" : `${gpsCourse.toFixed(0)}°`}
                />
              </div>
            </div>
          </div>
        }
      >
        <Satellite className="size-3.5 shrink-0 text-white/55" />
        <span className="inline-block w-[2ch] text-center font-mono text-white/80 tabular-nums">
          {satellites ?? 0}
        </span>
        <span className="flex flex-col items-start leading-none">
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[9px] font-semibold",
              gps.ok ? "bg-lime-500/20 text-lime-300" : "bg-rose-500 text-white"
            )}
          >
            {gps.text}
          </span>
          <span className="mt-0.5 font-mono text-[9px] text-white/40">
            {gpsHdop == null ? "—" : gpsHdop.toFixed(1)}
          </span>
        </span>
      </StatusHover>

      <Divider />
      <BatteryFull className={cn("size-3.5 shrink-0", battTone)} />
      <span className="flex flex-col leading-none">
        <span className="font-mono text-white/85">
          {voltage == null ? "— V" : `${voltage.toFixed(1)} V`}
        </span>
        <span className="font-mono text-[10px] text-white/45">
          {current == null ? "— A" : `${current.toFixed(1)} A`}
        </span>
      </span>
      <span className={cn("font-mono font-semibold", battTone)}>
        {remaining == null ? "—" : `${remaining}%`}
      </span>

      <Divider />
      <span className="inline-block w-[8.5ch] shrink-0 font-mono text-white/80 tabular-nums">
        {altitude == null ? "— m" : `${altitude.toFixed(1)} m`}
      </span>

      <Divider />
      <Compass className="size-3.5 shrink-0 text-white/55" />
      <span className="font-mono text-white/80">{hdg.toFixed(0)}°</span>

      <Divider />
      <StatusHover
        label="Flight controller"
        content={
            <div className="w-[240px] space-y-2.5">
            <div className="text-center text-[10px] font-semibold tracking-[0.14em] text-white/55">
              FLIGHT CONTROLLER
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <StatPill
                label="CPU"
                value={cpuLoad == null ? "—" : `${cpuLoad.toFixed(0)}%`}
                warn={(cpuLoad ?? 0) >= 70}
              />
              <StatPill
                label="MCU Temp"
                value={mcuTemp == null ? "—" : `${mcuTemp.toFixed(1)}°C`}
                warn={(mcuTemp ?? 0) >= 70}
              />
              <StatPill
                label="MCU Vcc"
                value={mcuVoltage == null ? "—" : `${mcuVoltage.toFixed(2)} V`}
                warn={mcuVoltage != null && (mcuVoltage < 4.6 || mcuVoltage > 5.5)}
              />
            </div>
          </div>
        }
      >
        <Cpu className={cn("size-3.5 shrink-0", linkToneClass(cpuTone(cpuLoad)))} />
        <span className={cn("font-mono tabular-nums", linkToneClass(cpuTone(cpuLoad)))}>
          {cpuLoad == null ? "—" : `${cpuLoad.toFixed(0)}%`}
        </span>
        <Thermometer className={cn("size-3.5 shrink-0", linkToneClass(tempTone(mcuTemp)))} />
        <span className={cn("font-mono tabular-nums", linkToneClass(tempTone(mcuTemp)))}>
          {mcuTemp == null ? "—" : `${mcuTemp.toFixed(0)}°`}
        </span>
      </StatusHover>

      <Divider />
      <StatusHover
        label="Link quality"
        content={
          <div className="w-[260px] space-y-2.5">
            <div className="text-center text-[10px] font-semibold tracking-[0.14em] text-white/55">
              LINK QUALITY
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] text-white/50">Quality</span>
                <span className={cn("text-lg font-semibold tabular-nums", linkToneClass(qualityTone))}>
                  {linkQuality == null ? "—" : `${linkQuality}%`}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className={cn(
                    "h-full rounded-full",
                    qualityTone === "ok"
                      ? "bg-lime-400"
                      : qualityTone === "warn"
                        ? "bg-amber-400"
                        : qualityTone === "bad"
                          ? "bg-rose-400"
                          : "bg-white/20"
                  )}
                  style={{ width: `${linkQuality ?? 0}%` }}
                />
              </div>
              <div className={cn("text-[11px]", linkToneClass(qualityTone))}>
                Status: {linkStatus}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <StatPill label="RX Rate" value={formatByteRate(linkRates.rxBps)} />
              <StatPill label="TX Rate" value={formatByteRate(linkRates.txBps)} />
              <StatPill
                label="Packet Rate"
                value={`${Math.round(linkRates.pktPs)} pkt/s`}
              />
              <StatPill
                label="Loss Rate"
                value={`${linkRates.lossPct.toFixed(2)}%`}
                warn={linkRates.lossPct > 1}
              />
              <StatPill label="RX Packets" value={formatCount(rxPackets)} />
              <StatPill label="TX Packets" value={formatCount(txPackets)} />
              <StatPill
                label="Lost Packets"
                value={formatCount(lostPackets)}
                warn={lostPackets > 0}
              />
              <StatPill
                label="CRC Errors"
                value={formatCount(crcErrors)}
                warn={crcErrors > 0}
              />
            </div>
          </div>
        }
      >
        <Link2 className="size-3.5 shrink-0 text-white/55" />
        <span className={cn("font-semibold", linkToneClass(qualityTone))}>
          {linkQuality == null ? "—" : `${linkQuality}%`}
        </span>
      </StatusHover>

      <Divider />
      <Signal className="size-3.5 shrink-0 text-white/55" />
      <span className="font-mono text-white/80">
        {rssi == null ? "N/A" : `${rssi}%`}
      </span>

      <Divider />
      <StatusHover
        label="EKF status"
        className="gap-1.5 rounded-md border border-white/12 bg-white/5 px-1.5 py-0.5"
        content={
          <>
            <div className="text-center text-[10px] font-semibold tracking-[0.14em] text-white/55">
              EKF STATUS
            </div>
            <div className="flex items-end justify-center gap-1.5">
              {ekfBars.map((bar) => (
                <EkfBar key={bar.label} label={bar.label} value={bar.value} />
              ))}
            </div>
          </>
        }
      >
        <Activity className="size-3.5 text-white/70" />
        <span
          className={cn(
            "size-2 rounded-full",
            !heartbeatOk
              ? connected
                ? "bg-amber-400"
                : "bg-white/25"
              : hasEkf && ekfWorst === "bad"
                ? "bg-rose-400 shadow-[0_0_8px_var(--color-rose-400)]"
                : hasEkf && ekfWorst === "warn"
                  ? "bg-amber-400 shadow-[0_0_8px_var(--color-amber-400)]"
                  : "bg-lime-400 shadow-[0_0_8px_var(--color-lime-400)]"
          )}
        />
      </StatusHover>
    </div>
  )
}

function Divider() {
  return <span className="h-4 w-px shrink-0 bg-white/12" />
}
