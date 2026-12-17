import * as THREE from 'three'
import {
  GP_CURB_WIDTH,
  GP_ROAD_HALF_WIDTH,
  GP_RUNOFF_WIDTH,
  GP_SHOULDER_EXTRA,
  GP_TRACK_LENGTH,
  GP_TRACK_PARTS,
  GP_TRACK_SAMPLES,
  type GpTrackSample,
} from './trackData'

export interface GpBarrierPlacement {
  position: [number, number, number]
  rotationY: number
  scale: [number, number, number]
}

export interface GpTireWallPlacement {
  x: number
  z: number
  y: number
  rotationY: number
  columns: number
  rows: number
  striped: boolean
}

export interface GpTrackSceneData {
  roadGeo: THREE.BufferGeometry
  curbGeo: THREE.BufferGeometry
  gravelGeo: THREE.BufferGeometry
  shoulderGeo: THREE.BufferGeometry
  lineGeo: THREE.BufferGeometry
  colliderVertices: Float32Array
  colliderIndices: Uint32Array
  barriers: GpBarrierPlacement[]
  tireWalls: GpTireWallPlacement[]
}

let cachedGpSceneData: GpTrackSceneData | null = null

export function getGpCircuitSceneData(): GpTrackSceneData {
  if (!cachedGpSceneData) cachedGpSceneData = buildGpCircuitSceneData()
  return cachedGpSceneData
}

function buildProfileRibbon(
  sampleList: GpTrackSample[],
  offsets: number[],
  heights: number[],
  vCoords: number[],
  uScale: number,
  heightScale?: (index: number) => number,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const acrossCount = offsets.length

  for (let i = 0; i < sampleList.length; i++) {
    const sample = sampleList[i]
    const scale = heightScale ? heightScale(i) : 1
    for (let k = 0; k < acrossCount; k++) {
      const offset = offsets[k]
      const x = sample.x + sample.rx * offset
      const z = sample.z + sample.rz * offset
      const y = Math.max(0.015, sample.y + heights[k] * scale)
      positions.push(x, y, z)
      uvs.push(sample.s / uScale, vCoords[k])
    }
    if (i < sampleList.length - 1) {
      for (let k = 0; k < acrossCount - 1; k++) {
        const a = i * acrossCount + k
        const b = a + 1
        const c = a + acrossCount
        const d = c + 1
        indices.push(a, b, c, b, d, c)
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function appendGeometryToCollider(
  geo: THREE.BufferGeometry,
  allVerts: number[],
  allIndices: number[],
): void {
  const posAttr = geo.getAttribute('position')
  const idxAttr = geo.getIndex()
  if (!posAttr || !idxAttr) return
  const base = allVerts.length / 3
  for (let i = 0; i < posAttr.count; i++) {
    allVerts.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i))
  }
  for (let i = 0; i < idxAttr.count; i++) {
    allIndices.push(base + idxAttr.getX(i))
  }
}

function collectRuns(
  samples: GpTrackSample[],
  predicate: (sample: GpTrackSample) => boolean,
): Array<{ start: number; end: number }> {
  const runs: Array<{ start: number; end: number }> = []
  let runStart = -1
  for (let i = 0; i < samples.length; i++) {
    if (predicate(samples[i])) {
      if (runStart === -1) runStart = i
    } else if (runStart !== -1) {
      runs.push({ start: runStart, end: i - 1 })
      runStart = -1
    }
  }
  if (runStart !== -1) {
    runs.push({ start: runStart, end: samples.length - 1 })
  }
  return runs
}

function extractRunSamples(samples: GpTrackSample[], start: number, end: number): GpTrackSample[] {
  const list: GpTrackSample[] = []
  for (let i = start; i <= end; i++) list.push(samples[i])
  // include one boundary sample on each side so the ribbon closes cleanly against the road
  const prev = samples[(start - 1 + samples.length) % samples.length]
  const next = samples[(end + 1) % samples.length]
  list.unshift(prev)
  list.push(next)
  return list
}

export function buildGpCircuitSceneData(): GpTrackSceneData {
  const samples = GP_TRACK_SAMPLES
  const halfW = GP_ROAD_HALF_WIDTH
  const curbW = GP_CURB_WIDTH
  const runoffW = GP_RUNOFF_WIDTH

  // 1. Road surface with subtle crown
  const roadGeo = buildProfileRibbon(
    samples,
    [-halfW, 0, halfW],
    [0.03, 0.065, 0.03],
    [0, 1, 2],
    22,
  )

  // 2. Continuous grass embankment / shoulder ribbons on both sides
  const buildShoulder = (side: 1 | -1): THREE.BufferGeometry => {
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]
      const hasGravel = side < 0 ? s.gravelSide === 'left' : s.gravelSide === 'right'
      const edgeOffset = side * halfW
      const midOffset =
        side * (halfW + (hasGravel ? curbW + runoffW : s.curb ? curbW : 1.6))
      const outerOffset = midOffset + side * (hasGravel ? GP_SHOULDER_EXTRA : GP_SHOULDER_EXTRA + 1.5)
      const innerY = s.y + 0.022
      const midY = hasGravel ? Math.max(0.025, s.y - 0.08) : innerY
      const pts: Array<[number, number]> =
        side < 0
          ? [
              [outerOffset, 0.02],
              [midOffset, midY],
              [edgeOffset, innerY],
            ]
          : [
              [edgeOffset, innerY],
              [midOffset, midY],
              [outerOffset, 0.02],
            ]
      for (let k = 0; k < 3; k++) {
        const [offset, y] = pts[k]
        positions.push(s.x + s.rx * offset, Math.max(0.018, y), s.z + s.rz * offset)
        uvs.push(s.s / 16, k * 0.75)
      }
      if (i < samples.length - 1) {
        for (let k = 0; k < 2; k++) {
          const a = i * 3 + k
          const b = a + 1
          const c = a + 3
          const d = c + 1
          indices.push(a, b, c, b, d, c)
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }

  const shoulderLeftGeo = buildShoulder(-1)
  const shoulderRightGeo = buildShoulder(1)

  // 3. Gravel runoff strips on the outside of corners
  const gravelGeos: THREE.BufferGeometry[] = []
  const addGravelSide = (side: 1 | -1) => {
    const predicate = (s: GpTrackSample) =>
      side < 0 ? s.gravelSide === 'left' : s.gravelSide === 'right'
    const runs = collectRuns(samples, predicate)
    for (const run of runs) {
      const runSamples = extractRunSamples(samples, run.start, run.end)
      const inner = side * (halfW + curbW)
      const outer = side * (halfW + curbW + runoffW)
      const offsets = side < 0 ? [outer, inner] : [inner, outer]
      const geo = buildProfileRibbon(
        runSamples,
        offsets,
        [0.006, 0.012],
        [0, 1],
        11,
      )
      gravelGeos.push(geo)
    }
  }
  addGravelSide(-1)
  addGravelSide(1)
  const gravelGeo = mergeGeometries(gravelGeos)

  // 4. Raised beveled FIA curbs (both sides) at corners with tapered ends
  const curbGeos: THREE.BufferGeometry[] = []
  const curbRuns = collectRuns(samples, (s) => s.curb)
  for (const run of curbRuns) {
    const runSamples = extractRunSamples(samples, run.start, run.end)
    const runLen = runSamples.length
    for (const side of [-1, 1] as const) {
      const offsets =
        side < 0
          ? [-(halfW + curbW), -(halfW + curbW * 0.55), -(halfW + 0.02), -(halfW - 0.02)]
          : [halfW - 0.02, halfW + 0.02, halfW + curbW * 0.55, halfW + curbW]
      const heights = [0.012, 0.078, 0.078, 0.03]
      const geo = buildProfileRibbon(
        runSamples,
        offsets,
        heights,
        [0, 0.33, 0.67, 1],
        2.6,
        (i) => {
          const edgeIndex = Math.min(i, runLen - 1 - i)
          return Math.max(0.15, Math.min(1, edgeIndex / 2))
        },
      )
      curbGeos.push(geo)
    }
  }
  const curbGeo = mergeGeometries(curbGeos)

  // 5. Crisp white track-limit lines following elevation
  const lineGeos: THREE.BufferGeometry[] = []
  for (const side of [-1, 1] as const) {
    const inner = side * (halfW - 0.36)
    const outer = side * (halfW - 0.16)
    const offsets = side < 0 ? [outer, inner] : [inner, outer]
    lineGeos.push(
      buildProfileRibbon(samples, offsets, [0.048, 0.048], [0, 1], 14),
    )
  }
  const lineGeo = mergeGeometries(lineGeos)

  // 6. Combined Trimesh collider (road + shoulders + gravel)
  const allVerts: number[] = []
  const allIndices: number[] = []
  appendGeometryToCollider(roadGeo, allVerts, allIndices)
  appendGeometryToCollider(shoulderLeftGeo, allVerts, allIndices)
  appendGeometryToCollider(shoulderRightGeo, allVerts, allIndices)
  for (const g of gravelGeos) appendGeometryToCollider(g, allVerts, allIndices)

  // 7. Auto-generated FIA tire walls at the apex of every tight 90-degree corner (R <= 48m)
  const tireWalls: GpTireWallPlacement[] = []
  const tireWallS: number[] = []
  const partsWithOffset = GP_TRACK_PARTS
  let partS = 0
  for (const part of partsWithOffset) {
    if (part.type === 'arc' && part.R <= 48) {
      const mid = part.a0 + part.delta * 0.5
      const sign = Math.sign(part.delta) || 1
      const px = part.cx + Math.cos(mid) * part.R
      const pz = part.cz + Math.sin(mid) * part.R
      const tx = -Math.sin(mid) * sign
      const tz = Math.cos(mid) * sign
      const wallOffset = halfW + curbW + runoffW + 0.9
      const wx = px + Math.cos(mid) * wallOffset
      const wz = pz + Math.sin(mid) * wallOffset
      const midS = partS + part.len * 0.5
      const idx = Math.min(
        samples.length - 1,
        Math.max(0, Math.round((midS / GP_TRACK_LENGTH) * samples.length)),
      )
      tireWallS.push(midS)
      tireWalls.push({
        x: wx,
        z: wz,
        y: Math.max(0.02, samples[idx].y - 0.12),
        rotationY: Math.atan2(-tz, tx),
        columns: 9,
        rows: 3,
        striped: true,
      })
    }
    partS += part.len
  }

  // 8. Auto-generated CC0 concrete barriers along corner outside edges (skipping tire-wall apexes)
  const barriers: GpBarrierPlacement[] = []
  let sinceLastBarrier = 0
  const barrierOffset = halfW + curbW + runoffW + 2.2
  const nearTireWall = (s: number): boolean => {
    for (let i = 0; i < tireWallS.length; i++) {
      let d = Math.abs(s - tireWallS[i])
      if (d > GP_TRACK_LENGTH * 0.5) d = GP_TRACK_LENGTH - d
      if (d < 6.5) return true
    }
    return false
  }
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]
    const prev = samples[(i - 1 + samples.length) % samples.length]
    const segLen = Math.hypot(s.x - prev.x, s.z - prev.z)
    if (s.gravelSide) {
      sinceLastBarrier += segLen
      if (sinceLastBarrier >= 4.0) {
        sinceLastBarrier = 0
        if (nearTireWall(s.s)) continue
        const sideSign = s.gravelSide === 'left' ? -1 : 1
        const bx = s.x + s.rx * sideSign * barrierOffset
        const bz = s.z + s.rz * sideSign * barrierOffset
        barriers.push({
          position: [bx, Math.max(0.01, s.y - 0.18), bz],
          rotationY: Math.atan2(-s.tz, s.tx),
          scale: [2.55, 1.04, 1.45],
        })
      }
    } else {
      sinceLastBarrier = 0
    }
  }

  return {
    roadGeo,
    curbGeo,
    gravelGeo,
    shoulderGeo: mergeGeometries([shoulderLeftGeo, shoulderRightGeo]),
    lineGeo,
    colliderVertices: new Float32Array(allVerts),
    colliderIndices: new Uint32Array(allIndices),
    barriers,
    tireWalls,
  }
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0]
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let vertexOffset = 0
  for (const geo of geos) {
    const pos = geo.getAttribute('position')
    const uv = geo.getAttribute('uv')
    const idx = geo.getIndex()
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      if (uv) uvs.push(uv.getX(i), uv.getY(i))
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(vertexOffset + idx.getX(i))
    }
    vertexOffset += pos.count
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (uvs.length > 0) merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  merged.setIndex(indices)
  merged.computeVertexNormals()
  return merged
}
