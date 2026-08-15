export const DASH_PANELS = ["3d", "hud", "sensors", "rc", "motors", "map"] as const
export type DashPanelId = (typeof DASH_PANELS)[number]

export type DashSize = { cols: number; rows: number }
export type DashSizes = Record<DashPanelId, DashSize>
export type ResizeEdge = "e" | "s" | "se"

export const DEFAULT_DASH_ORDER: DashPanelId[] = [...DASH_PANELS]

export const DEFAULT_DASH_SIZES: DashSizes = {
  "3d": { cols: 4, rows: 3 },
  hud: { cols: 4, rows: 3 },
  sensors: { cols: 4, rows: 3 },
  rc: { cols: 9, rows: 2 },
  motors: { cols: 3, rows: 2 },
  map: { cols: 12, rows: 3 },
}

export const DASH_PANEL_TITLE: Record<DashPanelId, string> = {
  "3d": "3D",
  hud: "HUD",
  sensors: "Sensors",
  rc: "RC Channels",
  motors: "Servo / Motor",
  map: "Map",
}

export const GRID_COLS = 12
export const MIN_COLS = 2
export const MAX_COLS = 12
export const MIN_ROWS = 2
export const MAX_ROWS = 8

const ORDER_STORAGE_KEY = "ardubridge.dashboard-panel-order"
const LAYOUT_STORAGE_KEY = "ardubridge.dashboard-layout"

function isDashPanelId(value: unknown): value is DashPanelId {
  return typeof value === "string" && (DASH_PANELS as readonly string[]).includes(value)
}

function asSize(value: unknown, fallback: DashSize): DashSize {
  if (!value || typeof value !== "object") return fallback
  const cols = "cols" in value ? Number(value.cols) : fallback.cols
  const rows = "rows" in value ? Number(value.rows) : fallback.rows
  return clampSize({
    cols: Number.isFinite(cols) ? cols : fallback.cols,
    rows: Number.isFinite(rows) ? rows : fallback.rows,
  })
}

export function clampSize(size: DashSize): DashSize {
  return {
    cols: Math.min(MAX_COLS, Math.max(MIN_COLS, Math.round(size.cols))),
    rows: Math.min(MAX_ROWS, Math.max(MIN_ROWS, Math.round(size.rows))),
  }
}

export function loadDashOrder(): DashPanelId[] {
  return loadDashLayout().order
}

export function loadDashSizes(): DashSizes {
  return loadDashLayout().sizes
}

export function loadDashLayout(): { order: DashPanelId[]; sizes: DashSizes } {
  if (typeof window === "undefined") {
    return { order: DEFAULT_DASH_ORDER, sizes: DEFAULT_DASH_SIZES }
  }
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as {
        order?: unknown
        sizes?: unknown
      }
      return {
        order: normalizeOrder(parsed.order),
        sizes: normalizeSizes(parsed.sizes),
      }
    }
    const legacy = window.localStorage.getItem(ORDER_STORAGE_KEY)
    if (legacy) {
      return {
        order: normalizeOrder(JSON.parse(legacy)),
        sizes: DEFAULT_DASH_SIZES,
      }
    }
  } catch {
    // keep defaults
  }
  return { order: DEFAULT_DASH_ORDER, sizes: DEFAULT_DASH_SIZES }
}

export function saveDashLayout(order: DashPanelId[], sizes: DashSizes): void {
  window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify({ order, sizes }))
}

export function movePanelBefore(
  order: DashPanelId[],
  from: DashPanelId,
  to: DashPanelId
): DashPanelId[] {
  if (from === to) return order
  const next = order.filter((id) => id !== from)
  const index = next.indexOf(to)
  if (index === -1) return order
  next.splice(index, 0, from)
  return next
}

function normalizeOrder(value: unknown): DashPanelId[] {
  if (!Array.isArray(value)) return DEFAULT_DASH_ORDER
  const order = value.filter(isDashPanelId)
  const missing = DASH_PANELS.filter((id) => !order.includes(id))
  const next = [...order, ...missing]
  return next.length === DASH_PANELS.length ? next : DEFAULT_DASH_ORDER
}

function normalizeSizes(value: unknown): DashSizes {
  const source =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  return Object.fromEntries(
    DASH_PANELS.map((id) => [id, asSize(source[id], DEFAULT_DASH_SIZES[id])])
  ) as DashSizes
}
