"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { fromEnu, toEnu } from "@/lib/mission/geometry"
import {
  createTerrainGeometry,
  heightAt,
  loadElevationGrid,
  loadMapCanvas,
  type TerrainGrid,
  type TileRange,
} from "@/lib/mission/terrain"
import {
  createCopterModel,
  createPlaneModel,
  createRoverModel,
  spinProps,
} from "@/components/dashboard/vehicle-models"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { generateSurvey } from "@/lib/mission/geometry"
import { loiterCircle, missionTrack } from "@/lib/mission/simulate"
import { FRAME, isSpatial, type MissionItem } from "@/lib/mission/types"
import { useMissionStore } from "@/lib/stores/mission-store"
import { useSimStore } from "@/lib/stores/sim-store"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

const FALLBACK = { lat: 47.10066782816154, lon: 15.55716806868229 }
const MIN_HALF = 220
const SEGMENTS = 80

function resolveOrigin(
  items: MissionItem[],
  lat: number | null,
  lon: number | null
) {
  const home = items.find(
    (item) => item.kind === "home" && item.lat != null && item.lon != null
  )
  if (home?.lat != null && home.lon != null) return { lat: home.lat, lon: home.lon }
  const first = items.find(isSpatial)
  if (first?.lat != null && first.lon != null) return { lat: first.lat, lon: first.lon }
  if (lat != null && lon != null) return { lat, lon }
  return FALLBACK
}

function kindColor(item: MissionItem, selected: boolean, current: boolean) {
  if (current) return 0x84cc16
  if (selected) return 0x60a5fa
  if (item.kind === "home") return 0xfbbf24
  if (item.kind === "takeoff") return 0x22c55e
  if (item.kind === "land") return 0xf97316
  return 0x3b82f6
}

function makeLabel(text: string) {
  const canvas = document.createElement("canvas")
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext("2d")
  if (!ctx) return new THREE.Sprite()
  ctx.fillStyle = "rgba(9, 9, 11, 0.72)"
  ctx.beginPath()
  ctx.roundRect(0, 8, 256, 48, 12)
  ctx.fill()
  ctx.fillStyle = "#f8fafc"
  ctx.font = "700 28px ui-sans-serif, system-ui, sans-serif"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(text, 128, 32)
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthTest: false,
    })
  )
  sprite.scale.set(16, 4, 1)
  return sprite
}

function poiHeight(alt: number, groundY: number) {
  return Math.max(groundY + 0.8, alt)
}

function orbitRadius(item: MissionItem, turnRadius: number) {
  if (item.p3 !== 0) return Math.max(2, Math.abs(item.p3))
  if (item.kind === "loiterToAlt" && item.p2 !== 0) return Math.max(2, Math.abs(item.p2))
  return Math.max(8, turnRadius)
}

function isLoiterItem(item: MissionItem) {
  return (
    item.kind === "loiter" ||
    item.kind === "loiterTurns" ||
    item.kind === "loiterTime" ||
    item.kind === "loiterToAlt"
  )
}

function buildCraft() {
  const info = classifyVehicle(useTelemetryStore.getState().vehicleType)
  if (info.class === "plane") return createPlaneModel()
  if (info.class === "rover") return createRoverModel()
  return createCopterModel(info.rotors || 4)
}

function waypointY(item: MissionItem, groundY: number, homeElev: number) {
  if (item.kind === "home") {
    if (item.frame === FRAME.GLOBAL && item.alt > 1) return item.alt - homeElev
    return groundY
  }
  if (item.frame === FRAME.TERRAIN) return groundY + item.alt
  if (item.frame === FRAME.GLOBAL) return item.alt - homeElev
  return item.alt
}

/** Scene frame: x = east, z = south (−north) so a south-side camera keeps east on the right. */
function toScene(
  lat: number,
  lon: number,
  alt: number,
  origin: { lat: number; lon: number }
) {
  const enu = toEnu(lat, lon, alt, origin)
  return { x: enu.x, y: enu.y, z: -enu.z }
}

function fromScene(
  x: number,
  z: number,
  origin: { lat: number; lon: number }
) {
  return fromEnu(x, 0, -z, origin)
}

function applyTerrainGeometry(
  mesh: THREE.Mesh,
  grid: TerrainGrid,
  origin: { lat: number; lon: number },
  mapRange: TileRange | null
) {
  const { positions, uvs, index } = createTerrainGeometry(grid, origin, mapRange)
  for (let i = 2; i < positions.length; i += 3) positions[i] *= -1
  for (let i = 0; i < index.length; i += 3) {
    const mid = index[i + 1]
    index[i + 1] = index[i + 2]
    index[i + 2] = mid
  }
  const prev = mesh.geometry
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  mesh.geometry = geometry
  prev.dispose()
}

function createFill(points: { x: number; z: number }[], yOf: (x: number, z: number) => number) {
  if (points.length < 3) return null
  const geometry = new THREE.BufferGeometry()
  const verts: number[] = []
  const origin = points[0]
  for (let i = 1; i < points.length - 1; i += 1) {
    verts.push(
      origin.x,
      yOf(origin.x, origin.z) + 0.4,
      origin.z,
      points[i].x,
      yOf(points[i].x, points[i].z) + 0.4,
      points[i].z,
      points[i + 1].x,
      yOf(points[i + 1].x, points[i + 1].z) + 0.4,
      points[i + 1].z
    )
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(verts), 3))
  geometry.computeVertexNormals()
  return geometry
}

export function MissionScene() {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x87a0b8)
    scene.fog = new THREE.Fog(0x9eb4c8, 1400, 5200)

    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 12000)
    // South of origin (+Z), looking north (−Z). Three.js lookAt then keeps +X (east) on the right.
    camera.position.set(0, 110, 170)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    host.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxPolarAngle = Math.PI * 0.49
    controls.minDistance = 12
    controls.maxDistance = 3500
    controls.target.set(0, 8, 0)
    controls.screenSpacePanning = true

    scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x4a3f32, 0.85))
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.35)
    sun.position.set(180, 260, 80)
    scene.add(sun)
    scene.add(new THREE.AmbientLight(0xb8c8d8, 0.35))

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(MIN_HALF * 2, MIN_HALF * 2, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x6b7c5a,
        roughness: 0.95,
        metalness: 0,
        side: THREE.DoubleSide,
      })
    )
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)

    const north = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 1, 0),
      28,
      0xf87171,
      6,
      3.5
    )
    scene.add(north)
    const nLabel = makeLabel("N")
    nLabel.position.set(0, 8, -32)
    scene.add(nLabel)

    const content = new THREE.Group()
    scene.add(content)

    const vehicleRig = new THREE.Group()
    const craft = buildCraft()
    craft.scale.setScalar(5)
    vehicleRig.add(craft)
    const headingArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1.4, 2.2),
      7,
      0xa3e635,
      2,
      1.25
    )
    vehicleRig.add(headingArrow)
    vehicleRig.visible = false
    scene.add(vehicleRig)
    const clock = new THREE.Clock()

    const lookLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]),
      new THREE.LineBasicMaterial({ color: 0xfb7185 })
    )
    lookLine.visible = false
    scene.add(lookLine)

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    let origin = resolveOrigin(
      useMissionStore.getState().items,
      useTelemetryStore.getState().latitude,
      useTelemetryStore.getState().longitude
    )
    let terrain: TerrainGrid | null = null
    let textureKey = ""
    let loadGen = 0
    let disposed = false

    const groundY = (x: number, zSouth: number) => heightAt(terrain, x, -zSouth)

    const applyTexture = (canvas: HTMLCanvasElement) => {
      const material = ground.material as THREE.MeshStandardMaterial
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
      texture.generateMipmaps = true
      texture.minFilter = THREE.LinearMipmapLinearFilter
      texture.magFilter = THREE.LinearFilter
      texture.flipY = true
      material.map?.dispose()
      material.map = texture
      material.color.set(0xffffff)
      material.needsUpdate = true
    }

    const applyGround = (half: number, layer: "satellite" | "streets") => {
      const size = Math.max(MIN_HALF, half)
      north.position.y = groundY(0, 0) + 1
      north.setLength(Math.max(24, size * 0.08), 6, 3.5)
      nLabel.position.set(0, groundY(0, -Math.max(28, size * 0.09)) + 8, -Math.max(28, size * 0.09))

      const key = `${origin.lat.toFixed(5)},${origin.lon.toFixed(5)},${Math.round(size / 20) * 20},${layer}`
      if (key === textureKey) return
      textureKey = key
      const gen = ++loadGen

      void (async () => {
        try {
          const [grid, map] = await Promise.all([
            loadElevationGrid(origin, size, SEGMENTS),
            loadMapCanvas(origin, size, layer),
          ])
          if (disposed || gen !== loadGen) return
          terrain = grid
          ground.rotation.set(0, 0, 0)
          applyTerrainGeometry(ground, grid, origin, map.range)
          applyTexture(map.canvas)
          const material = ground.material as THREE.MeshStandardMaterial
          material.side = THREE.FrontSide
          material.needsUpdate = true
          rebuildMarkers()
        } catch {
          if (disposed || gen !== loadGen) return
          terrain = null
        }
      })()
    }

    const rebuildMarkers = () => {
      while (content.children.length) {
        const child = content.children[0]
        content.remove(child)
        child.traverse((node) => {
          if (
            node instanceof THREE.Mesh ||
            node instanceof THREE.Line ||
            node instanceof THREE.Sprite
          ) {
            node.geometry?.dispose?.()
            const material = node.material
            if (Array.isArray(material)) material.forEach((entry) => entry.dispose())
            else material?.dispose?.()
          }
        })
      }

      const state = useMissionStore.getState()
      const telem = useTelemetryStore.getState()
      origin = resolveOrigin(state.items, telem.latitude, telem.longitude)
      const homeElev = terrain?.homeElev ?? 0
      const spatial = state.items.filter(isSpatial)
      const points = spatial.map((item) => {
        const pos = toScene(item.lat as number, item.lon as number, 0, origin)
        const gY = groundY(pos.x, pos.z)
        return {
          item,
          pos: { x: pos.x, y: waypointY(item, gY, homeElev), z: pos.z },
          groundY: gY,
          index: state.items.indexOf(item),
        }
      })

      let maxR = MIN_HALF
      for (const point of points) {
        maxR = Math.max(maxR, Math.hypot(point.pos.x, point.pos.z) + 80)
      }
      for (const p of state.surveyPolygon) {
        const pos = toScene(p.lat, p.lon, 0, origin)
        maxR = Math.max(maxR, Math.hypot(pos.x, pos.z) + 80)
      }
      for (const poi of state.pois) {
        const pos = toScene(poi.lat, poi.lon, 0, origin)
        maxR = Math.max(maxR, Math.hypot(pos.x, pos.z) + 80)
      }
      applyGround(maxR, state.mapLayer)

      const surveyPts = state.surveyPolygon.map((p) => toScene(p.lat, p.lon, 0, origin))
      const fill = createFill(surveyPts, groundY)
      if (fill) {
        content.add(
          new THREE.Mesh(
            fill,
            new THREE.MeshStandardMaterial({
              color: 0xf59e0b,
              transparent: true,
              opacity: 0.22,
              side: THREE.DoubleSide,
            })
          )
        )
      }
      if (surveyPts.length > 1) {
        content.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(
              surveyPts.map((p) => new THREE.Vector3(p.x, groundY(p.x, p.z) + 0.6, p.z))
            ),
            new THREE.LineBasicMaterial({ color: 0xf59e0b })
          )
        )
      }
      surveyPts.forEach((pos, i) => {
        const y = groundY(pos.x, pos.z)
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(1.2, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b })
        )
        dot.position.set(pos.x, y + 1.2, pos.z)
        content.add(dot)
        const label = makeLabel(String(i + 1))
        label.position.set(pos.x, y + 5, pos.z)
        content.add(label)
      })

      const preview =
        state.tab === "survey" && state.surveyPolygon.length >= 3
          ? generateSurvey(state.surveyPolygon, state.survey)
          : []
      const trackSource =
        preview.length > 1
          ? missionTrack(preview, state.settings)
          : missionTrack(state.items, state.settings)
      const track = trackSource.map((p) => {
        const pos = toScene(p.lat, p.lon, 0, origin)
        const gY = groundY(pos.x, pos.z)
        return { x: pos.x, z: pos.z, y: Math.max(gY + 0.4, p.alt), groundY: gY }
      })
      if (track.length > 1) {
        const groundPath = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(
            track.map((p) => new THREE.Vector3(p.x, p.groundY + 0.4, p.z))
          ),
          new THREE.LineDashedMaterial({ color: 0x93c5fd, dashSize: 3, gapSize: 2 })
        )
        groundPath.computeLineDistances()
        content.add(groundPath)
        content.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(
              track.map((p) => new THREE.Vector3(p.x, p.y, p.z))
            ),
            new THREE.LineBasicMaterial({ color: 0x3b82f6 })
          )
        )
      }

      for (const point of points) {
        const selected = point.item.id === state.selectedId
        const current = state.currentSeq === point.index
        const color = kindColor(point.item, selected, current)
        const top = Math.max(point.groundY + 0.4, point.pos.y)
        const height = Math.max(0.4, top - point.groundY)
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.16, height, 8),
          new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.5 })
        )
        stem.position.set(point.pos.x, point.groundY + height / 2, point.pos.z)
        content.add(stem)

        const head = new THREE.Mesh(
          new THREE.SphereGeometry(selected ? 2 : 1.5, 16, 16),
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: selected ? 0.35 : 0.12,
          })
        )
        head.position.set(point.pos.x, top, point.pos.z)
        head.userData = { id: point.item.id }
        content.add(head)

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.6, 2.2, 24),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
        )
        ring.rotation.x = -Math.PI / 2
        ring.position.set(point.pos.x, point.groundY + 0.12, point.pos.z)
        content.add(ring)

        const letter =
          point.item.kind === "home"
            ? "H"
            : point.item.kind === "takeoff"
              ? "T"
              : String(point.index)
        const label = makeLabel(`${letter}  ${point.item.alt.toFixed(0)} m`)
        label.position.set(point.pos.x, top + 5, point.pos.z)
        content.add(label)

        if (isLoiterItem(point.item) && point.item.lat != null && point.item.lon != null) {
          const radius = orbitRadius(point.item, state.settings.turnRadius)
          const ring = loiterCircle(
            { lat: point.item.lat, lon: point.item.lon, alt: point.item.alt },
            radius
          ).map(([lat, lon]) => {
            const pos = toScene(lat, lon, 0, origin)
            return new THREE.Vector3(pos.x, point.pos.y, pos.z)
          })
          const orbit = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(ring),
            new THREE.LineDashedMaterial({
              color: 0x22d3ee,
              dashSize: 3,
              gapSize: 2,
            })
          )
          orbit.computeLineDistances()
          content.add(orbit)
        }

        if (point.item.poiId) {
          const poi = state.pois.find((entry) => entry.id === point.item.poiId)
          if (poi) {
            const poiPos = toScene(poi.lat, poi.lon, 0, origin)
            const look = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(point.pos.x, top, point.pos.z),
                new THREE.Vector3(
                  poiPos.x,
                  poiHeight(poi.alt, groundY(poiPos.x, poiPos.z)),
                  poiPos.z
                ),
              ]),
              new THREE.LineDashedMaterial({ color: 0xfb7185, dashSize: 2.5, gapSize: 1.8 })
            )
            look.computeLineDistances()
            content.add(look)
          }
        }
      }

      for (const poi of state.pois) {
        const pos = toScene(poi.lat, poi.lon, 0, origin)
        const gY = groundY(pos.x, pos.z)
        const top = poiHeight(poi.alt, gY)
        const height = Math.max(0.8, top - gY)
        const pin = new THREE.Mesh(
          new THREE.SphereGeometry(1.7, 16, 16),
          new THREE.MeshStandardMaterial({
            color: 0xf43f5e,
            emissive: 0xf43f5e,
            emissiveIntensity: 0.28,
          })
        )
        pin.position.set(pos.x, top, pos.z)
        content.add(pin)
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, height, 8),
          new THREE.MeshStandardMaterial({ color: 0xfb7185, transparent: true, opacity: 0.55 })
        )
        stem.position.set(pos.x, gY + height / 2, pos.z)
        content.add(stem)
        const label = makeLabel(`${poi.name}  ${poi.alt.toFixed(0)} m`)
        label.position.set(pos.x, top + 5, pos.z)
        content.add(label)
      }
    }

    const fit = () => {
      const box = new THREE.Box3().setFromObject(content)
      if (box.isEmpty()) {
        camera.position.set(0, 110, 170)
        controls.target.set(0, 8, 0)
        return
      }
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const radius = Math.max(size.length() * 0.65, 40)
      camera.position.set(center.x, center.y + radius * 0.85, center.z + radius * 0.95)
      controls.target.copy(center)
      controls.update()
    }

    rebuildMarkers()
    fit()

    const unsubMission = useMissionStore.subscribe((state, prev) => {
      if (
        state.items !== prev.items ||
        state.surveyPolygon !== prev.surveyPolygon ||
        state.survey !== prev.survey ||
        state.tab !== prev.tab ||
        state.pois !== prev.pois ||
        state.settings !== prev.settings ||
        state.selectedId !== prev.selectedId ||
        state.currentSeq !== prev.currentSeq ||
        state.mapLayer !== prev.mapLayer
      ) {
        const countChanged =
          state.items.length !== prev.items.length ||
          state.surveyPolygon.length !== prev.surveyPolygon.length ||
          state.pois.length !== prev.pois.length
        rebuildMarkers()
        if (countChanged && state.items.length <= 2) fit()
      }
    })

    const onResize = () => {
      if (!host.clientWidth || !host.clientHeight) return
      camera.aspect = host.clientWidth / host.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(host.clientWidth, host.clientHeight)
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(host)

    const downAt = { x: 0, y: 0 }
    const onPointerDown = (event: PointerEvent) => {
      downAt.x = event.clientX
      downAt.y = event.clientY
    }
    const onClick = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(content.children, false)
      const marker = hits.find((hit) => hit.object.userData.id)
      if (marker?.object.userData.id) {
        useMissionStore.getState().select(marker.object.userData.id)
        return
      }
      const groundHit = raycaster.intersectObject(ground)[0]
      if (!groundHit) return
      const { tab, drawMode, poiMode, addAt, addPoi, addSurveyPoint } =
        useMissionStore.getState()
      const ll = fromScene(groundHit.point.x, groundHit.point.z, origin)
      if (tab === "survey") addSurveyPoint(ll.lat, ll.lon)
      else if (tab === "manual" && poiMode) addPoi(ll.lat, ll.lon)
      else if (tab === "manual" && drawMode) addAt(ll.lat, ll.lon)
    }
    renderer.domElement.addEventListener("pointerdown", onPointerDown)
    renderer.domElement.addEventListener("pointerup", onClick)

    const onFit = () => fit()
    const onCenter = () => {
      const { pose, playing, time } = useSimStore.getState()
      const telem = useTelemetryStore.getState()
      const simActive = Boolean(pose && (playing || time > 0))
      const lat = simActive ? pose!.lat : telem.latitude
      const lon = simActive ? pose!.lon : telem.longitude
      const alt = simActive ? pose!.alt : telem.altitude ?? 0
      if (lat == null || lon == null) return
      const pos = toScene(lat, lon, Math.max(0, alt), origin)
      const y = Math.max(pos.y, groundY(pos.x, pos.z) + 2)
      controls.target.set(pos.x, y, pos.z)
      camera.position.set(pos.x, y + 40, pos.z + 55)
    }
    const onZoom = (event: Event) => {
      const delta = (event as CustomEvent<number>).detail ?? 1
      const dir = new THREE.Vector3().subVectors(camera.position, controls.target)
      dir.multiplyScalar(delta > 0 ? 0.82 : 1.22)
      camera.position.copy(controls.target).add(dir)
    }
    window.addEventListener("ardubridge-fit-mission", onFit)
    window.addEventListener("ardubridge-center-vehicle", onCenter)
    window.addEventListener("ardubridge-zoom", onZoom)

    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const { pose, playing, time } = useSimStore.getState()
      const telem = useTelemetryStore.getState()
      const simActive = Boolean(pose && (playing || time > 0))
      const lat = simActive ? pose!.lat : telem.latitude
      const lon = simActive ? pose!.lon : telem.longitude
      const alt = simActive ? pose!.alt : telem.altitude ?? 0
      const heading = simActive ? pose!.heading : telem.heading
      const delta = clock.getDelta()
      if (simActive || telem.armed) spinProps(craft, delta)
      if (lat != null && lon != null) {
        const pos = toScene(lat, lon, Math.max(0, alt), origin)
        const y = Math.max(pos.y, groundY(pos.x, pos.z) + 2.4)
        vehicleRig.position.set(pos.x, y, pos.z)
        vehicleRig.rotation.y = THREE.MathUtils.degToRad(180 - heading)
        vehicleRig.visible = true
        const follow = useMissionStore.getState().mapFollow
        if (follow !== "off") {
          controls.enablePan = false
          controls.enableRotate = false
          controls.enableZoom = true
          const prevTarget = controls.target.clone()
          const horiz = Math.max(
            20,
            Math.hypot(camera.position.x - prevTarget.x, camera.position.z - prevTarget.z)
          )
          const vert = camera.position.y - prevTarget.y
          controls.target.set(pos.x, y, pos.z)
          if (follow === "heading") {
            const rad = THREE.MathUtils.degToRad(heading)
            camera.position.set(
              pos.x - Math.sin(rad) * horiz,
              y + vert,
              pos.z + Math.cos(rad) * horiz
            )
          } else {
            camera.position.set(pos.x, y + vert, pos.z + horiz)
          }
        } else {
          controls.enablePan = true
          controls.enableRotate = true
          controls.enableZoom = true
        }
        const lookAt = simActive && pose ? pose.lookAt : null
        if (lookAt) {
          const poiPos = toScene(lookAt.lat, lookAt.lon, 0, origin)
          const poiY = poiHeight(lookAt.alt, groundY(poiPos.x, poiPos.z))
          const attr = lookLine.geometry.getAttribute("position") as THREE.BufferAttribute
          attr.setXYZ(0, pos.x, y, pos.z)
          attr.setXYZ(1, poiPos.x, poiY, poiPos.z)
          attr.needsUpdate = true
          lookLine.visible = true
        } else {
          lookLine.visible = false
        }
      } else {
        vehicleRig.visible = false
        lookLine.visible = false
      }
      controls.update()
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      unsubMission()
      ro.disconnect()
      renderer.domElement.removeEventListener("pointerdown", onPointerDown)
      renderer.domElement.removeEventListener("pointerup", onClick)
      window.removeEventListener("ardubridge-fit-mission", onFit)
      window.removeEventListener("ardubridge-center-vehicle", onCenter)
      window.removeEventListener("ardubridge-zoom", onZoom)
      craft.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose()
          const material = node.material
          if (Array.isArray(material)) material.forEach((entry) => entry.dispose())
          else material.dispose()
        }
      })
      controls.dispose()
      renderer.dispose()
      host.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={hostRef} className="h-full w-full" />
}
