import { useMemo } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { WeatherMood } from '../types'
import { getRoadTextures } from '../roadTextures'
import { JumpRamp, KnockableCones } from './PhysicsProps'

function buildOvalRibbon(rx: number, rz: number, width: number, segments = 80): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const halfW = width / 2

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const a = t * Math.PI * 2
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    // Outward normal of ellipse
    const nx = cos / rx
    const nz = sin / rz
    const nLen = Math.hypot(nx, nz) || 1
    const ux = nx / nLen
    const uz = nz / nLen

    const cx = cos * rx
    const cz = sin * rz
    positions.push(cx - ux * halfW, 0.025, cz - uz * halfW)
    positions.push(cx + ux * halfW, 0.025, cz + uz * halfW)
    uvs.push(t * 48, 0, t * 48, 1)

    if (i < segments) {
      const base = i * 2
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function ProvingGroundMap({ mood }: { mood: WeatherMood }) {
  const textures = useMemo(() => getRoadTextures(), [])
  const isWet = mood === 'night'

  const circuitGeo = useMemo(() => buildOvalRibbon(215, 130, 17, 96), [])
  const innerCurbGeo = useMemo(() => buildOvalRibbon(206, 121, 1.4, 96), [])
  const outerCurbGeo = useMemo(() => buildOvalRibbon(224, 139, 1.4, 96), [])

  const launchRoadTex = useMemo(() => {
    const t = textures.highwayRoad.clone()
    t.repeat.set(22, 1)
    t.needsUpdate = true
    return t
  }, [textures])

  const cones = useMemo(() => {
    const list: Array<{ x: number; z: number }> = []
    // Slalom line on south test strip (z = 62)
    for (let i = 0; i < 12; i++) {
      list.push({ x: -10 + i * 13, z: 62 + (i % 2 === 0 ? -3.4 : 3.4) })
    }
    // Drift pad outer ring markers around (-55, -62)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      list.push({ x: -55 + Math.cos(a) * 32, z: -62 + Math.sin(a) * 32 })
    }
    return list
  }, [])

  const lightPoles = useMemo(
    () => [
      [-160, -18],
      [-80, -18],
      [0, -18],
      [80, -18],
      [160, -18],
      [-160, 18],
      [-80, 18],
      [0, 18],
      [80, 18],
      [160, 18],
      [-55, -106],
      [115, -96],
    ],
    [],
  )

  return (
    <group>
      {/* Solid seamless proving ground floor + outer boundary guardrails */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[300, 0.5, 220]}
          position={[0, -0.5, 0]}
          friction={1.25}
          restitution={0.05}
        />
        {/* Outer arena walls (low friction so scraping glides cleanly) */}
        <CuboidCollider args={[300, 2, 1]} position={[0, 1.5, -182]} friction={0.05} restitution={0.25} />
        <CuboidCollider args={[300, 2, 1]} position={[0, 1.5, 182]} friction={0.05} restitution={0.25} />
        <CuboidCollider args={[1, 2, 185]} position={[-268, 1.5, 0]} friction={0.05} restitution={0.25} />
        <CuboidCollider args={[1, 2, 185]} position={[268, 1.5, 0]} friction={0.05} restitution={0.25} />
      </RigidBody>

      {/* Base proving ground tarmac */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[560, 380]} />
        <meshStandardMaterial
          map={textures.asphaltColor}
          bumpMap={textures.asphaltBump}
          bumpScale={0.015}
          color={isWet ? '#1a202c' : '#313844'}
          roughness={isWet ? 0.24 : 0.82}
          metalness={isWet ? 0.45 : 0.08}
        />
      </mesh>

      {/* Outer high-speed circuit + FIA red/white curbs */}
      <mesh geometry={circuitGeo} receiveShadow>
        <meshStandardMaterial
          map={textures.highwayRoad}
          roughness={isWet ? 0.22 : 0.72}
          metalness={isWet ? 0.42 : 0.1}
        />
      </mesh>
      <mesh geometry={innerCurbGeo} receiveShadow>
        <meshStandardMaterial map={textures.curbTexture} roughness={0.6} />
      </mesh>
      <mesh geometry={outerCurbGeo} receiveShadow>
        <meshStandardMaterial map={textures.curbTexture} roughness={0.6} />
      </mesh>

      {/* Central 400m+ Launch & Braking Straight */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow>
        <planeGeometry args={[390, 20]} />
        <meshStandardMaterial
          map={launchRoadTex}
          roughness={isWet ? 0.2 : 0.7}
          metalness={isWet ? 0.48 : 0.1}
        />
      </mesh>

      {/* Start / Finish Gantry Arch at x = -142 */}
      <group position={[-142, 0, 0]}>
        <mesh position={[0, 4.5, -12]} castShadow>
          <boxGeometry args={[0.9, 9, 0.9]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 4.5, 12]} castShadow>
          <boxGeometry args={[0.9, 9, 0.9]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 8.6, 0]} castShadow>
          <boxGeometry args={[1.6, 1.5, 25]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.28} />
        </mesh>
        <mesh position={[-0.85, 8.6, 0]}>
          <boxGeometry args={[0.08, 0.28, 22]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
        <mesh position={[0.85, 8.6, 0]}>
          <boxGeometry args={[0.08, 0.28, 22]} />
          <meshBasicMaterial color="#f97316" toneMapped={false} />
        </mesh>
      </group>

      {/* Distance marker arches along straight (100m, 200m, 300m) */}
      {[-42, 58, 158].map((gx, idx) => (
        <group key={gx} position={[gx, 0, 0]}>
          <mesh position={[0, 3.6, -12.5]} castShadow>
            <cylinderGeometry args={[0.2, 0.25, 7.2, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 3.6, 12.5]} castShadow>
            <cylinderGeometry args={[0.2, 0.25, 7.2, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 7.2, 0]}>
            <boxGeometry args={[0.5, 0.45, 25.5]} />
            <meshBasicMaterial
              color={idx === 2 ? '#f97316' : '#38bdf8'}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Open Drift Arena Rings at (-55, -62) */}
      <group position={[-55, 0.035, -62]}>
        {[14, 28, 42].map((r, i) => (
          <mesh key={r} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[r - 0.35, r + 0.35, 64]} />
            <meshBasicMaterial
              color={i === 1 ? '#f97316' : '#22d3ee'}
              transparent
              opacity={0.75}
              toneMapped={false}
            />
          </mesh>
        ))}
        {/* Center drift donut pylon */}
        <RigidBody type="fixed" colliders="cuboid">
          <mesh position={[0, 1.1, 0]} castShadow>
            <cylinderGeometry args={[1.1, 1.35, 2.2, 16]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 2.25, 0]}>
            <cylinderGeometry args={[1.15, 1.15, 0.16, 16]} />
            <meshBasicMaterial color="#f97316" toneMapped={false} />
          </mesh>
        </RigidBody>
      </group>

      {/* Grandstand Bleachers along North Launch Straight */}
      <group position={[10, 0, -34]}>
        {[0, 1, 2, 3].map((tier) => (
          <mesh key={tier} position={[0, 0.8 + tier * 1.1, -tier * 2.2]} castShadow receiveShadow>
            <boxGeometry args={[110, 1.0, 2.1]} />
            <meshStandardMaterial
              color={tier % 2 === 0 ? '#1e293b' : '#334155'}
              roughness={0.7}
            />
          </mesh>
        ))}
        {/* Canopy roof */}
        <mesh position={[0, 8.6, -4]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[114, 0.4, 12]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 8.2, 2]}>
          <boxGeometry args={[114, 0.16, 0.16]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      </group>

      {/* Floodlight Towers */}
      {lightPoles.map(([px, pz], idx) => (
        <group key={idx} position={[px, 0, pz]}>
          <mesh position={[0, 6.5, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.22, 13, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 13.1, 0]}>
            <boxGeometry args={[2.2, 0.4, 0.8]} />
            <meshBasicMaterial
              color={mood === 'night' ? '#e0f2fe' : '#cbd5e1'}
              toneMapped={mood !== 'night'}
            />
          </mesh>
        </group>
      ))}

      {/* Visual Perimeter Guardrails */}
      <mesh position={[0, 0.65, -181.5]}>
        <boxGeometry args={[536, 1.1, 0.3]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.65, 181.5]}>
        <boxGeometry args={[536, 1.1, 0.3]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[-267.5, 0.65, 0]}>
        <boxGeometry args={[0.3, 1.1, 364]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[267.5, 0.65, 0]}>
        <boxGeometry args={[0.3, 1.1, 364]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* Two Drivable 3D Jump & Suspension Test Ramps */}
      <JumpRamp position={[115, 0, -55]} rotationY={0} width={9} length={19} height={2.1} accent="#22d3ee" />
      <JumpRamp position={[160, 0, -55]} rotationY={Math.PI} width={9} length={19} height={2.1} accent="#f97316" />

      {/* Real Knockable Physics Cones */}
      <KnockableCones cones={cones} accent="#f97316" />
    </group>
  )
}
