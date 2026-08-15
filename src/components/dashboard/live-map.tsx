"use client"

import { useEffect, useMemo } from "react"
import L from "leaflet"
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import "leaflet/dist/leaflet.css"

const FALLBACK: [number, number] = [47.10066782816154, 15.55716806868229]

function planeIcon(heading: number) {
  return L.divIcon({
    className: "ardubridge-plane-marker",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="transform:rotate(${heading}deg);width:28px;height:28px;display:grid;place-items:center">
      <svg width="18" height="18" viewBox="0 0 18 18">
        <path d="M9 1L16 16L9 12.4L2 16Z" fill="#38bdf8" stroke="#082f49" stroke-width="1"/>
      </svg>
    </div>`,
  })
}

function Recenter({ position }: { position: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    map.panTo(position, { animate: true, duration: 0.4 })
  }, [map, position])
  return null
}

export function LiveMap() {
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const heading = useTelemetryStore((s) => s.heading)
  const track = useTelemetryStore((s) => s.track)

  const position: [number, number] =
    latitude !== null && longitude !== null ? [latitude, longitude] : FALLBACK
  const icon = useMemo(() => planeIcon(heading), [heading])
  const hasFix = latitude !== null && longitude !== null

  return (
    <div className="relative h-full min-h-[180px] overflow-hidden">
      <MapContainer
        center={position}
        zoom={15}
        className="h-full w-full"
        zoomControl={true}
        attributionControl={false}
      >
        <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
        {track.length > 1 && (
          <Polyline
            positions={track}
            pathOptions={{ color: "#38bdf8", weight: 2.5, opacity: 0.9 }}
          />
        )}
        {hasFix && <Marker position={position} icon={icon} />}
        {hasFix && <Recenter position={position} />}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-2 left-2 font-mono text-[11px] text-white drop-shadow">
        <div>Lat: {latitude === null ? "0.0000000°" : `${latitude.toFixed(7)}°`}</div>
        <div>Lon: {longitude === null ? "0.0000000°" : `${longitude.toFixed(7)}°`}</div>
      </div>
    </div>
  )
}
