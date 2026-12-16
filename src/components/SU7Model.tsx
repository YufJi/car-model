import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { SU7_HOTSPOTS, type HotspotItem } from '../data/su7Config'
import { resolveKitConfiguration } from '../kit/configEngine'
import { Su7KitAssembler } from '../kit/assembler'
import type { Su7KitBundle } from '../kit/types'
import type { CarViewerState } from '../types/car'
import { publicAsset } from '../utils/publicAsset'

interface SU7ModelProps {
  state: CarViewerState
  hidden?: boolean
  onSelectHotspot: (hotspot: HotspotItem) => void
  onModelLoaded?: (info: { name: string; meshCount: number }) => void
  onModelError?: (err: string) => void
}

interface CustomModelRef {
  root: THREE.Group
  allMaterials: THREE.Material[]
}

const WHEEL_RADIUS = 0.375
let cachedBundlePromise: Promise<Su7KitBundle> | null = null

function fetchKitBundle(): Promise<Su7KitBundle> {
  if (!cachedBundlePromise) {
    cachedBundlePromise = fetch(publicAsset('data/su7-kit-data.json')).then((res) => {
      if (!res.ok) throw new Error(`配置数据包加载失败 (${res.status})`)
      return res.json() as Promise<Su7KitBundle>
    })
  }
  return cachedBundlePromise
}

export function SU7Model({
  state,
  hidden = false,
  onSelectHotspot,
  onModelLoaded,
  onModelError,
}: SU7ModelProps) {
  const { gl } = useThree()
  const [assembler, setAssembler] = useState<Su7KitAssembler | null>(null)
  const [customModel, setCustomModel] = useState<CustomModelRef | null>(null)
  const [loading, setLoading] = useState(true)

  const resolved = useMemo(() => resolveKitConfiguration(state), [state])
  const styleSignature = useMemo(
    () => `${resolved.styleKeys.join('|')}::${state.paintFinish}`,
    [resolved.styleKeys, state.paintFinish],
  )

  const suspensionOffsetRef = useRef(0)
  const wingProgressRef = useRef(0)
  const cabinRevealRef = useRef(0)
  const wheelAngleRef = useRef(0)
  const frontDoorProgressRef = useRef(0)
  const rearDoorProgressRef = useRef(0)
  const frunkProgressRef = useRef(0)
  const trunkProgressRef = useRef(0)

  const headlampLeftRef = useRef<THREE.SpotLight>(null)
  const headlampRightRef = useRef<THREE.SpotLight>(null)
  const headlampTargetLeft = useMemo(() => new THREE.Object3D(), [])
  const headlampTargetRight = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    headlampTargetLeft.position.set(16, 0.02, 1.45)
    headlampTargetRight.position.set(16, 0.02, -1.45)
  }, [headlampTargetLeft, headlampTargetRight])

  // Load stock SU7 Kit master GLB OR user-uploaded custom GLB
  useEffect(() => {
    let cancelled = false
    let localAssembler: Su7KitAssembler | null = null
    setLoading(true)

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const draco = new DRACOLoader()
    draco.setDecoderPath(publicAsset('draco/gltf/'))
    loader.setDRACOLoader(draco)

    if (!state.customModelUrl) {
      setCustomModel(null)
      Promise.all([
        fetchKitBundle(),
        loader.loadAsync(publicAsset('models/su7-kit/carModel.glb')),
      ])
        .then(([bundle, gltf]) => {
          if (cancelled) return
          const asm = new Su7KitAssembler(gltf, bundle, gl)
          localAssembler = asm
          asm.applyStyles(
            resolved.styleKeys,
            resolved.paint.materialKey,
            state.paintFinish,
          )
          asm.setLightStates(state.headlightsOn, state.taillightsOn, state.brakingOn)
          asm.factory.setWireframe(state.wireframeMode)
          setAssembler(asm)
          setLoading(false)
          onModelLoaded?.({
            name: `新一代 ${resolved.grade.shortName} 全选配母体 (v${bundle.version})`,
            meshCount: asm.meshCount,
          })
        })
        .catch((err) => {
          if (cancelled) return
          setLoading(false)
          const msg = err instanceof Error ? err.message : 'SU7 模型加载失败'
          onModelError?.(msg)
        })
    } else {
      setAssembler(null)
      loader
        .loadAsync(state.customModelUrl)
        .then((gltf) => {
          if (cancelled) return
          const root = new THREE.Group()
          const container = new THREE.Group()
          container.add(gltf.scene)
          container.updateMatrixWorld(true)

          const box = new THREE.Box3().setFromObject(container)
          const size = new THREE.Vector3()
          box.getSize(size)
          const maxDim = Math.max(size.x, size.y, size.z, 0.001)
          container.scale.setScalar(4.98 / maxDim)
          container.updateMatrixWorld(true)
          const scaledBox = new THREE.Box3().setFromObject(container)
          const center = new THREE.Vector3()
          scaledBox.getCenter(center)
          container.position.set(-center.x, -scaledBox.min.y, -center.z)
          root.add(container)

          const allMaterials: THREE.Material[] = []
          let meshCount = 0
          container.traverse((n) => {
            if (n instanceof THREE.Mesh) {
              meshCount++
              n.castShadow = true
              n.receiveShadow = true
              if (Array.isArray(n.material)) allMaterials.push(...n.material)
              else if (n.material) allMaterials.push(n.material)
            }
          })

          setCustomModel({ root, allMaterials })
          setLoading(false)
          onModelLoaded?.({
            name: state.customModelName ?? '自定义 3D 车模',
            meshCount,
          })
        })
        .catch((err) => {
          if (cancelled) return
          setLoading(false)
          const msg = err instanceof Error ? err.message : '自定义模型加载失败'
          onModelError?.(msg)
        })
    }

    return () => {
      cancelled = true
      draco.dispose()
      if (localAssembler) {
        localAssembler.dispose()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.customModelUrl, gl])

  // Apply live configurator style rules (grade / paint / wheel / caliper / interior / packages)
  useEffect(() => {
    if (!assembler) return
    assembler.applyStyles(
      resolved.styleKeys,
      resolved.paint.materialKey,
      state.paintFinish,
    )
    assembler.factory.setWireframe(state.wireframeMode)
  }, [assembler, styleSignature, resolved.paint.materialKey, resolved.styleKeys, state.paintFinish, state.wireframeMode])

  // Apply headlight / taillight / braking bulb states
  useEffect(() => {
    if (!assembler) return
    assembler.setLightStates(state.headlightsOn, state.taillightsOn, state.brakingOn)
  }, [assembler, state.headlightsOn, state.taillightsOn, state.brakingOn])

  // Apply wireframe mode
  useEffect(() => {
    if (assembler) {
      assembler.factory.setWireframe(state.wireframeMode)
    } else if (customModel) {
      for (const mat of customModel.allMaterials) {
        if ('wireframe' in mat) {
          ;(mat as THREE.MeshStandardMaterial).wireframe = state.wireframeMode
        }
      }
    }
  }, [assembler, customModel, state.wireframeMode])

  // Frame-by-frame smooth transitions for suspension, 7 native GLB animations, cabin reveal, wheel spin & headlights
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)

    if (assembler) {
      // 1. Air suspension height
      const targetSusp =
        state.suspensionMode === 'comfort'
          ? 0.028
          : state.suspensionMode === 'track'
            ? -0.028
            : 0
      suspensionOffsetRef.current = THREE.MathUtils.lerp(
        suspensionOffsetRef.current,
        targetSusp,
        dt * 6,
      )
      assembler.bodyGroup.position.y = suspensionOffsetRef.current

      // 2. Native electric rear spoiler animation (empennage)
      const effectiveWingTarget = !resolved.hasElectricSpoiler
        ? 0.0
        : state.wingMode === 'track' || state.speedKmh >= 140
          ? 1.0
          : state.wingMode === 'cruise' || state.speedKmh >= 60
            ? 0.55
            : 0.0
      wingProgressRef.current = THREE.MathUtils.lerp(
        wingProgressRef.current,
        effectiveWingTarget,
        dt * 4.5,
      )
      assembler.setAnimationProgress('empennage', wingProgressRef.current)

      // 3. Native 4-door, frunk (bonnet), and trunk animations
      const targetFrontDoor =
        state.doorsOpen === 'front' || state.doorsOpen === 'all' ? 1 : 0
      const targetRearDoor = state.doorsOpen === 'all' ? 1 : 0
      frontDoorProgressRef.current = THREE.MathUtils.lerp(
        frontDoorProgressRef.current,
        targetFrontDoor,
        dt * 4.5,
      )
      rearDoorProgressRef.current = THREE.MathUtils.lerp(
        rearDoorProgressRef.current,
        targetRearDoor,
        dt * 4.5,
      )
      frunkProgressRef.current = THREE.MathUtils.lerp(
        frunkProgressRef.current,
        state.frunkOpen ? 1 : 0,
        dt * 4.0,
      )
      trunkProgressRef.current = THREE.MathUtils.lerp(
        trunkProgressRef.current,
        state.trunkOpen ? 1 : 0,
        dt * 4.0,
      )

      assembler.setAnimationProgress('doorLF', frontDoorProgressRef.current)
      assembler.setAnimationProgress('doorRF', frontDoorProgressRef.current)
      assembler.setAnimationProgress('doorLB', rearDoorProgressRef.current)
      assembler.setAnimationProgress('doorRB', rearDoorProgressRef.current)
      assembler.setAnimationProgress('bonnet', frunkProgressRef.current)
      assembler.setAnimationProgress('trunk', trunkProgressRef.current)
      assembler.flushAnimations()

      // 4. Cabin X-Ray reveal
      const targetReveal = state.cabinReveal ? 1 : 0
      cabinRevealRef.current = THREE.MathUtils.lerp(
        cabinRevealRef.current,
        targetReveal,
        dt * 6,
      )
      assembler.factory.applyCabinReveal(
        cabinRevealRef.current,
        state.cameraPreset === 'cockpit',
      )

      // 5. Synchronized 4-wheel rim + tire + brake rotor spin
      if (state.speedKmh > 0) {
        const speedMs = state.speedKmh / 3.6
        wheelAngleRef.current =
          (wheelAngleRef.current + (speedMs * dt) / WHEEL_RADIUS) % (Math.PI * 2)
        assembler.setWheelSpinAngle(wheelAngleRef.current)
      }
    }

    // 6. Real SpotLight intensity smoothing
    const targetLight = !hidden && state.headlightsOn ? 85 : 0
    if (headlampLeftRef.current) {
      headlampLeftRef.current.intensity = THREE.MathUtils.lerp(
        headlampLeftRef.current.intensity,
        targetLight,
        dt * 10,
      )
    }
    if (headlampRightRef.current) {
      headlampRightRef.current.intensity = THREE.MathUtils.lerp(
        headlampRightRef.current.intensity,
        targetLight,
        dt * 10,
      )
    }
  })

  if (loading && !assembler && !customModel) {
    if (hidden) return null
    return (
      <Html center>
        <div className="carbon-panel border border-cyan-400/40 px-5 py-3 rounded-xl flex items-center gap-3 shadow-2xl">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
          <span className="text-xs font-mono tracking-widest text-cyan-200 uppercase">
            Loading New Xiaomi SU7 Master 3D Kit...
          </span>
        </div>
      </Html>
    )
  }

  const activeRoot = assembler?.root ?? customModel?.root ?? null
  if (!activeRoot) return null

  const isStock = Boolean(assembler)

  return (
    <group visible={!hidden}>
      <primitive object={activeRoot} />

      {/* Subtle cabin fill & 256-color ambient accent lighting */}
      {isStock && !hidden && (
        <group position={[0, suspensionOffsetRef.current, 0]}>
          <pointLight
            position={[-0.15, 1.24, 0]}
            color="#f1f5f9"
            intensity={0.55}
            distance={2.6}
            decay={2}
          />
          <pointLight
            position={[0.3, 0.56, 0]}
            color={state.ambientColor}
            intensity={0.42}
            distance={1.8}
            decay={2}
          />
        </group>
      )}

      {/* Headlight projection beams */}
      <primitive object={headlampTargetLeft} />
      <primitive object={headlampTargetRight} />
      <spotLight
        ref={headlampLeftRef}
        position={[2.32, 0.72, 0.72]}
        target={headlampTargetLeft}
        color="#e6f6ff"
        intensity={state.headlightsOn ? 85 : 0}
        distance={35}
        angle={0.42}
        penumbra={0.75}
        decay={1.4}
      />
      <spotLight
        ref={headlampRightRef}
        position={[2.32, 0.72, -0.72]}
        target={headlampTargetRight}
        color="#e6f6ff"
        intensity={state.headlightsOn ? 85 : 0}
        distance={35}
        angle={0.42}
        penumbra={0.75}
        decay={1.4}
      />

      {/* Tail halo ambient red ground bounce */}
      {!hidden && (state.taillightsOn || state.brakingOn) && (
        <pointLight
          position={[-2.68, 0.36, 0]}
          color="#ff1e2d"
          intensity={state.brakingOn ? 3.2 : 0.9}
          distance={1.8}
          decay={2}
        />
      )}

      {/* Interactive 3D Hotspots */}
      {isStock &&
        !hidden &&
        state.showHotspots &&
        state.cameraPreset !== 'cockpit' &&
        state.cameraPreset !== 'wheel' &&
        SU7_HOTSPOTS.map((spot) => {
          const active = state.activeHotspotId === spot.id
          return (
            <Html
              key={spot.id}
              position={spot.position}
              center
              zIndexRange={[5, 0]}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelectHotspot(spot)
                }}
                className={`group relative flex items-center gap-1.5 transition-all duration-200 cursor-pointer select-none ${
                  active ? 'scale-110' : 'hover:scale-105'
                }`}
              >
                <span
                  className={`relative flex h-5 w-5 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    active
                      ? 'bg-orange-500 border-white text-white shadow-[0_0_14px_rgba(249,115,22,0.9)]'
                      : 'bg-slate-950/85 border-cyan-400/80 text-cyan-300 hover:border-white hover:bg-cyan-500/80 hover:text-white shadow-[0_0_8px_rgba(34,211,238,0.4)]'
                  }`}
                >
                  <span
                    className={`absolute inset-0 rounded-full animate-ping opacity-35 ${
                      active ? 'bg-orange-400' : 'bg-cyan-400'
                    }`}
                  />
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                </span>
                <span
                  className={`whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide backdrop-blur-md transition-all ${
                    active
                      ? 'bg-slate-950/95 border-orange-400 text-orange-300 shadow-lg'
                      : 'bg-slate-950/80 border-white/15 text-slate-100 opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0'
                  }`}
                >
                  {spot.title}
                </span>
              </button>
            </Html>
          )
        })}
    </group>
  )
}
