import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const CACHE = "/tmp/ap-pdef"
const SOURCES = {
  copter: "https://autotest.ardupilot.org/Parameters/ArduCopter/apm.pdef.json",
  plane: "https://autotest.ardupilot.org/Parameters/ArduPlane/apm.pdef.json",
}

mkdirSync(CACHE, { recursive: true })

function download(name, url) {
  const dest = join(CACHE, `${name}.json`)
  execFileSync("curl", ["-fsSL", url, "-o", dest], { stdio: "pipe" })
  return JSON.parse(readFileSync(dest, "utf8"))
}

function flatten(pdef) {
  const docs = {}
  for (const group of Object.values(pdef)) {
    if (!group || typeof group !== "object") continue
    for (const [name, meta] of Object.entries(group)) {
      if (!meta || typeof meta !== "object" || !meta.Description) continue
      docs[name] = meta
    }
  }
  return docs
}

function sortNumericKeys(keys) {
  return [...keys].sort((a, b) => {
    const na = Number(a)
    const nb = Number(b)
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
    return String(a).localeCompare(String(b))
  })
}

function joinMap(map) {
  return sortNumericKeys(Object.keys(map))
    .map((key) => `${key}:${map[key]}`)
    .join(",")
}

function compact(meta) {
  const description = String(meta.Description ?? "")
    .replace(/\s+/g, " ")
    .trim()
  const item = { d: description }
  const displayName = String(meta.DisplayName ?? "").trim()
  if (displayName) item.n = displayName
  const range = meta.Range
  if (range && range.low != null && range.high != null) {
    item.r = `${range.low} ${range.high}`
  }
  if (meta.Units) item.u = String(meta.Units)
  if (meta.Values && typeof meta.Values === "object") {
    item.v = joinMap(meta.Values)
  } else if (meta.Bitmask && typeof meta.Bitmask === "object") {
    item.d = `${item.d} Bitmask: ${joinMap(meta.Bitmask)}`.trim()
  }
  return item
}

function compactAll(docs) {
  return Object.fromEntries(
    Object.entries(docs)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, meta]) => [name, compact(meta)])
  )
}

const copter = compactAll(flatten(download("copter", SOURCES.copter)))
const planeAll = compactAll(flatten(download("plane", SOURCES.plane)))
const plane = {}
for (const [name, item] of Object.entries(planeAll)) {
  const shared = copter[name]
  if (!shared || JSON.stringify(shared) !== JSON.stringify(item)) {
    plane[name] = item
  }
}

function loadLegacy() {
  try {
    const prev = execFileSync("git", ["show", "HEAD:src/lib/mavlink/param-docs.json"], {
      encoding: "utf8",
      cwd: ROOT,
      maxBuffer: 16 * 1024 * 1024,
    })
    const parsed = JSON.parse(prev)
    if (parsed.copter) return { ...parsed.plane, ...parsed.copter }
    return parsed
  } catch {
    return {}
  }
}

let legacyAdded = 0
for (const [name, item] of Object.entries(loadLegacy())) {
  if (!item?.d || copter[name] || plane[name]) continue
  copter[name] = item
  legacyAdded += 1
}

const out = join(ROOT, "src/lib/mavlink/param-docs.json")
writeFileSync(out, JSON.stringify({ copter, plane }))
console.log(
  `wrote ${Object.keys(copter).length} copter docs, ${Object.keys(plane).length} plane overrides, ${legacyAdded} legacy names -> ${out}`
)
