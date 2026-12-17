import { useMemo } from 'react'
import * as THREE from 'three'

interface CarSection {
  x: number
  w: number
  y0: number
  y1: number
}

const BODY_SECTIONS: CarSection[] = [
  { x: -2.48, w: 0.7, y0: 0.34, y1: 0.68 },
  { x: -2.3, w: 0.9, y0: 0.24, y1: 0.92 },
  { x: -1.72, w: 0.97, y0: 0.2, y1: 1.0 },
  { x: -1.1, w: 0.96, y0: 0.2, y1: 0.96 },
  { x: -0.25, w: 0.95, y0: 0.2, y1: 0.95 },
  { x: 0.55, w: 0.94, y0: 0.2, y1: 0.94 },
  { x: 1.2, w: 0.93, y0: 0.22, y1: 0.9 },
  { x: 1.98, w: 0.88, y0: 0.24, y1: 0.78 },
  { x: 2.42, w: 0.7, y0: 0.32, y1: 0.64 },
]

const CANOPY_SECTIONS: CarSection[] = [
  { x: -1.52, w: 0.8, y0: 0.86, y1: 0.98 },
  { x: -1.06, w: 0.84, y0: 0.86, y1: 1.32 },
  { x: -0.25, w: 0.83, y0: 0.86, y1: 1.46 },
  { x: 0.48, w: 0.82, y0: 0.86, y1: 1.38 },
  { x: 1.02, w: 0.76, y0: 0.86, y1: 1.02 },
]

export const SU7_LOD_WHEEL_POSITIONS: Array<[number, number]> = [
  [1.53, -0.87],
  [1.53, 0.87],
  [-1.48, -0.87],
  [-1.48, 0.87],
]

function buildLoftGeometry(sections: CarSection[]): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const ringSize = 6
  const rings = sections.length
  for (let i = 0; i < rings; i++) {
    const s = sections[i]
    const ym = s.y0 + (s.y1 - s.y0) * 0.52
    const pts: Array<[number, number, number]> = [
      [s.x, s.y0, -s.w * 0.9],
      [s.x, ym, -s.w],
      [s.x, s.y1, -s.w * 0.78],
      [s.x, s.y1, s.w * 0.78],
      [s.x, ym, s.w],
      [s.x, s.y0, s.w * 0.9],
    ]
    for (let p = 0; p < ringSize; p++) positions.push(...pts[p])
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let k = 0; k < ringSize; k++) {
      const k2 = (k + 1) % ringSize
      const a = i * ringSize + k
      const b = i * ringSize + k2
      const c = (i + 1) * ringSize + k
      const d = (i + 1) * ringSize + k2
      indices.push(a, c, b, b, c, d)
    }
  }
  // Rear & front caps
  const first = sections[0]
  const rearCenter = positions.length / 3
  positions.push(first.x, (first.y0 + first.y1) * 0.5, 0)
  for (let k = 0; k < ringSize; k++) {
    indices.push(rearCenter, k, (k + 1) % ringSize)
  }
  const last = sections[rings - 1]
  const lastBase = (rings - 1) * ringSize
  const frontCenter = positions.length / 3
  positions.push(last.x, (last.y0 + last.y1) * 0.5, 0)
  for (let k = 0; k < ringSize; k++) {
    indices.push(frontCenter, lastBase + ((k + 1) % ringSize), lastBase + k)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export interface Su7LodGeometries {
  body: THREE.BufferGeometry
  canopy: THREE.BufferGeometry
  wheel: THREE.CylinderGeometry
  hub: THREE.CylinderGeometry
  wing: THREE.BoxGeometry
  support: THREE.BoxGeometry
  headlight: THREE.BoxGeometry
  taillight: THREE.BoxGeometry
  trim: THREE.BufferGeometry
  headlights: THREE.BufferGeometry
  wheelOriented: THREE.BufferGeometry
  hubOriented: THREE.BufferGeometry
}

let cachedGeos: Su7LodGeometries | null = null

function mergeGeometryParts(
  parts: Array<{ geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }>,
): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const vertex = new THREE.Vector3()
  let offset = 0
  for (const { geo, matrix } of parts) {
    const pos = geo.getAttribute('position')
    const idx = geo.getIndex()
    for (let i = 0; i < pos.count; i++) {
      vertex.fromBufferAttribute(pos, i)
      if (matrix) vertex.applyMatrix4(matrix)
      positions.push(vertex.x, vertex.y, vertex.z)
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(offset + idx.getX(i))
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(offset + i)
    }
    offset += pos.count
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  merged.setIndex(indices)
  merged.computeVertexNormals()
  return merged
}

export function getSu7LodGeometries(): Su7LodGeometries {
  if (cachedGeos) return cachedGeos
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12)
  const hub = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 10)
  const wing = new THREE.BoxGeometry(0.34, 0.055, 1.72)
  const support = new THREE.BoxGeometry(0.12, 0.22, 0.075)
  const headlight = new THREE.BoxGeometry(0.08, 0.06, 0.34)
  const taillight = new THREE.BoxGeometry(0.06, 0.065, 1.36)
  const trim = mergeGeometryParts([
    { geo: wing, matrix: new THREE.Matrix4().makeTranslation(-2.08, 1.06, 0) },
    { geo: support, matrix: new THREE.Matrix4().makeTranslation(-2.05, 0.94, -0.58) },
    { geo: support, matrix: new THREE.Matrix4().makeTranslation(-2.05, 0.94, 0.58) },
  ])
  const headlights = mergeGeometryParts([
    { geo: headlight, matrix: new THREE.Matrix4().makeTranslation(2.35, 0.6, -0.52) },
    { geo: headlight, matrix: new THREE.Matrix4().makeTranslation(2.35, 0.6, 0.52) },
  ])
  const wheelOriented = wheel.clone().rotateX(Math.PI / 2)
  const hubOriented = hub.clone().rotateX(Math.PI / 2)
  cachedGeos = {
    body: buildLoftGeometry(BODY_SECTIONS),
    canopy: buildLoftGeometry(CANOPY_SECTIONS),
    wheel,
    hub,
    wing,
    support,
    headlight,
    taillight,
    trim,
    headlights,
    wheelOriented,
    hubOriented,
  }
  return cachedGeos
}

export interface Su7LodMaterials {
  body: THREE.Material
  canopy: THREE.Material
  trim: THREE.Material
  wheel: THREE.Material
  hub: THREE.Material
  headlight: THREE.Material
  taillight: THREE.Material
}

export function createSu7LodMaterials(color: string, ghost: boolean): Su7LodMaterials {
  if (ghost) {
    const makeGhost = (c: string, opacity: number, wireframe = false) =>
      new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        wireframe,
      })
    return {
      body: makeGhost('#22d3ee', 0.26),
      canopy: makeGhost('#67e8f9', 0.34),
      trim: makeGhost('#0ea5e9', 0.24),
      wheel: makeGhost('#0891b2', 0.18),
      hub: makeGhost('#a5f3fc', 0.22),
      headlight: makeGhost('#cffafe', 0.5),
      taillight: makeGhost('#38bdf8', 0.4),
    }
  }
  return {
    body: new THREE.MeshStandardMaterial({
      color,
      metalness: 0.62,
      roughness: 0.3,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
    canopy: new THREE.MeshStandardMaterial({
      color: '#0b1220',
      metalness: 0.9,
      roughness: 0.12,
      side: THREE.DoubleSide,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.35,
      roughness: 0.52,
    }),
    wheel: new THREE.MeshStandardMaterial({
      color: '#0a0e16',
      roughness: 0.88,
      metalness: 0.08,
    }),
    hub: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.82,
    }),
    headlight: new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
    taillight: new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  }
}

const lodMaterialCache = new Map<string, Su7LodMaterials>()

export function getSu7LodMaterials(color: string, ghost: boolean): Su7LodMaterials {
  const key = `${ghost ? 'ghost' : 'solid'}:${color}`
  let mats = lodMaterialCache.get(key)
  if (!mats) {
    mats = createSu7LodMaterials(color, ghost)
    lodMaterialCache.set(key, mats)
  }
  return mats
}

export function Su7LodCarMesh({
  color,
  ghost = false,
}: {
  color: string
  ghost?: boolean
}) {
  const geos = useMemo(() => getSu7LodGeometries(), [])
  const mats = useMemo(() => getSu7LodMaterials(color, ghost), [color, ghost])

  return (
    <group>
      <mesh
        geometry={geos.body}
        material={mats.body}
        castShadow={!ghost}
        receiveShadow={!ghost}
      />
      <mesh geometry={geos.canopy} material={mats.canopy} castShadow={!ghost} />
      <mesh geometry={geos.trim} material={mats.trim} castShadow={!ghost} />
      <mesh geometry={geos.headlights} material={mats.headlight} />
      <mesh
        geometry={geos.taillight}
        material={mats.taillight}
        position={[-2.44, 0.74, 0]}
      />
      {SU7_LOD_WHEEL_POSITIONS.map(([x, z], idx) => (
        <group key={idx} position={[x, 0.36, z]}>
          <mesh
            geometry={geos.wheelOriented}
            material={mats.wheel}
            castShadow={!ghost}
          />
          <mesh
            geometry={geos.hubOriented}
            material={mats.hub}
          />
        </group>
      ))}
    </group>
  )
}

let cachedShadowProxyGeo: THREE.BufferGeometry | null = null
let cachedShadowOnlyMat: THREE.MeshBasicMaterial | null = null

/**
 * Single-mesh low-poly car silhouette used as the player car's real-time
 * shadow caster in driving mode, replacing hundreds of high-poly draw calls
 * in the shadow pass without changing the visible model.
 */
export function getSu7ShadowProxyGeometry(): THREE.BufferGeometry {
  if (cachedShadowProxyGeo) return cachedShadowProxyGeo
  const geos = getSu7LodGeometries()
  const merged = mergeGeometryParts([
    { geo: geos.body },
    { geo: geos.canopy },
    { geo: geos.trim },
    ...SU7_LOD_WHEEL_POSITIONS.map(([x, z]) => ({
      geo: geos.wheelOriented,
      matrix: new THREE.Matrix4().makeTranslation(x, 0.36, z),
    })),
  ])
  merged.name = 'SU7_ShadowProxy'
  cachedShadowProxyGeo = merged
  return merged
}

export function getSu7ShadowOnlyMaterial(): THREE.MeshBasicMaterial {
  if (!cachedShadowOnlyMat) {
    cachedShadowOnlyMat = new THREE.MeshBasicMaterial({
      name: 'SU7_ShadowOnly',
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
    })
  }
  return cachedShadowOnlyMat
}
