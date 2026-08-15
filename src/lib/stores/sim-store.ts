import { create } from "zustand"
import {
  buildSimPlan,
  samplePlan,
  type SimPlan,
  type SimPose,
} from "@/lib/mission/simulate"
import { useMissionStore } from "@/lib/stores/mission-store"

type SimState = {
  playing: boolean
  time: number
  speed: number
  plan: SimPlan
  pose: SimPose | null
  rebuild: () => void
  play: () => void
  pause: () => void
  stop: () => void
  setSpeed: (speed: number) => void
  seek: (time: number) => void
  advance: (dt: number) => void
}

function currentPlan(): SimPlan {
  const { items, settings, pois } = useMissionStore.getState()
  return buildSimPlan(items, settings, pois)
}

export const useSimStore = create<SimState>((set, get) => ({
  playing: false,
  time: 0,
  speed: 4,
  plan: { segments: [], duration: 0, distance: 0 },
  pose: null,

  rebuild: () => {
    const plan = currentPlan()
    const time = Math.min(get().time, plan.duration)
    set({
      plan,
      time,
      pose: samplePlan(plan, time),
      playing: plan.duration > 0 ? get().playing : false,
    })
  },

  play: () => {
    const plan = currentPlan()
    if (plan.duration <= 0) return
    const time = get().time >= plan.duration ? 0 : get().time
    set({ playing: true, plan, time, pose: samplePlan(plan, time) })
  },

  pause: () => set({ playing: false }),

  stop: () => {
    const plan = get().plan.duration > 0 ? get().plan : currentPlan()
    set({ playing: false, time: 0, plan, pose: samplePlan(plan, 0) })
  },

  setSpeed: (speed) => set({ speed: Math.min(16, Math.max(0.25, speed)) }),

  seek: (time) => {
    const plan = get().plan
    const next = Math.min(Math.max(0, time), plan.duration)
    set({ time: next, pose: samplePlan(plan, next) })
  },

  advance: (dt) => {
    const { playing, speed, plan, time } = get()
    if (!playing || plan.duration <= 0) return
    const next = time + dt * speed
    if (next >= plan.duration) {
      set({
        time: plan.duration,
        pose: samplePlan(plan, plan.duration),
        playing: false,
      })
      return
    }
    set({ time: next, pose: samplePlan(plan, next) })
  },
}))
