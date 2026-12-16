import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { WeatherMood } from '../types'
import { getRoadTextures } from '../roadTextures'
import { JumpRamp, KnockableCones } from './PhysicsProps'

export function CoastalHighwayMap({ mood }: { mood: WeatherMood }) {
  const textures = useMemo(() => getRoadTextures(), [])
  const isWet = mood === 'night'

  const bridgeTex = useMemo(() => {
    const t = textures.highwayRoad.clone()
    t.repeat.set(30, 1)
    t.needsUpdate = true
    return t
  }, [textures])

  const tunnelRoadTex = useMemo(() => {
    const t = textures.highwayRoad.clone()
    t.repeat.set(28, 1)
    t.needsUpdate = true
    return t
  }, [textures])

  const oceanColor =
    mood === 'night' ? '#041226' : mood === 'sunset' ? '#134066' : '#0b5c8c'

  const cones = useMemo(() => {
    const list: Array<{ x: number; z: number }> = []
    for (let i = 0; i < 10; i++) {
      list.push({ x: -120 + i * 26, z: -6.5 })
    }
    return list
  }, [])

  const cliffBlocks = useMemo(
    () => [
      { x: -165, z: -165, w: 90, h: 38, d: 52 },
      { x: -85, z: -172, w: 80, h: 46, d: 58 },
      { x: 0, z: -178, w: 120, h: 52, d: 64 },
      { x: 95, z: -170, w: 85, h: 44, d: 56 },
      { x: 185, z: -162, w: 95, h: 34, d: 50 },
      { x: -290, z: -90, w: 42, h: 28, d: 110 },
      { x: 290, z: -90, w: 42, h: 28, d: 110 },
    ],
    [],
  )

  const palms = useMemo(() => {
    const arr: Array<[number, number]> = []
    for (let x = -245; x <= 245; x += 28) {
      if (Math.abs(x) < 110) continue // bridge section over water
      arr.push([x, -26])
      arr.push([x + 12, -52])
    }
    return arr
  }, [])

  return (
    <group>
      {/* Continuous smooth drivable coastal deck & guardrails */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[310, 0.5, 175]}
          position={[0, -0.5, -62]}
          friction={1.2}
          restitution={0.05}
        />
        {/* South ocean bridge guardrail (z = +18) */}
        <CuboidCollider args={[310, 1.8, 0.8]} position={[0, 1.2, 18.5]} friction={0.04} restitution={0.25} />
        {/* North cliff wall boundary (z = -142) */}
        <CuboidCollider args={[310, 3, 1]} position={[0, 2, -142]} friction={0.04} restitution={0.25} />
        {/* East / West turnaround plaza walls */}
        <CuboidCollider args={[1, 2, 165]} position={[-286, 1.5, -62]} friction={0.04} restitution={0.25} />
        <CuboidCollider args={[1, 2, 165]} position={[286, 1.5, -62]} friction={0.04} restitution={0.25} />
      </RigidBody>

      {/* Endless Sparkling Azure Ocean */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.45, 220]}>
        <planeGeometry args={[1800, 900]} />
        <meshStandardMaterial
          color={oceanColor}
          roughness={mood === 'sunset' ? 0.16 : 0.22}
          metalness={0.55}
        />
      </mesh>

      {/* Coastal Sand & Shoreline Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -62]} receiveShadow>
        <planeGeometry args={[590, 176]} />
        <meshStandardMaterial
          color={mood === 'night' ? '#1c2330' : mood === 'sunset' ? '#b89674' : '#cbb28e'}
          roughness={0.92}
        />
      </mesh>

      {/* Main 540m Coastal Boulevard & Bridge Deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[550, 26]} />
        <meshStandardMaterial
          map={bridgeTex}
          roughness={isWet ? 0.2 : 0.72}
          metalness={isWet ? 0.45 : 0.1}
        />
      </mesh>

      {/* Inland Scenic Mountain Return Highway & Turnaround Ends */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -124]} receiveShadow>
        <planeGeometry args={[520, 22]} />
        <meshStandardMaterial
          map={tunnelRoadTex}
          roughness={isWet ? 0.22 : 0.74}
          metalness={isWet ? 0.4 : 0.1}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-258, 0.015, -62]} receiveShadow>
        <planeGeometry args={[52, 152]} />
        <meshStandardMaterial
          map={textures.asphaltColor}
          roughness={isWet ? 0.24 : 0.8}
          metalness={isWet ? 0.4 : 0.08}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[258, 0.015, -62]} receiveShadow>
        <planeGeometry args={[52, 152]} />
        <meshStandardMaterial
          map={textures.asphaltColor}
          roughness={isWet ? 0.24 : 0.8}
          metalness={isWet ? 0.4 : 0.08}
        />
      </mesh>

      {/* Cable-Stayed Ocean Bridge Towers & Stay Cables */}
      {[-75, 75].map((tx) => (
        <group key={tx} position={[tx, 0, 0]}>
          {[-14.5, 14.5].map((tz) => (
            <group key={tz} position={[0, 0, tz]}>
              <mesh position={[0, 17, 0]} castShadow>
                <boxGeometry args={[2.2, 34, 1.8]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.35} />
              </mesh>
              {/* Stay cables fanning forward & backward */}
              {[-1, 1].map((dir) =>
                [18, 32, 46, 60].map((span) => {
                  const len = Math.hypot(span, 26)
                  const ang = Math.atan2(26, span) * dir
                  return (
                    <mesh
                      key={`${dir}-${span}`}
                      position={[(dir * span) / 2, 14, 0]}
                      rotation={[0, 0, ang]}
                    >
                      <cylinderGeometry args={[0.07, 0.07, len, 6]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
                    </mesh>
                  )
                }),
              )}
            </group>
          ))}
          {/* Upper crossbeam + glowing beacon strip */}
          <mesh position={[0, 29, 0]} castShadow>
            <boxGeometry args={[1.8, 2.0, 31]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.38} metalness={0.35} />
          </mesh>
          <mesh position={[0, 34.4, 0]}>
            <boxGeometry args={[0.8, 0.4, 30]} />
            <meshBasicMaterial color={mood === 'sunset' ? '#fb923c' : '#38bdf8'} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Ocean Side Bridge Guardrail with Reflective Posts */}
      <mesh position={[0, 0.85, 17.6]}>
        <boxGeometry args={[560, 0.5, 0.4]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.15, 17.6]}>
        <boxGeometry args={[560, 0.08, 0.12]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>

      {/* Scenic Arched Cliff Tunnel along Inland Highway (z = -124) */}
      <group position={[0, 0, -124]}>
        <mesh position={[0, 4.5, -13]} castShadow>
          <boxGeometry args={[126, 9, 2.2]} />
          <meshStandardMaterial color="#334155" roughness={0.85} />
        </mesh>
        <mesh position={[0, 4.5, 13]} castShadow>
          <boxGeometry args={[126, 9, 2.2]} />
          <meshStandardMaterial color="#334155" roughness={0.85} />
        </mesh>
        <mesh position={[0, 9.2, 0]} castShadow>
          <boxGeometry args={[126, 1.6, 28]} />
          <meshStandardMaterial color="#1e293b" roughness={0.85} />
        </mesh>
        {/* Illuminated Tunnel Overhead Light Strips */}
        {[-48, -24, 0, 24, 48].map((lx) => (
          <mesh key={lx} position={[lx, 8.2, 0]}>
            <boxGeometry args={[8, 0.16, 14]} />
            <meshBasicMaterial color="#fef08a" toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Coastal Mountain Cliffs */}
      {cliffBlocks.map((c, idx) => (
        <mesh key={idx} position={[c.x, c.h / 2 - 1, c.z]} castShadow receiveShadow>
          <boxGeometry args={[c.w, c.h, c.d]} />
          <meshStandardMaterial
            color={mood === 'night' ? '#161f2e' : mood === 'sunset' ? '#5c4b47' : '#4a5562'}
            roughness={0.92}
          />
        </mesh>
      ))}

      {/* Stylized Coastal Trees */}
      {palms.map(([tx, tz], idx) => (
        <group key={idx} position={[tx, 0, tz]}>
          <mesh position={[0, 3.2, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.3, 6.4, 7]} />
            <meshStandardMaterial color="#5c4033" roughness={0.9} />
          </mesh>
          <mesh position={[0, 6.8, 0]} castShadow>
            <coneGeometry args={[2.3, 3.8, 7]} />
            <meshStandardMaterial
              color={mood === 'night' ? '#0f2d24' : '#2d6a4f'}
              roughness={0.85}
            />
          </mesh>
        </group>
      ))}

      {/* Scenic Bridge Jump Ramp + Cones */}
      <JumpRamp position={[185, 0, -52]} rotationY={0} width={8.5} length={18} height={1.9} accent="#38bdf8" />
      <KnockableCones cones={cones} accent="#f97316" />
    </group>
  )
}
