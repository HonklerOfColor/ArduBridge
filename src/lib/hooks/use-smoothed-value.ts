"use client"

import { useEffect, useRef, useState } from "react"

export function useSmoothedValue(
  value: number | null,
  alpha = 0.18,
  intervalMs = 300
): number | null {
  const filtered = useRef<number | null>(null)
  const [shown, setShown] = useState<number | null>(value)

  useEffect(() => {
    if (value == null || !Number.isFinite(value)) {
      filtered.current = null
      return
    }
    filtered.current =
      filtered.current == null
        ? value
        : filtered.current * (1 - alpha) + value * alpha
  }, [value, alpha])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setShown(filtered.current)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])

  return shown
}

const METERS_PER_DEG = 111_320

export function useSmoothedPosition(
  latitude: number | null,
  longitude: number | null,
  alpha = 0.12,
  snapMeters = 50
): [number, number] | null {
  const target = useRef<[number, number] | null>(null)
  const current = useRef<[number, number] | null>(null)
  const [shown, setShown] = useState<[number, number] | null>(
    latitude != null && longitude != null ? [latitude, longitude] : null
  )

  useEffect(() => {
    if (
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      target.current = null
      current.current = null
      setShown(null)
      return
    }
    target.current = [latitude, longitude]
    if (!current.current) {
      current.current = [latitude, longitude]
      setShown([latitude, longitude])
      return
    }
    const dLat = (latitude - current.current[0]) * METERS_PER_DEG
    const dLon =
      (longitude - current.current[1]) *
      METERS_PER_DEG *
      Math.cos((latitude * Math.PI) / 180)
    if (Math.hypot(dLat, dLon) > snapMeters) {
      current.current = [latitude, longitude]
      setShown([latitude, longitude])
    }
  }, [latitude, longitude, snapMeters])

  useEffect(() => {
    let frame = 0
    let lastShown = 0
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick)
      const nextTarget = target.current
      const nextCurrent = current.current
      if (!nextTarget || !nextCurrent) return
      const lat = nextCurrent[0] + (nextTarget[0] - nextCurrent[0]) * alpha
      const lon = nextCurrent[1] + (nextTarget[1] - nextCurrent[1]) * alpha
      current.current = [lat, lon]
      if (now - lastShown < 50) return
      lastShown = now
      setShown([lat, lon])
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [alpha])

  return shown
}
