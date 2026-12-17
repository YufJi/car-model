import {
  GP_LAP_CHECKPOINTS,
  GP_START_FINISH_S,
  GP_TRACK_LENGTH,
  type GpTrackHit,
} from '../game/trackData'
import type { SurfaceKind } from '../game/surfaces'

export const TOTAL_RACE_LAPS = 3
export const GHOST_SAMPLE_INTERVAL_MS = 50
export const MAX_GHOST_SAMPLES = 2400

const STORAGE_KEY = 'su7-driving-sim-race-v1'

export interface PlayerTick {
  x: number
  y: number
  z: number
  yaw: number
  speedKmh: number
  surface: SurfaceKind
}

export interface GhostSample {
  t: number
  x: number
  y: number
  z: number
  yaw: number
}

export interface GhostPose {
  active: boolean
  x: number
  y: number
  z: number
  yaw: number
}

export interface RaceEvent {
  type: 'start' | 'sector' | 'lap' | 'invalid' | 'finish'
  text: string
  sub?: string
  chime?: 'mode' | 'record'
  durationMs?: number
}

export interface RaceRecord {
  bestLapMs: number | null
  bestSectors: [number | null, number | null, number | null]
  ghost: GhostSample[]
}

export interface RaceSnapshot {
  started: boolean
  finished: boolean
  totalLaps: number
  lap: number
  completedLaps: number
  lapElapsedMs: number
  raceElapsedMs: number
  lastLapMs: number | null
  bestLapMs: number | null
  lastLapValid: boolean
  lapInvalid: boolean
  currentSector: 1 | 2 | 3
  sectorElapsedMs: number
  lastSectorMs: number | null
  sectorSplits: [number | null, number | null, number | null]
  bestSectors: [number | null, number | null, number | null]
  lastLapDeltaMs: number | null
  playerProgress: number
  ghostAvailable: boolean
  ghostActive: boolean
  ghostEnabled: boolean
}

export function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.--'
  const totalSec = Math.max(0, ms) / 1000
  const m = Math.floor(totalSec / 60)
  const s = Math.floor(totalSec % 60)
  const cs = Math.floor((totalSec * 100) % 100)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

export function formatSectorTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--.--'
  const sec = ms / 1000
  return sec.toFixed(2)
}

export function formatDelta(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return ''
  const sign = ms <= 0 ? '-' : '+'
  return `${sign}${(Math.abs(ms) / 1000).toFixed(2)}`
}

function emptyRecord(): RaceRecord {
  return { bestLapMs: null, bestSectors: [null, null, null], ghost: [] }
}

export function loadRaceRecord(): RaceRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyRecord()
    const parsed = JSON.parse(raw) as Partial<RaceRecord>
    const sectors = Array.isArray(parsed.bestSectors) ? parsed.bestSectors : []
    const ghost = Array.isArray(parsed.ghost)
      ? parsed.ghost.filter(
          (s): s is GhostSample =>
            Array.isArray(s) === false &&
            typeof s === 'object' &&
            s !== null &&
            typeof (s as GhostSample).t === 'number',
        )
      : []
    return {
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      bestSectors: [
        typeof sectors[0] === 'number' ? sectors[0] : null,
        typeof sectors[1] === 'number' ? sectors[1] : null,
        typeof sectors[2] === 'number' ? sectors[2] : null,
      ],
      ghost,
    }
  } catch {
    return emptyRecord()
  }
}

export function saveRaceRecord(record: RaceRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record))
  } catch {
    // ignore quota / privacy errors
  }
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

export class RaceDirector {
  public readonly snapshot: RaceSnapshot = {
    started: false,
    finished: false,
    totalLaps: TOTAL_RACE_LAPS,
    lap: 1,
    completedLaps: 0,
    lapElapsedMs: 0,
    raceElapsedMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    lastLapValid: true,
    lapInvalid: false,
    currentSector: 1,
    sectorElapsedMs: 0,
    lastSectorMs: null,
    sectorSplits: [null, null, null],
    bestSectors: [null, null, null],
    lastLapDeltaMs: null,
    playerProgress: 0,
    ghostAvailable: false,
    ghostActive: false,
    ghostEnabled: true,
  }

  public readonly ghostPose: GhostPose = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
  }

  private record: RaceRecord
  public recordRevision = 0
  private prevRel: number | null = null
  private checkpointTarget: 1 | 2 | 3 = 1
  private sectorStartMs = 0
  private ghostRecord: GhostSample[] = []
  private ghostLastSampleMs = -999
  private ghostPlaybackIndex = 0
  private invalidReason = ''

  constructor(initialRecord?: RaceRecord) {
    this.record = initialRecord ?? loadRaceRecord()
    this.snapshot.bestLapMs = this.record.bestLapMs
    this.snapshot.bestSectors = [...this.record.bestSectors] as [
      number | null,
      number | null,
      number | null,
    ]
    this.snapshot.ghostAvailable = this.record.ghost.length > 0
  }

  public setGhostEnabled(enabled: boolean): void {
    this.snapshot.ghostEnabled = enabled
    if (!enabled) this.ghostPose.active = false
  }

  public getRaceRecord(): RaceRecord {
    return this.record
  }

  public resetSession(): void {
    const s = this.snapshot
    s.started = false
    s.finished = false
    s.lap = 1
    s.completedLaps = 0
    s.lapElapsedMs = 0
    s.raceElapsedMs = 0
    s.lastLapMs = null
    s.lastLapValid = true
    s.lapInvalid = false
    s.currentSector = 1
    s.sectorElapsedMs = 0
    s.lastSectorMs = null
    s.sectorSplits = [null, null, null]
    s.lastLapDeltaMs = null
    s.playerProgress = 0
    s.ghostActive = false
    this.prevRel = null
    this.checkpointTarget = 1
    this.sectorStartMs = 0
    this.ghostRecord = []
    this.ghostLastSampleMs = -999
    this.ghostPlaybackIndex = 0
    this.invalidReason = ''
    this.ghostPose.active = false
  }

  public update(dt: number, player: PlayerTick, hit: GpTrackHit): RaceEvent[] {
    const events: RaceEvent[] = []
    const s = this.snapshot
    const total = GP_TRACK_LENGTH
    const sfS = GP_START_FINISH_S
    const rel = (hit.s - sfS + total) % total
    const dtMs = dt * 1000

    const prevRel = this.prevRel
    let dsRaw = 0
    if (prevRel !== null) {
      dsRaw = rel - prevRel
      if (dsRaw < -total * 0.5) dsRaw += total
      else if (dsRaw > total * 0.5) dsRaw -= total
    }
    const forward = dsRaw > 0.002
    const nearTrack = hit.dist <= 13.5
    const crossedSf =
      prevRel !== null &&
      prevRel > total - 35 &&
      rel < 35 &&
      dsRaw > 0 &&
      nearTrack

    if (!s.started) {
      s.playerProgress = rel - total
      if (crossedSf && !s.finished) {
        this.startLap(1, events)
      }
    } else if (!s.finished) {
      s.raceElapsedMs += dtMs
      s.lapElapsedMs += dtMs
      s.sectorElapsedMs = s.lapElapsedMs - this.sectorStartMs

      // Track limits: grass or gravel traps invalidate the current lap
      if (
        !s.lapInvalid &&
        (player.surface === 'gravel' || player.surface === 'grass' || hit.dist > 14)
      ) {
        s.lapInvalid = true
        this.invalidReason =
          player.surface === 'gravel'
            ? '驶入砂石缓冲区'
            : player.surface === 'grass'
              ? '四轮出界草坪'
              : '偏离赛道过远'
        events.push({
          type: 'invalid',
          text: '本圈成绩无效',
          sub: this.invalidReason,
          durationMs: 2400,
        })
      }

      // Shortcut / teleport detection
      if (dsRaw > 95 && !s.lapInvalid) {
        s.lapInvalid = true
        this.invalidReason = '切弯抄近道'
        events.push({
          type: 'invalid',
          text: '本圈成绩无效',
          sub: this.invalidReason,
          durationMs: 2400,
        })
      }

      // Sector checkpoints
      if (forward && dsRaw < 95) {
        if (
          this.checkpointTarget === 1 &&
          prevRel !== null &&
          prevRel < GP_LAP_CHECKPOINTS[1] &&
          rel >= GP_LAP_CHECKPOINTS[1]
        ) {
          this.completeSector(0, events)
        } else if (
          this.checkpointTarget === 2 &&
          prevRel !== null &&
          prevRel < GP_LAP_CHECKPOINTS[2] &&
          rel >= GP_LAP_CHECKPOINTS[2]
        ) {
          this.completeSector(1, events)
        }
      }

      // Start/finish crossing completes the lap
      if (crossedSf) {
        const lapMs = s.lapElapsedMs
        if (this.checkpointTarget === 3) {
          const finalSectorMs = Math.max(0, lapMs - this.sectorStartMs)
          s.sectorSplits[2] = Math.round(finalSectorMs)
          s.lastSectorMs = Math.round(finalSectorMs)
        }
        const valid = !s.lapInvalid && this.checkpointTarget === 3
        s.completedLaps += 1
        s.lastLapMs = Math.round(lapMs)
        s.lastLapValid = valid
        s.lastLapDeltaMs =
          valid && this.record.bestLapMs !== null
            ? Math.round(lapMs - this.record.bestLapMs)
            : null

        if (valid) {
          // Update sector bests
          for (let i = 0; i < 3; i++) {
            const split = s.sectorSplits[i]
            if (split !== null && (this.record.bestSectors[i] === null || split < this.record.bestSectors[i]!)) {
              this.record.bestSectors[i] = Math.round(split)
            }
          }
          const isRecord =
            this.record.bestLapMs === null || lapMs < this.record.bestLapMs
          if (isRecord) {
            this.record.bestLapMs = Math.round(lapMs)
            this.record.ghost = this.ghostRecord.slice()
            s.ghostAvailable = this.record.ghost.length > 0
            events.push({
              type: 'lap',
              text: `新最快圈 ${formatLapTime(lapMs)}`,
              sub: `第 ${s.completedLaps}/${TOTAL_RACE_LAPS} 圈 · 幽灵车已更新`,
              chime: 'record',
              durationMs: 3400,
            })
          } else {
            events.push({
              type: 'lap',
              text: `第 ${s.completedLaps} 圈 ${formatLapTime(lapMs)}`,
              sub: `最佳 ${formatLapTime(this.record.bestLapMs)} · ${formatDelta(s.lastLapDeltaMs)}s`,
              chime: 'mode',
              durationMs: 2800,
            })
          }
          saveRaceRecord(this.record)
          this.recordRevision++
          s.bestLapMs = this.record.bestLapMs
          s.bestSectors = [...this.record.bestSectors] as [
            number | null,
            number | null,
            number | null,
          ]
        } else {
          events.push({
            type: 'lap',
            text: `第 ${s.completedLaps} 圈无效`,
            sub: this.invalidReason || '漏过检查点',
            durationMs: 2600,
          })
        }

        if (s.completedLaps >= TOTAL_RACE_LAPS) {
          s.finished = true
          s.playerProgress = TOTAL_RACE_LAPS * total
          s.ghostActive = false
          this.ghostPose.active = false
          events.push({
            type: 'finish',
            text: `完赛 · 总用时 ${formatLapTime(s.raceElapsedMs)}`,
            sub: `最快圈 ${formatLapTime(this.record.bestLapMs)} · 按 R 重新开始`,
            chime: 'record',
            durationMs: 5200,
          })
        } else {
          this.startLap(s.completedLaps + 1, events)
        }
      } else {
        // Record ghost samples at 20Hz
        if (
          s.lapElapsedMs - this.ghostLastSampleMs >= GHOST_SAMPLE_INTERVAL_MS &&
          this.ghostRecord.length < MAX_GHOST_SAMPLES
        ) {
          this.ghostRecord.push({
            t: Math.round(s.lapElapsedMs),
            x: round3(player.x),
            y: round3(player.y),
            z: round3(player.z),
            yaw: round3(player.yaw),
          })
          this.ghostLastSampleMs = s.lapElapsedMs
        }
      }

      if (!s.finished) {
        s.playerProgress = s.completedLaps * total + rel
      }
    } else {
      s.playerProgress = TOTAL_RACE_LAPS * total
    }

    // Ghost playback against best lap recording
    this.updateGhostPlayback()

    // Sync public snapshot
    s.currentSector = this.checkpointTarget
    s.sectorElapsedMs = s.started && !s.finished ? Math.max(0, s.lapElapsedMs - this.sectorStartMs) : 0
    s.lap = Math.min(TOTAL_RACE_LAPS, s.completedLaps + 1)
    s.ghostActive = this.ghostPose.active
    s.bestLapMs = this.record.bestLapMs
    s.ghostAvailable = this.record.ghost.length > 0

    this.prevRel = rel
    return events
  }

  private startLap(lap: number, events: RaceEvent[]): void {
    const s = this.snapshot
    if (lap === 1) {
      s.started = true
      s.raceElapsedMs = 0
      s.playerProgress = 0
      events.push({
        type: 'start',
        text: `LAP 1/${TOTAL_RACE_LAPS} · 起跑`,
        sub: '穿过分段检查点冲击最快圈，小心砂石与路肩',
        chime: 'mode',
        durationMs: 2800,
      })
    }
    s.lap = lap
    s.lapElapsedMs = 0
    s.sectorElapsedMs = 0
    this.sectorStartMs = 0
    this.checkpointTarget = 1
    s.sectorSplits = [null, null, null]
    s.lastSectorMs = null
    s.lapInvalid = false
    this.invalidReason = ''
    this.ghostRecord = []
    this.ghostLastSampleMs = -999
    this.ghostPlaybackIndex = 0
    this.ghostPose.active = false
    if (this.prevRel !== null) {
      // Seed t=0 ghost sample at line crossing on the next update
      this.ghostLastSampleMs = -999
    }
  }

  private completeSector(index: 0 | 1 | 2, events: RaceEvent[]): void {
    const s = this.snapshot
    const sectorMs = Math.max(0, s.lapElapsedMs - this.sectorStartMs)
    s.sectorSplits[index] = Math.round(sectorMs)
    s.lastSectorMs = Math.round(sectorMs)
    this.sectorStartMs = s.lapElapsedMs
    this.checkpointTarget = (index + 2) as 2 | 3
    const best = this.record.bestSectors[index]
    const delta = best !== null ? sectorMs - best : null
    events.push({
      type: 'sector',
      text: `S${index + 1} ${formatSectorTime(sectorMs)}s`,
      sub:
        delta === null
          ? '分段已记录'
          : delta <= 0
            ? `个人最快 ${formatDelta(delta)}s`
            : `较最佳 ${formatDelta(delta)}s`,
      durationMs: 2000,
    })
  }

  private updateGhostPlayback(): void {
    const s = this.snapshot
    const ghosts = this.record.ghost
    if (
      !s.started ||
      s.finished ||
      !s.ghostEnabled ||
      ghosts.length < 2 ||
      ghostPlaybackExpired(s.lapElapsedMs, ghosts)
    ) {
      this.ghostPose.active = false
      return
    }
    const t = s.lapElapsedMs
    while (
      this.ghostPlaybackIndex < ghosts.length - 2 &&
      ghosts[this.ghostPlaybackIndex + 1].t <= t
    ) {
      this.ghostPlaybackIndex++
    }
    const a = ghosts[this.ghostPlaybackIndex]
    const b = ghosts[Math.min(ghosts.length - 1, this.ghostPlaybackIndex + 1)]
    if (t < a.t || t > b.t + 120) {
      this.ghostPose.active = false
      return
    }
    const span = Math.max(1, b.t - a.t)
    const u = Math.max(0, Math.min(1, (t - a.t) / span))
    this.ghostPose.active = true
    this.ghostPose.x = a.x + (b.x - a.x) * u
    this.ghostPose.y = a.y + (b.y - a.y) * u
    this.ghostPose.z = a.z + (b.z - a.z) * u
    let dyaw = b.yaw - a.yaw
    while (dyaw > Math.PI) dyaw -= Math.PI * 2
    while (dyaw < -Math.PI) dyaw += Math.PI * 2
    this.ghostPose.yaw = a.yaw + dyaw * u
  }
}

function ghostPlaybackExpired(t: number, ghosts: GhostSample[]): boolean {
  return t > ghosts[ghosts.length - 1].t + 2000 && t > 3000
}
