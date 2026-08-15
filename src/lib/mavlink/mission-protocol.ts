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
  packMissionItem,
  packMissionItemInt,
  packMissionRequestInt,
  packMissionRequestList,
  toRawItems,
  type RawMissionItem,
} from "@/lib/mavlink/mission"
import type { MavlinkMessage } from "@/lib/mavlink/parser"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { serialManager } from "@/lib/serial/manager"
import { homeAltitude, useMissionStore } from "@/lib/stores/mission-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import {
  applyKind,
  commandForKind,
  makeItem,
  type MissionItem,
} from "@/lib/mission/types"

type Download = {
  kind: "download"
  expected: number
  received: Map<number, RawMissionItem>
}

type Upload = {
  kind: "upload"
  items: RawMissionItem[]
  lastSeq: number | null
  useInt: boolean
}

const MAV_MISSION_ACCEPTED = 0
const MAV_MISSION_INVALID_SEQUENCE = 13
const MAV_MISSION_OPERATION_CANCELLED = 15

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

function sendUploadItem(seq: number, useInt: boolean): void {
  if (transfer?.kind !== "upload") return
  const item = transfer.items[seq]
  if (!item) {
    void write(packMissionAck(1, target()))
    finish()
    toast.error("Flight controller requested an unknown item")
    return
  }
  transfer.lastSeq = seq
  transfer.useInt = useInt
  void write(useInt ? packMissionItemInt(item, target()) : packMissionItem(item, target()))
  if (retryTimer !== null) window.clearTimeout(retryTimer)
  retryTimer = window.setTimeout(() => {
    if (transfer?.kind === "upload" && transfer.lastSeq === seq) {
      sendUploadItem(seq, transfer.useInt)
    }
  }, 800)
}

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0
}

function prepareUploadItems(items: MissionItem[]): MissionItem[] {
  const { vehicleType, latitude, longitude } = useTelemetryStore.getState()
  const vehicle = classifyVehicle(vehicleType)
  const plane = vehicle.class === "plane" || vehicle.class === "vtol"
  const home = items.find((item) => item.kind === "home")
  const rest = items.filter((item) => item.kind !== "home")
  const first = rest.find((item) => item.lat != null && item.lon != null)
  const ordered = home
    ? [home, ...rest]
    : [
        makeItem(
          "home",
          latitude ?? first?.lat ?? 0,
          longitude ?? first?.lon ?? 0,
          homeAltitude()
        ),
        ...rest,
      ]

  return ordered.map((item) => {
    const kind = plane && item.kind === "spline" ? "waypoint" : item.kind
    const next = kind === item.kind ? item : applyKind(item, kind)
    return {
      ...next,
      command: commandForKind(next.kind),
      alt: finite(next.alt),
      p1: finite(next.p1),
      p2: finite(next.p2),
      p3: finite(next.p3),
      p4: finite(next.p4),
    }
  })
}

function missionAckLabel(type: number): string {
  switch (type) {
    case 1:
      return "error"
    case 2:
      return "unsupported frame"
    case 3:
      return "unsupported command"
    case 4:
      return "no space on flight controller"
    case 5:
      return "invalid item"
    case 6:
      return "invalid param 1"
    case 7:
      return "invalid param 2"
    case 8:
      return "invalid param 3"
    case 9:
      return "invalid param 4"
    case 10:
      return "invalid latitude"
    case 11:
      return "invalid longitude"
    case 12:
      return "invalid altitude"
    case 13:
      return "invalid sequence"
    case 14:
      return "denied"
    case 15:
      return "cancelled"
    default:
      return `code ${type}`
  }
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
  const items = prepareUploadItems(useMissionStore.getState().items)
  if (items.length === 0) {
    toast.error("Mission is empty")
    return
  }
  const home = items[0]
  if (
    home.kind === "home" &&
    (home.lat == null ||
      home.lon == null ||
      !Number.isFinite(home.lat) ||
      !Number.isFinite(home.lon))
  ) {
    toast.error("Home has no valid coordinates")
    return
  }
  useMissionStore.getState().setTransfer("writing")
  transfer = {
    kind: "upload",
    items: toRawItems(items, useMissionStore.getState().pois),
    lastSeq: null,
    useInt: true,
  }
  armTimeout()
  await write(packMissionCount(transfer.items.length, target()))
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
    armTimeout()
    sendUploadItem(seq, message.msgid === 51)
    return true
  }

  if (message.msgid === 47 && transfer?.kind === "upload") {
    const ack = decodeMissionAck(message)
    if (!ack || ack.missionType !== 0) return true
    // ArduPilot ACKs INVALID_SEQUENCE on late retries but keeps receiving.
    if (ack.type === MAV_MISSION_INVALID_SEQUENCE) return true
    const count = transfer.items.length
    finish()
    if (ack.type === MAV_MISSION_ACCEPTED) {
      useMissionStore.getState().setUploadedCount(count)
      toast.success(`Wrote ${count} mission items`)
    } else if (ack.type === MAV_MISSION_OPERATION_CANCELLED) {
      toast.error("Mission write timed out")
    } else {
      toast.error(`Mission write rejected (${missionAckLabel(ack.type)})`)
    }
    return true
  }

  return (
    message.msgid === 39 ||
    message.msgid === 40 ||
    message.msgid === 43 ||
    message.msgid === 44 ||
    message.msgid === 47 ||
    message.msgid === 51 ||
    message.msgid === 73
  )
}

export function resetMissionTransfer(): void {
  finish()
}
