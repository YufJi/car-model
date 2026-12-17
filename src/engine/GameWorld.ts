import { nearestGpTrackPoint } from '../game/trackData'
import { AiRaceField } from './ai'
import {
  RaceDirector,
  TOTAL_RACE_LAPS,
  type GhostPose,
  type PlayerTick,
  type RaceEvent,
  type RaceRecord,
  type RaceSnapshot,
} from './race'

export interface StandingEntry {
  position: number
  name: string
  color: string
  isPlayer: boolean
  lap: number
  totalProgress: number
  finished: boolean
  gapText: string
  bestLapMs: number | null
}

export interface WorldSnapshot {
  race: RaceSnapshot
  ghostPose: GhostPose
  standings: StandingEntry[]
  playerPosition: number
  totalRacers: number
}

export interface AiRenderCar {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  steer: number
  wheelSpin: number
  braking: boolean
  speed: number
}

export interface RaceWorld {
  readonly isWorker: boolean
  step(dt: number, player: PlayerTick): void
  resetSession(): void
  setGhostEnabled(enabled: boolean): void
  consumeEvents(): RaceEvent[]
  getSnapshot(): WorldSnapshot
  getAiRenderCars(nowMs: number): AiRenderCar[]
  getGhostPose(): GhostPose
  getGeneration(): number
}

interface RawStanding {
  name: string
  color: string
  isPlayer: boolean
  lap: number
  totalProgress: number
  finished: boolean
  finishTimeMs: number | null
  bestLapMs: number | null
}

/**
 * Pure TypeScript game-world simulation kernel.
 * Owns fixed-timestep stepping, race timing / ghost recording and AI race field.
 * React components only read snapshots and issue reset / ghost-toggle commands.
 */
export class GameWorld implements RaceWorld {
  public readonly isWorker = false
  public readonly race: RaceDirector
  public readonly ai = new AiRaceField()
  private accumulator = 0
  private pendingEvents: RaceEvent[] = []

  constructor(initialRecord?: RaceRecord) {
    this.race = new RaceDirector(initialRecord)
  }

  public resetSession(): void {
    this.accumulator = 0
    this.pendingEvents = []
    this.race.resetSession()
    this.ai.reset()
  }

  public setGhostEnabled(enabled: boolean): void {
    this.race.setGhostEnabled(enabled)
  }

  public consumeEvents(): RaceEvent[] {
    if (this.pendingEvents.length === 0) return []
    const out = this.pendingEvents
    this.pendingEvents = []
    return out
  }

  public getAiRenderCars(_nowMs: number): AiRenderCar[] {
    return this.ai.cars
  }

  public getGhostPose(): GhostPose {
    return this.race.ghostPose
  }

  public getGeneration(): number {
    return this.ai.generation
  }

  public getRaceRecord(): RaceRecord {
    return this.race.getRaceRecord()
  }

  public step(dt: number, player: PlayerTick): RaceEvent[] {
    const fixed = 1 / 60
    this.accumulator = Math.min(0.12, this.accumulator + dt)
    const events: RaceEvent[] = []
    let steps = 0
    while (this.accumulator >= fixed && steps < 4) {
      this.accumulator -= fixed
      steps++
      const hit = nearestGpTrackPoint(player.x, player.z)
      const raceEvents = this.race.update(fixed, player, hit)
      for (let i = 0; i < raceEvents.length; i++) {
        events.push(raceEvents[i])
        this.pendingEvents.push(raceEvents[i])
      }
      this.ai.update(fixed, {
        playerS: hit.s,
        playerLat: hit.lat,
        playerSpeedMs: Math.abs(player.speedKmh) / 3.6,
        playerProgress: this.race.snapshot.playerProgress,
      })
    }
    return events
  }

  public getSnapshot(): WorldSnapshot {
    const race = this.race.snapshot
    const raw: RawStanding[] = [
      {
        name: 'YOU · SU7 MAX',
        color: '#22d3ee',
        isPlayer: true,
        lap: race.lap,
        totalProgress: race.playerProgress,
        finished: race.finished,
        finishTimeMs: race.finished ? race.raceElapsedMs : null,
        bestLapMs: race.bestLapMs,
      },
    ]
    for (let i = 0; i < this.ai.cars.length; i++) {
      const car = this.ai.cars[i]
      raw.push({
        name: car.name,
        color: car.color,
        isPlayer: false,
        lap: car.lap,
        totalProgress: car.totalProgress,
        finished: car.finished,
        finishTimeMs: car.finishTimeMs,
        bestLapMs: car.bestLapMs,
      })
    }
    raw.sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0)
      }
      if (a.finished) return -1
      if (b.finished) return 1
      return b.totalProgress - a.totalProgress
    })
    const leader = raw[0]
    const standings: StandingEntry[] = raw.map((entry, idx) => {
      let gapText = ''
      if (idx === 0) {
        gapText = entry.finished ? 'FINISHED' : 'LEADER'
      } else if (
        entry.finished &&
        leader.finished &&
        entry.finishTimeMs !== null &&
        leader.finishTimeMs !== null
      ) {
        gapText = `+${((entry.finishTimeMs - leader.finishTimeMs) / 1000).toFixed(2)}s`
      } else if (entry.finished) {
        gapText = 'FINISHED'
      } else {
        const gapMeters = Math.max(
          0,
          Math.round(leader.totalProgress - entry.totalProgress),
        )
        gapText = `+${gapMeters}m`
      }
      return {
        position: idx + 1,
        name: entry.name,
        color: entry.color,
        isPlayer: entry.isPlayer,
        lap: Math.min(TOTAL_RACE_LAPS, entry.lap),
        totalProgress: entry.totalProgress,
        finished: entry.finished,
        gapText,
        bestLapMs: entry.bestLapMs,
      }
    })
    const playerStanding = standings.find((s) => s.isPlayer)
    return {
      race,
      ghostPose: this.race.ghostPose,
      standings,
      playerPosition: playerStanding?.position ?? 1,
      totalRacers: standings.length,
    }
  }
}
