import type { AiRenderCar, StandingEntry } from './GameWorld'
import type {
  GhostPose,
  PlayerTick,
  RaceEvent,
  RaceRecord,
  RaceSnapshot,
} from './race'

export type SimWorkerInbound =
  | { type: 'init'; record: RaceRecord; ghostEnabled?: boolean }
  | { type: 'step'; dt: number; player: PlayerTick }
  | { type: 'reset' }
  | { type: 'ghost'; enabled: boolean }

export interface SimWorkerSnapshot {
  type: 'snapshot'
  tick: number
  race: RaceSnapshot
  standings: StandingEntry[]
  playerPosition: number
  totalRacers: number
  ghostPose: GhostPose
  aiCars: AiRenderCar[]
  events: RaceEvent[]
  generation: number
  record?: RaceRecord
}
