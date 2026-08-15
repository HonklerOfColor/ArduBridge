import { toast } from "sonner"
import {
  decodeMissionAck,
  decodeMissionCount,
  decodeMissionCurrent,
  decodeMissionItem,
  decodeMissionRequest,
  parseRawMission,
  packMissionAck,
  packMissionCount,
  packMissionItemInt,
  packMissionRequestInt,
  packMissionRequestList,
  toRawItems,
  type RawMissionItem,
} from "@/lib/mavlink/mission"
import type { MavlinkMessage } from "@/lib/mavlink/parser"
import { serialManager } from "@/lib/serial/manager"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { makeItem, type MissionItem } from "@/lib/mission/types"

type Download = {
  kind: "download"
  expected: number
  received: Map<number, RawMissionItem>
}

type Upload = {
  kind: "upload"
  items: RawMissionItem[]
}

let transfer: Download | Upload | null = null
let retryTimer: number | null = null
let timeoutTimer: number | null = null

function target(): number {
  return useTelemetryStore.getState().vehicleSysid || 1
}

async function write(frame: Uint8Array): Promise<void> {
  try {
    await serialManager.write(frame)
  } catch {
    // Port may already be closing.
  }
}

function clearTimers(): void {
  if (retryTimer !== null) window.clearTimeout(retryTimer)
  if (timeoutTimer !== null) window.clearTimeout(timeoutTimer)
  retryTimer = null
  timeoutTimer = null
}

function finish(status: "idle" = "idle"): void {
  clearTimers()
  transfer = null
  useMissionStore.getState().setTransfer(status)
}

function armTimeout(): void {
  if (timeoutTimer !== null) window.clearTimeout(timeoutTimer)
  timeoutTimer = window.setTimeout(() => {
    const kind = transfer?.kind
    finish()
    toast.error(kind === "upload" ? "Mission write timed out" : "Mission read timed out")
  }, 12000)
}

function requestItem(seq: number): void {
  if (retryTimer !== null) window.clearTimeout(retryTimer)
  void write(packMissionRequestInt(seq, target()))
  retryTimer = window.setTimeout(() => {
    if (transfer?.kind === "download" && !transfer.received.has(seq)) {
      void write(packMissionRequestInt(seq, target()))
    }
  }, 700)
}

export async function readMission(): Promise<void> {
  if (useMissionStore.getState().transfer !== "idle") return
  useMissionStore.getState().setTransfer("reading")
  transfer = { kind: "download", expected: -1, received: new Map() }
  armTimeout()
  await write(packMissionRequestList(0))
  await write(packMissionRequestList(target()))
}

export async function writeMission(): Promise<void> {
  if (useMissionStore.getState().transfer !== "idle") return
  const items = ensureHome(useMissionStore.getState().items)
  if (items.length === 0) {
    toast.error("Mission is empty")
    return
  }
  useMissionStore.getState().setTransfer("writing")
  transfer = {
    kind: "upload",
    items: toRawItems(items, useMissionStore.getState().pois),
  }
  armTimeout()
  await write(packMissionCount(transfer.items.length, target()))
}

function ensureHome(items: MissionItem[]): MissionItem[] {
  if (items.some((item) => item.kind === "home")) return items
  const { latitude, longitude } = useTelemetryStore.getState()
  const first = items.find((item) => item.lat != null && item.lon != null)
  const lat = latitude ?? first?.lat ?? 0
  const lon = longitude ?? first?.lon ?? 0
  return [makeItem("home", lat, lon, 0), ...items]
}

export function handleMissionMessage(message: MavlinkMessage): boolean {
  if (message.msgid === 42) {
    const seq = decodeMissionCurrent(message)
    if (seq != null) useMissionStore.getState().setCurrentSeq(seq)
    return true
  }

  if (message.msgid === 44 && transfer?.kind === "download") {
    const count = decodeMissionCount(message)
    if (count == null) return true
    transfer.expected = count
    if (count === 0) {
      useMissionStore.getState().setItems([], [])
      void write(packMissionAck(0, target()))
      finish()
      toast.success("Flight controller has no mission")
      return true
    }
    requestItem(0)
    return true
  }

  if ((message.msgid === 73 || message.msgid === 39) && transfer?.kind === "download") {
    const item = decodeMissionItem(message)
    if (!item) return true
    transfer.received.set(item.seq, item)
    if (transfer.expected > 0 && transfer.received.size >= transfer.expected) {
      const raw = [...transfer.received.values()]
      const parsed = parseRawMission(raw)
      useMissionStore.getState().setItems(parsed.items, parsed.pois)
      void write(packMissionAck(0, target()))
      finish()
      toast.success(`Read ${raw.length} mission items`)
      return true
    }
    const next = item.seq + 1
    if (transfer.expected < 0 || next < transfer.expected) requestItem(next)
    return true
  }

  if ((message.msgid === 40 || message.msgid === 51) && transfer?.kind === "upload") {
    const seq = decodeMissionRequest(message)
    if (seq == null) return true
    const item = transfer.items[seq]
    if (!item) {
      void write(packMissionAck(1, target()))
      finish()
      toast.error("Flight controller requested an unknown item")
      return true
    }
    void write(packMissionItemInt(item, target()))
    return true
  }

  if (message.msgid === 47 && transfer?.kind === "upload") {
    const type = decodeMissionAck(message)
    const count = transfer.items.length
    finish()
    if (type === 0) {
      useMissionStore.getState().setUploadedCount(count)
      toast.success(`Wrote ${count} mission items`)
    } else {
      toast.error(`Mission write rejected (${type})`)
    }
    return true
  }

  return message.msgid === 39 || message.msgid === 40 || message.msgid === 43 ||
    message.msgid === 44 || message.msgid === 47 || message.msgid === 51 ||
    message.msgid === 73
}

export function resetMissionTransfer(): void {
  finish()
}
