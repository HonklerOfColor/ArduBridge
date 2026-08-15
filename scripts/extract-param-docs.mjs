import { readFileSync, writeFileSync } from "node:fs"

const SOURCE = process.argv[2]
const OUT = process.argv[3]
const PREFIX = process.argv[4] ?? ""

const text = readFileSync(SOURCE, "utf8")
const docs = {}
const groups = []

const lines = text.split(/\r?\n/)
let block = []

function flush() {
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
  if (param) {
    const name = `${PREFIX}${param[1]}`
    docs[name] = {
      displayName: display?.[1]?.trim() ?? name,
      description: (description?.[1] ?? "")
        .replace(/^\s*\/\/\s*/gm, " ")
        .replace(/\s+/g, " ")
        .trim(),
      range: range?.[1]?.trim() ?? "",
      units: units?.[1]?.trim() ?? "",
      values: values?.[1]?.trim() ?? "",
    }
  }
  if (group && path) {
    groups.push({ prefix: group[1] ?? "", path: path[1].trim() })
  }
  block = []
}

for (const line of lines) {
  if (/^\s*\/\//.test(line) && /@Param:|@Group:|@Path:|@DisplayName:|@Description:|@Range:|@Units:|@Values:|@Bitmask:|@Increment:|@User:|@RebootRequired:|@ReadOnly:|@Volatile:|@Copy:/.test(line) || (block.length && /^\s*\/\//.test(line))) {
    block.push(line)
    continue
  }
  flush()
}
flush()

writeFileSync(
  OUT,
  JSON.stringify({ docs, groups }, null, 0)
)
console.log(`${Object.keys(docs).length} params, ${groups.length} groups -> ${OUT}`)
