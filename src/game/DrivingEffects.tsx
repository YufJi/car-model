import { useMemo, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { LiveTelemetry } from './types'

const MAX_SKIDS = 240
const MAX_SMOKE = 96
const MAX_STREAKS = 36
const MAX_DUST = 110

/**
 * High-FPS InstancedMesh visual feedback:
 * - Rear-wheel rubber skidmarks on drift / hard braking
 * - Volumetric-feel drift tire smoke puffs
 * - High-speed & Boost aerodynamic energy streaks
 */
export function DrivingEffects({
  telemetryRef,
}: {
  telemetryRef: MutableRefObject<LiveTelemetry>
}) {
  const skidRef = useRef<THREE.InstancedMesh>(null)
  const smokeRef = useRef<THREE.InstancedMesh>(null)
  const streakRef = useRef<THREE.InstancedMesh>(null)
  const dustRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const skidCursor = useRef(0)
  const skidCooldown = useRef(0)
  const smokeCooldown = useRef(0)
  const dustCooldown = useRef(0)

  const smokePool = useMemo(
    () =>
      Array.from({ length: MAX_SMOKE }, () => ({
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 10,
        life: 1,
        scale: 0.01,
      })),
    [],
  )
  const smokeCursor = useRef(0)

  const dustPool = useMemo(
    () =>
      Array.from({ length: MAX_DUST }, () => ({
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 10,
        life: 1,
      })),
    [],
  )
  const dustCursor = useRef(0)
  const dustColor = useMemo(() => new THREE.Color(), [])
  const dustReadyRef = useRef(false)

  const streakPool = useMemo(
    () =>
      Array.from({ length: MAX_STREAKS }, (_, i) => ({
        localX: ((i * 19) % 24) - 8,
        localY: 0.35 + ((i * 7) % 18) * 0.14,
        localZ: (i % 2 === 0 ? 1 : -1) * (1.4 + ((i * 13) % 34) * 0.12),
      })),
    [],
  )

  // Initialize skidmarks offscreen
  const initializedRef = useRef(false)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = telemetryRef.current

    if (!initializedRef.current && skidRef.current) {
      dummy.position.set(0, -50, 0)
      dummy.scale.set(0.01, 0.01, 0.01)
      dummy.updateMatrix()
      for (let i = 0; i < MAX_SKIDS; i++) {
        skidRef.current.setMatrixAt(i, dummy.matrix)
      }
      skidRef.current.instanceMatrix.needsUpdate = true
      initializedRef.current = true
    }

    if (!dustReadyRef.current && dustRef.current) {
      dummy.position.set(0, -50, 0)
      dummy.scale.set(0.001, 0.001, 0.001)
      dummy.updateMatrix()
      for (let i = 0; i < MAX_DUST; i++) {
        dustRef.current.setMatrixAt(i, dummy.matrix)
        dustRef.current.setColorAt(i, dustColor.set('#cbb99a'))
      }
      dustRef.current.instanceMatrix.needsUpdate = true
      if (dustRef.current.instanceColor) dustRef.current.instanceColor.needsUpdate = true
      dustReadyRef.current = true
    }

    // 1. Stamp rear-tire skidmarks when drifting or hard braking
    skidCooldown.current -= dt
    const shouldMark =
      t.speedKmh > 18 &&
      (t.surface === 'asphalt' || t.surface === 'concrete' || t.surface === 'curb') &&
      (t.drifting || t.handbraking || (t.braking && t.speedKmh > 65))
    if (shouldMark && skidCooldown.current <= 0 && skidRef.current) {
      skidCooldown.current = 0.025
      for (const idx of [2, 3]) {
        const wc = t.wheelContacts[idx]
        if (!wc.inContact) continue
        dummy.position.set(wc.x, wc.y + 0.038, wc.z)
        dummy.rotation.set(-Math.PI / 2, 0, -t.headingRad)
        dummy.scale.set(1.15, 0.34, 1)
        dummy.updateMatrix()
        skidRef.current.setMatrixAt(skidCursor.current, dummy.matrix)
        skidCursor.current = (skidCursor.current + 1) % MAX_SKIDS
      }
      skidRef.current.instanceMatrix.needsUpdate = true
    }

    // 2. Spawn & integrate drift tire smoke puffs
    smokeCooldown.current -= dt
    if (
      (t.drifting || (t.handbraking && t.speedKmh > 25)) &&
      t.surface !== 'gravel' &&
      t.surface !== 'grass' &&
      smokeCooldown.current <= 0
    ) {
      smokeCooldown.current = 0.032
      for (const idx of [2, 3]) {
        const wc = t.wheelContacts[idx]
        if (!wc.inContact) continue
        const p = smokePool[smokeCursor.current]
        p.x = wc.x + (Math.random() - 0.5) * 0.25
        p.y = wc.y + 0.16
        p.z = wc.z + (Math.random() - 0.5) * 0.25
        p.vx = (Math.random() - 0.5) * 0.9
        p.vy = 0.8 + Math.random() * 0.7
        p.vz = (Math.random() - 0.5) * 0.9
        p.age = 0
        p.life = 0.65 + Math.random() * 0.35
        smokeCursor.current = (smokeCursor.current + 1) % MAX_SMOKE
      }
    }

    if (smokeRef.current) {
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = smokePool[i]
        if (p.age < p.life) {
          p.age += dt
          const ratio = p.age / p.life
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.z += p.vz * dt
          const sc = (0.28 + ratio * 1.15) * (1 - ratio * 0.35)
          dummy.position.set(p.x, p.y, p.z)
          dummy.rotation.set(0, 0, 0)
          dummy.scale.set(sc, sc * 0.75, sc)
        } else {
          dummy.position.set(0, -50, 0)
          dummy.scale.set(0.001, 0.001, 0.001)
        }
        dummy.updateMatrix()
        smokeRef.current.setMatrixAt(i, dummy.matrix)
      }
      smokeRef.current.instanceMatrix.needsUpdate = true
    }

    // 2.5 Gravel / grass rooster-tail dust clouds when running off the paved surface
    dustCooldown.current -= dt
    if (
      t.dustIntensity > 0.06 &&
      t.speedKmh > 5 &&
      dustCooldown.current <= 0
    ) {
      dustCooldown.current = 0.038
      dustColor.set(
        t.surface === 'gravel'
          ? '#d8c7a6'
          : t.surface === 'grass'
            ? '#9aa979'
            : '#cbd5e1',
      )
      for (const idx of [2, 3]) {
        const wc = t.wheelContacts[idx]
        if (!wc.inContact) continue
        const p = dustPool[dustCursor.current]
        p.x = wc.x + (Math.random() - 0.5) * 0.4
        p.y = wc.y + 0.12
        p.z = wc.z + (Math.random() - 0.5) * 0.4
        p.vx = -t.signedSpeedMs * 0.06 + (Math.random() - 0.5) * 1.4
        p.vy = 1.1 + Math.random() * 1.3
        p.vz = (Math.random() - 0.5) * 1.4
        p.age = 0
        p.life = 0.55 + Math.random() * 0.55
        dustRef.current?.setColorAt(dustCursor.current, dustColor)
        dustCursor.current = (dustCursor.current + 1) % MAX_DUST
      }
      if (dustRef.current?.instanceColor) dustRef.current.instanceColor.needsUpdate = true
    }

    if (dustRef.current) {
      for (let i = 0; i < MAX_DUST; i++) {
        const p = dustPool[i]
        if (p.age < p.life) {
          p.age += dt
          const ratio = Math.min(1, p.age / p.life)
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.z += p.vz * dt
          p.vy *= 1 - dt * 0.6
          const sc = (0.22 + ratio * 1.05) * (1 - ratio * 0.6)
          dummy.position.set(p.x, p.y, p.z)
          dummy.rotation.set(0, 0, 0)
          dummy.scale.set(sc, sc * 0.62, sc)
        } else {
          dummy.position.set(0, -50, 0)
          dummy.scale.set(0.001, 0.001, 0.001)
        }
        dummy.updateMatrix()
        dustRef.current.setMatrixAt(i, dummy.matrix)
      }
      dustRef.current.instanceMatrix.needsUpdate = true
    }

    // 3. High-speed / Boost aerodynamic streaks around the SU7
    if (streakRef.current) {
      const showStreaks = t.speedKmh > 110 || t.boostActive
      const cosH = Math.cos(t.headingRad)
      const sinH = Math.sin(t.headingRad)
      const moveSpeed = Math.max(24, Math.abs(t.signedSpeedMs) * 1.65)

      for (let i = 0; i < MAX_STREAKS; i++) {
        const s = streakPool[i]
        if (showStreaks) {
          s.localX -= moveSpeed * dt
          if (s.localX < -14) s.localX = 14
          const wx = t.posX + s.localX * cosH + s.localZ * sinH
          const wz = t.posZ - s.localX * sinH + s.localZ * cosH
          dummy.position.set(wx, t.posY + s.localY, wz)
          dummy.rotation.set(0, t.headingRad, 0)
          const len = t.boostActive ? 2.8 : 1.5
          dummy.scale.set(len, 1, 1)
        } else {
          dummy.position.set(0, -50, 0)
          dummy.scale.set(0.001, 0.001, 0.001)
        }
        dummy.updateMatrix()
        streakRef.current.setMatrixAt(i, dummy.matrix)
      }
      streakRef.current.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <instancedMesh ref={skidRef} args={[undefined, undefined, MAX_SKIDS]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          color="#0a0c10"
          transparent
          opacity={0.52}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      <instancedMesh ref={smokeRef} args={[undefined, undefined, MAX_SMOKE]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.5, 1]} />
        <meshStandardMaterial
          color="#cbd5e1"
          transparent
          opacity={0.34}
          roughness={1}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh ref={streakRef} args={[undefined, undefined, MAX_STREAKS]} frustumCulled={false}>
        <boxGeometry args={[1.1, 0.02, 0.025]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.55}
          toneMapped={false}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh ref={dustRef} args={[undefined, undefined, MAX_DUST]} frustumCulled={false}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.22}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  )
}
