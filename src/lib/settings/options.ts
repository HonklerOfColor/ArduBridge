import type { ParamValueOption } from "@/lib/mavlink/param-docs"

export const FRAME_CLASSES: { value: number; label: string; icon: string }[] = [
  { value: 1, label: "Quad", icon: "quad" },
  { value: 2, label: "Hexa", icon: "hexa" },
  { value: 3, label: "Octa", icon: "octa" },
  { value: 4, label: "OctaQuad", icon: "octaquad" },
  { value: 7, label: "Tri", icon: "tri" },
  { value: 5, label: "Y6", icon: "y6" },
]

export const FRAME_TYPES: { value: number; label: string; icon: string }[] = [
  { value: 0, label: "Plus (+)", icon: "plus" },
  { value: 1, label: "X", icon: "x" },
  { value: 2, label: "V", icon: "v" },
  { value: 3, label: "H", icon: "h" },
]

export const SERVO_FUNCTIONS: ParamValueOption[] = [
  { value: 0, label: "Disabled" },
  { value: 1, label: "RCPassThru" },
  { value: 33, label: "Motor1" },
  { value: 34, label: "Motor2" },
  { value: 35, label: "Motor3" },
  { value: 36, label: "Motor4" },
  { value: 37, label: "Motor5" },
  { value: 38, label: "Motor6" },
  { value: 39, label: "Motor7" },
  { value: 40, label: "Motor8" },
  { value: 51, label: "RCIN1" },
  { value: 52, label: "RCIN2" },
  { value: 53, label: "RCIN3" },
  { value: 54, label: "RCIN4" },
  { value: 70, label: "Throttle" },
]

export const BATT_MONITORS: ParamValueOption[] = [
  { value: 0, label: "Disabled" },
  { value: 3, label: "Analog Voltage Only" },
  { value: 4, label: "Analog Voltage and Current" },
  { value: 5, label: "Solo" },
  { value: 7, label: "SMBus-Generic" },
  { value: 8, label: "DroneCAN" },
  { value: 21, label: "INA2xx" },
]

export const FS_OPTION_BITS: { bit: number; label: string }[] = [
  { bit: 0, label: "Continue in Auto on RC failsafe" },
  { bit: 1, label: "Continue in Auto on GCS failsafe" },
  { bit: 2, label: "Continue in Guided on RC failsafe" },
  { bit: 3, label: "Continue landing on any failsafe" },
  { bit: 4, label: "Continue in pilot modes on GCS failsafe" },
  { bit: 5, label: "Release Gripper" },
]

export const FLTMODE_PWM: { min: number; max: number }[] = [
  { min: 0, max: 1230 },
  { min: 1231, max: 1360 },
  { min: 1361, max: 1490 },
  { min: 1491, max: 1620 },
  { min: 1621, max: 1749 },
  { min: 1750, max: 2200 },
]

export const SERIAL_LABELS = [
  "Telem1",
  "Telem2",
  "GPS1",
  "GPS2",
  "USER",
  "USER2",
  "USER3",
  "USER4",
]

export function rotorsForClass(frameClass: number | null): number {
  switch (frameClass) {
    case 7:
      return 3
    case 1:
      return 4
    case 5:
    case 2:
      return 6
    case 3:
    case 4:
      return 8
    default:
      return 4
  }
}
