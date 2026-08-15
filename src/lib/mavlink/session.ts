import { decodeTelemetry } from "@/lib/mavlink/decode"
import { handleMissionMessage, resetMissionTransfer } from "@/lib/mavlink/mission-protocol"
import {
  packCommandLong,
  packDoSetMode,
  packHeartbeat,
  packParamRequestList,
  packParamRequestRead,
  packParamSet,
  packRequestDataStream,
  packSetMessageInterval,
  packSetMode,
} from "@/lib/mavlink/pack"
import { decodeParamValue } from "@/lib/mavlink/params"
import { mavlinkParser } from "@/lib/mavlink/parser"
import { serialManager } from "@/lib/serial/manager"
import { useParamStore } from "@/lib/stores/param-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

const STREAMS: [number, number][] = [
  [0, 4],
  [1, 2],
  [2, 2],
  [3, 5],
  [6, 5],
  [10, 10],
  [11, 10],
  [12, 2],
]

const INTERVALS: [number, number][] = [
  [1, 500_000],
  [24, 200_000],
  [29, 200_000],
  [30, 50_000],
  [33, 100_000],
  [36, 100_000],
  [35, 100_000],
  [65, 100_000],
  [74, 50_000],
  [109, 500_000],
  [147, 1_000_000],
  [193, 200_000],
  [241, 200_000],
  [11039, 1_000_000],
]

let heartbeatTimer: number | null = null
let streamTimer: number | null = null
let paramRetryTimer: number | null = null
let armedSince: number | null = null

async function write(frame: Uint8Array): Promise<void> {
  try {
    await serialManager.write(frame)
  } catch {
    // Port may already be closing.
  }
}

async function requestStreams(): Promise<void> {
  for (const [streamId, rate] of STREAMS) {
    await write(packRequestDataStream(streamId, rate, 0))
    await write(packRequestDataStream(streamId, rate, 1))
  }
  for (const [msgid, interval] of INTERVALS) {
    await write(packSetMessageInterval(msgid, interval, 0))
    await write(packSetMessageInterval(msgid, interval, 1))
  }
}

export async function startMavlinkSession(): Promise<void> {
  stopMavlinkSession()
  mavlinkParser.reset()
  armedSince = null
  await write(packHeartbeat())
  await requestStreams()

  heartbeatTimer = window.setInterval(() => {
    void write(packHeartbeat())
  }, 1000)
  streamTimer = window.setInterval(() => {
    void requestStreams()
  }, 4000)
}

export function stopMavlinkSession(): void {
  if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer)
  if (streamTimer !== null) window.clearInterval(streamTimer)
  if (paramRetryTimer !== null) window.clearTimeout(paramRetryTimer)
  heartbeatTimer = null
  streamTimer = null
  paramRetryTimer = null
  mavlinkParser.reset()
  armedSince = null
  resetMissionTransfer()
  useParamStore.getState().reset()
}

function targetSystem(): number {
  return useTelemetryStore.getState().vehicleSysid || 1
}

function scheduleParamRetry(): void {
  if (paramRetryTimer !== null) window.clearTimeout(paramRetryTimer)
  paramRetryTimer = window.setTimeout(() => {
    void fillMissingParams()
  }, 1200)
}

async function fillMissingParams(): Promise<void> {
  const missing = useParamStore.getState().missingIndices()
  if (missing.length === 0) {
    const { expectedCount, params } = useParamStore.getState()
    if (expectedCount > 0 && Object.keys(params).length >= expectedCount) {
      useParamStore.setState({ status: "ready" })
    }
    return
  }
  const target = targetSystem()
  for (const index of missing.slice(0, 50)) {
    await write(packParamRequestRead(index, target))
  }
  if (useParamStore.getState().missingIndices().length > 0) scheduleParamRetry()
}

export async function requestParamList(): Promise<void> {
  useParamStore.getState().startDownload()
  const target = targetSystem()
  await write(packParamRequestList(0))
  await write(packParamRequestList(target))
  scheduleParamRetry()
}

export async function setVehicleParam(
  name: string,
  value: number,
  type: number
): Promise<void> {
  await write(packParamSet(name, value, type, targetSystem()))
}

export async function rebootFlightController(): Promise<void> {
  await write(packCommandLong(246, [1, 0, 0, 0, 0, 0, 0], targetSystem()))
}

export async function resetParamsToDefault(): Promise<void> {
  await write(packCommandLong(245, [2, 0, 0, 0, 0, 0, 0], targetSystem()))
}

export async function motorTest(
  motor: number,
  percent: number,
  timeoutSec = 2
): Promise<void> {
  await write(
    packCommandLong(209, [motor, 0, percent, timeoutSec, 0, 0, 0], targetSystem())
  )
}

export async function setFlightMode(customMode: number): Promise<void> {
  const { vehicleSysid, armed } = useTelemetryStore.getState()
  const target = vehicleSysid || 1
  const baseMode = 1 | (armed ? 0x80 : 0)
  await write(packSetMode(customMode, target, baseMode))
  await write(packDoSetMode(customMode, target))
}

export function ingestMavlink(chunk: Uint8Array): {
  messages: number
  crcErrors: number
  lostPackets: number
} {
  const parsed = mavlinkParser.push(chunk)
  const store = useTelemetryStore.getState()

  for (const message of parsed.messages) {
    if (handleMissionMessage(message)) {
      // Mission protocol consumes its own traffic.
    }

    if (message.msgid === 22) {
      const param = decodeParamValue(message)
      if (param) {
        useParamStore.getState().applyValue(param)
        if (useParamStore.getState().missingIndices().length > 0) {
          scheduleParamRetry()
        }
      }
    }

    const patch = decodeTelemetry(message)
    if (!patch) continue

    if (patch.armed === true && armedSince === null) armedSince = Date.now()
    if (patch.armed === false) armedSince = null

    const sensors = patch.sensors
      ? { ...store.sensors, ...patch.sensors }
      : store.sensors
    const rcChannels = patch.rcChannels
      ? Array.from({ length: Math.max(store.rcChannels.length, patch.rcChannels.length) }, (_, i) =>
          patch.rcChannels?.[i] ?? store.rcChannels[i] ?? null
        )
      : store.rcChannels

    let track = store.track
    if (patch.latitude != null && patch.longitude != null) {
      const last = track[track.length - 1]
      const moved =
        !last ||
        Math.abs(last[0] - patch.latitude) > 0.00001 ||
        Math.abs(last[1] - patch.longitude) > 0.00001
      if (moved) {
        track = [...track, [patch.latitude, patch.longitude] as [number, number]].slice(-200)
      }
    }

    const voltage = patch.batteryVoltage ?? store.batteryVoltage
    const current = patch.batteryCurrent ?? store.batteryCurrent

    store.apply({
      ...patch,
      sensors,
      rcChannels,
      track,
      batteryPower:
        voltage != null && current != null ? voltage * current : store.batteryPower,
      timeInAir: armedSince === null ? 0 : (Date.now() - armedSince) / 1000,
    })
  }

  return {
    messages: parsed.messages.length,
    crcErrors: parsed.crcErrors,
    lostPackets: parsed.lostPackets,
  }
}
