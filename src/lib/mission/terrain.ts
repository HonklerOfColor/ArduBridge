import { fromEnu } from "@/lib/mission/geometry"
import type { LatLon } from "@/lib/mission/types"

export type TerrainGrid = {
  half: number
  segments: number
  heights: Float32Array
  homeElev: number
}

export type TileRange = {
  x0: number
  y0: number
  x1: number
  y1: number
  zoom: number
}

export type MapDrape = {
  canvas: HTMLCanvasElement
  range: TileRange | null
}

export type TileSource = "terrarium" | "satellite" | "streets"

const MAX_ELEV_TILES = 16
const MAX_MAP_TILES = 64
const FILL = { r: 21, g: 32, b: 51 }

export function lonLatToTile(lon: number, lat: number, z: number) {
  const n = 2 ** z
  const x = ((lon + 180) / 360) * n
  const latRad = (lat * Math.PI) / 180
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  return { x, y }
}

export function terrariumHeight(r: number, g: number, b: number) {
  return r * 256 + g + b / 256 - 32768
}

function tileRange(origin: LatLon, half: number, zoom: number): TileRange {
  const sw = fromEnu(-half, 0, -half, origin)
  const ne = fromEnu(half, 0, half, origin)
  const nw = lonLatToTile(sw.lon, ne.lat, zoom)
  const se = lonLatToTile(ne.lon, sw.lat, zoom)
  const xs = [Math.floor(nw.x), Math.floor(se.x)]
  const ys = [Math.floor(nw.y), Math.floor(se.y)]
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
    zoom,
  }
}

export function pickZoom(
  origin: LatLon,
  halfM: number,
  maxZoom: number,
  maxTiles: number
) {
  for (let z = maxZoom; z >= 10; z -= 1) {
    const range = tileRange(origin, halfM, z)
    const count = (range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1)
    if (count > 0 && count <= maxTiles) return z
  }
  return 10
}

function tileUrl(source: TileSource, z: number, x: number, y: number) {
  return `/api/tiles/${source}/${z}/${x}/${y}`
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    if (!url.startsWith("/")) img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`tile failed: ${url}`))
    img.src = url
  })
}

async function stitchTiles(source: TileSource, range: TileRange) {
  const cols = Math.max(1, range.x1 - range.x0 + 1)
  const rows = Math.max(1, range.y1 - range.y0 + 1)
  const canvas = document.createElement("canvas")
  canvas.width = cols * 256
  canvas.height = rows * 256
  const ctx = canvas.getContext("2d", { willReadFrequently: source === "terrarium" })
  if (!ctx) throw new Error("no 2d context")
  if (source === "terrarium") ctx.clearRect(0, 0, canvas.width, canvas.height)
  else {
    ctx.fillStyle = `rgb(${FILL.r},${FILL.g},${FILL.b})`
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  let drawn = 0
  await Promise.all(
    Array.from({ length: rows }, (_, row) =>
      Array.from({ length: cols }, async (_, col) => {
        const x = range.x0 + col
        const y = range.y0 + row
        try {
          const img = await loadImage(tileUrl(source, range.zoom, x, y))
          ctx.drawImage(img, col * 256, row * 256)
          drawn += 1
        } catch {
          /* keep hole / fill */
        }
      })
    ).flat()
  )
  return { canvas, drawn, total: cols * rows }
}

function isFillPixel(r: number, g: number, b: number, a: number) {
  return a < 16 || (r === FILL.r && g === FILL.g && b === FILL.b)
}

function sampleTerrarium(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  fx: number,
  fy: number
): number | null {
  const x = Math.min(width - 1, Math.max(0, fx))
  const y = Math.min(height - 1, Math.max(0, fy))
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(width - 1, x0 + 1)
  const y1 = Math.min(height - 1, y0 + 1)
  const tx = x - x0
  const ty = y - y0
  const at = (ix: number, iy: number) => {
    const i = (iy * width + ix) * 4
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]
    if (isFillPixel(r, g, b, a)) return null
    const h = terrariumHeight(r, g, b)
    if (!Number.isFinite(h) || h < -80 || h > 8500) return null
    return h
  }
  const h00 = at(x0, y0)
  const h10 = at(x1, y0)
  const h01 = at(x0, y1)
  const h11 = at(x1, y1)
  const samples = [h00, h10, h01, h11].filter((h): h is number => h != null)
  const local = samples.length > 0 ? median(samples) : null
  const parts = [
    [h00, (1 - tx) * (1 - ty)],
    [h10, tx * (1 - ty)],
    [h01, (1 - tx) * ty],
    [h11, tx * ty],
  ].filter((entry): entry is [number, number] => {
    if (entry[0] == null) return false
    if (local == null) return false
    return Math.abs(entry[0] - local) <= 80
  })
  if (parts.length === 0) return null
  let sum = 0
  let w = 0
  for (const [h, weight] of parts) {
    sum += h * weight
    w += weight
  }
  return w > 0 ? sum / w : null
}

function median(values: number[]) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function sanitizeHeights(
  raw: Array<number | null>,
  homeSample: number | null,
  verts: number
) {
  const valid = raw.filter((h): h is number => h != null)
  const mid = median(valid)
  const lo = mid - 400
  const hi = mid + 400
  const heights = new Float32Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) {
    const h = raw[i]
    heights[i] = h != null && h >= lo && h <= hi ? h : mid
  }
  despikeHeights(heights, verts)
  const homeElev =
    homeSample != null && homeSample >= lo && homeSample <= hi ? homeSample : mid
  return { heights, homeElev }
}

/** Replace isolated DEM spikes/pits with the 3×3 neighbor median. */
function despikeHeights(heights: Float32Array, verts: number) {
  const prev = new Float32Array(heights)
  for (let pass = 0; pass < 2; pass += 1) {
    if (pass === 1) prev.set(heights)
    for (let j = 0; j < verts; j += 1) {
      for (let i = 0; i < verts; i += 1) {
        const neighbors: number[] = []
        for (let dj = -1; dj <= 1; dj += 1) {
          for (let di = -1; di <= 1; di += 1) {
            if (di === 0 && dj === 0) continue
            const ii = i + di
            const jj = j + dj
            if (ii < 0 || jj < 0 || ii >= verts || jj >= verts) continue
            neighbors.push(prev[jj * verts + ii])
          }
        }
        if (neighbors.length < 3) continue
        const med = median(neighbors)
        const spread = Math.max(...neighbors) - Math.min(...neighbors)
        const limit = Math.max(28, spread * 1.6 + 8)
        const idx = j * verts + i
        if (Math.abs(prev[idx] - med) > limit) heights[idx] = med
      }
    }
  }
}

export async function loadElevationGrid(
  origin: LatLon,
  half: number,
  segments: number
): Promise<TerrainGrid> {
  const zoom = pickZoom(origin, half, 14, MAX_ELEV_TILES)
  const range = tileRange(origin, half, zoom)
  const { canvas } = await stitchTiles("terrarium", range)
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("no 2d context")
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const verts = segments + 1
  const raw: Array<number | null> = new Array(verts * verts)

  for (let j = 0; j < verts; j += 1) {
    for (let i = 0; i < verts; i += 1) {
      const x = -half + (i / segments) * half * 2
      const z = -half + (j / segments) * half * 2
      const ll = fromEnu(x, 0, z, origin)
      const tile = lonLatToTile(ll.lon, ll.lat, range.zoom)
      raw[j * verts + i] = sampleTerrarium(
        image.data,
        canvas.width,
        canvas.height,
        (tile.x - range.x0) * 256,
        (tile.y - range.y0) * 256
      )
    }
  }

  const homeTile = lonLatToTile(origin.lon, origin.lat, range.zoom)
  const homeSample = sampleTerrarium(
    image.data,
    canvas.width,
    canvas.height,
    (homeTile.x - range.x0) * 256,
    (homeTile.y - range.y0) * 256
  )
  const { heights, homeElev } = sanitizeHeights(raw, homeSample, verts)
  return { half, segments, heights, homeElev }
}

function exportUrl(origin: LatLon, half: number) {
  const dLat = (half / 6_371_000) * (180 / Math.PI)
  const dLon = dLat / Math.cos((origin.lat * Math.PI) / 180)
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${
    origin.lon - dLon
  },${origin.lat - dLat},${origin.lon + dLon},${origin.lat + dLat}&bboxSR=4326&imageSR=4326&size=2048,2048&format=jpg&f=image`
}

export async function loadMapCanvas(
  origin: LatLon,
  half: number,
  layer: "satellite" | "streets"
): Promise<MapDrape> {
  const zoom = pickZoom(
    origin,
    half,
    layer === "satellite" ? 19 : 17,
    MAX_MAP_TILES
  )
  const range = tileRange(origin, half, zoom)
  const { canvas, drawn, total } = await stitchTiles(layer, range)
  if (drawn >= Math.max(1, Math.ceil(total * 0.4))) {
    return { canvas: cropToEnu(canvas, range, origin, half), range: null }
  }
  try {
    const img = await loadImage(exportUrl(origin, half))
    const fallback = document.createElement("canvas")
    fallback.width = img.width
    fallback.height = img.height
    const ctx = fallback.getContext("2d")
    if (!ctx) return { canvas, range }
    ctx.drawImage(img, 0, 0)
    return { canvas: fallback, range: null }
  } catch {
    return { canvas, range }
  }
}

/** Crop the tile mosaic to the ENU square so linear UVs match 2D lat/lon. */
function cropToEnu(
  source: HTMLCanvasElement,
  range: TileRange,
  origin: LatLon,
  half: number
) {
  const sw = fromEnu(-half, 0, -half, origin)
  const ne = fromEnu(half, 0, half, origin)
  const swT = lonLatToTile(sw.lon, sw.lat, range.zoom)
  const neT = lonLatToTile(ne.lon, ne.lat, range.zoom)
  const sx = (swT.x - range.x0) * 256
  const ex = (neT.x - range.x0) * 256
  const ny = (neT.y - range.y0) * 256
  const sy = (swT.y - range.y0) * 256
  const w = ex - sx
  const h = sy - ny
  if (w < 2 || h < 2) return source
  const out = document.createElement("canvas")
  out.width = Math.max(1, Math.round(w))
  out.height = Math.max(1, Math.round(h))
  const ctx = out.getContext("2d")
  if (!ctx) return source
  ctx.drawImage(source, sx, ny, w, h, 0, 0, out.width, out.height)
  return out
}

/**
 * Linear ENU UVs on a north-up, west-left canvas (CanvasTexture flipY).
 * u: west→east, v: south→north. Do not invert U — that mirrors the map
 * against waypoints.
 */
export function terrainUv(
  _origin: LatLon,
  x: number,
  z: number,
  _range: TileRange | null,
  half: number
) {
  return {
    u: (x + half) / (half * 2),
    v: (z + half) / (half * 2),
  }
}

/** Bilinear sample, metres above home. */
export function heightAt(grid: TerrainGrid | null, x: number, z: number) {
  if (!grid) return 0
  const { half, segments, heights, homeElev } = grid
  const u = ((x + half) / (half * 2)) * segments
  const v = ((z + half) / (half * 2)) * segments
  const i0 = Math.min(segments, Math.max(0, Math.floor(u)))
  const j0 = Math.min(segments, Math.max(0, Math.floor(v)))
  const i1 = Math.min(segments, i0 + 1)
  const j1 = Math.min(segments, j0 + 1)
  const tx = Math.min(1, Math.max(0, u - i0))
  const ty = Math.min(1, Math.max(0, v - j0))
  const verts = segments + 1
  const h00 = heights[j0 * verts + i0]
  const h10 = heights[j0 * verts + i1]
  const h01 = heights[j1 * verts + i0]
  const h11 = heights[j1 * verts + i1]
  const h =
    h00 * (1 - tx) * (1 - ty) +
    h10 * tx * (1 - ty) +
    h01 * (1 - tx) * ty +
    h11 * tx * ty
  return h - homeElev
}

/**
 * XZ mesh: +X east, +Z north, +Y up.
 * Triangles wind so normals point +Y (visible from above).
 */
export function createTerrainGeometry(
  grid: TerrainGrid,
  origin: LatLon,
  mapRange: TileRange | null
) {
  const { half, segments, heights, homeElev } = grid
  const verts = segments + 1
  const positions = new Float32Array(verts * verts * 3)
  const uvs = new Float32Array(verts * verts * 2)
  const index = new Uint32Array(segments * segments * 6)

  for (let j = 0; j < verts; j += 1) {
    for (let i = 0; i < verts; i += 1) {
      const idx = j * verts + i
      const x = -half + (i / segments) * half * 2
      const z = -half + (j / segments) * half * 2
      const y = heights[idx] - homeElev
      positions[idx * 3] = x
      positions[idx * 3 + 1] = Number.isFinite(y) ? y : 0
      positions[idx * 3 + 2] = z
      const uv = terrainUv(origin, x, z, mapRange, half)
      uvs[idx * 2] = uv.u
      uvs[idx * 2 + 1] = uv.v
    }
  }

  let k = 0
  for (let j = 0; j < segments; j += 1) {
    for (let i = 0; i < segments; i += 1) {
      const a = j * verts + i
      const b = a + 1
      const c = a + verts
      const d = c + 1
      // SW, NW, NE and SW, NE, SE — CCW from +Y
      index[k++] = a
      index[k++] = c
      index[k++] = d
      index[k++] = a
      index[k++] = d
      index[k++] = b
    }
  }

  return { positions, uvs, index }
}
