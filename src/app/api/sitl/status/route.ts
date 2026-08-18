import { NextResponse } from "next/server"
import { getSitlSocket, sitlConnected, sitlTarget } from "@/lib/sitl/tcp-bridge"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const target = sitlTarget()
  try {
    await getSitlSocket()
    return NextResponse.json({ ok: true, ...target, connected: sitlConnected() })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "SITL TCP port is not reachable"
    return NextResponse.json(
      { ok: false, ...target, connected: false, error: message },
      { status: 503 }
    )
  }
}
