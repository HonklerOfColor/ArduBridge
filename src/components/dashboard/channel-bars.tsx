"use client"

const PWM_MIN = 800
const PWM_MAX = 2200

export function ChannelBars({
  values,
  prefix,
  emptyLabel,
  count,
}: {
  values: (number | null)[]
  prefix: string
  emptyLabel?: string
  count?: number
}) {
  const shown = count ? values.slice(0, count) : values
  const hasData = shown.some((value) => value !== null)

  return (
    <div className="relative flex h-full items-stretch gap-1 px-3 py-3">
      {shown.map((value, index) => {
        const ratio =
          value === null
            ? 0
            : Math.min(1, Math.max(0, (value - PWM_MIN) / (PWM_MAX - PWM_MIN)))
        return (
          <div key={`${prefix}${index}`} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="mb-1 h-4 font-mono text-[9px] text-lime-300/90">
              {value === null ? "" : Math.round(value)}
            </div>
            <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-sm bg-white/6">
              <div
                className="absolute inset-x-0 bottom-0 bg-lime-400/85"
                style={{ height: `${ratio * 100}%` }}
              />
            </div>
            <div className="mt-1 text-[9px] tracking-wide text-white/35">
              {prefix}
              {index + 1}
            </div>
          </div>
        )
      })}
      {!hasData && emptyLabel && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#10141c]/35">
          <span className="rounded-md bg-black/55 px-2.5 py-1 text-[11px] text-white/70">
            {emptyLabel}
          </span>
        </div>
      )}
    </div>
  )
}
