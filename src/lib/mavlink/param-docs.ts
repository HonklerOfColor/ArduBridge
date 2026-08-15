import raw from "@/lib/mavlink/param-docs.json"

type RawDoc = {
  d: string
  n?: string
  r?: string
  u?: string
  v?: string
}

export type ParamDoc = {
  displayName: string
  description: string
  range?: string
  units?: string
  values?: string
}

export type ParamValueOption = {
  value: number
  label: string
}

const docs = raw as Record<string, RawDoc>

export function getParamDoc(name: string): ParamDoc | undefined {
  const item = docs[name]
  if (!item) return undefined
  return {
    displayName: item.n ?? name,
    description: item.d,
    range: item.r,
    units: item.u,
    values: item.v,
  }
}

export function parseParamValues(raw?: string): ParamValueOption[] {
  if (!raw) return []
  const options: ParamValueOption[] = []
  for (const part of raw.split(",")) {
    const trimmed = part.trim()
    const colon = trimmed.indexOf(":")
    if (colon < 1) continue
    const value = Number(trimmed.slice(0, colon).trim())
    const label = trimmed.slice(colon + 1).trim()
    if (!Number.isFinite(value) || !label) continue
    options.push({ value, label })
  }
  return options
}

export function matchParamOption(
  value: number,
  options: ParamValueOption[]
): ParamValueOption | undefined {
  return options.find((option) => Math.abs(option.value - value) < 1e-6)
}

export function formatParamOption(
  value: number,
  options: ParamValueOption[],
  formatValue: (value: number) => string
): string {
  const match = matchParamOption(value, options)
  if (!match) return formatValue(value)
  return `${formatValue(match.value)}: ${match.label}`
}

export function paramDocMatches(name: string, query: string): boolean {
  if (!query) return true
  const doc = getParamDoc(name)
  if (!doc) return false
  return (
    doc.displayName.toLowerCase().includes(query) ||
    doc.description.toLowerCase().includes(query) ||
    (doc.values?.toLowerCase().includes(query) ?? false)
  )
}
