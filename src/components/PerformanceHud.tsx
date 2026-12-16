import { useMemo, useRef, useState } from 'react'
import {
  Activity,
  Armchair,
  ArrowLeft,
  Box,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Disc,
  DoorOpen,
  Eye,
  Gamepad2,
  Gauge,
  Grid,
  Layers,
  Lightbulb,
  MapPin,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Upload,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import {
  AMBIENT_COLORS,
  CAMERA_PRESETS,
  COCKPIT_VIEWS,
  ENVIRONMENTS,
  PANO_SEATS,
  SU7_HOTSPOTS,
  type HotspotItem,
} from '../data/su7Config'
import type { InteriorModelInfo } from './SU7InteriorModel'
import {
  KIT_CALIPERS,
  KIT_INTERIORS,
  KIT_PAINTS,
  KIT_WHEELS,
  SU7_GRADES,
  getGradePreset,
  resolveKitConfiguration,
} from '../kit/configEngine'
import type { GradeSlug } from '../kit/types'
import type {
  CaliperStyleMode,
  CarViewerState,
  DoorsOpenMode,
  MirrorFinishMode,
  OptionalPackagesState,
  PaintFinish,
  SuspensionMode,
  WingMode,
} from '../types/car'

interface PerformanceHudProps {
  state: CarViewerState
  onChange: (patch: Partial<CarViewerState>) => void
  onSelectHotspot: (hotspot: HotspotItem | null) => void
  onUploadModel: (file: File) => void
  onResetModel: () => void
  onCaptureSnapshot: () => void
  onOpenDriving?: () => void
  modelInfo: { name: string; meshCount: number } | null
  interiorInfo: InteriorModelInfo | null
  modelError: string | null
}

type DockTab = 'paint' | 'wheel' | 'interior' | 'packages' | 'dynamics' | 'scene'

export function PerformanceHud({
  state,
  onChange,
  onSelectHotspot,
  onUploadModel,
  onResetModel,
  onCaptureSnapshot,
  onOpenDriving,
  modelInfo,
  interiorInfo,
  modelError,
}: PerformanceHudProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('paint')
  const [dockOpen, setDockOpen] = useState(true)
  const [hudOpen, setHudOpen] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const resolved = useMemo(() => resolveKitConfiguration(state), [state])
  const currentEnv =
    ENVIRONMENTS.find((e) => e.id === state.environmentId) ?? ENVIRONMENTS[0]
  const activeHotspot =
    SU7_HOTSPOTS.find((h) => h.id === state.activeHotspotId) ?? null

  const isLight = currentEnv.isLight
  const panelCls = isLight
    ? 'carbon-panel-light border-slate-900/12 text-slate-900'
    : 'carbon-panel border-white/12 text-slate-100'
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400'
  const chipBg = isLight
    ? 'bg-slate-900/6 hover:bg-slate-900/12'
    : 'bg-white/6 hover:bg-white/12'

  const topSpeed = resolved.grade.topSpeedKmh
  const speedRatio = Math.min(1, state.speedKmh / topSpeed)
  const wingMultiplier = !resolved.hasElectricSpoiler
    ? 0.12
    : state.wingMode === 'track' || state.speedKmh >= 140
      ? 1.0
      : state.wingMode === 'cruise' || state.speedKmh >= 60
        ? 0.55
        : 0.15
  const downforceKg = Math.round(
    130 * wingMultiplier * Math.pow(Math.max(speedRatio, 0.25), 1.6),
  )
  const maxPowerKw = resolved.grade.slug === 'max' ? 495 : 235
  const powerKw =
    state.speedKmh > 0
      ? Math.round(28 + (maxPowerKw - 28) * Math.pow(speedRatio, 0.75))
      : 0

  const handleSelectGrade = (slug: GradeSlug) => {
    const preset = getGradePreset(slug)
    onChange({
      gradeSlug: slug,
      wheelId: preset.defaultWheelId,
      caliperId: preset.defaultCaliperColorId,
      caliperStyle: preset.defaultCaliperStyle,
      packages: { ...preset.defaultPackages },
      wingMode: preset.defaultPackages.electricSpoiler ? state.wingMode : 'closed',
      speedKmh: Math.min(state.speedKmh, preset.topSpeedKmh),
    })
  }

  const togglePackage = (key: keyof OptionalPackagesState) => {
    const nextVal = !state.packages[key]
    const nextPackages = { ...state.packages, [key]: nextVal }
    const patch: Partial<CarViewerState> = { packages: nextPackages }
    if (key === 'electricSpoiler' && !nextVal) {
      patch.wingMode = 'closed'
    }
    onChange(patch)
  }

  const stepHotspot = (dir: -1 | 1) => {
    const idx = SU7_HOTSPOTS.findIndex((h) => h.id === state.activeHotspotId)
    const nextIdx =
      idx === -1 ? 0 : (idx + dir + SU7_HOTSPOTS.length) % SU7_HOTSPOTS.length
    onSelectHotspot(SU7_HOTSPOTS[nextIdx])
  }

  const isMax = resolved.grade.slug === 'max'
  const isPanoCockpit =
    state.cameraPreset === 'cockpit' &&
    state.cockpitMode === 'pano' &&
    !state.customModelUrl
  const isIsolatedCockpit =
    state.cameraPreset === 'cockpit' &&
    state.cockpitMode === 'isolated' &&
    !state.customModelUrl
  const activePanoSeat =
    PANO_SEATS.find((s) => s.id === state.panoSeatId) ?? PANO_SEATS[1]

  if (isPanoCockpit) {
    const zoomRatio = (activePanoSeat.defaultFov / Math.max(state.panoFov, 1)).toFixed(2)
    const atMinZoom = state.panoFov >= activePanoSeat.maxFov
    const atMaxZoom = state.panoFov <= activePanoSeat.minFov
    const stepZoom = (deltaFov: number) => {
      const next = Math.max(
        activePanoSeat.minFov,
        Math.min(activePanoSeat.maxFov, Math.round(state.panoFov + deltaFov)),
      )
      onChange({ panoFov: next })
    }

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 select-none text-white">
        {/* TOP BAR: Showroom Immersive Header */}
        <div className="relative flex items-center justify-between gap-3">
          {/* Top-Left: Back to Exterior + Model Label */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onChange({
                  cameraPreset: 'hero',
                  cameraTrigger: state.cameraTrigger + 1,
                  activeHotspotId: null,
                })
              }
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/55 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur-md hover:bg-slate-900/80 hover:border-white/30 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{resolved.grade.shortName}</span>
            </button>
            <button
              type="button"
              onClick={onCaptureSnapshot}
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/45 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md hover:bg-slate-900/75 hover:text-white transition cursor-pointer"
              title="保存当前 4K 座舱视角截图"
            >
              <Camera className="w-3.5 h-3.5 text-cyan-300" />
              <span>截图</span>
            </button>
            {onOpenDriving && (
              <button
                type="button"
                onClick={onOpenDriving}
                className="flex items-center gap-1.5 rounded-full border border-orange-400/50 bg-orange-500/25 px-3 py-1.5 text-xs font-bold text-orange-100 backdrop-blur-md hover:bg-orange-500/40 transition cursor-pointer"
                title="返回 SU7 模拟驾驶游戏"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-orange-300" />
                <span>模拟试驾</span>
              </button>
            )}
          </div>

          {/* Top-Center: Official-style 外观 / 内饰 Switcher */}
          <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 flex items-center gap-6 rounded-full border border-white/12 bg-slate-950/45 px-6 py-1.5 backdrop-blur-md shadow-xl">
            <button
              type="button"
              onClick={() =>
                onChange({
                  cameraPreset: 'hero',
                  cameraTrigger: state.cameraTrigger + 1,
                  activeHotspotId: null,
                })
              }
              className="relative py-1 text-xs sm:text-sm font-medium text-white/65 hover:text-white transition cursor-pointer"
            >
              外观
            </button>
            <button
              type="button"
              className="relative py-1 text-xs sm:text-sm font-bold text-white cursor-default"
            >
              内饰
              <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-white" />
            </button>
          </div>

          {/* Top-Right: Interior Mode Switcher (4K 全景 / 3D 解剖 / 整车实景) */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/55 p-1 backdrop-blur-md">
            <button
              type="button"
              className="rounded-full bg-white text-slate-950 px-2.5 py-1 text-[11px] font-bold cursor-default"
            >
              4K 全景
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('interior')
                setDockOpen(true)
                onChange({
                  cockpitMode: 'isolated',
                  cameraTrigger: state.cameraTrigger + 1,
                })
              }}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/75 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="切换到 16 套独立 3D 剖面精模"
            >
              3D 解剖
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('interior')
                setDockOpen(true)
                onChange({
                  cockpitMode: 'full',
                  cameraTrigger: state.cameraTrigger + 1,
                })
              }}
              className="hidden sm:inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/75 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="切换到整车外壳内部 3D 视角"
            >
              整车实景
            </button>
          </div>
        </div>

        {/* BOTTOM BAR: Seat Selector (Left) + 4-Color Swatches (Center) + Controlled Zoom (Right) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Bottom-Left: 副驾 | 主驾 | 后排 */}
          <div className="pointer-events-auto flex items-center rounded-xl border border-white/15 bg-slate-950/60 px-1.5 py-1 backdrop-blur-md shadow-xl">
            {PANO_SEATS.map((seat, idx) => {
              const active = state.panoSeatId === seat.id
              return (
                <div key={seat.id} className="flex items-center">
                  {idx > 0 && <span className="h-3.5 w-px bg-white/15 mx-0.5" />}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        panoSeatId: seat.id,
                        panoFov: seat.defaultFov,
                      })
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white/15 text-white shadow-inner'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {seat.label}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Bottom-Center: Circular 4-Color Interior Swatches (Xiaomi Showroom Style) */}
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-3 rounded-full border border-white/15 bg-slate-950/55 px-4 py-2 backdrop-blur-md shadow-2xl">
              {KIT_INTERIORS.map((theme) => {
                const selected = state.interiorThemeId === theme.id
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onChange({ interiorThemeId: theme.id })}
                    title={`${theme.name} · ${theme.enName}`}
                    className={`relative h-8 w-8 rounded-full transition-all duration-200 cursor-pointer flex items-center justify-center ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950/80 scale-110'
                        : 'opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                    style={{
                      background: `radial-gradient(circle at 35% 30%, ${theme.swatch}ff, ${theme.swatch}99 68%, #090d14 100%)`,
                    }}
                  >
                    <span className="h-6 w-px bg-white/25 rotate-12" />
                  </button>
                )
              })}
            </div>
            <span className="rounded-full bg-slate-950/55 px-3 py-0.5 text-[11px] font-medium tracking-wide text-white/90 backdrop-blur-sm">
              {resolved.interior.name} · {activePanoSeat.label} 4K 全景
            </span>
          </div>

          {/* Bottom-Right: Strictly Bounded FOV Zoom Controls */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/60 p-1 backdrop-blur-md shadow-xl">
            <button
              type="button"
              disabled={atMinZoom}
              onClick={() => stepZoom(5)}
              className="p-1.5 rounded-lg text-white/85 hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              title="缩小视角"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="telemetry-num min-w-[46px] text-center text-[11px] font-bold text-white/90">
              {zoomRatio}×
            </span>
            <button
              type="button"
              disabled={atMaxZoom}
              onClick={() => stepZoom(-5)}
              className="p-1.5 rounded-lg text-white/85 hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              title="放大细节"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="h-4 w-px bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={() => onChange({ autoRotate: !state.autoRotate })}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                state.autoRotate
                  ? 'bg-orange-500 text-white'
                  : 'text-white/75 hover:bg-white/12 hover:text-white'
              }`}
              title="开启/关闭 360° 慢速环视"
            >
              <RotateCw className={`w-3.5 h-3.5 ${state.autoRotate ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  panoFov: activePanoSeat.defaultFov,
                  panoResetTrigger: state.panoResetTrigger + 1,
                  autoRotate: false,
                })
              }
              className="p-1.5 rounded-lg text-white/75 hover:bg-white/12 hover:text-white transition cursor-pointer"
              title="重置当前座位视角与缩放"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-5 select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onUploadModel(f)
          e.target.value = ''
        }}
      />

      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Brand + Grade Switcher */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className={`border rounded-2xl px-4 py-3 shadow-2xl ${panelCls}`}>
            <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-black text-sm shadow-[0_0_16px_rgba(249,115,22,0.5)]">
                  MI
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
                      XIAOMI <span className="text-cyan-400">{resolved.grade.shortName.toUpperCase()}</span>
                    </h1>
                    <span className="rounded bg-orange-500/20 border border-orange-400/40 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-orange-400 uppercase">
                      新一代
                    </span>
                  </div>
                  <div className={`flex items-center gap-2 text-[11px] ${mutedCls}`}>
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                      style={{
                        backgroundColor:
                          state.paintFinish === 'carbon'
                            ? '#1f2937'
                            : resolved.paint.hex,
                      }}
                    />
                    <span>
                      {state.paintFinish === 'carbon'
                        ? '全碳纤维运动涂装'
                        : `${resolved.paint.name} · ${resolved.wheel.size} ${resolved.wheel.name.replace(/^\d+英寸/, '')}`}
                    </span>
                    {modelInfo && (
                      <span className="hidden md:inline opacity-70">
                        · {modelInfo.meshCount} 网格
                      </span>
                    )}
                  </div>
                </div>
            </div>

            {/* Grade Selector Pills */}
            <div className="grid grid-cols-3 gap-1.5 mt-2.5 pt-2.5 border-t border-current/10">
              {SU7_GRADES.map((g) => {
                const active = state.gradeSlug === g.slug
                return (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() => handleSelectGrade(g.slug)}
                    className={`rounded-xl px-2.5 py-1.5 text-left transition cursor-pointer border ${
                      active
                        ? isLight
                          ? 'border-sky-600 bg-sky-500/15 text-sky-900'
                          : 'border-cyan-400 bg-cyan-500/18 text-cyan-300'
                        : `border-transparent ${chipBg}`
                    }`}
                  >
                    <div className="text-xs font-bold">{g.shortName}</div>
                    <div
                      className={`telemetry-num text-[10px] ${
                        active ? (isLight ? 'text-sky-700' : 'text-cyan-200/80') : mutedCls
                      }`}
                    >
                      {g.tagline}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Quick Action Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenDriving && (
              <button
                type="button"
                onClick={onOpenDriving}
                className="border border-orange-400/60 bg-gradient-to-r from-orange-500/90 to-amber-500/90 text-white rounded-xl px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 shadow-[0_0_18px_rgba(249,115,22,0.35)] hover:from-orange-500 hover:to-amber-400 transition cursor-pointer"
                title="带着当前选配进入 SU7 模拟驾驶"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>模拟试驾</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCaptureSnapshot}
              className={`border rounded-xl px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${panelCls} hover:border-cyan-400/60`}
              title="保存当前视角截图"
            >
              <Camera className="w-3.5 h-3.5 text-cyan-400" />
              <span>棚拍截图</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`border rounded-xl px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${panelCls} hover:border-orange-400/60`}
              title="上传自定义 .glb / .gltf 模型"
            >
              <Upload className="w-3.5 h-3.5 text-orange-400" />
              <span>{state.customModelUrl ? '更换模型' : '导入 GLB'}</span>
            </button>
            {state.customModelUrl && (
              <button
                type="button"
                onClick={onResetModel}
                className="border border-orange-400/50 bg-orange-500/20 text-orange-200 rounded-xl px-3 py-1.5 text-xs font-semibold hover:bg-orange-500/30 transition cursor-pointer"
              >
                恢复新一代 SU7
              </button>
            )}
          </div>

          {modelError && (
            <div className="rounded-xl border border-red-500/50 bg-red-950/80 px-3 py-2 text-xs text-red-200">
              模型加载提示: {modelError}
            </div>
          )}
        </div>

        {/* Top-Right Performance Telemetry HUD */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setHudOpen((v) => !v)}
            className={`border rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${panelCls}`}
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>性能仪表 HUD</span>
            <span className="text-[10px] opacity-60">{hudOpen ? '收起' : '展开'}</span>
          </button>

          {hudOpen && (
            <div className={`border rounded-2xl p-3.5 w-72 sm:w-80 shadow-2xl ${panelCls}`}>
              <div className="flex items-end justify-between border-b border-current/10 pb-2.5 mb-2.5">
                <div>
                  <div className={`text-[10px] font-bold tracking-widest uppercase ${mutedCls}`}>
                    LIVE TELEMETRY · {resolved.grade.voltageLabel}
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="telemetry-num text-3xl font-black tracking-tight text-cyan-400">
                      {state.speedKmh}
                    </span>
                    <span className={`text-xs font-semibold ${mutedCls}`}>km/h</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-[10px] uppercase ${mutedCls}`}>
                    {resolved.hasElectricSpoiler ? '电动尾翼下压力' : '基础气动下压力'}
                  </div>
                  <div className="telemetry-num text-sm font-bold text-orange-400">
                    {downforceKg} kg
                  </div>
                  <div className={`text-[10px] telemetry-num ${mutedCls}`}>
                    输出 {powerKw} kW
                  </div>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-current/10 overflow-hidden mb-3">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-500 to-orange-500 transition-all duration-150"
                  style={{ width: `${Math.max(4, speedRatio * 100)}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className={`rounded-xl p-2 ${chipBg}`}>
                  <div className={`text-[10px] ${mutedCls}`}>零百加速</div>
                  <div className="telemetry-num text-sm font-bold">
                    {resolved.grade.zeroToHundred}
                  </div>
                </div>
                <div className={`rounded-xl p-2 ${chipBg}`}>
                  <div className={`text-[10px] ${mutedCls}`}>最大马力</div>
                  <div className="telemetry-num text-sm font-bold">
                    {resolved.grade.horsepower}
                  </div>
                </div>
                <div className={`rounded-xl p-2 ${chipBg}`}>
                  <div className={`text-[10px] ${mutedCls}`}>CLTC 续航</div>
                  <div className="telemetry-num text-sm font-bold">
                    {resolved.grade.cltcKm}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* FLOATING HOTSPOT CARD */}
      {activeHotspot && (
        <div className="pointer-events-auto self-center max-w-md w-full my-auto sm:mt-auto sm:mb-3">
          <div
            className={`border border-orange-400/50 rounded-2xl p-4 shadow-[0_0_32px_rgba(249,115,22,0.25)] ${panelCls}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-orange-500/20 border border-orange-400/40 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-orange-400">
                    {activeHotspot.tag}
                  </span>
                  <span className="telemetry-num text-xs font-bold text-cyan-400">
                    {activeHotspot.metric}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold mt-1">
                  {activeHotspot.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectHotspot(null)}
                className={`p-1 rounded-lg ${chipBg} cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs leading-relaxed mt-2 ${mutedCls}`}>
              {activeHotspot.description}
            </p>
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-current/10">
              <span className={`text-[10px] ${mutedCls}`}>热点技术解析</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepHotspot(-1)}
                  className={`p-1 rounded-lg ${chipBg} cursor-pointer`}
                  title="上一项"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepHotspot(1)}
                  className={`p-1 rounded-lg ${chipBg} cursor-pointer`}
                  title="下一项"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM AREA */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
        {/* Bottom-Left: Camera Presets & Native Animation Quick Controls */}
        <div className="pointer-events-auto flex flex-col gap-2">
          {/* Dedicated Cockpit Detail Inspection Bar (shown in 环绕座舱 mode) */}
          {state.cameraPreset === 'cockpit' && !state.customModelUrl && (
            <div
              className={`border rounded-2xl p-1.5 flex flex-wrap items-center gap-1 shadow-xl ${panelCls}`}
            >
              <div className="flex items-center gap-1 pr-1 border-r border-current/15">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      cockpitMode: 'pano',
                      cameraTrigger: state.cameraTrigger + 1,
                    })
                  }
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${chipBg}`}
                  title="进入官方同款 4K 360° 全景座舱"
                >
                  4K 全景座舱
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      cockpitMode: 'isolated',
                      cameraTrigger: state.cameraTrigger + 1,
                    })
                  }
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    isIsolatedCockpit
                      ? 'bg-orange-500 text-white shadow'
                      : chipBg
                  }`}
                  title="使用 su7-3d-kit 独立座舱精模（去外观外壳无遮挡 360° 精览）"
                >
                  独立座舱精模
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      cockpitMode: 'full',
                      cameraTrigger: state.cameraTrigger + 1,
                    })
                  }
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    state.cockpitMode === 'full'
                      ? 'bg-cyan-500 text-slate-950 shadow'
                      : chipBg
                  }`}
                  title="回到整车外壳内部视角"
                >
                  整车内实景
                </button>
              </div>

              {isIsolatedCockpit && (
                <>
                  {COCKPIT_VIEWS.map((view) => {
                    const active = state.cockpitViewId === view.id
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            cockpitViewId: view.id,
                            cockpitHideRoof: view.showRoof
                              ? false
                              : view.id === 'overview'
                                ? true
                                : state.cockpitHideRoof,
                            cockpitHideDoors: view.showDoors
                              ? false
                              : state.cockpitHideDoors,
                            cameraTrigger: state.cameraTrigger + 1,
                          })
                        }
                        title={view.desc}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? isLight
                              ? 'bg-sky-600 text-white shadow'
                              : 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/50'
                            : chipBg
                        }`}
                      >
                        {view.label}
                      </button>
                    )
                  })}

                  <div className="h-4 w-px bg-current/15 mx-0.5 hidden sm:block" />

                  <button
                    type="button"
                    onClick={() => onChange({ cockpitHideRoof: !state.cockpitHideRoof })}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      state.cockpitHideRoof
                        ? 'bg-amber-500/25 text-amber-300 border border-amber-400/50'
                        : chipBg
                    }`}
                    title="隐藏/显示顶棚，方便俯视观察座椅与中控"
                  >
                    {state.cockpitHideRoof ? '已剖切顶棚' : '剖切顶棚'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ cockpitHideDoors: !state.cockpitHideDoors })}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      state.cockpitHideDoors
                        ? 'bg-purple-500/25 text-purple-300 border border-purple-400/50'
                        : chipBg
                    }`}
                    title="隐藏/显示四门内饰板，无遮挡观察座椅与腿托"
                  >
                    {state.cockpitHideDoors ? '已隐门板' : '隐藏门板'}
                  </button>
                </>
              )}
            </div>
          )}

          <div
            className={`border rounded-2xl p-1.5 flex flex-wrap items-center gap-1 shadow-xl ${panelCls}`}
          >
            {CAMERA_PRESETS.map((preset) => {
              const active =
                state.cameraPreset === preset.id && !state.activeHotspotId
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    if (preset.id === 'cockpit') {
                      setActiveTab('interior')
                      setDockOpen(true)
                    }
                    onChange({
                      cameraPreset: preset.id,
                      cameraTrigger: state.cameraTrigger + 1,
                      activeHotspotId: null,
                    })
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-cyan-500 text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.5)]'
                      : `${chipBg}`
                  }`}
                >
                  <span>{preset.label}</span>
                </button>
              )
            })}

            <div className="h-5 w-px bg-current/15 mx-0.5 hidden sm:block" />

            <button
              type="button"
              onClick={() => onChange({ autoRotate: !state.autoRotate })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.autoRotate
                  ? 'bg-orange-500 text-white shadow-[0_0_12px_rgba(249,115,22,0.5)]'
                  : chipBg
              }`}
              title="开启/关闭展台自动旋转"
            >
              <RotateCw className={`w-3.5 h-3.5 ${state.autoRotate ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">巡航</span>
            </button>

            <button
              type="button"
              onClick={() => onChange({ showHotspots: !state.showHotspots })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.showHotspots
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-400/40'
                  : chipBg
              }`}
              title="显示/隐藏车身技术热点"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">热点</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChange({
                  doorsOpen:
                    state.doorsOpen === 'closed'
                      ? 'all'
                      : state.doorsOpen === 'all'
                        ? 'front'
                        : 'closed',
                })
              }
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.doorsOpen !== 'closed'
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-400/50'
                  : chipBg
              }`}
              title="切换四扇无框车门开合"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {state.doorsOpen === 'all'
                  ? '四门已开'
                  : state.doorsOpen === 'front'
                    ? '前门已开'
                    : '开门'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChange({ frunkOpen: !state.frunkOpen })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.frunkOpen
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                  : chipBg
              }`}
              title="开启/关闭电动前备箱"
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">前备箱</span>
            </button>

            <button
              type="button"
              onClick={() => onChange({ trunkOpen: !state.trunkOpen })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.trunkOpen
                  ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50'
                  : chipBg
              }`}
              title="开启/关闭电动后备箱"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">后备箱</span>
            </button>

            <button
              type="button"
              onClick={() => onChange({ cabinReveal: !state.cabinReveal })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                state.cabinReveal
                  ? 'bg-purple-500/30 text-purple-300 border border-purple-400/50'
                  : chipBg
              }`}
              title="座舱透视检视"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">透视</span>
            </button>
          </div>
        </div>

        {/* Bottom-Right: Full Official Configurator Dock */}
        <div className="pointer-events-auto flex flex-col items-end gap-2 w-full lg:w-[468px]">
          <div className={`w-full border rounded-2xl shadow-2xl overflow-hidden ${panelCls}`}>
            {/* Dock Tabs */}
            <div className="flex items-center justify-between border-b border-current/10 px-2 py-1.5">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'paint', label: '车漆', icon: Palette },
                    { id: 'wheel', label: '轮毂', icon: Disc },
                    { id: 'interior', label: '内饰', icon: Armchair },
                    { id: 'packages', label: '选装', icon: Sparkles },
                    { id: 'dynamics', label: '操控', icon: Sliders },
                    { id: 'scene', label: '场景', icon: Compass },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon
                  const active = activeTab === tab.id && dockOpen
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id)
                        setDockOpen(true)
                      }}
                      className={`px-2 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer shrink-0 ${
                        active
                          ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-slate-950 shadow'
                          : chipBg
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium shrink-0 ml-1 ${chipBg} cursor-pointer`}
              >
                {dockOpen ? '收起' : '展开'}
              </button>
            </div>

            {/* Dock Content */}
            {dockOpen && (
              <div className="p-3.5 max-h-64 overflow-y-auto thin-scroll">
                {/* TAB 1: PAINT */}
                {activeTab === 'paint' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider ${mutedCls}`}
                      >
                        新一代 SU7 官方车漆 (8 色)
                      </span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'gloss', label: '金属亮漆' },
                            { id: 'satin', label: '哑光缎面' },
                            { id: 'carbon', label: '全碳纤维' },
                          ] as Array<{ id: PaintFinish; label: string }>
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => onChange({ paintFinish: f.id })}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                              state.paintFinish === f.id
                                ? 'bg-orange-500 text-white'
                                : chipBg
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {KIT_PAINTS.map((p) => {
                        const selected =
                          state.paintId === p.id && state.paintFinish !== 'carbon'
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              onChange({
                                paintId: p.id,
                                paintFinish:
                                  state.paintFinish === 'carbon'
                                    ? 'gloss'
                                    : state.paintFinish,
                              })
                            }
                            className={`flex items-center gap-2 rounded-xl border p-2 text-left transition cursor-pointer ${
                              selected
                                ? 'border-cyan-400 bg-cyan-400/12'
                                : 'border-current/10 hover:border-current/25'
                            }`}
                          >
                            <span
                              className="h-5 w-5 shrink-0 rounded-full border border-white/35 shadow-inner"
                              style={{ backgroundColor: p.hex }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {p.name}
                              </div>
                              <div className={`text-[10px] truncate ${mutedCls}`}>
                                {p.badge ?? p.enName}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 2: WHEELS & CALIPERS */}
                {activeTab === 'wheel' && (
                  <div className="space-y-3">
                    <div>
                      <div
                        className={`text-[11px] font-semibold uppercase tracking-wider mb-2 ${mutedCls}`}
                      >
                        全系 6 套真实 3D 轮毂 + 轮胎装配
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {KIT_WHEELS.map((w) => {
                          const selected = state.wheelId === w.id
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() =>
                                onChange({
                                  wheelId: w.id,
                                  packages: {
                                    ...state.packages,
                                    sportBlackout: w.includesBlackout
                                      ? true
                                      : state.packages.sportBlackout,
                                  },
                                })
                              }
                              className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                                selected
                                  ? 'border-cyan-400 bg-cyan-400/12'
                                  : 'border-current/10 hover:border-current/25'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold truncate">
                                  {w.name}
                                </span>
                                <span className="telemetry-num text-[10px] px-1.5 py-0.5 rounded bg-current/10 font-semibold shrink-0">
                                  {w.size}
                                </span>
                              </div>
                              <p className={`text-[10px] mt-1 line-clamp-1 ${mutedCls}`}>
                                {w.tireLabel} · {w.desc}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 pt-1 border-t border-current/10">
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${mutedCls}`}
                        >
                          制动卡钳规格与配色
                        </span>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'standard', label: '标准卡钳' },
                              { id: 'brembo', label: 'Brembo 四活塞' },
                            ] as Array<{ id: CaliperStyleMode; label: string }>
                          ).map((cs) => (
                            <button
                              key={cs.id}
                              type="button"
                              onClick={() => onChange({ caliperStyle: cs.id })}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                                state.caliperStyle === cs.id
                                  ? 'bg-orange-500 text-white'
                                  : chipBg
                              }`}
                            >
                              {cs.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {KIT_CALIPERS.map((c) => {
                          const selected = state.caliperId === c.id
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                onChange({
                                  caliperId: c.id,
                                  caliperStyle:
                                    c.id === 'silver'
                                      ? state.caliperStyle
                                      : 'brembo',
                                })
                              }
                              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                selected
                                  ? 'border-orange-400 bg-orange-500/15'
                                  : 'border-current/10 hover:border-current/25'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-white/30"
                                style={{ backgroundColor: c.hex }}
                              />
                              <span>{c.name}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: INTERIOR */}
                {activeTab === 'interior' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider ${mutedCls}`}
                      >
                        官方座舱内饰 (4K 全景 + 16 套 3D 精模)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            cameraPreset: 'cockpit',
                            cockpitMode: 'pano',
                            cameraTrigger: state.cameraTrigger + 1,
                            activeHotspotId: null,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[11px] font-semibold hover:bg-cyan-500/30 transition cursor-pointer"
                      >
                        进入 4K 沉浸座舱
                      </button>
                    </div>

                    {state.cameraPreset === 'cockpit' &&
                      isIsolatedCockpit &&
                      interiorInfo && (
                        <div
                          className={`rounded-xl px-2.5 py-1.5 text-[10px] flex items-center justify-between gap-2 ${chipBg}`}
                        >
                          <span className="truncate font-medium">
                            {interiorInfo.themeLabel} · {interiorInfo.equipmentLabel}
                          </span>
                          <span className={`telemetry-num shrink-0 ${mutedCls}`}>
                            {interiorInfo.meshCount} 网格 ·{' '}
                            {(interiorInfo.triangleCount / 10000).toFixed(1)}万面
                          </span>
                        </div>
                      )}

                    <div className="grid grid-cols-2 gap-2">
                      {KIT_INTERIORS.map((theme) => {
                        const selected = state.interiorThemeId === theme.id
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => onChange({ interiorThemeId: theme.id })}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-2 text-left transition cursor-pointer ${
                              selected
                                ? 'border-cyan-400 bg-cyan-400/12'
                                : 'border-current/10 hover:border-current/25'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-5 w-5 shrink-0 rounded-full border border-white/30"
                                style={{ backgroundColor: theme.swatch }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">
                                  {theme.name}
                                </div>
                                <div className={`text-[10px] truncate ${mutedCls}`}>
                                  {theme.enName}
                                </div>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    {/* Interior 3D Hardware Upgrades */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => togglePackage('techComfort')}
                        className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                          state.packages.techComfort
                            ? 'border-cyan-400 bg-cyan-500/15'
                            : 'border-current/10 hover:border-current/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">科技舒享 (HUD/麂皮)</span>
                          {state.packages.techComfort && (
                            <Check className="w-3.5 h-3.5 text-cyan-400" />
                          )}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${mutedCls}`}>
                          56" WHUD + 仿麂皮绒顶棚
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePackage('speaker25')}
                        className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                          state.packages.speaker25
                            ? 'border-cyan-400 bg-cyan-500/15'
                            : 'border-current/10 hover:border-current/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">25 扬声器豪华音响</span>
                          {state.packages.speaker25 && (
                            <Check className="w-3.5 h-3.5 text-cyan-400" />
                          )}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${mutedCls}`}>
                          四门金属网罩 + 顶棚天空声道
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePackage('carbonSteering')}
                        className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                          state.packages.carbonSteering
                            ? 'border-orange-400 bg-orange-500/15'
                            : 'border-current/10 hover:border-current/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">碳纤维运动方向盘</span>
                          {state.packages.carbonSteering && (
                            <Check className="w-3.5 h-3.5 text-orange-400" />
                          )}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${mutedCls}`}>整车实景 3D 真碳替换</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePackage('rearScreen')}
                        className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                          state.packages.rearScreen
                            ? 'border-cyan-400 bg-cyan-500/15'
                            : 'border-current/10 hover:border-current/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">后排中控控制屏</span>
                          {state.packages.rearScreen && (
                            <Check className="w-3.5 h-3.5 text-cyan-400" />
                          )}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${mutedCls}`}>整车实景替换后排出风口</div>
                      </button>
                    </div>

                    <div>
                      <div
                        className={`text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${mutedCls}`}
                      >
                        座舱氛围光色
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {AMBIENT_COLORS.map((c) => {
                          const selected = state.ambientColor === c.hex
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => onChange({ ambientColor: c.hex })}
                              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                                selected
                                  ? 'border-cyan-400 bg-cyan-500/15'
                                  : 'border-current/10 hover:border-current/25'
                              }`}
                            >
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{
                                  backgroundColor: c.hex,
                                  boxShadow: `0 0 8px ${c.hex}`,
                                }}
                              />
                              <span>{c.name}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: OPTIONAL 3D PACKAGES */}
                {activeTab === 'packages' && (
                  <div className="space-y-2.5">
                    <div
                      className={`text-[11px] font-semibold uppercase tracking-wider ${mutedCls}`}
                    >
                      全部 3D 可见选装套件（自由搭配）
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          {
                            key: 'techComfort' as const,
                            name: '科技舒享套装',
                            desc: '56″ HUD · 防眩目外后视镜 · 仿麂皮顶棚 · 迎宾照地灯',
                            badge: isMax ? 'Max 标配' : '可选装',
                          },
                          {
                            key: 'electricSpoiler' as const,
                            name: '电动升降尾翼',
                            desc: '随速四档角度调节 · 原生 66 通道液压升降动画',
                            badge: isMax ? 'Max 标配' : '可选装',
                          },
                          {
                            key: 'carbonExterior' as const,
                            name: '碳纤维外观套件',
                            desc: '真碳纤维外后视镜壳 + 碳纤维迎宾踏板',
                            badge: isMax ? 'Max 标配' : '可选装',
                          },
                          {
                            key: 'sportBlackout' as const,
                            name: '运动黑化套装',
                            desc: '全车黑化车标 + 前后保险杠碳纤维 C 环饰条',
                            badge: resolved.wheel.includesBlackout ? '随轮毂联动' : '可选装',
                          },
                          {
                            key: 'speaker25' as const,
                            name: '25扬声器豪华音响',
                            desc: '四门金属扬声器网罩 + 车顶天空声道 3D 升级',
                            badge: isMax ? 'Max 标配' : '可选装',
                          },
                        ] as const
                      ).map((pkg) => {
                        const active =
                          pkg.key === 'sportBlackout'
                            ? state.packages.sportBlackout ||
                              Boolean(resolved.wheel.includesBlackout)
                            : state.packages[pkg.key]
                        return (
                          <button
                            key={pkg.key}
                            type="button"
                            onClick={() => togglePackage(pkg.key)}
                            className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                              active
                                ? 'border-cyan-400 bg-cyan-400/12'
                                : 'border-current/10 hover:border-current/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold flex items-center gap-1.5">
                                <span
                                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                                    active
                                      ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                                      : 'border-current/30'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                                {pkg.name}
                              </span>
                              <span className="telemetry-num text-[10px] px-1.5 py-0.5 rounded bg-current/10 font-semibold shrink-0">
                                {pkg.badge}
                              </span>
                            </div>
                            <p className={`text-[10px] mt-1.5 leading-snug ${mutedCls}`}>
                              {pkg.desc}
                            </p>
                          </button>
                        )
                      })}

                      {/* Mirror finish when Carbon Exterior is off */}
                      <div className={`rounded-xl border border-current/10 p-2.5 flex flex-col justify-between`}>
                        <div className="text-xs font-bold">外后视镜涂装</div>
                        <div className={`text-[10px] ${mutedCls}`}>
                          {state.packages.carbonExterior
                            ? '当前由碳纤维套件覆盖'
                            : '未选碳纤套件时可自由切换'}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 mt-2">
                          {(
                            [
                              { id: 'black', label: '高亮黑' },
                              { id: 'body', label: '车身同色' },
                            ] as Array<{ id: MirrorFinishMode; label: string }>
                          ).map((mf) => (
                            <button
                              key={mf.id}
                              type="button"
                              onClick={() =>
                                onChange({
                                  mirrorFinish: mf.id,
                                  packages: {
                                    ...state.packages,
                                    carbonExterior: false,
                                  },
                                })
                              }
                              className={`py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                !state.packages.carbonExterior &&
                                state.mirrorFinish === mf.id
                                  ? 'bg-orange-500 text-white'
                                  : chipBg
                              }`}
                            >
                              {mf.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: DYNAMICS & 7 NATIVE ANIMATIONS */}
                {activeTab === 'dynamics' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChange({ headlightsOn: !state.headlightsOn })}
                        className={`rounded-xl border py-2 px-1 text-[11px] font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                          state.headlightsOn
                            ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                            : 'border-current/10'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>水滴大灯</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onChange({ taillightsOn: !state.taillightsOn })}
                        className={`rounded-xl border py-2 px-1 text-[11px] font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                          state.taillightsOn
                            ? 'border-red-400 bg-red-500/15 text-red-300'
                            : 'border-current/10'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>光环尾灯</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onChange({ brakingOn: !state.brakingOn })}
                        className={`rounded-xl border py-2 px-1 text-[11px] font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                          state.brakingOn
                            ? 'border-orange-500 bg-orange-500/25 text-orange-300'
                            : 'border-current/10'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>急刹高亮</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onChange({ wireframeMode: !state.wireframeMode })}
                        className={`rounded-xl border py-2 px-1 text-[11px] font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                          state.wireframeMode
                            ? 'border-purple-400 bg-purple-500/20 text-purple-300'
                            : 'border-current/10'
                        }`}
                      >
                        <Grid className="w-3.5 h-3.5" />
                        <span>线框结构</span>
                      </button>
                    </div>

                    {/* Native 7-axis openings + wing + suspension */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <div className={`text-[10px] font-semibold mb-1.5 ${mutedCls}`}>
                          无框四门开合
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'closed', label: '关闭' },
                              { id: 'front', label: '前门' },
                              { id: 'all', label: '全开' },
                            ] as Array<{ id: DoorsOpenMode; label: string }>
                          ).map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => onChange({ doorsOpen: d.id })}
                              className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                state.doorsOpen === d.id
                                  ? 'bg-amber-500 text-slate-950'
                                  : chipBg
                              }`}
                            >
                              {d.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className={`text-[10px] font-semibold mb-1.5 ${mutedCls}`}>
                          原生电动尾翼
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'closed', label: '收起' },
                              { id: 'cruise', label: '12°' },
                              { id: 'track', label: '25°' },
                            ] as Array<{ id: WingMode; label: string }>
                          ).map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() =>
                                onChange({
                                  wingMode: w.id,
                                  packages:
                                    w.id !== 'closed' && !state.packages.electricSpoiler
                                      ? { ...state.packages, electricSpoiler: true }
                                      : state.packages,
                                })
                              }
                              className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                state.wingMode === w.id &&
                                (w.id === 'closed' || resolved.hasElectricSpoiler)
                                  ? 'bg-orange-500 text-white'
                                  : chipBg
                              }`}
                            >
                              {w.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className={`text-[10px] font-semibold mb-1.5 ${mutedCls}`}>
                          空气悬架高度
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'comfort', label: '舒适' },
                              { id: 'sport', label: '运动' },
                              { id: 'track', label: '赛道' },
                            ] as Array<{ id: SuspensionMode; label: string }>
                          ).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => onChange({ suspensionMode: s.id })}
                              className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                state.suspensionMode === s.id
                                  ? 'bg-cyan-500 text-slate-950'
                                  : chipBg
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Electric Frunk & Trunk */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChange({ frunkOpen: !state.frunkOpen })}
                        className={`rounded-xl border py-1.5 px-3 text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                          state.frunkOpen
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                            : 'border-current/10'
                        }`}
                      >
                        <span>电动前备箱 (bonnet)</span>
                        <span className="text-[10px] opacity-80">
                          {state.frunkOpen ? '已开启' : '关闭'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange({ trunkOpen: !state.trunkOpen })}
                        className={`rounded-xl border py-1.5 px-3 text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                          state.trunkOpen
                            ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                            : 'border-current/10'
                        }`}
                      >
                        <span>电动后备箱 (trunk)</span>
                        <span className="text-[10px] opacity-80">
                          {state.trunkOpen ? '已开启' : '关闭'}
                        </span>
                      </button>
                    </div>

                    {/* Dynamic Driving Simulation */}
                    <div className={`rounded-xl p-2.5 ${chipBg}`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold flex items-center gap-1.5">
                          <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                          <span>动态行驶模拟（四轮+刹车盘同步滚动）</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="telemetry-num text-xs font-bold text-cyan-400">
                            {state.speedKmh} km/h
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onChange({ speedKmh: state.speedKmh > 0 ? 0 : 180 })
                            }
                            className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 text-[10px] font-bold hover:bg-orange-500/30 cursor-pointer"
                          >
                            {state.speedKmh > 0 ? '刹停' : 'Boost 180'}
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={topSpeed}
                        step={5}
                        value={state.speedKmh}
                        onChange={(e) => onChange({ speedKmh: Number(e.target.value) })}
                        className="w-full sport-slider"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 6: SHOWROOM ENVIRONMENT */}
                {activeTab === 'scene' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      {ENVIRONMENTS.map((env) => {
                        const selected = state.environmentId === env.id
                        return (
                          <button
                            key={env.id}
                            type="button"
                            onClick={() => onChange({ environmentId: env.id })}
                            className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                              selected
                                ? 'border-cyan-400 bg-cyan-400/12'
                                : 'border-current/10 hover:border-current/25'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold flex items-center gap-1.5">
                                {env.id === 'wind-tunnel' && (
                                  <Wind className="w-3.5 h-3.5 text-cyan-400" />
                                )}
                                {env.name}
                              </span>
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: env.accent }}
                              />
                            </div>
                            <p className={`text-[10px] mt-1 ${mutedCls}`}>{env.subtitle}</p>
                          </button>
                        )
                      })}
                    </div>
                    <div className={`text-[10px] font-mono opacity-70 truncate ${mutedCls}`}>
                      外观签名: {resolved.appearanceId}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
