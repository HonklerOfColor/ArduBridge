import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function DashPanel({
  title,
  children,
  className,
  bodyClassName,
}: {
  title: string
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section
      className={cn(
        "flex min-h-0 overflow-hidden rounded-lg border border-white/8 bg-[#10141c]",
        className
      )}
    >
      <div className="flex w-7 shrink-0 items-center justify-center border-r border-white/8 bg-black/25">
        <span className="rotate-180 text-[10px] font-medium tracking-[0.2em] text-white/45 uppercase [writing-mode:vertical-rl]">
          {title}
        </span>
      </div>
      <div className={cn("relative min-h-0 min-w-0 flex-1", bodyClassName)}>
        {children}
      </div>
    </section>
  )
}
