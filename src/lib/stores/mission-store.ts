import { create } from "zustand"
import { generateSurvey, haversine, polygonArea } from "@/lib/mission/geometry"
import { buildSimPlan } from "@/lib/mission/simulate"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"
import {
  DEFAULT_CAMERA,
  DEFAULT_MISSION_SETTINGS,
  DEFAULT_SURVEY,
  MAV_CMD,
  applyKind,
  isSpatialKind,
  makeItem,
  type CameraOptics,
  type LatLon,
  type MapLayer,
  type MissionItem,
  type MissionKind,
  type MissionPoi,
  type MissionSettings,
  type MissionTab,
  type SurveySettings,
} from "@/lib/mission/types"

export type TransferStatus = "idle" | "reading" | "writing"
export type MissionViewMode = "2d" | "3d"
export type MapFollowMode = "off" | "heading" | "north"

type MissionState = {
  items: MissionItem[]
  pois: MissionPoi[]
  poiMode: boolean
  selectedId: string | null
  surveyPolygon: LatLon[]
  settings: MissionSettings
  survey: SurveySettings
  camera: CameraOptics
  tab: MissionTab
  surveySub: "manual" | "optics"
  drawMode: boolean
  panelOpen: boolean
  mapLayer: MapLayer
  viewMode: MissionViewMode
  mapFollow: MapFollowMode
  currentSeq: number | null
  transfer: TransferStatus
  uploadedCount: number
  addAt: (lat: number, lon: number) => void
  moveItem: (id: string, direction: -1 | 1) => void
  changeKind: (id: string, kind: MissionKind) => void
  addSurveyPoint: (lat: number, lon: number) => void
  updateSurveyPoint: (index: number, lat: number, lon: number) => void
  undoSurveyPoint: () => void
  clearSurvey: () => void
  applySurvey: () => number
  appendCommand: (kind: MissionKind) => void
  reverseWaypoints: () => void
  removeItem: (id: string) => void
  updateItem: (id: string, patch: Partial<MissionItem>) => void
  select: (id: string | null) => void
  focusNonce: number
  clear: () => void
  setItems: (items: MissionItem[], pois?: MissionPoi[]) => void
  setTab: (tab: MissionTab) => void
  setSurveySub: (sub: "manual" | "optics") => void
  setDrawMode: (on: boolean) => void
  setPanelOpen: (open: boolean) => void
  setMapLayer: (layer: MapLayer) => void
  setViewMode: (mode: MissionViewMode) => void
  setMapFollow: (mode: MapFollowMode) => void
  cycleMapFollow: () => MapFollowMode
  setSettings: (patch: Partial<MissionSettings>) => void
  setSurvey: (patch: Partial<SurveySettings>) => void
  setCamera: (patch: Partial<CameraOptics>) => void
  applyAltitudeToAll: () => void
  applyCameraSpacing: () => void
  setCurrentSeq: (seq: number | null) => void
  setTransfer: (status: TransferStatus) => void
  setUploadedCount: (count: number) => void
  addPoi: (lat: number, lon: number) => void
  updatePoi: (id: string, patch: Partial<MissionPoi>) => void
  removePoi: (id: string) => void
  setPoiMode: (on: boolean) => void
  past: MissionSnapshot[]
  future: MissionSnapshot[]
  undo: () => void
  redo: () => void
}

type MissionSnapshot = {
  items: MissionItem[]
  pois: MissionPoi[]
  selectedId: string | null
  surveyPolygon: LatLon[]
  survey: SurveySettings
}

function snapshot(
  state: Pick<MissionState, "items" | "pois" | "selectedId" | "surveyPolygon" | "survey">
): MissionSnapshot {
  return {
    items: state.items,
    pois: state.pois,
    selectedId: state.selectedId,
    surveyPolygon: state.surveyPolygon,
    survey: state.survey,
  }
}

function remember(
  state: Pick<MissionState, "items" | "pois" | "selectedId" | "surveyPolygon" | "survey" | "past">
) {
  return {
    past: [...state.past, snapshot(state)].slice(-80),
    future: [] as MissionSnapshot[],
  }
}

function vehiclePoint(): LatLon | null {
  const { latitude, longitude } = useTelemetryStore.getState()
  if (latitude == null || longitude == null) return null
  return { lat: latitude, lon: longitude }
}

export function homeAltitude(): number {
  const alt = useTelemetryStore.getState().gpsAltMsl
  return alt != null && Number.isFinite(alt) ? alt : 0
}

function lastSpatial(items: MissionItem[]): LatLon | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i]
    if (item.lat != null && item.lon != null) return { lat: item.lat, lon: item.lon }
  }
  return vehiclePoint()
}

export const useMissionStore = create<MissionState>((set, get) => ({
  items: [],
  pois: [],
  poiMode: false,
  selectedId: null,
  focusNonce: 0,
  surveyPolygon: [],
  settings: DEFAULT_MISSION_SETTINGS,
  survey: DEFAULT_SURVEY,
  camera: DEFAULT_CAMERA,
  tab: "manual",
  surveySub: "manual",
  drawMode: true,
  panelOpen: true,
  mapLayer: "satellite",
  viewMode: "2d",
  mapFollow: "off",
  currentSeq: null,
  transfer: "idle",
  uploadedCount: 0,
  past: [],
  future: [],

  addAt: (lat, lon) =>
    set((state) => {
      const alt = state.settings.defaultAltitude
      const hasHome = state.items.some((item) => item.kind === "home")
      const hasTakeoff = state.items.some((item) => item.kind === "takeoff")
      const selectedIndex = state.items.findIndex((item) => item.id === state.selectedId)
      const selected = selectedIndex >= 0 ? state.items[selectedIndex] : null
      let next
      let insertAt = state.items.length
      if (!hasHome) {
        next = makeItem("home", lat, lon, homeAltitude())
        insertAt = 0
      } else if (!hasTakeoff && (!selected || selected.kind === "home")) {
        next = makeItem("takeoff", lat, lon, alt)
        const homeIndex = state.items.findIndex((item) => item.kind === "home")
        insertAt = homeIndex + 1
      } else {
        next = makeItem(
          state.settings.turnMode === "spline" ? "spline" : "waypoint",
          lat,
          lon,
          alt,
          { poiId: selected?.poiId ?? null }
        )
        insertAt = selectedIndex >= 0 ? selectedIndex + 1 : state.items.length
      }
      const items = [...state.items]
      items.splice(insertAt, 0, next)
      return { ...remember(state), items, selectedId: next.id }
    }),

  moveItem: (id, direction) =>
    set((state) => {
      const index = state.items.findIndex((item) => item.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= state.items.length) return {}
      const items = [...state.items]
      const [moved] = items.splice(index, 1)
      items.splice(target, 0, moved)
      return { ...remember(state), items }
    }),

  changeKind: (id, kind) =>
    set((state) => ({
      ...remember(state),
      items: state.items.map((item) => (item.id === id ? applyKind(item, kind) : item)),
    })),

  addSurveyPoint: (lat, lon) =>
    set((state) => ({
      ...remember(state),
      surveyPolygon: [...state.surveyPolygon, { lat, lon }],
    })),

  updateSurveyPoint: (index, lat, lon) =>
    set((state) => ({
      ...remember(state),
      surveyPolygon: state.surveyPolygon.map((point, i) =>
        i === index ? { lat, lon } : point
      ),
    })),

  undoSurveyPoint: () =>
    set((state) => ({
      ...remember(state),
      surveyPolygon: state.surveyPolygon.slice(0, -1),
    })),

  clearSurvey: () =>
    set((state) => ({ ...remember(state), surveyPolygon: [] })),

  applySurvey: () => {
    const { surveyPolygon, survey, settings, items } = get()
    const generated = generateSurvey(surveyPolygon, survey)
    if (generated.length === 0) return 0
    const kept = items.filter((item) => item.kind === "home" || item.kind === "takeoff")
    const home = kept.find((item) => item.kind === "home")
    const takeoff = kept.find((item) => item.kind === "takeoff")
    const first = generated[0]
    const prefix: MissionItem[] = []
    if (!home && first.lat != null && first.lon != null) {
      prefix.push(makeItem("home", first.lat, first.lon, homeAltitude()))
    } else if (home) {
      prefix.push(home)
    }
    if (!takeoff && first.lat != null && first.lon != null) {
      prefix.push(makeItem("takeoff", first.lat, first.lon, survey.altitude))
    } else if (takeoff) {
      prefix.push(takeoff)
    }
    const next = [...prefix, ...generated]
    if (settings.rtlAfterMission) next.push(makeItem("rtl", null, null, 0))
    set({
      ...remember(get()),
      items: next,
      selectedId: generated[0]?.id ?? null,
      tab: "manual",
    })
    return generated.length
  },

  appendCommand: (kind) =>
    set((state) => {
      const pos = lastSpatial(state.items)
      const alt = state.settings.defaultAltitude
      let item: MissionItem
      if (kind === "takeoff") {
        item = makeItem("takeoff", pos?.lat ?? null, pos?.lon ?? null, alt)
      } else if (kind === "rtl") {
        item = makeItem("rtl", null, null, 0)
      } else if (kind === "land") {
        item = makeItem("land", pos?.lat ?? null, pos?.lon ?? null, 0)
      } else if (kind === "gimbal") {
        item = makeItem("gimbal", null, null, 0, {
          p1: -90,
          p2: 0,
          p3: 0,
          p4: 2,
        })
      } else if (kind === "camera") {
        item = makeItem("camera", null, null, 0, { p1: 1 })
      } else {
        item = makeItem(kind, pos?.lat ?? null, pos?.lon ?? null, alt)
      }
      const selectedIndex = state.items.findIndex((row) => row.id === state.selectedId)
      const selected = selectedIndex >= 0 ? state.items[selectedIndex] : null
      if (isSpatialKind(kind)) item = { ...item, poiId: selected?.poiId ?? null }
      const insertAt = selectedIndex >= 0 ? selectedIndex + 1 : state.items.length
      const items = [...state.items]
      items.splice(insertAt, 0, item)
      return { ...remember(state), items, selectedId: item.id }
    }),

  reverseWaypoints: () =>
    set((state) => {
      const head = state.items.filter((item) => item.kind === "home" || item.kind === "takeoff")
      const tail = state.items.filter((item) => item.kind === "land" || item.kind === "rtl")
      const mid = state.items.filter(
        (item) =>
          item.kind !== "home" &&
          item.kind !== "takeoff" &&
          item.kind !== "land" &&
          item.kind !== "rtl"
      )
      return { ...remember(state), items: [...head, ...mid.reverse(), ...tail] }
    }),

  removeItem: (id) =>
    set((state) => ({
      ...remember(state),
      items: state.items.filter((item) => item.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    })),

  updateItem: (id, patch) =>
    set((state) => ({
      ...remember(state),
      items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })),

  select: (id) =>
    set((state) => ({
      selectedId: id,
      focusNonce: state.focusNonce + 1,
      ...(id ? { tab: "manual" as const, panelOpen: true } : {}),
    })),

  clear: () =>
    set((state) => ({
      ...remember(state),
      items: [],
      pois: [],
      selectedId: null,
      uploadedCount: 0,
      poiMode: false,
    })),

  addPoi: (lat, lon) =>
    set((state) => {
      const n = state.pois.length + 1
      const poi: MissionPoi = {
        id: `poi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: `POI ${n}`,
        lat,
        lon,
        alt: 0,
      }
      return { ...remember(state), pois: [...state.pois, poi], poiMode: true }
    }),

  updatePoi: (id, patch) =>
    set((state) => ({
      ...remember(state),
      pois: state.pois.map((poi) => (poi.id === id ? { ...poi, ...patch } : poi)),
    })),

  removePoi: (id) =>
    set((state) => ({
      ...remember(state),
      pois: state.pois.filter((poi) => poi.id !== id),
      items: state.items.map((item) =>
        item.poiId === id ? { ...item, poiId: null } : item
      ),
    })),

  setPoiMode: (poiMode) => set({ poiMode }),

  setItems: (items, pois) =>
    set((state) => ({
      ...remember(state),
      items,
      selectedId: items[0]?.id ?? null,
      ...(pois !== undefined ? { pois, poiMode: false } : {}),
    })),

  setTab: (tab) => set({ tab, drawMode: tab !== "settings", poiMode: tab === "manual" ? get().poiMode : false }),

  setSurveySub: (surveySub) => set({ surveySub }),

  setDrawMode: (drawMode) => set({ drawMode }),

  setPanelOpen: (panelOpen) => set({ panelOpen }),

  setMapLayer: (mapLayer) => set({ mapLayer }),

  setViewMode: (viewMode) => set({ viewMode }),

  setMapFollow: (mapFollow) => set({ mapFollow }),

  cycleMapFollow: () => {
    const next =
      get().mapFollow === "off" ? "north" : get().mapFollow === "north" ? "heading" : "off"
    set({ mapFollow: next })
    return next
  },

  setSettings: (patch) =>
    set((state) => ({ settings: { ...state.settings, ...patch } })),

  setSurvey: (patch) => set((state) => ({ survey: { ...state.survey, ...patch } })),

  setCamera: (patch) => set((state) => ({ camera: { ...state.camera, ...patch } })),

  applyAltitudeToAll: () =>
    set((state) => ({
      ...remember(state),
      items: state.items.map((item) =>
        item.kind === "home" || !isSpatialKind(item.kind)
          ? item
          : { ...item, alt: state.settings.defaultAltitude }
      ),
    })),

  applyCameraSpacing: () =>
    set((state) => {
      const { sensorWidth, focalLength, overlap } = state.camera
      if (focalLength <= 0) return {}
      const footprint = (state.survey.altitude * sensorWidth) / focalLength
      const spacing = Math.max(2, footprint * (1 - overlap / 100))
      return {
        ...remember(state),
        survey: { ...state.survey, gridSpacing: Math.round(spacing) },
      }
    }),

  undo: () =>
    set((state) => {
      const prev = state.past[state.past.length - 1]
      if (!prev) return {}
      return {
        ...prev,
        past: state.past.slice(0, -1),
        future: [...state.future, snapshot(state)].slice(-80),
      }
    }),

  redo: () =>
    set((state) => {
      const next = state.future[state.future.length - 1]
      if (!next) return {}
      return {
        ...next,
        future: state.future.slice(0, -1),
        past: [...state.past, snapshot(state)].slice(-80),
      }
    }),

  setCurrentSeq: (currentSeq) => set({ currentSeq }),

  setTransfer: (transfer) => set({ transfer }),

  setUploadedCount: (uploadedCount) => set({ uploadedCount }),
}))

export function missionStats(items: MissionItem[], settings: MissionSettings) {
  const plan = buildSimPlan(items, settings)
  const photos = items.filter((item) => item.kind === "camera" || item.command === MAV_CMD.DO_DIGICAM).length
  return { distance: plan.distance, photos, timeMin: plan.duration / 60 }
}

export function surveyStats(
  polygon: LatLon[],
  survey: SurveySettings,
  settings: MissionSettings
) {
  const preview = generateSurvey(polygon, survey)
  const { distance, photos, timeMin } = missionStats(preview, settings)
  return {
    area: polygonArea(polygon),
    distance,
    photos,
    timeMin,
  }
}

export function homeDistance(items: MissionItem[], lat: number | null, lon: number | null) {
  if (lat == null || lon == null) return null
  const home = items.find((item) => item.kind === "home" && item.lat != null && item.lon != null)
  if (!home?.lat || !home.lon) return null
  return haversine({ lat, lon }, { lat: home.lat, lon: home.lon })
}

