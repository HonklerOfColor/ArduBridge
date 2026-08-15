import { parseDegreeItems, toRawItems } from "@/lib/mavlink/mission"
import { type MissionItem, type MissionPoi } from "@/lib/mission/types"

export function exportWpl(items: MissionItem[], pois: MissionPoi[] = []): string {
  const lines = ["QGC WPL 110"]
  toRawItems(items, pois).forEach((item) => {
    lines.push(
      [
        item.seq,
        item.seq === 0 ? 1 : 0,
        item.frame,
        item.command,
        item.param1,
        item.param2,
        item.param3,
        item.param4,
        item.x / 1e7,
        item.y / 1e7,
        item.z,
        item.autocontinue,
      ].join("\t")
    )
  })
  return `${lines.join("\n")}\n`
}

export function importWpl(text: string): { items: MissionItem[]; pois: MissionPoi[] } {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
  if (lines.length === 0) return { items: [], pois: [] }
  const start = lines[0].startsWith("QGC WPL") ? 1 : 0
  const rows = []
  for (const line of lines.slice(start)) {
    const parts = line.split(/[,\t ]+/).filter(Boolean)
    if (parts.length < 12) continue
    rows.push({
      seq: Number(parts[0]),
      frame: Number(parts[2]),
      command: Number(parts[3]),
      param1: Number(parts[4]),
      param2: Number(parts[5]),
      param3: Number(parts[6]),
      param4: Number(parts[7]),
      lat: Number(parts[8]),
      lon: Number(parts[9]),
      alt: Number(parts[10]),
      autocontinue: Number(parts[11]) !== 0,
    })
  }
  return parseDegreeItems(rows)
}
