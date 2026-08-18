export type MissionKind =
  | "home"
  | "takeoff"
  | "waypoint"
  | "spline"
  | "land"
  | "rtl"
  | "loiter"
  | "loiterTurns"
  | "loiterTime"
  | "loiterToAlt"
  | "changeAlt"
  | "delay"
  | "yaw"
  | "speed"
  | "jump"
  | "gimbal"
  | "camera"
  | "cameraShot"
  | "relay"

export type MissionItem = {
  id: string
  kind: MissionKind
  command: number
  frame: number
  lat: number | null
  lon: number | null
  alt: number
  p1: number
  p2: number
  p3: number
  p4: number
  autocontinue: boolean
  poiId: string | null
}

export type MissionPoi = {
  id: string
  name: string
  lat: number
  lon: number
  alt: number
}

export type LatLon = { lat: number; lon: number; alt?: number }

export type MissionSettings = {
  cruiseSpeed: number
  climbSpeed: number
  descendSpeed: number
  turnRadius: number
  turnMode: "straight" | "spline"
  yawMode: "auto" | "along" | "fixed"
  rtlAfterMission: boolean
  defaultGimbalPitch: number
  defaultAltitude: number
}

export type SurveySettings = {
  gridSpacing: number
  scanAngle: number
  overshoot: number
  altitude: number
  refly90: boolean
  hoverCapture: boolean
  terrainFollowing: boolean
}

export type CameraOptics = {
  sensorWidth: number
  focalLength: number
  imageWidth: number
  overlap: number
}

export type MissionTab = "manual" | "survey" | "settings"
export type MapLayer = "satellite" | "streets"

export const DEFAULT_MISSION_SETTINGS: MissionSettings = {
  cruiseSpeed: 5,
  climbSpeed: 2,
  descendSpeed: 1.5,
  turnRadius: 2,
  turnMode: "straight",
  yawMode: "auto",
  rtlAfterMission: false,
  defaultGimbalPitch: 0,
  defaultAltitude: 30,
}

export const DEFAULT_SURVEY: SurveySettings = {
  gridSpacing: 26,
  scanAngle: 0,
  overshoot: 5,
  altitude: 59,
  refly90: false,
  hoverCapture: false,
  terrainFollowing: false,
}

export const DEFAULT_CAMERA: CameraOptics = {
  sensorWidth: 13.2,
  focalLength: 8.8,
  imageWidth: 5472,
  overlap: 70,
}

export const MAV_CMD = {
  WAYPOINT: 16,
  LOITER_UNLIM: 17,
  LOITER_TURNS: 18,
  LOITER_TIME: 19,
  RTL: 20,
  LAND: 21,
  TAKEOFF: 22,
  LOITER_TO_ALT: 31,
  SPLINE: 82,
  CONDITION_DELAY: 112,
  CONDITION_CHANGE_ALT: 113,
  CONDITION_YAW: 115,
  DO_JUMP: 177,
  DO_CHANGE_SPEED: 178,
  DO_SET_HOME: 179,
  DO_SET_RELAY: 181,
  DO_SET_ROI: 195,
  DO_DIGICAM: 203,
  DO_MOUNT: 205,
} as const

export type ItemParamKey = "alt" | "lat" | "lon" | "p1" | "p2" | "p3" | "p4"

export type ItemParamField = {
  key: ItemParamKey
  label: string
  digits: number
}

/** Extra mission-item fields shown in the manual card, per command. */
export const KIND_PARAMS: Record<MissionKind, ItemParamField[]> = {
  waypoint: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Delay(s)", digits: 1 },
    { key: "p2", label: "Acc.R(m)", digits: 1 },
    { key: "p3", label: "Pass.R(m)", digits: 1 },
    { key: "p4", label: "Yaw(°)", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  spline: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Delay(s)", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  takeoff: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Pitch(°)", digits: 1 },
    { key: "p4", label: "Yaw(°)", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  land: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Abort(m)", digits: 1 },
    { key: "p4", label: "Yaw(°)", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  rtl: [],
  loiter: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p3", label: "Radius", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  loiterTurns: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Count", digits: 0 },
    { key: "p3", label: "Radius", digits: 1 },
    { key: "p4", label: "Exit", digits: 0 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  loiterTime: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "T(s)", digits: 1 },
    { key: "p3", label: "Radius", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  loiterToAlt: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p2", label: "Radius", digits: 1 },
    { key: "p1", label: "Hdg", digits: 0 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  changeAlt: [
    { key: "alt", label: "Height", digits: 1 },
    { key: "p1", label: "Rate(m/s)", digits: 1 },
  ],
  delay: [{ key: "p1", label: "T(s)", digits: 1 }],
  yaw: [
    { key: "p1", label: "Angle(°)", digits: 1 },
    { key: "p2", label: "Rate(°/s)", digits: 1 },
    { key: "p3", label: "Dir", digits: 0 },
    { key: "p4", label: "Rel", digits: 0 },
  ],
  speed: [
    { key: "p1", label: "Type", digits: 0 },
    { key: "p2", label: "m/s", digits: 1 },
    { key: "p3", label: "Thr%", digits: 0 },
  ],
  jump: [
    { key: "p1", label: "Seq", digits: 0 },
    { key: "p2", label: "Repeat", digits: 0 },
  ],
  home: [
    { key: "alt", label: "Alt AMSL", digits: 1 },
    { key: "lat", label: "Lat", digits: 7 },
    { key: "lon", label: "Lon", digits: 7 },
  ],
  camera: [
    { key: "p1", label: "On", digits: 0 },
    { key: "p2", label: "Zoom", digits: 0 },
    { key: "p4", label: "Focus", digits: 0 },
  ],
  cameraShot: [
    { key: "p1", label: "Shots", digits: 0 },
    { key: "p2", label: "Period(s)", digits: 1 },
  ],
  gimbal: [
    { key: "p1", label: "Pitch(°)", digits: 1 },
    { key: "p2", label: "Roll(°)", digits: 1 },
    { key: "p3", label: "Yaw(°)", digits: 1 },
    { key: "p4", label: "Mode", digits: 0 },
  ],
  relay: [
    { key: "p1", label: "Relay", digits: 0 },
    { key: "p2", label: "State", digits: 0 },
  ],
}

export const COMMAND_OPTIONS: { kind: MissionKind; label: string }[] = [
  { kind: "waypoint", label: "Waypoint" },
  { kind: "spline", label: "Spline WP" },
  { kind: "takeoff", label: "Takeoff" },
  { kind: "land", label: "Land" },
  { kind: "rtl", label: "RTL" },
  { kind: "loiter", label: "Loiter" },
  { kind: "loiterTurns", label: "Loiter Turns" },
  { kind: "loiterTime", label: "Loiter Time" },
  { kind: "loiterToAlt", label: "Loiter To Alt" },
  { kind: "changeAlt", label: "Change Alt" },
  { kind: "delay", label: "Delay" },
  { kind: "yaw", label: "Set Yaw" },
  { kind: "speed", label: "Change Speed" },
  { kind: "jump", label: "Jump" },
  { kind: "home", label: "Set Home" },
  { kind: "camera", label: "Camera Trigger" },
  { kind: "cameraShot", label: "Camera Shot" },
  { kind: "gimbal", label: "Mount Control" },
  { kind: "relay", label: "Set Relay" },
]

const SPATIAL_KINDS = new Set<MissionKind>([
  "home",
  "takeoff",
  "waypoint",
  "spline",
  "land",
  "loiter",
  "loiterTurns",
  "loiterTime",
  "loiterToAlt",
])

export function isSpatialKind(kind: MissionKind): boolean {
  return SPATIAL_KINDS.has(kind)
}

export const FRAME = {
  GLOBAL: 0,
  RELATIVE: 3,
  TERRAIN: 10,
} as const

export function kindLabel(kind: MissionKind): string {
  return COMMAND_OPTIONS.find((option) => option.kind === kind)?.label ?? kind
}

export function kindFromCommand(command: number, seq: number): MissionKind {
  if (seq === 0 && (command === MAV_CMD.WAYPOINT || command === MAV_CMD.DO_SET_HOME)) {
    return "home"
  }
  switch (command) {
    case MAV_CMD.TAKEOFF:
      return "takeoff"
    case MAV_CMD.LAND:
      return "land"
    case MAV_CMD.RTL:
      return "rtl"
    case MAV_CMD.LOITER_UNLIM:
      return "loiter"
    case MAV_CMD.LOITER_TURNS:
      return "loiterTurns"
    case MAV_CMD.LOITER_TIME:
      return "loiterTime"
    case MAV_CMD.LOITER_TO_ALT:
      return "loiterToAlt"
    case MAV_CMD.SPLINE:
      return "spline"
    case MAV_CMD.CONDITION_CHANGE_ALT:
      return "changeAlt"
    case MAV_CMD.CONDITION_DELAY:
      return "delay"
    case MAV_CMD.CONDITION_YAW:
      return "yaw"
    case MAV_CMD.DO_JUMP:
      return "jump"
    case MAV_CMD.DO_SET_HOME:
      return "home"
    case MAV_CMD.DO_SET_RELAY:
      return "relay"
    case MAV_CMD.DO_MOUNT:
      return "gimbal"
    case MAV_CMD.DO_DIGICAM:
      return "camera"
    case MAV_CMD.DO_CHANGE_SPEED:
      return "speed"
    default:
      return "waypoint"
  }
}

export function isSpatial(item: MissionItem): boolean {
  return isSpatialKind(item.kind) && item.lat != null && item.lon != null
}

/** Height above home in meters. Home AMSL stays on the item for upload. */
export function flightAltitude(item: MissionItem, home?: MissionItem | null): number {
  if (item.kind === "home") return 0
  if (item.frame === FRAME.GLOBAL) {
    const homeAmsl = home?.kind === "home" ? home.alt : 0
    return homeAmsl > 1 ? item.alt - homeAmsl : item.alt
  }
  return item.alt
}

export function commandForKind(kind: MissionKind): number {
  switch (kind) {
    case "home":
      return MAV_CMD.WAYPOINT
    case "waypoint":
      return MAV_CMD.WAYPOINT
    case "takeoff":
      return MAV_CMD.TAKEOFF
    case "land":
      return MAV_CMD.LAND
    case "rtl":
      return MAV_CMD.RTL
    case "loiter":
      return MAV_CMD.LOITER_UNLIM
    case "loiterTurns":
      return MAV_CMD.LOITER_TURNS
    case "loiterTime":
      return MAV_CMD.LOITER_TIME
    case "loiterToAlt":
      return MAV_CMD.LOITER_TO_ALT
    case "spline":
      return MAV_CMD.SPLINE
    case "changeAlt":
      return MAV_CMD.CONDITION_CHANGE_ALT
    case "delay":
      return MAV_CMD.CONDITION_DELAY
    case "yaw":
      return MAV_CMD.CONDITION_YAW
    case "jump":
      return MAV_CMD.DO_JUMP
    case "relay":
      return MAV_CMD.DO_SET_RELAY
    case "gimbal":
      return MAV_CMD.DO_MOUNT
    case "camera":
    case "cameraShot":
      return MAV_CMD.DO_DIGICAM
    case "speed":
      return MAV_CMD.DO_CHANGE_SPEED
  }
}

export function nextId(): string {
  return `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function makeItem(
  kind: MissionKind,
  lat: number | null,
  lon: number | null,
  alt: number,
  extra: Partial<MissionItem> = {}
): MissionItem {
  return {
    id: nextId(),
    kind,
    command: commandForKind(kind),
    frame: kind === "home" ? FRAME.GLOBAL : FRAME.RELATIVE,
    lat: isSpatialKind(kind) ? lat : null,
    lon: isSpatialKind(kind) ? lon : null,
    alt,
    p1: 0,
    p2: 0,
    p3: 0,
    p4: 0,
    autocontinue: true,
    poiId: null,
    ...extra,
  }
}

export function applyKind(item: MissionItem, kind: MissionKind): MissionItem {
  const spatial = isSpatialKind(kind)
  return {
    ...item,
    kind,
    command: commandForKind(kind),
    frame: kind === "home" ? FRAME.GLOBAL : FRAME.RELATIVE,
    lat: spatial ? item.lat : null,
    lon: spatial ? item.lon : null,
    poiId: spatial ? item.poiId : null,
  }
}
