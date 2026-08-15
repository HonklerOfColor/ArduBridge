"use client"

import { create } from "zustand"

export type TelemetrySnapshot = {
  roll: number
  pitch: number
  yaw: number
  heading: number
  airspeed: number | null
  groundspeed: number | null
  altitude: number | null
  climb: number | null
  throttle: number | null
  latitude: number | null
  longitude: number | null
  satellites: number | null
  gpsFixType: number | null
  gpsAltMsl: number | null
  gpsSpeed: number | null
  gpsCourse: number | null
  gpsHdop: number | null
  gpsVdop: number | null
  gpsHacc: number | null
  gpsVacc: number | null
  batteryVoltage: number | null
  batteryCurrent: number | null
  batteryPower: number | null
  batteryRemaining: number | null
  rssi: number | null
  cpuLoad: number | null
  mcuTemp: number | null
  mcuVoltage: number | null
  flightMode: string
  customMode: number | null
  vehicleSysid: number
  vehicleType: number | null
  vehicleName: string
  armed: boolean
  landedState: number | null
  onGround: boolean
  track: [number, number][]
  pressure: number | null
  magField: number | null
  vibeX: number | null
  vibeY: number | null
  vibeZ: number | null
  ekfVel: number | null
  ekfPos: number | null
  ekfVert: number | null
  ekfMag: number | null
  ekfTerr: number | null
  timeInAir: number | null
  rcChannels: (number | null)[]
  servoOutputs: (number | null)[]
  sensors: {
    imu: boolean | null
    compass: boolean | null
    barometer: boolean | null
    gps: boolean | null
    opticalFlow: boolean | null
    rangefinder: boolean | null
  }
}

const DEMO_HOME: [number, number] = [47.671, 9.511]

const emptyTelemetry: TelemetrySnapshot = {
  roll: 0,
  pitch: 0,
  yaw: 0,
  heading: 0,
  airspeed: null,
  groundspeed: null,
  altitude: null,
  climb: null,
  throttle: null,
  latitude: null,
  longitude: null,
  satellites: null,
  gpsFixType: null,
  gpsAltMsl: null,
  gpsSpeed: null,
  gpsCourse: null,
  gpsHdop: null,
  gpsVdop: null,
  gpsHacc: null,
  gpsVacc: null,
  batteryVoltage: null,
  batteryCurrent: null,
  batteryPower: null,
  batteryRemaining: null,
  rssi: null,
  cpuLoad: null,
  mcuTemp: null,
  mcuVoltage: null,
  flightMode: "UNKNOWN",
  customMode: null,
  vehicleSysid: 1,
  vehicleType: null,
  vehicleName: "Vehicle",
  armed: false,
  landedState: null,
  onGround: true,
  track: [],
  pressure: null,
  magField: null,
  vibeX: null,
  vibeY: null,
  vibeZ: null,
  ekfVel: null,
  ekfPos: null,
  ekfVert: null,
  ekfMag: null,
  ekfTerr: null,
  timeInAir: null,
  rcChannels: Array.from({ length: 12 }, () => null),
  servoOutputs: Array.from({ length: 12 }, () => null),
  sensors: {
    imu: null,
    compass: null,
    barometer: null,
    gps: null,
    opticalFlow: null,
    rangefinder: null,
  },
}

type TelemetryState = TelemetrySnapshot & {
  isDemo: boolean
  startDemo: () => void
  stopDemo: () => void
  apply: (partial: Partial<TelemetrySnapshot>) => void
}

let demoTimer: number | null = null
let demoStartedAt = 0

function stopDemoTimer() {
  if (demoTimer !== null) {
    window.clearInterval(demoTimer)
    demoTimer = null
  }
}

export const useTelemetryStore = create<TelemetryState>((set, get) => ({
  ...emptyTelemetry,
  isDemo: false,

  apply: (partial) =>
    set((state) => ({
      ...partial,
      sensors: partial.sensors
        ? { ...state.sensors, ...partial.sensors }
        : state.sensors,
    })),

  stopDemo: () => {
    stopDemoTimer()
    set({ ...emptyTelemetry, isDemo: false })
  },

  startDemo: () => {
    if (typeof window === "undefined") return
    stopDemoTimer()
    demoStartedAt = performance.now()
    set({ isDemo: true, flightMode: "FBWA" })

    demoTimer = window.setInterval(() => {
      if (!get().isDemo) return
      const t = (performance.now() - demoStartedAt) / 1000
      const heading = (t * 12) % 360
      const radius = 0.004
      const lat = DEMO_HOME[0] + Math.sin((heading * Math.PI) / 180) * radius
      const lon =
        DEMO_HOME[1] +
        (Math.cos((heading * Math.PI) / 180) * radius) /
          Math.cos((DEMO_HOME[0] * Math.PI) / 180)
      const previousTrack = get().track
      const track = [...previousTrack, [lat, lon] as [number, number]].slice(-80)

      set({
        roll: Math.sin(t * 0.7) * 14,
        pitch: Math.sin(t * 0.45) * 7,
        yaw: heading,
        heading,
        airspeed: 16 + Math.sin(t * 0.3) * 2.4,
        groundspeed: 15.2 + Math.sin(t * 0.28) * 1.8,
        altitude: 180 + Math.sin(t * 0.2) * 22,
        climb: Math.cos(t * 0.2) * 1.4,
        throttle: 42 + Math.sin(t * 0.5) * 8,
        latitude: lat,
        longitude: lon,
        satellites: 12,
        gpsFixType: 3,
        batteryVoltage: 16.4,
        batteryCurrent: 8.2,
        batteryPower: 134.5,
        batteryRemaining: 78,
        rssi: 92,
        flightMode: "FBWA",
        armed: true,
        landedState: 2,
        onGround: false,
        track,
      })
    }, 80)
  },
}))

