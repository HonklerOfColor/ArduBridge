import { CRC_EXTRA, crcAccumulate, crcAccumulateBuffer } from "@/lib/mavlink/crc"

export const GCS_SYSID = 255
export const GCS_COMPID = 190

let sequence = 0

function nextSeq(): number {
  sequence = (sequence + 1) & 0xff
  return sequence
}

export function packMavlink2(
  msgid: number,
  payload: Uint8Array,
  sysid = GCS_SYSID,
  compid = GCS_COMPID
): Uint8Array {
  const extra = CRC_EXTRA[msgid]
  if (extra === undefined) {
    throw new Error(`Missing CRC_EXTRA for msgid ${msgid}`)
  }

  const header = new Uint8Array(10)
  header[0] = 0xfd
  header[1] = payload.length
  header[2] = 0
  header[3] = 0
  header[4] = nextSeq()
  header[5] = sysid
  header[6] = compid
  header[7] = msgid & 0xff
  header[8] = (msgid >> 8) & 0xff
  header[9] = (msgid >> 16) & 0xff

  let crc = crcAccumulateBuffer(header.subarray(1))
  crc = crcAccumulateBuffer(payload, crc)
  crc = crcAccumulate(extra, crc)

  const frame = new Uint8Array(12 + payload.length)
  frame.set(header)
  frame.set(payload, 10)
  frame[10 + payload.length] = crc & 0xff
  frame[11 + payload.length] = (crc >> 8) & 0xff
  return frame
}

export function u16le(value: number): Uint8Array {
  return Uint8Array.of(value & 0xff, (value >> 8) & 0xff)
}

export function i32le(value: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(4))
  view.setInt32(0, value, true)
  return new Uint8Array(view.buffer)
}

export function f32le(value: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(4))
  view.setFloat32(0, value, true)
  return new Uint8Array(view.buffer)
}

export function packHeartbeat(): Uint8Array {
  const payload = new Uint8Array(9)
  payload[4] = 6 // MAV_TYPE_GCS
  payload[5] = 8 // MAV_AUTOPILOT_INVALID
  payload[6] = 0
  payload[7] = 4 // MAV_STATE_ACTIVE
  payload[8] = 3
  return packMavlink2(0, payload)
}

export function packRequestDataStream(
  streamId: number,
  rateHz: number,
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(6)
  payload[0] = targetSystem
  payload[1] = 0
  payload[2] = streamId
  payload[3] = rateHz & 0xff
  payload[4] = (rateHz >> 8) & 0xff
  payload[5] = 1
  return packMavlink2(66, payload)
}

export function packSetMode(
  customMode: number,
  targetSystem = 1,
  baseMode = 1
): Uint8Array {
  const payload = new Uint8Array(6)
  payload[0] = customMode & 0xff
  payload[1] = (customMode >> 8) & 0xff
  payload[2] = (customMode >> 16) & 0xff
  payload[3] = (customMode >> 24) & 0xff
  payload[4] = targetSystem
  payload[5] = baseMode
  return packMavlink2(11, payload)
}

export function packDoSetMode(
  customMode: number,
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(33)
  payload.set(f32le(1), 0)
  payload.set(f32le(customMode), 4)
  payload[28] = 176 & 0xff
  payload[29] = (176 >> 8) & 0xff
  payload[30] = targetSystem
  payload[31] = 0
  payload[32] = 0
  return packMavlink2(76, payload)
}

export function packSetMessageInterval(
  msgid: number,
  intervalUs: number,
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(33)
  payload.set(f32le(msgid), 0)
  payload.set(f32le(intervalUs), 4)
  payload[28] = 511 & 0xff
  payload[29] = (511 >> 8) & 0xff
  payload[30] = targetSystem
  payload[31] = 0
  payload[32] = 0
  return packMavlink2(76, payload)
}

export function encodeParamId(name: string): Uint8Array {
  const out = new Uint8Array(16)
  const bytes = new TextEncoder().encode(name.slice(0, 16))
  out.set(bytes)
  return out
}

export function packParamRequestList(targetSystem = 1): Uint8Array {
  return packMavlink2(21, Uint8Array.of(targetSystem, 0))
}

export function packParamRequestRead(
  index: number,
  targetSystem = 1,
  name = ""
): Uint8Array {
  const payload = new Uint8Array(20)
  payload[0] = index & 0xff
  payload[1] = (index >> 8) & 0xff
  payload[2] = targetSystem
  payload[3] = 0
  payload.set(encodeParamId(name), 4)
  return packMavlink2(20, payload)
}

/** PARAM_REQUEST_READ by name (param_index = -1). */
export function packParamRequestReadByName(
  name: string,
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(20)
  payload[0] = targetSystem
  payload[1] = 0
  payload.set(encodeParamId(name), 2)
  payload[18] = 0xff
  payload[19] = 0xff
  return packMavlink2(20, payload)
}

export function packParamSet(
  name: string,
  value: number,
  type: number,
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(23)
  payload.set(f32le(value), 0)
  payload[4] = targetSystem
  payload[5] = 0
  payload.set(encodeParamId(name), 6)
  payload[22] = type
  return packMavlink2(23, payload)
}

export function packCommandLong(
  command: number,
  params: number[] = [],
  targetSystem = 1
): Uint8Array {
  const payload = new Uint8Array(33)
  for (let i = 0; i < 7; i += 1) {
    payload.set(f32le(params[i] ?? 0), i * 4)
  }
  payload[28] = command & 0xff
  payload[29] = (command >> 8) & 0xff
  payload[30] = targetSystem
  payload[31] = 0
  payload[32] = 0
  return packMavlink2(76, payload)
}
