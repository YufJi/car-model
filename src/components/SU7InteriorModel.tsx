import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { CarViewerState } from '../types/car'
import { publicAsset } from '../utils/publicAsset'

export interface InteriorModelInfo {
  fileName: string
  meshCount: number
  triangleCount: number
  themeLabel: string
  equipmentLabel: string
}

interface SU7InteriorModelProps {
  state: CarViewerState
  onLoaded?: (info: InteriorModelInfo) => void
  onError?: (err: string) => void
}

interface CachedInteriorEntry {
  root: THREE.Group
  materials: THREE.Material[]
  info: InteriorModelInfo
}

const THEME_SLUG_MAP: Record<string, { slug: string; label: string }> = {
  'nebula-purple': { slug: 'nebula-purple', label: '迷雾紫' },
  pottery: { slug: 'pottery-beige', label: '砂陶米' },
  'twilight-red': { slug: 'twinlight-red', label: '暮光红' },
  'astral-black': { slug: 'astral-black', label: '暗夜黑' },
}

const interiorCache = new Map<string, CachedInteriorEntry>()

function resolveInteriorAsset(state: CarViewerState): {
  fileName: string
  url: string
  themeLabel: string
  equipmentLabel: string
} {
  const theme = THEME_SLUG_MAP[state.interiorThemeId] ?? THEME_SLUG_MAP['nebula-purple']
  const tech = state.packages.techComfort
  const audio25 = state.packages.speaker25

  let equipSlug = 'base'
  let equipmentLabel = '织物顶棚 · 14 扬声器'
  if (tech && audio25) {
    equipSlug = 'tech-audio25'
    equipmentLabel = '仿麂皮顶棚 · 56" WHUD · 25 扬声器'
  } else if (tech) {
    equipSlug = 'tech'
    equipmentLabel = '仿麂皮顶棚 · 56" WHUD · 14 扬声器'
  } else if (audio25) {
    equipSlug = 'audio25'
    equipmentLabel = '织物顶棚 · 25 扬声器'
  }

  const fileName = `su7-interior-standard-${theme.slug}-${equipSlug}.glb`
  return {
    fileName,
    url: publicAsset(`models/su7-interior/${fileName}`),
    themeLabel: theme.label,
    equipmentLabel,
  }
}

export function SU7InteriorModel({ state, onLoaded, onError }: SU7InteriorModelProps) {
  const { gl } = useThree()
  const target = useMemo(
    () => resolveInteriorAsset(state),
    [state.interiorThemeId, state.packages.techComfort, state.packages.speaker25],
  )

  const [activeEntry, setActiveEntry] = useState<CachedInteriorEntry | null>(
    () => interiorCache.get(target.fileName) ?? null,
  )
  const [loadingFile, setLoadingFile] = useState<string | null>(null)

  useEffect(() => {
    const cached = interiorCache.get(target.fileName)
    if (cached) {
      setActiveEntry(cached)
      setLoadingFile(null)
      onLoaded?.(cached.info)
      return
    }

    let cancelled = false
    setLoadingFile(target.fileName)

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const draco = new DRACOLoader()
    draco.setDecoderPath(publicAsset('draco/gltf/'))
    loader.setDRACOLoader(draco)

    const maxAniso = Math.min(16, gl.capabilities.getMaxAnisotropy())

    loader
      .loadAsync(target.url)
      .then((gltf) => {
        if (cancelled) return
        const root = new THREE.Group()
        root.name = `SU7_Interior_${target.fileName}`
        // Match exterior car orientation: front +X, driver -Z, passenger +Z, up +Y
        root.rotation.y = Math.PI
        root.add(gltf.scene)

        const materialsSet = new Set<THREE.Material>()
        let meshCount = 0
        let triangleCount = 0

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return
          meshCount++
          const idx = obj.geometry.index
          const pos = obj.geometry.getAttribute('position')
          if (idx) triangleCount += Math.floor(idx.count / 3)
          else if (pos) triangleCount += Math.floor(pos.count / 3)

          obj.castShadow = true
          obj.receiveShadow = false

          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const mat of mats) {
            if (!mat) continue
            mat.side = THREE.DoubleSide
            if ('toneMapped' in mat) {
              ;(mat as THREE.MeshBasicMaterial).toneMapped = true
            }
            if ('color' in mat && (mat as THREE.MeshBasicMaterial).color) {
              ;(mat as THREE.MeshBasicMaterial).color.setRGB(1.38, 1.38, 1.38)
            }
            if ('map' in mat && (mat as THREE.MeshBasicMaterial).map) {
              const map = (mat as THREE.MeshBasicMaterial).map!
              map.colorSpace = THREE.SRGBColorSpace
              map.anisotropy = maxAniso
              // Compensate for upside-down PNGs produced by TextureUtils.decompress in su7-3d-kit export
              map.wrapT = THREE.RepeatWrapping
              map.repeat.y = -1
              map.offset.y = 1
              map.needsUpdate = true
            }
            mat.needsUpdate = true
            materialsSet.add(mat)
          }
        })

        const entry: CachedInteriorEntry = {
          root,
          materials: Array.from(materialsSet),
          info: {
            fileName: target.fileName,
            meshCount,
            triangleCount,
            themeLabel: target.themeLabel,
            equipmentLabel: target.equipmentLabel,
          },
        }
        interiorCache.set(target.fileName, entry)
        setActiveEntry(entry)
        setLoadingFile(null)
        onLoaded?.(entry.info)
      })
      .catch((err) => {
        if (cancelled) return
        setLoadingFile(null)
        const msg = err instanceof Error ? err.message : '独立内饰模型加载失败'
        onError?.(msg)
      })
      .finally(() => {
        draco.dispose()
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.fileName, target.url, gl])

  // Apply interactive cutaway toggles (roof & door panels) + wireframe mode
  useEffect(() => {
    if (!activeEntry) return
    activeEntry.root.traverse((obj) => {
      if (!obj.name) return
      const isRoofPart =
        obj.name.startsWith('carInternal_Frame_Top') ||
        obj.name === 'carInternal_Frame_Bottom2' ||
        obj.name === 'carInternal_Frame_Speaker'
      const isDoorPart = obj.name.startsWith('carInternal_Door')

      if (isRoofPart) {
        obj.visible = !state.cockpitHideRoof
      } else if (isDoorPart) {
        obj.visible = !state.cockpitHideDoors
      }
    })

    for (const mat of activeEntry.materials) {
      if ('wireframe' in mat) {
        ;(mat as THREE.MeshBasicMaterial).wireframe = state.wireframeMode
      }
    }
  }, [activeEntry, state.cockpitHideRoof, state.cockpitHideDoors, state.wireframeMode])

  return (
    <group>
      {activeEntry && <primitive object={activeEntry.root} />}
      {loadingFile && (
        <Html center position={[0, 1.45, 0]}>
          <div className="carbon-panel border border-cyan-400/40 px-4 py-2 rounded-xl flex items-center gap-2.5 shadow-2xl whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span className="text-xs font-mono text-cyan-200">
              加载独立座舱精模 ({target.themeLabel})...
            </span>
          </div>
        </Html>
      )}
    </group>
  )
}
