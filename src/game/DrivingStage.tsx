import { useEffect, type MutableRefObject } from 'react'
import { Physics } from '@react-three/rapier'
import type { CarViewerState } from '../types/car'
import type {
  DriveCameraId,
  DriveMode,
  GameMapId,
  InputControlsState,
  LiveTelemetry,
  QualityPresetSpec,
  WeatherMood,
} from './types'
import { ProvingGroundMap } from './maps/ProvingGroundMap'
import { CoastalHighwayMap } from './maps/CoastalHighwayMap'
import { CyberCityMap } from './maps/CyberCityMap'
import { DrivingVehicle } from './DrivingVehicle'
import type { SurfaceKind } from './surfaces'
import { LevelLoader, type LevelMeta } from './LevelLoader'
import type { RaceWorld } from '../engine/GameWorld'
import { AiRacers } from './AiRacers'
import type { Su7SoundEngine } from './soundEngine'

export interface DrivingStageProps {
  carState: CarViewerState
  mapId: GameMapId
  weatherMood: WeatherMood
  driveMode: DriveMode
  cameraId: DriveCameraId
  headlightsOn: boolean
  qualitySpec: QualityPresetSpec
  customLevel: { url: string; name: string } | null
  levelSurfaceQueryRef: MutableRefObject<((x: number, z: number) => SurfaceKind) | null>
  onLevelLoaded: (meta: LevelMeta) => void
  onLevelError: (message: string) => void
  resolveSurface: (x: number, z: number) => SurfaceKind
  gameWorld: RaceWorld
  raceEnabled: boolean
  spawnPosition: [number, number, number]
  spawnRotationY: number
  resetTrigger: number
  inputRef: MutableRefObject<InputControlsState>
  telemetryRef: MutableRefObject<LiveTelemetry>
  soundEngine: Su7SoundEngine
  onReady?: () => void
}

export default function DrivingStage({
  carState,
  mapId,
  weatherMood,
  driveMode,
  cameraId,
  headlightsOn,
  qualitySpec,
  customLevel,
  levelSurfaceQueryRef,
  onLevelLoaded,
  onLevelError,
  resolveSurface,
  gameWorld,
  raceEnabled,
  spawnPosition,
  spawnRotationY,
  resetTrigger,
  inputRef,
  telemetryRef,
  soundEngine,
  onReady,
}: DrivingStageProps) {
  useEffect(() => {
    onReady?.()
  }, [onReady])

  return (
    <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} updatePriority={-2}>
      {customLevel ? (
        <LevelLoader
          key={`custom:${customLevel.url}`}
          url={customLevel.url}
          name={customLevel.name}
          surfaceQueryRef={levelSurfaceQueryRef}
          onLoaded={onLevelLoaded}
          onError={onLevelError}
        />
      ) : (
        <>
          {mapId === 'proving-ground' && (
            <ProvingGroundMap
              key="proving-ground"
              mood={weatherMood}
              treeDensity={qualitySpec.treeDensity}
            />
          )}
          {mapId === 'coastal-highway' && (
            <CoastalHighwayMap key="coastal-highway" mood={weatherMood} />
          )}
          {mapId === 'cyber-city' && <CyberCityMap key="cyber-city" mood={weatherMood} />}
        </>
      )}

      <DrivingVehicle
        carState={carState}
        driveMode={driveMode}
        cameraId={cameraId}
        weatherMood={weatherMood}
        headlightsOn={headlightsOn}
        resolveSurface={resolveSurface}
        gameWorld={gameWorld}
        raceEnabled={raceEnabled}
        spawnPosition={spawnPosition}
        spawnRotationY={spawnRotationY}
        resetTrigger={resetTrigger}
        inputRef={inputRef}
        telemetryRef={telemetryRef}
        soundEngine={soundEngine}
      />
      <AiRacers gameWorld={gameWorld} enabled={raceEnabled} />
    </Physics>
  )
}
