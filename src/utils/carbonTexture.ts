import * as THREE from 'three'

let cachedCarbonTextures: {
  colorMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
} | null = null

/**
 * Generates seamless procedural 2x2 twill carbon fiber weave textures
 * so both the car finish and the performance showroom floor render crisply
 * without external network requests.
 */
export function getCarbonTextures(): {
  colorMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
} {
  if (cachedCarbonTextures) return cachedCarbonTextures

  const size = 64
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const cCtx = colorCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bCtx = bumpCanvas.getContext('2d')!

  const cell = 8
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const ix = x / cell
      const iy = y / cell
      const phase = (ix + iy) % 4
      const isWarp = phase < 2

      const cGrad = isWarp
        ? cCtx.createLinearGradient(x, y, x + cell, y)
        : cCtx.createLinearGradient(x, y, x, y + cell)
      if (isWarp) {
        cGrad.addColorStop(0, '#14181f')
        cGrad.addColorStop(0.5, '#2b323f')
        cGrad.addColorStop(1, '#10141a')
      } else {
        cGrad.addColorStop(0, '#0c0f14')
        cGrad.addColorStop(0.5, '#1d222c')
        cGrad.addColorStop(1, '#090b0f')
      }
      cCtx.fillStyle = cGrad
      cCtx.fillRect(x, y, cell, cell)

      const bGrad = isWarp
        ? bCtx.createLinearGradient(x, y, x + cell, y)
        : bCtx.createLinearGradient(x, y, x, y + cell)
      bGrad.addColorStop(0, '#404040')
      bGrad.addColorStop(0.5, isWarp ? '#e0e0e0' : '#b8b8b8')
      bGrad.addColorStop(1, '#404040')
      bCtx.fillStyle = bGrad
      bCtx.fillRect(x, y, cell, cell)
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas)
  colorMap.wrapS = THREE.RepeatWrapping
  colorMap.wrapT = THREE.RepeatWrapping
  colorMap.colorSpace = THREE.SRGBColorSpace
  colorMap.repeat.set(28, 28)

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(28, 28)

  cachedCarbonTextures = { colorMap, bumpMap }
  return cachedCarbonTextures
}
