"use client"

import { useEffect, useMemo, useRef, type RefObject } from "react"
import L from "leaflet"
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useSimStore } from "@/lib/stores/sim-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import { generateSurvey } from "@/lib/mission/geometry"
import { loiterCircle, missionTrack } from "@/lib/mission/simulate"
import { isSpatial, kindLabel, type MissionItem } from "@/lib/mission/types"
import "leaflet/dist/leaflet.css"

const FALLBACK: [number, number] = [47.10066782816154, 15.55716806868229]

const TILES = {
  satellite:
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  streets: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
} as const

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

function itemIcon(item: MissionItem, index: number, selected: boolean, current: boolean) {
  const letter =
    item.kind === "home" ? "H" : item.kind === "takeoff" ? "↑" : String(index)
  const bg = current
    ? "#84cc16"
    : selected
      ? "#3b82f6"
      : item.kind === "home"
        ? "#fbbf24"
        : item.kind === "takeoff"
          ? "#22c55e"
          : "#3b82f6"
  const ring = selected ? "0 0 0 2px #93c5fd" : "0 0 0 1px rgba(255,255,255,0.35)"
  return L.divIcon({
    className: "ardubridge-wp-marker",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:999px;background:${bg};color:white;font:700 10px/22px ui-sans-serif,system-ui;text-align:center;box-shadow:${ring}">${letter}</div>`,
  })
}

function surveyIcon(index: number) {
  return L.divIcon({
    className: "ardubridge-wp-marker",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:999px;background:#f59e0b;color:#111827;font:700 10px/22px ui-sans-serif,system-ui;text-align:center;box-shadow:0 0 0 2px #fde68a">${index + 1}</div>`,
  })
}

function MapClicks() {
  const tab = useMissionStore((s) => s.tab)
  const drawMode = useMissionStore((s) => s.drawMode)
  const poiMode = useMissionStore((s) => s.poiMode)
  const addAt = useMissionStore((s) => s.addAt)
  const addPoi = useMissionStore((s) => s.addPoi)
  const addSurveyPoint = useMissionStore((s) => s.addSurveyPoint)

  useMapEvents({
    click(event) {
      if (useMissionStore.getState().mapFollow === "heading") return
      const { lat, lng } = event.latlng
      if (tab === "survey") {
        addSurveyPoint(lat, lng)
        return
      }
      if (tab === "manual" && poiMode) {
        addPoi(lat, lng)
        return
      }
      if (tab === "manual" && drawMode) addAt(lat, lng)
    },
  })
  return null
}

function poiIcon(name: string) {
  return L.divIcon({
    className: "ardubridge-wp-marker",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="width:24px;height:24px;border-radius:999px;background:#f43f5e;color:white;font:700 9px/24px ui-sans-serif,system-ui;text-align:center;box-shadow:0 0 0 2px #fecdd3">${name.replace(/^POI /i, "P")}</div>`,
  })
}

function SimLookLine() {
  const map = useMap()

  useEffect(() => {
    const line = L.polyline([], {
      color: "#fb7185",
      weight: 2,
      opacity: 0.95,
      interactive: false,
    })

    const apply = () => {
      const { pose, playing, time } = useSimStore.getState()
      const active = Boolean(pose && (playing || time > 0))
      if (!active || !pose) {
        if (map.hasLayer(line)) line.remove()
        return
      }
      if (!pose.lookAt) {
        if (map.hasLayer(line)) line.remove()
        return
      }
      line.setLatLngs([
        [pose.lat, pose.lon],
        [pose.lookAt.lat, pose.lookAt.lon],
      ])
      if (!map.hasLayer(line)) line.addTo(map)
    }

    apply()
    const unsubSim = useSimStore.subscribe(apply)
    const unsubMission = useMissionStore.subscribe(apply)
    return () => {
      unsubSim()
      unsubMission()
      line.remove()
    }
  }, [map])

  return null
}

function SimCraft() {
  const map = useMap()
  const markerRef = useRef<L.Marker | null>(null)

  useEffect(() => {
    const marker = L.marker(FALLBACK, {
      icon: copterIcon(0),
      interactive: false,
      keyboard: false,
    })
    markerRef.current = marker

    const apply = () => {
      const { pose, playing, time } = useSimStore.getState()
      const active = Boolean(pose && (playing || time > 0))
      if (!active || !pose) {
        if (map.hasLayer(marker)) marker.remove()
        return
      }
      if (!map.hasLayer(marker)) marker.addTo(map)
      marker.setLatLng([pose.lat, pose.lon])
      const inner = marker.getElement()?.querySelector("div")
      if (inner) inner.style.transform = `rotate(${pose.heading}deg)`
    }

    apply()
    const unsub = useSimStore.subscribe(apply)
    return () => {
      unsub()
      marker.remove()
      markerRef.current = null
    }
  }, [map])

  return null
}

function vehiclePose() {
  const { pose, playing, time } = useSimStore.getState()
  if (pose && (playing || time > 0)) {
    return { lat: pose.lat, lon: pose.lon, heading: pose.heading }
  }
  const { latitude, longitude, heading } = useTelemetryStore.getState()
  if (latitude == null || longitude == null) return null
  return { lat: latitude, lon: longitude, heading }
}

function VehicleFollow({ wrapRef }: { wrapRef: RefObject<HTMLDivElement | null> }) {
  const map = useMap()

  useEffect(() => {
    let zooming = false
    const onZoomStart = () => {
      zooming = true
    }
    const onZoomEnd = () => {
      zooming = false
      apply()
    }

    const apply = () => {
      const mode = useMissionStore.getState().mapFollow
      const pose = vehiclePose()
      const wrap = wrapRef.current
      map.scrollWheelZoom.enable()
      map.touchZoom.enable()
      map.doubleClickZoom.enable()
      if (mode === "off" || !pose) {
        if (wrap) wrap.style.transform = ""
        if (!map.dragging.enabled()) map.dragging.enable()
        return
      }
      if (map.dragging.enabled()) map.dragging.disable()
      if (!zooming) {
        map.panTo([pose.lat, pose.lon], { animate: false, noMoveStart: true })
      }
      if (!wrap) return
      wrap.style.transformOrigin = "center center"
      wrap.style.transform =
        mode === "heading" ? `rotate(${-pose.heading}deg) scale(1.42)` : ""
    }

    apply()
    map.on("zoomstart", onZoomStart)
    map.on("zoomend", onZoomEnd)
    const unsubFollow = useMissionStore.subscribe((state, prev) => {
      if (state.mapFollow !== prev.mapFollow) apply()
    })
    const unsubTelem = useTelemetryStore.subscribe(apply)
    const unsubSim = useSimStore.subscribe(apply)
    const wrap = wrapRef.current
    return () => {
      map.off("zoomstart", onZoomStart)
      map.off("zoomend", onZoomEnd)
      unsubFollow()
      unsubTelem()
      unsubSim()
      if (wrap) wrap.style.transform = ""
      if (!map.dragging.enabled()) map.dragging.enable()
    }
  }, [map, wrapRef])

  return null
}

function FitRequest() {
  const map = useMap()
  useEffect(() => {
    const onFit = () => {
      const { items, surveyPolygon, pois } = useMissionStore.getState()
      const pts: [number, number][] = [
        ...items
          .filter(isSpatial)
          .map((item) => [item.lat as number, item.lon as number] as [number, number]),
        ...surveyPolygon.map((p) => [p.lat, p.lon] as [number, number]),
        ...pois.map((p) => [p.lat, p.lon] as [number, number]),
      ]
      if (pts.length === 0) return
      if (pts.length === 1) map.panTo(pts[0], { animate: true })
      else map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 21 })
    }
    const onCenter = () => {
      const { pose, playing, time } = useSimStore.getState()
      if (pose && (playing || time > 0)) {
        map.panTo([pose.lat, pose.lon], { animate: true })
        return
      }
      const { latitude, longitude } = useTelemetryStore.getState()
      if (latitude == null || longitude == null) return
      map.panTo([latitude, longitude], { animate: true })
    }
    const onZoom = (event: Event) => {
      const delta = (event as CustomEvent<number>).detail ?? 1
      map.setZoom(map.getZoom() + delta)
    }
    window.addEventListener("ardubridge-fit-mission", onFit)
    window.addEventListener("ardubridge-center-vehicle", onCenter)
    window.addEventListener("ardubridge-zoom", onZoom)
    return () => {
      window.removeEventListener("ardubridge-fit-mission", onFit)
      window.removeEventListener("ardubridge-center-vehicle", onCenter)
      window.removeEventListener("ardubridge-zoom", onZoom)
    }
  }, [map])
  return null
}

export function MissionMap() {
  const items = useMissionStore((s) => s.items)
  const selectedId = useMissionStore((s) => s.selectedId)
  const currentSeq = useMissionStore((s) => s.currentSeq)
  const surveyPolygon = useMissionStore((s) => s.surveyPolygon)
  const survey = useMissionStore((s) => s.survey)
  const tab = useMissionStore((s) => s.tab)
  const mapLayer = useMissionStore((s) => s.mapLayer)
  const settings = useMissionStore((s) => s.settings)
  const turnRadius = settings.turnRadius
  const pois = useMissionStore((s) => s.pois)
  const updatePoi = useMissionStore((s) => s.updatePoi)
  const select = useMissionStore((s) => s.select)
  const updateItem = useMissionStore((s) => s.updateItem)
  const updateSurveyPoint = useMissionStore((s) => s.updateSurveyPoint)
  const latitude = useTelemetryStore((s) => s.latitude)
  const longitude = useTelemetryStore((s) => s.longitude)
  const heading = useTelemetryStore((s) => s.heading)
  const track = useTelemetryStore((s) => s.track)
  const simActive = useSimStore((s) => s.playing || s.time > 0)
  const simItemIndex = useSimStore((s) => s.pose?.itemIndex ?? -1)

  const wrapRef = useRef<HTMLDivElement>(null)
  const hasFix = latitude != null && longitude != null
  const vehicle: [number, number] = hasFix ? [latitude, longitude] : FALLBACK
  const icon = useMemo(() => copterIcon(heading), [heading])
  const spatial = items.filter(isSpatial)
  const path = useMemo(
    () => missionTrack(items, settings).map((p) => [p.lat, p.lon] as [number, number]),
    [items, settings]
  )
  const surveyPts = surveyPolygon.map((p) => [p.lat, p.lon] as [number, number])
  const surveyPreview = useMemo(() => {
    if (tab !== "survey" || surveyPolygon.length < 3) return []
    return missionTrack(generateSurvey(surveyPolygon, survey), settings).map(
      (p) => [p.lat, p.lon] as [number, number]
    )
  }, [tab, surveyPolygon, survey, settings])

  return (
    <div className="h-full w-full overflow-hidden">
    <div ref={wrapRef} className="h-full w-full will-change-transform">
    <MapContainer
      center={vehicle}
      zoom={15}
      minZoom={3}
      maxZoom={22}
      className="h-full w-full"
      zoomControl={false}
      attributionControl={false}
    >
      <VehicleFollow wrapRef={wrapRef} />
      <TileLayer
        key={mapLayer}
        url={TILES[mapLayer]}
        maxNativeZoom={19}
        maxZoom={22}
      />
      <MapClicks />
      <FitRequest />
      <SimCraft />
      {track.length > 1 && (
        <Polyline
          positions={track}
          pathOptions={{ color: "#38bdf8", weight: 2, opacity: 0.55 }}
        />
      )}
      {surveyPts.length === 2 && (
        <Polyline
          positions={surveyPts}
          pathOptions={{ color: "#f59e0b", weight: 2, dashArray: "6 4" }}
        />
      )}
      {surveyPts.length > 2 && (
        <Polygon
          positions={surveyPts}
          pathOptions={{
            color: "#f59e0b",
            weight: 2,
            dashArray: "6 4",
            fillColor: "#f59e0b",
            fillOpacity: 0.12,
          }}
        />
      )}
      {surveyPreview.length > 1 && (
        <Polyline
          positions={surveyPreview}
          pathOptions={{ color: "#38bdf8", weight: 2.5, opacity: 0.9 }}
        />
      )}
      {surveyPts.map((position, index) => (
        <Marker
          key={`survey-${index}`}
          position={position}
          icon={surveyIcon(index)}
          draggable
          eventHandlers={{
            click: (event) => L.DomEvent.stopPropagation(event.originalEvent),
            dragend: (event) => {
              const pos = event.target.getLatLng()
              updateSurveyPoint(index, pos.lat, pos.lng)
            },
          }}
          title={`Survey ${index + 1}`}
        />
      ))}
      {items.map((item) => {
        if (
          item.lat == null ||
          item.lon == null ||
          (item.kind !== "loiter" &&
            item.kind !== "loiterTurns" &&
            item.kind !== "loiterTime" &&
            item.kind !== "loiterToAlt")
        ) {
          return null
        }
        const radius =
          item.p3 !== 0
            ? Math.abs(item.p3)
            : item.kind === "loiterToAlt" && item.p2 !== 0
              ? Math.abs(item.p2)
              : Math.max(8, turnRadius)
        return (
          <Polyline
            key={`orbit-${item.id}`}
            positions={loiterCircle({ lat: item.lat, lon: item.lon, alt: item.alt }, Math.max(2, radius))}
            pathOptions={{ color: "#22d3ee", weight: 2, dashArray: "5 5", opacity: 0.75 }}
          />
        )
      })}
      {items.map((item, index) => {
        if (
          item.lat == null ||
          item.lon == null ||
          (item.kind !== "waypoint" &&
            item.kind !== "spline" &&
            item.kind !== "home" &&
            item.kind !== "takeoff")
        ) {
          return null
        }
        const prev = items
          .slice(0, index)
          .reverse()
          .find((row) => isSpatial(row))
        const next = items.slice(index + 1).find((row) => isSpatial(row))
        const flyThrough =
          next &&
          (next.kind === "waypoint" ||
            next.kind === "spline" ||
            next.kind === "home" ||
            next.kind === "takeoff")
        const fromApproach =
          prev &&
          (prev.kind === "waypoint" ||
            prev.kind === "spline" ||
            prev.kind === "home" ||
            prev.kind === "takeoff")
        if (!prev || !next || !fromApproach || !flyThrough) {
          return null
        }
        return (
          <Polyline
            key={`turn-${item.id}`}
            positions={loiterCircle(
              { lat: item.lat, lon: item.lon, alt: item.alt },
              Math.max(0.5, turnRadius)
            )}
            pathOptions={{ color: "#93c5fd", weight: 1.5, dashArray: "3 5", opacity: 0.7 }}
          />
        )
      })}
      {items.map((item) => {
        if (!item.poiId || item.lat == null || item.lon == null) return null
        const poi = pois.find((entry) => entry.id === item.poiId)
        if (!poi) return null
        return (
          <Polyline
            key={`look-${item.id}`}
            positions={[[item.lat, item.lon], [poi.lat, poi.lon]]}
            pathOptions={{ color: "#fb7185", weight: 1.5, dashArray: "3 6", opacity: 0.7 }}
          />
        )
      })}
      <SimLookLine />
      {pois.map((poi) => (
        <Marker
          key={poi.id}
          position={[poi.lat, poi.lon]}
          icon={poiIcon(poi.name)}
          draggable
          eventHandlers={{
            click: (event) => L.DomEvent.stopPropagation(event.originalEvent),
            dragend: (event) => {
              const pos = event.target.getLatLng()
              updatePoi(poi.id, { lat: pos.lat, lon: pos.lng })
            },
          }}
          title={poi.name}
        />
      ))}
      {path.length > 1 && tab !== "survey" && (
        <Polyline
          positions={path}
          pathOptions={{ color: "#3b82f6", weight: 3, opacity: 0.9 }}
        />
      )}
      {spatial.map((item) => {
        const index = items.indexOf(item)
        return (
          <Marker
            key={item.id}
            position={[item.lat as number, item.lon as number]}
            icon={itemIcon(
              item,
              index,
              item.id === selectedId,
              currentSeq === index || (simActive && simItemIndex === index)
            )}
            draggable
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event.originalEvent)
                select(item.id)
              },
              dragend: (event) => {
                const pos = event.target.getLatLng()
                updateItem(item.id, { lat: pos.lat, lon: pos.lng })
              },
            }}
            title={`${index} ${kindLabel(item.kind)}`}
          />
        )
      })}
      {hasFix && !simActive && <Marker position={vehicle} icon={icon} />}
    </MapContainer>
    </div>
    </div>
  )
}
