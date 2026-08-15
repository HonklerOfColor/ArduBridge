"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import {
  applyAttitude,
  createCompassRose,
  createCopterModel,
  createHeadingMarker,
  createPlaneModel,
  createRoverModel,
  spinProps,
} from "@/components/dashboard/vehicle-models"
import { classifyVehicle } from "@/lib/mavlink/vehicle"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

function buildModel(vehicleType: number | null): THREE.Group {
  const info = classifyVehicle(vehicleType)
  if (info.class === "plane") return createPlaneModel()
  if (info.class === "rover") return createRoverModel()
  return createCopterModel(info.rotors || 4)
}

export function VehicleScene() {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x0c1118)

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40)
    camera.position.set(2.7, 2.35, 2.9)
    camera.lookAt(0, 0.12, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    host.appendChild(renderer.domElement)

    scene.add(new THREE.AmbientLight(0x9db4c8, 0.7))
    const key = new THREE.DirectionalLight(0xffffff, 1.15)
    key.position.set(3, 5, 2)
    key.castShadow = true
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x7dd3fc, 0.4)
    fill.position.set(-3, 2, -2)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xffffff, 0.45)
    rim.position.set(0, 1.2, -4)
    scene.add(rim)

    const grid = new THREE.GridHelper(8, 24, 0x1e3a4c, 0x15202b)
    grid.position.y = 0
    scene.add(grid)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x0b1220,
        metalness: 0.1,
        roughness: 0.9,
      })
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.001
    ground.receiveShadow = true
    scene.add(ground)

    const compass = createCompassRose()
    scene.add(compass)
    const headingMarker = createHeadingMarker()
    scene.add(headingMarker)

    let model = buildModel(useTelemetryStore.getState().vehicleType)
    scene.add(model)

    const clock = new THREE.Clock()
    let frame = 0
    let lastType = useTelemetryStore.getState().vehicleType

    const resize = () => {
      const width = host.clientWidth || 1
      const height = host.clientHeight || 1
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    const tick = () => {
      frame = window.requestAnimationFrame(tick)
      const state = useTelemetryStore.getState()
      if (state.vehicleType !== lastType) {
        scene.remove(model)
        disposeGroup(model)
        model = buildModel(state.vehicleType)
        scene.add(model)
        lastType = state.vehicleType
      }
      applyAttitude(model, state.roll, state.pitch, state.yaw)
      headingMarker.rotation.y = THREE.MathUtils.degToRad(-state.yaw)
      const delta = clock.getDelta()
      if (state.armed) spinProps(model, delta)
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      disposeGroup(model)
      disposeGroup(compass)
      disposeGroup(headingMarker)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return <div ref={hostRef} className="absolute inset-0" />
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose()
      const material = child.material
      if (Array.isArray(material)) material.forEach((item) => item.dispose())
      else material.dispose()
    }
    if (child instanceof THREE.Sprite) {
      child.material.map?.dispose()
      child.material.dispose()
    }
  })
}
