"use client"

import { useEffect } from "react"
import { Header } from "@/components/layout/header"
import { Sidebar } from "@/components/layout/sidebar"
import { useConnectionStore } from "@/lib/stores/connection-store"

export function AppShell({ children }: { children: React.ReactNode }) {
  const refreshAuthorizedPorts = useConnectionStore(
    (s) => s.refreshAuthorizedPorts
  )

  useEffect(() => {
    void refreshAuthorizedPorts()
  }, [refreshAuthorizedPorts])

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      <Sidebar className="hidden lg:flex" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
