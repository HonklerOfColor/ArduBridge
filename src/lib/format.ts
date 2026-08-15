import { USB_VENDORS } from "@/lib/constants"

export function formatPortLabel(info: SerialPortInfo | null | undefined): string {
  if (!info) return "Serial port"
  const vendor = info.usbVendorId
    ? USB_VENDORS[info.usbVendorId] ??
      `VID ${info.usbVendorId.toString(16).toUpperCase().padStart(4, "0")}`
    : "Unknown device"
  const pid = info.usbProductId
    ? info.usbProductId.toString(16).toUpperCase().padStart(4, "0")
    : "----"
  return `${vendor} · PID ${pid}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatHexPreview(bytes: Uint8Array): string {
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join(" ")
  return hex
}

export function padInstrument(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return "—"
  return value.toFixed(digits)
}

export function formatHeading(deg: number | null): string {
  if (deg === null || Number.isNaN(deg)) return "---"
  const normalized = ((deg % 360) + 360) % 360
  return `${normalized.toFixed(0).padStart(3, "0")}°`
}
