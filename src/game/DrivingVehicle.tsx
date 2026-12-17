import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import {
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierRigidBody,
} from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { CarViewerState } from '../types/car'
import { resolveKitConfiguration } from '../kit/configEngine'
import { Su7KitAssembler } from '../kit/assembler'
import type { Su7KitBundle } from '../kit/types'
import { publicAsset } from '../utils/publicAsset'
import {
  DRIVE_MODES,
  getSuspensionSpec,
  saveRecords,
  type DriveCameraId,
  type DriveMode,
  type InputControlsState,
  type LiveTelemetry,
  type WeatherMood,
} from './types'
import type { Su7SoundEngine } from './soundEngine'
import { SURFACE_SPECS, type SurfaceKind } from './surfaces'
import type { RaceWorld } from '../engine/GameWorld'
import {
  getSu7ShadowOnlyMaterial,
  getSu7ShadowProxyGeometry,
} from './Su7LodCar'

interface DrivingVehicleProps {
  carState: CarViewerState
  driveMode: DriveMode
  cameraId: DriveCameraId
  weatherMood: WeatherMood
  headlightsOn: boolean
  resolveSurface: (x: number, z: number) => SurfaceKind
  gameWorld: RaceWorld
  raceEnabled: boolean
  spawnPosition: [number, number, number]
  spawnRotationY: number
  resetTrigger: number
  inputRef: MutableRefObject<InputControlsState>
  telemetryRef: MutableRefObject<LiveTelemetry>
  soundEngine: Su7SoundEngine
}

const WHEEL_RADIUS = 0.375
const EQUILIBRIUM_SUSPENSION_LEN = 0.145
const WHEEL_ATTACH_POINTS: Array<[number, number, number]> = [
  [1.543, 0.52, -0.843], // 0: FL
  [1.543, 0.52, 0.843], // 1: FR
  [-1.456, 0.52, -0.835], // 2: RL
  [-1.456, 0.52, 0.835], // 3: RR
]

let cachedBundlePromise: Promise<Su7KitBundle> | null = null
function fetchKitBundle(): Promise<Su7KitBundle> {
  if (!cachedBundlePromise) {
    cachedBundlePromise = fetch(publicAsset('data/su7-kit-data.json')).then((res) => {
      if (!res.ok) throw new Error(`配置数据加载失败 (${res.status})`)
      return res.json() as Promise<Su7KitBundle>
    })
  }
  return cachedBundlePromise
}

export function DrivingVehicle({
  carState,
  driveMode,
  cameraId,
  weatherMood,
  headlightsOn,
  resolveSurface,
  gameWorld,
  raceEnabled,
  spawnPosition,
  spawnRotationY,
  resetTrigger,
  inputRef,
  telemetryRef,
  soundEngine,
}: DrivingVehicleProps) {
  const { gl, camera } = useThree()
  const { world } = useRapier()

  const bodyRef = useRef<RapierRigidBody>(null)
  const chassisVisualRef = useRef<THREE.Group>(null)
  const vehicleRef = useRef<RAPIER.DynamicRayCastVehicleController | null>(null)
  const [assembler, setAssembler] = useState<Su7KitAssembler | null>(null)
  const [loading, setLoading] = useState(true)

  const resolved = useMemo(() => resolveKitConfiguration(carState), [carState])
  const styleSignature = useMemo(
    () => `${resolved.styleKeys.join('|')}::${carState.paintFinish}`,
    [resolved.styleKeys, carState.paintFinish],
  )

  const modeSpec = useMemo(
    () => DRIVE_MODES.find((m) => m.id === driveMode) ?? DRIVE_MODES[2],
    [driveMode],
  )
  const modeSpecRef = useRef(modeSpec)
  modeSpecRef.current = modeSpec

  const resolveSurfaceRef = useRef(resolveSurface)
  resolveSurfaceRef.current = resolveSurface
  const raceEnabledRef = useRef(raceEnabled)
  raceEnabledRef.current = raceEnabled
  const physicsStepRef = useRef(0)

  const suspensionSpec = useMemo(
    () => getSuspensionSpec(carState.suspensionMode),
    [carState.suspensionMode],
  )
  const suspensionSpecRef = useRef(suspensionSpec)
  suspensionSpecRef.current = suspensionSpec
  const activeSuspRef = useRef({
    restLength: suspensionSpec.restLength,
    stiffness: suspensionSpec.stiffness,
    compression: suspensionSpec.compression,
    relaxation: suspensionSpec.relaxation,
    maxTravel: suspensionSpec.maxTravel,
    sideStiffness: suspensionSpec.sideStiffness,
    antiRollTorque: suspensionSpec.antiRollTorque,
  })

  const cameraIdRef = useRef(cameraId)
  cameraIdRef.current = cameraId

  // Physics & animation internal state refs
  const steerAngleRef = useRef(0)
  const wheelSpinRef = useRef([0, 0, 0, 0])
  const wheelSuspRef = useRef([0, 0, 0, 0])
  const wingProgressRef = useRef(0)
  const prevVelRef = useRef(new THREE.Vector3())
  const launchStartMsRef = useRef<number | null>(null)
  const hit100Ref = useRef(false)
  const hit200Ref = useRef(false)
  const brakeStartPosRef = useRef<THREE.Vector3 | null>(null)
  const boostPrevActiveRef = useRef(false)
  const upsideDownSecRef = useRef(0)
  const fpsAccumRef = useRef({ frames: 0, time: 0 })

  // Smooth camera state
  const camPosRef = useRef(
    new THREE.Vector3(spawnPosition[0] - 7.5, spawnPosition[1] + 2.6, spawnPosition[2]),
  )
  const camTargetRef = useRef(
    new THREE.Vector3(spawnPosition[0] + 2, spawnPosition[1] + 1, spawnPosition[2]),
  )
  const camFovRef = useRef(50)
  const cinematicAngleRef = useRef(1.05)
  const freeLookYawRef = useRef(0)
  const freeLookPitchRef = useRef(0)

  // Reusable scratch vectors (zero GC allocations per frame)
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpQuat = useMemo(() => new THREE.Quaternion(), [])
  const tmpFwd = useMemo(() => new THREE.Vector3(), [])
  const tmpFlatFwd = useMemo(() => new THREE.Vector3(), [])
  const tmpFlatRight = useMemo(() => new THREE.Vector3(), [])
  const tmpRight = useMemo(() => new THREE.Vector3(), [])
  const tmpUp = useMemo(() => new THREE.Vector3(), [])
  const tmpLookDir = useMemo(() => new THREE.Vector3(), [])
  const tmpVel = useMemo(() => new THREE.Vector3(), [])
  const tmpAccel = useMemo(() => new THREE.Vector3(), [])
  const tmpDesiredCam = useMemo(() => new THREE.Vector3(), [])
  const tmpDesiredLook = useMemo(() => new THREE.Vector3(), [])
  const tmpEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), [])
  const shadowProxyGeo = useMemo(() => getSu7ShadowProxyGeometry(), [])
  const shadowProxyMat = useMemo(() => getSu7ShadowOnlyMaterial(), [])

  // Headlight spot targets mounted in chassis local space
  const headlampTargetL = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(28, -0.8, -1.6)
    return o
  }, [])
  const headlampTargetR = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(28, -0.8, 1.6)
    return o
  }, [])

  // 1. Load SU7 master 3D kit GLB
  useEffect(() => {
    let cancelled = false
    let localAsm: Su7KitAssembler | null = null
    setLoading(true)

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const draco = new DRACOLoader()
    draco.setDecoderPath(publicAsset('draco/gltf/'))
    loader.setDRACOLoader(draco)

    Promise.all([
      fetchKitBundle(),
      loader.loadAsync(publicAsset('models/su7-kit/carModel.glb')),
    ])
      .then(([bundle, gltf]) => {
        if (cancelled) return
        const asm = new Su7KitAssembler(gltf, bundle, gl)
        localAsm = asm
        asm.applyStyles(
          resolved.styleKeys,
          resolved.paint.materialKey,
          carState.paintFinish,
        )
        asm.setDrivingPerformanceMode(false, true)
        asm.setHighPolyShadows(false)
        asm.setLightStates(headlightsOn, true, false)
        setAssembler(asm)
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      draco.dispose()
      localAsm?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])

  // Apply garage style changes live (paint / wheel / caliper / grade / packages)
  useEffect(() => {
    if (!assembler) return
    assembler.applyStyles(
      resolved.styleKeys,
      resolved.paint.materialKey,
      carState.paintFinish,
    )
    assembler.setDrivingPerformanceMode(false, true)
    assembler.setHighPolyShadows(false)
  }, [assembler, styleSignature, resolved.paint.materialKey, resolved.styleKeys, carState.paintFinish])

  // Reset free-look offsets when switching driving cameras
  useEffect(() => {
    freeLookYawRef.current = 0
    freeLookPitchRef.current = 0
  }, [cameraId])

  // 2. Create Rapier DynamicRayCastVehicleController bound to chassis RigidBody
  useEffect(() => {
    const body = bodyRef.current
    if (!body) return

    const vc = world.createVehicleController(body)
    vc.indexUpAxis = 1
    vc.setIndexForwardAxis = 0

    const dir = { x: 0, y: -1, z: 0 }
    const axle = { x: 0, y: 0, z: 1 }
    const initSusp = suspensionSpecRef.current
    activeSuspRef.current = {
      restLength: initSusp.restLength,
      stiffness: initSusp.stiffness,
      compression: initSusp.compression,
      relaxation: initSusp.relaxation,
      maxTravel: initSusp.maxTravel,
      sideStiffness: initSusp.sideStiffness,
      antiRollTorque: initSusp.antiRollTorque,
    }

    WHEEL_ATTACH_POINTS.forEach((pt, idx) => {
      vc.addWheel({ x: pt[0], y: pt[1], z: pt[2] }, dir, axle, initSusp.restLength, WHEEL_RADIUS)
      vc.setWheelSuspensionStiffness(idx, initSusp.stiffness)
      vc.setWheelSuspensionCompression(idx, initSusp.compression)
      vc.setWheelSuspensionRelaxation(idx, initSusp.relaxation)
      vc.setWheelMaxSuspensionTravel(idx, initSusp.maxTravel)
      vc.setWheelMaxSuspensionForce(idx, 150000)
      vc.setWheelFrictionSlip(idx, idx < 2 ? 3.4 : 3.2)
      vc.setWheelSideFrictionStiffness(idx, initSusp.sideStiffness)
    })

    vehicleRef.current = vc
    return () => {
      vehicleRef.current = null
      vc.free()
    }
  }, [world])

  // 3. Respawn / Reset car position cleanly when map changes or R is pressed
  useEffect(() => {
    const body = bodyRef.current
    gameWorld.resetSession()
    if (!body) return
    body.setTranslation(
      { x: spawnPosition[0], y: spawnPosition[1], z: spawnPosition[2] },
      true,
    )
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      spawnRotationY,
    )
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    steerAngleRef.current = 0
    freeLookYawRef.current = 0
    freeLookPitchRef.current = 0
    launchStartMsRef.current = null
    hit100Ref.current = false
    hit200Ref.current = false
    brakeStartPosRef.current = null
    upsideDownSecRef.current = 0
    telemetryRef.current.launchState = 'ready'
    telemetryRef.current.launchElapsedSec = 0
    telemetryRef.current.driftScoreCurrent = 0
    telemetryRef.current.driftComboSec = 0
    telemetryRef.current.surface = 'asphalt'
    telemetryRef.current.surfaceGrip = 1
    telemetryRef.current.surfaceRumble = 0
    telemetryRef.current.dustIntensity = 0
    physicsStepRef.current = 0

    const cosR = Math.cos(spawnRotationY)
    const sinR = Math.sin(spawnRotationY)
    camPosRef.current.set(
      spawnPosition[0] - cosR * 7.6,
      spawnPosition[1] + 2.5,
      spawnPosition[2] + sinR * 7.6,
    )
    camTargetRef.current.set(
      spawnPosition[0] + cosR * 2,
      spawnPosition[1] + 0.9,
      spawnPosition[2] - sinR * 2,
    )
  }, [gameWorld, spawnPosition, spawnRotationY, resetTrigger, telemetryRef])

  // 4. Physics step: Rapier Raycast Vehicle + SU7 AWD/Regen/Boost/Wing Downforce/Drift
  useBeforePhysicsStep(() => {
    const stepStartMs = performance.now()
    const body = bodyRef.current
    const vc = vehicleRef.current
    if (!body || !vc) return

    const dt = 1 / 60
    const input = inputRef.current
    const spec = modeSpecRef.current
    const targetSusp = suspensionSpecRef.current
    const curSusp = activeSuspRef.current
    const tel = telemetryRef.current

    // Smoothly actuate dual-chamber air suspension height, stiffness & damping live
    const suspLerp = Math.min(1, dt * 6.5)
    curSusp.restLength = THREE.MathUtils.lerp(curSusp.restLength, targetSusp.restLength, suspLerp)
    curSusp.stiffness = THREE.MathUtils.lerp(curSusp.stiffness, targetSusp.stiffness, suspLerp)
    curSusp.compression = THREE.MathUtils.lerp(curSusp.compression, targetSusp.compression, suspLerp)
    curSusp.relaxation = THREE.MathUtils.lerp(curSusp.relaxation, targetSusp.relaxation, suspLerp)
    curSusp.maxTravel = THREE.MathUtils.lerp(curSusp.maxTravel, targetSusp.maxTravel, suspLerp)
    curSusp.sideStiffness = THREE.MathUtils.lerp(curSusp.sideStiffness, targetSusp.sideStiffness, suspLerp)
    curSusp.antiRollTorque = THREE.MathUtils.lerp(curSusp.antiRollTorque, targetSusp.antiRollTorque, suspLerp)
    for (let idx = 0; idx < 4; idx++) {
      vc.setWheelSuspensionRestLength(idx, curSusp.restLength)
      vc.setWheelSuspensionStiffness(idx, curSusp.stiffness)
      vc.setWheelSuspensionCompression(idx, curSusp.compression)
      vc.setWheelSuspensionRelaxation(idx, curSusp.relaxation)
      vc.setWheelMaxSuspensionTravel(idx, curSusp.maxTravel)
      vc.setWheelSideFrictionStiffness(idx, curSusp.sideStiffness)
    }

    const pos = body.translation()
    const rot = body.rotation()
    const lv = body.linvel()
    const av = body.angvel()

    tmpPos.set(pos.x, pos.y, pos.z)
    tmpQuat.set(rot.x, rot.y, rot.z, rot.w)
    tmpFwd.set(1, 0, 0).applyQuaternion(tmpQuat)
    tmpRight.set(0, 0, 1).applyQuaternion(tmpQuat)
    tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat)
    tmpVel.set(lv.x, lv.y, lv.z)

    const forwardSpeedMs = tmpVel.dot(tmpFwd)
    const lateralSpeedMs = tmpVel.dot(tmpRight)
    const speedMs = Math.hypot(lv.x, lv.z)
    const speedKmh = speedMs * 3.6

    // 5-point surface sampling (center + 4 wheel footprints) for authentic track-surface physics
    const sampleSurface = resolveSurfaceRef.current
    const samplePoints: Array<[number, number]> = [
      [tmpPos.x, tmpPos.z],
      [
        tmpPos.x + tmpFwd.x * 1.54 - tmpRight.x * 0.84,
        tmpPos.z + tmpFwd.z * 1.54 - tmpRight.z * 0.84,
      ],
      [
        tmpPos.x + tmpFwd.x * 1.54 + tmpRight.x * 0.84,
        tmpPos.z + tmpFwd.z * 1.54 + tmpRight.z * 0.84,
      ],
      [
        tmpPos.x - tmpFwd.x * 1.45 - tmpRight.x * 0.84,
        tmpPos.z - tmpFwd.z * 1.45 - tmpRight.z * 0.84,
      ],
      [
        tmpPos.x - tmpFwd.x * 1.45 + tmpRight.x * 0.84,
        tmpPos.z - tmpFwd.z * 1.45 + tmpRight.z * 0.84,
      ],
    ]
    const surfaceSeverity: Record<SurfaceKind, number> = {
      gravel: 4,
      grass: 3,
      curb: 2,
      asphalt: 1,
      concrete: 0,
    }
    let surfaceKind: SurfaceKind = 'asphalt'
    let severity = -1
    for (let i = 0; i < samplePoints.length; i++) {
      const [sx, sz] = samplePoints[i]
      const kind = sampleSurface(sx, sz)
      const sev = surfaceSeverity[kind]
      if (sev > severity) {
        severity = sev
        surfaceKind = kind
      }
    }
    const surfaceSpec = SURFACE_SPECS[surfaceKind]
    const onCurb = surfaceKind === 'curb' && speedMs > 1.5
    const surfaceRumble = onCurb ? Math.min(1, (speedMs / 22) * surfaceSpec.rumble) : 0
    const dustIntensity =
      speedMs > 3 ? Math.min(1, (speedMs / 15) * surfaceSpec.dust) : 0

    // Boost charge & surge
    const wantsBoost = input.boost && input.forward && tel.boostCharge > 0.04
    const boostActive = wantsBoost
    if (boostActive && !boostPrevActiveRef.current) {
      soundEngine.playChime('boost')
    }
    boostPrevActiveRef.current = boostActive

    if (boostActive) {
      tel.boostCharge = Math.max(0, tel.boostCharge - dt * 0.24)
    } else {
      const regenBonus = tel.regenKw > 10 ? 0.08 : 0
      tel.boostCharge = Math.min(1, tel.boostCharge + dt * (0.1 + regenBonus))
    }

    // Speed-sensitive steering
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0)
    const speedFactor = Math.min(1, speedKmh / 240)
    const maxSteer = THREE.MathUtils.lerp(0.46, 0.11, Math.pow(speedFactor, 0.7))
    const targetSteer = steerInput * maxSteer
    const steerRate = steerInput !== 0 ? 7.5 : 10.5
    steerAngleRef.current = THREE.MathUtils.lerp(
      steerAngleRef.current,
      targetSteer,
      Math.min(1, dt * steerRate),
    )
    vc.setWheelSteering(0, steerAngleRef.current)
    vc.setWheelSteering(1, steerAngleRef.current)

    // Electric AWD drive / hydraulic braking / reverse / regen
    const effectiveMaxKmh = spec.maxSpeedKmh + (boostActive ? 22 : 0)
    const torqueMult = boostActive ? 1.32 : 1.0
    let engineF = 0
    let brakeF = 0
    let rearBrakeF = 0
    let regenKw = 0
    let powerKw = 0
    let isBraking = false

    if (input.forward) {
      if (forwardSpeedMs < -1.5) {
        // Braking from reverse
        brakeF = 140
        rearBrakeF = 110
        isBraking = true
      } else if (speedKmh < effectiveMaxKmh) {
        // Smooth electric torque curve (huge low-end launch torque, tapers near top speed)
        const taper = THREE.MathUtils.clamp(
          1 - Math.pow(speedKmh / (effectiveMaxKmh + 8), 2.6),
          0.12,
          1,
        )
        engineF = spec.engineForce * torqueMult * taper
        powerKw = Math.round(spec.maxPowerKw * torqueMult * (0.28 + 0.72 * Math.min(1, speedKmh / 140)))
      }
    } else if (input.backward) {
      if (forwardSpeedMs > 1.2) {
        // Hard Brembo braking
        brakeF = 165
        rearBrakeF = 130
        isBraking = true
        regenKw = Math.round(Math.min(180, speedKmh * 1.1))
      } else if (speedKmh < 46) {
        // Reverse gear
        engineF = -3400
        powerKw = Math.round(65 * (1 - speedKmh / 50))
      }
    } else if (Math.abs(forwardSpeedMs) > 0.7) {
      // Smooth authentic EV coasting regenerative braking (~0.12-0.20G)
      const regenBrake = 4.6 * spec.regenStrength
      brakeF = regenBrake
      rearBrakeF = regenBrake
      regenKw = Math.round(Math.min(115, speedKmh * 0.5 * spec.regenStrength))
    }

    // Handbrake drift tuning
    const handbraking = input.handbrake
    const gripMult = surfaceSpec.grip
    const rearGrip = (handbraking ? 0.92 : 3.25) * gripMult
    vc.setWheelFrictionSlip(0, 3.55 * gripMult)
    vc.setWheelFrictionSlip(1, 3.55 * gripMult)
    vc.setWheelFrictionSlip(2, rearGrip)
    vc.setWheelFrictionSlip(3, rearGrip)

    if (handbraking) {
      rearBrakeF = Math.max(rearBrakeF, 72)
      isBraking = true
      // Gentle yaw kick when entering a handbrake drift at speed
      if (speedKmh > 28 && Math.abs(steerInput) > 0.1) {
        body.applyTorqueImpulse({ x: 0, y: steerInput * 520 * dt, z: 0 }, true)
      }
    }

    // Distribute AWD torque: 44% front / 56% rear for dynamic sports balance
    engineF *= surfaceSpec.traction
    vc.setWheelEngineForce(0, engineF * 0.44)
    vc.setWheelEngineForce(1, engineF * 0.44)
    vc.setWheelEngineForce(2, handbraking ? 0 : engineF * 0.56)
    vc.setWheelEngineForce(3, handbraking ? 0 : engineF * 0.56)

    vc.setWheelBrake(0, brakeF)
    vc.setWheelBrake(1, brakeF)
    vc.setWheelBrake(2, rearBrakeF)
    vc.setWheelBrake(3, rearBrakeF)

    // Surface rolling resistance & lateral scrub (gravel traps & grass kill speed realistically)
    if (speedMs > 0.25) {
      const drag = surfaceSpec.rollingDrag
      const sideDamp = surfaceSpec.sideDamp
      if (drag > 0 || sideDamp > 0) {
        const massApprox = 1850
        const dragK = drag * massApprox * dt
        const sideK = sideDamp * massApprox * dt
        body.applyImpulse(
          {
            x: -tmpVel.x * dragK - tmpRight.x * lateralSpeedMs * sideK,
            y: 0,
            z: -tmpVel.z * dragK - tmpRight.z * lateralSpeedMs * sideK,
          },
          true,
        )
      }
    }

    // High-frequency chassis rumble when clipping FIA curbs at speed
    physicsStepRef.current++
    if (surfaceRumble > 0.02) {
      const jitter = Math.sin(physicsStepRef.current * 2.65) * 1800 * surfaceRumble * dt
      body.applyImpulse({ x: 0, y: jitter, z: 0 }, true)
    }

    // Aerodynamic drag & active electric spoiler downforce
    const wingTarget = speedKmh >= 140 || boostActive ? 1.0 : speedKmh >= 60 ? 0.55 : 0.0
    wingProgressRef.current = THREE.MathUtils.lerp(wingProgressRef.current, wingTarget, dt * 4)
    const downforceN = (0.25 + 0.75 * wingProgressRef.current) * 0.24 * speedMs * speedMs
    if (downforceN > 1) {
      body.applyImpulse({ x: 0, y: -downforceN * dt, z: 0 }, true)
    }

    // Subtle anti-roll stabilization so the SU7 stays planted on flat hairpins yet flies off ramps
    const rollSin = tmpRight.y
    if (Math.abs(rollSin) > 0.08 && tmpUp.y > 0.25) {
      const restore = -rollSin * curSusp.antiRollTorque * dt
      body.applyTorqueImpulse(
        { x: tmpFwd.x * restore, y: tmpFwd.y * restore, z: tmpFwd.z * restore },
        true,
      )
    }

    // Auto-right the car smoothly in place if stuck flipped / rolled over after coming to a rest
    if (tmpUp.y < 0.25 && speedMs < 2.2) {
      upsideDownSecRef.current += dt
      if (upsideDownSecRef.current >= 1.6) {
        upsideDownSecRef.current = 0
        const flatHeading = Math.atan2(-tmpFwd.z, tmpFwd.x)
        const uprightQ = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          flatHeading,
        )
        body.setTranslation({ x: pos.x, y: Math.max(0.45, pos.y - 0.85), z: pos.z }, true)
        body.setRotation(
          { x: uprightQ.x, y: uprightQ.y, z: uprightQ.z, w: uprightQ.w },
          true,
        )
        body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        tel.bannerText = '车辆已自动扶正'
        tel.bannerSub = '保持低重心行驶 · 可按 R 随时回到起点'
        tel.bannerUntilMs = performance.now() + 2600
      }
    } else {
      upsideDownSecRef.current = 0
    }
    // Extra yaw damping when not drifting for razor-sharp high-speed stability
    if (!handbraking && Math.abs(av.y) > 0.02 && steerInput === 0) {
      body.applyTorqueImpulse({ x: 0, y: -av.y * 1200 * dt, z: 0 }, true)
    }

    // Step Rapier vehicle controller
    vc.updateVehicle(dt)

    // Collect wheel contact & suspension samples
    let contacts = 0
    const spinDelta = (forwardSpeedMs * dt) / WHEEL_RADIUS
    for (let i = 0; i < 4; i++) {
      const inContact = vc.wheelIsInContact(i)
      if (inContact) contacts++
      const suspLen = vc.wheelSuspensionLength(i) ?? curSusp.restLength
      const visualOffset = THREE.MathUtils.clamp(
        EQUILIBRIUM_SUSPENSION_LEN - suspLen,
        -0.16,
        0.13,
      )
      wheelSuspRef.current[i] = THREE.MathUtils.lerp(wheelSuspRef.current[i], visualOffset, 0.45)
      wheelSpinRef.current[i] = (wheelSpinRef.current[i] + spinDelta) % (Math.PI * 2)

      const cp = vc.wheelContactPoint(i)
      const wc = tel.wheelContacts[i]
      wc.inContact = inContact
      if (cp) {
        wc.x = cp.x
        wc.y = cp.y
        wc.z = cp.z
      }
      wc.slip = inContact && i >= 2 ? Math.min(1, Math.abs(lateralSpeedMs) / 7.5) : 0
    }

    // G-forces & drift slip angle
    tmpAccel.subVectors(tmpVel, prevVelRef.current).divideScalar(dt)
    prevVelRef.current.copy(tmpVel)
    const gLon = THREE.MathUtils.clamp(tmpAccel.dot(tmpFwd) / 9.81, -2.2, 2.2)
    const gLat = THREE.MathUtils.clamp(tmpAccel.dot(tmpRight) / 9.81, -2.2, 2.2)
    const driftAngleDeg =
      speedKmh > 18
        ? THREE.MathUtils.radToDeg(
            Math.atan2(Math.abs(lateralSpeedMs), Math.max(Math.abs(forwardSpeedMs), 0.5)),
          )
        : 0
    const drifting = contacts >= 2 && speedKmh > 25 && driftAngleDeg > 11.5

    // Drift scoring
    if (drifting) {
      tel.driftComboSec += dt
      tel.driftScoreCurrent += Math.round(
        (driftAngleDeg * 0.45 + speedKmh * 0.18) * dt * 14,
      )
    } else if (tel.driftScoreCurrent > 0) {
      if (tel.driftScoreCurrent > tel.records.bestDriftScore) {
        tel.records.bestDriftScore = tel.driftScoreCurrent
        saveRecords(tel.records)
        tel.bannerText = `新漂移纪录 ${tel.driftScoreCurrent} PTS`
        tel.bannerSub = `持续连漂 ${tel.driftComboSec.toFixed(1)}s`
        tel.bannerUntilMs = performance.now() + 3200
        soundEngine.playChime('record')
      }
      tel.driftScoreCurrent = 0
      tel.driftComboSec = 0
    }

    // Performance telemetry tester: 0-100 / 0-200 / 100-0 braking
    const nowMs = performance.now()
    if (speedKmh < 1.8 && !input.forward) {
      launchStartMsRef.current = null
      hit100Ref.current = false
      hit200Ref.current = false
      tel.launchState = 'ready'
      tel.launchElapsedSec = 0
    } else if (tel.launchState === 'ready' && input.forward && forwardSpeedMs > 0.6) {
      launchStartMsRef.current = nowMs
      hit100Ref.current = false
      hit200Ref.current = false
      tel.lastZeroTo100 = null
      tel.lastZeroTo200 = null
      tel.launchState = 'running'
    }

    if (tel.launchState === 'running' && launchStartMsRef.current !== null) {
      const elapsed = (nowMs - launchStartMsRef.current) / 1000
      tel.launchElapsedSec = elapsed
      if (!hit100Ref.current && ((!input.forward && speedKmh < 6 && elapsed > 1.5) || elapsed > 15)) {
        launchStartMsRef.current = null
        tel.launchState = 'idle'
        tel.launchElapsedSec = 0
      }
      if (!hit100Ref.current && speedKmh >= 100) {
        hit100Ref.current = true
        tel.lastZeroTo100 = Number(elapsed.toFixed(2))
        const isRecord =
          tel.records.bestZeroTo100 === null || tel.lastZeroTo100 < tel.records.bestZeroTo100
        if (isRecord) {
          tel.records.bestZeroTo100 = tel.lastZeroTo100
          saveRecords(tel.records)
        }
        tel.bannerText = `0–100 km/h · ${tel.lastZeroTo100.toFixed(2)} s`
        tel.bannerSub = isRecord ? '刷新个人最快零百纪录！' : `最佳 ${tel.records.bestZeroTo100?.toFixed(2)} s`
        tel.bannerUntilMs = nowMs + 3400
        soundEngine.playChime('record')
      }
      if (!hit200Ref.current && speedKmh >= 200) {
        hit200Ref.current = true
        tel.lastZeroTo200 = Number(elapsed.toFixed(2))
        tel.launchState = 'done'
        const isRecord =
          tel.records.bestZeroTo200 === null || tel.lastZeroTo200 < tel.records.bestZeroTo200
        if (isRecord) {
          tel.records.bestZeroTo200 = tel.lastZeroTo200
          saveRecords(tel.records)
        }
        tel.bannerText = `0–200 km/h · ${tel.lastZeroTo200.toFixed(2)} s`
        tel.bannerSub = isRecord ? '刷新个人最快 0–200 纪录！' : `最佳 ${tel.records.bestZeroTo200?.toFixed(2)} s`
        tel.bannerUntilMs = nowMs + 3600
        soundEngine.playChime('record')
      }
      if (elapsed > 28) {
        tel.launchState = 'idle'
      }
    }

    // 100-0 braking distance test
    if (!brakeStartPosRef.current && speedKmh >= 100 && input.backward) {
      brakeStartPosRef.current = tmpPos.clone()
      tel.brakeTestActive = true
    } else if (brakeStartPosRef.current) {
      if (!input.backward && speedKmh > 12) {
        brakeStartPosRef.current = null
        tel.brakeTestActive = false
      } else if (speedKmh < 1.5) {
        const dist = Number(brakeStartPosRef.current.distanceTo(tmpPos).toFixed(1))
        brakeStartPosRef.current = null
        tel.brakeTestActive = false
        if (dist > 12 && dist < 120) {
          tel.lastBrake100To0 = dist
          const isRecord =
            tel.records.bestBrake100To0 === null || dist < tel.records.bestBrake100To0
          if (isRecord) {
            tel.records.bestBrake100To0 = dist
            saveRecords(tel.records)
          }
          tel.bannerText = `100–0 刹停 · ${dist.toFixed(1)} m`
          tel.bannerSub = isRecord ? '刷新个人最短刹停纪录！' : `最佳 ${tel.records.bestBrake100To0?.toFixed(1)} m`
          tel.bannerUntilMs = nowMs + 3400
          soundEngine.playChime('record')
        }
      }
    }

    // Write telemetry snapshot
    tmpEuler.setFromQuaternion(tmpQuat, 'YXZ')
    tel.speedKmh = Math.round(speedKmh)
    tel.signedSpeedMs = forwardSpeedMs
    tel.gear = speedKmh < 1 && !input.forward && !input.backward ? 'P' : forwardSpeedMs < -0.5 ? 'R' : 'D'
    tel.powerKw = powerKw
    tel.regenKw = regenKw
    tel.boostActive = boostActive
    tel.steeringRad = steerAngleRef.current
    tel.gLat = THREE.MathUtils.lerp(tel.gLat, gLat, 0.25)
    tel.gLon = THREE.MathUtils.lerp(tel.gLon, gLon, 0.25)
    tel.wingProgress = wingProgressRef.current
    tel.braking = isBraking
    tel.handbraking = handbraking
    tel.drifting = drifting
    tel.driftAngleDeg = Math.round(driftAngleDeg)
    tel.posX = pos.x
    tel.posY = pos.y
    tel.posZ = pos.z
    tel.headingRad = tmpEuler.y
    tel.airborne = contacts === 0
    tel.surface = surfaceKind
    tel.surfaceGrip = surfaceSpec.grip
    tel.surfaceRumble = surfaceRumble
    tel.dustIntensity = dustIntensity

    // Update Web Audio engine
    const slipAudio = drifting
      ? Math.min(1, (driftAngleDeg - 9) / 28)
      : isBraking && speedKmh > 55 && contacts >= 2
        ? 0.55
        : 0
    soundEngine.update({
      speedKmh,
      throttle: input.forward ? 1 : 0,
      regen: regenKw / 120,
      boostActive,
      slipIntensity: slipAudio,
      driveMode,
      surface: surfaceKind,
      surfaceRumble,
    })

    // Fixed-step pure TS game world: lap timing, sectors, ghost recording & AI field
    if (raceEnabledRef.current) {
      gameWorld.step(dt, {
        x: tmpPos.x,
        y: tmpPos.y,
        z: tmpPos.z,
        yaw: tmpEuler.y,
        speedKmh,
        surface: surfaceKind,
      })
      const raceEvents = gameWorld.consumeEvents()
      for (let i = 0; i < raceEvents.length; i++) {
        const ev = raceEvents[i]
        tel.bannerText = ev.text
        tel.bannerSub = ev.sub ?? null
        tel.bannerUntilMs = performance.now() + (ev.durationMs ?? 2600)
        if (ev.chime) soundEngine.playChime(ev.chime)
      }
    }

    const stepDurMs = performance.now() - stepStartMs
    tel.physicsMs = THREE.MathUtils.lerp(tel.physicsMs, stepDurMs, 0.2)
  })

  // 5. Render-frame visual sync (wheels, wing, lights, 4 cameras, FPS meter)
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const tel = telemetryRef.current

    // Track FPS
    fpsAccumRef.current.frames++
    fpsAccumRef.current.time += delta
    if (fpsAccumRef.current.time >= 0.5) {
      tel.fps = Math.round(fpsAccumRef.current.frames / fpsAccumRef.current.time)
      tel.frameTimeMs = Number(((fpsAccumRef.current.time / Math.max(1, fpsAccumRef.current.frames)) * 1000).toFixed(1))
      fpsAccumRef.current.frames = 0
      fpsAccumRef.current.time = 0
    }

    // Update SU7 visual model parts
    if (assembler) {
      const curbRumble = tel.surface === 'curb' ? tel.surfaceRumble : 0
      const rumblePhase = performance.now() * 0.088
      const jitterAt = (i: number) =>
        curbRumble > 0.01 ? Math.sin(rumblePhase + i * 1.7) * 0.013 * curbRumble : 0
      assembler.setWheelDynamics({
        fl: {
          suspensionOffsetY: wheelSuspRef.current[0] + jitterAt(0),
          steerRad: steerAngleRef.current,
          spinRad: wheelSpinRef.current[0],
        },
        fr: {
          suspensionOffsetY: wheelSuspRef.current[1] + jitterAt(1),
          steerRad: steerAngleRef.current,
          spinRad: wheelSpinRef.current[1],
        },
        rl: {
          suspensionOffsetY: wheelSuspRef.current[2] + jitterAt(2),
          steerRad: 0,
          spinRad: wheelSpinRef.current[2],
        },
        rr: {
          suspensionOffsetY: wheelSuspRef.current[3] + jitterAt(3),
          steerRad: 0,
          spinRad: wheelSpinRef.current[3],
        },
      })
      assembler.setSteeringWheelAngle(steerAngleRef.current)
      assembler.setAnimationProgress('empennage', tel.wingProgress)
      assembler.flushAnimations()
      assembler.setLightStates(
        headlightsOn || weatherMood === 'night',
        true,
        tel.braking,
      )
    }

    const body = bodyRef.current
    if (!body) return
    const visualGroup = chassisVisualRef.current
    if (visualGroup) {
      visualGroup.updateWorldMatrix(true, false)
      visualGroup.getWorldPosition(tmpPos)
      visualGroup.getWorldQuaternion(tmpQuat)
    } else {
      const pos = body.translation()
      const rot = body.rotation()
      tmpPos.set(pos.x, pos.y, pos.z)
      tmpQuat.set(rot.x, rot.y, rot.z, rot.w)
    }
    tel.posX = tmpPos.x
    tel.posY = tmpPos.y
    tel.posZ = tmpPos.z
    tmpFwd.set(1, 0, 0).applyQuaternion(tmpQuat)
    tmpRight.set(0, 0, 1).applyQuaternion(tmpQuat)
    tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat)

    const speedRatio = Math.min(1, tel.speedKmh / 260)
    const activeCam = cameraIdRef.current
    const input = inputRef.current

    // Arrow-key free look (spring-return to default camera when keys are released)
    const yawInput = (input.lookLeft ? 1 : 0) - (input.lookRight ? 1 : 0)
    const pitchInput = (input.lookUp ? 1 : 0) - (input.lookDown ? 1 : 0)
    const maxYaw = activeCam === 'cockpit' ? 1.48 : activeCam === 'hood' ? 1.92 : Math.PI
    const minPitch = activeCam === 'cockpit' ? -0.45 : activeCam === 'hood' ? -0.32 : -0.18
    const maxPitch = activeCam === 'cockpit' ? 0.62 : activeCam === 'hood' ? 0.65 : 0.68
    const yawRate = activeCam === 'cockpit' || activeCam === 'hood' ? 2.4 : 2.5
    const pitchRate = activeCam === 'cockpit' || activeCam === 'hood' ? 1.55 : 1.35
    const returnAlpha = 1 - Math.exp(-8.5 * dt)

    if (yawInput !== 0) {
      freeLookYawRef.current = THREE.MathUtils.clamp(
        freeLookYawRef.current + yawInput * yawRate * dt,
        -maxYaw,
        maxYaw,
      )
    } else if (freeLookYawRef.current !== 0) {
      freeLookYawRef.current = THREE.MathUtils.lerp(freeLookYawRef.current, 0, returnAlpha)
      if (Math.abs(freeLookYawRef.current) < 0.001) freeLookYawRef.current = 0
    }

    if (pitchInput !== 0) {
      freeLookPitchRef.current = THREE.MathUtils.clamp(
        freeLookPitchRef.current + pitchInput * pitchRate * dt,
        minPitch,
        maxPitch,
      )
    } else if (freeLookPitchRef.current !== 0) {
      freeLookPitchRef.current = THREE.MathUtils.lerp(freeLookPitchRef.current, 0, returnAlpha)
      if (Math.abs(freeLookPitchRef.current) < 0.001) freeLookPitchRef.current = 0
    }

    const freeYaw = freeLookYawRef.current
    const freePitch = freeLookPitchRef.current
    const freeBlend = Math.min(1, (Math.abs(freeYaw) + Math.abs(freePitch)) * 3.2)

    if (activeCam === 'hood') {
      tmpDesiredCam
        .copy(tmpPos)
        .addScaledVector(tmpFwd, 0.72)
        .addScaledVector(tmpUp, 1.24)
      const cosY = Math.cos(freeYaw)
      const sinY = Math.sin(freeYaw)
      const cosP = Math.cos(freePitch)
      const sinP = Math.sin(freePitch)
      tmpLookDir
        .copy(tmpFwd)
        .multiplyScalar(cosY * cosP)
        .addScaledVector(tmpRight, -sinY * cosP)
        .addScaledVector(tmpUp, sinP - 0.011)
      tmpDesiredLook
        .copy(tmpDesiredCam)
        .addScaledVector(tmpLookDir, 22)
      camera.up.copy(tmpUp)
      camera.position.copy(tmpDesiredCam)
      camera.lookAt(tmpDesiredLook)
      const targetFov = 58 + speedRatio * 12 + (tel.boostActive ? 5 : 0)
      camFovRef.current = THREE.MathUtils.lerp(camFovRef.current, targetFov, dt * 6)
    } else if (activeCam === 'cockpit') {
      tmpDesiredCam
        .copy(tmpPos)
        .addScaledVector(tmpFwd, -0.22)
        .addScaledVector(tmpUp, 1.13)
        .addScaledVector(tmpRight, -0.37)
      const cosY = Math.cos(freeYaw)
      const sinY = Math.sin(freeYaw)
      const cosP = Math.cos(freePitch)
      const sinP = Math.sin(freePitch)
      tmpLookDir
        .copy(tmpFwd)
        .multiplyScalar(cosY * cosP)
        .addScaledVector(tmpRight, -sinY * cosP + 0.007 * cosY)
        .addScaledVector(tmpUp, sinP - 0.0095)
      tmpDesiredLook
        .copy(tmpDesiredCam)
        .addScaledVector(tmpLookDir, 18)
      camera.up.copy(tmpUp)
      camera.position.copy(tmpDesiredCam)
      camera.lookAt(tmpDesiredLook)
      const targetFov = 62 + speedRatio * 7 + (tel.boostActive ? 4 : 0)
      camFovRef.current = THREE.MathUtils.lerp(camFovRef.current, targetFov, dt * 6)
    } else if (activeCam === 'cinematic') {
      camera.up.set(0, 1, 0)
      tmpFlatFwd.copy(tmpFwd).setY(0)
      if (tmpFlatFwd.lengthSq() > 1e-5) tmpFlatFwd.normalize()
      else tmpFlatFwd.set(1, 0, 0)
      tmpFlatRight.set(-tmpFlatFwd.z, 0, tmpFlatFwd.x)

      if (freeBlend > 0.01) {
        const orbitDist = 6.3
        const orbitPitch = THREE.MathUtils.clamp(0.18 + freePitch, 0.06, 0.92)
        const horizDist = orbitDist * Math.cos(orbitPitch)
        const vertHeight = 0.85 + orbitDist * Math.sin(orbitPitch)
        tmpDesiredCam
          .copy(tmpPos)
          .addScaledVector(tmpFlatFwd, -Math.cos(freeYaw) * horizDist)
          .addScaledVector(tmpFlatRight, Math.sin(freeYaw) * horizDist)
        tmpDesiredCam.y = Math.max(tmpPos.y + vertHeight, 0.65)
        tmpDesiredLook.copy(tmpPos).addScaledVector(tmpFlatFwd, 0.4)
        tmpDesiredLook.y = tmpPos.y + 0.85
      } else {
        cinematicAngleRef.current += dt * 0.22
        const sideSwing = tel.drifting
          ? (tel.gLat >= 0 ? 1 : -1) * 4.5
          : Math.sin(cinematicAngleRef.current) * 4.4
        tmpDesiredCam
          .copy(tmpPos)
          .addScaledVector(tmpFwd, -4.6)
          .addScaledVector(tmpRight, sideSwing)
        tmpDesiredCam.y += 1.32
        tmpDesiredLook.copy(tmpPos).addScaledVector(tmpFwd, 1.4)
        tmpDesiredLook.y += 0.72
      }
      const posFollow = freeBlend > 0.01 ? 12 : 5.5
      camPosRef.current.lerp(tmpDesiredCam, 1 - Math.exp(-posFollow * dt))
      camTargetRef.current.lerp(tmpDesiredLook, 1 - Math.exp(-10 * dt))
      camera.position.copy(camPosRef.current)
      camera.lookAt(camTargetRef.current)
      camFovRef.current = THREE.MathUtils.lerp(camFovRef.current, 44 + speedRatio * 9, dt * 5)
    } else {
      // Default: Chase Cam with speed-reactive pullback & cornering sway
      camera.up.set(0, 1, 0)
      tmpFlatFwd.copy(tmpFwd).setY(0)
      if (tmpFlatFwd.lengthSq() > 1e-5) tmpFlatFwd.normalize()
      else tmpFlatFwd.set(1, 0, 0)
      tmpFlatRight.set(-tmpFlatFwd.z, 0, tmpFlatFwd.x)
      const chaseDist = 7.2 + speedRatio * 1.35 + (tel.boostActive ? 0.55 : 0)
      const chaseHeight = 2.42 + speedRatio * 0.22
      const basePitch = Math.atan2(chaseHeight - 0.92, chaseDist)
      const orbitDist = Math.hypot(chaseDist, chaseHeight - 0.92)
      const orbitPitch = THREE.MathUtils.clamp(basePitch + freePitch, 0.05, 0.95)
      const horizDist = orbitDist * Math.cos(orbitPitch)
      const vertHeight = 0.92 + orbitDist * Math.sin(orbitPitch)
      tmpDesiredCam
        .copy(tmpPos)
        .addScaledVector(tmpFlatFwd, -Math.cos(freeYaw) * horizDist)
        .addScaledVector(
          tmpFlatRight,
          Math.sin(freeYaw) * horizDist - tel.steeringRad * 1.4 * (1 - freeBlend),
        )
      tmpDesiredCam.y = Math.max(tmpPos.y + vertHeight, 0.65)

      tmpDesiredLook
        .copy(tmpPos)
        .addScaledVector(tmpFlatFwd, THREE.MathUtils.lerp(3.8, 0.4, freeBlend))
      tmpDesiredLook.y = tmpPos.y + 0.92

      const posFollow = freeBlend > 0.01 ? 12.5 : 7.5
      camPosRef.current.lerp(tmpDesiredCam, 1 - Math.exp(-posFollow * dt))
      camTargetRef.current.lerp(tmpDesiredLook, 1 - Math.exp(-12 * dt))
      camera.position.copy(camPosRef.current)
      camera.lookAt(camTargetRef.current)

      const targetFov = 48 + speedRatio * 16 + (tel.boostActive ? 6 : 0)
      camFovRef.current = THREE.MathUtils.lerp(camFovRef.current, targetFov, dt * 5)
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      if (Math.abs(camera.fov - camFovRef.current) > 0.02) {
        camera.fov = camFovRef.current
        camera.updateProjectionMatrix()
      }
    }
  }, -1)

  const lightsActive = headlightsOn || weatherMood === 'night'
  const beamIntensity = weatherMood === 'night' ? 220 : weatherMood === 'sunset' ? 110 : 40

  return (
    <RigidBody
      ref={bodyRef}
      type="dynamic"
      position={spawnPosition}
      rotation={[0, spawnRotationY, 0]}
      colliders={false}
      linearDamping={0.08}
      angularDamping={0.45}
      canSleep={false}
      onCollisionEnter={() => {
        const spd = telemetryRef.current.speedKmh
        if (spd > 8) {
          soundEngine.playImpact(Math.min(1, spd / 110))
        }
      }}
    >
      {/* 3-tier compound chassis + greenhouse + roof colliders (low EV battery CG, zero rollover clipping) */}
      <CuboidCollider
        args={[2.51, 0.37, 0.96]}
        position={[0.02, 0.57, 0]}
        mass={1860}
        friction={0.18}
        restitution={0.12}
      />
      <CuboidCollider
        args={[1.38, 0.21, 0.77]}
        position={[-0.42, 1.13, 0]}
        mass={55}
        friction={0.25}
        restitution={0.08}
      />
      <CuboidCollider
        args={[0.78, 0.08, 0.64]}
        position={[-0.56, 1.4, 0]}
        mass={35}
        friction={0.32}
        restitution={0.06}
      />

      <group ref={chassisVisualRef}>
        {assembler && <primitive object={assembler.root} />}
        {assembler && (
          <mesh
            geometry={shadowProxyGeo}
            material={shadowProxyMat}
            castShadow
          />
        )}
      </group>

      {loading && !assembler && (
        <Html center position={[0, 1.4, 0]}>
          <div className="carbon-panel border border-cyan-400/40 px-4 py-2 rounded-xl flex items-center gap-2.5 shadow-2xl whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
            <span className="text-xs font-mono text-cyan-200">
              正在装配 Xiaomi SU7 物理试驾车模...
            </span>
          </div>
        </Html>
      )}

      {/* Real Headlight Road Illumination Beams */}
      <primitive object={headlampTargetL} />
      <primitive object={headlampTargetR} />
      {lightsActive && (
        <>
          <spotLight
            position={[2.35, 0.72, -0.7]}
            target={headlampTargetL}
            color="#e0f2fe"
            intensity={beamIntensity}
            distance={75}
            angle={0.48}
            penumbra={0.65}
            decay={1.4}
          />
          <spotLight
            position={[2.35, 0.72, 0.7]}
            target={headlampTargetR}
            color="#e0f2fe"
            intensity={beamIntensity}
            distance={75}
            angle={0.48}
            penumbra={0.65}
            decay={1.4}
          />
        </>
      )}
    </RigidBody>
  )
}
