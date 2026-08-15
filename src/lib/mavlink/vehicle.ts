export type VehicleClass = "copter" | "plane" | "vtol" | "rover" | "unknown"

export type VehicleInfo = {
  class: VehicleClass
  name: string
  rotors: number
}

const COPTER_MODES: Record<number, string> = {
  0: "STABILIZE",
  1: "ACRO",
  2: "ALT_HOLD",
  3: "AUTO",
  4: "GUIDED",
  5: "LOITER",
  6: "RTL",
  7: "CIRCLE",
  9: "LAND",
  11: "DRIFT",
  13: "SPORT",
  14: "FLIP",
  15: "AUTOTUNE",
  16: "POSHOLD",
  17: "BRAKE",
  18: "THROW",
  19: "AVOID_ADSB",
  20: "GUIDED_NOGPS",
  21: "SMART_RTL",
  22: "FLOWHOLD",
  23: "FOLLOW",
  24: "ZIGZAG",
  25: "SYSTEMID",
  26: "AUTOROTATE",
  27: "AUTO_RTL",
  28: "TURTLE",
}

const ROVER_MODES: Record<number, string> = {
  0: "MANUAL",
  1: "ACRO",
  3: "STEERING",
  4: "HOLD",
  5: "LOITER",
  6: "FOLLOW",
  7: "SIMPLE",
  10: "AUTO",
  11: "RTL",
  12: "SMART_RTL",
  15: "GUIDED",
}

const PLANE_MODES: Record<number, string> = {
  0: "MANUAL",
  1: "CIRCLE",
  2: "STABILIZE",
  3: "TRAINING",
  4: "ACRO",
  5: "FBWA",
  6: "FBWB",
  7: "CRUISE",
  8: "AUTOTUNE",
  10: "AUTO",
  11: "RTL",
  12: "LOITER",
  14: "AVOID_ADSB",
  15: "GUIDED",
  16: "INITIALISING",
  17: "QSTABILIZE",
  18: "QHOVER",
  19: "QLOITER",
  20: "QLAND",
  21: "QRTL",
  22: "QAUTOTUNE",
  23: "QACRO",
  24: "THERMAL",
  25: "LOITER_QLAND",
  26: "AUTOLAND",
}

export function classifyVehicle(mavType: number | null): VehicleInfo {
  switch (mavType) {
    case 1:
      return { class: "plane", name: "Fixed Wing", rotors: 0 }
    case 2:
      return { class: "copter", name: "Quadcopter", rotors: 4 }
    case 3:
      return { class: "copter", name: "Coaxial", rotors: 2 }
    case 4:
      return { class: "copter", name: "Helicopter", rotors: 1 }
    case 13:
      return { class: "copter", name: "Hexacopter", rotors: 6 }
    case 14:
      return { class: "copter", name: "Octocopter", rotors: 8 }
    case 15:
      return { class: "copter", name: "Tricopter", rotors: 3 }
    case 19:
    case 20:
    case 21:
    case 22:
    case 23:
    case 25:
      return { class: "vtol", name: "VTOL", rotors: 4 }
    case 10:
      return { class: "rover", name: "Rover", rotors: 0 }
    case 11:
      return { class: "rover", name: "Boat", rotors: 0 }
    default:
      return { class: "unknown", name: "Vehicle", rotors: 4 }
  }
}

function modeTable(mavType: number | null): Record<number, string> {
  const info = classifyVehicle(mavType)
  if (info.class === "plane" || info.class === "vtol") return PLANE_MODES
  if (info.class === "rover") return ROVER_MODES
  return COPTER_MODES
}

export function flightModeName(
  customMode: number,
  mavType: number | null
): string {
  return modeTable(mavType)[customMode] ?? `MODE ${customMode}`
}

export function flightModesFor(
  mavType: number | null
): { customMode: number; name: string }[] {
  return Object.entries(modeTable(mavType))
    .map(([id, name]) => ({ customMode: Number(id), name }))
    .filter((mode) => mode.name !== "INITIALISING")
}
