import type {
  CameraPresetId,
  CockpitMode,
  CockpitViewId,
  EnvironmentId,
  PanoSeatId,
} from '../data/su7Config'
import type { GradeSlug } from '../kit/types'

export type PaintFinish = 'gloss' | 'satin' | 'carbon'
export type WingMode = 'closed' | 'cruise' | 'track'
export type SuspensionMode = 'comfort' | 'sport' | 'track'
export type DoorsOpenMode = 'closed' | 'front' | 'all'
export type CaliperStyleMode = 'standard' | 'brembo'
export type MirrorFinishMode = 'black' | 'body'

export interface OptionalPackagesState {
  techComfort: boolean
  electricSpoiler: boolean
  carbonExterior: boolean
  sportBlackout: boolean
  carbonSteering: boolean
  speaker25: boolean
  rearScreen: boolean
}

export interface CarViewerState {
  gradeSlug: GradeSlug
  paintId: string
  paintFinish: PaintFinish
  wheelId: string
  caliperId: string
  caliperStyle: CaliperStyleMode
  mirrorFinish: MirrorFinishMode
  interiorThemeId: string
  ambientColor: string
  packages: OptionalPackagesState
  doorsOpen: DoorsOpenMode
  frunkOpen: boolean
  trunkOpen: boolean
  environmentId: EnvironmentId
  cameraPreset: CameraPresetId
  cameraTrigger: number
  cockpitMode: CockpitMode
  panoSeatId: PanoSeatId
  panoFov: number
  panoResetTrigger: number
  cockpitViewId: CockpitViewId
  cockpitHideRoof: boolean
  cockpitHideDoors: boolean
  autoRotate: boolean
  headlightsOn: boolean
  taillightsOn: boolean
  brakingOn: boolean
  wingMode: WingMode
  suspensionMode: SuspensionMode
  speedKmh: number
  cabinReveal: boolean
  wireframeMode: boolean
  showHotspots: boolean
  activeHotspotId: string | null
  customModelUrl: string | null
  customModelName: string | null
}

export const DEFAULT_CAR_STATE: CarViewerState = {
  gradeSlug: 'max',
  paintId: 'capri-blue',
  paintFinish: 'gloss',
  wheelId: 'forged-plum-21',
  caliperId: 'red',
  caliperStyle: 'brembo',
  mirrorFinish: 'black',
  interiorThemeId: 'nebula-purple',
  ambientColor: '#22d3ee',
  packages: {
    techComfort: true,
    electricSpoiler: true,
    carbonExterior: true,
    sportBlackout: false,
    carbonSteering: false,
    speaker25: true,
    rearScreen: false,
  },
  doorsOpen: 'closed',
  frunkOpen: false,
  trunkOpen: false,
  environmentId: 'track-dark',
  cameraPreset: 'hero',
  cameraTrigger: 0,
  cockpitMode: 'pano',
  panoSeatId: 'driver',
  panoFov: 66,
  panoResetTrigger: 0,
  cockpitViewId: 'overview',
  cockpitHideRoof: true,
  cockpitHideDoors: false,
  autoRotate: false,
  headlightsOn: true,
  taillightsOn: true,
  brakingOn: false,
  wingMode: 'closed',
  suspensionMode: 'sport',
  speedKmh: 0,
  cabinReveal: false,
  wireframeMode: false,
  showHotspots: false,
  activeHotspotId: null,
  customModelUrl: null,
  customModelName: null,
}
