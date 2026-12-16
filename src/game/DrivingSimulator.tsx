import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import type { CarViewerState } from '../types/car'
import { Su7SoundEngine } from './soundEngine'
import {
  DRIVE_CAMERAS,
  DRIVE_MODES,
  WEATHER_MOODS,
  createInitialTelemetry,
  type DriveCameraId,
  type DriveMode,
  type GameMapId,
  type InputControlsState,
  type WeatherMood,
} from './types'
import { getMapMeta } from './maps/mapData'
import { ProvingGroundMap } from './maps/ProvingGroundMap'
import { CoastalHighwayMap } from './maps/CoastalHighwayMap'
import { CyberCityMap } from './maps/CyberCityMap'
import { GameEnvironment } from './GameEnvironment'
import { DrivingVehicle } from './DrivingVehicle'
import { DrivingEffects } from './DrivingEffects'
import { DrivingHud } from './DrivingHud'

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
  const [resetTrigger, setResetTrigger] = useState(0)

  const mapMeta = useMemo(() => getMapMeta(mapId), [mapId])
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
    return () => {
      soundEngine.dispose()
    }
  }, [soundEngine])

  useEffect(() => {
    soundEngine.setMuted(muted)
  }, [soundEngine, muted])

  const handleSelectMap = useCallback((id: GameMapId) => {
    const next = getMapMeta(id)
    setMapId(id)
    setWeatherMood(next.recommendedMood)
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
    >
      <Canvas
        shadows
        dpr={[1, 1.75]}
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
        <GameEnvironment mood={weatherMood} telemetryRef={telemetryRef} />

        <Suspense fallback={null}>
          <Physics key={mapId} gravity={[0, -9.81, 0]} timeStep={1 / 60} updatePriority={-2}>
            {mapId === 'proving-ground' && <ProvingGroundMap mood={weatherMood} />}
            {mapId === 'coastal-highway' && <CoastalHighwayMap mood={weatherMood} />}
            {mapId === 'cyber-city' && <CyberCityMap mood={weatherMood} />}

            <DrivingVehicle
              carState={carState}
              driveMode={driveMode}
              cameraId={cameraId}
              weatherMood={weatherMood}
              headlightsOn={headlightsOn}
              spawnPosition={mapMeta.spawnPosition}
              spawnRotationY={mapMeta.spawnRotationY}
              resetTrigger={resetTrigger}
              inputRef={inputRef}
              telemetryRef={telemetryRef}
              soundEngine={soundEngine}
            />
          </Physics>
        </Suspense>

        <DrivingEffects telemetryRef={telemetryRef} />
      </Canvas>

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
        onResetCar={() => setResetTrigger((n) => n + 1)}
        onOpenShowroom={onOpenShowroom}
        telemetryRef={telemetryRef}
      />
    </div>
  )
}
