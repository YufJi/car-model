import * as THREE from 'three'
import { publicAsset } from '../../utils/publicAsset'

export interface PbrSurfaceMaps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

export interface CircuitAssetPack {
  asphaltTrack: PbrSurfaceMaps
  asphaltPit: PbrSurfaceMaps
  grass: PbrSurfaceMaps
  gravel: PbrSurfaceMaps
  concrete: PbrSurfaceMaps
  curbMap: THREE.CanvasTexture
  startLineMap: THREE.CanvasTexture
  gantryMainBoard: THREE.CanvasTexture
  distanceBoards: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]
  pitSignBoard: THREE.CanvasTexture
  brakeBoards: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]
}

let cachedCircuitPack: CircuitAssetPack | null = null
const texLoader = new THREE.TextureLoader()
const pendingTextureClones = new WeakMap<THREE.Texture, THREE.Texture[]>()

function loadSurface(
  diffFile: string,
  norFile: string,
  roughFile: string,
  repeatX: number,
  repeatY: number,
  anisotropy = 10,
): PbrSurfaceMaps {
  const prep = (url: string, isColor: boolean) => {
    const tex = texLoader.load(publicAsset(`assets/circuit/textures/${url}`), (loaded) => {
      const clones = pendingTextureClones.get(loaded)
      if (!clones) return
      for (let i = 0; i < clones.length; i++) clones[i].needsUpdate = true
      pendingTextureClones.delete(loaded)
    })
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeatX, repeatY)
    tex.anisotropy = anisotropy
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
    return tex
  }
  return {
    map: prep(diffFile, true),
    normalMap: prep(norFile, false),
    roughnessMap: prep(roughFile, false),
  }
}

export function cloneSurfaceRepeat(
  base: PbrSurfaceMaps,
  repeatX: number,
  repeatY: number,
): PbrSurfaceMaps {
  const cloneOne = (src: THREE.Texture) => {
    const t = src.clone()
    t.repeat.set(repeatX, repeatY)
    if (src.image) {
      t.needsUpdate = true
    } else {
      const pending = pendingTextureClones.get(src) ?? []
      pending.push(t)
      pendingTextureClones.set(src, pending)
    }
    return t
  }
  return {
    map: cloneOne(base.map),
    normalMap: cloneOne(base.normalMap),
    roughnessMap: cloneOne(base.roughnessMap),
  }
}

let cachedCircuitRepeats: {
  splineRoad: PbrSurfaceMaps
  splineGravel: PbrSurfaceMaps
  splineShoulder: PbrSurfaceMaps
  pitLane: PbrSurfaceMaps
  driftPad: PbrSurfaceMaps
  slalomPad: PbrSurfaceMaps
  paddockConcrete: PbrSurfaceMaps
} | null = null

export function getCircuitRepeatedSurfaces() {
  if (!cachedCircuitRepeats) {
    const a = getCircuitAssets()
    cachedCircuitRepeats = {
      splineRoad: cloneSurfaceRepeat(a.asphaltTrack, 1, 1),
      splineGravel: cloneSurfaceRepeat(a.gravel, 1, 1),
      splineShoulder: cloneSurfaceRepeat(a.grass, 1, 1),
      pitLane: cloneSurfaceRepeat(a.asphaltPit, 22, 2),
      driftPad: cloneSurfaceRepeat(a.asphaltPit, 8, 8),
      slalomPad: cloneSurfaceRepeat(a.asphaltPit, 16, 2.4),
      paddockConcrete: cloneSurfaceRepeat(a.concrete, 14, 3),
    }
  }
  return cachedCircuitRepeats
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return [canvas, canvas.getContext('2d')!]
}

function makeSignTexture(
  bg: string,
  accent: string,
  title: string,
  subtitle: string,
  w = 1024,
  h = 192,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, w, 14)
  ctx.fillRect(0, h - 14, w, 14)

  // Diagonal motorsport stripes at both ends
  ctx.fillStyle = accent
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.moveTo(28 + i * 26, h - 22)
    ctx.lineTo(44 + i * 26, h - 22)
    ctx.lineTo(66 + i * 26, 22)
    ctx.lineTo(50 + i * 26, 22)
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(w - 28 - i * 26, h - 22)
    ctx.lineTo(w - 44 - i * 26, h - 22)
    ctx.lineTo(w - 66 - i * 26, 22)
    ctx.lineTo(w - 50 - i * 26, 22)
    ctx.closePath()
    ctx.fill()
  }

  ctx.fillStyle = '#f8fafc'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 66px Inter, system-ui, sans-serif'
  ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.52)
  if (subtitle) {
    ctx.fillStyle = '#94a3b8'
    ctx.font = '700 28px Inter, system-ui, sans-serif'
    ctx.fillText(subtitle, w / 2, h * 0.76)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function makeBrakeBoardTexture(dist: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = '#dc2626'
  ctx.lineWidth = 18
  ctx.strokeRect(12, 12, 232, 232)
  ctx.fillStyle = '#0f172a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 108px Inter, system-ui, sans-serif'
  ctx.fillText(dist, 128, 126)
  ctx.fillStyle = '#dc2626'
  ctx.font = '800 32px Inter, system-ui, sans-serif'
  ctx.fillText('METERS', 128, 206)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function getCircuitAssets(): CircuitAssetPack {
  if (cachedCircuitPack) return cachedCircuitPack

  const asphaltTrack = loadSurface(
    'asphalt_track_diff_1k.jpg',
    'asphalt_track_nor_gl_1k.jpg',
    'asphalt_track_arm_1k.jpg',
    12,
    12,
    12,
  )
  const asphaltPit = loadSurface(
    'asphalt_pit_lane_diff_1k.jpg',
    'asphalt_pit_lane_nor_gl_1k.jpg',
    'asphalt_pit_lane_arm_1k.jpg',
    10,
    10,
    10,
  )
  const grass = loadSurface(
    'grass_ground_diff_1k.jpg',
    'grass_ground_nor_gl_1k.jpg',
    'grass_ground_arm_1k.jpg',
    48,
    38,
    8,
  )
  const gravel = loadSurface(
    'bicolour_gravel_diff_1k.jpg',
    'bicolour_gravel_nor_gl_1k.jpg',
    'bicolour_gravel_arm_1k.jpg',
    20,
    6,
    8,
  )
  const concrete = loadSurface(
    'concrete_floor_02_diff_1k.jpg',
    'concrete_floor_02_nor_gl_1k.jpg',
    'concrete_floor_02_rough_1k.jpg',
    8,
    2,
    8,
  )

  // Weathered FIA red/white curb with tire rubber scuffs
  const [kc, kctx] = makeCanvas(512, 128)
  kctx.fillStyle = '#c81e1e'
  kctx.fillRect(0, 0, 256, 128)
  kctx.fillStyle = '#e5e7eb'
  kctx.fillRect(256, 0, 256, 128)
  kctx.fillStyle = 'rgba(15, 23, 42, 0.22)'
  for (let i = 0; i < 180; i++) {
    const x = (i * 83) % 512
    const y = (i * 29) % 128
    kctx.fillRect(x, y, 16, 4)
  }
  kctx.fillStyle = 'rgba(0,0,0,0.28)'
  kctx.fillRect(0, 0, 512, 10)
  kctx.fillRect(0, 118, 512, 10)
  const curbMap = new THREE.CanvasTexture(kc)
  curbMap.colorSpace = THREE.SRGBColorSpace
  curbMap.wrapS = THREE.RepeatWrapping
  curbMap.wrapT = THREE.RepeatWrapping
  curbMap.anisotropy = 10

  // Checkered FIA Start/Finish line decal
  const [sc, sctx] = makeCanvas(256, 1024)
  const cellsX = 4
  const cellsY = 24
  const cw = 256 / cellsX
  const ch = 1024 / cellsY
  for (let r = 0; r < cellsY; r++) {
    for (let col = 0; col < cellsX; col++) {
      sctx.fillStyle = (r + col) % 2 === 0 ? '#f1f5f9' : '#0f172a'
      sctx.fillRect(col * cw, r * ch, cw, ch)
    }
  }
  const startLineMap = new THREE.CanvasTexture(sc)
  startLineMap.colorSpace = THREE.SRGBColorSpace
  startLineMap.anisotropy = 10

  cachedCircuitPack = {
    asphaltTrack,
    asphaltPit,
    grass,
    gravel,
    concrete,
    curbMap,
    startLineMap,
    gantryMainBoard: makeSignTexture(
      '#0b1120',
      '#f97316',
      'SU7 PROVING CIRCUIT',
      'START / FINISH · PERFORMANCE TESTING GROUND',
    ),
    distanceBoards: [
      makeSignTexture('#0b1120', '#22d3ee', '100 M', 'ACCELERATION SECTOR 1', 768, 160),
      makeSignTexture('#0b1120', '#38bdf8', '200 M', 'HIGH-SPEED SECTOR 2', 768, 160),
      makeSignTexture('#0b1120', '#f97316', '300 M', 'BRAKING ZONE · TURN 1 AHEAD', 768, 160),
    ],
    pitSignBoard: makeSignTexture(
      '#0f172a',
      '#38bdf8',
      'RACE CONTROL · PIT LANE',
      'SPEED LIMIT 60 KM/H · GARAGES 01 — 06',
    ),
    brakeBoards: [
      makeBrakeBoardTexture('150'),
      makeBrakeBoardTexture('100'),
      makeBrakeBoardTexture('50'),
    ],
  }
  return cachedCircuitPack
}
