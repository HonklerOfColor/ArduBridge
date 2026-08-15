"use client"

import { useMemo, useState } from "react"
import { ParamControl, useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { SERIAL_LABELS } from "@/lib/settings/options"
import { useParamStore } from "@/lib/stores/param-store"

export function PortsTab() {
  const drafts = useParamStore((s) => s.drafts)
  const params = useParamStore((s) => s.params)
  const count = useMemo(() => {
    let total = 0
    for (let i = 1; i <= 8; i += 1) {
      const name = `SERIAL${i}_PROTOCOL`
      const value = drafts[name] ?? params[name]?.value
      if (value === 1 || value === 2) total += 1
    }
    return total
  }, [drafts, params])

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: 8 }, (_, i) => (
        <SerialCard key={i} index={i + 1} mavlinkCount={count} />
      ))}
    </div>
  )
}

function SerialCard({
  index,
  mavlinkCount,
}: {
  index: number
  mavlinkCount: number
}) {
  const protocol = useStagedParam(`SERIAL${index}_PROTOCOL`)
  const options = useStagedParam(`SERIAL${index}_OPTIONS`)
  const [open, setOpen] = useState(false)
  const isMav = protocol.value === 1 || protocol.value === 2
  const warn = isMav && mavlinkCount > 3

  return (
    <SettingsCard
      title={`SERIAL${index}`}
      hint={SERIAL_LABELS[index - 1]}
      action={
        warn ? (
          <span className="text-[11px] text-rose-400">Max 3 MAVLink ports allowed</span>
        ) : null
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <ParamControl name={`SERIAL${index}_PROTOCOL`} label="Protocol" />
        <ParamControl name={`SERIAL${index}_BAUD`} label="Baud Rate" />
      </div>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="mt-3 inline-flex items-center gap-2 rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/60"
      >
        Options
        <span className="grid size-4 place-items-center rounded-full bg-sky-600 text-[9px] text-white">
          {options.value ? 1 : 0}
        </span>
      </button>
      {open && (
        <div className="mt-2">
          <ParamControl name={`SERIAL${index}_OPTIONS`} label="SERIAL options" />
        </div>
      )}
    </SettingsCard>
  )
}
