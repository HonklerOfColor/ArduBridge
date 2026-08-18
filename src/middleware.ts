import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

function debugEnabled() {
  const flag = process.env.ARDUBRIDGE_DEBUG ?? ""
  return flag === "1" || flag.toLowerCase() === "true"
}

export function middleware(request: NextRequest) {
  if (!debugEnabled()) {
    return NextResponse.next()
  }

  const { pathname } = request.nextUrl
  if (pathname.startsWith("/api/tiles/") || pathname.startsWith("/_next/")) {
    return NextResponse.next()
  }

  console.log(
    `[ardubridge] ${new Date().toISOString()} ${request.method} ${pathname}`
  )
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg|.*\\.(?:svg|png|jpg|ico)$).*)"],
}
