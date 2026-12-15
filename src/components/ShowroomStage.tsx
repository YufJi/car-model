import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
} from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import type { EnvironmentId } from '../data/su7Config'
import { getCarbonTextures } from '../utils/carbonTexture'
import { publicAsset } from '../utils/publicAsset'

interface ShowroomStageProps {
  environmentId: EnvironmentId
  speedKmh: number
  headlightsOn: boolean
}

function AeroStreamlines({ speedKmh }: { speedKmh: number }) {
  const groupRef = useRef<THREE.Group>(null)
  const particlesRef = useRef<THREE.InstancedMesh>(null)

  // Generate 7 smooth aerodynamic streamlines curving over the SU7 0.195 Cd profile
  const curves = useMemo(() => {
    const zOffsets = [-0.72, -0.45, -0.2, 0, 0.2, 0.45, 0.72]
    return zOffsets.map((z, idx) => {
      const centerBoost = 1 - Math.abs(z) * 0.45
      const yMid = 1.48 * centerBoost + 0.15
      const yHood = 0.88 + (1 - Math.abs(z)) * 0.14
      const pts = [
        new THREE.Vector3(4.8, 0.48 + (idx % 2) * 0.06, z),
        new THREE.Vector3(2.6, 0.72, z * 1.03),
        new THREE.Vector3(1.5, yHood + 0.06, z * 0.98),
        new THREE.Vector3(0.2, yMid + 0.04, z * 0.9),
        new THREE.Vector3(-1.3, 1.42 * centerBoost + 0.14, z * 0.94),
        new THREE.Vector3(-2.55, 1.08, z * 0.98),
        new THREE.Vector3(-4.8, 0.82 + (idx % 2) * 0.06, z * 1.05),
      ]
      return new THREE.CatmullRomCurve3(pts)
    })
  }, [])

  const tubeGeometries = useMemo(
    () => curves.map((c) => new THREE.TubeGeometry(c, 64, 0.006, 6, false)),
    [curves],
  )

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const particleState = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        curveIdx: i % curves.length,
        t: (i / 42 + (i % 7) * 0.13) % 1,
        speed: 0.42 + (i % 5) * 0.08,
      })),
    [curves.length],
  )

  useFrame((_, delta) => {
    if (!particlesRef.current) return
    const dt = Math.min(delta, 0.05)
    const speedMult = 1 + speedKmh / 110

    particleState.forEach((p, i) => {
      p.t = (p.t + p.speed * speedMult * dt) % 1
      const curve = curves[p.curveIdx]
      const pos = curve.getPointAt(p.t)
      const tangent = curve.getTangentAt(p.t)
      dummy.position.copy(pos)
      dummy.lookAt(pos.clone().add(tangent))
      dummy.scale.set(1, 1, 1.8 + speedMult * 0.8)
      dummy.updateMatrix()
      particlesRef.current!.setMatrixAt(i, dummy.matrix)
    })
    particlesRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={groupRef}>
      {tubeGeometries.map((geo, i) => (
        <mesh key={i} geometry={geo}>
          <meshBasicMaterial
            color={i === 3 ? '#38bdf8' : '#06b6d4'}
            transparent
            opacity={0.28}
          />
        </mesh>
      ))}
      <instancedMesh ref={particlesRef} args={[undefined, undefined, particleState.length]}>
        <boxGeometry args={[0.014, 0.014, 0.14]} />
        <meshBasicMaterial color="#67e8f9" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

function SpeedStreaks({ speedKmh, accent }: { speedKmh: number; accent: string }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const streaks = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        x: -10 + (i * 20) / 36 + (i % 3) * 0.4,
        y: 0.02 + (i % 4) * 0.01,
        z: (i % 2 === 0 ? 1 : -1) * (1.35 + ((i * 0.37) % 3.8)),
        len: 0.9 + (i % 5) * 0.5,
      })),
    [],
  )

  useFrame((_, delta) => {
    if (!meshRef.current) return
    const dt = Math.min(delta, 0.05)
    const speedMs = speedKmh / 3.6
    streaks.forEach((s, i) => {
      // Car faces +X so streaks move toward -X
      s.x -= speedMs * dt
      if (s.x < -12) s.x = 12
      dummy.position.set(s.x, s.y, s.z)
      dummy.scale.set(s.len * (0.6 + speedKmh / 140), 1, 1)
      dummy.updateMatrix()
      meshRef.current!.setMatrixAt(i, dummy.matrix)
    })
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  if (speedKmh <= 2) return null

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, streaks.length]}>
      <boxGeometry args={[0.5, 0.008, 0.022]} />
      <meshBasicMaterial
        color={accent}
        transparent
        opacity={Math.min(0.85, 0.25 + speedKmh / 220)}
        toneMapped={false}
      />
    </instancedMesh>
  )
}

export function ShowroomStage({ environmentId, speedKmh }: ShowroomStageProps) {
  const isBright = environmentId === 'studio-bright'
  const isCyber = environmentId === 'cyber-night'
  const isWindTunnel = environmentId === 'wind-tunnel'

  const carbon = useMemo(() => getCarbonTextures(), [])

  const bgColor =
    environmentId === 'studio-bright'
      ? '#e5e9f0'
      : environmentId === 'cyber-night'
        ? '#04050a'
        : environmentId === 'wind-tunnel'
          ? '#060c14'
          : '#07090d'

  const accentColor = isCyber ? '#f97316' : '#22d3ee'

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[bgColor, 10, 28]} />

      {/* Base Studio Lighting */}
      <ambientLight intensity={isBright ? 0.65 : isCyber ? 0.22 : 0.35} />
      <directionalLight
        position={[6, 9, 5]}
        intensity={isBright ? 1.8 : isCyber ? 0.9 : 1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={25}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0002}
      />
      <directionalLight
        position={[-6, 4, -5]}
        intensity={isBright ? 0.8 : 0.75}
        color={isCyber ? '#38bdf8' : '#cbd5e1'}
      />

      {/* Automotive Studio Environment: official studio.hdr for primary studios + procedural Lightformers for cyber/wind-tunnel */}
      {isCyber || isWindTunnel ? (
        <Environment resolution={256} frames={1}>
          <group rotation={[-Math.PI / 3, 0, 1]}>
            <Lightformer
              form="rect"
              intensity={2.2}
              color="#f1f5f9"
              scale={[10, 2.2, 1]}
              position={[0, 5, -2]}
              rotation={[Math.PI / 2, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.55}
              color={isCyber ? '#38bdf8' : '#e2e8f0'}
              scale={[8, 1.4, 1]}
              position={[0, 4.5, 3]}
              rotation={[Math.PI / 2, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={isCyber ? 2.6 : 1.7}
              color={isCyber ? '#fb923c' : '#38bdf8'}
              scale={[10, 0.8, 1]}
              position={[-6, 2, 0]}
              rotation={[0, Math.PI / 2, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.55}
              color="#ffffff"
              scale={[10, 0.8, 1]}
              position={[6, 2, 0]}
              rotation={[0, -Math.PI / 2, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.35}
              color={isCyber ? '#22d3ee' : '#e2e8f0'}
              scale={[14, 2.8, 1]}
              position={[0, 1.4, 6]}
              rotation={[0, Math.PI, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.35}
              color={isCyber ? '#fb923c' : '#e2e8f0'}
              scale={[14, 2.8, 1]}
              position={[0, 1.4, -6]}
              rotation={[0, 0, 0]}
            />
            <Lightformer
              form="ring"
              intensity={1.35}
              color={isCyber ? '#f97316' : '#ffffff'}
              scale={4}
              position={[0, 3.5, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            />
          </group>
        </Environment>
      ) : (
        <Suspense fallback={null}>
          <Environment
            files={publicAsset('models/su7-kit/studio.hdr')}
            environmentIntensity={isBright ? 1.15 : 0.95}
          />
        </Suspense>
      )}

      {/* Reflective Showroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <circleGeometry args={[24, 64]} />
        <MeshReflectorMaterial
          blur={[320, 90]}
          resolution={512}
          mixBlur={0.9}
          mixStrength={isBright ? 0.35 : 0.72}
          roughness={isBright ? 0.65 : 0.38}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color={isBright ? '#dce2eb' : '#090c12'}
          metalness={isBright ? 0.15 : 0.68}
          map={environmentId === 'track-dark' ? carbon.colorMap : undefined}
          mirror={isBright ? 0.25 : 0.62}
        />
      </mesh>

      {/* Ground Contact Shadow */}
      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={isBright ? 0.55 : 0.75}
        scale={10}
        blur={1.8}
        far={2.4}
      />

      {/* Turntable / Pit Grid Rings */}
      {!isBright && (
        <group position={[0, 0.004, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[2.95, 2.98, 96]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={isCyber ? 0.85 : 0.38}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.4, 3.415, 96]} />
            <meshBasicMaterial
              color={isCyber ? '#22d3ee' : '#64748b'}
              transparent
              opacity={isCyber ? 0.45 : 0.22}
            />
          </mesh>
        </group>
      )}

      {/* Racing Grid Lines for Track Dark & Wind Tunnel */}
      {(environmentId === 'track-dark' || isWindTunnel) && (
        <gridHelper
          args={[32, 32, isWindTunnel ? '#0e7490' : '#1e293b', '#0f172a']}
          position={[0, 0.003, 0]}
        />
      )}

      {/* Cyber Night Overhead Neon Portal */}
      {isCyber && (
        <group position={[0, 0, 0]}>
          <mesh position={[0, 2.35, -3.2]}>
            <torusGeometry args={[2.9, 0.02, 12, 72, Math.PI]} />
            <meshBasicMaterial color="#f97316" toneMapped={false} />
          </mesh>
          <mesh position={[0, 2.35, 3.2]}>
            <torusGeometry args={[2.9, 0.02, 12, 72, Math.PI]} />
            <meshBasicMaterial color="#22d3ee" toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* Aerodynamic Wind Tunnel Streamlines */}
      {isWindTunnel && <AeroStreamlines speedKmh={speedKmh} />}

      {/* Speed Streaks during Wheel Driving Simulation */}
      <SpeedStreaks speedKmh={speedKmh} accent={accentColor} />

      {/* Post-processing Bloom for crisp Headlights / Taillights / Neon */}
      <EffectComposer multisampling={4}>
        <Bloom
          intensity={isBright ? 0.2 : 0.55}
          luminanceThreshold={1.85}
          luminanceSmoothing={0.2}
          mipmapBlur
        />
      </EffectComposer>
    </>
  )
}
