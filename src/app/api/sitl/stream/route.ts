import { NextResponse } from "next/server"
import { getSitlSocket, subscribeSitl } from "@/lib/sitl/tcp-bridge"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await getSitlSocket()
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "SITL is not running"
    return NextResponse.json({ error: message }, { status: 503 })
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const unsubscribe = subscribeSitl((chunk) => {
        try {
          controller.enqueue(chunk)
        } catch {
          unsubscribe()
        }
      })
      const close = () => {
        unsubscribe()
        try {
          controller.close()
        } catch {
          // already closed
        }
      }
      return close
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "no-store, no-transform",
    },
  })
}
