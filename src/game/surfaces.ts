import type { GameMapId } from './types'
import { getProvingGroundSurface } from './trackData'

export type SurfaceKind = 'asphalt' | 'curb' | 'gravel' | 'grass' | 'concrete'

export interface SurfaceSpec {
  id: SurfaceKind
  label: string
  shortLabel: string
  grip: number
  traction: number
  rollingDrag: number
  sideDamp: number
  rumble: number
  dust: number
  accent: string
  badgeCls: string
}

export const SURFACE_SPECS: Record<SurfaceKind, SurfaceSpec> = {
  asphalt: {
    id: 'asphalt',
    label: '赛用沥青',
    shortLabel: '沥青',
    grip: 1.0,
    traction: 1.0,
    rollingDrag: 0,
    sideDamp: 0,
    rumble: 0,
    dust: 0,
    accent: '#22d3ee',
    badgeCls: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  },
  concrete: {
    id: 'concrete',
    label: '维修区混凝土',
    shortLabel: '混凝土',
    grip: 1.03,
    traction: 1.0,
    rollingDrag: 0.008,
    sideDamp: 0,
    rumble: 0.04,
    dust: 0.04,
    accent: '#cbd5e1',
    badgeCls: 'border-slate-300/40 bg-slate-400/15 text-slate-100',
  },
  curb: {
    id: 'curb',
    label: 'FIA 路肩',
    shortLabel: '路肩',
    grip: 0.93,
    traction: 0.94,
    rollingDrag: 0.014,
    sideDamp: 0.05,
    rumble: 0.9,
    dust: 0.06,
    accent: '#fb923c',
    badgeCls: 'border-orange-400/50 bg-orange-500/20 text-orange-200',
  },
  grass: {
    id: 'grass',
    label: '草坪缓冲区',
    shortLabel: '草坪',
    grip: 0.68,
    traction: 0.78,
    rollingDrag: 0.16,
    sideDamp: 0.35,
    rumble: 0.12,
    dust: 0.55,
    accent: '#86efac',
    badgeCls: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  },
  gravel: {
    id: 'gravel',
    label: '砂石缓冲区',
    shortLabel: '砂石',
    grip: 0.5,
    traction: 0.58,
    rollingDrag: 0.4,
    sideDamp: 0.85,
    rumble: 0.28,
    dust: 1.0,
    accent: '#f59e0b',
    badgeCls: 'border-amber-400/60 bg-amber-500/25 text-amber-100',
  },
}

export interface SurfaceBoxZone {
  kind: SurfaceKind
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

const SURFACE_PRIORITY: Record<SurfaceKind, number> = {
  curb: 5,
  gravel: 4,
  concrete: 3,
  asphalt: 2,
  grass: 1,
}

export function resolveBoxSurface(
  zones: SurfaceBoxZone[],
  x: number,
  z: number,
): SurfaceKind | null {
  let best: SurfaceKind | null = null
  let bestPriority = 0
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i]
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      const priority = SURFACE_PRIORITY[zone.kind]
      if (priority > bestPriority) {
        bestPriority = priority
        best = zone.kind
      }
    }
  }
  return best
}

export function distToPolyline(
  x: number,
  z: number,
  points: Array<[number, number]>,
  closed = false,
): number {
  let minDistSq = Infinity
  const count = closed ? points.length : points.length - 1
  for (let i = 0; i < count; i++) {
    const [x0, z0] = points[i]
    const [x1, z1] = points[(i + 1) % points.length]
    const dx = x1 - x0
    const dz = z1 - z0
    const lenSq = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / lenSq))
    const px = x0 + dx * t
    const pz = z0 + dz * t
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz)
    if (dSq < minDistSq) minDistSq = dSq
  }
  return Math.sqrt(minDistSq)
}

const COASTAL_LOOP: Array<[number, number]> = [
  [260, 0],
  [275, -45],
  [240, -110],
  [0, -125],
  [-240, -110],
  [-275, -45],
  [-260, 0],
]

const CYBER_LOOP: Array<[number, number]> = [
  [-190, 0],
  [190, 0],
  [215, 35],
  [190, 125],
  [-190, 125],
  [-215, 35],
]

const CYBER_NORTH_LOOP: Array<[number, number]> = [
  [-190, 0],
  [-215, -60],
  [-160, -120],
  [160, -120],
  [215, -60],
  [190, 0],
]

export function getCoastalSurface(x: number, z: number): SurfaceKind {
  if (x >= -266 && x <= 266 && Math.abs(z) <= 11.5) return 'asphalt'
  if (distToPolyline(x, z, COASTAL_LOOP, false) <= 10) return 'asphalt'
  return 'grass'
}

export function getCyberSurface(x: number, z: number): SurfaceKind {
  if (distToPolyline(x, z, CYBER_LOOP, true) <= 12) return 'asphalt'
  if (distToPolyline(x, z, [ [0, -120], [0, 155] ], false) <= 11) return 'asphalt'
  if (distToPolyline(x, z, CYBER_NORTH_LOOP, false) <= 10) return 'asphalt'
  return 'concrete'
}

export function resolveSurfaceAt(
  mapId: GameMapId,
  x: number,
  z: number,
  customZones?: SurfaceBoxZone[],
): SurfaceKind {
  if (mapId === 'proving-ground') return getProvingGroundSurface(x, z)
  if (mapId === 'coastal-highway') return getCoastalSurface(x, z)
  if (mapId === 'cyber-city') return getCyberSurface(x, z)
  if (customZones && customZones.length > 0) {
    return resolveBoxSurface(customZones, x, z) ?? 'asphalt'
  }
  return 'grass'
}
