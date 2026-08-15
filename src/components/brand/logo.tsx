import { cn } from "@/lib/utils"

export function PlaneMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn("size-7", className)}
      aria-hidden
    >
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="8"
        className="fill-primary/15 stroke-primary/40"
        strokeWidth="1"
      />
      <path
        d="M7 20.5 16 7.5 25 20.5 16 17.2 7 20.5Z"
        className="fill-primary"
      />
      <path
        d="M16 17.2V24.2"
        className="stroke-primary"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <PlaneMark />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-heading text-[15px] font-semibold tracking-tight text-foreground">
            ArduBridge
          </div>
          <div className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            ArduPlane
          </div>
        </div>
      )}
    </div>
  )
}
