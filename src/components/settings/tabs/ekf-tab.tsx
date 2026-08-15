"use client"

import { useState } from "react"
import { ParamControl } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { cn } from "@/lib/utils"

const SOURCES = [1, 2, 3] as const

const SOURCE_FIELDS = [
  { suffix: "POSXY", label: "Horizontal Position Source" },
  { suffix: "POSZ", label: "Vertical Position Source" },
  { suffix: "VELXY", label: "Horizontal Velocity Source" },
  { suffix: "VELZ", label: "Vertical Velocity Source" },
  { suffix: "YAW", label: "Yaw Source" },
] as const

export function EkfTab() {
  const [src, setSrc] = useState<(typeof SOURCES)[number]>(1)

  return (
    <div className="grid gap-3 xl:grid-cols-[18rem_minmax(0,1fr)]">
      <SettingsCard title="Common">
        <div className="space-y-2">
          <ParamControl name="EK3_SRC_OPTIONS" />
          <ParamControl name="EK3_IMU_MASK" />
        </div>
      </SettingsCard>

      <SettingsCard
        title="EKF Sources"
        action={
          <div className="flex gap-1">
            {SOURCES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSrc(n)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-semibold",
                  src === n
                    ? "border-b-2 border-sky-500 text-white"
                    : "text-white/40"
                )}
              >
                EK3_SRC{n}
              </button>
            ))}
          </div>
        }
      >
        <div className="space-y-2">
          {SOURCE_FIELDS.map((field) => (
            <ParamControl
              key={field.suffix}
              name={`EK3_SRC${src}_${field.suffix}`}
              label={field.label}
            />
          ))}
        </div>
      </SettingsCard>
    </div>
  )
}
