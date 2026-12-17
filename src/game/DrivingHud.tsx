import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import {
  Activity,
  Camera,
  Car,
  CloudRain,
  Compass,
  Flame,
  Flag,
  Gauge,
  Ghost,
  HelpCircle,
  Lightbulb,
  Map as MapIcon,
  Palette,
  RotateCcw,
  Sun,
  Sunrise,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import type { CarViewerState } from '../types/car'
import {
  KIT_CALIPERS,
  KIT_PAINTS,
  KIT_WHEELS,
  SU7_GRADES,
  getGradePreset,
} from '../kit/configEngine'
import type { GradeSlug } from '../kit/types'
import { GAME_MAPS, getMapMeta } from './maps/mapData'
import { SURFACE_SPECS, type SurfaceKind } from './surfaces'
import type { RaceWorld, StandingEntry } from '../engine/GameWorld'
import {
  formatLapTime,
  formatSectorTime,
  type RaceSnapshot,
} from '../engine/race'
import {
  DRIVE_CAMERAS,
  DRIVE_MODES,
  QUALITY_PRESETS,
  SUSPENSION_SPECS,
  WEATHER_MOODS,
  type DriveCameraId,
  type DriveMode,
  type GameMapId,
  type LiveTelemetry,
  type QualityPresetId,
  type WeatherMood,
} from './types'

interface DrivingHudProps {
  carState: CarViewerState
  onPatchCar: (patch: Partial<CarViewerState>) => void
  mapId: GameMapId
  onSelectMap: (id: GameMapId) => void
  weatherMood: WeatherMood
  onSelectWeather: (mood: WeatherMood) => void
  driveMode: DriveMode
  onSelectDriveMode: (mode: DriveMode) => void
  cameraId: DriveCameraId
  onSelectCamera: (cam: DriveCameraId) => void
  headlightsOn: boolean
  onToggleHeadlights: () => void
  muted: boolean
  onToggleMuted: () => void
  garageOpen: boolean
  onToggleGarage: () => void
  helpOpen: boolean
  onToggleHelp: () => void
  perfOpen: boolean
  onTogglePerf: () => void
  qualityId: QualityPresetId
  onSelectQuality: (id: QualityPresetId) => void
  onResetCar: () => void
  onOpenShowroom: () => void
  customLevelName: string | null
  levelError: string | null
  onUploadLevel: (file: File) => void
  onLoadSampleLevel: () => void
  onExitCustomLevel: () => void
  gameWorld: RaceWorld
  raceEnabled: boolean
  onToggleGhost: () => void
  telemetryRef: MutableRefObject<LiveTelemetry>
}

interface HudSnapshot {
  speedKmh: number
  gear: 'P' | 'D' | 'R'
  powerKw: number
  regenKw: number
  boostCharge: number
  boostActive: boolean
  gLat: number
  gLon: number
  wingProgress: number
  braking: boolean
  drifting: boolean
  driftAngleDeg: number
  driftScoreCurrent: number
  driftComboSec: number
  airborne: boolean
  launchState: LiveTelemetry['launchState']
  launchElapsedSec: number
  lastZeroTo100: number | null
  lastZeroTo200: number | null
  lastBrake100To0: number | null
  brakeTestActive: boolean
  bestZeroTo100: number | null
  bestZeroTo200: number | null
  bestBrake100To0: number | null
  bestDriftScore: number
  bannerText: string | null
  bannerSub: string | null
  surface: SurfaceKind
  surfaceGrip: number
  surfaceRumble: number
  race: RaceSnapshot | null
  standings: StandingEntry[]
  playerPosition: number
  totalRacers: number
  fps: number
  frameTimeMs: number
  physicsMs: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
}

function formatTriangles(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`
  return String(n)
}

export function DrivingHud({
  carState,
  onPatchCar,
  mapId,
  onSelectMap,
  weatherMood,
  onSelectWeather,
  driveMode,
  onSelectDriveMode,
  cameraId,
  onSelectCamera,
  headlightsOn,
  onToggleHeadlights,
  muted,
  onToggleMuted,
  garageOpen,
  onToggleGarage,
  helpOpen,
  onToggleHelp,
  perfOpen,
  onTogglePerf,
  qualityId,
  onSelectQuality,
  onResetCar,
  onOpenShowroom,
  customLevelName,
  levelError,
  onUploadLevel,
  onLoadSampleLevel,
  onExitCustomLevel,
  gameWorld,
  raceEnabled,
  onToggleGhost,
  telemetryRef,
}: DrivingHudProps) {
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null)
  const levelInputRef = useRef<HTMLInputElement>(null)
  const mapMeta = getMapMeta(mapId)
  const modeSpec = DRIVE_MODES.find((m) => m.id === driveMode) ?? DRIVE_MODES[2]
  const qualitySpec = QUALITY_PRESETS.find((q) => q.id === qualityId) ?? QUALITY_PRESETS[2]
  const [fpsHistory, setFpsHistory] = useState<number[]>(() => Array(24).fill(60))

  const [snap, setSnap] = useState<HudSnapshot>(() => ({
    speedKmh: 0,
    gear: 'P',
    powerKw: 0,
    regenKw: 0,
    boostCharge: 1,
    boostActive: false,
    gLat: 0,
    gLon: 0,
    wingProgress: 0,
    braking: false,
    drifting: false,
    driftAngleDeg: 0,
    driftScoreCurrent: 0,
    driftComboSec: 0,
    airborne: false,
    launchState: 'ready',
    launchElapsedSec: 0,
    lastZeroTo100: null,
    lastZeroTo200: null,
    lastBrake100To0: null,
    brakeTestActive: false,
    bestZeroTo100: telemetryRef.current.records.bestZeroTo100,
    bestZeroTo200: telemetryRef.current.records.bestZeroTo200,
    bestBrake100To0: telemetryRef.current.records.bestBrake100To0,
    bestDriftScore: telemetryRef.current.records.bestDriftScore,
    bannerText: null,
    bannerSub: null,
    surface: 'asphalt',
    surfaceGrip: 1,
    surfaceRumble: 0,
    race: null,
    standings: [],
    playerPosition: 1,
    totalRacers: 7,
    fps: 60,
    frameTimeMs: 16.6,
    physicsMs: 0.8,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
  }))

  // Throttled 16Hz React HUD sync (keeps React overhead near zero!)
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = telemetryRef.current
      const now = performance.now()
      const showBanner = Boolean(t.bannerText && now < t.bannerUntilMs)
      const worldSnap = raceEnabled ? gameWorld.getSnapshot() : null
      const raceClone: RaceSnapshot | null = worldSnap
        ? {
            ...worldSnap.race,
            sectorSplits: [...worldSnap.race.sectorSplits] as [
              number | null,
              number | null,
              number | null,
            ],
            bestSectors: [...worldSnap.race.bestSectors] as [
              number | null,
              number | null,
              number | null,
            ],
          }
        : null
      setSnap({
        speedKmh: t.speedKmh,
        gear: t.gear,
        powerKw: t.powerKw,
        regenKw: t.regenKw,
        boostCharge: t.boostCharge,
        boostActive: t.boostActive,
        gLat: t.gLat,
        gLon: t.gLon,
        wingProgress: t.wingProgress,
        braking: t.braking,
        drifting: t.drifting,
        driftAngleDeg: t.driftAngleDeg,
        driftScoreCurrent: t.driftScoreCurrent,
        driftComboSec: t.driftComboSec,
        airborne: t.airborne,
        launchState: t.launchState,
        launchElapsedSec: t.launchElapsedSec,
        lastZeroTo100: t.lastZeroTo100,
        lastZeroTo200: t.lastZeroTo200,
        lastBrake100To0: t.lastBrake100To0,
        brakeTestActive: t.brakeTestActive,
        bestZeroTo100: t.records.bestZeroTo100,
        bestZeroTo200: t.records.bestZeroTo200,
        bestBrake100To0: t.records.bestBrake100To0,
        bestDriftScore: t.records.bestDriftScore,
        bannerText: showBanner ? t.bannerText : null,
        bannerSub: showBanner ? t.bannerSub : null,
        surface: t.surface,
        surfaceGrip: t.surfaceGrip,
        surfaceRumble: t.surfaceRumble,
        race: raceClone,
        standings: worldSnap
          ? worldSnap.standings.map((entry) => ({ ...entry }))
          : [],
        playerPosition: worldSnap?.playerPosition ?? 1,
        totalRacers: worldSnap?.totalRacers ?? 7,
        fps: t.fps,
        frameTimeMs: t.frameTimeMs,
        physicsMs: t.physicsMs,
        drawCalls: t.drawCalls,
        triangles: t.triangles,
        geometries: t.geometries,
        textures: t.textures,
      })
    }, 60)
    return () => window.clearInterval(id)
  }, [gameWorld, raceEnabled, telemetryRef])

  // Sample FPS history for profiler sparkline (every 250ms when panel is open)
  useEffect(() => {
    if (!perfOpen) return
    const id = window.setInterval(() => {
      const curFps = telemetryRef.current.fps
      setFpsHistory((prev) => [...prev.slice(1), curFps])
    }, 250)
    return () => window.clearInterval(id)
  }, [perfOpen, telemetryRef])

  // 60fps Live 2D Canvas Minimap drawing
  useEffect(() => {
    let raf = 0
    const draw = () => {
      const canvas = minimapCanvasRef.current
      if (canvas) {
        const ctx = canvas.getContext('2d')
        if (ctx) {
          const w = canvas.width
          const h = canvas.height
          const cx = w / 2
          const cy = h / 2
          const scale = (w * 0.44) / mapMeta.minimapRange
          const t = telemetryRef.current

          ctx.clearRect(0, 0, w, h)

          // Background radar circle
          ctx.fillStyle = 'rgba(7, 11, 20, 0.88)'
          ctx.fillRect(0, 0, w, h)

          // Subtle grid
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)'
          ctx.lineWidth = 1
          for (let g = 32; g < w; g += 32) {
            ctx.beginPath()
            ctx.moveTo(g, 0)
            ctx.lineTo(g, h)
            ctx.stroke()
            ctx.beginPath()
            ctx.moveTo(0, g)
            ctx.lineTo(w, g)
            ctx.stroke()
          }

          if (customLevelName) {
            // Custom GLB level local radar: centered heading indicator
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(cx, cy, 48, 0, Math.PI * 2)
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(cx, cy, 26, 0, Math.PI * 2)
            ctx.stroke()
            ctx.fillStyle = 'rgba(148, 163, 184, 0.75)'
            ctx.font = '700 9px Inter, monospace'
            ctx.textAlign = 'center'
            ctx.fillText('GLB LEVEL', cx, 15)
          } else {
            // Map roads
            for (const road of mapMeta.roads) {
              if (road.points.length < 2) continue
              ctx.strokeStyle = road.color ?? '#475569'
              ctx.lineWidth = Math.max(3, road.width * scale)
              ctx.lineCap = 'round'
              ctx.lineJoin = 'round'
              ctx.beginPath()
              road.points.forEach(([px, pz], idx) => {
                const sx = cx + px * scale
                const sy = cy + pz * scale
                if (idx === 0) ctx.moveTo(sx, sy)
                else ctx.lineTo(sx, sy)
              })
              if (road.closed) ctx.closePath()
              ctx.stroke()
            }

            // Landmarks
            for (const lm of mapMeta.landmarks) {
              const sx = cx + lm.x * scale
              const sy = cy + lm.z * scale
              ctx.fillStyle = lm.color
              ctx.beginPath()
              ctx.arc(sx, sy, 3.2, 0, Math.PI * 2)
              ctx.fill()
            }
          }

          // Live SU7 player arrow
          const carSx = customLevelName
            ? cx
            : Math.max(8, Math.min(w - 8, cx + t.posX * scale))
          const carSy = customLevelName
            ? cy
            : Math.max(8, Math.min(h - 8, cy + t.posZ * scale))
          ctx.save()
          ctx.translate(carSx, carSy)
          // headingRad = 0 faces +X (right on minimap), positive heading turns toward -Z (up on minimap)
          ctx.rotate(-t.headingRad)
          ctx.fillStyle = t.boostActive ? '#f97316' : '#22d3ee'
          ctx.shadowColor = t.boostActive ? '#f97316' : '#22d3ee'
          ctx.shadowBlur = 10
          ctx.beginPath()
          ctx.moveTo(9, 0)
          ctx.lineTo(-6, -5.5)
          ctx.lineTo(-3.5, 0)
          ctx.lineTo(-6, 5.5)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
      }
      raf = window.requestAnimationFrame(draw)
    }
    raf = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(raf)
  }, [customLevelName, mapMeta, telemetryRef])

  const handleSelectGrade = (slug: GradeSlug) => {
    const preset = getGradePreset(slug)
    onPatchCar({
      gradeSlug: slug,
      wheelId: preset.defaultWheelId,
      caliperId: preset.defaultCaliperColorId,
      caliperStyle: preset.defaultCaliperStyle,
      packages: { ...preset.defaultPackages },
    })
  }

  const powerRatio = Math.min(1, snap.powerKw / 650)
  const regenRatio = Math.min(1, snap.regenKw / 160)
  const gDotX = Math.max(-24, Math.min(24, snap.gLat * 16))
  const gDotY = Math.max(-24, Math.min(24, -snap.gLon * 16))
  const race = snap.race

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3.5 sm:p-5 select-none text-slate-100">
      <input
        ref={levelInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onUploadLevel(file)
          e.target.value = ''
        }}
      />
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Map & Weather Switcher */}
        <div className="pointer-events-auto flex flex-col gap-2 max-w-[380px]">
          <div className="carbon-panel border border-white/12 rounded-2xl px-3.5 py-2.5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-black text-xs shadow-[0_0_14px_rgba(249,115,22,0.5)]">
                  MI
                </div>
                <div>
                  <div className="text-sm font-extrabold tracking-tight flex items-center gap-1.5">
                    <span>SU7 模拟驾驶</span>
                    <span className="rounded bg-cyan-500/20 border border-cyan-400/40 px-1.5 py-0.5 text-[9px] font-mono text-cyan-300">
                      RAPIER 3D
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {customLevelName
                      ? '自定义 GLB 关卡 · 路面分区 + 实心碰撞'
                      : mapMeta.subtitle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onTogglePerf}
                className={`telemetry-num text-[10px] font-mono rounded-md px-1.5 py-0.5 border transition cursor-pointer flex items-center gap-1 shrink-0 ${
                  perfOpen
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-bold'
                    : 'text-emerald-400 bg-emerald-500/10 border-emerald-400/30 hover:bg-emerald-500/20'
                }`}
                title="点击或按 F3 开启引擎性能监视器与画质档位"
              >
                <Activity className="w-2.5 h-2.5" />
                <span>{snap.fps} FPS</span>
              </button>
            </div>

            {/* 3 Maps */}
            <div className="grid grid-cols-3 gap-1 mt-2 pt-2 border-t border-white/10">
              {GAME_MAPS.map((m) => {
                const active = !customLevelName && m.id === mapId
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMap(m.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1 truncate ${
                      active
                        ? 'bg-cyan-500 text-slate-950 shadow'
                        : 'bg-white/6 hover:bg-white/12 text-slate-200'
                    }`}
                  >
                    <MapIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {m.id === 'proving-ground'
                        ? '赛车测试场'
                        : m.id === 'coastal-highway'
                          ? '海滨跨海'
                          : '赛博都市'}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Custom GLB Level (LevelLoader protocol) */}
            {customLevelName ? (
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-violet-400/45 bg-violet-500/15 px-2 py-1 text-[10px]">
                <span className="truncate font-semibold text-violet-200">
                  GLB 关卡：{customLevelName}
                </span>
                <button
                  type="button"
                  onClick={onExitCustomLevel}
                  className="shrink-0 rounded bg-white/10 hover:bg-white/20 px-1.5 py-0.5 font-semibold text-slate-100 cursor-pointer"
                >
                  返回内置
                </button>
              </div>
            ) : (
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={onLoadSampleLevel}
                  className="flex-1 rounded-lg border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 px-2 py-1 text-[10px] font-semibold text-violet-200 transition cursor-pointer"
                  title="加载示例 GLB 赛道（演示 LevelLoader 命名协议）"
                >
                  示例 GLB 赛道
                </button>
                <button
                  type="button"
                  onClick={() => levelInputRef.current?.click()}
                  className="flex-1 rounded-lg border border-white/12 bg-white/6 hover:bg-white/12 px-2 py-1 text-[10px] font-semibold text-slate-200 transition cursor-pointer"
                  title="导入外部 .glb / .gltf 赛道关卡（也可直接拖拽到画面）"
                >
                  导入 GLB 关卡
                </button>
              </div>
            )}
            {levelError && (
              <div className="mt-1.5 rounded-lg border border-red-500/45 bg-red-950/70 px-2 py-1 text-[10px] text-red-200">
                {levelError}
              </div>
            )}

            {/* 3 Weather / Time Moods */}
            <div className="grid grid-cols-3 gap-1 mt-1.5">
              {WEATHER_MOODS.map((w) => {
                const active = w.id === weatherMood
                const Icon = w.id === 'day' ? Sun : w.id === 'sunset' ? Sunrise : CloudRain
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeather(w.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-orange-500/25 border border-orange-400/60 text-orange-200'
                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-transparent'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{w.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Engine Profiler & Quality Control Overlay (F3) */}
          {perfOpen && (
            <div className="carbon-panel border border-emerald-400/35 rounded-2xl p-3 shadow-2xl space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>引擎性能监视器 (F3)</span>
                  <span
                    className={`rounded border px-1 py-0.5 text-[8px] font-mono ${
                      gameWorld.isWorker
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-400/40 bg-slate-500/20 text-slate-300'
                    }`}
                  >
                    {gameWorld.isWorker ? 'SIM WORKER' : 'SIM MAIN'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onTogglePerf}
                  className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Rolling FPS Sparkline */}
              <div className="flex items-end gap-0.5 h-8 bg-slate-950/60 rounded-lg p-1 border border-white/8">
                {fpsHistory.map((val, idx) => {
                  const h = Math.max(12, Math.min(100, (val / 120) * 100))
                  const barColor =
                    val >= 80 ? 'bg-emerald-400' : val >= 50 ? 'bg-cyan-400' : 'bg-orange-400'
                  return (
                    <div
                      key={idx}
                      className={`flex-1 rounded-t-sm transition-all duration-150 ${barColor}`}
                      style={{ height: `${h}%` }}
                    />
                  )
                })}
              </div>

              {/* Core WebGL2 & Rapier CPU Metrics */}
              <div className="grid grid-cols-3 gap-1.5 font-mono">
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">FRAME</div>
                  <div className="text-xs font-bold text-emerald-300">{snap.frameTimeMs.toFixed(1)} ms</div>
                </div>
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">PHYSICS</div>
                  <div className="text-xs font-bold text-cyan-300">{snap.physicsMs.toFixed(2)} ms</div>
                </div>
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">CALLS</div>
                  <div className="text-xs font-bold text-sky-300">{snap.drawCalls}</div>
                </div>
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">TRIS</div>
                  <div className="text-xs font-bold text-amber-300">{formatTriangles(snap.triangles)}</div>
                </div>
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">GEOM</div>
                  <div className="text-xs font-bold text-slate-200">{snap.geometries}</div>
                </div>
                <div className="rounded-lg bg-white/5 px-2 py-1">
                  <div className="text-[9px] text-slate-400">TEX</div>
                  <div className="text-xs font-bold text-slate-200">{snap.textures}</div>
                </div>
              </div>

              {/* Quality Preset Switcher */}
              <div className="pt-1.5 border-t border-white/10">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                  <span>画质档位</span>
                  <span className="font-mono text-slate-300">{qualitySpec.desc}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {QUALITY_PRESETS.map((q) => {
                    const active = q.id === qualityId
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onSelectQuality(q.id)}
                        className={`rounded-lg py-1 text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-300'
                        }`}
                      >
                        {q.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Live Performance Telemetry & Drift Banner */}
        <div className="flex flex-col items-center gap-2 shrink-0">
          <div className="carbon-panel border border-white/12 rounded-2xl px-3.5 py-2 shadow-xl flex items-center gap-3 text-xs whitespace-nowrap">
            <div className="text-center shrink-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">0–100 km/h</div>
              <div className="telemetry-num font-bold text-cyan-300">
                {snap.launchState === 'running' && snap.lastZeroTo100 === null && snap.speedKmh < 100
                  ? `${snap.launchElapsedSec.toFixed(2)}s`
                  : snap.bestZeroTo100 !== null
                    ? `${snap.bestZeroTo100.toFixed(2)}s`
                    : snap.launchState === 'ready'
                      ? '弹射就绪'
                      : '--'}
              </div>
            </div>
            <div className="h-6 w-px bg-white/10 shrink-0" />
            <div className="text-center shrink-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">0–200 km/h</div>
              <div className="telemetry-num font-bold text-sky-300">
                {snap.bestZeroTo200 !== null ? `${snap.bestZeroTo200.toFixed(2)}s` : '--'}
              </div>
            </div>
            <div className="h-6 w-px bg-white/10 shrink-0" />
            <div className="text-center shrink-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">100–0 刹停</div>
              <div className="telemetry-num font-bold text-orange-300">
                {snap.brakeTestActive
                  ? '测距中...'
                  : snap.bestBrake100To0 !== null
                    ? `${snap.bestBrake100To0.toFixed(1)}m`
                    : '--'}
              </div>
            </div>
            <div className="h-6 w-px bg-white/10 hidden lg:block shrink-0" />
            <div className={`text-center shrink-0 ${raceEnabled ? 'hidden' : 'hidden lg:block'}`}>
              <div className="text-[9px] uppercase tracking-wider text-slate-400">最佳漂移</div>
              <div className="telemetry-num font-bold text-amber-300">
                {snap.bestDriftScore > 0 ? `${snap.bestDriftScore} PTS` : '--'}
              </div>
            </div>
          </div>

          {/* GP Race Strip: Laps, Sectors, Position & Ghost Toggle */}
          {raceEnabled && race && (
            <div className="pointer-events-auto carbon-panel border border-white/12 rounded-2xl px-2.5 py-1.5 shadow-xl flex flex-col gap-1 text-[10px] whitespace-nowrap max-w-[390px]">
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-orange-400/50 bg-orange-500/20 px-1.5 py-0.5 font-bold text-orange-200 flex items-center gap-1 shrink-0">
                  <Flag className="w-2.5 h-2.5" />
                  LAP {race.lap}/{race.totalLaps}
                </span>
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-[8px] uppercase text-slate-400">
                    {race.finished ? '完赛' : race.started ? '当前圈' : '未起跑'}
                  </span>
                  <span className="telemetry-num font-bold text-cyan-300">
                    {formatLapTime(race.started ? race.lapElapsedMs : 0)}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-[8px] uppercase text-slate-400">最佳</span>
                  <span className="telemetry-num font-bold text-emerald-300">
                    {formatLapTime(race.bestLapMs)}
                  </span>
                </div>
                <span className="telemetry-num font-bold text-orange-300 shrink-0">
                  P{snap.playerPosition}/{snap.totalRacers}
                </span>
                <button
                  type="button"
                  onClick={onToggleGhost}
                  className={`ml-auto rounded-md border px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0 ${
                    race.ghostEnabled
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                  title="开关最佳圈幽灵车回放"
                >
                  <Ghost className="w-2.5 h-2.5" />
                  <span>幽灵 {race.ghostEnabled ? 'ON' : 'OFF'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1">
                {[0, 1, 2].map((idx) => {
                  const split = race.sectorSplits[idx]
                  const best = race.bestSectors[idx]
                  const isActive =
                    race.started && !race.finished && race.currentSector === idx + 1
                  const value =
                    split !== null
                      ? formatSectorTime(split)
                      : isActive
                        ? formatSectorTime(race.sectorElapsedMs)
                        : '--'
                  const cls =
                    split !== null
                      ? best !== null && split <= best
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : isActive
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-white/10 bg-white/5 text-slate-500'
                  return (
                    <span
                      key={idx}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${cls}`}
                    >
                      S{idx + 1} {value}
                    </span>
                  )
                })}
                {race.lapInvalid && (
                  <span className="ml-auto rounded border border-red-400/60 bg-red-500/20 px-1.5 py-0.5 font-bold text-red-200 shrink-0">
                    本圈无效
                  </span>
                )}
                {race.finished && (
                  <span className="ml-auto rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 font-bold text-amber-200 shrink-0">
                    完赛
                  </span>
                )}
                {!race.started && !race.lapInvalid && (
                  <span className="ml-auto text-[9px] text-slate-500">驶过起跑线开始计时</span>
                )}
              </div>
            </div>
          )}

          {/* Live Drift Combo Popup */}
          {snap.drifting && snap.driftScoreCurrent > 15 && (
            <div className="rounded-2xl border border-orange-400/70 bg-slate-950/85 px-5 py-2 backdrop-blur-md shadow-[0_0_28px_rgba(249,115,22,0.45)] flex items-center gap-3 animate-pulse">
              <Flame className="w-5 h-5 text-orange-400" />
              <div>
                <div className="telemetry-num text-lg font-black text-orange-300 leading-none">
                  DRIFT +{snap.driftScoreCurrent}
                </div>
                <div className="text-[10px] font-mono text-amber-200/90 mt-0.5">
                  侧滑 {snap.driftAngleDeg}° · {snap.driftComboSec.toFixed(1)}s
                </div>
              </div>
            </div>
          )}

          {/* Airborne Badge */}
          {snap.airborne && (
            <div className="rounded-full border border-cyan-400/60 bg-cyan-500/20 px-4 py-1 text-xs font-bold tracking-widest text-cyan-200 backdrop-blur-md">
              AIRBORNE · 飞跃腾空
            </div>
          )}

          {/* Record / Telemetry Completion Banner */}
          {snap.bannerText && (
            <div className="rounded-2xl border border-cyan-400/60 bg-slate-950/90 px-5 py-2.5 backdrop-blur-md shadow-[0_0_30px_rgba(34,211,238,0.35)] flex items-center gap-3">
              <Trophy className="w-5 h-5 text-amber-400" />
              <div>
                <div className="telemetry-num text-sm font-black text-white">
                  {snap.bannerText}
                </div>
                {snap.bannerSub && (
                  <div className="text-[11px] text-cyan-300">{snap.bannerSub}</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Quick Utility & Mode Buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="carbon-panel border border-white/12 rounded-2xl p-1.5 shadow-xl flex flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              onClick={onToggleGarage}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                garageOpen ? 'bg-cyan-500 text-slate-950' : 'bg-white/6 hover:bg-white/12'
              }`}
              title="快速更换车型、车漆、轮毂、卡钳 (G)"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>车库改装</span>
            </button>
            <button
              type="button"
              onClick={onToggleHeadlights}
              className={`p-1.5 rounded-xl transition cursor-pointer ${
                headlightsOn || weatherMood === 'night'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'bg-white/6 hover:bg-white/12 text-slate-300'
              }`}
              title="开关水滴大灯 (L)"
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMuted}
              className={`p-1.5 rounded-xl transition cursor-pointer ${
                !muted
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'bg-white/6 hover:bg-white/12 text-slate-400'
              }`}
              title="电驱声浪与胎响开关 (V)"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onResetCar}
              className="p-1.5 rounded-xl bg-white/6 hover:bg-white/12 text-slate-200 transition cursor-pointer"
              title="重置车辆到起点 (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleHelp}
              className={`p-1.5 rounded-xl transition cursor-pointer ${
                helpOpen ? 'bg-orange-500 text-white' : 'bg-white/6 hover:bg-white/12 text-slate-200'
              }`}
              title="快捷键说明 (H)"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenShowroom}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/16 border border-white/15 flex items-center gap-1 transition cursor-pointer"
              title="切换到静态 3D / 4K 座舱展厅"
            >
              <Car className="w-3.5 h-3.5 text-orange-400" />
              <span>静态展厅</span>
            </button>
          </div>

          {/* Camera & Drive Mode Quick Strip */}
          <div className="carbon-panel border border-white/12 rounded-xl p-1 flex items-center gap-1 shadow-lg">
            <Camera className="w-3.5 h-3.5 text-cyan-400 ml-1.5 mr-0.5" />
            {DRIVE_CAMERAS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCamera(c.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  cameraId === c.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {c.short}
              </button>
            ))}
          </div>

          {/* GP Live Standings (AI + Player) */}
          {raceEnabled && snap.standings.length > 0 && (
            <div className="carbon-panel border border-white/12 rounded-xl p-2 w-56 shadow-xl">
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400 mb-1 px-1">
                <span className="flex items-center gap-1">
                  <Flag className="w-2.5 h-2.5 text-orange-400" />
                  实时排名 · GP 3 圈
                </span>
                <span className="font-mono">{snap.standings.length} CARS</span>
              </div>
              <div className="space-y-0.5">
                {snap.standings.map((entry) => (
                  <div
                    key={entry.name}
                    className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-[3px] text-[10px] ${
                      entry.isPlayer
                        ? 'bg-cyan-500/15 text-cyan-100 border border-cyan-400/30'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-bold w-3 text-right shrink-0">
                        {entry.position}
                      </span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="truncate font-semibold">
                        {entry.isPlayer ? '你 · SU7 Max' : entry.name}
                      </span>
                    </span>
                    <span className="font-mono text-[9px] text-slate-400 shrink-0">
                      {entry.gapText}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Garage Drawer */}
          {garageOpen && (
            <div className="pointer-events-auto fixed right-4 sm:right-5 top-[112px] z-40 carbon-panel border border-cyan-400/35 rounded-2xl p-3.5 w-80 max-w-[calc(100vw-2rem)] shadow-2xl space-y-3 max-h-[calc(100vh-14rem)] overflow-y-auto thin-scroll">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-bold text-cyan-300">实时车库改装（无需退出试驾）</span>
                <button
                  type="button"
                  onClick={onToggleGarage}
                  className="p-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1.5">车型版本</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SU7_GRADES.map((g) => (
                    <button
                      key={g.slug}
                      type="button"
                      onClick={() => handleSelectGrade(g.slug)}
                      className={`rounded-lg py-1.5 text-xs font-bold border transition cursor-pointer ${
                        carState.gradeSlug === g.slug
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      {g.shortName}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                  <span>双腔空气悬架（实时物理升降）</span>
                  <span className="font-mono text-cyan-300">
                    {SUSPENSION_SPECS.find((s) => s.id === carState.suspensionMode)?.heightBadge}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SUSPENSION_SPECS.map((s) => {
                    const active = carState.suspensionMode === s.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onPatchCar({ suspensionMode: s.id })}
                        className={`rounded-lg py-1.5 px-1.5 text-center border transition cursor-pointer ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-200'
                        }`}
                      >
                        <div className="text-xs font-bold">{s.label}</div>
                        <div className="text-[9px] text-slate-400 mt-0.5">{s.heightBadge}</div>
                      </button>
                    )
                  })}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {SUSPENSION_SPECS.find((s) => s.id === carState.suspensionMode)?.desc}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1.5">车身车漆</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {KIT_PAINTS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onPatchCar({ paintId: p.id, paintFinish: 'gloss' })}
                      className={`rounded-lg p-1.5 border flex flex-col items-center gap-1 transition cursor-pointer ${
                        carState.paintId === p.id
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/40"
                        style={{ backgroundColor: p.hex }}
                      />
                      <span className="text-[10px] truncate w-full text-center">{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1.5">3D 轮毂</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {KIT_WHEELS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onPatchCar({ wheelId: w.id })}
                      className={`rounded-lg p-1.5 text-left border transition cursor-pointer ${
                        carState.wheelId === w.id
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{w.name}</div>
                      <div className="text-[9px] text-slate-400">{w.size} · {w.tireLabel}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1.5">卡钳配色</div>
                <div className="flex flex-wrap gap-1.5">
                  {KIT_CALIPERS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        onPatchCar({
                          caliperId: c.id,
                          caliperStyle: c.id === 'silver' ? carState.caliperStyle : 'brembo',
                        })
                      }
                      className={`rounded-lg px-2 py-1 border text-[10px] flex items-center gap-1 cursor-pointer ${
                        carState.caliperId === c.id
                          ? 'border-orange-400 bg-orange-500/20'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Controls Legend */}
          {helpOpen && (
            <div className="pointer-events-auto fixed right-4 sm:right-5 top-[112px] z-40 carbon-panel border border-white/15 rounded-2xl p-3 w-64 shadow-2xl text-[11px] space-y-1.5">
              <div className="font-bold text-cyan-300 mb-1">键盘驾驶快捷键</div>
              <div className="flex justify-between"><span className="text-slate-400">油门 / 刹车倒车</span><span className="font-mono">W / S</span></div>
              <div className="flex justify-between"><span className="text-slate-400">左右转向</span><span className="font-mono">A / D</span></div>
              <div className="flex justify-between"><span className="text-slate-400">自由视角（松开回正）</span><span className="font-mono">↑ ↓ ← →</span></div>
              <div className="flex justify-between"><span className="text-slate-400">手刹甩尾漂移</span><span className="font-mono">Space</span></div>
              <div className="flex justify-between"><span className="text-slate-400">一键 Boost 超频</span><span className="font-mono">Shift</span></div>
              <div className="flex justify-between"><span className="text-slate-400">切换 4 种视角</span><span className="font-mono">C</span></div>
              <div className="flex justify-between"><span className="text-slate-400">切换驾驶模式</span><span className="font-mono">M</span></div>
              <div className="flex justify-between"><span className="text-slate-400">重置车辆位置</span><span className="font-mono">R</span></div>
              <div className="flex justify-between"><span className="text-slate-400">车灯 / 音效 / 车库</span><span className="font-mono">L / V / G</span></div>
              <div className="flex justify-between"><span className="text-slate-400">性能监视与画质</span><span className="font-mono">F3</span></div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM ROW */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Live 2D Canvas Minimap + Compact Controls Hint */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="carbon-panel border border-white/15 rounded-2xl p-2 shadow-2xl w-fit">
            <div className="flex items-center justify-between text-[10px] text-slate-300 px-1 mb-1">
              <span className="font-semibold flex items-center gap-1">
                <Compass className="w-3 h-3 text-cyan-400" />
                {customLevelName ? '自定义 GLB 关卡' : mapMeta.name}
              </span>
              <span className="text-[9px] text-slate-400">LIVE RADAR</span>
            </div>
            <canvas
              ref={minimapCanvasRef}
              width={168}
              height={136}
              className="rounded-xl border border-white/10 block"
            />
          </div>
          <div className="hidden md:flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/65 px-3 py-1 text-[10px] text-slate-300 backdrop-blur-md">
            <span className="font-mono text-cyan-300">WASD</span> 驾驶
            <span className="opacity-30">|</span>
            <span className="font-mono text-emerald-300">↑↓←→</span> 自由视角
            <span className="opacity-30">|</span>
            <span className="font-mono text-orange-300">Space</span> 漂移
            <span className="opacity-30">|</span>
            <span className="font-mono text-sky-300">Shift</span> Boost
            <span className="opacity-30">|</span>
            <span className="font-mono text-slate-200">C</span> 视角
            <span className="opacity-30">|</span>
            <span className="font-mono text-slate-200">M</span> 模式
            <span className="opacity-30">|</span>
            <span className="font-mono text-slate-200">R</span> 重置
          </div>
        </div>

        {/* Bottom-Right: Xiaomi SU7 Performance Cluster HUD + 2D G-Force Ball */}
        <div className="pointer-events-auto carbon-panel border border-white/15 rounded-2xl p-3.5 shadow-2xl w-[335px] sm:w-[370px]">
          {/* Drive Mode Selector */}
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/10">
            <div className="flex items-center gap-1">
              {DRIVE_MODES.map((m) => {
                const active = m.id === driveMode
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectDriveMode(m.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold tracking-wider transition cursor-pointer ${
                      active
                        ? m.id === 'sport-plus'
                          ? 'bg-orange-500 text-white shadow'
                          : 'bg-cyan-500 text-slate-950 shadow'
                        : 'bg-white/6 hover:bg-white/12 text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono">
              {snap.wingProgress > 0.25 && (
                <span className="rounded bg-orange-500/20 border border-orange-400/40 px-1.5 py-0.5 text-orange-300">
                  WING {snap.wingProgress > 0.8 ? '25°' : '12°'}
                </span>
              )}
              <span
                className={`rounded px-1.5 py-0.5 font-black ${
                  snap.gear === 'R'
                    ? 'bg-red-500/25 text-red-300'
                    : snap.gear === 'D'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-white/10 text-slate-300'
                }`}
              >
                {snap.gear}
              </span>
            </div>
          </div>

          {/* Active Surface & Grip State */}
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                SURFACE_SPECS[snap.surface].badgeCls
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: SURFACE_SPECS[snap.surface].accent }}
              />
              {SURFACE_SPECS[snap.surface].label}
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              抓地 {Math.round(snap.surfaceGrip * 100)}%
              {snap.surfaceRumble > 0.12 && (
                <span className="ml-1.5 text-orange-300">· 路肩震动</span>
              )}
            </span>
          </div>

          {/* Speedometer + G-Force Ball */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="telemetry-num text-5xl font-black tracking-tight leading-none"
                  style={{ color: snap.boostActive ? '#fb923c' : modeSpec.accent }}
                >
                  {String(snap.speedKmh).padStart(2, '0')}
                </span>
                <span className="text-xs font-semibold text-slate-400">km/h</span>
              </div>

              {/* Power / Regen Dual Bar */}
              <div className="mt-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="flex items-center gap-1 text-slate-300">
                    <Gauge className="w-3 h-3 text-cyan-400" />
                    {snap.regenKw > 0 ? (
                      <span className="text-emerald-400">动能回收 -{snap.regenKw} kW</span>
                    ) : (
                      <span>电驱输出 {snap.powerKw} kW</span>
                    )}
                  </span>
                  <span className="text-slate-400">{modeSpec.enLabel}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                  <div className="w-1/4 h-full flex justify-end border-r border-white/20">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${regenRatio * 100}%` }}
                    />
                  </div>
                  <div className="w-3/4 h-full">
                    <div
                      className={`h-full transition-all duration-75 ${
                        snap.boostActive
                          ? 'bg-gradient-to-r from-orange-500 to-amber-300'
                          : 'bg-gradient-to-r from-cyan-400 via-sky-400 to-orange-500'
                      }`}
                      style={{ width: `${powerRatio * 100}%` }}
                    />
                  </div>
                </div>

                {/* Boost Energy Bar */}
                <div className="flex items-center gap-2 pt-0.5">
                  <span
                    className={`text-[10px] font-mono font-bold flex items-center gap-0.5 ${
                      snap.boostActive ? 'text-orange-400' : 'text-cyan-300'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    BOOST
                  </span>
                  <div className="h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-75 ${
                        snap.boostActive
                          ? 'bg-orange-400 shadow-[0_0_10px_#fb923c]'
                          : 'bg-cyan-400'
                      }`}
                      style={{ width: `${Math.round(snap.boostCharge * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2D Live G-Force Meter */}
            <div className="flex flex-col items-center shrink-0">
              <div className="relative h-16 w-16 rounded-full border border-white/20 bg-slate-950/75 flex items-center justify-center">
                <div className="absolute inset-3 rounded-full border border-white/10" />
                <div className="absolute h-full w-px bg-white/10" />
                <div className="absolute w-full h-px bg-white/10" />
                <span
                  className="h-2.5 w-2.5 rounded-full bg-orange-400 shadow-[0_0_8px_#fb923c] transition-transform duration-75"
                  style={{ transform: `translate(${gDotX}px, ${gDotY}px)` }}
                />
              </div>
              <span className="telemetry-num text-[9px] font-mono text-slate-400 mt-1">
                {Math.hypot(snap.gLat, snap.gLon).toFixed(2)} G
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
