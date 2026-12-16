import * as THREE from 'three'

export interface RoadTexturePack {
  asphaltColor: THREE.CanvasTexture
  asphaltBump: THREE.CanvasTexture
  highwayRoad: THREE.CanvasTexture
  cyberRoad: THREE.CanvasTexture
  curbTexture: THREE.CanvasTexture
  buildingTexture: THREE.CanvasTexture
}

let cachedPack: RoadTexturePack | null = null

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return [canvas, canvas.getContext('2d')!]
}

export function getRoadTextures(): RoadTexturePack {
  if (cachedPack) return cachedPack

  // 1. Asphalt grain color + bump
  const [ac, actx] = makeCanvas(512, 512)
  const [ab, abctx] = makeCanvas(512, 512)
  actx.fillStyle = '#252931'
  actx.fillRect(0, 0, 512, 512)
  abctx.fillStyle = '#808080'
  abctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 16000; i++) {
    const x = (i * 197) % 512
    const y = (i * 353 + Math.floor(i / 512) * 31) % 512
    const v = 28 + ((i * 73) % 28)
    actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`
    actx.fillRect(x, y, 2, 2)
    const bv = 95 + ((i * 41) % 70)
    abctx.fillStyle = `rgb(${bv},${bv},${bv})`
    abctx.fillRect(x, y, 2, 2)
  }

  const asphaltColor = new THREE.CanvasTexture(ac)
  asphaltColor.colorSpace = THREE.SRGBColorSpace
  asphaltColor.wrapS = asphaltColor.wrapT = THREE.RepeatWrapping
  asphaltColor.repeat.set(36, 36)
  asphaltColor.anisotropy = 8

  const asphaltBump = new THREE.CanvasTexture(ab)
  asphaltBump.wrapS = asphaltBump.wrapT = THREE.RepeatWrapping
  asphaltBump.repeat.set(36, 36)
  asphaltBump.anisotropy = 8

  // 2. Multi-lane highway road strip (X = along road, Y = across road)
  const [hc, hctx] = makeCanvas(512, 512)
  hctx.drawImage(ac, 0, 0)
  // Outer solid white shoulder lines
  hctx.fillStyle = '#e2e8f0'
  hctx.fillRect(0, 26, 512, 10)
  hctx.fillRect(0, 476, 512, 10)
  // Double yellow centerline
  hctx.fillStyle = '#f59e0b'
  hctx.fillRect(0, 246, 512, 7)
  hctx.fillRect(0, 259, 512, 7)
  // Dashed lane dividers
  hctx.fillStyle = '#cbd5e1'
  for (let x = 0; x < 512; x += 128) {
    hctx.fillRect(x + 20, 138, 68, 7)
    hctx.fillRect(x + 20, 367, 68, 7)
  }
  const highwayRoad = new THREE.CanvasTexture(hc)
  highwayRoad.colorSpace = THREE.SRGBColorSpace
  highwayRoad.wrapS = highwayRoad.wrapT = THREE.RepeatWrapping
  highwayRoad.anisotropy = 12

  // 3. Cyber neon road strip
  const [cc, cctx] = makeCanvas(512, 512)
  cctx.fillStyle = '#121622'
  cctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 9000; i++) {
    const x = (i * 179) % 512
    const y = (i * 311) % 512
    const v = 16 + ((i * 53) % 18)
    cctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`
    cctx.fillRect(x, y, 2, 2)
  }
  cctx.fillStyle = '#22d3ee'
  cctx.fillRect(0, 22, 512, 10)
  cctx.fillRect(0, 480, 512, 10)
  cctx.fillStyle = '#f97316'
  cctx.fillRect(0, 248, 512, 16)
  cctx.fillStyle = '#38bdf8'
  for (let x = 0; x < 512; x += 128) {
    cctx.fillRect(x + 24, 136, 64, 7)
    cctx.fillRect(x + 24, 369, 64, 7)
  }
  const cyberRoad = new THREE.CanvasTexture(cc)
  cyberRoad.colorSpace = THREE.SRGBColorSpace
  cyberRoad.wrapS = cyberRoad.wrapT = THREE.RepeatWrapping
  cyberRoad.anisotropy = 12

  // 4. Red/white FIA racing curb
  const [kc, kctx] = makeCanvas(256, 64)
  kctx.fillStyle = '#dc2626'
  kctx.fillRect(0, 0, 128, 64)
  kctx.fillStyle = '#f8fafc'
  kctx.fillRect(128, 0, 128, 64)
  const curbTexture = new THREE.CanvasTexture(kc)
  curbTexture.colorSpace = THREE.SRGBColorSpace
  curbTexture.wrapS = curbTexture.wrapT = THREE.RepeatWrapping
  curbTexture.anisotropy = 8

  // 5. Cyber skyscraper lit window facade
  const [bc, bctx] = makeCanvas(256, 512)
  bctx.fillStyle = '#0a0f1d'
  bctx.fillRect(0, 0, 256, 512)
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 12; col++) {
      const seed = (row * 37 + col * 17) % 11
      if (seed < 4) continue
      bctx.fillStyle =
        seed === 9
          ? '#38bdf8'
          : seed === 10
            ? '#fb923c'
            : seed >= 7
              ? '#94a3b8'
              : '#1e293b'
      bctx.fillRect(10 + col * 20, 8 + row * 16, 12, 9)
    }
  }
  const buildingTexture = new THREE.CanvasTexture(bc)
  buildingTexture.colorSpace = THREE.SRGBColorSpace
  buildingTexture.wrapS = buildingTexture.wrapT = THREE.RepeatWrapping
  buildingTexture.anisotropy = 4

  cachedPack = {
    asphaltColor,
    asphaltBump,
    highwayRoad,
    cyberRoad,
    curbTexture,
    buildingTexture,
  }
  return cachedPack
}
