import { packMavlink2, f32le, i32le, u16le } from "@/lib/mavlink/pack"
import type { MavlinkMessage } from "@/lib/mavlink/parser"
import {
  FRAME,
  MAV_CMD,
  isSpatialKind,
  kindFromCommand,
  makeItem,
  type MissionItem,
  type MissionPoi,
} from "@/lib/mission/types"

export type RawMissionItem = {
  seq: number
  command: number
  frame: number
  current: number
  autocontinue: number
  param1: number
  param2: number
  param3: number
  param4: number
  x: number
  y: number
  z: number
}

function u16(p: Uint8Array, o: number): number {
  return (p[o] ?? 0) | ((p[o + 1] ?? 0) << 8)
}

function i32(p: Uint8Array, o: number): number {
  const n =
    (p[o] ?? 0) |
    ((p[o + 1] ?? 0) << 8) |
    ((p[o + 2] ?? 0) << 16) |
    ((p[o + 3] ?? 0) << 24)
  return n | 0
}

function f32(p: Uint8Array, o: number): number {
  return new DataView(p.buffer, p.byteOffset + o, 4).getFloat32(0, true)
}

function finiteOrZero(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

export function packMissionRequestList(
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  return packMavlink2(43, Uint8Array.of(targetSystem, targetComponent, 0))
}

export function packMissionCount(
  count: number,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  const payload = new Uint8Array(5)
  payload.set(u16le(count), 0)
  payload[2] = targetSystem
  payload[3] = targetComponent
  payload[4] = 0
  return packMavlink2(44, payload)
}

export function packMissionClearAll(
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  return packMavlink2(45, Uint8Array.of(targetSystem, targetComponent, 0))
}

export function packMissionRequest(
  seq: number,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  const payload = new Uint8Array(5)
  payload.set(u16le(seq), 0)
  payload[2] = targetSystem
  payload[3] = targetComponent
  payload[4] = 0
  return packMavlink2(40, payload)
}

export function packMissionRequestInt(
  seq: number,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  const payload = new Uint8Array(5)
  payload.set(u16le(seq), 0)
  payload[2] = targetSystem
  payload[3] = targetComponent
  payload[4] = 0
  return packMavlink2(51, payload)
}

export function packMissionAck(
  type = 0,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  return packMavlink2(47, Uint8Array.of(targetSystem, targetComponent, type, 0))
}

export function packMissionItemInt(
  item: RawMissionItem,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  const payload = new Uint8Array(38)
  payload.set(f32le(item.param1), 0)
  payload.set(f32le(item.param2), 4)
  payload.set(f32le(item.param3), 8)
  payload.set(f32le(item.param4), 12)
  payload.set(i32le(item.x), 16)
  payload.set(i32le(item.y), 20)
  payload.set(f32le(item.z), 24)
  payload.set(u16le(item.seq), 28)
  payload.set(u16le(item.command), 30)
  payload[32] = targetSystem
  payload[33] = targetComponent
  payload[34] = item.frame
  payload[35] = item.current
  payload[36] = item.autocontinue
  payload[37] = 0
  return packMavlink2(73, payload)
}

/** MISSION_ITEM (float lat/lon) — reply when the FC requested msgid 40. */
export function packMissionItem(
  item: RawMissionItem,
  targetSystem = 1,
  targetComponent = 0
): Uint8Array {
  const payload = new Uint8Array(38)
  payload.set(f32le(item.param1), 0)
  payload.set(f32le(item.param2), 4)
  payload.set(f32le(item.param3), 8)
  payload.set(f32le(item.param4), 12)
  payload.set(f32le(item.x / 1e7), 16)
  payload.set(f32le(item.y / 1e7), 20)
  payload.set(f32le(item.z), 24)
  payload.set(u16le(item.seq), 28)
  payload.set(u16le(item.command), 30)
  payload[32] = targetSystem
  payload[33] = targetComponent
  payload[34] = item.frame
  payload[35] = item.current
  payload[36] = item.autocontinue
  payload[37] = 0
  return packMavlink2(39, payload)
}

export function decodeMissionCount(message: MavlinkMessage): number | null {
  if (message.msgid !== 44 || message.payload.length < 2) return null
  return u16(message.payload, 0)
}

export function decodeMissionRequest(message: MavlinkMessage): number | null {
  if ((message.msgid !== 40 && message.msgid !== 51) || message.payload.length < 2) {
    return null
  }
  return u16(message.payload, 0)
}

export function decodeMissionAck(
  message: MavlinkMessage
): { type: number; missionType: number } | null {
  if (message.msgid !== 47 || message.payload.length < 3) return null
  return {
    type: message.payload[2] ?? 0,
    missionType: message.payload[3] ?? 0,
  }
}

export function decodeMissionCurrent(message: MavlinkMessage): number | null {
  if (message.msgid !== 42 || message.payload.length < 2) return null
  return u16(message.payload, 0)
}

export function decodeMissionItem(message: MavlinkMessage): RawMissionItem | null {
  if (message.payload.length < 37) return null
  const p = message.payload
  if (message.msgid === 73) {
    return {
      param1: f32(p, 0),
      param2: f32(p, 4),
      param3: f32(p, 8),
      param4: f32(p, 12),
      x: i32(p, 16),
      y: i32(p, 20),
      z: f32(p, 24),
      seq: u16(p, 28),
      command: u16(p, 30),
      frame: p[34] ?? 3,
      current: p[35] ?? 0,
      autocontinue: p[36] ?? 1,
    }
  }
  if (message.msgid === 39) {
    return {
      param1: f32(p, 0),
      param2: f32(p, 4),
      param3: f32(p, 8),
      param4: f32(p, 12),
      x: Math.round(f32(p, 16) * 1e7),
      y: Math.round(f32(p, 20) * 1e7),
      z: f32(p, 24),
      seq: u16(p, 28),
      command: u16(p, 30),
      frame: p[34] ?? 3,
      current: p[35] ?? 0,
      autocontinue: p[36] ?? 1,
    }
  }
  return null
}

function pushRoi(
  raw: Omit<RawMissionItem, "seq" | "current">[],
  poi: MissionPoi | null
) {
  if (poi) {
    raw.push({
      command: MAV_CMD.DO_SET_ROI,
        frame: FRAME.RELATIVE,
        autocontinue: 1,
        param1: 3,
      param2: 0,
      param3: 0,
      param4: 0,
      x: Math.round(poi.lat * 1e7),
      y: Math.round(poi.lon * 1e7),
      z: poi.alt,
    })
    return
  }
  raw.push({
    command: MAV_CMD.DO_SET_ROI,
    frame: FRAME.GLOBAL,
    autocontinue: 1,
    param1: 0,
    param2: 0,
    param3: 0,
    param4: 0,
    x: 0,
    y: 0,
    z: 0,
  })
}

export function toRawItems(items: MissionItem[], pois: MissionPoi[] = []): RawMissionItem[] {
  const raw: Omit<RawMissionItem, "seq" | "current">[] = []
  let active: string | null = null
  for (const item of items) {
    if (isSpatialKind(item.kind)) {
      const poiId = item.poiId ?? null
      if (poiId !== active) {
        active = poiId
        pushRoi(raw, pois.find((entry) => entry.id === poiId) ?? null)
      }
    }
    raw.push({
      command: item.command,
      frame: item.frame,
      autocontinue: item.autocontinue ? 1 : 0,
      param1: finiteOrZero(item.p1),
      param2: finiteOrZero(item.p2),
      param3: finiteOrZero(item.p3),
      param4: finiteOrZero(item.p4),
      x: Math.round(finiteOrZero(item.lat) * 1e7),
      y: Math.round(finiteOrZero(item.lon) * 1e7),
      z: finiteOrZero(item.alt),
    })
  }
  return raw.map((item, seq) => ({
    ...item,
    seq,
    current: seq === 0 ? 1 : 0,
  }))
}

type DegreeItem = {
  seq: number
  command: number
  frame: number
  param1: number
  param2: number
  param3: number
  param4: number
  lat: number
  lon: number
  alt: number
  autocontinue: boolean
}

export function parseDegreeItems(rows: DegreeItem[]): {
  items: MissionItem[]
  pois: MissionPoi[]
} {
  const sorted = [...rows].sort((a, b) => a.seq - b.seq)
  const pois: MissionPoi[] = []
  const items: MissionItem[] = []
  let active: string | null = null

  const findOrCreate = (lat: number, lon: number, alt: number) => {
    const existing = pois.find(
      (poi) => Math.abs(poi.lat - lat) < 1e-6 && Math.abs(poi.lon - lon) < 1e-6
    )
    if (existing) return existing.id
    const id = `poi-${Date.now().toString(36)}-${pois.length + 1}`
    pois.push({ id, name: `POI ${pois.length + 1}`, lat, lon, alt })
    return id
  }

  for (const row of sorted) {
    if (row.command === MAV_CMD.DO_SET_ROI) {
      if (row.param1 === 0 || (row.lat === 0 && row.lon === 0)) active = null
      else active = findOrCreate(row.lat, row.lon, row.alt)
      continue
    }
    const kind = kindFromCommand(row.command, row.seq)
    const lat = row.lat === 0 && row.lon === 0 ? null : row.lat
    const lon = row.lat === 0 && row.lon === 0 ? null : row.lon
    items.push({
      ...makeItem(kind, lat, lon, row.alt),
      command: row.command,
      frame: row.frame,
      p1: row.param1,
      p2: row.param2,
      p3: row.param3,
      p4: row.param4,
      autocontinue: row.autocontinue,
      poiId: isSpatialKind(kind) ? active : null,
    })
  }
  return { items, pois }
}

export function parseRawMission(raw: RawMissionItem[]): {
  items: MissionItem[]
  pois: MissionPoi[]
} {
  return parseDegreeItems(
    raw.map((item) => ({
      seq: item.seq,
      command: item.command,
      frame: item.frame,
      param1: item.param1,
      param2: item.param2,
      param3: item.param3,
      param4: item.param4,
      lat: item.x / 1e7,
      lon: item.y / 1e7,
      alt: item.z,
      autocontinue: item.autocontinue !== 0,
    }))
  )
}

export function fromRawItems(raw: RawMissionItem[]): MissionItem[] {
  return parseRawMission(raw).items
}
