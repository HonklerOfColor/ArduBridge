import { setVehicleParam } from "@/lib/mavlink/session"
import type { VehicleParam } from "@/lib/mavlink/params"
import type { MissionSettings } from "@/lib/mission/types"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useParamStore } from "@/lib/stores/param-store"

type SettingKey = "cruiseSpeed" | "climbSpeed" | "descendSpeed" | "turnRadius" | "yawMode"

const SPEED = ["WPNAV_SPEED", "WP_SPD"]
const SPEED_UP = ["WPNAV_SPEED_UP", "WP_SPEED_UP"]
const SPEED_DN = ["WPNAV_SPEED_DN", "WP_SPEED_DN"]
const RADIUS_CM = ["WPNAV_RADIUS"]
const RADIUS_M = ["WP_RADIUS_M"]
const YAW = ["WP_YAW_BEHAVIOR"]

let ignoreLoadUntil = 0
let writeTimer = 0
const pendingKeys = new Set<SettingKey>()

function pick(
  params: Record<string, VehicleParam>,
  names: string[]
): VehicleParam | null {
  for (const name of names) {
    const param = params[name]
    if (param) return param
  }
  return null
}

function round1(value: number) {
  return Math.round(value * 10) / 10
}

function nearly(a: number, b: number) {
  return Math.abs(a - b) < 0.051
}

function yawFromParam(value: number): MissionSettings["yawMode"] {
  const v = Math.round(value)
  if (v === 0) return "fixed"
  if (v === 3) return "along"
  return "auto"
}

function yawToParam(mode: MissionSettings["yawMode"]) {
  if (mode === "fixed") return 0
  if (mode === "along") return 3
  return 1
}

export function wpnavPatchFromParams(
  params: Record<string, VehicleParam>
): Partial<MissionSettings> {
  const patch: Partial<MissionSettings> = {}
  const speed = pick(params, SPEED)
  if (speed) patch.cruiseSpeed = Math.max(1, round1(speed.value / 100))
  const up = pick(params, SPEED_UP)
  if (up) patch.climbSpeed = Math.max(0.5, round1(up.value / 100))
  const down = pick(params, SPEED_DN)
  if (down) patch.descendSpeed = Math.max(0.3, round1(down.value / 100))
  const radiusM = pick(params, RADIUS_M)
  const radiusCm = pick(params, RADIUS_CM)
  if (radiusM) patch.turnRadius = Math.max(0.5, round1(radiusM.value))
  else if (radiusCm) patch.turnRadius = Math.max(0.5, round1(radiusCm.value / 100))
  const yaw = pick(params, YAW)
  if (yaw) patch.yawMode = yawFromParam(yaw.value)
  return patch
}

function settingsMatch(current: MissionSettings, patch: Partial<MissionSettings>) {
  if (patch.cruiseSpeed != null && !nearly(current.cruiseSpeed, patch.cruiseSpeed)) return false
  if (patch.climbSpeed != null && !nearly(current.climbSpeed, patch.climbSpeed)) return false
  if (patch.descendSpeed != null && !nearly(current.descendSpeed, patch.descendSpeed)) return false
  if (patch.turnRadius != null && !nearly(current.turnRadius, patch.turnRadius)) return false
  if (patch.yawMode != null && current.yawMode !== patch.yawMode) return false
  return true
}

export function applyWpnavFromFirmware(): boolean {
  if (Date.now() < ignoreLoadUntil) return false
  const { status, params } = useParamStore.getState()
  if (status !== "ready") return false
  const patch = wpnavPatchFromParams(params)
  if (Object.keys(patch).length === 0) return false
  const current = useMissionStore.getState().settings
  if (settingsMatch(current, patch)) return false
  useMissionStore.getState().setSettings(patch)
  return true
}

function collectWrites(
  settings: MissionSettings,
  params: Record<string, VehicleParam>,
  keys?: SettingKey[]
) {
  const writes: { name: string; value: number; type: number }[] = []
  const want = (key: SettingKey) => !keys || keys.includes(key)
  const add = (names: string[], value: number) => {
    const param = pick(params, names)
    if (!param || nearly(param.value, value)) return
    writes.push({ name: param.name, value, type: param.type })
  }
  if (want("cruiseSpeed")) add(SPEED, settings.cruiseSpeed * 100)
  if (want("climbSpeed")) add(SPEED_UP, settings.climbSpeed * 100)
  if (want("descendSpeed")) add(SPEED_DN, settings.descendSpeed * 100)
  if (want("turnRadius")) {
    add(RADIUS_CM, settings.turnRadius * 100)
    add(RADIUS_M, settings.turnRadius)
  }
  if (want("yawMode")) add(YAW, yawToParam(settings.yawMode))
  return writes
}

export async function writeWpnavToFirmware(
  settings: MissionSettings = useMissionStore.getState().settings,
  keys?: SettingKey[]
): Promise<number> {
  if (useConnectionStore.getState().status !== "connected") return 0
  const { params, status } = useParamStore.getState()
  if (status !== "ready") return 0
  const writes = collectWrites(settings, params, keys)
  if (writes.length === 0) return 0
  ignoreLoadUntil = Date.now() + 2500
  for (const write of writes) {
    await setVehicleParam(write.name, write.value, write.type)
    useParamStore.getState().applyValue({
      name: write.name,
      value: write.value,
      type: write.type,
      count: 0,
      index: 65535,
    })
  }
  return writes.length
}

export function scheduleWpnavWrite(keys: SettingKey[]) {
  for (const key of keys) pendingKeys.add(key)
  window.clearTimeout(writeTimer)
  writeTimer = window.setTimeout(() => {
    const batch = [...pendingKeys]
    pendingKeys.clear()
    void writeWpnavToFirmware(useMissionStore.getState().settings, batch)
  }, 550)
}

export function changeMissionSetting(patch: Partial<MissionSettings>) {
  useMissionStore.getState().setSettings(patch)
  const keys = (Object.keys(patch) as SettingKey[]).filter((key) =>
    ["cruiseSpeed", "climbSpeed", "descendSpeed", "turnRadius", "yawMode"].includes(key)
  )
  if (keys.length) scheduleWpnavWrite(keys)
}
