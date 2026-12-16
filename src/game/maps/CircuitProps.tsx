import { useLayoutEffect, useMemo, useRef } from 'react'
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
    publicAsset('assets/circuit/models/concrete_road_barrier_02/concrete_road_barrier_02.gltf'),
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
  const gltf = useGLTF(publicAsset('assets/circuit/models/old_tyre/old_tyre.gltf'))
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
            y: tireHeight * 0.5 + r * tireHeight * 0.96,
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
            position={[wall.x, 0, wall.z]}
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
  const gltf = useGLTF(publicAsset('assets/circuit/models/street_lamp_02/street_lamp_02.gltf'))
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
export function TracksideForest({ isNight }: { isNight: boolean }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const tier1Ref = useRef<THREE.InstancedMesh>(null)
  const tier2Ref = useRef<THREE.InstancedMesh>(null)
  const tier3Ref = useRef<THREE.InstancedMesh>(null)

  const trees = useMemo(() => {
    const list: Array<{ x: number; z: number; scale: number; yaw: number; shade: number }> = []
    // Outer forest ring beyond the perimeter guardrail (rx >= 264, rz >= 174)
    for (let i = 0; i < 165; i++) {
      const a = (i / 165) * Math.PI * 2 + ((i * 19) % 10) * 0.008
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
  }, [])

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
    <group>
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
