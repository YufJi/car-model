import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import type { RaceWorld } from '../engine/GameWorld'
import { AI_DRIVERS, type AiDriverSpec } from '../engine/ai'
import {
  getSu7LodGeometries,
  getSu7LodMaterials,
  SU7_LOD_WHEEL_POSITIONS,
} from './Su7LodCar'

const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)

function AiRacerCar({
  gameWorld,
  index,
  driver,
}: {
  gameWorld: RaceWorld
  index: number
  driver: AiDriverSpec
}) {
  const groupRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<RapierRigidBody>(null)
  const wheelInstRef = useRef<THREE.InstancedMesh>(null)
  const hubInstRef = useRef<THREE.InstancedMesh>(null)
  const generationRef = useRef(-1)

  const geos = useMemo(() => getSu7LodGeometries(), [])
  const mats = useMemo(() => getSu7LodMaterials(driver.color, false), [driver.color])
  const qYaw = useMemo(() => new THREE.Quaternion(), [])
  const qPitch = useMemo(() => new THREE.Quaternion(), [])
  const qSteer = useMemo(() => new THREE.Quaternion(), [])
  const qSpin = useMemo(() => new THREE.Quaternion(), [])
  const qWheel = useMemo(() => new THREE.Quaternion(), [])
  const wheelDummy = useMemo(() => new THREE.Object3D(), [])

  const initial = gameWorld.getAiRenderCars(0)[index] ?? {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    steer: 0,
    wheelSpin: 0,
    braking: false,
    speed: 0,
  }

  const updateWheels = (steerAngle: number, wheelSpin: number) => {
    const wheels = wheelInstRef.current
    const hubs = hubInstRef.current
    if (!wheels || !hubs) return
    qSpin.setFromAxisAngle(Z_AXIS, -wheelSpin)
    for (let i = 0; i < SU7_LOD_WHEEL_POSITIONS.length; i++) {
      const [x, z] = SU7_LOD_WHEEL_POSITIONS[i]
      qSteer.setFromAxisAngle(Y_AXIS, i < 2 ? -steerAngle : 0)
      qWheel.copy(qSteer).multiply(qSpin)
      wheelDummy.position.set(x, 0.36, z)
      wheelDummy.quaternion.copy(qWheel)
      wheelDummy.scale.set(1, 1, 1)
      wheelDummy.updateMatrix()
      wheels.setMatrixAt(i, wheelDummy.matrix)
      hubs.setMatrixAt(i, wheelDummy.matrix)
    }
    wheels.instanceMatrix.needsUpdate = true
    hubs.instanceMatrix.needsUpdate = true
  }

  useLayoutEffect(() => {
    updateWheels(initial.steer, initial.wheelSpin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame(() => {
    const car = gameWorld.getAiRenderCars(performance.now())[index]
    if (!car) return
    const group = groupRef.current
    const body = bodyRef.current

    qYaw.setFromAxisAngle(Y_AXIS, car.yaw)
    qPitch.setFromAxisAngle(Z_AXIS, car.pitch)
    qYaw.multiply(qPitch)

    if (group) {
      group.position.set(car.x, car.y, car.z)
      group.quaternion.copy(qYaw)
    }

    const generation = gameWorld.getGeneration()
    if (body) {
      if (generationRef.current !== generation) {
        generationRef.current = generation
        body.setTranslation({ x: car.x, y: car.y, z: car.z }, true)
        body.setRotation({ x: qYaw.x, y: qYaw.y, z: qYaw.z, w: qYaw.w }, true)
      } else {
        body.setNextKinematicTranslation({ x: car.x, y: car.y, z: car.z })
        body.setNextKinematicRotation({ x: qYaw.x, y: qYaw.y, z: qYaw.z, w: qYaw.w })
      }
    }

    updateWheels(car.steer, car.wheelSpin)
    const tailMat = mats.taillight as THREE.MeshBasicMaterial
    tailMat.color.set(car.braking ? '#ff2626' : '#b91c1c')
  })

  return (
    <>
      <group ref={groupRef} position={[initial.x, initial.y, initial.z]}>
        <mesh
          geometry={geos.body}
          material={mats.body}
          castShadow
          receiveShadow
        />
        <mesh geometry={geos.canopy} material={mats.canopy} castShadow />
        <mesh geometry={geos.trim} material={mats.trim} />
        <mesh geometry={geos.headlights} material={mats.headlight} />
        <mesh
          geometry={geos.taillight}
          material={mats.taillight}
          position={[-2.44, 0.74, 0]}
        />
        <instancedMesh
          ref={wheelInstRef}
          args={[geos.wheelOriented, mats.wheel, 4]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={hubInstRef}
          args={[geos.hubOriented, mats.hub, 4]}
          frustumCulled={false}
        />
      </group>
      <RigidBody
        ref={bodyRef}
        type="kinematicPosition"
        colliders={false}
        position={[initial.x, initial.y, initial.z]}
      >
        <CuboidCollider
          args={[2.3, 0.52, 0.82]}
          position={[0, 0.62, 0]}
          friction={0.25}
          restitution={0.15}
        />
      </RigidBody>
    </>
  )
}

export function AiRacers({
  gameWorld,
  enabled,
}: {
  gameWorld: RaceWorld
  enabled: boolean
}) {
  if (!enabled) return null
  return (
    <group>
      {AI_DRIVERS.map((driver, idx) => (
        <AiRacerCar key={driver.name} gameWorld={gameWorld} index={idx} driver={driver} />
      ))}
    </group>
  )
}
