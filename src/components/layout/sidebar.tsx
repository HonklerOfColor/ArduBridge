"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Cpu,
  FileText,
  Gauge,
  Map,
  Settings,
  SlidersHorizontal,
  Usb,
} from "lucide-react"
import { Wordmark } from "@/components/brand/logo"
import { NAV_ITEMS } from "@/lib/constants"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { cn } from "@/lib/utils"

const ICONS = {
  gauge: Gauge,
  usb: Usb,
  settings: Settings,
  sliders: SlidersHorizontal,
  map: Map,
  cpu: Cpu,
  "file-text": FileText,
} as const

export function Sidebar({
  onNavigate,
  className,
}: {
  onNavigate?: () => void
  className?: string
}) {
  const pathname = usePathname()
  const status = useConnectionStore((s) => s.status)
  const portLabel = useConnectionStore((s) => s.portLabel)
  const connected = status === "connected"

  return (
    <aside
      className={cn(
        "flex h-full w-[240px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar",
        className
      )}
    >
      <div className="flex h-14 items-center px-4">
        <Link href="/" onClick={onNavigate} className="outline-none">
          <Wordmark />
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-2.5 py-3">
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.icon]
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href)

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                )}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {"comingSoon" in item && item.comingSoon && (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">
                  Soon
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg bg-sidebar-accent/80 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                connected
                  ? "bg-emerald-400 shadow-[0_0_10px_var(--color-emerald-400)]"
                  : "bg-muted-foreground/50"
              )}
            />
            <span className="text-xs font-medium text-foreground">
              {connected ? "Link up" : "No vehicle"}
            </span>
          </div>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">
            {connected ? portLabel : "Connect a flight controller"}
          </p>
        </div>
      </div>
    </aside>
  )
}
