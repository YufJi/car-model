import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { PANO_SEATS, type PanoSeatId } from '../data/su7Config'
import { publicAsset } from '../utils/publicAsset'

interface SU7PanoramaViewerProps {
  interiorThemeId: string
  seatId: PanoSeatId
  targetFov: number
  resetTrigger: number
  autoRotate: boolean
  onFovChange: (fov: number) => void
}

const THEME_PANO_SLUG: Record<string, { slug: string; label: string }> = {
  'nebula-purple': { slug: 'nebula-purple', label: '迷雾紫' },
  pottery: { slug: 'pottery-beige', label: '砂陶米' },
  'twilight-red': { slug: 'twinlight-red', label: '暮光红' },
  'astral-black': { slug: 'astral-black', label: '暗夜黑' },
}

const panoCacheByRenderer = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.Texture>>()
const panoInflightByRenderer = new WeakMap<
  THREE.WebGLRenderer,
  Map<string, Promise<THREE.Texture>>
>()

function getRendererCache(gl: THREE.WebGLRenderer): Map<string, THREE.Texture> {
  let map = panoCacheByRenderer.get(gl)
  if (!map) {
    map = new Map()
    panoCacheByRenderer.set(gl, map)
  }
  return map
}

function loadPanoTexture(
  gl: THREE.WebGLRenderer,
  url: string,
  maxAniso: number,
): Promise<THREE.Texture> {
  const cache = getRendererCache(gl)
  const cached = cache.get(url)
  if (cached) return Promise.resolve(cached)

  let inflightMap = panoInflightByRenderer.get(gl)
  if (!inflightMap) {
    inflightMap = new Map()
    panoInflightByRenderer.set(gl, inflightMap)
  }
  const inflight = inflightMap.get(url)
  if (inflight) return inflight

  const loader = new THREE.TextureLoader()
  const promise = loader.loadAsync(url).then((tex) => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.anisotropy = maxAniso
    tex.needsUpdate = true
    cache.set(url, tex)
    inflightMap!.delete(url)
    return tex
  })
  inflightMap.set(url, promise)
  return promise
}

const MIN_PITCH = THREE.MathUtils.degToRad(-46)
const MAX_PITCH = THREE.MathUtils.degToRad(62)

export function SU7PanoramaViewer({
  interiorThemeId,
  seatId,
  targetFov,
  resetTrigger,
  autoRotate,
  onFovChange,
}: SU7PanoramaViewerProps) {
  const { camera, gl } = useThree()
  const themeInfo = THEME_PANO_SLUG[interiorThemeId] ?? THEME_PANO_SLUG['nebula-purple']
  const seatPreset = useMemo(
    () => PANO_SEATS.find((s) => s.id === seatId) ?? PANO_SEATS[1],
    [seatId],
  )

  const activeUrl = useMemo(
    () => publicAsset(`models/su7-pano/${themeInfo.slug}-${seatPreset.id}.webp`),
    [themeInfo.slug, seatPreset.id],
  )

  const [texture, setTexture] = useState<THREE.Texture | null>(
    () => getRendererCache(gl).get(activeUrl) ?? null,
  )
  const [loading, setLoading] = useState(!getRendererCache(gl).has(activeUrl))

  const yawRef = useRef(THREE.MathUtils.degToRad(seatPreset.yawDeg))
  const pitchRef = useRef(THREE.MathUtils.degToRad(seatPreset.pitchDeg))
  const targetYawRef = useRef(THREE.MathUtils.degToRad(seatPreset.yawDeg))
  const targetPitchRef = useRef(THREE.MathUtils.degToRad(seatPreset.pitchDeg))
  const currentFovRef = useRef(seatPreset.defaultFov)
  const targetFovRef = useRef(
    THREE.MathUtils.clamp(targetFov, seatPreset.minFov, seatPreset.maxFov),
  )
  const lookDirRef = useRef(new THREE.Vector3(-1, 0, 0))
  const onFovChangeRef = useRef(onFovChange)
  onFovChangeRef.current = onFovChange

  const seatPresetRef = useRef(seatPreset)
  seatPresetRef.current = seatPreset

  // Sync external HUD zoom button updates
  useEffect(() => {
    targetFovRef.current = THREE.MathUtils.clamp(
      targetFov,
      seatPreset.minFov,
      seatPreset.maxFov,
    )
  }, [targetFov, seatPreset.minFov, seatPreset.maxFov])

  // Reset view smoothly when switching seat or clicking Reset
  useEffect(() => {
    targetYawRef.current = THREE.MathUtils.degToRad(seatPreset.yawDeg)
    targetPitchRef.current = THREE.MathUtils.degToRad(seatPreset.pitchDeg)
    targetFovRef.current = seatPreset.defaultFov
    onFovChangeRef.current(seatPreset.defaultFov)
  }, [seatPreset, resetTrigger])

  // Load active 4K panorama + background preload sibling seats of the same theme
  useEffect(() => {
    let cancelled = false
    const maxAniso = Math.min(16, gl.capabilities.getMaxAnisotropy())
    const cache = getRendererCache(gl)
    const cached = cache.get(activeUrl)
    if (cached) {
      setTexture(cached)
      setLoading(false)
    } else {
      setLoading(true)
      void loadPanoTexture(gl, activeUrl, maxAniso)
        .then((tex) => {
          if (cancelled) return
          setTexture(tex)
          setLoading(false)
        })
        .catch(() => {
          if (!cancelled) setLoading(false)
        })
    }

    // Background preload other 2 seats of active theme for instant seat switching
    for (const s of PANO_SEATS) {
      if (s.id === seatPreset.id) continue
      const preloadUrl = publicAsset(`models/su7-pano/${themeInfo.slug}-${s.id}.webp`)
      if (!cache.has(preloadUrl)) {
        void loadPanoTexture(gl, preloadUrl, maxAniso).catch(() => {})
      }
    }

    return () => {
      cancelled = true
    }
  }, [activeUrl, themeInfo.slug, seatPreset.id, gl])

  // Custom damped drag-to-look & strictly clamped FOV zoom on canvas element
  useEffect(() => {
    const dom = gl.domElement
    const activePointers = new Map<number, { x: number; y: number }>()
    let dragging = false
    let lastX = 0
    let lastY = 0
    let lastPinchDist = 0
    let lastReportedFov = Math.round(targetFovRef.current)

    const reportFov = () => {
      const rounded = Math.round(targetFovRef.current)
      if (rounded !== lastReportedFov) {
        lastReportedFov = rounded
        onFovChangeRef.current(rounded)
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      dom.setPointerCapture(e.pointerId)
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (activePointers.size === 1) {
        dragging = true
        lastX = e.clientX
        lastY = e.clientY
        dom.style.cursor = 'grabbing'
      } else if (activePointers.size === 2) {
        dragging = false
        const pts = Array.from(activePointers.values())
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values())
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        if (lastPinchDist > 0) {
          const delta = lastPinchDist - dist
          const p = seatPresetRef.current
          targetFovRef.current = THREE.MathUtils.clamp(
            targetFovRef.current + delta * 0.12,
            p.minFov,
            p.maxFov,
          )
          reportFov()
        }
        lastPinchDist = dist
        return
      }

      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY

      // Scale drag sensitivity smoothly with current FOV so zoomed-in inspection feels natural
      const sens = 0.0026 * (currentFovRef.current / 66)
      targetYawRef.current -= dx * sens
      targetPitchRef.current = THREE.MathUtils.clamp(
        targetPitchRef.current + dy * sens,
        MIN_PITCH,
        MAX_PITCH,
      )
    }

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId)
      if (dom.hasPointerCapture(e.pointerId)) {
        dom.releasePointerCapture(e.pointerId)
      }
      if (activePointers.size < 2) lastPinchDist = 0
      if (activePointers.size === 0) {
        dragging = false
        dom.style.cursor = 'grab'
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = seatPresetRef.current
      // Gentle, clamped FOV zoom (never clips, never distorts into fisheye)
      const delta = THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.032
      targetFovRef.current = THREE.MathUtils.clamp(
        targetFovRef.current + delta,
        p.minFov,
        p.maxFov,
      )
      reportFov()
    }

    dom.style.cursor = 'grab'
    dom.addEventListener('pointerdown', onPointerDown)
    dom.addEventListener('pointermove', onPointerMove)
    dom.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('pointercancel', onPointerUp)
    dom.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      dom.style.cursor = ''
      dom.removeEventListener('pointerdown', onPointerDown)
      dom.removeEventListener('pointermove', onPointerMove)
      dom.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('pointercancel', onPointerUp)
      dom.removeEventListener('wheel', onWheel)
    }
  }, [gl])

  // Smooth camera rotation & FOV interpolation every frame
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (autoRotate) {
      targetYawRef.current += dt * 0.09
    }

    const smooth = 1 - Math.exp(-9.5 * dt)
    yawRef.current = THREE.MathUtils.lerp(yawRef.current, targetYawRef.current, smooth)
    pitchRef.current = THREE.MathUtils.lerp(pitchRef.current, targetPitchRef.current, smooth)
    currentFovRef.current = THREE.MathUtils.lerp(
      currentFovRef.current,
      targetFovRef.current,
      smooth,
    )

    camera.position.set(0, 0, 0)
    camera.up.set(0, 1, 0)

    const cosP = Math.cos(pitchRef.current)
    lookDirRef.current.set(
      -cosP * Math.cos(yawRef.current),
      Math.sin(pitchRef.current),
      -cosP * Math.sin(yawRef.current),
    )
    camera.lookAt(lookDirRef.current)

    if (camera instanceof THREE.PerspectiveCamera) {
      if (Math.abs(camera.fov - currentFovRef.current) > 0.01) {
        camera.fov = currentFovRef.current
        camera.updateProjectionMatrix()
      }
    }
  })

  return (
    <group>
      <color attach="background" args={['#090d14']} />
      {texture && (
        <mesh scale={[-1, 1, 1]}>
          <sphereGeometry args={[50, 72, 48]} />
          <meshBasicMaterial
            map={texture}
            side={THREE.BackSide}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
      )}
      {loading && (
        <Html center>
          <div className="carbon-panel border border-white/20 px-4 py-2 rounded-full flex items-center gap-2.5 shadow-2xl whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span className="text-xs font-medium text-slate-100">
              加载 4K 360° 座舱全景 ({themeInfo.label} · {seatPreset.label})...
            </span>
          </div>
        </Html>
      )}
    </group>
  )
}
