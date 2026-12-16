import { CuboidCollider, RigidBody } from '@react-three/rapier'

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
  const thickness = 0.5

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[slopeLen / 2, thickness / 2, width / 2]}
          position={[0, height / 2 - thickness / 2, 0]}
          rotation={[0, 0, angle]}
          friction={1.1}
          restitution={0.05}
        />
      </RigidBody>
      {/* Visible sloped deck */}
      <mesh
        position={[0, height / 2 - thickness / 2, 0]}
        rotation={[0, 0, angle]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[slopeLen, thickness, width]} />
        <meshStandardMaterial color="#1f2937" roughness={0.62} metalness={0.25} />
      </mesh>
      {/* Glowing side guide strips */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[0, height / 2 + 0.03, side * (width / 2 - 0.14)]}
          rotation={[0, 0, angle]}
        >
          <boxGeometry args={[slopeLen, 0.06, 0.18]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      ))}
      {/* Vertical rear support wall */}
      <mesh position={[length / 2 - 0.25, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, height, width]} />
        <meshStandardMaterial color="#0f172a" roughness={0.7} metalness={0.3} />
      </mesh>
    </group>
  )
}
