import type { SuspensionMode } from '../types/car'
import type { SurfaceKind } from './surfaces'

export type GameMapId = 'proving-ground' | 'coastal-highway' | 'cyber-city'
export type WeatherMood = 'day' | 'sunset' | 'night'
export type DriveMode = 'comfort' | 'sport' | 'sport-plus'
export type DriveCameraId = 'chase' | 'hood' | 'cockpit' | 'cinematic'
export type QualityPresetId = 'low' | 'medium' | 'high'

export interface QualityPresetSpec {
  id: QualityPresetId
  label: string
  desc: string
  dpr: [number, number]
  shadowMapSize: number
  bloom: boolean
  treeDensity: number
  rainCount: number
}

export const QUALITY_PRESETS: QualityPresetSpec[] = [
  {
    id: 'low',
    label: '流畅',
    desc: '1x DPR · 512 阴影 · 关闭 Bloom',
    dpr: [1, 1],
    shadowMapSize: 512,
    bloom: false,
    treeDensity: 0.45,
    rainCount: 100,
  },
  {
    id: 'medium',
    label: '均衡',
    desc: '1.35x DPR · 1024 阴影 · Bloom',
    dpr: [1, 1.35],
    shadowMapSize: 1024,
    bloom: true,
    treeDensity: 0.75,
    rainCount: 180,
  },
  {
    id: 'high',
    label: '极致',
    desc: '1.75x DPR · 1536 阴影 · 全特效',
    dpr: [1, 1.75],
    shadowMapSize: 1536,
    bloom: true,
    treeDensity: 1.0,
    rainCount: 240,
  },
]

export function getQualityPreset(id: QualityPresetId): QualityPresetSpec {
  return QUALITY_PRESETS.find((q) => q.id === id) ?? QUALITY_PRESETS[2]
}

const QUALITY_STORAGE_KEY = 'su7-driving-sim-quality-v1'

export function loadQualityPreset(): QualityPresetId {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY)
    if (raw === 'low' || raw === 'medium' || raw === 'high') return raw
  } catch {
    // ignore
  }
  return 'high'
}

export function saveQualityPreset(id: QualityPresetId): void {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, id)
  } catch {
    // ignore
  }
}

export interface DriveModeSpec {
  id: DriveMode
  label: string
  enLabel: string
  maxSpeedKmh: number
  engineForce: number
  maxPowerKw: number
  regenStrength: number
  accent: string
}

export const DRIVE_MODES: DriveModeSpec[] = [
  {
    id: 'comfort',
    label: '舒适',
    enLabel: 'COMFORT',
    maxSpeedKmh: 185,
    engineForce: 5600,
    maxPowerKw: 235,
    regenStrength: 1.0,
    accent: '#38bdf8',
  },
  {
    id: 'sport',
    label: '运动',
    enLabel: 'SPORT',
    maxSpeedKmh: 230,
    engineForce: 7900,
    maxPowerKw: 380,
    regenStrength: 1.35,
    accent: '#22d3ee',
  },
  {
    id: 'sport-plus',
    label: 'Sport+',
    enLabel: 'SPORT+',
    maxSpeedKmh: 268,
    engineForce: 10300,
    maxPowerKw: 495,
    regenStrength: 1.65,
    accent: '#f97316',
  },
]

export interface SuspensionSpec {
  id: SuspensionMode
  label: string
  heightBadge: string
  desc: string
  restLength: number
  stiffness: number
  compression: number
  relaxation: number
  maxTravel: number
  sideStiffness: number
  antiRollTorque: number
}

export const SUSPENSION_SPECS: SuspensionSpec[] = [
  {
    id: 'comfort',
    label: '舒适',
    heightBadge: '+28mm',
    desc: '高离地 · 柔韧滤振（与展厅一致）',
    restLength: 0.2247,
    stiffness: 42,
    compression: 4.6,
    relaxation: 5.6,
    maxTravel: 0.24,
    sideStiffness: 1.02,
    antiRollTorque: 4800,
  },
  {
    id: 'sport',
    label: '运动',
    heightBadge: '标准',
    desc: '原厂标准姿态 · 均衡支撑',
    restLength: 0.1806,
    stiffness: 58,
    compression: 6.4,
    relaxation: 7.6,
    maxTravel: 0.2,
    sideStiffness: 1.15,
    antiRollTorque: 6600,
  },
  {
    id: 'track',
    label: '赛道',
    heightBadge: '-28mm',
    desc: '低趴硬悬 · 极速贴地（与展厅一致）',
    restLength: 0.139,
    stiffness: 86,
    compression: 9.2,
    relaxation: 10.6,
    maxTravel: 0.16,
    sideStiffness: 1.32,
    antiRollTorque: 9800,
  },
]

export function getSuspensionSpec(mode: SuspensionMode): SuspensionSpec {
  return SUSPENSION_SPECS.find((s) => s.id === mode) ?? SUSPENSION_SPECS[1]
}

export const DRIVE_CAMERAS: Array<{ id: DriveCameraId; label: string; short: string }> = [
  { id: 'chase', label: '第三人称追尾', short: '追尾' },
  { id: 'hood', label: '引擎盖视角', short: '机盖' },
  { id: 'cockpit', label: '第一人称座舱', short: '座舱' },
  { id: 'cinematic', label: '电影漂移侧追', short: '电影' },
]

export const WEATHER_MOODS: Array<{
  id: WeatherMood
  label: string
  desc: string
  accent: string
}> = [
  { id: 'day', label: '晴空正午', desc: '通透自然日光', accent: '#38bdf8' },
  { id: 'sunset', label: '黄金日落', desc: '暖橙霞光长影', accent: '#fb923c' },
  { id: 'night', label: '霓虹雨夜', desc: '湿滑反光 · 车灯穿透', accent: '#c084fc' },
]

export interface InputControlsState {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  handbrake: boolean
  boost: boolean
  lookLeft: boolean
  lookRight: boolean
  lookUp: boolean
  lookDown: boolean
}

export interface WheelContactSample {
  inContact: boolean
  x: number
  y: number
  z: number
  slip: number
}

export interface PerformanceRecords {
  bestZeroTo100: number | null
  bestZeroTo200: number | null
  bestBrake100To0: number | null
  bestDriftScore: number
}

export interface LiveTelemetry {
  speedKmh: number
  signedSpeedMs: number
  gear: 'P' | 'D' | 'R'
  powerKw: number
  regenKw: number
  boostCharge: number
  boostActive: boolean
  steeringRad: number
  gLat: number
  gLon: number
  wingProgress: number
  braking: boolean
  handbraking: boolean
  drifting: boolean
  driftAngleDeg: number
  driftScoreCurrent: number
  driftComboSec: number
  posX: number
  posY: number
  posZ: number
  headingRad: number
  airborne: boolean
  wheelContacts: [
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
    WheelContactSample,
  ]
  // Live performance tester
  launchState: 'idle' | 'ready' | 'running' | 'done'
  launchElapsedSec: number
  lastZeroTo100: number | null
  lastZeroTo200: number | null
  brakeTestActive: boolean
  lastBrake100To0: number | null
  records: PerformanceRecords
  bannerText: string | null
  bannerSub: string | null
  bannerUntilMs: number
  surface: SurfaceKind
  surfaceGrip: number
  surfaceRumble: number
  dustIntensity: number
  fps: number
  frameTimeMs: number
  physicsMs: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
}

const RECORDS_STORAGE_KEY = 'su7-driving-sim-records-v1'

export function loadRecords(): PerformanceRecords {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY)
    if (!raw) {
      return {
        bestZeroTo100: null,
        bestZeroTo200: null,
        bestBrake100To0: null,
        bestDriftScore: 0,
      }
    }
    const parsed = JSON.parse(raw) as Partial<PerformanceRecords>
    return {
      bestZeroTo100: typeof parsed.bestZeroTo100 === 'number' ? parsed.bestZeroTo100 : null,
      bestZeroTo200: typeof parsed.bestZeroTo200 === 'number' ? parsed.bestZeroTo200 : null,
      bestBrake100To0:
        typeof parsed.bestBrake100To0 === 'number' ? parsed.bestBrake100To0 : null,
      bestDriftScore: typeof parsed.bestDriftScore === 'number' ? parsed.bestDriftScore : 0,
    }
  } catch {
    return {
      bestZeroTo100: null,
      bestZeroTo200: null,
      bestBrake100To0: null,
      bestDriftScore: 0,
    }
  }
}

export function saveRecords(records: PerformanceRecords): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records))
  } catch {
    // ignore storage quota errors
  }
}

export function createInitialTelemetry(): LiveTelemetry {
  const emptyContact = (): WheelContactSample => ({
    inContact: false,
    x: 0,
    y: 0,
    z: 0,
    slip: 0,
  })
  return {
    speedKmh: 0,
    signedSpeedMs: 0,
    gear: 'P',
    powerKw: 0,
    regenKw: 0,
    boostCharge: 1,
    boostActive: false,
    steeringRad: 0,
    gLat: 0,
    gLon: 0,
    wingProgress: 0,
    braking: false,
    handbraking: false,
    drifting: false,
    driftAngleDeg: 0,
    driftScoreCurrent: 0,
    driftComboSec: 0,
    posX: 0,
    posY: 0,
    posZ: 0,
    headingRad: 0,
    airborne: false,
    wheelContacts: [emptyContact(), emptyContact(), emptyContact(), emptyContact()],
    launchState: 'ready',
    launchElapsedSec: 0,
    lastZeroTo100: null,
    lastZeroTo200: null,
    brakeTestActive: false,
    lastBrake100To0: null,
    records: loadRecords(),
    bannerText: null,
    bannerSub: null,
    bannerUntilMs: 0,
    surface: 'asphalt',
    surfaceGrip: 1,
    surfaceRumble: 0,
    dustIntensity: 0,
    fps: 60,
    frameTimeMs: 16.6,
    physicsMs: 0.8,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
  }
}
