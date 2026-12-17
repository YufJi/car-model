import { useCallback, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { SU7Model } from './components/SU7Model'
import { SU7InteriorModel, type InteriorModelInfo } from './components/SU7InteriorModel'
import { SU7PanoramaViewer } from './components/SU7PanoramaViewer'
import { ShowroomStage } from './components/ShowroomStage'
import { CameraRig } from './components/CameraRig'
import { PerformanceHud } from './components/PerformanceHud'
import { SU7_HOTSPOTS, type HotspotItem } from './data/su7Config'
import type { CarViewerState } from './types/car'

interface ShowroomExperienceProps {
  carState: CarViewerState
  onPatchCar: (patch: Partial<CarViewerState>) => void
  onUploadModel: (file: File) => void
  onResetModel: () => void
  onOpenDriving: () => void
}

export default function ShowroomExperience({
  carState,
  onPatchCar,
  onUploadModel,
  onResetModel,
  onOpenDriving,
}: ShowroomExperienceProps) {
  const [modelInfo, setModelInfo] = useState<{ name: string; meshCount: number } | null>(null)
  const [interiorInfo, setInteriorInfo] = useState<InteriorModelInfo | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const panoCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const handleSelectHotspot = useCallback(
    (hotspot: HotspotItem | null) => {
      onPatchCar({
        activeHotspotId: hotspot ? hotspot.id : null,
        ...(hotspot ? { autoRotate: false } : {}),
      })
    },
    [onPatchCar],
  )

  const handleUploadModel = useCallback(
    (file: File) => {
      setModelError(null)
      onUploadModel(file)
    },
    [onUploadModel],
  )

  const handleResetModel = useCallback(() => {
    setModelError(null)
    onResetModel()
  }, [onResetModel])

  const activeHotspot =
    SU7_HOTSPOTS.find((h) => h.id === carState.activeHotspotId) ?? null
  const isPanoCockpit =
    carState.cameraPreset === 'cockpit' &&
    carState.cockpitMode === 'pano' &&
    !carState.customModelUrl
  const isIsolatedCockpit =
    carState.cameraPreset === 'cockpit' &&
    carState.cockpitMode === 'isolated' &&
    !carState.customModelUrl

  const handleCaptureSnapshot = useCallback(() => {
    const canvas = isPanoCockpit ? panoCanvasRef.current : glCanvasRef.current
    if (!canvas) return
    const dataUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.download = isPanoCockpit
      ? `xiaomi-su7-interior-${carState.interiorThemeId}-${carState.panoSeatId}-${Date.now()}.png`
      : `xiaomi-su7-${carState.paintId}-${Date.now()}.png`
    link.href = dataUrl
    link.click()
  }, [
    isPanoCockpit,
    carState.interiorThemeId,
    carState.panoSeatId,
    carState.paintId,
  ])

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#07090d]"
      onDragOver={(e) => {
        e.preventDefault()
        setDragActive(true)
      }}
      onDragLeave={(e) => {
        e.preventDefault()
        if (e.currentTarget === e.target) setDragActive(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragActive(false)
        const file = e.dataTransfer.files?.[0]
        if (file && /\.(glb|gltf)$/i.test(file.name)) {
          handleUploadModel(file)
        } else if (file) {
          setModelError('请上传 .glb 或 .gltf 格式的 3D 模型文件')
        }
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        frameloop={isPanoCockpit ? 'never' : 'always'}
        camera={{ position: [6.45, 2.02, 5.95], fov: 37, near: 0.1, far: 100 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          glCanvasRef.current = gl.domElement
        }}
        onPointerMissed={() => {
          if (carState.activeHotspotId) handleSelectHotspot(null)
        }}
      >
        <ShowroomStage
          environmentId={carState.environmentId}
          speedKmh={carState.speedKmh}
          headlightsOn={carState.headlightsOn}
        />
        <SU7Model
          state={carState}
          hidden={isIsolatedCockpit}
          onSelectHotspot={handleSelectHotspot}
          onModelLoaded={(info) => {
            setModelInfo(info)
            setModelError(null)
          }}
          onModelError={(err) => setModelError(err)}
        />
        {isIsolatedCockpit && (
          <SU7InteriorModel
            state={carState}
            onLoaded={(info) => {
              setInteriorInfo(info)
              setModelError(null)
            }}
            onError={(err) => setModelError(err)}
          />
        )}
        <CameraRig
          presetId={carState.cameraPreset}
          cameraTrigger={carState.cameraTrigger}
          cockpitViewId={carState.cockpitViewId}
          cockpitIsolated={isIsolatedCockpit}
          activeHotspot={activeHotspot}
          autoRotate={carState.autoRotate}
        />
      </Canvas>

      {isPanoCockpit && (
        <div className="fixed inset-0 z-20 bg-[#090d14]">
          <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0, 0], fov: carState.panoFov, near: 0.1, far: 200 }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: THREE.NoToneMapping,
            }}
            onCreated={({ gl }) => {
              panoCanvasRef.current = gl.domElement
            }}
          >
            <SU7PanoramaViewer
              interiorThemeId={carState.interiorThemeId}
              seatId={carState.panoSeatId}
              targetFov={carState.panoFov}
              resetTrigger={carState.panoResetTrigger}
              autoRotate={carState.autoRotate}
              onFovChange={(fov) => onPatchCar({ panoFov: fov })}
            />
          </Canvas>
        </div>
      )}

      <PerformanceHud
        state={carState}
        onChange={onPatchCar}
        onSelectHotspot={handleSelectHotspot}
        onUploadModel={handleUploadModel}
        onResetModel={handleResetModel}
        onCaptureSnapshot={handleCaptureSnapshot}
        onOpenDriving={onOpenDriving}
        modelInfo={modelInfo}
        interiorInfo={interiorInfo}
        modelError={modelError}
      />

      {dragActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm border-2 border-dashed border-cyan-400">
          <div className="carbon-panel border border-cyan-400/50 rounded-2xl px-8 py-6 text-center shadow-2xl">
            <p className="text-lg font-bold text-cyan-300">释放以加载自定义 3D 车模</p>
            <p className="text-xs text-slate-400 mt-1">支持 .glb / .gltf 格式</p>
          </div>
        </div>
      )}
    </div>
  )
}
