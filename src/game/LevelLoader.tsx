import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { publicAsset } from '../utils/publicAsset'
import type { SurfaceKind } from './surfaces'

export interface LevelMeta {
  name: string
  spawnPosition: [number, number, number]
  spawnRotationY: number
  colliderTriangles: number
  meshCount: number
  usedFallbackCollider: boolean
  surfaceTriangleCount: number
}

interface LevelLoaderProps {
  url: string
  name?: string
  surfaceQueryRef?: MutableRefObject<((x: number, z: number) => SurfaceKind) | null>
  onLoaded?: (meta: LevelMeta) => void
  onError?: (message: string) => void
}

const SURFACE_PRIORITY: Record<SurfaceKind, number> = {
  curb: 5,
  gravel: 4,
  concrete: 3,
  asphalt: 2,
  grass: 1,
}

function hasToken(lowerName: string, token: string): boolean {
  return (
    lowerName === token ||
    lowerName.startsWith(`${token}_`) ||
    lowerName.startsWith(`${token}-`) ||
    lowerName.startsWith(token) ||
    lowerName.endsWith(`_${token}`) ||
    lowerName.endsWith(`-${token}`) ||
    lowerName.includes(`_${token}_`) ||
    lowerName.includes(`_${token}-`) ||
    lowerName.includes(`-${token}_`) ||
    lowerName.includes(`-${token}-`)
  )
}

function detectSurfaceKind(name: string): SurfaceKind | null {
  const n = name.toLowerCase()
  if (hasToken(n, 'curb') || hasToken(n, 'kerb')) return 'curb'
  if (hasToken(n, 'gravel') || hasToken(n, 'sand') || hasToken(n, 'runoff')) return 'gravel'
  if (
    hasToken(n, 'concrete') ||
    hasToken(n, 'pit') ||
    hasToken(n, 'paddock') ||
    hasToken(n, 'apron')
  ) {
    return 'concrete'
  }
  if (hasToken(n, 'asphalt') || hasToken(n, 'road') || hasToken(n, 'track')) return 'asphalt'
  if (hasToken(n, 'grass') || hasToken(n, 'turf') || hasToken(n, 'lawn')) return 'grass'
  return null
}

function isColliderName(name: string): boolean {
  const n = name.toLowerCase()
  return (
    n === 'col' ||
    n.startsWith('col_') ||
    n.startsWith('col-') ||
    n.startsWith('collision') ||
    n.startsWith('collider') ||
    n.endsWith('_col') ||
    n.endsWith('-col') ||
    n.endsWith('_collision') ||
    n.endsWith('_collider')
  )
}

function isSpawnName(name: string): boolean {
  const n = name.toLowerCase()
  return (
    n === 'spawn' ||
    n.startsWith('spawn_') ||
    n.startsWith('spawn-') ||
    n.includes('_spawn')
  )
}

function isHelperName(name: string): boolean {
  const n = name.toLowerCase()
  return isSpawnName(n) || n.startsWith('checkpoint') || n.startsWith('cp_') || n.startsWith('cp-')
}

interface SurfaceTri {
  kind: SurfaceKind
  priority: number
  ax: number
  az: number
  bx: number
  bz: number
  cx: number
  cz: number
}

class SurfaceMeshIndex {
  private cellSize = 12
  private cells = new Map<string, SurfaceTri[]>()
  public triangleCount = 0

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`
  }

  public addTriangle(
    kind: SurfaceKind,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
  ): void {
    const area2 = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)
    if (Math.abs(area2) < 0.02) return // skip vertical / degenerate triangles in XZ
    const minX = Math.min(a.x, b.x, c.x)
    const maxX = Math.max(a.x, b.x, c.x)
    const minZ = Math.min(a.z, b.z, c.z)
    const maxZ = Math.max(a.z, b.z, c.z)
    const cx0 = Math.floor(minX / this.cellSize)
    const cx1 = Math.floor(maxX / this.cellSize)
    const cz0 = Math.floor(minZ / this.cellSize)
    const cz1 = Math.floor(maxZ / this.cellSize)
    const tri: SurfaceTri = {
      kind,
      priority: SURFACE_PRIORITY[kind],
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      cx: c.x,
      cz: c.z,
    }
    this.triangleCount++
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this.key(cx, cz)
        let list = this.cells.get(k)
        if (!list) {
          list = []
          this.cells.set(k, list)
        }
        list.push(tri)
      }
    }
  }

  public query(x: number, z: number): SurfaceKind | null {
    const cx = Math.floor(x / this.cellSize)
    const cz = Math.floor(z / this.cellSize)
    const list = this.cells.get(this.key(cx, cz))
    if (!list) return null
    let best: SurfaceKind | null = null
    let bestPriority = 0
    for (let i = 0; i < list.length; i++) {
      const t = list[i]
      if (t.priority <= bestPriority) continue
      const d1 = (x - t.bx) * (t.az - t.bz) - (t.ax - t.bx) * (z - t.bz)
      const d2 = (x - t.cx) * (t.bz - t.cz) - (t.bx - t.cx) * (z - t.cz)
      const d3 = (x - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (z - t.az)
      const hasNeg = d1 < 0 || d2 < 0 || d3 < 0
      const hasPos = d1 > 0 || d2 > 0 || d3 > 0
      if (!(hasNeg && hasPos)) {
        bestPriority = t.priority
        best = t.kind
      }
    }
    return best
  }
}

function resolveLevelUrl(url: string): string {
  if (/^(blob:|https?:|\/)/i.test(url)) return url
  return publicAsset(url)
}

function disposeSceneTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.geometry?.dispose()
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of mats) {
      if (!mat) continue
      for (const key of Object.keys(mat)) {
        const value = (mat as unknown as Record<string, unknown>)[key]
        if (value instanceof THREE.Texture) value.dispose()
      }
      mat.dispose()
    }
  })
}

export function LevelLoader({
  url,
  name,
  surfaceQueryRef,
  onLoaded,
  onError,
}: LevelLoaderProps) {
  const [scene, setScene] = useState<THREE.Group | null>(null)
  const [collider, setCollider] = useState<{
    vertices: Float32Array
    indices: Uint32Array
    triangles: number
  } | null>(null)
  const loadedCallbackRef = useRef(onLoaded)
  loadedCallbackRef.current = onLoaded
  const errorCallbackRef = useRef(onError)
  errorCallbackRef.current = onError

  useEffect(() => {
    let cancelled = false
    let loadedScene: THREE.Group | null = null
    setScene(null)
    setCollider(null)

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const draco = new DRACOLoader()
    draco.setDecoderPath(publicAsset('draco/gltf/'))
    loader.setDRACOLoader(draco)

    loader
      .loadAsync(resolveLevelUrl(url))
      .then((gltf) => {
        if (cancelled) {
          disposeSceneTree(gltf.scene)
          return
        }
        loadedScene = gltf.scene
        gltf.scene.updateMatrixWorld(true)

        const colMeshes: THREE.Mesh[] = []
        const fallbackMeshes: THREE.Mesh[] = []
        const surfaceIndex = new SurfaceMeshIndex()
        let meshCount = 0
        let spawnObj: THREE.Object3D | null = null

        gltf.scene.traverse((obj) => {
          if (isSpawnName(obj.name) && !spawnObj) {
            spawnObj = obj
            obj.visible = false
            return
          }
          if (isHelperName(obj.name)) {
            obj.visible = false
            return
          }
          if (!(obj instanceof THREE.Mesh)) return
          meshCount++
          const objName = obj.name || ''
          if (isColliderName(objName)) {
            obj.visible = false
            colMeshes.push(obj)
            return
          }
          obj.castShadow = true
          obj.receiveShadow = true
          const surfaceKind = detectSurfaceKind(objName)
          if (surfaceKind) {
            const posAttr = obj.geometry.getAttribute('position')
            const idxAttr = obj.geometry.getIndex()
            if (posAttr) {
              const triangleCount = Math.floor((idxAttr ? idxAttr.count : posAttr.count) / 3)
              const vertices = [
                new THREE.Vector3(),
                new THREE.Vector3(),
                new THREE.Vector3(),
              ] as const
              const va = vertices[0]
              const vb = vertices[1]
              const vc = vertices[2]
              for (let t = 0; t < triangleCount; t++) {
                const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3
                const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1
                const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2
                va.fromBufferAttribute(posAttr, i0).applyMatrix4(obj.matrixWorld)
                vb.fromBufferAttribute(posAttr, i1).applyMatrix4(obj.matrixWorld)
                vc.fromBufferAttribute(posAttr, i2).applyMatrix4(obj.matrixWorld)
                surfaceIndex.addTriangle(surfaceKind, va, vb, vc)
              }
            }
          }
          const lower = objName.toLowerCase()
          if (!/sky|cloud|sun|moon|bird|spawn|checkpoint/.test(lower)) {
            fallbackMeshes.push(obj)
          }
        })

        // Build collider geometry from COL_* meshes (or fallback to visible scene meshes, capped)
        const useFallback = colMeshes.length === 0
        const sourceMeshes = useFallback ? fallbackMeshes : colMeshes
        const allVerts: number[] = []
        const allIndices: number[] = []
        const MAX_FALLBACK_TRIS = 90000
        let triangleCount = 0
        const va = new THREE.Vector3()
        const vb = new THREE.Vector3()
        const vc = new THREE.Vector3()

        for (const mesh of sourceMeshes) {
          const posAttr = mesh.geometry.getAttribute('position')
          if (!posAttr) continue
          const idxAttr = mesh.geometry.getIndex()
          const tris = Math.floor((idxAttr ? idxAttr.count : posAttr.count) / 3)
          for (let t = 0; t < tris; t++) {
            if (useFallback && triangleCount >= MAX_FALLBACK_TRIS) break
            const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3
            const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1
            const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2
            va.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld)
            vb.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld)
            vc.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld)
            const base = allVerts.length / 3
            allVerts.push(
              va.x, va.y, va.z,
              vb.x, vb.y, vb.z,
              vc.x, vc.y, vc.z,
            )
            allIndices.push(base, base + 1, base + 2)
            triangleCount++
          }
          if (useFallback && triangleCount >= MAX_FALLBACK_TRIS) break
        }

        // Surface resolver for this level: precise mesh raycast + grass fallback
        if (surfaceQueryRef) {
          const hasSurfaceTags = surfaceIndex.triangleCount > 0
          surfaceQueryRef.current = (x: number, z: number) => {
            return surfaceIndex.query(x, z) ?? (hasSurfaceTags ? 'grass' : 'asphalt')
          }
        }

        // Spawn point from SPAWN_* helper node (ground-level position)
        let spawnPosition: [number, number, number] = [0, 1.2, 0]
        let spawnRotationY = 0
        const spawnNode = spawnObj as THREE.Object3D | null
        if (spawnNode) {
          const wp = new THREE.Vector3()
          const wq = new THREE.Quaternion()
          spawnNode.getWorldPosition(wp)
          spawnNode.getWorldQuaternion(wq)
          const euler = new THREE.Euler().setFromQuaternion(wq, 'YXZ')
          spawnPosition = [wp.x, wp.y + 0.72, wp.z]
          spawnRotationY = euler.y
        } else {
          // Compute scene bounding box center and place spawn near the highest visible ground
          const box = new THREE.Box3().setFromObject(gltf.scene)
          if (Number.isFinite(box.min.x) && Number.isFinite(box.max.x)) {
            spawnPosition = [
              (box.min.x + box.max.x) * 0.5,
              box.max.y + 0.8,
              (box.min.z + box.max.z) * 0.5,
            ]
          }
        }

        setCollider({
          vertices: new Float32Array(allVerts),
          indices: new Uint32Array(allIndices),
          triangles: triangleCount,
        })
        setScene(gltf.scene)
        loadedCallbackRef.current?.({
          name: name || gltf.scene.name || '自定义 GLB 关卡',
          spawnPosition,
          spawnRotationY,
          colliderTriangles: triangleCount,
          meshCount,
          usedFallbackCollider: useFallback,
          surfaceTriangleCount: surfaceIndex.triangleCount,
        })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'GLB 关卡加载失败'
        errorCallbackRef.current?.(message)
      })

    return () => {
      cancelled = true
      draco.dispose()
      if (loadedScene) disposeSceneTree(loadedScene)
    }
  }, [url, name, surfaceQueryRef])

  const memoScene = useMemo(() => scene, [scene])
  if (!memoScene || !collider) return null

  return (
    <group>
      <primitive object={memoScene} />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider
          args={[collider.vertices, collider.indices]}
          friction={1.15}
          restitution={0.03}
        />
      </RigidBody>
    </group>
  )
}
