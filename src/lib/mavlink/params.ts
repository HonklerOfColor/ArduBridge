import type { MavlinkMessage } from "@/lib/mavlink/parser"

export type VehicleParam = {
  name: string
  value: number
  type: number
  index: number
  original: number
}

export function decodeParamId(bytes: Uint8Array, offset = 0): string {
  const slice = bytes.subarray(offset, offset + 16)
  let end = slice.indexOf(0)
  if (end === -1) end = slice.length
  return new TextDecoder().decode(slice.subarray(0, end)).trim()
}

export function decodeParamValue(message: MavlinkMessage): {
  name: string
  value: number
  type: number
  count: number
  index: number
} | null {
  if (message.msgid !== 22 || message.payload.length < 24) return null
  const p = message.payload
  const view = new DataView(p.buffer, p.byteOffset, p.byteLength)
  return {
    value: view.getFloat32(0, true),
    count: view.getUint16(4, true),
    index: view.getUint16(6, true),
    name: decodeParamId(p, 8),
    type: p[24] ?? 9,
  }
}

export function paramGroup(name: string): string {
  const cut = name.indexOf("_")
  return cut > 0 ? name.slice(0, cut) : name
}

export function paramSecondToken(name: string, group: string): string | null {
  const prefix = `${group}_`
  if (!name.startsWith(prefix)) return null
  const rest = name.slice(prefix.length)
  const cut = rest.indexOf("_")
  return cut > 0 ? rest.slice(0, cut) : null
}

export function formatParamValue(value: number): string {
  if (!Number.isFinite(value)) return "—"
  if (Number.isInteger(value)) return String(value)
  return String(parseFloat(value.toPrecision(7)))
}

export function sameParamValue(a: number, b: number): boolean {
  if (a === b) return true
  return formatParamValue(a) === formatParamValue(b)
}

export function parseParamFile(text: string): { name: string; value: number }[] {
  const rows: { name: string; value: number }[] = []
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) continue
    const parts = trimmed.split(/[,=\t ]+/).filter(Boolean)
    if (parts.length < 2) continue
    const name = parts[0]?.toUpperCase()
    const value = Number(parts[1])
    if (!name || !Number.isFinite(value)) continue
    rows.push({ name, value })
  }
  return rows
}

export function serializeParamFile(params: VehicleParam[]): string {
  const lines = [
    "# ArduBridge parameter export",
    `# ${new Date().toISOString()}`,
    ...[...params]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((param) => `${param.name},${formatParamValue(param.value)}`),
  ]
  return `${lines.join("\n")}\n`
}
