import {
  GP_RACING_OFFSETS,
  GP_START_FINISH_S,
  GP_TRACK_LENGTH,
  GP_TRACK_SAMPLES,
  sampleGpTrackAt,
} from '../game/trackData'
import { TOTAL_RACE_LAPS } from './race'

export const GP_AI_MAX_SPEED = 73

export interface AiDriverSpec {
  name: string
  color: string
  skill: number
  laneBias: number
}

export const AI_DRIVERS: AiDriverSpec[] = [
  { name: '赤霞红', color: '#dc2626', skill: 0.992, laneBias: -0.5 },
  { name: '雅灰', color: '#94a3b8', skill: 0.974, laneBias: 0.55 },
  { name: '靛石绿', color: '#1f8a65', skill: 0.958, laneBias: -0.35 },
  { name: '珍珠白', color: '#f1f5f9', skill: 0.94, laneBias: 0.45 },
  { name: '霞光紫', color: '#8b5cf6', skill: 0.924, laneBias: -0.5 },
  { name: '流金粉', color: '#ec4899', skill: 0.91, laneBias: 0.4 },
]

export interface AiCarState {
  id: number
  name: string
  color: string
  skill: number
  laneBias: number
  s: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  steer: number
  speed: number
  lateralOffset: number
  gridLane: number
  completedLaps: number
  lap: number
  totalProgress: number
  started: boolean
  finished: boolean
  finishTimeMs: number | null
  lapStartMs: number | null
  lastLapMs: number | null
  bestLapMs: number | null
  wheelSpin: number
  braking: boolean
}

function buildSpeedProfile(): Float32Array {
  const samples = GP_TRACK_SAMPLES
  const count = samples.length
  const ds = GP_TRACK_LENGTH / count
  const profile = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const k = Math.abs(samples[i].curvature)
    const cornerLimit = k > 0.0008 ? Math.sqrt(9.2 / k) : GP_AI_MAX_SPEED
    profile[i] = Math.min(GP_AI_MAX_SPEED, Math.max(17, cornerLimit))
  }
  // Closed-loop acceleration & braking constraint passes
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < count; i++) {
      const prev = profile[(i - 1 + count) % count]
      const limit = Math.sqrt(prev * prev + 2 * 7.6 * ds)
      if (profile[i] > limit) profile[i] = limit
    }
    for (let i = count - 1; i >= 0; i--) {
      const next = profile[(i + 1) % count]
      const limit = Math.sqrt(next * next + 2 * 11.4 * ds)
      if (profile[i] > limit) profile[i] = limit
    }
  }
  return profile
}

export const GP_AI_SPEED_PROFILE = buildSpeedProfile()

function sampleProfile(s: number): number {
  let d = s % GP_TRACK_LENGTH
  if (d < 0) d += GP_TRACK_LENGTH
  const idx =
    Math.floor((d / GP_TRACK_LENGTH) * GP_AI_SPEED_PROFILE.length) %
    GP_AI_SPEED_PROFILE.length
  return GP_AI_SPEED_PROFILE[idx]
}

function sampleRacingOffset(s: number): number {
  let d = s % GP_TRACK_LENGTH
  if (d < 0) d += GP_TRACK_LENGTH
  const idx =
    Math.floor((d / GP_TRACK_LENGTH) * GP_RACING_OFFSETS.length) %
    GP_RACING_OFFSETS.length
  return GP_RACING_OFFSETS[idx]
}

function wrapDelta(delta: number): number {
  let d = delta
  while (d < -GP_TRACK_LENGTH * 0.5) d += GP_TRACK_LENGTH
  while (d > GP_TRACK_LENGTH * 0.5) d -= GP_TRACK_LENGTH
  return d
}

export interface AiUpdateContext {
  playerS: number
  playerLat: number
  playerSpeedMs: number
  playerProgress: number
}

export class AiRaceField {
  public readonly cars: AiCarState[]
  public raceElapsedMs = 0
  public generation = 0

  constructor() {
    this.cars = AI_DRIVERS.map((driver, id) => ({
      id,
      name: driver.name,
      color: driver.color,
      skill: driver.skill,
      laneBias: driver.laneBias,
      s: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      steer: 0,
      speed: 0,
      lateralOffset: 0,
      gridLane: 0,
      completedLaps: 0,
      lap: 1,
      totalProgress: 0,
      started: false,
      finished: false,
      finishTimeMs: null,
      lapStartMs: null,
      lastLapMs: null,
      bestLapMs: null,
      wheelSpin: 0,
      braking: false,
    }))
    this.reset()
  }

  public reset(): void {
    this.generation++
    this.raceElapsedMs = 0
    const sfS = GP_START_FINISH_S
    // Two-column grand-prix grid with generous spacing around the player (s≈26)
    const gridOffsets = [-38, -38, -26, -26, -8, -8]
    const gridLanes = [-3.8, 3.8, -3.8, 3.8, -3.8, 3.8]
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]
      car.s = sfS + (gridOffsets[i] ?? 0)
      car.speed = 0
      car.lateralOffset = gridLanes[i] ?? 0
      car.gridLane = car.lateralOffset
      car.completedLaps = 0
      car.lap = 1
      car.totalProgress = car.s - sfS
      car.started = false
      car.finished = false
      car.finishTimeMs = null
      car.lapStartMs = null
      car.lastLapMs = null
      car.bestLapMs = null
      car.wheelSpin = 0
      car.braking = false
      this.syncPose(car)
    }
  }

  private syncPose(car: AiCarState): void {
    const frame = sampleGpTrackAt(car.s, car.lateralOffset)
    const ahead = sampleGpTrackAt(car.s + 2.5, 0)
    const behind = sampleGpTrackAt(car.s - 2.5, 0)
    const slope = (ahead.y - behind.y) / 5
    car.x = frame.x
    car.y = frame.y + 0.03
    car.z = frame.z
    car.yaw = Math.atan2(-frame.tz, frame.tx)
    car.pitch = Math.atan2(slope, 1) * 0.85
    car.steer = Math.max(-0.42, Math.min(0.42, frame.curvature * 3.2))
  }

  public update(dt: number, ctx: AiUpdateContext): void {
    this.raceElapsedMs += dt * 1000
    const total = GP_TRACK_LENGTH
    const sfS = GP_START_FINISH_S

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]
      const idealSpeed = sampleProfile(car.s) * car.skill
      let targetSpeed = idealSpeed
      // Hold the grid lane during launch, then merge smoothly onto the racing line over 120m
      const raceLineBlend = car.started
        ? Math.min(1, Math.max(0, (car.s - GP_START_FINISH_S) / 120))
        : 0
      const racingLine = sampleRacingOffset(car.s) * 0.8 + car.laneBias
      let desiredOffset =
        car.gridLane * (1 - raceLineBlend) + racingLine * raceLineBlend

      if (car.finished) {
        targetSpeed = 19
        desiredOffset = 6.0
      } else {
        // Mild rubber band keeps pack racing close with the player
        const progressGap = ctx.playerProgress - car.totalProgress
        if (progressGap > 70) targetSpeed *= 1.025
        else if (progressGap < -130) targetSpeed *= 0.985

        // AI vs AI avoidance / overtaking
        for (let j = 0; j < this.cars.length; j++) {
          if (j === i) continue
          const other = this.cars[j]
          const gap = wrapDelta(other.s - car.s)
          if (gap > 0.5 && gap < 17) {
            const latDiff = other.lateralOffset - car.lateralOffset
            if (Math.abs(latDiff) < 2.6) {
              desiredOffset =
                other.lateralOffset >= car.lateralOffset
                  ? other.lateralOffset - 3.3
                  : other.lateralOffset + 3.3
              if (gap < 8.5) {
                targetSpeed = Math.min(targetSpeed, other.speed * 0.94)
              } else {
                targetSpeed = Math.min(targetSpeed, other.speed * 1.02 + 1.4)
              }
            }
          }
        }

        // Player avoidance / overtaking
        const playerGap = wrapDelta(ctx.playerS - (car.s % total))
        if (ctx.playerProgress > car.totalProgress - 2 && playerGap > 1 && playerGap < 16) {
          if (Math.abs(ctx.playerLat - car.lateralOffset) < 2.7) {
            desiredOffset =
              ctx.playerLat >= car.lateralOffset
                ? ctx.playerLat - 3.4
                : ctx.playerLat + 3.4
            if (playerGap < 8) {
              targetSpeed = Math.min(targetSpeed, Math.max(8, ctx.playerSpeedMs * 0.9))
            }
          }
        }
      }

      desiredOffset = Math.max(-6.6, Math.min(6.6, desiredOffset))
      car.lateralOffset += (desiredOffset - car.lateralOffset) * Math.min(1, dt * 2.6)

      if (car.speed < targetSpeed) {
        car.speed = Math.min(targetSpeed, car.speed + 7.8 * dt)
        car.braking = false
      } else {
        car.speed = Math.max(targetSpeed, car.speed - 12.5 * dt)
        car.braking = targetSpeed < idealSpeed - 1.5 || car.speed - targetSpeed > 1.2
      }

      car.s += car.speed * dt
      car.wheelSpin = (car.wheelSpin + (car.speed / 0.36) * dt) % (Math.PI * 2)
      this.syncPose(car)

      // Lap & race progress
      if (!car.started) {
        if (car.s >= sfS) {
          car.started = true
          car.completedLaps = 0
          car.lapStartMs = this.raceElapsedMs
          car.lap = 1
          car.totalProgress = 0
        } else {
          car.totalProgress = car.s - sfS
        }
      } else if (!car.finished) {
        const nextSf = sfS + (car.completedLaps + 1) * total
        if (car.s >= nextSf) {
          const lapMs = this.raceElapsedMs - (car.lapStartMs ?? this.raceElapsedMs)
          car.lastLapMs = Math.max(0, Math.round(lapMs))
          car.bestLapMs =
            car.bestLapMs === null ? car.lastLapMs : Math.min(car.bestLapMs, car.lastLapMs)
          car.completedLaps += 1
          car.lapStartMs = this.raceElapsedMs
          if (car.completedLaps >= TOTAL_RACE_LAPS) {
            car.finished = true
            car.finishTimeMs = Math.round(this.raceElapsedMs)
            car.lap = TOTAL_RACE_LAPS
          } else {
            car.lap = car.completedLaps + 1
          }
        }
        const rel = (car.s - sfS + total) % total
        car.totalProgress = car.completedLaps * total + rel
      } else {
        car.totalProgress = TOTAL_RACE_LAPS * total + (car.s - (sfS + TOTAL_RACE_LAPS * total))
      }
    }
  }
}
