import type { MavlinkMessage } from "@/lib/mavlink/parser"

export type StatusText = {
  severity: number
  text: string
}

/** STATUSTEXT (msgid 253): severity + up to 50 ASCII chars. */
export function decodeStatusText(message: MavlinkMessage): StatusText | null {
  if (message.msgid !== 253 || message.payload.length < 2) return null
  const severity = message.payload[0] ?? 0
  const textBytes = message.payload.subarray(1, Math.min(51, message.payload.length))
  let end = textBytes.indexOf(0)
  if (end === -1) end = textBytes.length
  const text = new TextDecoder().decode(textBytes.subarray(0, end)).replace(/\0/g, "").trim()
  if (!text) return null
  return { severity, text }
}
