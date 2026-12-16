import { useMemo } from 'react'
import * as THREE from 'three'
import { ConvexHullCollider, CuboidCollider, RigidBody } from '@react-three/rapier'

export interface ConePlacement {
  x: number
  z: number
}

/**
 * Real dynamic Rapier rigid-body traffic cones that fly and tumble when hit by the SU7.
 */
export function KnockableCones({
  cones,
  accent = '#f97316',
}: {
  cones: ConePlacement[]
  accent?: string
}) {
  return (
    <group>
      {cones.map((c, idx) => (
        <RigidBody
          key={idx}
          type="dynamic"
          position={[c.x, 0.42, c.z]}
          mass={2.2}
          linearDamping={0.4}
          angularDamping={0.5}
          colliders={false}
        >
          <CuboidCollider args={[0.22, 0.36, 0.22]} restitution={0.45} friction={0.6} />
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.48, 0.08, 0.48]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.2, 0.64, 12]} />
            <meshStandardMaterial color={accent} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.11, 0.145, 0.14, 12]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive="#f8fafc"
              emissiveIntensity={0.45}
              roughness={0.3}
            />
          </mesh>
        </RigidBody>
      ))}
    </group>
  )
}

/**
 * Smooth low-angle 3D stunt / suspension test ramp with solid Rapier collider.
 */
export function JumpRamp({
  position,
  rotationY = 0,
  width = 8.5,
  length = 18,
  height = 2.1,
  accent = '#22d3ee',
}: {
  position: [number, number, number]
  rotationY?: number
  width?: number
  length?: number
  height?: number
  accent?: string
}) {
  const angle = Math.atan2(height, length)
  const slopeLen = Math.hypot(length, height)
  const halfL = length / 2
  const halfW = width / 2

  // Exact 6-vertex closed 3D wedge shared 1:1 by Rapier ConvexHullCollider and visual mesh
  const hullVertices = useMemo(
    () =>
      new Float32Array([
        -halfL, 0, -halfW,
        -halfL, 0, halfW,
        halfL, 0, -halfW,
        halfL, 0, halfW,
        halfL, height, -halfW,
        halfL, height, halfW,
      ]),
    [halfL, halfW, height],
  )

  const wedgeGeo = useMemo(() => {
    // Separate non-indexed triangles per face so every face has crisp flat normals
    const p0: [number, number, number] = [-halfL, 0, -halfW] // front-left
    const p1: [number, number, number] = [-halfL, 0, halfW] // front-right
    const p2: [number, number, number] = [halfL, 0, -halfW] // rear-left bottom
    const p3: [number, number, number] = [halfL, 0, halfW] // rear-right bottom
    const p4: [number, number, number] = [halfL, height, -halfW] // rear-left top
    const p5: [number, number, number] = [halfL, height, halfW] // rear-right top
    const tris = [
      // Top sloped driving deck
      ...p0, ...p1, ...p5,
      ...p0, ...p5, ...p4,
      // Vertical rear support wall (+X face)
      ...p2, ...p4, ...p5,
      ...p2, ...p5, ...p3,
      // Left triangular side wall (-Z face)
      ...p0, ...p4, ...p2,
      // Right triangular side wall (+Z face)
      ...p1, ...p3, ...p5,
      // Bottom face
      ...p0, ...p2, ...p3,
      ...p0, ...p3, ...p1,
    ]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3))
    g.computeVertexNormals()
    return g
  }, [halfL, halfW, height])

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RigidBody type="fixed" colliders={false}>
        <ConvexHullCollider
          args={[hullVertices]}
          friction={1.1}
          restitution={0.05}
        />
      </RigidBody>
      {/* Solid closed 3D wedge ramp matching ConvexHullCollider 1:1 */}
      <mesh geometry={wedgeGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#1e293b" roughness={0.68} metalness={0.22} />
      </mesh>
      {/* Glowing side guide strips */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[0, height / 2 + 0.03, side * (halfW - 0.14)]}
          rotation={[0, 0, angle]}
        >
          <boxGeometry args={[slopeLen, 0.06, 0.18]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      ))}
      {/* Rear crest warning bar */}
      <mesh position={[halfL - 0.08, height - 0.12, 0]}>
        <boxGeometry args={[0.18, 0.22, width - 0.1]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
    </group>
  )
}
