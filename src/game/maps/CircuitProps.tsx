import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { publicAsset } from '../../utils/publicAsset'

export interface BarrierPlacement {
  position: [number, number, number]
  rotationY?: number
  scale?: [number, number, number]
}

export interface TireWallPlacement {
  /** Center X, Z of a continuous tire barrier segment */
  x: number
  z: number
  /** Base elevation Y (defaults to 0) */
  y?: number
  rotationY: number
  /** Number of tire columns side-by-side along local X */
  columns: number
  /** Number of stacked tires vertically (default 3) */
  rows?: number
  /** Alternating red/white FIA motorsport paint */
  striped?: boolean
}

export interface LampPlacement {
  position: [number, number, number]
  rotationY?: number
  scale?: number
}

function extractFirstMesh(scene: THREE.Object3D): THREE.Mesh | null {
  let found: THREE.Mesh | null = null
  scene.traverse((obj) => {
    if (!found && obj instanceof THREE.Mesh) {
      found = obj
    }
  })
  return found
}

/**
 * Instanced Poly Haven CC0 concrete road barriers (concrete_road_barrier_02)
 * with exact 1:1 Rapier fixed colliders so the car can never pass through them.
 */
export function InstancedConcreteBarriers({
  items,
}: {
  items: BarrierPlacement[]
}) {
  const gltf = useGLTF(
    publicAsset('assets/circuit/models-opt/concrete_road_barrier_02.glb'),
  )
  const meshRef = useRef<THREE.InstancedMesh>(null)

  const sourceMesh = useMemo(() => extractFirstMesh(gltf.scene), [gltf.scene])

  useLayoutEffect(() => {
    const inst = meshRef.current
    if (!inst) return
    const dummy = new THREE.Object3D()
    items.forEach((item, idx) => {
      const [sx, sy, sz] = item.scale ?? [2.55, 1.05, 1.45]
      dummy.position.set(item.position[0], item.position[1], item.position[2])
      dummy.rotation.set(0, item.rotationY ?? 0, 0)
      dummy.scale.set(sx, sy, sz)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  }, [items])

  if (!sourceMesh || items.length === 0) return null

  // Base model dimensions: X = 1.565m, Y = 1.112m, Z = 0.442m
  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[sourceMesh.geometry, sourceMesh.material, items.length]}
        receiveShadow
        frustumCulled={false}
      />
      {items.map((item, idx) => {
        const [sx, sy, sz] = item.scale ?? [2.55, 1.05, 1.45]
        const halfX = (1.565 * sx) / 2
        const halfY = (1.112 * sy) / 2
        const halfZ = (0.442 * sz) / 2
        return (
          <RigidBody
            key={idx}
            type="fixed"
            colliders={false}
            position={[item.position[0], item.position[1], item.position[2]]}
            rotation={[0, item.rotationY ?? 0, 0]}
          >
            <CuboidCollider
              args={[halfX, halfY, halfZ]}
              position={[0, halfY, 0]}
              friction={0.08}
              restitution={0.2}
            />
          </RigidBody>
        )
      })}
    </group>
  )
}

/**
 * Instanced Poly Haven CC0 rubber tires (old_tyre) stacked into authentic
 * FIA safety tire barriers with elastic rubber Rapier colliders.
 */
export function InstancedTireWalls({ walls }: { walls: TireWallPlacement[] }) {
  const gltf = useGLTF(publicAsset('assets/circuit/models-opt/old_tyre.glb'))
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const sourceMesh = useMemo(() => extractFirstMesh(gltf.scene), [gltf.scene])

  // Precompute flat array of individual tire transforms
  const tireScale = 1.38 // diameter ~0.83m, height ~0.23m
  const tireDiameter = 0.6 * tireScale
  const tireHeight = 0.165 * tireScale

  const instances = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; yaw: number; color: THREE.Color }> = []
    const redCol = new THREE.Color('#dc2626')
    const whiteCol = new THREE.Color('#e2e8f0')
    const darkCol = new THREE.Color('#cbd5e1')

    for (const wall of walls) {
      const rows = wall.rows ?? 3
      const cos = Math.cos(wall.rotationY)
      const sin = Math.sin(wall.rotationY)
      const spacing = tireDiameter * 0.96
      const startOffset = -((wall.columns - 1) * spacing) / 2

      for (let c = 0; c < wall.columns; c++) {
        const localX = startOffset + c * spacing
        const wx = wall.x + cos * localX
        const wz = wall.z - sin * localX
        const tint = wall.striped
          ? Math.floor(c / 2) % 2 === 0
            ? redCol
            : whiteCol
          : darkCol

        for (let r = 0; r < rows; r++) {
          list.push({
            x: wx,
            y: (wall.y ?? 0) + tireHeight * 0.5 + r * tireHeight * 0.96,
            z: wz,
            yaw: (c * 1.1 + r * 0.7) % (Math.PI * 2),
            color: tint,
          })
        }
      }
    }
    return list
  }, [walls, tireDiameter, tireHeight])

  const clonedMat = useMemo(() => {
    if (!sourceMesh) return null
    const base = Array.isArray(sourceMesh.material)
      ? sourceMesh.material[0]
      : sourceMesh.material
    return base.clone()
  }, [sourceMesh])

  useLayoutEffect(() => {
    const inst = meshRef.current
    if (!inst) return
    const dummy = new THREE.Object3D()
    instances.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z)
      // old_tyre axis is Z, rotate X by PI/2 so tire lies flat like an FIA stack
      dummy.rotation.set(Math.PI / 2, 0, t.yaw)
      dummy.scale.setScalar(tireScale)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
      inst.setColorAt(idx, t.color)
    })
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }, [instances])

  if (!sourceMesh || !clonedMat || instances.length === 0) return null

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[sourceMesh.geometry, clonedMat, instances.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      {walls.map((wall, idx) => {
        const rows = wall.rows ?? 3
        const halfLen = (wall.columns * tireDiameter * 0.96) / 2
        const halfH = (rows * tireHeight) / 2
        const halfD = tireDiameter / 2
        return (
          <RigidBody
            key={idx}
            type="fixed"
            colliders={false}
            position={[wall.x, wall.y ?? 0, wall.z]}
            rotation={[0, wall.rotationY, 0]}
          >
            <CuboidCollider
              args={[halfLen, halfH, halfD]}
              position={[0, halfH, 0]}
              friction={0.28}
              restitution={0.42}
            />
          </RigidBody>
        )
      })}
    </group>
  )
}

/**
 * Instanced Poly Haven CC0 architectural lamps (street_lamp_02) for Pit Garages
 */
export function InstancedPitLamps({ items }: { items: LampPlacement[] }) {
  const gltf = useGLTF(publicAsset('assets/circuit/models-opt/street_lamp_02.glb'))
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const sourceMesh = useMemo(() => extractFirstMesh(gltf.scene), [gltf.scene])

  useLayoutEffect(() => {
    const inst = meshRef.current
    if (!inst) return
    const dummy = new THREE.Object3D()
    items.forEach((item, idx) => {
      const s = item.scale ?? 1.25
      dummy.position.set(item.position[0], item.position[1], item.position[2])
      dummy.rotation.set(0, item.rotationY ?? 0, 0)
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  }, [items])

  if (!sourceMesh || items.length === 0) return null

  return (
    <instancedMesh
      ref={meshRef}
      args={[sourceMesh.geometry, sourceMesh.material, items.length]}
      castShadow
      frustumCulled={false}
    />
  )
}

/**
 * Dense instanced evergreen pine & cypress forest framing the circuit perimeter
 * (only 4 draw calls for 180 multi-tier trees — zero FPS impact).
 */
export function TracksideForest({
  isNight,
  density = 1,
}: {
  isNight: boolean
  density?: number
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const tier1Ref = useRef<THREE.InstancedMesh>(null)
  const tier2Ref = useRef<THREE.InstancedMesh>(null)
  const tier3Ref = useRef<THREE.InstancedMesh>(null)

  const trees = useMemo(() => {
    const list: Array<{ x: number; z: number; scale: number; yaw: number; shade: number }> = []
    const count = Math.max(40, Math.round(165 * density))
    // Outer forest ring beyond the perimeter guardrail (rx >= 264, rz >= 174)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ((i * 19) % 10) * 0.008
      const band = (i % 3) * 18 + ((i * 37) % 14)
      const rx = 264 + band
      const rz = 175 + band * 0.85
      list.push({
        x: Math.cos(a) * rx,
        z: Math.sin(a) * rz,
        scale: 0.85 + ((i * 29) % 10) * 0.09,
        yaw: (i * 1.7) % (Math.PI * 2),
        shade: 0.78 + ((i * 13) % 7) * 0.06,
      })
    }
    return list
  }, [density])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const baseFoliage = new THREE.Color(isNight ? '#0d2219' : '#204227')
    const col = new THREE.Color()

    trees.forEach((t, i) => {
      // Trunk
      dummy.position.set(t.x, 2.2 * t.scale, t.z)
      dummy.rotation.set(0, t.yaw, 0)
      dummy.scale.set(t.scale, t.scale, t.scale)
      dummy.updateMatrix()
      trunkRef.current?.setMatrixAt(i, dummy.matrix)

      // Foliage lower/mid/upper tiers
      col.copy(baseFoliage).multiplyScalar(t.shade)
      dummy.position.set(t.x, 5.2 * t.scale, t.z)
      dummy.scale.set(t.scale, t.scale, t.scale)
      dummy.updateMatrix()
      tier1Ref.current?.setMatrixAt(i, dummy.matrix)
      tier1Ref.current?.setColorAt(i, col)

      dummy.position.set(t.x, 8.2 * t.scale, t.z)
      dummy.scale.set(t.scale * 0.8, t.scale * 0.85, t.scale * 0.8)
      dummy.updateMatrix()
      tier2Ref.current?.setMatrixAt(i, dummy.matrix)
      tier2Ref.current?.setColorAt(i, col)

      dummy.position.set(t.x, 10.8 * t.scale, t.z)
      dummy.scale.set(t.scale * 0.56, t.scale * 0.7, t.scale * 0.56)
      dummy.updateMatrix()
      tier3Ref.current?.setMatrixAt(i, dummy.matrix)
      tier3Ref.current?.setColorAt(i, col)
    })

    for (const ref of [trunkRef, tier1Ref, tier2Ref, tier3Ref]) {
      if (!ref.current) continue
      ref.current.instanceMatrix.needsUpdate = true
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
    }
  }, [trees, isNight])

  return (
    <group key={trees.length}>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.24, 0.42, 4.4, 8]} />
        <meshStandardMaterial color={isNight ? '#1f1914' : '#4a3728'} roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={tier1Ref} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[3.2, 5.4, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={tier2Ref} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[2.65, 4.8, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={tier3Ref} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[1.95, 4.2, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.88} />
      </instancedMesh>
    </group>
  )
}

/**
 * 360-degree distant rolling mountain range encircling the circuit horizon
 */
export function HorizonMountains({ mood }: { mood: 'day' | 'sunset' | 'night' }) {
  const geo = useMemo(() => {
    const segments = 96
    const innerR = 355
    const outerR = 540
    const positions: number[] = []
    const indices: number[] = []

    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const ridgeH =
        24 +
        Math.sin(a * 5) * 14 +
        Math.cos(a * 9 + 0.8) * 11 +
        Math.sin(a * 17) * 5
      // Inner foot at y = -2, mid peak at ridgeH, outer drop
      positions.push(cos * innerR, -2, sin * innerR * 0.8)
      positions.push(cos * ((innerR + outerR) * 0.5), ridgeH, sin * ((innerR + outerR) * 0.5) * 0.8)
      positions.push(cos * outerR, -4, sin * outerR * 0.8)

      if (i < segments) {
        const b = i * 3
        indices.push(b, b + 3, b + 1, b + 1, b + 3, b + 4)
        indices.push(b + 1, b + 4, b + 2, b + 2, b + 4, b + 5)
      }
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }, [])

  const col = mood === 'night' ? '#091021' : mood === 'sunset' ? '#493148' : '#536e7e'

  return (
    <mesh geometry={geo} frustumCulled={false}>
      <meshStandardMaterial color={col} roughness={0.96} metalness={0.02} />
    </mesh>
  )
}

export interface PerimeterSegment {
  x: number
  z: number
  rotY: number
  len: number
}

/**
 * 56-segment circuit perimeter concrete wall + Armco guardrail + catch fence.
 * 5 instanced draw calls instead of 280 meshes, with equivalent Rapier colliders.
 */
export function InstancedPerimeterGuardrail({
  segments,
}: {
  segments: PerimeterSegment[]
}) {
  const baseRef = useRef<THREE.InstancedMesh>(null)
  const lowerBeamRef = useRef<THREE.InstancedMesh>(null)
  const upperBeamRef = useRef<THREE.InstancedMesh>(null)
  const fenceRailRef = useRef<THREE.InstancedMesh>(null)
  const postRef = useRef<THREE.InstancedMesh>(null)
  const count = segments.length

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    const setTransform = (
      ref: RefObject<THREE.InstancedMesh | null>,
      index: number,
      x: number,
      y: number,
      z: number,
      rotY: number,
      scaleX = 1,
    ) => {
      const inst = ref.current
      if (!inst) return
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, rotY, 0)
      dummy.scale.set(scaleX, 1, 1)
      dummy.updateMatrix()
      inst.setMatrixAt(index, dummy.matrix)
    }

    for (let i = 0; i < count; i++) {
      const seg = segments[i]
      const cos = Math.cos(seg.rotY)
      const sin = Math.sin(seg.rotY)
      setTransform(baseRef, i, seg.x, 0.42, seg.z, seg.rotY, seg.len)
      setTransform(lowerBeamRef, i, seg.x, 1.12, seg.z, seg.rotY, seg.len)
      setTransform(upperBeamRef, i, seg.x, 1.52, seg.z, seg.rotY, seg.len)
      setTransform(fenceRailRef, i, seg.x, 2.35, seg.z, seg.rotY, seg.len)
      setTransform(
        postRef,
        i,
        seg.x - (seg.len / 2) * cos,
        1.2,
        seg.z + (seg.len / 2) * sin,
        seg.rotY,
      )
      const base = baseRef.current
      if (base) {
        color.set(i % 2 === 0 ? '#cbd5e1' : '#b91c1c')
        base.setColorAt(i, color)
      }
    }

    for (const ref of [baseRef, lowerBeamRef, upperBeamRef, fenceRailRef, postRef]) {
      const inst = ref.current
      if (!inst) continue
      inst.instanceMatrix.needsUpdate = true
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    }
  }, [segments, count])

  if (count === 0) return null

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {segments.map((seg, idx) => (
          <CuboidCollider
            key={idx}
            args={[seg.len / 2, 1.15, 0.45]}
            position={[seg.x, 1.15, seg.z]}
            rotation={[0, seg.rotY, 0]}
            friction={0.06}
            restitution={0.22}
          />
        ))}
      </RigidBody>
      <instancedMesh
        ref={baseRef}
        args={[undefined, undefined, count]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[1, 0.84, 0.55]} />
        <meshStandardMaterial color="#ffffff" roughness={0.78} metalness={0.05} />
      </instancedMesh>
      <instancedMesh
        ref={lowerBeamRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[1, 0.24, 0.16]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.32} />
      </instancedMesh>
      <instancedMesh
        ref={upperBeamRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[1, 0.22, 0.16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={fenceRailRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 0.06, 0.06]} />
        <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} />
      </instancedMesh>
      <instancedMesh
        ref={postRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.14, 2.4, 0.14]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.35} />
      </instancedMesh>
    </group>
  )
}

/**
 * 12 trackside floodlight towers rendered with 4 instanced draw calls and
 * colliders combined into a single fixed rigid body.
 */
export function InstancedFloodlightTowers({
  positions,
  isNight,
}: {
  positions: Array<[number, number]>
  isNight: boolean
}) {
  const baseRef = useRef<THREE.InstancedMesh>(null)
  const poleRef = useRef<THREE.InstancedMesh>(null)
  const headRef = useRef<THREE.InstancedMesh>(null)
  const lampRef = useRef<THREE.InstancedMesh>(null)
  const count = positions.length

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const setY = (ref: RefObject<THREE.InstancedMesh | null>, idx: number, px: number, y: number, pz: number) => {
      const inst = ref.current
      if (!inst) return
      dummy.position.set(px, y, pz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    }
    positions.forEach(([px, pz], idx) => {
      setY(baseRef, idx, px, 0.45, pz)
      setY(poleRef, idx, px, 7.2, pz)
      setY(headRef, idx, px, 14.1, pz)
      setY(lampRef, idx, px, 13.75, pz)
    })
    for (const ref of [baseRef, poleRef, headRef, lampRef]) {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    }
  }, [positions, count])

  if (count === 0) return null

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {positions.map(([px, pz], idx) => (
          <CuboidCollider
            key={idx}
            args={[0.45, 7, 0.45]}
            position={[px, 7, pz]}
            friction={0.1}
            restitution={0.25}
          />
        ))}
      </RigidBody>
      <instancedMesh
        ref={baseRef}
        args={[undefined, undefined, count]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.85, 0.9, 0.85]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={poleRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.15, 0.26, 13.6, 10]} />
        <meshStandardMaterial color="#475569" metalness={0.76} roughness={0.3} />
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[3.2, 0.65, 1.1]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={lampRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <boxGeometry args={[2.8, 0.14, 0.85]} />
        <meshBasicMaterial color={isNight ? '#e0f2fe' : '#f1f5f9'} toneMapped={!isNight} />
      </instancedMesh>
    </group>
  )
}

export function InstancedStartLightPods({
  zOffsets,
}: {
  zOffsets: readonly number[]
}) {
  const housingRef = useRef<THREE.InstancedMesh>(null)
  const redRef = useRef<THREE.InstancedMesh>(null)
  const greenRef = useRef<THREE.InstancedMesh>(null)
  const count = zOffsets.length

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const place = (
      ref: RefObject<THREE.InstancedMesh | null>,
      idx: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const inst = ref.current
      if (!inst) return
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    }
    zOffsets.forEach((z, idx) => {
      place(housingRef, idx, -1.12, 7.35, z)
      place(redRef, idx, -1.31, 7.51, z)
      place(greenRef, idx, -1.31, 7.19, z)
    })
    for (const ref of [housingRef, redRef, greenRef]) {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    }
  }, [zOffsets, count])

  if (count === 0) return null

  return (
    <group>
      <instancedMesh
        ref={housingRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <boxGeometry args={[0.35, 0.85, 0.48]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.6} />
      </instancedMesh>
      <instancedMesh
        ref={redRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshBasicMaterial color="#ef4444" toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={greenRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshBasicMaterial color="#22c55e" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

export function InstancedPitBayBackdrops({
  isNight,
  count = 6,
  startX = -56,
  spacing = 24,
  z = -6.55,
}: {
  isNight: boolean
  count?: number
  startX?: number
  spacing?: number
  z?: number
}) {
  const backdropRef = useRef<THREE.InstancedMesh>(null)
  const stripRef = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const cyan = new THREE.Color('#38bdf8')
    const orange = new THREE.Color('#f97316')
    for (let bay = 0; bay < count; bay++) {
      const bx = startX + bay * spacing
      dummy.position.set(bx, 2.1, z)
      dummy.rotation.set(0, Math.PI, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      backdropRef.current?.setMatrixAt(bay, dummy.matrix)

      dummy.position.set(bx, 4.05, z - 0.04)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      stripRef.current?.setMatrixAt(bay, dummy.matrix)
      stripRef.current?.setColorAt(bay, bay % 2 === 0 ? cyan : orange)
    }
    if (backdropRef.current) backdropRef.current.instanceMatrix.needsUpdate = true
    if (stripRef.current) {
      stripRef.current.instanceMatrix.needsUpdate = true
      if (stripRef.current.instanceColor) stripRef.current.instanceColor.needsUpdate = true
    }
  }, [count, startX, spacing, z])

  if (count === 0) return null

  return (
    <group>
      <instancedMesh
        ref={backdropRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <planeGeometry args={[14, 4.0]} />
        <meshStandardMaterial
          color="#0b1324"
          emissive="#1e3a5f"
          emissiveIntensity={isNight ? 1.4 : 0.45}
          roughness={0.5}
        />
      </instancedMesh>
      <instancedMesh
        ref={stripRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <boxGeometry args={[13.6, 0.14, 0.12]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

export function InstancedGrandstandTiers({ count = 6 }: { count?: number }) {
  const tierRef = useRef<THREE.InstancedMesh>(null)
  const seatRef = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const red = new THREE.Color('#dc2626')
    const white = new THREE.Color('#e2e8f0')
    const blue = new THREE.Color('#0284c7')
    for (let tier = 0; tier < count; tier++) {
      const y = 2.25 + tier * 0.95
      const z = 3.2 - tier * 1.9
      dummy.position.set(0, y, z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      tierRef.current?.setMatrixAt(tier, dummy.matrix)

      dummy.position.set(0, y + 0.5, z - 0.35)
      dummy.updateMatrix()
      seatRef.current?.setMatrixAt(tier, dummy.matrix)
      seatRef.current?.setColorAt(tier, tier % 3 === 0 ? red : tier % 3 === 1 ? white : blue)
    }
    if (tierRef.current) tierRef.current.instanceMatrix.needsUpdate = true
    if (seatRef.current) {
      seatRef.current.instanceMatrix.needsUpdate = true
      if (seatRef.current.instanceColor) seatRef.current.instanceColor.needsUpdate = true
    }
  }, [count])

  if (count === 0) return null

  return (
    <group>
      <instancedMesh
        ref={tierRef}
        args={[undefined, undefined, count]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[106, 0.85, 1.75]} />
        <meshStandardMaterial color="#334155" roughness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={seatRef}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <boxGeometry args={[104, 0.36, 0.65]} />
        <meshStandardMaterial color="#ffffff" roughness={0.55} />
      </instancedMesh>
    </group>
  )
}

export function InstancedGrandstandColumns({ xs }: { xs: readonly number[] }) {
  const columnRef = useRef<THREE.InstancedMesh>(null)
  const count = xs.length

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    xs.forEach((cx, idx) => {
      dummy.position.set(cx, 6.5, -8.8)
      dummy.rotation.set(0.18, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      columnRef.current?.setMatrixAt(idx, dummy.matrix)
    })
    if (columnRef.current) columnRef.current.instanceMatrix.needsUpdate = true
  }, [xs, count])

  if (count === 0) return null

  return (
    <instancedMesh
      ref={columnRef}
      args={[undefined, undefined, count]}
      castShadow
      frustumCulled={false}
    >
      <boxGeometry args={[0.65, 10.5, 0.65]} />
      <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
    </instancedMesh>
  )
}

export function InstancedDistanceGantryStructures({
  xs,
}: {
  xs: readonly number[]
}) {
  const baseRef = useRef<THREE.InstancedMesh>(null)
  const poleRef = useRef<THREE.InstancedMesh>(null)
  const beamRef = useRef<THREE.InstancedMesh>(null)
  const count = xs.length

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    const place = (
      ref: RefObject<THREE.InstancedMesh | null>,
      idx: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const inst = ref.current
      if (!inst) return
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      inst.setMatrixAt(idx, dummy.matrix)
    }
    xs.forEach((gx, gantryIdx) => {
      for (let side = 0; side < 2; side++) {
        const z = side === 0 ? -13.1 : 13.1
        const idx = gantryIdx * 2 + side
        place(baseRef, idx, gx, 0.45, z)
        place(poleRef, idx, gx, 4.1, z)
      }
      place(beamRef, gantryIdx, gx, 7.65, 0)
    })
    for (const ref of [baseRef, poleRef, beamRef]) {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    }
  }, [xs, count])

  if (count === 0) return null

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {xs.flatMap((gx) => [
          <CuboidCollider
            key={`${gx}-left`}
            args={[0.45, 3.8, 0.45]}
            position={[gx, 3.8, -13.1]}
            friction={0.1}
            restitution={0.25}
          />,
          <CuboidCollider
            key={`${gx}-right`}
            args={[0.45, 3.8, 0.45]}
            position={[gx, 3.8, 13.1]}
            friction={0.1}
            restitution={0.25}
          />,
        ])}
      </RigidBody>
      <instancedMesh
        ref={baseRef}
        args={[undefined, undefined, count * 2]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.85, 0.9, 0.85]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={poleRef}
        args={[undefined, undefined, count * 2]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.22, 0.28, 7.2, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.32} />
      </instancedMesh>
      <instancedMesh
        ref={beamRef}
        args={[undefined, undefined, count]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.9, 1.35, 27.4]} />
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
      </instancedMesh>
    </group>
  )
}
