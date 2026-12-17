import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { CarViewerState } from '../types/car'
import { Su7SoundEngine } from './soundEngine'
import {
  DRIVE_CAMERAS,
  DRIVE_MODES,
  WEATHER_MOODS,
  createInitialTelemetry,
  getQualityPreset,
  loadQualityPreset,
  saveQualityPreset,
  type DriveCameraId,
  type DriveMode,
  type GameMapId,
  type InputControlsState,
  type LiveTelemetry,
  type QualityPresetId,
  type WeatherMood,
} from './types'
import { getMapMeta } from './maps/mapData'
import { GameEnvironment } from './GameEnvironment'
import { DrivingEffects } from './DrivingEffects'
import { DrivingHud } from './DrivingHud'
import { resolveSurfaceAt, type SurfaceKind } from './surfaces'
import type { LevelMeta } from './LevelLoader'
import { WorkerGameWorld } from '../engine/WorkerGameWorld'
import { GhostCar } from './GhostCar'

const DrivingStage = lazy(() => import('./DrivingStage'))

function EnginePerfSampler({
  telemetryRef,
}: {
  telemetryRef: MutableRefObject<LiveTelemetry>
}) {
  const { gl } = useThree()

  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])

  // Snapshot full previous-frame WebGL2 draw calls & triangles across all passes, then reset
  useFrame(() => {
    const tel = telemetryRef.current
    tel.drawCalls = gl.info.render.calls
    tel.triangles = gl.info.render.triangles
    tel.geometries = gl.info.memory.geometries
    tel.textures = gl.info.memory.textures
    gl.info.reset()
  }, -3)

  return null
}

interface DrivingSimulatorProps {
  carState: CarViewerState
  onPatchCar: (patch: Partial<CarViewerState>) => void
  onOpenShowroom: () => void
}

export function DrivingSimulator({
  carState,
  onPatchCar,
  onOpenShowroom,
}: DrivingSimulatorProps) {
  const [mapId, setMapId] = useState<GameMapId>('proving-ground')
  const [weatherMood, setWeatherMood] = useState<WeatherMood>('day')
  const [driveMode, setDriveMode] = useState<DriveMode>('sport-plus')
  const [cameraId, setCameraId] = useState<DriveCameraId>('chase')
  const [headlightsOn, setHeadlightsOn] = useState(true)
  const [muted, setMuted] = useState(false)
  const [garageOpen, setGarageOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [perfOpen, setPerfOpen] = useState(false)
  const [qualityId, setQualityId] = useState<QualityPresetId>(() => loadQualityPreset())
  const [resetTrigger, setResetTrigger] = useState(0)
  const [customLevel, setCustomLevel] = useState<{ url: string; name: string } | null>(() => {
    if (typeof window === 'undefined') return null
    const levelParam = new URLSearchParams(window.location.search).get('level')
    if (!levelParam) return null
    const rawName = decodeURIComponent(levelParam.split('/').pop() || '')
    const cleanName = rawName.replace(/\.(glb|gltf)$/i, '') || '自定义 GLB 关卡'
    return { url: levelParam, name: cleanName }
  })
  const [customLevelMeta, setCustomLevelMeta] = useState<LevelMeta | null>(null)
  const [levelError, setLevelError] = useState<string | null>(null)
  const [dragLevelActive, setDragLevelActive] = useState(false)
  const [stageReady, setStageReady] = useState(false)
  const levelSurfaceQueryRef = useRef<((x: number, z: number) => SurfaceKind) | null>(null)
  const customObjectUrlRef = useRef<string | null>(null)
  const gameWorld = useMemo(() => new WorkerGameWorld(), [])

  const mapMeta = useMemo(() => getMapMeta(mapId), [mapId])
  const spawnPosition = useMemo<[number, number, number]>(
    () =>
      customLevel
        ? customLevelMeta?.spawnPosition ?? [0, 1.6, 0]
        : mapMeta.spawnPosition,
    [customLevel, customLevelMeta, mapMeta],
  )
  const spawnRotationY = useMemo(
    () =>
      customLevel
        ? customLevelMeta?.spawnRotationY ?? 0
        : mapMeta.spawnRotationY,
    [customLevel, customLevelMeta, mapMeta],
  )
  const qualitySpec = useMemo(() => getQualityPreset(qualityId), [qualityId])
  const raceEnabled = !customLevel && mapId === 'proving-ground'
  const soundEngine = useMemo(() => new Su7SoundEngine(), [])
  const telemetryRef = useRef(createInitialTelemetry())
  const inputRef = useRef<InputControlsState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    handbrake: false,
    boost: false,
    lookLeft: false,
    lookRight: false,
    lookUp: false,
    lookDown: false,
  })

  useEffect(() => {
    gameWorld.start()
    return () => {
      soundEngine.dispose()
      gameWorld.stop()
      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current)
      }
    }
  }, [gameWorld, soundEngine])

  useEffect(() => {
    soundEngine.setMuted(muted)
  }, [soundEngine, muted])

  const handleSelectMap = useCallback((id: GameMapId) => {
    const next = getMapMeta(id)
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current)
      customObjectUrlRef.current = null
    }
    levelSurfaceQueryRef.current = null
    setCustomLevel(null)
    setCustomLevelMeta(null)
    setLevelError(null)
    setMapId(id)
    setWeatherMood(next.recommendedMood)
    setResetTrigger((n) => n + 1)
  }, [])

  const handleLoadLevelFile = useCallback((file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setLevelError('请导入 .glb 或 .gltf 格式的赛道关卡文件')
      return
    }
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current)
    }
    const url = URL.createObjectURL(file)
    customObjectUrlRef.current = url
    levelSurfaceQueryRef.current = null
    setCustomLevelMeta(null)
    setLevelError(null)
    setCustomLevel({ url, name: file.name })
  }, [])

  const handleLoadSampleLevel = useCallback(() => {
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current)
      customObjectUrlRef.current = null
    }
    levelSurfaceQueryRef.current = null
    setCustomLevelMeta(null)
    setLevelError(null)
    setCustomLevel({ url: '/assets/levels/sample-loop.glb', name: '示例椭圆回路' })
  }, [])

  const handleExitCustomLevel = useCallback(() => {
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current)
      customObjectUrlRef.current = null
    }
    levelSurfaceQueryRef.current = null
    setCustomLevel(null)
    setCustomLevelMeta(null)
    setLevelError(null)
    setResetTrigger((n) => n + 1)
  }, [])

  const resolveSurface = useCallback(
    (x: number, z: number): SurfaceKind => {
      if (customLevel) {
        return levelSurfaceQueryRef.current?.(x, z) ?? 'asphalt'
      }
      return resolveSurfaceAt(mapId, x, z)
    },
    [customLevel, mapId],
  )

  const handleSelectQuality = useCallback((id: QualityPresetId) => {
    setQualityId(id)
    saveQualityPreset(id)
  }, [])

  const handleStageReady = useCallback(() => {
    setStageReady(true)
  }, [])

  const handleLevelLoaded = useCallback((meta: LevelMeta) => {
    setCustomLevelMeta(meta)
    setLevelError(null)
    setResetTrigger((n) => n + 1)
  }, [])

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      soundEngine.unlock()
      const code = e.code
      if (code === 'KeyW') {
        inputRef.current.forward = true
      } else if (code === 'KeyS') {
        inputRef.current.backward = true
      } else if (code === 'KeyA') {
        inputRef.current.left = true
      } else if (code === 'KeyD') {
        inputRef.current.right = true
      } else if (code === 'ArrowLeft') {
        e.preventDefault()
        inputRef.current.lookLeft = true
      } else if (code === 'ArrowRight') {
        e.preventDefault()
        inputRef.current.lookRight = true
      } else if (code === 'ArrowUp') {
        e.preventDefault()
        inputRef.current.lookUp = true
      } else if (code === 'ArrowDown') {
        e.preventDefault()
        inputRef.current.lookDown = true
      } else if (code === 'Space') {
        e.preventDefault()
        inputRef.current.handbrake = true
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        inputRef.current.boost = true
      } else if (!e.repeat) {
        if (code === 'KeyC') {
          setCameraId((prev) => {
            const idx = DRIVE_CAMERAS.findIndex((c) => c.id === prev)
            return DRIVE_CAMERAS[(idx + 1) % DRIVE_CAMERAS.length].id
          })
        } else if (code === 'KeyM') {
          soundEngine.playChime('mode')
          setDriveMode((prev) => {
            const idx = DRIVE_MODES.findIndex((m) => m.id === prev)
            return DRIVE_MODES[(idx + 1) % DRIVE_MODES.length].id
          })
        } else if (code === 'KeyT') {
          setWeatherMood((prev) => {
            const idx = WEATHER_MOODS.findIndex((w) => w.id === prev)
            return WEATHER_MOODS[(idx + 1) % WEATHER_MOODS.length].id
          })
        } else if (code === 'KeyL') {
          setHeadlightsOn((v) => !v)
        } else if (code === 'KeyV') {
          setMuted((v) => !v)
        } else if (code === 'KeyR') {
          setResetTrigger((n) => n + 1)
        } else if (code === 'KeyG') {
          setGarageOpen((v) => !v)
        } else if (code === 'KeyH') {
          setHelpOpen((v) => !v)
        } else if (code === 'F3') {
          e.preventDefault()
          setPerfOpen((v) => !v)
        }
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code
      if (code === 'KeyW') inputRef.current.forward = false
      else if (code === 'KeyS') inputRef.current.backward = false
      else if (code === 'KeyA') inputRef.current.left = false
      else if (code === 'KeyD') inputRef.current.right = false
      else if (code === 'ArrowLeft') inputRef.current.lookLeft = false
      else if (code === 'ArrowRight') inputRef.current.lookRight = false
      else if (code === 'ArrowUp') inputRef.current.lookUp = false
      else if (code === 'ArrowDown') inputRef.current.lookDown = false
      else if (code === 'Space') inputRef.current.handbrake = false
      else if (code === 'ShiftLeft' || code === 'ShiftRight') inputRef.current.boost = false
    }

    const onBlur = () => {
      inputRef.current = {
        forward: false,
        backward: false,
        left: false,
        right: false,
        handbrake: false,
        boost: false,
        lookLeft: false,
        lookRight: false,
        lookUp: false,
        lookDown: false,
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [soundEngine])

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#060911]"
      onPointerDown={() => soundEngine.unlock()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragLevelActive(true)
        }
      }}
      onDragLeave={(e) => {
        e.preventDefault()
        if (e.currentTarget === e.target) setDragLevelActive(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragLevelActive(false)
        const file = e.dataTransfer.files?.[0]
        if (file) handleLoadLevelFile(file)
      }}
    >
      <Canvas
        shadows
        dpr={qualitySpec.dpr}
        camera={{
          position: [mapMeta.spawnPosition[0] - 7.5, mapMeta.spawnPosition[1] + 2.5, mapMeta.spawnPosition[2]],
          fov: 50,
          near: 0.15,
          far: 900,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <EnginePerfSampler telemetryRef={telemetryRef} />
        <GameEnvironment mood={weatherMood} quality={qualitySpec} telemetryRef={telemetryRef} />

        <Suspense fallback={null}>
          <DrivingStage
            carState={carState}
            mapId={mapId}
            weatherMood={weatherMood}
            driveMode={driveMode}
            cameraId={cameraId}
            headlightsOn={headlightsOn}
            qualitySpec={qualitySpec}
            customLevel={customLevel}
            levelSurfaceQueryRef={levelSurfaceQueryRef}
            onLevelLoaded={handleLevelLoaded}
            onLevelError={setLevelError}
            resolveSurface={resolveSurface}
            gameWorld={gameWorld}
            raceEnabled={raceEnabled}
            spawnPosition={spawnPosition}
            spawnRotationY={spawnRotationY}
            resetTrigger={resetTrigger}
            inputRef={inputRef}
            telemetryRef={telemetryRef}
            soundEngine={soundEngine}
            onReady={handleStageReady}
          />
        </Suspense>

        <DrivingEffects telemetryRef={telemetryRef} />
        <GhostCar gameWorld={gameWorld} enabled={raceEnabled} />
      </Canvas>

      {!stageReady && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#060911]/45">
          <div className="carbon-panel flex items-center gap-3 rounded-2xl border border-cyan-400/35 px-5 py-3 shadow-2xl">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
            <span className="font-mono text-xs text-cyan-200">正在加载 3D 物理引擎与赛道...</span>
          </div>
        </div>
      )}

      <DrivingHud
        carState={carState}
        onPatchCar={onPatchCar}
        mapId={mapId}
        onSelectMap={handleSelectMap}
        weatherMood={weatherMood}
        onSelectWeather={setWeatherMood}
        driveMode={driveMode}
        onSelectDriveMode={(m) => {
          soundEngine.unlock()
          soundEngine.playChime('mode')
          setDriveMode(m)
        }}
        cameraId={cameraId}
        onSelectCamera={setCameraId}
        headlightsOn={headlightsOn}
        onToggleHeadlights={() => setHeadlightsOn((v) => !v)}
        muted={muted}
        onToggleMuted={() => {
          soundEngine.unlock()
          setMuted((v) => !v)
        }}
        garageOpen={garageOpen}
        onToggleGarage={() => setGarageOpen((v) => !v)}
        helpOpen={helpOpen}
        onToggleHelp={() => setHelpOpen((v) => !v)}
        perfOpen={perfOpen}
        onTogglePerf={() => setPerfOpen((v) => !v)}
        qualityId={qualityId}
        onSelectQuality={handleSelectQuality}
        onResetCar={() => setResetTrigger((n) => n + 1)}
        onOpenShowroom={onOpenShowroom}
        customLevelName={customLevel ? customLevel.name : null}
        levelError={levelError}
        onUploadLevel={handleLoadLevelFile}
        onLoadSampleLevel={handleLoadSampleLevel}
        onExitCustomLevel={handleExitCustomLevel}
        gameWorld={gameWorld}
        raceEnabled={raceEnabled}
        onToggleGhost={() => {
          gameWorld.setGhostEnabled(!gameWorld.getSnapshot().race.ghostEnabled)
        }}
        telemetryRef={telemetryRef}
      />

      {dragLevelActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm border-2 border-dashed border-cyan-400">
          <div className="carbon-panel border border-cyan-400/50 rounded-2xl px-8 py-6 text-center shadow-2xl">
            <p className="text-lg font-bold text-cyan-300">释放以加载 GLB 赛道关卡</p>
            <p className="text-xs text-slate-400 mt-1">
              支持 .glb / .gltf · COL_* 碰撞 · ROAD_* / GRAVEL_* / CURB_* / GRASS_* 路面分区
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
