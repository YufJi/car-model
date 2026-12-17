import type { SurfaceKind } from './surfaces'

export const GP_ROAD_HALF_WIDTH = 9.5
export const GP_CURB_WIDTH = 1.35
export const GP_RUNOFF_WIDTH = 6.8
export const GP_SHOULDER_EXTRA = 9.5

export interface GpTrackSample {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  rx: number
  rz: number
  curvature: number
  curb: boolean
  gravelSide: 'left' | 'right' | null
  s: number
}

interface CornerDef {
  x: number
  z: number
  r: number
}

// Clockwise GP circuit: 372m main straight, fast T1/T2, high-speed S-bend,
// 262m crested back straight and a tight double-apex West final corner.
const CORNERS: CornerDef[] = [
  { x: 232, z: 0, r: 46 },
  { x: 232, z: 106, r: 40 },
  { x: 148, z: 106, r: 78 },
  { x: 86, z: 122, r: 78 },
  { x: -230, z: 122, r: 44 },
  { x: -230, z: 0, r: 44 },
]

export type PathPart =
  | {
      type: 'line'
      len: number
      k: number
      x0: number
      z0: number
      x1: number
      z1: number
    }
  | {
      type: 'arc'
      len: number
      k: number
      cx: number
      cz: number
      R: number
      a0: number
      delta: number
    }

function normalize2D(x: number, z: number): [number, number] {
  const len = Math.hypot(x, z) || 1
  return [x / len, z / len]
}

function buildPathParts(): PathPart[] {
  const count = CORNERS.length
  const arcs: PathPart[] = []
  const straights: PathPart[] = []

  for (let i = 0; i < count; i++) {
    const p = CORNERS[i]
    const prev = CORNERS[(i - 1 + count) % count]
    const next = CORNERS[(i + 1) % count]

    const [u1x, u1z] = normalize2D(p.x - prev.x, p.z - prev.z)
    const [u2x, u2z] = normalize2D(next.x - p.x, next.z - p.z)
    const cross = u1x * u2z - u1z * u2x
    const dot = u1x * u2x + u1z * u2z
    const theta = Math.atan2(Math.abs(cross), dot)
    const d = p.r * Math.tan(theta / 2)
    const ax = p.x - u1x * d
    const az = p.z - u1z * d
    const bx = p.x + u2x * d
    const bz = p.z + u2z * d
    const sign = Math.sign(cross) || 1
    const cx = ax + -u1z * p.r * sign
    const cz = az + u1x * p.r * sign

    let a0 = Math.atan2(az - cz, ax - cx)
    let a1 = Math.atan2(bz - cz, bx - cx)
    let delta = a1 - a0
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    if (sign > 0 && delta < 0) delta += Math.PI * 2
    if (sign < 0 && delta > 0) delta -= Math.PI * 2

    arcs.push({
      type: 'arc',
      len: Math.abs(delta) * p.r,
      k: sign / p.r,
      cx,
      cz,
      R: p.r,
      a0,
      delta,
    })

    // Next corner arc entry point
    const pn = next
    const pnn = CORNERS[(i + 2) % count]
    const [v1x, v1z] = normalize2D(pn.x - p.x, pn.z - p.z)
    const [v2x, v2z] = normalize2D(pnn.x - pn.x, pnn.z - pn.z)
    const cn = v1x * v2z - v1z * v2x
    const thn = Math.atan2(Math.abs(cn), v1x * v2x + v1z * v2z)
    const dn = pn.r * Math.tan(thn / 2)
    const nax = pn.x - v1x * dn
    const naz = pn.z - v1z * dn

    const length = Math.hypot(nax - bx, naz - bz)
    straights.push({
      type: 'line',
      len: length,
      k: 0,
      x0: bx,
      z0: bz,
      x1: nax,
      z1: naz,
    })
  }

  // straights[5] is the 372m main start/finish straight from the final corner onto T1.
  return [
    straights[count - 1],
    arcs[0],
    straights[0],
    arcs[1],
    straights[1],
    arcs[2],
    straights[2],
    arcs[3],
    straights[3],
    arcs[4],
    straights[4],
    arcs[5],
  ]
}

const ELEVATION_CONTROLS: Array<[number, number]> = [
  [0, 0],
  [0.34, 0],
  [0.42, 0.35],
  [0.5, 1.0],
  [0.56, 1.7],
  [0.63, 2.7],
  [0.71, 3.65],
  [0.76, 4.0],
  [0.8, 3.4],
  [0.85, 1.9],
  [0.91, 0.75],
  [0.96, 0.15],
  [1, 0],
]

function elevationAtFraction(f: number): number {
  const controls = ELEVATION_CONTROLS
  const clamped = Math.max(0, Math.min(1, f))
  let idx = 0
  for (let i = 0; i < controls.length - 1; i++) {
    if (clamped >= controls[i][0] && clamped <= controls[i + 1][0]) {
      idx = i
      break
    }
  }
  const c0 = controls[Math.max(0, idx - 1)]
  const c1 = controls[idx]
  const c2 = controls[Math.min(controls.length - 1, idx + 1)]
  const c3 = controls[Math.min(controls.length - 1, idx + 2)]
  const span = c2[0] - c1[0] || 1
  const t = (clamped - c1[0]) / span
  const t2 = t * t
  const t3 = t2 * t
  const y =
    0.5 *
    (2 * c1[1] +
      (-c0[1] + c2[1]) * t +
      (2 * c0[1] - 5 * c1[1] + 4 * c2[1] - c3[1]) * t2 +
      (-c0[1] + 3 * c1[1] - 3 * c2[1] + c3[1]) * t3)
  return Math.max(0, y)
}

function buildTrackSamples() {
  const rawParts = buildPathParts()
  const parts: Array<PathPart & { s0: number; s1: number }> = []
  let cursor = 0
  for (const part of rawParts) {
    parts.push({ ...part, s0: cursor, s1: cursor + part.len })
    cursor += part.len
  }
  const total = cursor
  const sampleCount = Math.max(160, Math.round(total / 2.5))
  const samples: GpTrackSample[] = []

  for (let i = 0; i < sampleCount; i++) {
    const s = (i / sampleCount) * total
    let part = parts[parts.length - 1]
    for (let p = 0; p < parts.length; p++) {
      if (s >= parts[p].s0 && s < parts[p].s1) {
        part = parts[p]
        break
      }
    }
    const u = Math.max(0, Math.min(1, (s - part.s0) / (part.len || 1)))
    let x = 0
    let z = 0
    let tx = 1
    let tz = 0
    if (part.type === 'line') {
      x = part.x0 + (part.x1 - part.x0) * u
      z = part.z0 + (part.z1 - part.z0) * u
      tx = (part.x1 - part.x0) / (part.len || 1)
      tz = (part.z1 - part.z0) / (part.len || 1)
    } else {
      const a = part.a0 + part.delta * u
      x = part.cx + Math.cos(a) * part.R
      z = part.cz + Math.sin(a) * part.R
      const sign = Math.sign(part.delta) || 1
      tx = -Math.sin(a) * sign
      tz = Math.cos(a) * sign
    }
    const rightX = -tz
    const rightZ = tx
    const y = elevationAtFraction(s / total)
    const k = part.k
    samples.push({
      x,
      y,
      z,
      tx,
      tz,
      rx: rightX,
      rz: rightZ,
      curvature: k,
      curb: Math.abs(k) > 0.008,
      gravelSide: k > 0.011 ? 'left' : k < -0.011 ? 'right' : null,
      s,
    })
  }

  return { samples, total, parts }
}

const trackData = buildTrackSamples()
export const GP_TRACK_SAMPLES = trackData.samples
export const GP_TRACK_LENGTH = trackData.total
export const GP_TRACK_PARTS = trackData.parts
export const GP_TRACK_MINIMAP_POINTS: Array<[number, number]> = (() => {
  const pts: Array<[number, number]> = []
  for (let i = 0; i < GP_TRACK_SAMPLES.length; i += 6) {
    pts.push([GP_TRACK_SAMPLES[i].x, GP_TRACK_SAMPLES[i].z])
  }
  pts.push([GP_TRACK_SAMPLES[0].x, GP_TRACK_SAMPLES[0].z])
  return pts
})()

export interface GpTrackHit {
  dist: number
  lat: number
  s: number
  index: number
  sample: GpTrackSample
}

export const GP_START_FINISH_S: number = (() => {
  for (let i = 1; i < GP_TRACK_SAMPLES.length; i++) {
    const s = GP_TRACK_SAMPLES[i]
    if (s.x >= -142 && Math.abs(s.z) < 1.2) return s.s
  }
  return 44
})()

// Lap-relative checkpoint distances: SF (0), T2/S-bend entry (~490m),
// crest back-straight exit (~865m), and back to SF (track length).
export const GP_LAP_CHECKPOINTS: [number, number, number, number] = [
  0,
  490,
  865,
  GP_TRACK_LENGTH,
]

export function nearestGpTrackPoint(x: number, z: number): GpTrackHit {
  const samples = GP_TRACK_SAMPLES
  const count = samples.length
  let bestDistSq = Infinity
  let bestIndex = 0
  let bestLat = 0
  let bestS = 0

  for (let i = 0; i < count; i++) {
    const a = samples[i]
    const b = samples[(i + 1) % count]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const lenSq = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq))
    const px = a.x + dx * t
    const pz = a.z + dz * t
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz)
    if (dSq < bestDistSq) {
      bestDistSq = dSq
      bestIndex = i
      bestLat = (x - px) * a.rx + (z - pz) * a.rz
      bestS = (a.s + t * Math.sqrt(lenSq)) % GP_TRACK_LENGTH
    }
  }
  return {
    dist: Math.sqrt(bestDistSq),
    lat: bestLat,
    s: bestS,
    index: bestIndex,
    sample: samples[bestIndex],
  }
}

export interface GpTrackSampleAt {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  rx: number
  rz: number
  curvature: number
  s: number
}

export function sampleGpTrackAt(distance: number, lateralOffset = 0): GpTrackSampleAt {
  const total = GP_TRACK_LENGTH
  const count = GP_TRACK_SAMPLES.length
  let s = distance % total
  if (s < 0) s += total
  const pos = (s / total) * count
  const i0 = Math.floor(pos) % count
  const i1 = (i0 + 1) % count
  const t = pos - Math.floor(pos)
  const a = GP_TRACK_SAMPLES[i0]
  const b = GP_TRACK_SAMPLES[i1]
  const tx0 = a.tx + (b.tx - a.tx) * t
  const tz0 = a.tz + (b.tz - a.tz) * t
  const tLen = Math.hypot(tx0, tz0) || 1
  const tx = tx0 / tLen
  const tz = tz0 / tLen
  const rx = -tz
  const rz = tx
  const x = a.x + (b.x - a.x) * t + rx * lateralOffset
  const y = a.y + (b.y - a.y) * t
  const z = a.z + (b.z - a.z) * t + rz * lateralOffset
  return {
    x,
    y,
    z,
    tx,
    tz,
    rx,
    rz,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
    s,
  }
}

// Precomputed racing line lateral offset (inside apexes), smoothed for AI & ghost pathing
export const GP_RACING_OFFSETS: Float32Array = (() => {
  const n = GP_TRACK_SAMPLES.length
  let arr = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const k = GP_TRACK_SAMPLES[i].curvature
    arr[i] = Math.max(-3.4, Math.min(3.4, k * 150))
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let o = -4; o <= 4; o++) {
        sum += arr[(i + o + n) % n]
      }
      next[i] = sum / 9
    }
    arr = next
  }
  return arr
})()

export function getProvingGroundSurface(x: number, z: number): SurfaceKind {
  // Infield facility pads and access lanes (all flat at y = 0)
  if (x >= -188 && x <= 188 && Math.abs(z) <= 10.8) return 'asphalt'
  if (x >= -150 && x <= 132 && z >= 12 && z <= 27.2) return 'asphalt'
  if ((x >= -150 && x <= -112 && z >= 9.5 && z <= 19) || (x >= 96 && x <= 132 && z >= 9.5 && z <= 19)) {
    return 'asphalt'
  }
  if (x >= -92 && x <= 74 && z >= 27 && z <= 41.5) return 'concrete'
  if (Math.hypot(x + 68, z + 68) <= 39) return 'asphalt'
  if (x >= -76 && x <= -60 && z >= -33 && z <= -7) return 'asphalt'
  if (x >= -70 && x <= 130 && z >= 58 && z <= 86) return 'asphalt'
  if (x >= 22 && x <= 38 && z >= 27 && z <= 58) return 'asphalt'
  if (x >= 42 && x <= 155 && z >= -88 && z <= -60) return 'concrete'
  if (x >= 92 && x <= 104 && z >= -60 && z <= -9) return 'asphalt'

  const hit = nearestGpTrackPoint(x, z)
  if (hit.dist <= GP_ROAD_HALF_WIDTH) return 'asphalt'
  if (hit.sample.curb && hit.dist <= GP_ROAD_HALF_WIDTH + GP_CURB_WIDTH) {
    return 'curb'
  }
  if (hit.sample.gravelSide === 'left') {
    if (
      hit.lat < -(GP_ROAD_HALF_WIDTH + GP_CURB_WIDTH) &&
      hit.lat >= -(GP_ROAD_HALF_WIDTH + GP_CURB_WIDTH + GP_RUNOFF_WIDTH)
    ) {
      return 'gravel'
    }
  } else if (hit.sample.gravelSide === 'right') {
    if (
      hit.lat > GP_ROAD_HALF_WIDTH + GP_CURB_WIDTH &&
      hit.lat <= GP_ROAD_HALF_WIDTH + GP_CURB_WIDTH + GP_RUNOFF_WIDTH
    ) {
      return 'gravel'
    }
  }
  return 'grass'
}
