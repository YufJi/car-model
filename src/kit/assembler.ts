import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Su7KitBundle, WheelAttributeTransform } from './types'
import type { PaintFinish } from '../types/car'
import { KitMaterialFactory } from './materialFactory'

interface MountedAxlePair {
  group: THREE.Group
  frontAxle: THREE.Group
  backAxle: THREE.Group
  corners: {
    _Left_Front?: THREE.Object3D
    _Right_Front?: THREE.Object3D
    _Left_Back?: THREE.Object3D
    _Right_Back?: THREE.Object3D
  }
}

const ALWAYS_HIDDEN_NODES = new Set([
  'floor_1',
  'floor_2',
  'floor_3',
  'floor_4',
  'frontLightShadow',
  'backLightShadow',
])

export class Su7KitAssembler {
  public readonly root: THREE.Group
  public readonly bodyGroup: THREE.Group
  public readonly wheelsGroup: THREE.Group
  public readonly factory: KitMaterialFactory
  public readonly meshCount: number

  private bundle: Su7KitBundle
  private scene: THREE.Group
  private allMeshes: THREE.Mesh[] = []
  private managedVisibilityNodes: THREE.Object3D[] = []
  private wheelRimGroups = new Map<string, MountedAxlePair>()
  private tyreGroups = new Map<string, MountedAxlePair>()
  private brakeDiscFront: THREE.Object3D | null = null
  private brakeDiscBack: THREE.Object3D | null = null
  private frontBulbMat: THREE.MeshBasicMaterial | null = null
  private rearBulbMat: THREE.MeshBasicMaterial | null = null
  private mixer: THREE.AnimationMixer
  private animations = new Map<string, { action: THREE.AnimationAction; duration: number }>()
  private activeRimGroupKey = ''
  private activeFrontTyreKey = ''
  private activeRearTyreKey = ''

  constructor(gltf: GLTF, bundle: Su7KitBundle, gl: THREE.WebGLRenderer) {
    this.bundle = bundle
    this.scene = gltf.scene
    this.factory = new KitMaterialFactory(bundle, gl)

    this.root = new THREE.Group()
    this.root.name = 'SU7_Kit_Root'
    // Rotate 180 deg around Y so front faces +X (native GLB front is -X, Left is +Z)
    this.root.rotation.y = Math.PI

    this.bodyGroup = new THREE.Group()
    this.bodyGroup.name = 'SU7_BodyGroup'
    this.wheelsGroup = new THREE.Group()
    this.wheelsGroup.name = 'SU7_WheelsGroup'
    this.root.add(this.bodyGroup, this.wheelsGroup)

    // 1. Bind initial materials from resourceMapping across all GLB meshes
    const mappingEntries = Object.entries(bundle.resourceMapping)
    let count = 0
    this.scene.updateMatrixWorld(true)

    this.scene.traverse((node) => {
      if (ALWAYS_HIDDEN_NODES.has(node.name)) {
        node.visible = false
      }
      if (!(node instanceof THREE.Mesh)) return
      count++

      let matchedMatName = ''
      for (const [key, entry] of mappingEntries) {
        if (node.name && node.name.includes(key)) {
          matchedMatName = entry.materialName
        }
      }

      if (matchedMatName) {
        if (matchedMatName === 'carLight_bulb_MT') {
          node.geometry.computeBoundingBox()
          const center = new THREE.Vector3()
          node.geometry.boundingBox?.getCenter(center)
          node.localToWorld(center)
          const baseMat = this.factory.getOrCreateMaterial('carLight_bulb_MT') as THREE.MeshBasicMaterial
          if (center.x < 0) {
            if (!this.frontBulbMat) {
              this.frontBulbMat = baseMat.clone()
              this.frontBulbMat.name = 'carLight_bulb_Front_MT'
              this.frontBulbMat.toneMapped = false
              void this.factory.loadTexture('carLight_bulb_MP', true).then((tex) => {
                if (tex && this.frontBulbMat) {
                  this.frontBulbMat.map = tex
                  this.frontBulbMat.needsUpdate = true
                }
              })
            }
            node.material = this.frontBulbMat
          } else {
            if (!this.rearBulbMat) {
              this.rearBulbMat = baseMat.clone()
              this.rearBulbMat.name = 'carLight_bulb_Rear_MT'
              this.rearBulbMat.toneMapped = false
              void this.factory.loadTexture('carLight_bulb_MP', true).then((tex) => {
                if (tex && this.rearBulbMat) {
                  this.rearBulbMat.map = tex
                  this.rearBulbMat.needsUpdate = true
                }
              })
            }
            node.material = this.rearBulbMat
          }
        } else {
          node.material = this.factory.getOrCreateMaterial(matchedMatName)
        }
      }

      const isGlassOrShadow =
        node.name.includes('Glass') ||
        node.name.includes('shadow') ||
        node.name.includes('floorLamp') ||
        ALWAYS_HIDDEN_NODES.has(node.name)
      node.castShadow = !isGlassOrShadow
      node.receiveShadow = !node.name.includes('Caliper') && !node.name.includes('floorLamp')
    })

    // Ensure shadow plane sits cleanly right above showroom floor without z-fighting
    const shadowNode = this.scene.getObjectByName('shadow')
    if (shadowNode) {
      shadowNode.position.y += 0.005
    }

    // 2. Mount all 6 wheel rim groups & 3 tire groups into wheelsGroup
    this.mountWheelRims()
    this.mountTyres()

    // Keep brake discs reference for synchronized wheel spin
    this.brakeDiscFront = this.scene.getObjectByName('carBrakeDisc_Front') ?? null
    this.brakeDiscBack = this.scene.getObjectByName('carBrakeDisc_Back') ?? null

    // Attach car scene (body + animationGroup + calipers) to bodyGroup
    this.bodyGroup.add(this.scene)

    // Collect all meshes (including cloned wheels & tires) and managed visibility nodes
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.allMeshes.push(obj)
      }
    })
    this.scene.traverse((obj) => {
      if (obj !== this.scene && !ALWAYS_HIDDEN_NODES.has(obj.name)) {
        this.managedVisibilityNodes.push(obj)
      }
    })
    this.meshCount = count

    // 3. Setup native 7-channel AnimationMixer
    this.mixer = new THREE.AnimationMixer(this.scene)
    for (const clip of gltf.animations) {
      const validTracks = clip.tracks.filter((track) => {
        const targetName = track.name.split('.')[0]
        return Boolean(this.scene.getObjectByName(targetName))
      })
      const cleanedClip = new THREE.AnimationClip(clip.name, clip.duration, validTracks)
      const action = this.mixer.clipAction(cleanedClip)
      action.loop = THREE.LoopOnce
      action.clampWhenFinished = true
      action.play()
      action.paused = true
      action.time = 0
      this.animations.set(clip.name, {
        action,
        duration: Math.max(cleanedClip.duration, 0.01),
      })
    }
    this.mixer.update(0)
  }

  private mountWheelRims(): void {
    const list = this.bundle.defaultParams.carWheelParams.carWheelList
    const wheelHost = this.scene.getObjectByName('carWheel_su7')

    for (const entry of Object.values(list)) {
      const proto = this.scene.getObjectByName(entry.name)
      if (!proto) continue

      const group = new THREE.Group()
      group.name = `${entry.name}_Group`
      const frontAxle = new THREE.Group()
      frontAxle.name = `${entry.name}_Front_Group`
      const backAxle = new THREE.Group()
      backAxle.name = `${entry.name}_Back_Group`
      group.add(frontAxle, backAxle)

      const corners: MountedAxlePair['corners'] = {}

      // Front Left & Right
      const lf = proto
      lf.name = `${entry.name}_Left_Front`
      lf.position.set(0, 0, entry.LeftFront.position[2])
      lf.scale.set(1, 1, entry.LeftFront.width)
      frontAxle.add(lf)
      corners._Left_Front = lf

      const rf = lf.clone(true)
      rf.name = `${entry.name}_Right_Front`
      rf.position.set(0, 0, -entry.LeftFront.position[2])
      rf.scale.set(-1, 1, -entry.LeftFront.width)
      frontAxle.add(rf)
      corners._Right_Front = rf
      frontAxle.position.set(entry.LeftFront.position[0], entry.LeftFront.position[1], 0)

      // Rear Left & Right
      const lb = lf.clone(true)
      lb.name = `${entry.name}_Left_Back`
      lb.position.set(0, 0, entry.LeftBcak.position[2])
      lb.scale.set(1, 1, entry.LeftBcak.width)
      backAxle.add(lb)
      corners._Left_Back = lb

      const rb = lf.clone(true)
      rb.name = `${entry.name}_Right_Back`
      rb.position.set(0, 0, -entry.LeftBcak.position[2])
      rb.scale.set(-1, 1, -entry.LeftBcak.width)
      backAxle.add(rb)
      corners._Right_Back = rb
      backAxle.position.set(entry.LeftBcak.position[0], entry.LeftBcak.position[1], 0)

      group.visible = false
      this.wheelsGroup.add(group)
      this.wheelRimGroups.set(group.name, { group, frontAxle, backAxle, corners })
    }

    if (wheelHost) wheelHost.visible = false
  }

  private mountTyres(): void {
    const list = this.bundle.defaultParams.carTyreParams.carTyreList
    const tyreHost = this.scene.getObjectByName('carTyre_su7')
    const frontMat = this.factory.getOrCreateMaterial('carTyre_Front_MT')
    const backMat = this.factory.getOrCreateMaterial('carTyre_Back_MT')

    const assignMat = (obj: THREE.Object3D, mat: THREE.Material) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = mat
          child.castShadow = true
          child.receiveShadow = true
        }
      })
    }

    for (const entry of Object.values(list)) {
      const proto = this.scene.getObjectByName(entry.name)
      if (!proto) continue

      const group = new THREE.Group()
      group.name = `${entry.name}_Group`
      const frontAxle = new THREE.Group()
      frontAxle.name = `${entry.name}_Front_Group`
      const backAxle = new THREE.Group()
      backAxle.name = `${entry.name}_Back_Group`
      group.add(frontAxle, backAxle)

      const corners: MountedAxlePair['corners'] = {}

      const lf = proto
      lf.name = `${entry.name}_Left_Front`
      lf.position.set(0, 0, entry.LeftFront.position[2])
      lf.scale.set(1, 1, entry.LeftFront.width)
      assignMat(lf, frontMat)
      frontAxle.add(lf)
      corners._Left_Front = lf

      const rf = lf.clone(true)
      rf.name = `${entry.name}_Right_Front`
      rf.position.set(0, 0, -entry.LeftFront.position[2])
      rf.scale.set(-1, 1, -entry.LeftFront.width)
      assignMat(rf, frontMat)
      frontAxle.add(rf)
      corners._Right_Front = rf
      frontAxle.position.set(entry.LeftFront.position[0], entry.LeftFront.position[1], 0)

      const lb = lf.clone(true)
      lb.name = `${entry.name}_Left_Back`
      lb.position.set(0, 0, entry.LeftBcak.position[2])
      lb.scale.set(1, 1, entry.LeftBcak.width)
      assignMat(lb, backMat)
      backAxle.add(lb)
      corners._Left_Back = lb

      const rb = lf.clone(true)
      rb.name = `${entry.name}_Right_Back`
      rb.position.set(0, 0, -entry.LeftBcak.position[2])
      rb.scale.set(-1, 1, -entry.LeftBcak.width)
      assignMat(rb, backMat)
      backAxle.add(rb)
      corners._Right_Back = rb
      backAxle.position.set(entry.LeftBcak.position[0], entry.LeftBcak.position[1], 0)

      frontAxle.visible = false
      backAxle.visible = false
      group.visible = false
      this.wheelsGroup.add(group)
      this.tyreGroups.set(group.name, { group, frontAxle, backAxle, corners })
    }

    if (tyreHost) tyreHost.visible = false
  }

  public applyStyles(
    styleKeys: string[],
    paintMaterialKey: string,
    paintFinish: PaintFinish,
  ): void {
    // 1. Reset base visibility & apply default hidden list
    for (const node of this.managedVisibilityNodes) {
      node.visible = true
    }
    for (const hiddenName of this.bundle.defaultParams.modelChangeGroup.invisible) {
      this.setNodesVisibility(hiddenName, false)
    }
    for (const hiddenName of ALWAYS_HIDDEN_NODES) {
      this.setNodesVisibility(hiddenName, false)
    }
    const wheelHost = this.scene.getObjectByName('carWheel_su7')
    if (wheelHost) wheelHost.visible = false
    const tyreHost = this.scene.getObjectByName('carTyre_su7')
    if (tyreHost) tyreHost.visible = false

    // 2. Activate paint finish
    this.factory.setActivePaint(paintMaterialKey, paintFinish)

    // 3. Apply style rules in deterministic order
    for (const key of styleKeys) {
      const sep = key.indexOf('_')
      if (sep <= 0) continue
      const category = key.slice(0, sep)
      const rule = this.bundle.styles[category]?.[key]
      if (!rule) continue

      for (const mp of rule.materialParams ?? []) {
        // a) Model node visibility changes
        if (mp.modelChangeGroup) {
          for (const vName of mp.modelChangeGroup.visible ?? []) {
            if (!ALWAYS_HIDDEN_NODES.has(vName)) this.setNodesVisibility(vName, true)
          }
          for (const invName of mp.modelChangeGroup.invisible ?? []) {
            this.setNodesVisibility(invName, false)
          }
        }

        // b) Wheel rim or tire group selection
        if (mp.wheelName) {
          if (mp.wheelName.startsWith('carWheel_')) {
            this.activeRimGroupKey = mp.wheelName
            for (const [gName, pair] of this.wheelRimGroups.entries()) {
              pair.group.visible = gName === mp.wheelName
            }
          } else if (mp.wheelName.startsWith('carTyre_')) {
            if (category === 'FrontTireSpec') {
              this.activeFrontTyreKey = mp.wheelName
            } else if (category === 'RearTireSpec') {
              this.activeRearTyreKey = mp.wheelName
            } else {
              this.activeFrontTyreKey = mp.wheelName
              this.activeRearTyreKey = mp.wheelName
            }
            for (const [gName, pair] of this.tyreGroups.entries()) {
              pair.frontAxle.visible = gName === this.activeFrontTyreKey
              pair.backAxle.visible = gName === this.activeRearTyreKey
              pair.group.visible = pair.frontAxle.visible || pair.backAxle.visible
            }
            if (mp.wheelAttribute) {
              const target = this.tyreGroups.get(mp.wheelName)
              if (target) this.applyWheelAttributes(target, mp.wheelAttribute)
            }
          }
        }

        // c) Material swaps on target meshes
        if (mp.modelName && mp.materialName && !ALWAYS_HIDDEN_NODES.has(mp.modelName)) {
          const mat = this.factory.getOrCreateMaterial(mp.materialName)
          this.assignMaterialByModelName(mp.modelName, mat)
        }

        // d) Texture overrides (interior themes, brake disc AO, tire bump/AO, puddle lamp logo)
        if (mp.textureChangeGroup) {
          for (const [slot, spec] of Object.entries(mp.textureChangeGroup)) {
            for (const matKey of spec.materialName ?? []) {
              // Ensure material exists before overriding texture
              this.factory.getOrCreateMaterial(matKey)
              let texKey = ''
              if (spec.textureSpecific && (spec.colorName || spec.textureSuffix)) {
                texKey = `${spec.textureSpecific}${spec.colorName ?? ''}${spec.textureSuffix ?? ''}`
              } else if (spec.textureSpecific) {
                texKey = spec.textureSpecific
              } else {
                texKey = `${matKey}${spec.colorName ?? ''}${spec.textureSuffix ?? ''}`
              }
              if (texKey) {
                this.factory.applyTextureOverride(matKey, slot, texKey)
              }
            }
          }
        }
      }
    }

    // Re-apply finish in case newly created paint materials were added
    this.factory.setActivePaint(paintMaterialKey, paintFinish)
  }

  private setNodesVisibility(name: string, visible: boolean): void {
    if (!name) return
    this.scene.traverse((obj) => {
      if (obj.name === name) {
        obj.visible = visible
      }
    })
  }

  private assignMaterialByModelName(modelName: string, material: THREE.Material): void {
    for (const mesh of this.allMeshes) {
      if (!mesh.name) continue
      if (modelName === 'carInternal_Frame' && mesh.name.includes('Speaker')) continue
      if (mesh.name.includes(modelName)) {
        mesh.material = material
      }
    }
  }

  private applyWheelAttributes(
    pair: MountedAxlePair,
    attrs: Record<string, WheelAttributeTransform | undefined>,
  ): void {
    for (const cornerKey of [
      '_Left_Front',
      '_Right_Front',
      '_Left_Back',
      '_Right_Back',
    ] as const) {
      const spec = attrs[cornerKey]
      const node = pair.corners[cornerKey]
      if (!spec || !node) continue
      if (spec.position) node.position.set(...spec.position)
      if (spec.scale) node.scale.set(...spec.scale)
    }
  }

  public setLightStates(headlightsOn: boolean, taillightsOn: boolean, brakingOn: boolean): void {
    if (this.frontBulbMat) {
      if (headlightsOn) {
        this.frontBulbMat.color.setRGB(2.1, 2.25, 2.4)
      } else {
        this.frontBulbMat.color.setRGB(0.28, 0.3, 0.34)
      }
      this.frontBulbMat.needsUpdate = true
    }
    if (this.rearBulbMat) {
      if (brakingOn) {
        this.rearBulbMat.color.setRGB(4.2, 2.8, 2.8)
      } else if (taillightsOn) {
        this.rearBulbMat.color.setRGB(2.4, 1.9, 1.9)
      } else {
        this.rearBulbMat.color.setRGB(0.24, 0.16, 0.18)
      }
      this.rearBulbMat.needsUpdate = true
    }
  }

  public setAnimationProgress(clipName: string, progress01: number): void {
    const entry = this.animations.get(clipName)
    if (!entry) return
    const clamped = THREE.MathUtils.clamp(progress01, 0, 1)
    entry.action.time = clamped * Math.max(entry.duration - 0.002, 0.001)
  }

  public flushAnimations(): void {
    this.mixer.update(0)
  }

  public setWheelSpinAngle(angleRad: number): void {
    // In GLB local space (front is -X, car root rotated 180 deg around Y),
    // forward rolling is positive rotation around local Z!
    const rim = this.wheelRimGroups.get(this.activeRimGroupKey)
    if (rim) {
      rim.frontAxle.rotation.z = angleRad
      rim.backAxle.rotation.z = angleRad
    }
    const frontTyre = this.tyreGroups.get(this.activeFrontTyreKey)
    if (frontTyre) frontTyre.frontAxle.rotation.z = angleRad
    const rearTyre = this.tyreGroups.get(this.activeRearTyreKey)
    if (rearTyre) rearTyre.backAxle.rotation.z = angleRad
    if (this.brakeDiscFront) this.brakeDiscFront.rotation.z = angleRad
    if (this.brakeDiscBack) this.brakeDiscBack.rotation.z = angleRad
  }

  public dispose(): void {
    this.mixer.stopAllAction()
    this.factory.dispose()
  }
}
