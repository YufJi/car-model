import * as THREE from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import type { KitMaterialConfig, Su7KitBundle } from './types'
import type { PaintFinish } from '../types/car'
import { getCarbonTextures } from '../utils/carbonTexture'
import { publicAsset } from '../utils/publicAsset'

export interface CalibratedPaintPreset {
  hex: string
  metalness: number
  roughness: number
  clearcoat: number
  clearcoatRoughness: number
  envMapIntensity: number
  sheenColor?: string
}

export const CALIBRATED_PAINTS: Record<string, CalibratedPaintPreset> = {
  carBody_MT_CapriBlue: {
    hex: '#0c87d9',
    metalness: 0.48,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
    sheenColor: '#78b8f0',
  },
  carBody_MT_LavaRed: {
    hex: '#b91c22',
    metalness: 0.54,
    roughness: 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45,
    sheenColor: '#f27272',
  },
  carBody_MT_MineralGray: {
    hex: '#878c92',
    metalness: 0.58,
    roughness: 0.22,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.38,
  },
  carBody_MT_IndigoGreen: {
    hex: '#2b5c55',
    metalness: 0.56,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.42,
    sheenColor: '#588c7a',
  },
  carBody_MT_RougePink: {
    hex: '#c99ba2',
    metalness: 0.46,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
    sheenColor: '#e5bcc4',
  },
  carBody_MT_FrozenSnowWhite: {
    hex: '#eef2f6',
    metalness: 0.18,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.28,
  },
  carBody_MT_MysteriousFog: {
    hex: '#7e6988',
    metalness: 0.5,
    roughness: 0.2,
    clearcoat: 0.98,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.4,
    sheenColor: '#b094bf',
  },
  carBody_MT_SamuraiBlack: {
    hex: '#16191f',
    metalness: 0.68,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.55,
  },
  carBody_MT_MattSamuraiBlack: {
    hex: '#1c1f24',
    metalness: 0.65,
    roughness: 0.46,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
    envMapIntensity: 1.05,
  },
  carBody_MT_VivaMagenta: {
    hex: '#a91952',
    metalness: 0.5,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.42,
  },
  carBody_MT_AspirationYellow: {
    hex: '#d9a404',
    metalness: 0.46,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
  },
  carBody_MT_PorcelainGreen: {
    hex: '#88a8ad',
    metalness: 0.48,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.38,
  },
}

const CALIBRATED_CALIPERS: Record<string, string> = {
  carCaliperMain_MT_White: '#9ca3af',
  carCaliperMain_MT_Yellow: '#f5b81b',
  carCaliperMain_MT_Red: '#dc2626',
  carCaliperMain_MT_Green: '#4ade80',
  carCaliperMain_MT_Blue: '#2563eb',
}

const BASE_ASSET_PATH = publicAsset('models/su7-kit/')

export class KitMaterialFactory {
  private bundle: Su7KitBundle
  private ktx2Loader: KTX2Loader
  private textureLoader: THREE.TextureLoader
  private rawTextureCache = new Map<string, Promise<THREE.Texture | null>>()
  private repeatedTextureCache = new Map<string, THREE.Texture>()
  private materialCache = new Map<string, THREE.Material>()
  private glassMaterials = new Set<THREE.MeshPhysicalMaterial>()
  private glassBaseOpacity = new Map<THREE.MeshPhysicalMaterial, number>()
  private paintMaterials = new Set<THREE.MeshPhysicalMaterial>()
  private activePaintKey = 'carBody_MT_CapriBlue'
  private activePaintFinish: PaintFinish = 'gloss'
  private maxAnisotropy: number
  private disposed = false

  constructor(bundle: Su7KitBundle, gl: THREE.WebGLRenderer) {
    this.bundle = bundle
    this.maxAnisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy())
    this.ktx2Loader = new KTX2Loader()
    this.ktx2Loader.setTranscoderPath(publicAsset('basis/'))
    this.ktx2Loader.detectSupport(gl)
    this.textureLoader = new THREE.TextureLoader()
  }

  public hasTexture(key: string): boolean {
    return Boolean(this.bundle.availableFiles[key])
  }

  public loadTexture(
    key: string,
    isColor: boolean,
    repeat = 1,
  ): Promise<THREE.Texture | null> {
    const fileName = this.bundle.availableFiles[key]
    if (!fileName) return Promise.resolve(null)

    const rawCacheKey = `${key}:${isColor ? 'srgb' : 'lin'}`
    let rawPromise = this.rawTextureCache.get(rawCacheKey)
    if (!rawPromise) {
      const url = `${BASE_ASSET_PATH}${fileName}`
      const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase()
      rawPromise = (
        ext === 'ktx2' ? this.ktx2Loader.loadAsync(url) : this.textureLoader.loadAsync(url)
      )
        .then((tex) => {
          if (this.disposed) {
            tex.dispose()
            return null
          }
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
          tex.anisotropy = this.maxAnisotropy
          tex.needsUpdate = true
          return tex
        })
        .catch(() => null)
      this.rawTextureCache.set(rawCacheKey, rawPromise)
    }

    if (repeat <= 1) return rawPromise

    const repKey = `${rawCacheKey}:r${repeat}`
    const cachedRep = this.repeatedTextureCache.get(repKey)
    if (cachedRep) return Promise.resolve(cachedRep)

    return rawPromise.then((baseTex) => {
      if (!baseTex || this.disposed) return null
      const cloned = baseTex.clone()
      cloned.wrapS = THREE.RepeatWrapping
      cloned.wrapT = THREE.RepeatWrapping
      cloned.repeat.set(repeat, repeat)
      cloned.needsUpdate = true
      this.repeatedTextureCache.set(repKey, cloned)
      return cloned
    })
  }

  public getOrCreateMaterial(configKey: string): THREE.Material {
    if (configKey === 'carPaint_sameColor_MT') {
      return this.getOrCreateMaterial(this.activePaintKey)
    }
    const existing = this.materialCache.get(configKey)
    if (existing) return existing

    const cfg = this.bundle.materials[configKey]
    if (!cfg) {
      const fallback = new THREE.MeshStandardMaterial({
        name: configKey,
        color: '#2d333d',
        roughness: 0.5,
        metalness: 0.2,
      })
      this.materialCache.set(configKey, fallback)
      return fallback
    }

    const mat = this.buildMaterial(configKey, cfg)
    this.materialCache.set(configKey, mat)
    return mat
  }

  public getMaterialIfCreated(configKey: string): THREE.Material | undefined {
    return this.materialCache.get(configKey)
  }

  public setActivePaint(paintKey: string, finish: PaintFinish): void {
    this.activePaintKey = paintKey
    this.activePaintFinish = finish
    const preset = CALIBRATED_PAINTS[paintKey]
    const carbon = getCarbonTextures()

    for (const mat of this.paintMaterials) {
      const key = mat.userData.kitKey as string
      const p = CALIBRATED_PAINTS[key] ?? preset ?? CALIBRATED_PAINTS.carBody_MT_CapriBlue
      this.applyPaintFinishToMaterial(mat, p, finish, carbon)
    }
  }

  private applyPaintFinishToMaterial(
    mat: THREE.MeshPhysicalMaterial,
    preset: CalibratedPaintPreset,
    finish: PaintFinish,
    carbon: ReturnType<typeof getCarbonTextures>,
  ): void {
    if (finish === 'carbon') {
      mat.color.set('#ffffff')
      mat.map = carbon.colorMap
      mat.bumpMap = carbon.bumpMap
      mat.bumpScale = 0.008
      mat.metalness = 0.35
      mat.roughness = 0.28
      mat.clearcoat = 0.92
      mat.clearcoatRoughness = 0.1
      mat.envMapIntensity = 1.25
    } else if (finish === 'satin') {
      mat.color.set(preset.hex)
      mat.map = null
      mat.bumpMap = null
      mat.metalness = Math.min(0.75, preset.metalness + 0.12)
      mat.roughness = 0.44
      mat.clearcoat = 0.25
      mat.clearcoatRoughness = 0.36
      mat.envMapIntensity = 1.05
    } else {
      mat.color.set(preset.hex)
      mat.map = null
      mat.bumpMap = null
      mat.metalness = preset.metalness
      mat.roughness = preset.roughness
      mat.clearcoat = preset.clearcoat
      mat.clearcoatRoughness = preset.clearcoatRoughness
      mat.envMapIntensity = preset.envMapIntensity
    }
    mat.needsUpdate = true
  }

  public applyCabinReveal(revealProgress: number, isCockpit: boolean): void {
    const revealing = revealProgress > 0.02
    const paintOpacity = THREE.MathUtils.lerp(1.0, 0.14, revealProgress)
    for (const mat of this.paintMaterials) {
      mat.transparent = revealing
      mat.opacity = paintOpacity
      mat.depthWrite = !revealing
      mat.side = isCockpit || revealing ? THREE.DoubleSide : THREE.FrontSide
    }
    for (const glass of this.glassMaterials) {
      const baseOp = this.glassBaseOpacity.get(glass) ?? 0.42
      glass.opacity = isCockpit
        ? Math.min(0.14, baseOp * 0.25)
        : THREE.MathUtils.lerp(baseOp, 0.08, revealProgress)
    }
  }

  public setWireframe(enabled: boolean): void {
    for (const mat of this.materialCache.values()) {
      if ('wireframe' in mat) {
        ;(mat as THREE.MeshStandardMaterial).wireframe = enabled
      }
    }
  }

  public getAllMaterials(): THREE.Material[] {
    return Array.from(this.materialCache.values())
  }

  private buildMaterial(key: string, cfg: KitMaterialConfig): THREE.Material {
    const p = cfg.params ?? {}
    const num = (k: string, def: number): number =>
      typeof p[k] === 'number' ? (p[k] as number) : def
    const bool = (k: string, def: boolean): boolean =>
      typeof p[k] === 'boolean' ? (p[k] as boolean) : def
    const colorHex = num('color', 0xffffff)

    // 1. Official calibrated car body paint materials
    if (key.startsWith('carBody_MT_') || key === 'carPaint_external_MT' || key === 'carPaint_internal_MT') {
      const preset = CALIBRATED_PAINTS[key] ?? CALIBRATED_PAINTS[this.activePaintKey] ?? CALIBRATED_PAINTS.carBody_MT_CapriBlue
      const mat = new THREE.MeshPhysicalMaterial({
        name: key,
        color: preset.hex,
        metalness: preset.metalness,
        roughness: preset.roughness,
        clearcoat: preset.clearcoat,
        clearcoatRoughness: preset.clearcoatRoughness,
        ior: 1.52,
        reflectivity: 0.95,
        aoMapIntensity: Math.min(0.85, num('aoMapIntensity', 0.7)),
        envMapIntensity: preset.envMapIntensity,
      })
      mat.userData.kitKey = key
      if (cfg.aoMapKey) {
        void this.loadTexture(cfg.aoMapKey, false).then((tex) => {
          if (tex && !this.disposed) {
            mat.aoMap = tex
            mat.needsUpdate = true
          }
        })
      }
      this.paintMaterials.add(mat)
      this.applyPaintFinishToMaterial(mat, preset, this.activePaintFinish, getCarbonTextures())
      return mat
    }

    // 2. Automotive glass materials
    if (key.includes('Glass') || key.includes('glass')) {
      const isLightLens = key.includes('LightGlass')
      const isRearPrivacy = key.includes('back_')
      const baseOp = isLightLens ? 0.24 : isRearPrivacy ? 0.64 : 0.36
      const mat = new THREE.MeshPhysicalMaterial({
        name: key,
        color: isLightLens ? '#1e293b' : isRearPrivacy ? '#090d16' : '#0f172a',
        metalness: 0.08,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        ior: 1.5,
        reflectivity: 0.92,
        transparent: true,
        opacity: baseOp,
        envMapIntensity: 1.45,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
      this.glassMaterials.add(mat)
      this.glassBaseOpacity.set(mat, baseOp)
      return mat
    }

    // 3. Rubber tire materials (matte rubber with KTX2 tread bump + AO)
    if (key === 'carTyre_Front_MT' || key === 'carTyre_Back_MT') {
      const mat = new THREE.MeshStandardMaterial({
        name: key,
        color: '#2e3239',
        roughness: 0.88,
        metalness: 0.04,
        bumpScale: 0.014,
        aoMapIntensity: 0.85,
        envMapIntensity: 0.55,
      })
      this.attachStandardMaps(mat, cfg)
      return mat
    }

    // 4. Painted Brembo & Xiaomi brake calipers
    if (CALIBRATED_CALIPERS[key]) {
      const hex = CALIBRATED_CALIPERS[key]
      const mat = new THREE.MeshPhysicalMaterial({
        name: key,
        color: hex,
        emissive: hex,
        emissiveIntensity: key === 'carCaliperMain_MT_White' ? 0.03 : 0.12,
        metalness: 0.28,
        roughness: 0.24,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        aoMapIntensity: 0.75,
        envMapIntensity: 1.35,
      })
      this.attachStandardMaps(mat, cfg)
      return mat
    }

    // 5. Shadow plane / puddle lamps / basic interior KTX2 diffuse materials
    if (cfg.materialConstructor === 'MeshBasicMaterial') {
      const isInterior = key.startsWith('carInternal_')
      const isShadow = key === 'shadow_M'
      const isLamp = key.startsWith('floorLamp_')
      const isLightBulb = key === 'carLight_bulb_MT'

      if (isInterior) {
        // Render interior KTX2 diffuse maps with soft PBR shading so seats & dash have real depth
        const mat = new THREE.MeshStandardMaterial({
          name: key,
          color: '#ffffff',
          emissive: '#ffffff',
          emissiveIntensity: 0.48,
          roughness: key.includes('Suede') || key.includes('Fabric') ? 0.88 : 0.72,
          metalness: 0.04,
          envMapIntensity: 0.35,
          side: THREE.DoubleSide,
        })
        mat.userData.isInterior = true
        this.attachStandardMaps(mat, cfg)
        return mat
      }

      const mat = new THREE.MeshBasicMaterial({
        name: key,
        color: isLightBulb ? '#ffffff' : new THREE.Color(colorHex),
        transparent: bool('transparent', isShadow || isLamp),
        opacity: isShadow ? 0.78 : num('opacity', 1),
        depthWrite: isShadow || isLamp ? false : bool('depthWrite', true),
        toneMapped: !isLightBulb && !isLamp,
        side: isLamp ? THREE.DoubleSide : THREE.FrontSide,
      })
      if (cfg.mapKey) {
        void this.loadTexture(cfg.mapKey, true, cfg.mapRepeat ?? 1).then((tex) => {
          if (tex && !this.disposed) {
            mat.map = tex
            mat.needsUpdate = true
          }
        })
      }
      if (cfg.alphaMapKey) {
        void this.loadTexture(cfg.alphaMapKey, false).then((tex) => {
          if (tex && !this.disposed) {
            mat.alphaMap = tex
            mat.needsUpdate = true
          }
        })
      }
      return mat
    }

    // 6. General physical materials (wheel rims, carbon fiber, plastics, chrome, badges, rotors, plates)
    const isCarbon = key.includes('CFRP')
    const isWheelRim = key.startsWith('carWheelRim_') || key.startsWith('carWheelHub_')
    const isBrakeDisc = key.startsWith('carBrakeDisc_')
    const isPlate = key === 'carPlate_MT'
    const isMattePlastic = key.includes('MatteBlack')
    const isGlossBlack = key.includes('BrilliantBlack') || key === 'carRoof_MT_Black' || key === 'carMirror_MT_Black'

    const matColor = new THREE.Color(colorHex)
    if (isGlossBlack) {
      matColor.set('#14171d')
    } else if (isMattePlastic) {
      matColor.set('#22262e')
    } else if (isWheelRim) {
      // Lift overly dark raw custom-shader base colors so machined & forged rims gleam cleanly
      const hsl = { h: 0, s: 0, l: 0 }
      matColor.getHSL(hsl)
      if (hsl.l < 0.28) matColor.setHSL(hsl.h, hsl.s, Math.min(0.42, hsl.l + 0.14))
    }

    const rawRoughness = num('roughness', 0.35)
    const rawMetalness = num('metalness', 0.5)
    const rawClearcoat = num('clearcoat', 0)

    const mat = new THREE.MeshPhysicalMaterial({
      name: key,
      color: isCarbon ? '#d8dde6' : isPlate ? '#ffffff' : matColor,
      metalness: isCarbon
        ? 0.38
        : isBrakeDisc
          ? 0.85
          : isPlate
            ? 0.25
            : isMattePlastic
              ? 0.08
              : Math.min(0.95, rawMetalness),
      roughness: isCarbon
        ? 0.32
        : isBrakeDisc
          ? 0.28
          : isPlate
            ? 0.38
            : isMattePlastic
              ? 0.72
              : isGlossBlack
                ? 0.12
                : THREE.MathUtils.clamp(rawRoughness, 0.14, 0.85),
      clearcoat: isCarbon
        ? 0.85
        : isGlossBlack
          ? 1.0
          : isMattePlastic
            ? 0.0
            : Math.min(1, rawClearcoat),
      clearcoatRoughness: isCarbon ? 0.1 : isGlossBlack ? 0.06 : Math.max(0.06, num('clearcoatRoughness', 0.12)),
      aoMapIntensity: Math.min(0.85, num('aoMapIntensity', 0.7)),
      envMapIntensity: isWheelRim
        ? 1.45
        : isBrakeDisc
          ? 1.1
          : isMattePlastic
            ? 0.5
            : 1.15,
      transparent: bool('transparent', false),
      opacity: num('opacity', 1),
      side: THREE.DoubleSide,
    })

    this.attachStandardMaps(mat, cfg)
    return mat
  }

  private attachStandardMaps(
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    cfg: KitMaterialConfig,
  ): void {
    if (cfg.mapKey) {
      const rep = cfg.mapRepeat ? Math.min(36, Math.max(1, Math.round(cfg.mapRepeat / 4))) : 1
      void this.loadTexture(cfg.mapKey, true, rep).then((tex) => {
        if (tex && !this.disposed) {
          mat.map = tex
          if (mat.userData.isInterior) {
            mat.emissiveMap = tex
          }
          mat.needsUpdate = true
        }
      })
    }
    if (cfg.aoMapKey) {
      void this.loadTexture(cfg.aoMapKey, false).then((tex) => {
        if (tex && !this.disposed) {
          mat.aoMap = tex
          mat.needsUpdate = true
        }
      })
    }
    if (cfg.normalMapKey) {
      const rep = cfg.normalRepeat ? Math.min(36, Math.max(1, Math.round(cfg.normalRepeat / 4))) : 1
      void this.loadTexture(cfg.normalMapKey, false, rep).then((tex) => {
        if (tex && !this.disposed) {
          mat.normalMap = tex
          mat.normalScale.set(0.55, 0.55)
          mat.needsUpdate = true
        }
      })
    }
    if (cfg.bumpMapKey) {
      void this.loadTexture(cfg.bumpMapKey, false).then((tex) => {
        if (tex && !this.disposed) {
          mat.bumpMap = tex
          mat.bumpScale = 0.012
          mat.needsUpdate = true
        }
      })
    }
    if (cfg.alphaMapKey) {
      void this.loadTexture(cfg.alphaMapKey, false).then((tex) => {
        if (tex && !this.disposed) {
          mat.alphaMap = tex
          mat.needsUpdate = true
        }
      })
    }
  }

  public applyTextureOverride(
    matKey: string,
    slot: string,
    textureKey: string,
  ): void {
    const mat = this.materialCache.get(matKey)
    if (!mat) return
    if (!this.hasTexture(textureKey)) return

    const isColor = slot === 'map'
    void this.loadTexture(textureKey, isColor).then((tex) => {
      if (!tex || this.disposed) return
      const target = mat as THREE.MeshStandardMaterial
      if (slot === 'map') {
        target.map = tex
        if (target.userData.isInterior) {
          target.emissiveMap = tex
        }
      } else if (slot === 'aoMap') target.aoMap = tex
      else if (slot === 'bumpMap') {
        target.bumpMap = tex
        target.bumpScale = 0.014
      } else if (slot === 'alphaMap') target.alphaMap = tex
      target.needsUpdate = true
    })
  }

  public dispose(): void {
    this.disposed = true
    this.ktx2Loader.dispose()
    for (const tex of this.repeatedTextureCache.values()) {
      tex.dispose()
    }
    this.repeatedTextureCache.clear()
    for (const promise of this.rawTextureCache.values()) {
      void promise.then((t) => t?.dispose())
    }
    this.rawTextureCache.clear()
    for (const mat of this.materialCache.values()) {
      mat.dispose()
    }
    this.materialCache.clear()
  }
}
