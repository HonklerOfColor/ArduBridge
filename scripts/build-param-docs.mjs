import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

const ROOT = "/tmp/ap-param-src"
const BASE = "https://raw.githubusercontent.com/ArduPilot/ardupilot/master"
mkdirSync(ROOT, { recursive: true })

function extract(text, prefix = "") {
  const docs = {}
  const groups = []
  const lines = text.split(/\r?\n/)
  let block = []

  const flush = () => {
    if (!block.length) return
    const joined = block.join("\n")
    const param = joined.match(/@Param:\s*(\S+)/)
    const group = joined.match(/@Group:\s*(\S*)/)
    const path = joined.match(/@Path:\s*(.+)/)
    const display = joined.match(/@DisplayName:\s*(.+)/)
    const description = joined.match(/@Description:\s*([\s\S]*?)(?=\n\s*\/\/\s*@|\n\s*$)/)
    const range = joined.match(/@Range:\s*(.+)/)
    const units = joined.match(/@Units:\s*(.+)/)
    const values = joined.match(/@Values:\s*(.+)/)
    if (param?.[1]) {
      const name = `${prefix}${param[1]}`
      const desc = (description?.[1] ?? "")
        .replace(/^\s*\/\/\s*/gm, " ")
        .replace(/\s+/g, " ")
        .trim()
      if (name && desc) {
        docs[name] = {
          displayName: display?.[1]?.trim() || name,
          description: desc,
          range: range?.[1]?.trim() || "",
          units: units?.[1]?.trim() || "",
          values: values?.[1]?.trim() || "",
        }
      }
    }
    if (group && path) {
      const g = (group[1] ?? "").replace(/^\/\/$/, "")
      groups.push({ prefix: `${prefix}${g}`, path: path[1].trim() })
    }
    block = []
  }

  for (const line of lines) {
    const isComment = /^\s*\/\//.test(line)
    if (isComment && (block.length || /@(Param|Group|Path|DisplayName|Description|Range|Units|Values|Bitmask):/.test(line))) {
      block.push(line)
      continue
    }
    flush()
  }
  flush()
  return { docs, groups }
}

function resolvePath(path, fromDir) {
  const first = path.split(",")[0].trim()
  if (first.startsWith("../libraries/")) return first.replace("../", "")
  if (first.startsWith("libraries/")) return first
  if (fromDir.includes("libraries/")) {
    const base = fromDir.split("/").slice(0, -1).join("/")
    return join(base, first).replace(/^\//, "")
  }
  return `ArduPlane/${first}`
}

function download(rel) {
  const dest = join(ROOT, rel.replaceAll("/", "__"))
  if (existsSync(dest)) return dest
  const url = `${BASE}/${rel}`
  try {
    execFileSync("curl", ["-fsSL", url, "-o", dest], { stdio: "pipe" })
    return dest
  } catch {
    return null
  }
}

const start = readFileSync(
  "/Users/andreas/.cursor/projects/Users-andreas-Documents-Coding-Arduplane-ArduBridge/agent-tools/3f5965b6-3a00-4121-acba-167f5017493c.txt",
  "utf8"
)

const merged = {}
const queue = [{ prefix: "", path: "ArduPlane/Parameters.cpp", text: start, depth: 0 }]
const seen = new Set()

while (queue.length) {
  const item = queue.shift()
  const parsed = extract(item.text, item.prefix)
  Object.assign(merged, parsed.docs)
  if (item.depth >= 2) continue
  for (const group of parsed.groups) {
    const rel = resolvePath(group.path, item.path)
    const key = `${group.prefix}|${rel}`
    if (seen.has(key) || rel.includes("SITL") || rel.endsWith("Parameters.cpp")) continue
    seen.add(key)
    const file = download(rel)
    if (!file) continue
    queue.push({
      prefix: group.prefix,
      path: rel,
      text: readFileSync(file, "utf8"),
      depth: item.depth + 1,
    })
  }
}

const out = join(
  "/Users/andreas/Documents/_Coding/Arduplane/ArduBridge/src/lib/mavlink/param-docs.json"
)
writeFileSync(out, JSON.stringify(merged))
console.log(`wrote ${Object.keys(merged).length} docs`)
