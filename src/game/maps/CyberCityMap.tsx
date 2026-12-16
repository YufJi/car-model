import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { WeatherMood } from '../types'
import { getRoadTextures } from '../roadTextures'
import { JumpRamp, KnockableCones } from './PhysicsProps'

export function CyberCityMap({ mood }: { mood: WeatherMood }) {
  const textures = useMemo(() => getRoadTextures(), [])
  const isWet = mood === 'night' || mood === 'sunset'

  const mainRoadTex = useMemo(() => {
    const t = textures.cyberRoad.clone()
    t.repeat.set(24, 1)
    t.needsUpdate = true
    return t
  }, [textures])

  const crossRoadTex = useMemo(() => {
    const t = textures.cyberRoad.clone()
    t.repeat.set(16, 1)
    t.needsUpdate = true
    return t
  }, [textures])

  // Deterministic procedural cyberpunk skyline towers flanking the avenues
  const towers = useMemo(() => {
    const list: Array<{
      x: number
      z: number
      w: number
      h: number
      d: number
      neon: string
    }> = []
    const palette = ['#22d3ee', '#f97316', '#c084fc', '#38bdf8']
    const xSlots = [-240, -175, -110, -55, 55, 110, 175, 240]
    const zSlots = [-175, -62, 62, 185]
    let idx = 0
    for (const x of xSlots) {
      for (const z of zSlots) {
        idx++
        const h = 26 + ((idx * 23) % 58)
        const w = 22 + ((idx * 11) % 14)
        const d = 22 + ((idx * 13) % 14)
        list.push({
          x,
          z,
          w,
          h,
          d,
          neon: palette[idx % palette.length],
        })
      }
    }
    return list
  }, [])

  const cones = useMemo(() => {
    const list: Array<{ x: number; z: number }> = []
    for (let i = 0; i < 12; i++) {
      list.push({ x: -80 + i * 16, z: -120 + (i % 2 === 0 ? -3.5 : 3.5) })
    }
    return list
  }, [])

  return (
    <group>
      {/* Continuous metropolitan deck & outer energy guardrails */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[260, 0.5, 185]}
          position={[0, -0.5, 5]}
          friction={1.15}
          restitution={0.05}
        />
        <CuboidCollider args={[260, 2, 1]} position={[0, 1.5, -148]} friction={0.04} restitution={0.25} />
        <CuboidCollider args={[260, 2, 1]} position={[0, 1.5, 158]} friction={0.04} restitution={0.25} />
        <CuboidCollider args={[1, 2, 160]} position={[-222, 1.5, 5]} friction={0.04} restitution={0.25} />
        <CuboidCollider args={[1, 2, 160]} position={[222, 1.5, 5]} friction={0.04} restitution={0.25} />
      </RigidBody>

      {/* Dark Urban Wet Plaza Base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 5]} receiveShadow>
        <planeGeometry args={[520, 380]} />
        <meshStandardMaterial
          color={mood === 'day' ? '#1e2430' : '#0b0f1a'}
          roughness={isWet ? 0.18 : 0.72}
          metalness={isWet ? 0.58 : 0.15}
        />
      </mesh>

      {/* Primary Neon Boulevards (z = 0, z = +125, z = -120) */}
      {[0, 125, -120].map((rz) => (
        <mesh key={rz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, rz]} receiveShadow>
          <planeGeometry args={[430, 24]} />
          <meshStandardMaterial
            map={mainRoadTex}
            roughness={isWet ? 0.16 : 0.65}
            metalness={isWet ? 0.6 : 0.15}
          />
        </mesh>
      ))}

      {/* Cross-Town Avenues (x = -200, x = 0, x = +200) */}
      {[-200, 0, 200].map((rx) => (
        <mesh
          key={rx}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[rx, 0.03, 5]}
          receiveShadow
        >
          <planeGeometry args={[280, 22]} />
          <meshStandardMaterial
            map={crossRoadTex}
            roughness={isWet ? 0.16 : 0.65}
            metalness={isWet ? 0.6 : 0.15}
          />
        </mesh>
      ))}

      {/* Glowing Overhead Neon Highway Portals along Main Boulevard (z = 0) */}
      {[-140, -70, 70, 140].map((px, idx) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 4.8, -13]} castShadow>
            <boxGeometry args={[0.7, 9.6, 0.7]} />
            <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 4.8, 13]} castShadow>
            <boxGeometry args={[0.7, 9.6, 0.7]} />
            <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 9.5, 0]}>
            <boxGeometry args={[0.8, 0.5, 26.8]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#22d3ee' : '#f97316'}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Neon Light Tunnel on South Boulevard (z = 125) */}
      {[-60, -30, 0, 30, 60].map((tx) => (
        <mesh key={tx} position={[tx, 0, 125]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[12.5, 0.24, 10, 48, Math.PI]} />
          <meshBasicMaterial
            color={tx % 60 === 0 ? '#f97316' : '#c084fc'}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Procedural Neon Skyscraper Towers */}
      {towers.map((t, idx) => (
        <group key={idx} position={[t.x, 0, t.z]}>
          <mesh position={[0, t.h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[t.w, t.h, t.d]} />
            <meshStandardMaterial
              map={textures.buildingTexture}
              emissiveMap={textures.buildingTexture}
              emissive={mood === 'day' ? '#1e293b' : '#ffffff'}
              emissiveIntensity={mood === 'day' ? 0.15 : 0.72}
              roughness={0.35}
              metalness={0.65}
            />
          </mesh>
          {/* Neon crown accent */}
          <mesh position={[0, t.h + 0.3, 0]}>
            <boxGeometry args={[t.w + 0.3, 0.45, t.d + 0.3]} />
            <meshBasicMaterial color={t.neon} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Neon Jump Ramps + Physics Cones */}
      <JumpRamp position={[110, 0, 0]} rotationY={0} width={8.5} length={18} height={2.0} accent="#22d3ee" />
      <JumpRamp position={[-90, 0, 125]} rotationY={Math.PI} width={8.5} length={18} height={2.0} accent="#c084fc" />
      <KnockableCones cones={cones} accent="#22d3ee" />
    </group>
  )
}
