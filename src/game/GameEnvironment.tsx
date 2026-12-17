import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { LiveTelemetry, QualityPresetSpec, WeatherMood } from './types'
import { publicAsset } from '../utils/publicAsset'

interface GameEnvironmentProps {
  mood: WeatherMood
  quality: QualityPresetSpec
  telemetryRef: MutableRefObject<LiveTelemetry>
}

function GradientSkyDome({
  mood,
  telemetryRef,
}: {
  mood: WeatherMood
  telemetryRef: MutableRefObject<LiveTelemetry>
}) {
  const domeRef = useRef<THREE.Mesh>(null)

  const material = useMemo(() => {
    const palette =
      mood === 'sunset'
        ? {
            top: new THREE.Color('#191738'),
            mid: new THREE.Color('#7c2d52'),
            horizon: new THREE.Color('#fb923c'),
            sunColor: new THREE.Color('#ffedd5'),
            sunDir: new THREE.Vector3(0.72, 0.14, 0.68).normalize(),
            sunGlow: 1.0,
          }
        : mood === 'night'
          ? {
              top: new THREE.Color('#02050d'),
              mid: new THREE.Color('#071228'),
              horizon: new THREE.Color('#132245'),
              sunColor: new THREE.Color('#38bdf8'),
              sunDir: new THREE.Vector3(0.4, 0.45, -0.75).normalize(),
              sunGlow: 0.2,
            }
          : {
              top: new THREE.Color('#2563eb'),
              mid: new THREE.Color('#60a5fa'),
              horizon: new THREE.Color('#dbeafe'),
              sunColor: new THREE.Color('#fffbeb'),
              sunDir: new THREE.Vector3(0.48, 0.72, 0.5).normalize(),
              sunGlow: 0.65,
            }

    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: palette.top },
        uMid: { value: palette.mid },
        uHorizon: { value: palette.horizon },
        uSunColor: { value: palette.sunColor },
        uSunDir: { value: palette.sunDir },
        uSunGlow: { value: palette.sunGlow },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uSunGlow;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uTop, smoothstep(0.2, 0.78, h));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 14.0) * 0.42 * uSunGlow;
          col += uSunColor * smoothstep(0.9975, 0.9994, sunAmt) * 1.9 * uSunGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  }, [mood])

  useFrame(() => {
    if (!domeRef.current) return
    const t = telemetryRef.current
    domeRef.current.position.set(t.posX, t.posY, t.posZ)
  })

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  return (
    <mesh ref={domeRef} material={material} frustumCulled={false}>
      <sphereGeometry args={[760, 24, 16]} />
    </mesh>
  )
}

function RainParticles({
  telemetryRef,
  count,
}: {
  telemetryRef: MutableRefObject<LiveTelemetry>
  count: number
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const drops = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        ox: ((i * 73) % 44) - 22,
        oy: ((i * 37) % 18) + 0.5,
        oz: ((i * 101) % 44) - 22,
        speed: 22 + (i % 7) * 2.5,
      })),
    [count],
  )

  useFrame((_, delta) => {
    if (!meshRef.current) return
    const dt = Math.min(delta, 0.05)
    const t = telemetryRef.current

    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]
      d.oy -= d.speed * dt
      if (d.oy < 0.1) d.oy = 18
      dummy.position.set(t.posX + d.ox, d.oy, t.posZ + d.oz)
      dummy.rotation.set(0, 0, -0.1)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      meshRef.current.setMatrixAt(i, dummy.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, drops.length]} frustumCulled={false}>
      <boxGeometry args={[0.018, 0.72, 0.018]} />
      <meshBasicMaterial color="#93c5fd" transparent opacity={0.38} depthWrite={false} />
    </instancedMesh>
  )
}

export function GameEnvironment({ mood, quality, telemetryRef }: GameEnvironmentProps) {
  const dirLightRef = useRef<THREE.DirectionalLight>(null)
  const lightTarget = useMemo(() => new THREE.Object3D(), [])

  const cfg = useMemo(() => {
    if (mood === 'sunset') {
      return {
        bg: '#3b1f36',
        fog: '#5e3242',
        fogNear: 105,
        fogFar: 490,
        ambient: 0.52,
        hemiSky: '#fdba74',
        hemiGround: '#2e1a36',
        sunColor: '#ff9b54',
        sunIntensity: 2.45,
        sunOffset: [26, 16, 22] as [number, number, number],
        envIntensity: 0.95,
        bloomIntensity: 0.48,
      }
    }
    if (mood === 'night') {
      return {
        bg: '#040711',
        fog: '#060a16',
        fogNear: 65,
        fogFar: 360,
        ambient: 0.22,
        hemiSky: '#1e3a8a',
        hemiGround: '#090d16',
        sunColor: '#7dd3fc',
        sunIntensity: 0.75,
        sunOffset: [18, 24, -14] as [number, number, number],
        envIntensity: 0.65,
        bloomIntensity: 0.75,
      }
    }
    return {
      bg: '#8cc0e8',
      fog: '#a5cde8',
      fogNear: 120,
      fogFar: 520,
      ambient: 0.58,
      hemiSky: '#e0f2fe',
      hemiGround: '#475569',
      sunColor: '#fffbeb',
      sunIntensity: 2.1,
      sunOffset: [22, 34, 18] as [number, number, number],
      envIntensity: 1.05,
      bloomIntensity: 0.25,
    }
  }, [mood])

  // Keep shadow frustum locked tightly around the SU7 for crisp 60fps shadows across large maps
  useFrame(() => {
    const light = dirLightRef.current
    if (!light) return
    const t = telemetryRef.current
    light.position.set(
      t.posX + cfg.sunOffset[0],
      t.posY + cfg.sunOffset[1],
      t.posZ + cfg.sunOffset[2],
    )
    lightTarget.position.set(t.posX, t.posY, t.posZ)
    lightTarget.updateMatrixWorld()
  })

  return (
    <>
      <color attach="background" args={[cfg.bg]} />
      <fog attach="fog" args={[cfg.fog, cfg.fogNear, cfg.fogFar]} />
      <GradientSkyDome mood={mood} telemetryRef={telemetryRef} />

      <ambientLight intensity={cfg.ambient} />
      <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, 0.55]} />

      <primitive object={lightTarget} />
      <directionalLight
        ref={dirLightRef}
        key={quality.shadowMapSize}
        position={cfg.sunOffset}
        target={lightTarget}
        color={cfg.sunColor}
        intensity={cfg.sunIntensity}
        castShadow
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-camera-near={2}
        shadow-camera-far={90}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-bias={-0.0004}
      />

      <Suspense fallback={null}>
        <Environment
          files={publicAsset('models/su7-kit/studio.hdr')}
          environmentIntensity={cfg.envIntensity}
        />
      </Suspense>

      {mood === 'night' && <RainParticles key={quality.rainCount} telemetryRef={telemetryRef} count={quality.rainCount} />}

      {quality.bloom && (
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={cfg.bloomIntensity}
            luminanceThreshold={1.75}
            luminanceSmoothing={0.22}
            mipmapBlur
          />
        </EffectComposer>
      )}
    </>
  )
}
