import {
  FRAME,
  makeItem,
  type LatLon,
  type MissionItem,
  type SurveySettings,
} from "@/lib/mission/types"

const EARTH_M = 6_371_000

export function haversine(
  a: LatLon & { alt?: number },
  b: LatLon & { alt?: number }
): number {
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(s)))
}

export function pathLength(points: LatLon[]): number {
  let total = 0
  for (let i = 1; i < points.length; i += 1) {
    total += haversine(points[i - 1], points[i])
  }
  return total
}

export function polygonArea(points: LatLon[]): number {
  if (points.length < 3) return 0
  const origin = points[0]
  const xy = points.map((p) => toXY(p, origin))
  let sum = 0
  for (let i = 0; i < xy.length; i += 1) {
    const [x1, y1] = xy[i]
    const [x2, y2] = xy[(i + 1) % xy.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

export function generateSurvey(
  polygon: LatLon[],
  settings: SurveySettings
): MissionItem[] {
  if (polygon.length < 3) return []
  const first = sweep(polygon, settings.scanAngle, settings)
  const items = [...first]
  if (settings.refly90) {
    items.push(...sweep(polygon, settings.scanAngle + 90, settings))
  }
  return items
}

function sweep(
  polygon: LatLon[],
  angleDeg: number,
  settings: SurveySettings
): MissionItem[] {
  const origin = polygon[0]
  const rad = toRad(angleDeg)
  const rotated = polygon.map((p) => rotate(toXY(p, origin), -rad))
  const ys = rotated.map(([, y]) => y)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const spacing = Math.max(2, settings.gridSpacing)
  const frame = settings.terrainFollowing ? FRAME.TERRAIN : FRAME.RELATIVE
  const items: MissionItem[] = []
  let dir = 1

  for (let y = minY; y <= maxY + 0.01; y += spacing) {
    const xs = horizontalHits(rotated, y).sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      let x0 = xs[i] - settings.overshoot
      let x1 = xs[i + 1] + settings.overshoot
      if (dir < 0) [x0, x1] = [x1, x0]
      for (const x of [x0, x1]) {
        const [ux, uy] = rotate([x, y], rad)
        const ll = fromXY([ux, uy], origin)
        const wp = makeItem("waypoint", ll.lat, ll.lon, settings.altitude, { frame })
        items.push(wp)
        if (settings.hoverCapture) {
          items.push(
            makeItem("camera", null, null, 0, {
              p1: 1,
              p2: 0,
              p3: 0,
              p4: 0,
            })
          )
        }
      }
    }
    dir *= -1
  }
  return items
}

function horizontalHits(poly: [number, number][], y: number): number[] {
  const hits: number[] = []
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i]
    const [x2, y2] = poly[(i + 1) % poly.length]
    if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
      const t = (y - y1) / (y2 - y1)
      hits.push(x1 + t * (x2 - x1))
    }
  }
  return hits
}

/** Local ENU meters: x = east, y = up, z = north. */
export function toEnu(
  lat: number,
  lon: number,
  alt: number,
  origin: LatLon
): { x: number; y: number; z: number } {
  const [east, north] = toXY({ lat, lon }, origin)
  return { x: east, y: alt, z: north }
}

export function fromEnu(
  x: number,
  _y: number,
  z: number,
  origin: LatLon
): LatLon {
  return fromXY([x, z], origin)
}

function toXY(p: LatLon, origin: LatLon): [number, number] {
  const x =
    toRad(p.lon - origin.lon) * EARTH_M * Math.cos(toRad(origin.lat))
  const y = toRad(p.lat - origin.lat) * EARTH_M
  return [x, y]
}

function fromXY([x, y]: [number, number], origin: LatLon): LatLon {
  return {
    lat: origin.lat + (y / EARTH_M) * (180 / Math.PI),
    lon:
      origin.lon +
      (x / (EARTH_M * Math.cos(toRad(origin.lat)))) * (180 / Math.PI),
  }
}

function rotate([x, y]: [number, number], rad: number): [number, number] {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [x * c - y * s, x * s + y * c]
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}
