import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function SettingsCard({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string
  hint?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        "rounded-lg border border-white/8 bg-[#10141c] p-3",
        className
      )}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          {hint && <p className="mt-0.5 text-[11px] text-white/40">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
