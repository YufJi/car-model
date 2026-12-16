import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import {
  CAMERA_PRESETS,
  COCKPIT_VIEWS,
  type CameraPresetId,
  type CockpitViewId,
  type HotspotItem,
} from '../data/su7Config'

interface CameraRigProps {
  presetId: CameraPresetId
  cameraTrigger: number
  cockpitViewId: CockpitViewId
  cockpitIsolated: boolean
  activeHotspot: HotspotItem | null
  autoRotate: boolean
}

export function CameraRig({
  presetId,
  cameraTrigger,
  cockpitViewId,
  cockpitIsolated,
  activeHotspot,
  autoRotate,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()

  const desiredPos = useRef(new THREE.Vector3(6.45, 2.02, 5.95))
  const desiredTarget = useRef(new THREE.Vector3(0.15, 0.48, 0))
  const desiredFov = useRef(37)
  const isAnimating = useRef(true)

  // Move to preset (or dedicated interior sub-viewpoint) when camera state changes
  useEffect(() => {
    if (presetId === 'cockpit' && cockpitIsolated) {
      const view = COCKPIT_VIEWS.find((v) => v.id === cockpitViewId) ?? COCKPIT_VIEWS[0]
      desiredPos.current.set(...view.position)
      desiredTarget.current.set(...view.target)
      desiredFov.current = view.fov
    } else {
      const preset = CAMERA_PRESETS.find((p) => p.id === presetId) ?? CAMERA_PRESETS[0]
      desiredPos.current.set(...preset.position)
      desiredTarget.current.set(...preset.target)
      desiredFov.current = preset.fov ?? 38
    }
    // If returning from 4K panorama mode (camera parked at origin), snap cleanly to avoid flying through the car shell
    if (camera.position.lengthSq() < 0.01) {
      camera.position.copy(desiredPos.current)
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTarget.current)
        controlsRef.current.update()
      }
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = desiredFov.current
        camera.updateProjectionMatrix()
      }
    }
    isAnimating.current = true
  }, [presetId, cameraTrigger, cockpitViewId, cockpitIsolated, camera])

  // Move to hotspot when selected
  useEffect(() => {
    if (!activeHotspot) return
    desiredPos.current.set(...activeHotspot.cameraPos)
    desiredTarget.current.set(...activeHotspot.cameraTarget)
    desiredFov.current = 35
    isAnimating.current = true
  }, [activeHotspot])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls) return

    if (isAnimating.current) {
      const t = 1 - Math.exp(-5.5 * Math.min(delta, 0.05))
      camera.position.lerp(desiredPos.current, t)
      controls.target.lerp(desiredTarget.current, t)

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov.current, t)
        camera.updateProjectionMatrix()
      }

      if (
        camera.position.distanceTo(desiredPos.current) < 0.025 &&
        controls.target.distanceTo(desiredTarget.current) < 0.025
      ) {
        isAnimating.current = false
      }
    }

    controls.update()
  })

  const inIsolatedCockpit = presetId === 'cockpit' && cockpitIsolated

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      autoRotate={autoRotate}
      autoRotateSpeed={0.85}
      minDistance={inIsolatedCockpit ? 0.35 : 0.65}
      maxDistance={inIsolatedCockpit ? 5.8 : 11}
      maxPolarAngle={inIsolatedCockpit ? Math.PI * 0.68 : Math.PI / 2 - 0.03}
      onStart={() => {
        // Immediately yield control when user grabs the viewport
        isAnimating.current = false
      }}
    />
  )
}
