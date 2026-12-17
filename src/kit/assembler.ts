import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Su7KitBundle, WheelAttributeTransform } from './types'
import type { PaintFinish } from '../types/car'
import { KitMaterialFactory } from './materialFactory'

export interface WheelCornerDynamics {
  suspensionOffsetY: number
  steerRad: number
  spinRad: number
}

export interface FourWheelDynamics {
  fl: WheelCornerDynamics
  fr: WheelCornerDynamics
  rl: WheelCornerDynamics
  rr: WheelCornerDynamics
}

interface MountedWheelCorner {
  steerPivot: THREE.Group
  spinGroup: THREE.Group
  meshNode: THREE.Object3D
  baseZ: number
}

interface MountedAxlePair {
  group: THREE.Group
  frontAxle: THREE.Group
  backAxle: THREE.Group
  corners: {
    _Left_Front?: MountedWheelCorner
    _Right_Front?: MountedWheelCorner
    _Left_Back?: MountedWheelCorner
    _Right_Back?: MountedWheelCorner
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
  private internalGroup: THREE.Object3D | null = null
  private groundShadowNode: THREE.Object3D | null = null
  private defaultCastShadow = new WeakMap<THREE.Mesh, boolean>()
  private hideInteriorForPerf = false
  private hideGroundShadow = false
  private steeringWheelPivot: THREE.Group | null = null
  private steeringWheelAxis = new THREE.Vector3(-0.9227, -0.3855, 0).normalize()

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
      node.receiveShadow =
        !node.name.includes('Caliper') &&
        !node.name.includes('floorLamp') &&
        !node.name.includes('carInternal_')
    })

    // Ensure shadow plane sits cleanly right above showroom floor without z-fighting
    const shadowNode = this.scene.getObjectByName('shadow')
    if (shadowNode) {
      shadowNode.position.y += 0.005
      this.groundShadowNode = shadowNode
    }
    this.internalGroup = this.scene.getObjectByName('internal') ?? null
    if (this.internalGroup) {
      this.internalGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false
        }
      })
      this.setupSteeringWheelPivot()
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

  private setupSteeringWheelPivot(): void {
    if (!this.internalGroup) return
    const rotatingNames = [
      'carInternal_SteeringWheel_1',
      'carInternal_SteeringWheel_2',
      'carInternal_SteeringWheel_Bottom_Button_1',
      'carInternal_SteeringWheel_Bottom_Button_2',
    ]
    const rotatingNodes = rotatingNames
      .map((name) => this.internalGroup?.getObjectByName(name) ?? null)
      .filter((n): n is THREE.Object3D => n !== null)
    if (rotatingNodes.length === 0) return

    // Derive the exact D-shaped steering wheel shaft center & column tilt axis from rim vertices
    const rimNode =
      this.internalGroup.getObjectByName('carInternal_SteeringWheel_1') ??
      this.internalGroup.getObjectByName('carInternal_SteeringWheel_2') ??
      rotatingNodes[0]

    const pivotCenter = new THREE.Vector3(-0.396, 0.918, 0.385)
    const columnAxis = new THREE.Vector3(-0.9227, -0.3855, 0).normalize()

    if (rimNode) {
      let minZ = Infinity
      let maxZ = -Infinity
      let maxY = -Infinity
      const verts: Array<[number, number, number]> = []

      rimNode.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const posAttr = obj.geometry.getAttribute('position')
        if (!posAttr) return
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i)
          const y = posAttr.getY(i)
          const z = posAttr.getZ(i)
          verts.push([x, y, z])
          if (z < minZ) minZ = z
          if (z > maxZ) maxZ = z
          if (y > maxY) maxY = y
        }
      })

      if (verts.length > 0 && Number.isFinite(minZ) && Number.isFinite(maxZ)) {
        const tol = 0.004
        let lx = 0, ly = 0, lz = 0, lc = 0
        let rx = 0, ry = 0, rz = 0, rc = 0
        let tx = 0, ty = 0, tz = 0, tc = 0
        for (let i = 0; i < verts.length; i++) {
          const [x, y, z] = verts[i]
          if (z >= maxZ - tol) {
            lx += x; ly += y; lz += z; lc++
          }
          if (z <= minZ + tol) {
            rx += x; ry += y; rz += z; rc++
          }
          if (y >= maxY - tol) {
            tx += x; ty += y; tz += z; tc++
          }
        }
        if (lc > 0 && rc > 0) {
          pivotCenter.set(
            (lx / lc + rx / rc) * 0.5,
            (ly / lc + ry / rc) * 0.5,
            (lz / lc + rz / rc) * 0.5,
          )
          if (tc > 0) {
            const upInPlane = new THREE.Vector3(
              tx / tc - pivotCenter.x,
              ty / tc - pivotCenter.y,
              0,
            )
            if (upInPlane.lengthSq() > 1e-5) {
              upInPlane.normalize()
              columnAxis.set(0, 0, 1).cross(upInPlane).normalize()
            }
          }
        }
      }
    }

    const pivot = new THREE.Group()
    pivot.name = 'SU7_SteeringWheelPivot'
    pivot.position.copy(pivotCenter)
    this.internalGroup.add(pivot)

    for (const node of rotatingNodes) {
      node.position.sub(pivotCenter)
      pivot.add(node)
    }

    this.steeringWheelPivot = pivot
    this.steeringWheelAxis.copy(columnAxis)
  }

  public setSteeringWheelAngle(frontWheelSteerRad: number): void {
    if (!this.steeringWheelPivot) return
    const wheelTurnRad = THREE.MathUtils.clamp(-frontWheelSteerRad * 7.2, -3.4, 3.4)
    this.steeringWheelPivot.quaternion.setFromAxisAngle(this.steeringWheelAxis, wheelTurnRad)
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
      const buildCorner = (
        meshNode: THREE.Object3D,
        cornerName: string,
        posZ: number,
        scaleX: number,
        scaleZ: number,
        parentAxle: THREE.Group,
      ): MountedWheelCorner => {
        const steerPivot = new THREE.Group()
        steerPivot.name = `${cornerName}_Steer`
        steerPivot.position.set(0, 0, posZ)
        const spinGroup = new THREE.Group()
        spinGroup.name = `${cornerName}_Spin`
        meshNode.name = cornerName
        meshNode.position.set(0, 0, 0)
        meshNode.scale.set(scaleX, 1, scaleZ)
        spinGroup.add(meshNode)
        steerPivot.add(spinGroup)
        parentAxle.add(steerPivot)
        return { steerPivot, spinGroup, meshNode, baseZ: posZ }
      }

      // Front Left & Right (clone from unmodified proto before moving proto)
      const rfNode = proto.clone(true)
      const lbNode = proto.clone(true)
      const rbNode = proto.clone(true)

      corners._Left_Front = buildCorner(
        proto,
        `${entry.name}_Left_Front`,
        entry.LeftFront.position[2],
        1,
        entry.LeftFront.width,
        frontAxle,
      )
      corners._Right_Front = buildCorner(
        rfNode,
        `${entry.name}_Right_Front`,
        -entry.LeftFront.position[2],
        -1,
        -entry.LeftFront.width,
        frontAxle,
      )
      frontAxle.position.set(entry.LeftFront.position[0], entry.LeftFront.position[1], 0)

      corners._Left_Back = buildCorner(
        lbNode,
        `${entry.name}_Left_Back`,
        entry.LeftBcak.position[2],
        1,
        entry.LeftBcak.width,
        backAxle,
      )
      corners._Right_Back = buildCorner(
        rbNode,
        `${entry.name}_Right_Back`,
        -entry.LeftBcak.position[2],
        -1,
        -entry.LeftBcak.width,
        backAxle,
      )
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
      const buildCorner = (
        meshNode: THREE.Object3D,
        cornerName: string,
        posZ: number,
        scaleX: number,
        scaleZ: number,
        mat: THREE.Material,
        parentAxle: THREE.Group,
      ): MountedWheelCorner => {
        const steerPivot = new THREE.Group()
        steerPivot.name = `${cornerName}_Steer`
        steerPivot.position.set(0, 0, posZ)
        const spinGroup = new THREE.Group()
        spinGroup.name = `${cornerName}_Spin`
        meshNode.name = cornerName
        meshNode.position.set(0, 0, 0)
        meshNode.scale.set(scaleX, 1, scaleZ)
        assignMat(meshNode, mat)
        spinGroup.add(meshNode)
        steerPivot.add(spinGroup)
        parentAxle.add(steerPivot)
        return { steerPivot, spinGroup, meshNode, baseZ: posZ }
      }

      const rfNode = proto.clone(true)
      const lbNode = proto.clone(true)
      const rbNode = proto.clone(true)

      corners._Left_Front = buildCorner(
        proto,
        `${entry.name}_Left_Front`,
        entry.LeftFront.position[2],
        1,
        entry.LeftFront.width,
        frontMat,
        frontAxle,
      )
      corners._Right_Front = buildCorner(
        rfNode,
        `${entry.name}_Right_Front`,
        -entry.LeftFront.position[2],
        -1,
        -entry.LeftFront.width,
        frontMat,
        frontAxle,
      )
      frontAxle.position.set(entry.LeftFront.position[0], entry.LeftFront.position[1], 0)

      corners._Left_Back = buildCorner(
        lbNode,
        `${entry.name}_Left_Back`,
        entry.LeftBcak.position[2],
        1,
        entry.LeftBcak.width,
        backMat,
        backAxle,
      )
      corners._Right_Back = buildCorner(
        rbNode,
        `${entry.name}_Right_Back`,
        -entry.LeftBcak.position[2],
        -1,
        -entry.LeftBcak.width,
        backMat,
        backAxle,
      )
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
    if (this.internalGroup && this.hideInteriorForPerf) {
      this.internalGroup.visible = false
    }
    if (this.groundShadowNode && this.hideGroundShadow) {
      this.groundShadowNode.visible = false
    }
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
      if (spec.position) {
        node.steerPivot.position.set(spec.position[0], spec.position[1], spec.position[2])
        node.baseZ = spec.position[2]
      }
      if (spec.scale) node.meshNode.scale.set(...spec.scale)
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
    this.setWheelDynamics({
      fl: { suspensionOffsetY: 0, steerRad: 0, spinRad: angleRad },
      fr: { suspensionOffsetY: 0, steerRad: 0, spinRad: angleRad },
      rl: { suspensionOffsetY: 0, steerRad: 0, spinRad: angleRad },
      rr: { suspensionOffsetY: 0, steerRad: 0, spinRad: angleRad },
    })
  }

  public setWheelDynamics(dynamics: FourWheelDynamics): void {
    const applyCorner = (
      corner: MountedWheelCorner | undefined,
      d: WheelCornerDynamics,
      isFront: boolean,
    ) => {
      if (!corner) return
      corner.steerPivot.position.y = d.suspensionOffsetY
      corner.steerPivot.rotation.y = isFront ? d.steerRad : 0
      corner.spinGroup.rotation.z = d.spinRad
    }

    const rim = this.wheelRimGroups.get(this.activeRimGroupKey)
    if (rim) {
      applyCorner(rim.corners._Left_Front, dynamics.fl, true)
      applyCorner(rim.corners._Right_Front, dynamics.fr, true)
      applyCorner(rim.corners._Left_Back, dynamics.rl, false)
      applyCorner(rim.corners._Right_Back, dynamics.rr, false)
    }
    const frontTyre = this.tyreGroups.get(this.activeFrontTyreKey)
    if (frontTyre) {
      applyCorner(frontTyre.corners._Left_Front, dynamics.fl, true)
      applyCorner(frontTyre.corners._Right_Front, dynamics.fr, true)
    }
    const rearTyre = this.tyreGroups.get(this.activeRearTyreKey)
    if (rearTyre) {
      applyCorner(rearTyre.corners._Left_Back, dynamics.rl, false)
      applyCorner(rearTyre.corners._Right_Back, dynamics.rr, false)
    }
    if (this.brakeDiscFront) {
      this.brakeDiscFront.rotation.z = (dynamics.fl.spinRad + dynamics.fr.spinRad) * 0.5
    }
    if (this.brakeDiscBack) {
      this.brakeDiscBack.rotation.z = (dynamics.rl.spinRad + dynamics.rr.spinRad) * 0.5
    }
  }

  public setDrivingPerformanceMode(hideInterior: boolean, hideGroundShadow: boolean): void {
    this.hideInteriorForPerf = hideInterior
    this.hideGroundShadow = hideGroundShadow
    if (this.internalGroup) {
      this.internalGroup.visible = !hideInterior
    }
    if (this.groundShadowNode) {
      this.groundShadowNode.visible = !hideGroundShadow
    }
  }

  public setHighPolyShadows(enabled: boolean): void {
    for (const mesh of this.allMeshes) {
      if (!this.defaultCastShadow.has(mesh)) {
        this.defaultCastShadow.set(mesh, mesh.castShadow)
      }
      mesh.castShadow = enabled ? (this.defaultCastShadow.get(mesh) ?? false) : false
    }
  }

  public dispose(): void {
    this.mixer.stopAllAction()
    this.factory.dispose()
  }
}
