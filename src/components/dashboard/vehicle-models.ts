import * as THREE from "three"

const BODY = 0xd7dde8
const PLATE = 0xeef2f7
const ARM = 0xb4bcc8
const MOTOR = 0x111827
const BLADE = 0x1e293b
const ACCENT = 0x38bdf8
const LED_FRONT = 0x38bdf8
const LED_REAR = 0xf43f5e
const COPPER = 0xc2410c

function mesh(
  geometry: THREE.BufferGeometry,
  color: number,
  extras?: THREE.MeshStandardMaterialParameters
): THREE.Mesh {
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color,
      metalness: 0.25,
      roughness: 0.45,
      ...extras,
    })
  )
}

function createBladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0.02, 0)
  shape.bezierCurveTo(0.06, 0.028, 0.2, 0.038, 0.38, 0.022)
  shape.bezierCurveTo(0.46, 0.012, 0.5, 0.004, 0.52, 0)
  shape.bezierCurveTo(0.5, -0.006, 0.46, -0.01, 0.38, -0.014)
  shape.bezierCurveTo(0.2, -0.02, 0.06, -0.012, 0.02, 0)

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  })
  geometry.center()
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0.26, 0, 0)
  return geometry
}

function createPropeller(spin: number, capColor: number): THREE.Group {
  const prop = new THREE.Group()
  prop.userData.spin = spin

  const hub = mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.03, 14), 0x0b1220)
  hub.position.y = 0.01
  prop.add(hub)

  const nut = mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), 0xcbd5e1, {
    metalness: 0.7,
    roughness: 0.25,
  })
  nut.position.y = 0.028
  prop.add(nut)

  const bladeGeom = createBladeGeometry()
  for (const angle of [0, Math.PI]) {
    const blade = mesh(bladeGeom, BLADE, { metalness: 0.15, roughness: 0.55 })
    blade.rotation.y = angle
    blade.rotation.x = spin > 0 ? 0.16 : -0.16
    blade.castShadow = true
    prop.add(blade)
  }

  const wash = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.004, 32), capColor, {
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  })
  wash.position.y = 0.002
  prop.add(wash)

  return prop
}

export function createCopterModel(rotors: number): THREE.Group {
  const group = new THREE.Group()
  const count = rotors >= 8 ? 8 : rotors >= 6 ? 6 : rotors === 3 ? 3 : 4
  const armLength = 0.78
  const offset = count === 4 ? Math.PI / 4 : 0

  const bottom = mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 8), 0x334155)
  bottom.position.y = 0.07
  bottom.castShadow = true
  group.add(bottom)

  const top = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.045, 8), PLATE, {
    metalness: 0.35,
    roughness: 0.35,
  })
  top.position.y = 0.125
  group.add(top)

  const canopy = mesh(new THREE.SphereGeometry(0.13, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), ACCENT, {
    metalness: 0.45,
    roughness: 0.2,
  })
  canopy.position.set(0, 0.145, 0.02)
  canopy.scale.set(1, 0.55, 0.85)
  group.add(canopy)

  const battery = mesh(new THREE.BoxGeometry(0.2, 0.06, 0.32), 0x1e293b)
  battery.position.set(0, 0.03, 0)
  group.add(battery)

  const frontLed = mesh(new THREE.SphereGeometry(0.028, 12, 12), LED_FRONT, {
    emissive: LED_FRONT,
    emissiveIntensity: 1.1,
  })
  frontLed.position.set(0, 0.1, 0.22)
  group.add(frontLed)

  const rearLed = mesh(new THREE.SphereGeometry(0.024, 12, 12), LED_REAR, {
    emissive: LED_REAR,
    emissiveIntensity: 1,
  })
  rearLed.position.set(0, 0.1, -0.22)
  group.add(rearLed)

  const antenna = mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.22, 8), 0x94a3b8)
  antenna.position.set(0.06, 0.26, -0.08)
  antenna.rotation.z = 0.25
  group.add(antenna)

  for (let i = 0; i < count; i += 1) {
    const yaw = (Math.PI * 2 * i) / count + offset
    const x = Math.sin(yaw) * armLength
    const z = Math.cos(yaw) * armLength
    const front = z >= 0
    const capColor = front ? LED_FRONT : LED_REAR

    const arm = mesh(new THREE.BoxGeometry(0.07, 0.04, armLength * 0.92), ARM, {
      metalness: 0.4,
      roughness: 0.4,
    })
    arm.position.set(x / 2, 0.1, z / 2)
    arm.rotation.y = yaw
    arm.castShadow = true
    group.add(arm)

    const motor = mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.09, 18), MOTOR, {
      metalness: 0.55,
      roughness: 0.35,
    })
    motor.position.set(x, 0.155, z)
    group.add(motor)

    const ring = mesh(new THREE.TorusGeometry(0.062, 0.01, 8, 18), COPPER, {
      metalness: 0.7,
      roughness: 0.3,
    })
    ring.rotation.x = Math.PI / 2
    ring.position.set(x, 0.155, z)
    group.add(ring)

    const cap = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), capColor, {
      emissive: capColor,
      emissiveIntensity: 0.35,
    })
    cap.position.set(x, 0.205, z)
    group.add(cap)

    const prop = createPropeller(i % 2 === 0 ? 1 : -1, capColor)
    prop.position.set(x, 0.22, z)
    group.add(prop)

    const leg = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), 0x64748b)
    leg.position.set(x * 0.72, 0.02, z * 0.72)
    group.add(leg)
    const foot = mesh(new THREE.SphereGeometry(0.02, 10, 10), 0x0f172a)
    foot.position.set(x * 0.72, -0.05, z * 0.72)
    group.add(foot)
  }

  group.userData.kind = "copter"
  return group
}

export function createPlaneModel(): THREE.Group {
  const group = new THREE.Group()
  const fuselage = mesh(new THREE.CylinderGeometry(0.08, 0.05, 1.15, 12), BODY)
  fuselage.rotation.x = Math.PI / 2
  fuselage.position.y = 0.12
  group.add(fuselage)

  const wing = mesh(new THREE.BoxGeometry(1.35, 0.03, 0.28), ARM)
  wing.position.set(0, 0.14, 0.05)
  group.add(wing)

  const tail = mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), ARM)
  tail.position.set(0, 0.14, -0.48)
  group.add(tail)

  const fin = mesh(new THREE.BoxGeometry(0.03, 0.16, 0.14), ARM)
  fin.position.set(0, 0.22, -0.5)
  group.add(fin)

  const nose = mesh(new THREE.SphereGeometry(0.055, 12, 12), ACCENT, {
    emissive: ACCENT,
    emissiveIntensity: 0.35,
  })
  nose.position.set(0, 0.12, 0.58)
  group.add(nose)

  group.userData.kind = "plane"
  return group
}

export function createRoverModel(): THREE.Group {
  const group = new THREE.Group()
  const hull = mesh(new THREE.BoxGeometry(0.55, 0.18, 0.85), BODY)
  hull.position.y = 0.16
  group.add(hull)
  const cabin = mesh(new THREE.BoxGeometry(0.28, 0.1, 0.22), ACCENT)
  cabin.position.set(0, 0.28, 0.12)
  group.add(cabin)
  for (const [x, z] of [
    [-0.22, 0.28],
    [0.22, 0.28],
    [-0.22, -0.28],
    [0.22, -0.28],
  ] as const) {
    const wheel = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), MOTOR)
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(x, 0.1, z)
    group.add(wheel)
  }
  group.userData.kind = "rover"
  return group
}

function makeCompassLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement("canvas")
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext("2d")
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128)
    ctx.font = "700 78px ui-sans-serif, system-ui, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.shadowColor = "rgba(0,0,0,0.85)"
    ctx.shadowBlur = 12
    ctx.fillStyle = color
    ctx.fillText(text, 64, 70)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    })
  )
  sprite.scale.set(text === "N" ? 0.34 : 0.28, text === "N" ? 0.34 : 0.28, 1)
  sprite.userData.canvasTexture = texture
  return sprite
}

const COMPASS_RADIUS = 1.18

export function createCompassRose(): THREE.Group {
  const group = new THREE.Group()
  const radius = COMPASS_RADIUS

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.03, radius + 0.03, 80),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    })
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.012
  group.add(ring)

  const inner = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.16, radius - 0.145, 80),
    new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    })
  )
  inner.rotation.x = -Math.PI / 2
  inner.position.y = 0.012
  group.add(inner)

  for (let deg = 0; deg < 360; deg += 10) {
    const major = deg % 90 === 0
    const mid = deg % 30 === 0
    const length = major ? 0.16 : mid ? 0.1 : 0.05
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(major ? 0.03 : 0.014, 0.01, length),
      new THREE.MeshBasicMaterial({
        color: major ? 0x38bdf8 : mid ? 0x94a3b8 : 0x475569,
        transparent: true,
        opacity: major ? 0.95 : 0.55,
      })
    )
    const rad = THREE.MathUtils.degToRad(deg)
    tick.position.set(Math.sin(rad) * radius, 0.014, Math.cos(rad) * radius)
    tick.rotation.y = rad
    group.add(tick)
  }

  const north = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.16, 3),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  )
  north.rotation.x = Math.PI / 2
  north.position.set(0, 0.02, radius + 0.02)
  group.add(north)

  const labels: [string, number, string][] = [
    ["N", 0, "#38bdf8"],
    ["E", 90, "#e2e8f0"],
    ["S", 180, "#f43f5e"],
    ["W", 270, "#e2e8f0"],
  ]
  for (const [text, deg, color] of labels) {
    const sprite = makeCompassLabel(text, color)
    const rad = THREE.MathUtils.degToRad(deg)
    sprite.position.set(
      Math.sin(rad) * (radius + 0.16),
      0.2,
      Math.cos(rad) * (radius + 0.16)
    )
    group.add(sprite)
  }

  return group
}

export function createHeadingMarker(): THREE.Group {
  const group = new THREE.Group()
  const radius = COMPASS_RADIUS

  const line = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.006, radius - 0.08),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
    })
  )
  line.position.set(0, 0.018, (radius - 0.08) / 2)
  group.add(line)

  const bug = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.18, 3),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  )
  bug.rotation.x = Math.PI / 2
  bug.position.set(0, 0.03, radius)
  group.add(bug)

  return group
}

export function applyAttitude(
  group: THREE.Group,
  rollDeg: number,
  pitchDeg: number,
  yawDeg: number
): void {
  // Aircraft frame: +Z forward, +Y up, +X right. Euler YXZ = yaw, pitch, roll.
  group.rotation.order = "YXZ"
  group.rotation.y = THREE.MathUtils.degToRad(-yawDeg)
  group.rotation.x = THREE.MathUtils.degToRad(-pitchDeg)
  group.rotation.z = THREE.MathUtils.degToRad(-rollDeg)
}

export function spinProps(group: THREE.Group, delta: number): void {
  group.traverse((child) => {
    if (child.userData.spin) {
      child.rotation.y += delta * 10 * child.userData.spin
    }
  })
}
