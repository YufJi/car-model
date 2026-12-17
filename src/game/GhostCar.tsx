import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { RaceWorld } from '../engine/GameWorld'
import { Su7LodCarMesh } from './Su7LodCar'

export function GhostCar({
  gameWorld,
  enabled,
}: {
  gameWorld: RaceWorld
  enabled: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)

  useFrame(() => {
    const group = groupRef.current
    if (!group) return
    const pose = gameWorld.getGhostPose()
    const visible = enabled && pose.active
    group.visible = visible
    if (!visible) return
    group.position.set(pose.x, pose.y, pose.z)
    group.rotation.set(0, pose.yaw, 0)
  })

  return (
    <group ref={groupRef} visible={false}>
      <Su7LodCarMesh color="#22d3ee" ghost />
    </group>
  )
}
