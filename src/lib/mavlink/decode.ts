import type { MavlinkMessage } from "@/lib/mavlink/parser"
import { classifyVehicle, flightModeName } from "@/lib/mavlink/vehicle"
import type { TelemetrySnapshot } from "@/lib/stores/telemetry-store"

function pad(payload: Uint8Array, min: number): Uint8Array {
  if (payload.length >= min) return payload
  const out = new Uint8Array(min)
  out.set(payload)
  return out
}

function u16(p: Uint8Array, o: number): number {
  return (p[o] ?? 0) | ((p[o + 1] ?? 0) << 8)
}

function i16(p: Uint8Array, o: number): number {
  const value = u16(p, o)
  return value > 32767 ? value - 65536 : value
}

function u32(p: Uint8Array, o: number): number {
  return (u16(p, o) + u16(p, o + 2) * 0x10000) >>> 0
}

function i32(p: Uint8Array, o: number): number {
  return u32(p, o) | 0
}

function f32(p: Uint8Array, o: number): number {
  const view = new DataView(p.buffer, p.byteOffset + o, 4)
  return view.getFloat32(0, true)
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

function wrapHeading(deg: number): number {
  return ((deg % 360) + 360) % 360
}

function estimateLipoRemaining(voltage: number | null): number | null {
  if (voltage == null || voltage < 5) return null
  const cells = Math.max(1, Math.round(voltage / 3.7))
  const cell = voltage / cells
  return Math.round(Math.min(100, Math.max(0, ((cell - 3.5) / 0.7) * 100)))
}

function batteryRemainingOf(raw: number, voltage: number | null): number | null {
  if (raw !== 255 && raw <= 100) return raw
  return estimateLipoRemaining(voltage)
}

function scaleRssi(raw: number): number {
  if (raw <= 100) return raw
  return Math.round((raw / 254) * 100)
}

function rssiFromRaw(raw: number): number | null {
  if (raw === 255) return null
  return scaleRssi(raw)
}

function currentFromCentiAmps(raw: number): number | null {
  if (raw < 0) return null
  return raw / 100
}

function rssiFromRcPwm(channels: (number | null)[]): number | null {
  for (let i = channels.length - 1; i >= 8; i -= 1) {
    const pwm = channels[i]
    if (pwm == null || pwm < 1050 || pwm > 1950) continue
    if (Math.abs(pwm - 1500) < 25) continue
    return Math.round(Math.min(100, Math.max(0, (pwm - 1000) / 10)))
  }
  return null
}

const SENSOR = {
  gyro: 1,
  accel: 2,
  mag: 4,
  baro: 8,
  gps: 32,
  flow: 64,
  rangefinder: 256,
}

export function decodeTelemetry(
  message: MavlinkMessage
): Partial<TelemetrySnapshot> | null {
  switch (message.msgid) {
    case 0: {
      const p = pad(message.payload, 9)
      const customMode = u32(p, 0)
      const mavType = p[4] ?? 0
      const baseMode = p[6] ?? 0
      const vehicle = classifyVehicle(mavType)
      return {
        vehicleType: mavType,
        vehicleName: vehicle.name,
        flightMode: flightModeName(customMode, mavType),
        customMode,
        vehicleSysid: message.sysid,
        armed: (baseMode & 0x80) !== 0,
      }
    }
    case 1: {
      const p = pad(message.payload, 31)
      const present = u32(p, 0)
      const health = u32(p, 8)
      const voltage = u16(p, 14)
      const required = (bit: number) =>
        (present & bit) !== 0 && (health & bit) !== 0
      const optional = (bit: number) =>
        (present & bit) === 0 ? null : (health & bit) !== 0
      const volts = voltage === 0xffff ? null : voltage / 1000
      const amps = currentFromCentiAmps(i16(p, 16))
      const load = u16(p, 12)
      return {
        batteryVoltage: volts,
        batteryCurrent: amps,
        batteryPower: volts != null && amps != null ? volts * amps : null,
        batteryRemaining: batteryRemainingOf(p[30] ?? 255, volts),
        cpuLoad: load > 1000 ? 100 : load / 10,
        sensors: {
          imu:
            (present & (SENSOR.gyro | SENSOR.accel)) ===
              (SENSOR.gyro | SENSOR.accel) &&
            (health & (SENSOR.gyro | SENSOR.accel)) ===
              (SENSOR.gyro | SENSOR.accel),
          compass: required(SENSOR.mag),
          barometer: required(SENSOR.baro),
          gps: required(SENSOR.gps),
          opticalFlow: optional(SENSOR.flow),
          rangefinder: optional(SENSOR.rangefinder),
        },
      }
    }
    case 147: {
      const p = pad(message.payload, 36)
      const remaining = p[35] ?? 255
      const amps = currentFromCentiAmps(i16(p, 30))
      const patch: Partial<TelemetrySnapshot> = {}
      if (amps != null) patch.batteryCurrent = amps
      if (remaining !== 255 && remaining <= 100) patch.batteryRemaining = remaining
      return Object.keys(patch).length ? patch : null
    }
    case 24: {
      const p = pad(message.payload, 50)
      const lat = i32(p, 8)
      const lon = i32(p, 12)
      const eph = u16(p, 20)
      const epv = u16(p, 22)
      const vel = u16(p, 24)
      const cog = u16(p, 26)
      const fixType = p[28] ?? 0
      const sats = p[29] ?? 255
      const hasAcc = message.payload.length >= 42
      const hAcc = hasAcc ? u32(p, 34) : 0xffffffff
      const vAcc = hasAcc ? u32(p, 38) : 0xffffffff
      return {
        latitude: lat === 0 && lon === 0 ? null : lat / 1e7,
        longitude: lat === 0 && lon === 0 ? null : lon / 1e7,
        gpsFixType: fixType,
        satellites: sats === 255 ? null : sats,
        gpsSpeed: vel === 0xffff ? null : vel / 100,
        gpsCourse: cog === 0xffff ? null : cog / 100,
        gpsHdop: eph === 0xffff ? null : eph / 100,
        gpsVdop: epv === 0xffff ? null : epv / 100,
        gpsHacc: hAcc === 0xffffffff ? null : hAcc / 1000,
        gpsVacc: vAcc === 0xffffffff ? null : vAcc / 1000,
      }
    }
    case 26: {
      const p = pad(message.payload, 22)
      const x = i16(p, 16)
      const y = i16(p, 18)
      const z = i16(p, 20)
      return { magField: Math.sqrt(x * x + y * y + z * z) }
    }
    case 27: {
      const p = pad(message.payload, 26)
      const x = i16(p, 20)
      const y = i16(p, 22)
      const z = i16(p, 24)
      return { magField: Math.sqrt(x * x + y * y + z * z) }
    }
    case 29: {
      const p = pad(message.payload, 14)
      return { pressure: f32(p, 4) }
    }
    case 30: {
      const p = pad(message.payload, 28)
      const roll = radToDeg(f32(p, 4))
      const pitch = radToDeg(f32(p, 8))
      const yaw = wrapHeading(radToDeg(f32(p, 12)))
      return { roll, pitch, yaw, heading: yaw }
    }
    case 33: {
      const p = pad(message.payload, 28)
      const lat = i32(p, 4)
      const lon = i32(p, 8)
      const altMsl = i32(p, 12)
      const relativeAlt = i32(p, 16)
      const hdg = u16(p, 26)
      return {
        latitude: lat === 0 && lon === 0 ? null : lat / 1e7,
        longitude: lat === 0 && lon === 0 ? null : lon / 1e7,
        altitude: relativeAlt / 1000,
        gpsAltMsl: altMsl / 1000,
        ...(hdg === 65535 ? {} : { heading: hdg / 100 }),
      }
    }
    case 35: {
      const p = pad(message.payload, 22)
      const channels = Array.from({ length: 8 }, (_, i) => {
        const raw = u16(p, 4 + i * 2)
        return raw === 0 || raw === 65535 ? null : raw
      })
      const rssi = rssiFromRaw(p[21] ?? 255)
      return {
        rcChannels: channels,
        ...(rssi != null ? { rssi } : {}),
      }
    }
    case 36: {
      const p = pad(message.payload, 37)
      const servos = Array.from({ length: 12 }, (_, i) => {
        const raw = i < 8 ? u16(p, 4 + i * 2) : u16(p, 21 + (i - 8) * 2)
        return raw === 0 || raw === 65535 ? null : raw
      })
      return { servoOutputs: servos }
    }
    case 65: {
      const p = pad(message.payload, 42)
      const channels = Array.from({ length: 16 }, (_, i) => {
        const raw = u16(p, 4 + i * 2)
        return raw === 0 || raw === 65535 ? null : raw
      })
      const rssi = rssiFromRaw(p[41] ?? 255) ?? rssiFromRcPwm(channels)
      return {
        rcChannels: channels,
        ...(rssi != null ? { rssi } : {}),
      }
    }
    case 109: {
      const p = pad(message.payload, 9)
      const local = rssiFromRaw(p[4] ?? 255)
      const remote = rssiFromRaw(p[5] ?? 255)
      const rssi = remote ?? local
      return rssi == null ? null : { rssi }
    }
    case 74: {
      const p = pad(message.payload, 20)
      return {
        airspeed: f32(p, 0),
        groundspeed: f32(p, 4),
        climb: f32(p, 12),
        heading: wrapHeading(i16(p, 16)),
        throttle: u16(p, 18),
      }
    }
    case 193: {
      const p = pad(message.payload, 22)
      const variance = (offset: number) => {
        const value = f32(p, offset)
        return Number.isFinite(value) ? value : null
      }
      return {
        ekfVel: variance(0),
        ekfPos: variance(4),
        ekfVert: variance(8),
        ekfMag: variance(12),
        ekfTerr: variance(16),
      }
    }
    case 241: {
      const p = pad(message.payload, 32)
      return {
        vibeX: f32(p, 8),
        vibeY: f32(p, 12),
        vibeZ: f32(p, 16),
      }
    }
    case 245: {
      // EXTENDED_SYS_STATE: vtol_state, landed_state (ON_GROUND=1, IN_AIR=2)
      const p = pad(message.payload, 2)
      return { landedState: p[1] ?? 0 }
    }
    case 11039: {
      const p = pad(message.payload, 9)
      const temp = i16(p, 0) / 100
      const voltage = u16(p, 2)
      return {
        mcuTemp: Number.isFinite(temp) ? temp : null,
        mcuVoltage: voltage === 0 || voltage === 0xffff ? null : voltage / 1000,
      }
    }
    default:
      return null
  }
}
