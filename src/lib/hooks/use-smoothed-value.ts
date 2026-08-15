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
