import { GameWorld } from './GameWorld'
import type { RaceEvent } from './race'
import type { SimWorkerInbound, SimWorkerSnapshot } from './workerProtocol'

let world: GameWorld | null = null
let tick = 0
let lastRecordRevision = -1

const workerPost = (msg: SimWorkerSnapshot): void => {
  ;(self as unknown as { postMessage: (m: SimWorkerSnapshot) => void }).postMessage(msg)
}

function postSnapshot(events: RaceEvent[]): void {
  if (!world) return
  const snap = world.getSnapshot()
  const payload: SimWorkerSnapshot = {
    type: 'snapshot',
    tick: tick++,
    race: snap.race,
    standings: snap.standings,
    playerPosition: snap.playerPosition,
    totalRacers: snap.totalRacers,
    ghostPose: snap.ghostPose,
    aiCars: world.getAiRenderCars(0),
    events,
    generation: world.getGeneration(),
  }
  if (world.race.recordRevision !== lastRecordRevision) {
    lastRecordRevision = world.race.recordRevision
    payload.record = world.getRaceRecord()
  }
  workerPost(payload)
}

self.onmessage = (event: MessageEvent<SimWorkerInbound>) => {
  const msg = event.data
  if (msg.type === 'init') {
    world = new GameWorld(msg.record)
    if (typeof msg.ghostEnabled === 'boolean') {
      world.setGhostEnabled(msg.ghostEnabled)
    }
    tick = 0
    lastRecordRevision = world.race.recordRevision
    postSnapshot([])
    return
  }
  if (!world) world = new GameWorld()
  if (msg.type === 'step') {
    world.step(msg.dt, msg.player)
    postSnapshot(world.consumeEvents())
  } else if (msg.type === 'reset') {
    world.resetSession()
    lastRecordRevision = world.race.recordRevision
    postSnapshot([])
  } else if (msg.type === 'ghost') {
    world.setGhostEnabled(msg.enabled)
    postSnapshot([])
  }
}
