"use client"

import { useEffect, useRef, type ReactNode } from "react"
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  MapPin,
  GitBranch,
  LandPlot,
  Play,
  RotateCcw,
  Settings,
  Trash2,
  Undo2,
  Upload,
  Waypoints,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { requestParamList } from "@/lib/mavlink/session"
import { readMission, writeMission } from "@/lib/mavlink/mission-protocol"
import {
  applyWpnavFromFirmware,
  changeMissionSetting,
  writeWpnavToFirmware,
} from "@/lib/mission/wpnav-sync"
import {
  COMMAND_OPTIONS,
  KIND_PARAMS,
  isSpatial,
  type MissionItem,
  type MissionKind,
} from "@/lib/mission/types"
import { exportWpl, importWpl } from "@/lib/mission/wpl"
import { useConnectionStore } from "@/lib/stores/connection-store"
import { useParamStore } from "@/lib/stores/param-store"
import { surveyStats, useMissionStore } from "@/lib/stores/mission-store"
import { cn } from "@/lib/utils"
import {
  CheckRow,
  NativeSelect,
  Section,
  SliderRow,
} from "@/components/mission/mission-controls"
import { toast } from "sonner"

const TABS = [
  { id: "manual" as const, label: "Manual", icon: Waypoints },
  { id: "survey" as const, label: "Survey", icon: GitBranch },
  { id: "settings" as const, label: "Settings", icon: Settings },
]

const QUICK: { kind: MissionKind; label: string; icon: typeof Play }[] = [
  { kind: "takeoff", label: "Takeoff", icon: Play },
  { kind: "rtl", label: "RTL", icon: RotateCcw },
  { kind: "land", label: "Land", icon: LandPlot },
  { kind: "gimbal", label: "Gimbal down", icon: Camera },
  { kind: "camera", label: "Camera trigger", icon: Camera },
]

export function WpnavFirmwareSync() {
  const connected = useConnectionStore((s) => s.status === "connected")
  const paramStatus = useParamStore((s) => s.status)
  const wpnavKey = useParamStore((s) =>
    [
      s.params.WPNAV_SPEED?.value,
      s.params.WP_SPD?.value,
      s.params.WPNAV_SPEED_UP?.value,
      s.params.WPNAV_SPEED_DN?.value,
      s.params.WPNAV_RADIUS?.value,
      s.params.WP_RADIUS_M?.value,
      s.params.WP_YAW_BEHAVIOR?.value,
    ].join(",")
  )

  useEffect(() => {
    if (connected && paramStatus === "idle") void requestParamList()
  }, [connected, paramStatus])

  useEffect(() => {
    if (!connected || paramStatus !== "ready") return
    if (applyWpnavFromFirmware()) toast.message("Loaded WPNAV from firmware")
  }, [connected, paramStatus, wpnavKey])

  return null
}

export function MissionPanel() {
  const tab = useMissionStore((s) => s.tab)
  const setTab = useMissionStore((s) => s.setTab)
  const setPanelOpen = useMissionStore((s) => s.setPanelOpen)

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-white/10 bg-zinc-950/92 text-white backdrop-blur-md">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-sm font-semibold">Mission Planning</h2>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          className="grid size-7 place-items-center rounded-md text-white/50 hover:bg-white/8 hover:text-white"
          aria-label="Close mission panel"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1 px-3">
        {TABS.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "flex h-9 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium",
                active
                  ? "bg-blue-500 text-white"
                  : "border border-white/12 text-white/60 hover:bg-white/6 hover:text-white"
              )}
            >
              <Icon className="size-3.5" />
              {item.label}
            </button>
          )
        })}
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 px-4 py-4">
          {tab === "manual" && <ManualTab />}
          {tab === "survey" && <SurveyTab />}
          {tab === "settings" && <SettingsTab />}
        </div>
      </ScrollArea>
    </aside>
  )
}

function ManualTab() {
  const items = useMissionStore((s) => s.items)
  const selectedId = useMissionStore((s) => s.selectedId)
  const uploadedCount = useMissionStore((s) => s.uploadedCount)
  const transfer = useMissionStore((s) => s.transfer)
  const connected = useConnectionStore((s) => s.status === "connected")
  const appendCommand = useMissionStore((s) => s.appendCommand)
  const reverseWaypoints = useMissionStore((s) => s.reverseWaypoints)
  const removeItem = useMissionStore((s) => s.removeItem)
  const select = useMissionStore((s) => s.select)
  const clear = useMissionStore((s) => s.clear)
  const moveItem = useMissionStore((s) => s.moveItem)
  const changeKind = useMissionStore((s) => s.changeKind)
  const updateItem = useMissionStore((s) => s.updateItem)
  const pois = useMissionStore((s) => s.pois)
  const poiMode = useMissionStore((s) => s.poiMode)
  const setPoiMode = useMissionStore((s) => s.setPoiMode)
  const updatePoi = useMissionStore((s) => s.updatePoi)
  const removePoi = useMissionStore((s) => s.removePoi)
  const busy = transfer !== "idle"

  return (
    <>
      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-[12px] text-emerald-100/90">
        {poiMode
          ? "Click the map to place a POI. The drone will look at the selected target."
          : "Select an item, then click the map to insert a waypoint after it"}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="border-white/12"
          disabled={!connected || busy}
          onClick={() => void readMission()}
        >
          <Download className="size-3.5" />
          Read
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="border-white/12"
          disabled={!connected || busy || items.length === 0}
          onClick={() => void writeMission()}
        >
          <Upload className="size-3.5" />
          Write
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="border-white/12"
          disabled={items.length === 0}
          onClick={() => {
            clear()
            toast.message("Mission cleared")
          }}
        >
          <Trash2 className="size-3.5" />
          Clear
        </Button>
      </div>

      <Section title="Points of Interest">
        <button
          type="button"
          onClick={() => setPoiMode(!poiMode)}
          className={cn(
            "flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-[12px]",
            poiMode
              ? "border-rose-400/50 bg-rose-500/20 text-rose-100"
              : "border-white/12 text-white/80 hover:bg-white/6"
          )}
        >
          <MapPin className="size-3.5" />
          {poiMode ? "Placing POI — click map" : "Add POI"}
        </button>
        {pois.length === 0 && (
          <div className="text-[11px] text-white/40">
            No POIs yet. Add one, then pick it as Target on a waypoint.
          </div>
        )}
        <div className="space-y-1.5">
          {pois.map((poi) => (
            <div
              key={poi.id}
              className="space-y-1.5 rounded-md bg-white/[0.04] px-2 py-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-rose-500 text-[10px] font-bold">
                  P
                </span>
                <input
                  value={poi.name}
                  onChange={(event) => updatePoi(poi.id, { name: event.target.value })}
                  className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none"
                />
                <IconBtn label="Delete POI" onClick={() => removePoi(poi.id)} danger>
                  <Trash2 className="size-3.5" />
                </IconBtn>
              </div>
              <Field
                label="Height"
                value={poi.alt}
                digits={1}
                onChange={(alt) => updatePoi(poi.id, { alt })}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Quick Append Commands">
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK.map((cmd) => {
            const Icon = cmd.icon
            return (
              <button
                key={cmd.kind}
                type="button"
                onClick={() => appendCommand(cmd.kind)}
                className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/12 text-[12px] text-white/80 hover:bg-white/6"
              >
                <Icon className="size-3.5 text-white/50" />
                {cmd.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={reverseWaypoints}
            className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/12 text-[12px] text-white/80 hover:bg-white/6"
          >
            <RotateCcw className="size-3.5 text-white/50" />
            Reverse
          </button>
        </div>
        <div className="text-[11px] text-white/40">
          Items: {items.length}{"  "}Upload items: {uploadedCount}
        </div>
      </Section>

      <div className="space-y-2">
        {items.length === 0 && (
          <div className="rounded-lg border border-dashed border-white/10 px-3 py-8 text-center text-[12px] text-white/35">
            No mission items yet
          </div>
        )}
        {items.map((item, index) => (
          <MissionItemCard
            key={item.id}
            item={item}
            index={index}
            selected={item.id === selectedId}
            canUp={index > 0}
            canDown={index < items.length - 1}
            onSelect={() => select(item.id)}
            onKind={(kind) => changeKind(item.id, kind)}
            onMove={(dir) => moveItem(item.id, dir)}
            onRemove={() => removeItem(item.id)}
            onPatch={(patch) => updateItem(item.id, patch)}
            pois={pois}
          />
        ))}
      </div>
    </>
  )
}

function MissionItemCard({
  item,
  index,
  selected,
  canUp,
  canDown,
  onSelect,
  onKind,
  onMove,
  onRemove,
  onPatch,
  pois,
}: {
  item: MissionItem
  index: number
  selected: boolean
  canUp: boolean
  canDown: boolean
  onSelect: () => void
  onKind: (kind: MissionKind) => void
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
  onPatch: (patch: Partial<MissionItem>) => void
  pois: { id: string; name: string }[]
}) {
  const fields = KIND_PARAMS[item.kind]
  const cardRef = useRef<HTMLDivElement>(null)
  const focusNonce = useMissionStore((s) => s.focusNonce)

  useEffect(() => {
    if (!selected) return
    const el = cardRef.current
    if (!el) return
    const viewport = el.closest("[data-slot='scroll-area-viewport']")
    if (viewport instanceof HTMLElement) {
      const elRect = el.getBoundingClientRect()
      const viewRect = viewport.getBoundingClientRect()
      const top =
        viewport.scrollTop +
        (elRect.top - viewRect.top) -
        viewRect.height / 2 +
        elRect.height / 2
      viewport.scrollTo({ top: Math.max(0, top), behavior: "smooth" })
      return
    }
    el.scrollIntoView({ block: "center", behavior: "smooth" })
  }, [selected, focusNonce])

  return (
    <div
      ref={cardRef}
      onClick={onSelect}
      className={cn(
        "rounded-lg border bg-white/[0.03] p-2",
        selected ? "border-blue-500" : "border-white/10"
      )}
    >
      <div className="flex items-center gap-2">
        <ItemBadge item={item} index={index} />
        <NativeSelect
          value={item.kind}
          onChange={(kind) => onKind(kind as MissionKind)}
          options={COMMAND_OPTIONS.map((option) => ({
            value: option.kind,
            label: option.label,
          }))}
          className="h-7 min-w-0 flex-1"
        />
        <div className="flex items-center text-white/35">
          <IconBtn label="Move up" disabled={!canUp} onClick={() => onMove(-1)}>
            <ChevronUp className="size-3.5" />
          </IconBtn>
          <IconBtn label="Move down" disabled={!canDown} onClick={() => onMove(1)}>
            <ChevronDown className="size-3.5" />
          </IconBtn>
          <IconBtn label="Delete" onClick={onRemove} danger>
            <Trash2 className="size-3.5" />
          </IconBtn>
        </div>
      </div>
      {fields.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {fields.map((field) => (
            <Field
              key={field.key}
              label={field.label}
              value={item[field.key]}
              digits={field.digits}
              onChange={(value) => onPatch({ [field.key]: value } as Partial<MissionItem>)}
            />
          ))}
        </div>
      )}
      {pois.length > 0 && isSpatial(item) && (
        <label className="mt-1.5 flex items-center gap-1.5 rounded-md bg-black/25 px-1.5 py-1" onClick={(e) => e.stopPropagation()}>
          <span className="shrink-0 text-[10px] text-white/40">Target</span>
          <select
            value={item.poiId ?? ""}
            onChange={(event) => onPatch({ poiId: event.target.value || null })}
            className="min-w-0 flex-1 bg-transparent text-[11px] text-white outline-none"
          >
            <option value="" className="bg-zinc-900">
              None
            </option>
            {pois.map((poi) => (
              <option key={poi.id} value={poi.id} className="bg-zinc-900">
                {poi.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

function ItemBadge({ item, index }: { item: MissionItem; index: number }) {
  const bg =
    item.kind === "home"
      ? "bg-amber-400 text-zinc-950"
      : item.kind === "takeoff"
        ? "bg-emerald-500 text-white"
        : item.kind === "land"
          ? "bg-orange-500 text-white"
          : "bg-blue-500 text-white"
  const label =
    item.kind === "home" ? "H" : item.kind === "takeoff" ? "↑" : String(index)
  return (
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold", bg)}>
      {label}
    </span>
  )
}

function Field({
  label,
  value,
  digits,
  onChange,
}: {
  label: string
  value: number | null
  digits: number
  onChange: (value: number) => void
}) {
  return (
    <label className="flex items-center gap-1.5 rounded-md bg-black/25 px-1.5 py-1" onClick={(e) => e.stopPropagation()}>
      <span className="shrink-0 text-[10px] text-white/40">{label}</span>
      <input
        type="number"
        step={digits >= 6 ? 0.0000001 : digits === 0 ? 1 : 0.1}
        value={value ?? ""}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(next)
        }}
        className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-white outline-none"
      />
    </label>
  )
}

function IconBtn({
  children,
  label,
  onClick,
  disabled = false,
  danger = false,
}: {
  children: ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={cn(
        "grid size-6 place-items-center rounded hover:bg-white/10 disabled:opacity-25",
        danger && "hover:text-rose-300"
      )}
    >
      {children}
    </button>
  )
}

function SurveyTab() {
  const survey = useMissionStore((s) => s.survey)
  const setSurvey = useMissionStore((s) => s.setSurvey)
  const polygon = useMissionStore((s) => s.surveyPolygon)
  const settings = useMissionStore((s) => s.settings)
  const surveySub = useMissionStore((s) => s.surveySub)
  const setSurveySub = useMissionStore((s) => s.setSurveySub)
  const undoSurveyPoint = useMissionStore((s) => s.undoSurveyPoint)
  const clearSurvey = useMissionStore((s) => s.clearSurvey)
  const applySurvey = useMissionStore((s) => s.applySurvey)
  const camera = useMissionStore((s) => s.camera)
  const setCamera = useMissionStore((s) => s.setCamera)
  const applyCameraSpacing = useMissionStore((s) => s.applyCameraSpacing)
  const stats = surveyStats(polygon, survey, settings)

  return (
    <>
      <div className="rounded-lg border border-white/10 bg-white/4 px-3 py-2 text-[12px] text-white/65">
        Click the map to add boundary points. At least 3 are needed.
        <div className="mt-1 font-mono text-amber-300">
          Points: {polygon.length}
        </div>
      </div>

      <div className="flex gap-4 border-b border-white/10 text-[12px]">
        {(["manual", "optics"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setSurveySub(id)}
            className={cn(
              "pb-2 font-medium",
              surveySub === id
                ? "border-b-2 border-blue-500 text-white"
                : "text-white/45"
            )}
          >
            {id === "manual" ? "Manual" : "Camera Optics"}
          </button>
        ))}
      </div>

      {surveySub === "optics" ? (
        <div className="space-y-3">
          <SliderRow
            label="Sensor width"
            value={camera.sensorWidth}
            min={3}
            max={40}
            step={0.1}
            unit="mm"
            onChange={(sensorWidth) => setCamera({ sensorWidth })}
          />
          <SliderRow
            label="Focal length"
            value={camera.focalLength}
            min={2}
            max={50}
            step={0.1}
            unit="mm"
            onChange={(focalLength) => setCamera({ focalLength })}
          />
          <SliderRow
            label="Side overlap"
            value={camera.overlap}
            min={40}
            max={90}
            step={1}
            unit="%"
            digits={0}
            onChange={(overlap) => setCamera({ overlap })}
          />
          <Button className="w-full bg-blue-500 text-white hover:bg-blue-400" onClick={applyCameraSpacing}>
            Apply spacing from camera
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <SliderRow
            label="Grid Spacing"
            value={survey.gridSpacing}
            min={5}
            max={400}
            step={1}
            unit="m"
            digits={0}
            onChange={(gridSpacing) => setSurvey({ gridSpacing })}
          />
          <SliderRow
            label="Scan Angle"
            value={survey.scanAngle}
            min={0}
            max={179}
            step={1}
            unit="°"
            digits={0}
            onChange={(scanAngle) => setSurvey({ scanAngle })}
          />
          <SliderRow
            label="Overshoot Buffer"
            value={survey.overshoot}
            min={0}
            max={80}
            step={0.5}
            unit="m"
            onChange={(overshoot) => setSurvey({ overshoot })}
          />
          <SliderRow
            label="Altitude"
            value={survey.altitude}
            min={5}
            max={300}
            step={1}
            unit="m"
            digits={0}
            onChange={(altitude) => setSurvey({ altitude })}
          />
          <CheckRow
            label="Refly 90 Degrees"
            checked={survey.refly90}
            onChange={(refly90) => setSurvey({ refly90 })}
          />
          <CheckRow
            label="Hover capture"
            checked={survey.hoverCapture}
            onChange={(hoverCapture) => setSurvey({ hoverCapture })}
          />
          <CheckRow
            label="Terrain following"
            checked={survey.terrainFollowing}
            onChange={(terrainFollowing) => setSurvey({ terrainFollowing })}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
        <Stat label="Area" value={`${stats.area.toFixed(1)} m²`} />
        <Stat label="Distance" value={`${stats.distance.toFixed(1)} m`} />
        <Stat label="Est. Time" value={`${stats.timeMin.toFixed(1)} min`} />
        <Stat label="Photos" value={String(stats.photos)} />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="outline" className="border-white/12" onClick={undoSurveyPoint}>
          <Undo2 className="size-3.5" />
          Undo
        </Button>
        <Button variant="outline" className="border-white/12" onClick={clearSurvey}>
          <Trash2 className="size-3.5" />
          Clear
        </Button>
      </div>
      <Button
        className="w-full bg-blue-500 text-white hover:bg-blue-400"
        disabled={polygon.length < 3}
        onClick={() => {
          const count = applySurvey()
          if (count === 0) toast.error("Could not generate a survey path")
          else toast.success(`Generated ${count} survey waypoints`)
        }}
      >
        <Check className="size-3.5" />
        Generate & Apply
      </Button>
    </>
  )
}

function SettingsTab() {
  const settings = useMissionStore((s) => s.settings)
  const setSettings = useMissionStore((s) => s.setSettings)
  const applyAltitudeToAll = useMissionStore((s) => s.applyAltitudeToAll)
  const setItems = useMissionStore((s) => s.setItems)
  const items = useMissionStore((s) => s.items)
  const pois = useMissionStore((s) => s.pois)
  const connected = useConnectionStore((s) => s.status === "connected")
  const paramStatus = useParamStore((s) => s.status)
  const paramLoaded = useParamStore((s) => Object.keys(s.params).length)
  const paramExpected = useParamStore((s) => s.expectedCount)
  const fileRef = useRef<HTMLInputElement>(null)
  const writing = useRef(false)
  const paramProgress =
    paramStatus === "ready"
      ? 1
      : paramExpected > 0
        ? Math.min(1, paramLoaded / paramExpected)
        : connected && paramStatus === "loading"
          ? 0.04
          : 0
  const paramPercent = Math.round(paramProgress * 100)

  return (
    <>
      <Section title="Mission files">
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            variant="outline"
            className="border-white/12"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="size-3.5" />
            Import
          </Button>
          <Button
            variant="outline"
            className="border-white/12"
            disabled={items.length === 0}
            onClick={() => downloadWpl(items, pois)}
          >
            <Download className="size-3.5" />
            Export
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".waypoints,.txt,.wpl"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (!file) return
            void file.text().then((text) => {
              const next = importWpl(text)
              if (next.items.length === 0) toast.error("No waypoints in file")
              else {
                setItems(next.items, next.pois)
                toast.success(
                  next.pois.length > 0
                    ? `Imported ${next.items.length} items, ${next.pois.length} POIs`
                    : `Imported ${next.items.length} items`
                )
              }
            })
          }}
        />
      </Section>

      <Section title="Flight speed">
        <SliderRow
          label="Cruise speed"
          value={settings.cruiseSpeed}
          min={1}
          max={30}
          step={0.1}
          unit="m/s"
          onChange={(cruiseSpeed) => changeMissionSetting({ cruiseSpeed })}
        />
        <SliderRow
          label="Climb speed"
          value={settings.climbSpeed}
          min={0.5}
          max={10}
          step={0.1}
          unit="m/s"
          onChange={(climbSpeed) => changeMissionSetting({ climbSpeed })}
        />
        <SliderRow
          label="Descend speed"
          value={settings.descendSpeed}
          min={0.3}
          max={8}
          step={0.1}
          unit="m/s"
          onChange={(descendSpeed) => changeMissionSetting({ descendSpeed })}
        />
      </Section>

      <Section title="Trajectory">
        <SliderRow
          label="Turn radius (WPNAV)"
          value={settings.turnRadius}
          min={0.5}
          max={30}
          step={0.1}
          unit="m"
          onChange={(turnRadius) => changeMissionSetting({ turnRadius })}
        />
        <div className="space-y-1">
          <span className="text-[12px] text-white/70">Turn mode</span>
          <NativeSelect
            value={settings.turnMode}
            onChange={(turnMode) =>
              setSettings({ turnMode: turnMode as "straight" | "spline" })
            }
            options={[
              { value: "straight", label: "Straight" },
              { value: "spline", label: "Spline" },
            ]}
          />
        </div>
        <div className="space-y-1">
          <span className="text-[12px] text-white/70">Yaw mode</span>
          <NativeSelect
            value={settings.yawMode}
            onChange={(yawMode) =>
              changeMissionSetting({ yawMode: yawMode as "auto" | "along" | "fixed" })
            }
            options={[
              { value: "auto", label: "Auto" },
              { value: "along", label: "Along path" },
              { value: "fixed", label: "Fixed" },
            ]}
          />
        </div>
      </Section>

      <Section title="Mission control">
        <CheckRow
          label="RTL after mission"
          checked={settings.rtlAfterMission}
          onChange={(rtlAfterMission) => setSettings({ rtlAfterMission })}
        />
        <SliderRow
          label="Default gimbal pitch"
          value={settings.defaultGimbalPitch}
          min={-90}
          max={0}
          step={1}
          unit="°"
          digits={0}
          onChange={(defaultGimbalPitch) => setSettings({ defaultGimbalPitch })}
        />
      </Section>

      <Section title="Default waypoint altitude">
        <SliderRow
          label="Default waypoint altitude"
          value={settings.defaultAltitude}
          min={5}
          max={300}
          step={1}
          unit="m"
          digits={0}
          onChange={(defaultAltitude) => setSettings({ defaultAltitude })}
        />
        <Button className="w-full bg-blue-500 text-white hover:bg-blue-400" onClick={applyAltitudeToAll}>
          <Check className="size-3.5" />
          Apply altitude to all spatial items
        </Button>
        <Button
          className="relative w-full overflow-hidden border-0 bg-amber-400/40 text-zinc-950 hover:bg-amber-400/40 disabled:opacity-100"
          disabled={!connected || paramStatus !== "ready"}
          onClick={() => {
            if (writing.current) return
            writing.current = true
            void writeWpnavToFirmware()
              .then((count) => {
                if (count === 0) toast.message("Firmware already matches these defaults")
                else toast.success(`Wrote ${count} WPNAV parameters to firmware`)
              })
              .catch(() => toast.error("Could not write WPNAV to firmware"))
              .finally(() => {
                writing.current = false
              })
          }}
        >
          <span
            className="absolute inset-y-0 left-0 bg-amber-400 transition-[width] duration-200"
            style={{ width: `${paramPercent}%` }}
          />
          <span className="relative z-10 flex items-center justify-center gap-1.5">
            <Upload className="size-3.5" />
            {paramStatus === "loading"
              ? paramExpected > 0
                ? `Loading parameters ${paramLoaded}/${paramExpected}`
                : "Loading parameters…"
              : "Write Defaults to Firmware"}
          </span>
        </Button>
        {!connected && (
          <div className="text-[11px] text-white/40">
            Connect a vehicle to load and write WPNAV parameters.
          </div>
        )}
      </Section>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-white/40">{label}</div>
      <div className="font-mono text-white/90">{value}</div>
    </div>
  )
}

export function downloadWpl(
  items: ReturnType<typeof useMissionStore.getState>["items"],
  pois: ReturnType<typeof useMissionStore.getState>["pois"] = []
) {
  const blob = new Blob([exportWpl(items, pois)], { type: "text/plain" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "ardubridge.waypoints"
  link.click()
  URL.revokeObjectURL(url)
}
