import { NextResponse } from "next/server"
import { writeSitl } from "@/lib/sitl/tcp-bridge"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = new Uint8Array(await request.arrayBuffer())
  if (body.byteLength === 0) {
    return new NextResponse(null, { status: 204 })
  }
  try {
    await writeSitl(body)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not write to SITL"
    return NextResponse.json({ error: message }, { status: 503 })
  }
}
