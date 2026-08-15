export const APP_NAME = "ArduBridge"
export const APP_TAGLINE = "ArduPlane Configurator"

export const BAUDRATES = [
  9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600,
] as const

export const AUTO_BAUD = 0
export const DEFAULT_BAUD = AUTO_BAUD
export const BAUD_STORAGE_KEY = "ardubridge.baud"
export const LAST_BAUD_STORAGE_KEY = "ardubridge.lastBaud"

export const RX_PREVIEW_BYTES = 192

export const USB_VENDORS: Record<number, string> = {
  0x0483: "STMicroelectronics",
  0x10c4: "Silicon Labs",
  0x1a86: "WCH CH340",
  0x0403: "FTDI",
  0x26ac: "3D Robotics",
  0x1209: "pid.codes / ArduPilot",
  0x2dae: "Holybro",
  0x3162: "Holybro",
  0x27ac: "CUAV",
  0x2da0: "CubePilot",
  0x1200: "mRobotics",
}

export const NAV_ITEMS = [
  {
    href: "/",
    label: "Dashboard",
    description: "Live flight instruments",
    icon: "gauge",
  },
  {
    href: "/connect",
    label: "Connect",
    description: "Serial link manager",
    icon: "usb",
  },
  {
    href: "/setup",
    label: "Settings",
    description: "Frame, motors, RC and tuning",
    icon: "settings",
  },
  {
    href: "/parameters",
    label: "Parameters",
    description: "ArduPlane parameter editor",
    icon: "sliders",
  },
  {
    href: "/mission",
    label: "Mission",
    description: "Waypoint planner",
    icon: "map",
  },
  {
    href: "/firmware",
    label: "Firmware",
    description: "Flash ArduPlane",
    icon: "cpu",
    comingSoon: true,
  },
  {
    href: "/logs",
    label: "Logs",
    description: "Download and analyse",
    icon: "file-text",
    comingSoon: true,
  },
] as const
