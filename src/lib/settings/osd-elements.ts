import raw from "@/lib/mavlink/param-docs.json"
import { getParamDoc } from "@/lib/mavlink/param-docs"

const docs = raw as Record<string, { d?: string; n?: string }>

export type OsdItem = {
  key: string
  label: string
  description: string
}

export type OsdGroup = {
  title: string
  items: OsdItem[]
}

const GROUP_KEYS: { title: string; keys: string[] }[] = [
  {
    title: "Flight",
    keys: [
      "ALTITUDE",
      "TER_HGT",
      "GSPEED",
      "VSPEED",
      "ASPEED",
      "ASPD1",
      "ASPD2",
      "THROTTLE",
      "HEADING",
      "PITCH",
      "ROLL",
      "FLTMODE",
      "ARMING",
      "FLTIME",
      "DIST",
      "EFF",
      "CLIMBEFF",
      "HORIZON",
      "CRSSHAIR",
      "SIDEBARS",
      "COMPASS",
      "WIND",
      "STATS",
      "FENCE",
      "MESSAGE",
      "CLK",
    ],
  },
  {
    title: "Navigation",
    keys: [
      "HOME",
      "HOMEDIR",
      "HOMEDIST",
      "WAYPOINT",
      "XTRACK",
      "RNGF",
      "PLUSCODE",
      "CALLSIGN",
    ],
  },
  {
    title: "Battery",
    keys: [
      "BATVOLT",
      "BAT_VOLT",
      "CURRENT",
      "POWER",
      "BATUSED",
      "CELLVOLT",
      "AVGCELLV",
      "ACRVOLT",
      "RESTVOLT",
      "BATTBAR",
      "BAT2VLT",
      "BAT2_VLT",
      "CURRENT2",
      "BAT2USED",
    ],
  },
  {
    title: "GPS",
    keys: ["SATS", "GPSLAT", "GPSLONG", "HDOP"],
  },
  {
    title: "RC / Link",
    keys: [
      "RSSI",
      "RSSIDBM",
      "LINK_Q",
      "RC_LQ",
      "RC_SNR",
      "RC_PWR",
      "RC_ANT",
      "VTX_PWR",
    ],
  },
  {
    title: "ESC / Motor",
    keys: ["RPM", "ESCRPM", "ESCAMPS", "ESCTEMP", "BLHRPM", "BLHAMPS", "BLHTEMP"],
  },
  {
    title: "Temperature",
    keys: ["TEMP", "ATEMP", "BTEMP"],
  },
]

const LABELS: Record<string, string> = {
  ACRVOLT: "Resting cell voltage",
  ALTITUDE: "Altitude",
  ARMING: "Arming status",
  ASPD1: "Airspeed 1",
  ASPD2: "Airspeed 2",
  ASPEED: "Airspeed (TECS)",
  ATEMP: "Airspeed temperature",
  AVGCELLV: "Average cell voltage",
  BAT2USED: "Battery 2 used",
  BAT2VLT: "Battery 2 voltage",
  BAT2_VLT: "Battery 2 voltage",
  BATTBAR: "Battery bar",
  BATUSED: "Battery used",
  BATVOLT: "Battery voltage",
  BAT_VOLT: "Battery voltage",
  BLHAMPS: "BLHeli current",
  BLHRPM: "BLHeli RPM",
  BLHTEMP: "BLHeli temperature",
  BTEMP: "Baro 2 temperature",
  CALLSIGN: "Callsign",
  CELLVOLT: "Cell voltage",
  CLIMBEFF: "Climb efficiency",
  CLK: "Clock",
  COMPASS: "Compass rose",
  CRSSHAIR: "Crosshair",
  CURRENT: "Current",
  CURRENT2: "Battery 2 current",
  DIST: "Distance flown",
  EFF: "Efficiency",
  ESCAMPS: "ESC current",
  ESCRPM: "ESC RPM",
  ESCTEMP: "ESC temperature",
  FENCE: "Fence",
  FLTIME: "Flight time",
  FLTMODE: "Flight mode",
  GPSLAT: "Latitude",
  GPSLONG: "Longitude",
  GSPEED: "Ground speed",
  HDOP: "HDOP",
  HEADING: "Heading",
  HOMEDIR: "Home direction",
  HOMEDIST: "Home distance",
  HOME: "Home",
  HORIZON: "Horizon",
  LINK_Q: "Link quality",
  MESSAGE: "MAVLink messages",
  PITCH: "Pitch",
  PLUSCODE: "Plus code",
  POWER: "Power",
  RC_ANT: "RC antenna",
  RC_LQ: "RC link quality",
  RC_PWR: "RC TX power",
  RC_SNR: "RC SNR",
  RESTVOLT: "Resting voltage",
  RNGF: "Rangefinder",
  ROLL: "Roll",
  RPM: "Rotor RPM",
  RSSIDBM: "RSSI dBm",
  RSSI: "RSSI",
  SATS: "GPS satellites",
  SIDEBARS: "Sidebars",
  STATS: "Flight stats",
  TEMP: "Baro temperature",
  TER_HGT: "Height above terrain",
  THROTTLE: "Throttle",
  VSPEED: "Vertical speed",
  VTX_PWR: "VTX power",
  WAYPOINT: "Next waypoint",
  WIND: "Wind",
  XTRACK: "Crosstrack error",
}

const ALIAS_SKIP = new Set(["BAT_VOLT", "BAT2_VLT"])

function humanize(key: string): string {
  return key
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function itemFromKey(key: string): OsdItem {
  const doc = getParamDoc(`OSD1_${key}_EN`)
  return {
    key,
    label: LABELS[key] ?? humanize(key),
    description: doc?.description ?? "",
  }
}

function keysFromDocs(): string[] {
  const keys: string[] = []
  for (const name of Object.keys(docs)) {
    const match = name.match(/^OSD1_(.+)_EN$/)
    if (match?.[1]) keys.push(match[1])
  }
  return keys.sort()
}

function keysFromParams(
  screen: number,
  paramNames: Iterable<string>
): string[] {
  const prefix = `OSD${screen}_`
  const keys: string[] = []
  for (const name of paramNames) {
    if (!name.startsWith(prefix) || !name.endsWith("_EN")) continue
    if (name === `${prefix}ENABLE`) continue
    keys.push(name.slice(prefix.length, -3))
  }
  return keys.sort()
}

export function osdGroupsFor(
  screen: number,
  paramNames: string[]
): OsdGroup[] {
  const live = keysFromParams(screen, paramNames)
  const fromDocs = keysFromDocs()
  const available = new Set(live.length ? live : fromDocs)
  if (!live.length) {
    for (const alias of ALIAS_SKIP) available.delete(alias)
  }

  const used = new Set<string>()
  const groups: OsdGroup[] = []
  for (const group of GROUP_KEYS) {
    const items = group.keys
      .filter((key) => available.has(key))
      .map((key) => {
        used.add(key)
        return itemFromKey(key)
      })
    if (items.length) groups.push({ title: group.title, items })
  }

  const leftover = [...available]
    .filter((key) => !used.has(key))
    .map(itemFromKey)
  if (leftover.length) groups.push({ title: "Other", items: leftover })
  return groups
}

export function allOsdItems(groups: OsdGroup[]): OsdItem[] {
  return groups.flatMap((group) => group.items)
}

export const OSD_COLS = 30
export const OSD_ROWS = 16

export type OsdTelemetry = {
  armed: boolean
  flightMode: string
  altitude: number | null
  climb: number | null
  groundspeed: number | null
  airspeed: number | null
  heading: number
  throttle: number | null
  latitude: number | null
  longitude: number | null
  satellites: number | null
  gpsHdop: number | null
  batteryVoltage: number | null
  batteryCurrent: number | null
  batteryPower: number | null
  batteryRemaining: number | null
  rssi: number | null
}

export function osdPreviewText(key: string, t: OsdTelemetry): string {
  const alt = t.altitude == null ? "—" : t.altitude.toFixed(0)
  const volts = t.batteryVoltage == null ? "—" : t.batteryVoltage.toFixed(1)
  const amps = t.batteryCurrent == null ? "—" : t.batteryCurrent.toFixed(1)
  const mode = t.flightMode.replace("STABILIZE", "STAB").slice(0, 6)
  switch (key) {
    case "ARMING":
      return t.armed ? "ARMED" : "DISARMED"
    case "FLTMODE":
      return mode
    case "ALTITUDE":
      return `${alt}m`
    case "TER_HGT":
      return `${alt}t`
    case "GSPEED":
      return t.groundspeed == null ? "G —" : `G ${t.groundspeed.toFixed(0)}`
    case "VSPEED":
      return t.climb == null ? "V —" : `V ${t.climb.toFixed(1)}`
    case "ASPEED":
    case "ASPD1":
    case "ASPD2":
      return t.airspeed == null ? "A —" : `A ${t.airspeed.toFixed(0)}`
    case "THROTTLE":
      return t.throttle == null ? "T —" : `${Math.round(t.throttle)}%`
    case "HEADING":
      return `${Math.round(((t.heading % 360) + 360) % 360).toString().padStart(3, "0")}`
    case "PITCH":
      return "P —"
    case "ROLL":
      return "R —"
    case "BATVOLT":
    case "BAT_VOLT":
      return `${volts}V`
    case "CURRENT":
      return `${amps}A`
    case "POWER":
      return t.batteryPower == null ? "—W" : `${Math.round(t.batteryPower)}W`
    case "BATUSED":
      return "0mAh"
    case "CELLVOLT":
    case "AVGCELLV":
    case "ACRVOLT":
    case "RESTVOLT":
      return t.batteryVoltage == null ? "—v" : `${(t.batteryVoltage / 6).toFixed(2)}v`
    case "BATTBAR":
      return t.batteryRemaining == null ? "BAT" : `BAT ${t.batteryRemaining}%`
    case "SATS":
      return `S${t.satellites ?? 0}`
    case "GPSLAT":
      return t.latitude == null ? "LAT —" : t.latitude.toFixed(5)
    case "GPSLONG":
      return t.longitude == null ? "LON —" : t.longitude.toFixed(5)
    case "HDOP":
      return t.gpsHdop == null ? "HDOP —" : `H ${t.gpsHdop.toFixed(1)}`
    case "RSSI":
      return t.rssi == null ? "RSSI —" : `RSSI ${t.rssi}`
    case "RSSIDBM":
      return "dBm —"
    case "LINK_Q":
    case "RC_LQ":
      return "LQ —"
    case "HORIZON":
      return "---- + ----"
    case "CRSSHAIR":
      return "+"
    case "SIDEBARS":
      return "│         │"
    case "COMPASS":
      return "N · E · S · W"
    case "HOME":
    case "HOMEDIR":
      return "⌂"
    case "HOMEDIST":
      return "⌂ —"
    case "FLTIME":
      return "00:00"
    case "MESSAGE":
      return "MESSAGE"
    default:
      return LABELS[key] ?? humanize(key)
  }
}
