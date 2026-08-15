"use client"

import { useMemo, useState } from "react"
import { OsdCanvas } from "@/components/settings/osd-canvas"
import { ParamControl, useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import {
  allOsdItems,
  osdGroupsFor,
  type OsdItem,
} from "@/lib/settings/osd-elements"
import { useParamStore } from "@/lib/stores/param-store"
import { cn } from "@/lib/utils"

export function OsdTab() {
  const [screen, setScreen] = useState(1)
  const [query, setQuery] = useState("")
  const drafts = useParamStore((s) => s.drafts)
  const params = useParamStore((s) => s.params)
  const groups = useMemo(
    () => osdGroupsFor(screen, Object.keys(params)),
    [screen, params]
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return groups
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(needle) ||
            item.key.toLowerCase().includes(needle) ||
            item.description.toLowerCase().includes(needle)
        ),
      }))
      .filter((group) => group.items.length > 0)
  }, [groups, query])

  const enabledCount = (items: OsdItem[]) =>
    items.filter((item) => {
      const name = `OSD${screen}_${item.key}_EN`
      return (drafts[name] ?? params[name]?.value) === 1
    }).length

  const total = allOsdItems(groups).length

  return (
    <div className="grid gap-3 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="space-y-3">
        <SettingsCard title="OSD Global Settings">
          <div className="space-y-2">
            <ParamControl name="OSD_TYPE" />
            <ParamControl name="OSD_TYPE2" />
            <ParamControl name="OSD_UNITS" />
            <ParamControl name="OSD_FONT" />
            <ParamControl name="MSP_OPTIONS" />
          </div>
        </SettingsCard>
        <div className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setScreen(n)}
              className={cn(
                "rounded-md px-2 py-1.5 text-[11px] font-semibold",
                screen === n ? "bg-sky-600 text-white" : "bg-white/8 text-white/50"
              )}
            >
              Screen {n}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${total} OSD elements…`}
          className="h-8 w-full rounded-md border border-white/10 bg-black/30 px-2.5 text-[12px] text-white outline-none placeholder:text-white/30"
        />
        <div className="space-y-2">
          {filtered.map((group) => (
            <OsdGroup
              key={group.title}
              title={group.title}
              items={group.items}
              screen={screen}
              enabled={enabledCount(group.items)}
            />
          ))}
        </div>
      </div>

      <SettingsCard title={`Screen ${screen} — PAL (30×16)`}>
        <p className="mb-2 text-[11px] text-white/40">
          Drag elements on the 30×16 grid. Positions are staged until Write Params.
        </p>
        <OsdCanvas screen={screen} items={allOsdItems(groups)} />
      </SettingsCard>
    </div>
  )
}

function OsdGroup({
  title,
  items,
  screen,
  enabled,
}: {
  title: string
  items: OsdItem[]
  screen: number
  enabled: number
}) {
  const [open, setOpen] = useState(true)
  return (
    <div className="rounded-lg border border-white/8 bg-[#10141c]">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between px-3 py-2 text-[11px]"
      >
        <span className="font-semibold text-white/70">{title}</span>
        <span className="text-white/35">
          {enabled}/{items.length}
        </span>
      </button>
      {open && (
        <div className="space-y-1 border-t border-white/6 px-3 py-2">
          {items.map((item) => (
            <OsdItemRow key={item.key} screen={screen} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}

function OsdItemRow({
  screen,
  item,
}: {
  screen: number
  item: OsdItem
}) {
  const en = useStagedParam(`OSD${screen}_${item.key}_EN`)
  const x = useStagedParam(`OSD${screen}_${item.key}_X`)
  const y = useStagedParam(`OSD${screen}_${item.key}_Y`)
  const on = en.value === 1
  return (
    <label
      className="flex items-center gap-2 text-[11px] text-white/60"
      title={item.description || item.key}
    >
      <input
        type="checkbox"
        checked={on}
        disabled={!en.param}
        onChange={(event) => en.stage(event.target.checked ? 1 : 0)}
      />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      <span className="font-mono text-white/30">
        {x.value ?? "—"}, {y.value ?? "—"}
      </span>
    </label>
  )
}

