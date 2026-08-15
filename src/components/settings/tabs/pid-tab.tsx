"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { StepControl } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { useParamStore } from "@/lib/stores/param-store"

function PidGroup({
  title,
  fields,
}: {
  title: string
  fields: { name: string; label: string; step?: number }[]
}) {
  return (
    <div className="rounded-lg border border-white/8 bg-black/20 p-2.5">
      <div className="mb-2 text-[10px] font-semibold tracking-wide text-white/40 uppercase">
        {title}
      </div>
      <div className="space-y-1.5">
        {fields.map((field) => (
          <StepControl
            key={field.name}
            name={field.name}
            label={field.label}
            step={field.step}
          />
        ))}
      </div>
    </div>
  )
}

export function PidTab() {
  const [lock, setLock] = useState(true)
  const [advanced, setAdvanced] = useState(false)

  const copyRollToPitch = () => {
    if (!lock) return
    for (const suffix of ["P", "I", "D", "FLTD"]) {
      const roll = useParamStore.getState().drafts[`ATC_RAT_RLL_${suffix}`]
        ?? useParamStore.getState().params[`ATC_RAT_RLL_${suffix}`]?.value
      if (roll == null) continue
      if (useParamStore.getState().params[`ATC_RAT_PIT_${suffix}`]) {
        useParamStore.getState().setDraft(`ATC_RAT_PIT_${suffix}`, roll)
      }
    }
  }

  const calculate = () => {
    const staged: [string, number][] = [
      ["INS_GYRO_FILTER", 40],
      ["ATC_RAT_RLL_P", 0.08],
      ["ATC_RAT_RLL_I", 0.08],
      ["ATC_RAT_RLL_D", 0.001],
      ["ATC_RAT_PIT_P", 0.08],
      ["ATC_RAT_PIT_I", 0.08],
      ["ATC_RAT_PIT_D", 0.001],
      ["ATC_RAT_YAW_P", 0.18],
      ["ATC_RAT_YAW_I", 0.018],
      ["ATC_ANG_RLL_P", 4.5],
      ["ATC_ANG_PIT_P", 4.5],
      ["ATC_ANG_YAW_P", 4.5],
    ]
    for (const [name, value] of staged) {
      if (useParamStore.getState().params[name]) {
        useParamStore.getState().setDraft(name, value)
      }
    }
    toast.success("Starter tune staged · review with Write Params")
  }

  return (
    <div className="space-y-3">
      <SettingsCard
        title="Initial Tune Parameters"
        action={
          <Button size="sm" onClick={calculate}>
            Calculate Parameters
          </Button>
        }
      >
        <p className="text-[11px] text-white/40">
          Stages a conservative 5″ / 6S starting tune for rate and angle PIDs.
        </p>
      </SettingsCard>

      <SettingsCard
        title="Extended Tuning"
        action={
          <label className="flex items-center gap-2 text-[11px] text-white/55">
            <input
              type="checkbox"
              checked={lock}
              onChange={(event) => {
                setLock(event.target.checked)
                if (event.target.checked) copyRollToPitch()
              }}
            />
            Lock Roll/Pitch
          </label>
        }
      >
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          <PidGroup
            title="Rate Roll"
            fields={[
              { name: "ATC_RAT_RLL_P", label: "P", step: 0.005 },
              { name: "ATC_RAT_RLL_I", label: "I", step: 0.005 },
              { name: "ATC_RAT_RLL_D", label: "D", step: 0.0005 },
            ]}
          />
          <PidGroup
            title="Rate Pitch"
            fields={[
              { name: "ATC_RAT_PIT_P", label: "P", step: 0.005 },
              { name: "ATC_RAT_PIT_I", label: "I", step: 0.005 },
              { name: "ATC_RAT_PIT_D", label: "D", step: 0.0005 },
            ]}
          />
          <PidGroup
            title="Rate Yaw"
            fields={[
              { name: "ATC_RAT_YAW_P", label: "P", step: 0.01 },
              { name: "ATC_RAT_YAW_I", label: "I", step: 0.005 },
              { name: "ATC_RAT_YAW_D", label: "D", step: 0.0005 },
            ]}
          />
          <PidGroup
            title="Stabilize"
            fields={[
              { name: "ATC_ANG_RLL_P", label: "Roll P", step: 0.1 },
              { name: "ATC_ANG_PIT_P", label: "Pitch P", step: 0.1 },
              { name: "ATC_ANG_YAW_P", label: "Yaw P", step: 0.1 },
            ]}
          />
          <PidGroup
            title="Altitude Hold"
            fields={[
              { name: "PSC_POSZ_P", label: "Alt P", step: 0.1 },
              { name: "PSC_VELZ_P", label: "Vel P", step: 0.1 },
            ]}
          />
          <PidGroup
            title="Loiter"
            fields={[
              { name: "LOIT_SPEED", label: "Speed", step: 50 },
              { name: "LOIT_ACC_MAX", label: "Accel", step: 50 },
            ]}
          />
          <PidGroup
            title="WPNAV"
            fields={[
              { name: "WPNAV_SPEED", label: "Speed", step: 50 },
              { name: "WPNAV_ACCEL", label: "Accel", step: 20 },
              { name: "WPNAV_SPEED_UP", label: "Up", step: 20 },
              { name: "WPNAV_SPEED_DN", label: "Down", step: 20 },
            ]}
          />
          <PidGroup
            title="Filters"
            fields={[
              { name: "INS_GYRO_FILTER", label: "Gyro Low-Pass", step: 5 },
              { name: "ATC_RAT_RLL_FLTD", label: "D-term LP", step: 5 },
            ]}
          />
        </div>
        <button
          type="button"
          onClick={() => setAdvanced((current) => !current)}
          className="mt-3 w-full rounded-md border border-white/8 py-2 text-[11px] text-white/45"
        >
          {advanced ? "Hide Advanced" : "Show Advanced"}
        </button>
        {advanced && (
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            <PidGroup
              title="Rate Roll Extra"
              fields={[
                { name: "ATC_RAT_RLL_FF", label: "FF", step: 0.01 },
                { name: "ATC_RAT_RLL_FLTE", label: "E-filt", step: 5 },
                { name: "ATC_RAT_RLL_FLTT", label: "T-filt", step: 5 },
              ]}
            />
            <PidGroup
              title="Rate Yaw Extra"
              fields={[
                { name: "ATC_RAT_YAW_FF", label: "FF", step: 0.01 },
                { name: "ATC_RAT_YAW_FLTE", label: "E-filt", step: 5 },
              ]}
            />
          </div>
        )}
      </SettingsCard>
    </div>
  )
}
