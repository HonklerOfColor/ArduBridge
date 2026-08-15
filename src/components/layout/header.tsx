"use client"

import { usePathname } from "next/navigation"
import { Menu } from "lucide-react"
import { Wordmark } from "@/components/brand/logo"
import { ConnectionControls } from "@/components/connection/connection-controls"
import { StatusBar } from "@/components/layout/status-bar"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Sidebar } from "@/components/layout/sidebar"
import { NAV_ITEMS } from "@/lib/constants"
import { useState } from "react"

function titleForPath(pathname: string) {
  const match = NAV_ITEMS.find((item) =>
    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
  )
  return match ?? NAV_ITEMS[0]
}

export function Header() {
  const pathname = usePathname()
  const current = titleForPath(pathname)
  const [open, setOpen] = useState(false)

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/80 px-3 backdrop-blur-md md:px-5">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation"
            />
          }
        >
          <Menu />
        </SheetTrigger>
        <SheetContent side="left" className="w-[240px] p-0" showCloseButton>
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          <Sidebar onNavigate={() => setOpen(false)} className="w-full border-0" />
        </SheetContent>
      </Sheet>

      <div className="lg:hidden">
        <Wordmark compact />
      </div>

      <div className="hidden min-w-0 sm:block lg:hidden">
        <div className="truncate text-sm font-medium">{current.label}</div>
      </div>

      <StatusBar />
      <ConnectionControls compact />
    </header>
  )
}
