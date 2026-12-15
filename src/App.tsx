import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { SU7Model } from './components/SU7Model'
import { ShowroomStage } from './components/ShowroomStage'
import { CameraRig } from './components/CameraRig'
import { PerformanceHud } from './components/PerformanceHud'
import { SU7_HOTSPOTS, type HotspotItem } from './data/su7Config'
import { DEFAULT_CAR_STATE, type CarViewerState } from './types/car'

export default function App() {
  const [state, setState] = useState<CarViewerState>(DEFAULT_CAR_STATE)
  const [modelInfo, setModelInfo] = useState<{ name: string; meshCount: number } | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const objectUrlRef = useRef<string | null>(null)

  const handlePatch = useCallback((patch: Partial<CarViewerState>) => {
    setState((prev) => ({ ...prev, ...patch }))
  }, [])

  const handleSelectHotspot = useCallback((hotspot: HotspotItem | null) => {
    setState((prev) => ({
      ...prev,
      activeHotspotId: hotspot ? hotspot.id : null,
      autoRotate: hotspot ? false : prev.autoRotate,
    }))
  }, [])

  const handleUploadModel = useCallback((file: File) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
    }
    const url = URL.createObjectURL(file)
    objectUrlRef.current = url
    setModelError(null)
    setState((prev) => ({
      ...prev,
      customModelUrl: url,
      customModelName: file.name,
      activeHotspotId: null,
    }))
  }, [])

  const handleResetModel = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
    setModelError(null)
    setState((prev) => ({
      ...prev,
      customModelUrl: null,
      customModelName: null,
    }))
  }, [])

  const handleCaptureSnapshot = useCallback(() => {
    const canvas = glCanvasRef.current
    if (!canvas) return
    const dataUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.download = `xiaomi-su7-${state.paintId}-${Date.now()}.png`
    link.href = dataUrl
    link.click()
  }, [state.paintId])

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }
    }
  }, [])

  const activeHotspot =
    SU7_HOTSPOTS.find((h) => h.id === state.activeHotspotId) ?? null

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
          if (state.activeHotspotId) handleSelectHotspot(null)
        }}
      >
        <ShowroomStage
          environmentId={state.environmentId}
          speedKmh={state.speedKmh}
          headlightsOn={state.headlightsOn}
        />
        <SU7Model
          state={state}
          onSelectHotspot={handleSelectHotspot}
          onModelLoaded={(info) => {
            setModelInfo(info)
            setModelError(null)
          }}
          onModelError={(err) => setModelError(err)}
        />
        <CameraRig
          presetId={state.cameraPreset}
          cameraTrigger={state.cameraTrigger}
          activeHotspot={activeHotspot}
          autoRotate={state.autoRotate}
        />
      </Canvas>

      <PerformanceHud
        state={state}
        onChange={handlePatch}
        onSelectHotspot={handleSelectHotspot}
        onUploadModel={handleUploadModel}
        onResetModel={handleResetModel}
        onCaptureSnapshot={handleCaptureSnapshot}
        modelInfo={modelInfo}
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
