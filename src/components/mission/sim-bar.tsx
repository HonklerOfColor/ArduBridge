"use client"

import { useEffect } from "react"
import { Pause, Play, Square } from "lucide-react"
import { formatSimTime } from "@/lib/mission/simulate"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useSimStore } from "@/lib/stores/sim-store"
import { cn } from "@/lib/utils"

export function SimBar() {
  const items = useMissionStore((s) => s.items)
  const settings = useMissionStore((s) => s.settings)
  const pois = useMissionStore((s) => s.pois)
  const playing = useSimStore((s) => s.playing)
  const time = useSimStore((s) => s.time)
  const speed = useSimStore((s) => s.speed)
  const plan = useSimStore((s) => s.plan)
  const pose = useSimStore((s) => s.pose)

  useEffect(() => {
    useSimStore.getState().rebuild()
  }, [items, settings, pois])

  useEffect(() => {
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      useSimStore.getState().advance(dt)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  if (plan.duration <= 0) return null

  return (
    <div className="pointer-events-auto w-full max-w-[560px] rounded-md border border-white/8 bg-zinc-950/45 px-2 py-1.5 text-white shadow-md backdrop-blur-[2px]">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          title={playing ? "Pause simulation" : "Play simulation"}
          onClick={() => {
            const sim = useSimStore.getState()
            if (sim.playing) sim.pause()
            else sim.play()
          }}
          className="grid size-6 place-items-center rounded bg-blue-500 text-white hover:bg-blue-400"
        >
          {playing ? <Pause className="size-3 fill-current" /> : <Play className="size-3 fill-current" />}
        </button>
        <button
          type="button"
          title="Stop simulation"
          onClick={() => useSimStore.getState().stop()}
          className="grid size-6 place-items-center rounded bg-white/8 text-white/70 hover:bg-white/12"
        >
          <Square className="size-2.5 fill-current" />
        </button>
        <div className="min-w-[5.75rem] font-mono text-[11px] tabular-nums">
          <span className="text-white">{formatSimTime(time)}</span>
          <span className="text-white/40"> / {formatSimTime(plan.duration)}</span>
        </div>
        <input
          type="range"
          min={0}
          max={plan.duration}
          step={0.05}
          value={time}
          onChange={(event) => useSimStore.getState().seek(Number(event.target.value))}
          className="mission-slider min-w-0 flex-1"
        />
      </div>
      <div className="mt-1 flex items-center gap-2 text-[10px]">
        <label className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 text-white/45">Speed</span>
          <input
            type="range"
            min={0.25}
            max={16}
            step={0.25}
            value={speed}
            onChange={(event) => useSimStore.getState().setSpeed(Number(event.target.value))}
            className="mission-slider flex-1"
          />
          <span className={cn("w-8 font-mono tabular-nums", playing ? "text-blue-300" : "text-white/70")}>
            {speed % 1 === 0 ? `${speed}x` : `${speed.toFixed(2)}x`}
          </span>
        </label>
        <span className="shrink-0 text-white/45">
          Est. {formatSimTime(plan.duration)} · {(plan.distance / 1000).toFixed(2)} km
        </span>
        {pose && (
          <span className="shrink-0 font-mono text-white/60">
            {pose.alt.toFixed(0)} m
          </span>
        )}
      </div>
    </div>
  )
}
