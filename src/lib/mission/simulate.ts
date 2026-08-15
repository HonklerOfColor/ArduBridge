import { haversine } from "@/lib/mission/geometry"
import {
  flightAltitude,
  isSpatial,
  type MissionItem,
  type MissionPoi,
  type MissionSettings,
} from "@/lib/mission/types"

const EARTH_M = 6_371_000

export type SimPoint = { lat: number; lon: number; alt: number }

export type SimSegment = {
  t0: number
  t1: number
  from: SimPoint
  to: SimPoint
  itemIndex: number
  mode: "fly" | "wait" | "orbit"
  radius?: number
  turns?: number
  startAngle?: number
  clockwise?: boolean
  lookAt?: SimPoint | null
}

export type SimPose = {
  lat: number
  lon: number
  alt: number
  heading: number
  gs: number
  vs: number
  itemIndex: number
  progress: number
  lookAt: SimPoint | null
}

export type SimPlan = {
  segments: SimSegment[]
  duration: number
  distance: number
}

function toRad(deg: number) {
  return (deg * Math.PI) / 180
}

function bearing(from: SimPoint, to: SimPoint): number {
  const dLon = toRad(to.lon - from.lon)
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const y = Math.sin(dLon) * Math.cos(lat2)
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function offset(point: SimPoint, headingDeg: number, distM: number): SimPoint {
  const brng = toRad(headingDeg)
  const lat1 = toRad(point.lat)
  const lon1 = toRad(point.lon)
  const ang = distM / EARTH_M
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(brng)
  )
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(ang) * Math.cos(lat1),
      Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
    )
  return {
    lat: (lat2 * 180) / Math.PI,
    lon: (lon2 * 180) / Math.PI,
    alt: point.alt,
  }
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function flyTime(from: SimPoint, to: SimPoint, settings: MissionSettings) {
  const dist = haversine(from, to)
  const dAlt = to.alt - from.alt
  const cruise = Math.max(0.3, settings.cruiseSpeed)
  const climb = Math.max(0.2, settings.climbSpeed)
  const descend = Math.max(0.2, settings.descendSpeed)
  const horiz = dist / cruise
  const vert = dAlt > 0 ? dAlt / climb : dAlt < 0 ? -dAlt / descend : 0
  return { dist, time: Math.max(horiz, vert, 0.05), dAlt }
}

function isLoiterKind(kind: MissionItem["kind"]) {
  return (
    kind === "loiter" ||
    kind === "loiterTurns" ||
    kind === "loiterTime" ||
    kind === "loiterToAlt"
  )
}

function loiterRadius(item: MissionItem, settings: MissionSettings) {
  if (item.p3 !== 0) return Math.max(2, Math.abs(item.p3))
  if (item.p2 !== 0 && (item.kind === "loiterToAlt" || item.kind === "loiterTurns")) {
    return Math.max(2, Math.abs(item.p2))
  }
  return Math.max(8, settings.turnRadius)
}

function loiterTurnCount(item: MissionItem, radius: number, cruise: number) {
  if (item.kind === "loiterTurns") return item.p1 > 0 ? item.p1 : 1
  if (item.kind === "loiterTime") {
    const seconds = item.p1 > 0 ? item.p1 : 8
    return Math.max(0.25, (cruise * seconds) / (2 * Math.PI * radius))
  }
  return 1
}

function loiterApproach(
  from: SimPoint | null,
  center: SimPoint,
  radius: number,
  clockwise: boolean
): { entry: SimPoint; startAngle: number } {
  if (!from || haversine(from, center) < 0.5) {
    const startAngle = clockwise ? 0 : 180
    return { entry: { ...offset(center, startAngle, radius), alt: center.alt }, startAngle }
  }
  const inbound = bearing(from, center)
  const startAngle = (inbound + 180) % 360
  return { entry: { ...offset(center, startAngle, radius), alt: center.alt }, startAngle }
}

function wrap180(deg: number) {
  return ((((deg + 180) % 360) + 360) % 360) - 180
}

function isFlyThrough(kind: MissionItem["kind"]) {
  return kind === "waypoint" || kind === "spline" || kind === "home" || kind === "takeoff"
}

function isApproach(kind: MissionItem["kind"]) {
  return isFlyThrough(kind) || kind === "home" || kind === "takeoff"
}

/** Circular fillet matching ArduCopter S-curve / WPNAV_RADIUS cornering. */
function cornerArc(
  from: SimPoint,
  at: SimPoint,
  to: SimPoint,
  radius: number
): SimPoint[] | null {
  const dIn = haversine(from, at)
  const dOut = haversine(at, to)
  if (dIn < 1 || dOut < 1 || radius < 0.4) return null
  const inBrng = bearing(from, at)
  const outBrng = bearing(at, to)
  const turn = wrap180(outBrng - inBrng)
  const absTurn = Math.abs(turn)
  if (absTurn < 4 || absTurn > 170) return null
  const phi = toRad(absTurn / 2)
  let R = radius
  let L = R * Math.tan(phi)
  const maxL = Math.min(dIn, dOut) * 0.42
  if (L > maxL) {
    L = maxL
    R = L / Math.tan(phi)
  }
  if (R < 0.4 || L < 0.3) return null
  const clockwise = turn > 0
  const t1 = { ...offset(at, inBrng + 180, L), alt: at.alt }
  const t2 = { ...offset(at, outBrng, L), alt: at.alt }
  const center = offset(t1, inBrng + (clockwise ? 90 : -90), R)
  const a0 = bearing(center, t1)
  const a1 = bearing(center, t2)
  let sweep = wrap180(a1 - a0)
  if (clockwise && sweep < 0) sweep += 360
  if (!clockwise && sweep > 0) sweep -= 360
  const steps = Math.max(5, Math.round(Math.abs(sweep) / 7))
  const pts: SimPoint[] = [t1]
  for (let s = 1; s < steps; s += 1) {
    pts.push({ ...offset(center, a0 + (sweep * s) / steps, R), alt: at.alt })
  }
  pts.push(t2)
  return pts
}

function lookTarget(item: MissionItem, pois: MissionPoi[]): SimPoint | null {
  if (!item.poiId) return null
  const poi = pois.find((entry) => entry.id === item.poiId)
  if (!poi) return null
  return { lat: poi.lat, lon: poi.lon, alt: poi.alt }
}

export function buildSimPlan(
  items: MissionItem[],
  settings: MissionSettings,
  pois: MissionPoi[] = []
): SimPlan {
  const segments: SimSegment[] = []
  const home = items.find((item) => item.kind === "home" && item.lat != null && item.lon != null)
  let cursor: SimPoint | null = home
    ? { lat: home.lat as number, lon: home.lon as number, alt: 0 }
    : null
  let t = 0
  let distance = 0
  const cruise = Math.max(0.3, settings.cruiseSpeed)

  const pushFly = (to: SimPoint, itemIndex: number, lookAt: SimPoint | null = null) => {
    if (!cursor) {
      cursor = to
      return
    }
    const same =
      haversine(cursor, to) < 0.15 && Math.abs(cursor.alt - to.alt) < 0.15
    if (same) {
      cursor = to
      return
    }
    const { dist, time } = flyTime(cursor, to, settings)
    segments.push({ t0: t, t1: t + time, from: cursor, to, itemIndex, mode: "fly", lookAt })
    t += time
    distance += dist
    cursor = to
  }

  const pushWait = (seconds: number, itemIndex: number, lookAt: SimPoint | null = null) => {
    if (!cursor || seconds <= 0) return
    segments.push({
      t0: t,
      t1: t + seconds,
      from: cursor,
      to: cursor,
      itemIndex,
      mode: "wait",
      lookAt,
    })
    t += seconds
  }

  const pushOrbit = (
    center: SimPoint,
    radius: number,
    turns: number,
    clockwise: boolean,
    itemIndex: number,
    lookAt: SimPoint | null = null
  ) => {
    if (turns <= 0 || radius < 2) return
    const { entry, startAngle } = loiterApproach(cursor, center, radius, clockwise)
    if (cursor) pushFly(entry, itemIndex, null)
    else cursor = entry
    const length = 2 * Math.PI * radius * turns
    const time = Math.max(0.4, length / cruise)
    segments.push({
      t0: t,
      t1: t + time,
      from: center,
      to: center,
      itemIndex,
      mode: "orbit",
      radius,
      turns,
      startAngle,
      clockwise,
      lookAt,
    })
    t += time
    distance += length
    cursor = offset(center, startAngle + (clockwise ? 1 : -1) * turns * 360, radius)
    cursor = { ...cursor, alt: center.alt }
  }

  items.forEach((item, index) => {
    const lookAt = lookTarget(item, pois)
    if (item.kind === "delay") {
      pushWait(item.p1 > 0 ? item.p1 : 1, index, lookAt)
      return
    }
    if (item.kind === "changeAlt" && cursor) {
      pushFly({ ...cursor, alt: flightAltitude(item, home) }, index, lookAt)
      return
    }
    if (item.kind === "rtl" && home?.lat != null && home.lon != null) {
      pushFly({ lat: home.lat, lon: home.lon, alt: Math.max(cursor?.alt ?? 30, 20) }, index, lookAt)
      return
    }
    if (
      item.kind === "yaw" ||
      item.kind === "speed" ||
      item.kind === "jump" ||
      item.kind === "camera" ||
      item.kind === "cameraShot" ||
      item.kind === "gimbal" ||
      item.kind === "relay"
    ) {
      return
    }
    if (!isSpatial(item) || item.lat == null || item.lon == null) return

    const point: SimPoint = {
      lat: item.lat,
      lon: item.lon,
      alt: flightAltitude(item, home),
    }
    const radius = loiterRadius(item, settings)
    const clockwise = item.p3 >= 0

    if (isLoiterKind(item.kind)) {
      pushOrbit(point, radius, loiterTurnCount(item, radius, cruise), clockwise, index, lookAt)
      return
    }

    const prev = items
      .slice(0, index)
      .reverse()
      .find((row) => isSpatial(row))
    const next = items.slice(index + 1).find((row) => isSpatial(row))
    if (
      prev &&
      next &&
      isFlyThrough(item.kind) &&
      isApproach(prev.kind) &&
      isFlyThrough(next.kind) &&
      prev.lat != null &&
      prev.lon != null &&
      next.lat != null &&
      next.lon != null
    ) {
      const arc = cornerArc(
        { lat: prev.lat, lon: prev.lon, alt: flightAltitude(prev, home) },
        point,
        { lat: next.lat, lon: next.lon, alt: flightAltitude(next, home) },
        settings.turnRadius
      )
      if (arc) {
        for (const step of arc) pushFly(step, index, lookAt)
        return
      }
    }

    pushFly(point, index, lookAt)
  })

  if (
    settings.rtlAfterMission &&
    home?.lat != null &&
    home.lon != null &&
    !items.some((item) => item.kind === "rtl")
  ) {
    pushFly(
      { lat: home.lat, lon: home.lon, alt: Math.max(cursor?.alt ?? 30, 20) },
      items.length
    )
  }

  return { segments, duration: t, distance }
}

export function samplePlan(plan: SimPlan, time: number): SimPose | null {
  if (plan.segments.length === 0) return null
  const last = plan.segments[plan.segments.length - 1]
  const t = Math.min(Math.max(0, time), plan.duration)
  const seg =
    plan.segments.find((segment) => t >= segment.t0 && t <= segment.t1) ?? last
  const span = Math.max(0.001, seg.t1 - seg.t0)
  const u = Math.min(1, Math.max(0, (t - seg.t0) / span))

  if (seg.mode === "orbit" && seg.radius && seg.turns) {
    const dir = seg.clockwise === false ? -1 : 1
    const start = seg.startAngle ?? 0
    const angle = start + dir * u * seg.turns * 360
    const pos = offset(seg.from, angle, seg.radius)
    const heading = seg.lookAt
      ? bearing(pos, seg.lookAt)
      : (angle + (dir > 0 ? 90 : -90) + 360) % 360
    return {
      lat: pos.lat,
      lon: pos.lon,
      alt: lerp(seg.from.alt, seg.to.alt, u),
      heading,
      gs: (2 * Math.PI * seg.radius * seg.turns) / span,
      vs: (seg.to.alt - seg.from.alt) / span,
      itemIndex: seg.itemIndex,
      progress: plan.duration > 0 ? t / plan.duration : 0,
      lookAt: seg.lookAt ?? null,
    }
  }

  const lat = lerp(seg.from.lat, seg.to.lat, u)
  const lon = lerp(seg.from.lon, seg.to.lon, u)
  const alt = lerp(seg.from.alt, seg.to.alt, u)
  const dist = haversine(seg.from, seg.to)
  const gs = seg.mode === "wait" || span <= 0 ? 0 : dist / span
  const vs = (seg.to.alt - seg.from.alt) / span
  let heading = seg.lookAt
    ? bearing({ lat, lon, alt }, seg.lookAt)
    : bearing(seg.from, seg.to)
  if (!seg.lookAt && (seg.mode === "wait" || dist < 0.2)) {
    const idx = plan.segments.indexOf(seg)
    for (let i = idx - 1; i >= 0; i--) {
      const prev = plan.segments[i]
      if (prev.mode === "orbit") {
        const dir = prev.clockwise === false ? -1 : 1
        heading = ((prev.startAngle ?? 0) + dir * (prev.turns ?? 1) * 360 + (dir > 0 ? 90 : -90) + 360) % 360
        break
      }
      if (prev.mode === "fly") {
        heading = bearing(prev.from, prev.to)
        break
      }
    }
  }
  return {
    lat,
    lon,
    alt,
    heading,
    gs,
    vs,
    itemIndex: seg.itemIndex,
    progress: plan.duration > 0 ? t / plan.duration : 0,
    lookAt: seg.lookAt ?? null,
  }
}

export function formatSimTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  return `${m}:${String(s).padStart(2, "0")}`
}

export function missionTrack(
  items: MissionItem[],
  settings: MissionSettings
): SimPoint[] {
  const cruise = Math.max(0.3, settings.cruiseSpeed)
  const pts: SimPoint[] = []
  let cursor: SimPoint | null = null

  const push = (point: SimPoint) => {
    const last = pts[pts.length - 1]
    if (last && haversine(last, point) < 0.15 && Math.abs(last.alt - point.alt) < 0.15) {
      cursor = point
      return
    }
    pts.push(point)
    cursor = point
  }

  const home = items.find((item) => item.kind === "home")
  const spatial = items.filter(isSpatial)
  for (let i = 0; i < spatial.length; i += 1) {
    const item = spatial[i]
    const center: SimPoint = {
      lat: item.lat as number,
      lon: item.lon as number,
      alt: flightAltitude(item, home),
    }
    if (isLoiterKind(item.kind)) {
      const radius = loiterRadius(item, settings)
      const clockwise = item.p3 >= 0
      const { entry, startAngle } = loiterApproach(cursor, center, radius, clockwise)
      push(entry)
      const turns = loiterTurnCount(item, radius, cruise)
      push({
        ...offset(center, startAngle + (clockwise ? 1 : -1) * turns * 360, radius),
        alt: center.alt,
      })
      continue
    }
    const prev = spatial[i - 1]
    const next = spatial[i + 1]
    if (
      prev &&
      next &&
      isFlyThrough(item.kind) &&
      isApproach(prev.kind) &&
      isFlyThrough(next.kind)
    ) {
      const arc = cornerArc(
        {
          lat: prev.lat as number,
          lon: prev.lon as number,
          alt: flightAltitude(prev, home),
        },
        center,
        {
          lat: next.lat as number,
          lon: next.lon as number,
          alt: flightAltitude(next, home),
        },
        settings.turnRadius
      )
      if (arc) {
        for (const step of arc) push(step)
        continue
      }
    }
    push(center)
  }
  return pts
}

export function loiterCircle(center: SimPoint, radius: number, steps = 48): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i += 1) {
    const p = offset(center, (i / steps) * 360, radius)
    pts.push([p.lat, p.lon])
  }
  return pts
}
