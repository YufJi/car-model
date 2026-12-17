import {
  GameWorld,
  type AiRenderCar,
  type RaceWorld,
  type WorldSnapshot,
} from './GameWorld'
import {
  saveRaceRecord,
  type GhostPose,
  type PlayerTick,
  type RaceEvent,
  type RaceRecord,
} from './race'
import type { SimWorkerInbound, SimWorkerSnapshot } from './workerProtocol'

const SNAPSHOT_INTERVAL_MS = 1000 / 60

function lerpAngle(a: number, b: number, t: number): number {
  let delta = b - a
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  return a + delta * t
}

/**
 * Main-thread facade over the pure TS simulation worker.
 * Keeps a lightweight local GameWorld only as initial-state seed & fallback.
 * Interpolates AI and ghost poses between 60Hz snapshots for 120Hz render smoothness.
 */
export class WorkerGameWorld implements RaceWorld {
  private worker: Worker | null = null
  private localSeed: GameWorld
  private latestRecord: RaceRecord
  private latest: {
    race: WorldSnapshot['race']
    standings: WorldSnapshot['standings']
    playerPosition: number
    totalRacers: number
  }
  private prevAi: AiRenderCar[] = []
  private latestAi: AiRenderCar[] = []
  private interpAi: AiRenderCar[] = []
  private prevGhost: GhostPose = { active: false, x: 0, y: 0, z: 0, yaw: 0 }
  private latestGhost: GhostPose = { active: false, x: 0, y: 0, z: 0, yaw: 0 }
  private interpGhost: GhostPose = { active: false, x: 0, y: 0, z: 0, yaw: 0 }
  private prevTime = 0
  private latestTime = 0
  private pendingEvents: RaceEvent[] = []
  private generation = 0
  private disposed = false

  constructor() {
    this.localSeed = new GameWorld()
    this.latestRecord = this.localSeed.getRaceRecord()
    const snap = this.localSeed.getSnapshot()
    this.latest = {
      race: snap.race,
      standings: snap.standings,
      playerPosition: snap.playerPosition,
      totalRacers: snap.totalRacers,
    }
    this.latestAi = this.localSeed.getAiRenderCars(0).map((c) => ({ ...c }))
    this.prevAi = this.latestAi.map((c) => ({ ...c }))
    this.interpAi = this.latestAi.map((c) => ({ ...c }))
    this.prevGhost = { ...snap.ghostPose }
    this.latestGhost = { ...snap.ghostPose }
    this.interpGhost = { ...snap.ghostPose }
    this.generation = this.localSeed.getGeneration()
    const now = performance.now()
    this.prevTime = now
    this.latestTime = now
  }

  public get isWorker(): boolean {
    return this.worker !== null
  }

  /** Starts the simulation worker. Idempotent and safe across StrictMode remounts. */
  public start(): void {
    if (this.disposed || this.worker || typeof Worker === 'undefined') return
    try {
      const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), {
        type: 'module',
      })
      this.worker = worker
      worker.onmessage = (event: MessageEvent<SimWorkerSnapshot>) => {
        if (this.worker !== worker) return
        this.handleWorkerSnapshot(event.data)
      }
      worker.onerror = () => {
        if (this.worker !== worker) return
        worker.terminate()
        this.worker = null
        this.restartLocalFallback()
      }
      const now = performance.now()
      this.prevTime = now
      this.latestTime = now
      const initMsg: SimWorkerInbound = {
        type: 'init',
        record: this.latestRecord,
        ghostEnabled: this.latest.race.ghostEnabled,
      }
      worker.postMessage(initMsg)
    } catch {
      this.worker = null
      this.restartLocalFallback()
    }
  }

  /** Stops the worker but keeps the facade usable as a local fallback. */
  public stop(): void {
    const worker = this.worker
    this.worker = null
    if (worker) {
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    }
  }

  public dispose(): void {
    this.stop()
    this.disposed = true
  }

  public resetSession(): void {
    this.pendingEvents = []
    if (this.worker) {
      const msg: SimWorkerInbound = { type: 'reset' }
      this.worker.postMessage(msg)
    } else {
      this.localSeed.resetSession()
      this.syncFromLocal()
    }
  }

  public setGhostEnabled(enabled: boolean): void {
    if (this.worker) {
      this.latest = {
        ...this.latest,
        race: { ...this.latest.race, ghostEnabled: enabled },
      }
      const msg: SimWorkerInbound = { type: 'ghost', enabled }
      this.worker.postMessage(msg)
    } else {
      this.localSeed.setGhostEnabled(enabled)
      this.syncFromLocal()
    }
  }

  public step(dt: number, player: PlayerTick): void {
    if (this.disposed) return
    if (this.worker) {
      const msg: SimWorkerInbound = { type: 'step', dt, player }
      this.worker.postMessage(msg)
    } else {
      this.localSeed.step(dt, player)
      this.syncFromLocal()
    }
  }

  public consumeEvents(): RaceEvent[] {
    if (!this.worker) return this.localSeed.consumeEvents()
    if (this.pendingEvents.length === 0) return []
    const out = this.pendingEvents
    this.pendingEvents = []
    return out
  }

  public getSnapshot(): WorldSnapshot {
    if (!this.worker) return this.localSeed.getSnapshot()
    return {
      race: this.latest.race,
      ghostPose: this.getGhostPose(),
      standings: this.latest.standings,
      playerPosition: this.latest.playerPosition,
      totalRacers: this.latest.totalRacers,
    }
  }

  public getAiRenderCars(nowMs: number): AiRenderCar[] {
    if (!this.worker) return this.localSeed.getAiRenderCars(nowMs)
    const alpha = this.interpolationAlpha(nowMs)
    const count = Math.max(this.prevAi.length, this.latestAi.length)
    for (let i = 0; i < count; i++) {
      const a = this.prevAi[i] ?? this.latestAi[i]
      const b = this.latestAi[i] ?? this.prevAi[i]
      if (!a || !b) continue
      let out = this.interpAi[i]
      if (!out) {
        out = { ...b }
        this.interpAi[i] = out
      }
      out.x = a.x + (b.x - a.x) * alpha
      out.y = a.y + (b.y - a.y) * alpha
      out.z = a.z + (b.z - a.z) * alpha
      out.yaw = lerpAngle(a.yaw, b.yaw, alpha)
      out.pitch = a.pitch + (b.pitch - a.pitch) * alpha
      out.steer = a.steer + (b.steer - a.steer) * alpha
      out.wheelSpin = b.wheelSpin
      out.braking = b.braking
      out.speed = b.speed
    }
    return this.interpAi
  }

  public getGhostPose(): GhostPose {
    if (!this.worker) return this.localSeed.getGhostPose()
    if (!this.latestGhost.active) {
      this.interpGhost.active = false
      return this.interpGhost
    }
    const alpha = this.interpolationAlpha(performance.now())
    if (this.prevGhost.active) {
      this.interpGhost.active = true
      this.interpGhost.x = this.prevGhost.x + (this.latestGhost.x - this.prevGhost.x) * alpha
      this.interpGhost.y = this.prevGhost.y + (this.latestGhost.y - this.prevGhost.y) * alpha
      this.interpGhost.z = this.prevGhost.z + (this.latestGhost.z - this.prevGhost.z) * alpha
      this.interpGhost.yaw = lerpAngle(this.prevGhost.yaw, this.latestGhost.yaw, alpha)
    } else {
      this.interpGhost.active = true
      this.interpGhost.x = this.latestGhost.x
      this.interpGhost.y = this.latestGhost.y
      this.interpGhost.z = this.latestGhost.z
      this.interpGhost.yaw = this.latestGhost.yaw
    }
    return this.interpGhost
  }

  public getGeneration(): number {
    return this.worker ? this.generation : this.localSeed.getGeneration()
  }

  private interpolationAlpha(nowMs: number): number {
    const span = Math.max(1, this.latestTime - this.prevTime)
    const renderTime = nowMs - SNAPSHOT_INTERVAL_MS
    return Math.max(0, Math.min(1.15, (renderTime - this.prevTime) / span))
  }

  private handleWorkerSnapshot(msg: SimWorkerSnapshot): void {
    const now = performance.now()
    this.prevTime = this.latestTime
    this.latestTime = now
    if (msg.aiCars.length > 0) {
      this.prevAi = this.latestAi
      this.latestAi = msg.aiCars
    }
    this.prevGhost = this.latestGhost
    this.latestGhost = msg.ghostPose
    this.latest = {
      race: msg.race,
      standings: msg.standings,
      playerPosition: msg.playerPosition,
      totalRacers: msg.totalRacers,
    }
    this.generation = msg.generation
    for (let i = 0; i < msg.events.length; i++) {
      this.pendingEvents.push(msg.events[i])
    }
    if (msg.record) {
      this.latestRecord = msg.record
      saveRaceRecord(msg.record)
    }
  }

  private restartLocalFallback(): void {
    this.localSeed = new GameWorld(this.latestRecord)
    this.syncFromLocal()
  }

  private syncFromLocal(): void {
    const snap = this.localSeed.getSnapshot()
    const aiCars = this.localSeed.getAiRenderCars(0).map((c) => ({ ...c }))
    this.prevAi = this.latestAi
    this.latestAi = aiCars
    if (this.interpAi.length !== aiCars.length) {
      this.interpAi = aiCars.map((c) => ({ ...c }))
    }
    this.prevGhost = this.latestGhost
    this.latestGhost = { ...snap.ghostPose }
    this.prevTime = this.latestTime
    this.latestTime = performance.now()
    this.latest = {
      race: snap.race,
      standings: snap.standings,
      playerPosition: snap.playerPosition,
      totalRacers: snap.totalRacers,
    }
    this.generation = this.localSeed.getGeneration()
    for (const ev of this.localSeed.consumeEvents()) {
      this.pendingEvents.push(ev)
    }
  }
}
