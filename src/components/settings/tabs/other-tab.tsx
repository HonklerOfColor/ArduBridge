"use client"

import { ParamControl, useStagedParam } from "@/components/settings/param-control"
import { SettingsCard } from "@/components/settings/settings-card"
import { BATT_MONITORS, FS_OPTION_BITS } from "@/lib/settings/options"

export function OtherTab() {
  const fsOptions = useStagedParam("FS_OPTIONS")
  const bits = Math.round(fsOptions.value ?? 0)

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <SettingsCard title="Battery Settings">
        <div className="space-y-2">
          <ParamControl name="BATT_MONITOR" label="Battery Monitor" fallback={BATT_MONITORS} />
          <ParamControl name="BATT_VOLT_MULT" label="Voltage Multiplier" />
          <ParamControl name="BATT_AMP_PERVLT" label="Amps Per Volt" />
        </div>
      </SettingsCard>

      <SettingsCard title="Return to Launch">
        <div className="space-y-2">
          <ParamControl name="RTL_ALT" label="RTL Altitude" />
          <ParamControl name="RTL_ALT_FINAL" label="Final RTL Altitude" />
          <ParamControl name="RTL_ALT_TYPE" label="RTL Altitude Reference" />
          <ParamControl name="RTL_LOIT_TIME" label="RTL Loiter Time" />
          <ParamControl name="RTL_SPEED" label="RTL Speed" />
        </div>
      </SettingsCard>

      <SettingsCard title="Battery Failsafe">
        <div className="space-y-2">
          <ParamControl name="BATT_LOW_VOLT" label="Low Voltage Threshold" />
          <ParamControl name="BATT_FS_LOW_ACT" label="Low Voltage Action" />
          <ParamControl name="BATT_CRT_VOLT" label="Critical Voltage Threshold" />
          <ParamControl name="BATT_FS_CRT_ACT" label="Critical Voltage Action" />
        </div>
      </SettingsCard>

      <SettingsCard title="RC / Communication Failsafe">
        <div className="space-y-2">
          <ParamControl name="FS_THR_ENABLE" label="RC Failsafe" />
          <ParamControl name="FS_THR_VALUE" label="FS Throttle PWM" />
          <ParamControl name="FS_GCS_ENABLE" label="GCS Failsafe" />
          <div className="pt-1">
            <div className="mb-1.5 text-[11px] text-white/45">Failsafe Options</div>
            <div className="space-y-1">
              {FS_OPTION_BITS.map((item) => {
                const on = (bits & (1 << item.bit)) !== 0
                return (
                  <label
                    key={item.bit}
                    className="flex items-center gap-2 text-[11px] text-white/60"
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!fsOptions.param}
                      onChange={() => {
                        const next = on ? bits & ~(1 << item.bit) : bits | (1 << item.bit)
                        fsOptions.stage(next)
                      }}
                    />
                    {item.label}
                  </label>
                )
              })}
            </div>
          </div>
          <ParamControl name="FS_CRASH_CHECK" label="Crash Detection" />
        </div>
      </SettingsCard>
    </div>
  )
}
