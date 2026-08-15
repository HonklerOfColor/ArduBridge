"use client"

import { useEffect, useMemo, useRef } from "react"
import L from "leaflet"
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet"
import { useSmoothedPosition } from "@/lib/hooks/use-smoothed-value"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import "leaflet/dist/leaflet.css"

const FALLBACK: [number, number] = [47.10066782816154, 15.55716806868229]

function copterIcon(heading: number) {
  return L.divIcon({
    className: "ardubridge-plane-marker",
    iconSize: [44, 52],
    iconAnchor: [22, 30],
    html: `<div style="transform:rotate(${heading}deg);width:44px;height:52px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.55))">
      <svg width="44" height="52" viewBox="0 0 44 52">
        <path d="M22 1.5L27.2 11.8L22 9L16.8 11.8Z" fill="#a3e635" stroke="#14532d" stroke-width="1" stroke-linejoin="round"/>
        <line x1="13.4" y1="21.4" x2="30.6" y2="38.6" stroke="#b4bcc8" stroke-width="3.2" stroke-linecap="round"/>
        <line x1="30.6" y1="21.4" x2="13.4" y2="38.6" stroke="#b4bcc8" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="13.4" cy="21.4" r="6.1" fill="#38bdf8" fill-opacity="0.2"/>
        <circle cx="30.6" cy="21.4" r="6.1" fill="#38bdf8" fill-opacity="0.2"/>
        <circle cx="13.4" cy="38.6" r="6.1" fill="#f43f5e" fill-opacity="0.2"/>
        <circle cx="30.6" cy="38.6" r="6.1" fill="#f43f5e" fill-opacity="0.2"/>
        <circle cx="13.4" cy="21.4" r="2.35" fill="#111827"/>
        <circle cx="30.6" cy="21.4" r="2.35" fill="#111827"/>
        <circle cx="13.4" cy="38.6" r="2.35" fill="#111827"/>
        <circle cx="30.6" cy="38.6" r="2.35" fill="#111827"/>
        <circle cx="13.4" cy="21.4" r="1.05" fill="#38bdf8"/>
        <circle cx="30.6" cy="21.4" r="1.05" fill="#38bdf8"/>
        <circle cx="13.4" cy="38.6" r="1.05" fill="#f43f5e"/>
        <circle cx="30.6" cy="38.6" r="1.05" fill="#f43f5e"/>
        <ellipse cx="22" cy="30" rx="5.3" ry="6.5" fill="#eef2f7" stroke="#334155" stroke-width="1"/>
        <ellipse cx="22" cy="28.1" rx="3.2" ry="2.35" fill="#38bdf8"/>
        <circle cx="22" cy="24.5" r="1.15" fill="#38bdf8"/>
        <circle cx="22" cy="35.5" r="1" fill="#f43f5e"/>
      </svg>
    </div>`,
  })
}

function InvalidateOnResize() {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false })
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [map])
  return null
}

function FollowCopter({ position }: { position: [number, number] }) {
  const map = useMap()
  const positionRef = useRef(position)
  const zoomingRef = useRef(false)
  positionRef.current = position

  useEffect(() => {
    map.dragging.disable()
    map.boxZoom.disable()
    map.keyboard.disable()

    const centerOnVehicle = () => {
      if (zoomingRef.current) return
      map.panTo(positionRef.current, { animate: false, noMoveStart: true })
    }

    const onZoomStart = () => {
      zoomingRef.current = true
    }
    const onZoomEnd = () => {
      zoomingRef.current = false
      centerOnVehicle()
    }

    centerOnVehicle()
    map.on("zoomstart", onZoomStart)
    map.on("zoomend", onZoomEnd)
    return () => {
      map.off("zoomstart", onZoomStart)
      map.off("zoomend", onZoomEnd)
    }
  }, [map])

  useEffect(() => {
    if (zoomingRef.current) return
    map.panTo(position, { animate: false, noMoveStart: true })
  }, [map, position])

  return null
}

export function LiveMap() {
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const heading = useTelemetryStore((s) => s.heading)
  const track = useTelemetryStore((s) => s.track)
  const smoothed = useSmoothedPosition(latitude, longitude)

  const position: [number, number] = smoothed ?? FALLBACK
  const icon = useMemo(() => copterIcon(heading), [heading])
  const hasFix = smoothed != null

  return (
    <div className="relative h-full min-h-[180px] overflow-hidden">
      <MapContainer
        center={position}
        zoom={15}
        minZoom={3}
        maxZoom={22}
        className="h-full w-full"
        zoomControl
        attributionControl={false}
        dragging={false}
        keyboard={false}
        boxZoom={false}
        scrollWheelZoom="center"
        touchZoom="center"
        doubleClickZoom="center"
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          maxNativeZoom={19}
          maxZoom={22}
        />
        {track.length > 1 && (
          <Polyline
            positions={track}
            pathOptions={{ color: "#38bdf8", weight: 2.5, opacity: 0.9 }}
          />
        )}
        {hasFix && <Marker position={position} icon={icon} />}
        <InvalidateOnResize />
        <FollowCopter position={position} />
      </MapContainer>

      <div className="pointer-events-none absolute bottom-2 left-2 font-mono text-[11px] text-white drop-shadow">
        <div>Lat: {latitude === null ? "0.0000000°" : `${latitude.toFixed(7)}°`}</div>
        <div>Lon: {longitude === null ? "0.0000000°" : `${longitude.toFixed(7)}°`}</div>
      </div>
    </div>
  )
}
