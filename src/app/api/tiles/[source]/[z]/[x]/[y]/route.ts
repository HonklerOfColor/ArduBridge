import { NextResponse } from "next/server"

const SOURCES: Record<string, (z: number, x: number, y: number) => string> = {
  terrarium: (z, x, y) =>
    `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
  satellite: (z, x, y) =>
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
  streets: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
}

function parseTile(value: string) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 ? n : null
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ source: string; z: string; x: string; y: string }> }
) {
  const { source, z: zs, x: xs, y: ys } = await context.params
  const build = SOURCES[source]
  const z = parseTile(zs)
  const x = parseTile(xs)
  const y = parseTile(ys)
  if (!build || z == null || x == null || y == null || z > 19) {
    return NextResponse.json({ error: "invalid tile" }, { status: 400 })
  }
  const max = 2 ** z
  if (x >= max || y >= max) {
    return NextResponse.json({ error: "out of range" }, { status: 400 })
  }

  const upstream = await fetch(build(z, x, y), {
    headers: {
      "User-Agent": "ArduBridge/0.1 (mission terrain)",
      Accept: "image/png,image/jpeg,image/*",
    },
    next: { revalidate: 86_400 },
  })
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: "upstream" }, { status: 502 })
  }

  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "image/png",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  })
}
