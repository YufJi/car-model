import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import ShowroomExperience from './ShowroomExperience'
import { DEFAULT_CAR_STATE, type CarViewerState } from './types/car'

type AppMode = 'game' | 'showroom'

const DrivingSimulator = lazy(() =>
  import('./game/DrivingSimulator').then((m) => ({ default: m.DrivingSimulator })),
)

function ModeLoading({ label }: { label: string }) {
  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#07090d]">
      <div className="carbon-panel flex items-center gap-3 rounded-2xl border border-cyan-400/35 px-6 py-4 shadow-2xl">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
        <span className="font-mono text-xs tracking-wide text-cyan-200">{label}</span>
      </div>
    </div>
  )
}

export default function App() {
  const [appMode, setAppMode] = useState<AppMode>('showroom')
  const [state, setState] = useState<CarViewerState>(DEFAULT_CAR_STATE)
  const objectUrlRef = useRef<string | null>(null)

  const handlePatch = useCallback((patch: Partial<CarViewerState>) => {
    setState((prev) => ({ ...prev, ...patch }))
  }, [])

  const handleUploadModel = useCallback((file: File) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
    }
    const url = URL.createObjectURL(file)
    objectUrlRef.current = url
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
    setState((prev) => ({
      ...prev,
      customModelUrl: null,
      customModelName: null,
    }))
  }, [])

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }
    }
  }, [])

  return (
    <Suspense
      fallback={
        <ModeLoading
          label={
            appMode === 'game'
              ? '正在加载模拟驾驶场景...'
              : '正在加载静态 3D 展厅...'
          }
        />
      }
    >
      {appMode === 'game' ? (
        <DrivingSimulator
          carState={state}
          onPatchCar={handlePatch}
          onOpenShowroom={() => setAppMode('showroom')}
        />
      ) : (
        <ShowroomExperience
          carState={state}
          onPatchCar={handlePatch}
          onUploadModel={handleUploadModel}
          onResetModel={handleResetModel}
          onOpenDriving={() => setAppMode('game')}
        />
      )}
    </Suspense>
  )
}
