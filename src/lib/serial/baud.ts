import { BAUDRATES, LAST_BAUD_STORAGE_KEY } from "@/lib/constants"
import { MavlinkParser } from "@/lib/mavlink/parser"
import { serialManager } from "@/lib/serial/manager"

const PROBE_MS = 800

export function loadLastBaud(): number | null {
  if (typeof window === "undefined") return null
  const raw = Number(window.localStorage.getItem(LAST_BAUD_STORAGE_KEY))
  return BAUDRATES.includes(raw as (typeof BAUDRATES)[number]) ? raw : null
}

export function saveLastBaud(baudRate: number): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(LAST_BAUD_STORAGE_KEY, String(baudRate))
}

export function probeOrder(preferred?: number | null): number[] {
  const common = [57600, 115200, 38400, 230400, 921600, 19200, 9600, 460800]
  return [...new Set([preferred, ...common].filter((rate): rate is number => Boolean(rate)))]
}

export async function detectBaudRate(
  port: SerialPort,
  preferred?: number | null
): Promise<number> {
  const rates = probeOrder(preferred)
  for (const rate of rates) {
    const frames = await serialManager.probe(port, rate, PROBE_MS)
    if (frames >= 1) return rate
  }
  throw new Error(
    "No MAVLink frames at common baud rates. Pick 57600 or 115200 manually."
  )
}
