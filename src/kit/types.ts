export type GradeSlug = 'standard' | 'pro' | 'max'

export interface ResourceMappingEntry {
  materialName: string
  hdrName: string
}

export interface WheelMountPos {
  position: [number, number, number]
  width: number
}

export interface WheelParamEntry {
  name: string
  Position?: [number, number, number]
  LeftFront: WheelMountPos
  LeftBcak: WheelMountPos
}

export interface DefaultParams {
  carPaint_MT_Identical: string
  modelChangeGroup: {
    visible: string[]
    invisible: string[]
  }
  carWheelParams: {
    carWheelDefault: string
    carWheelList: Record<string, WheelParamEntry>
  }
  carTyreParams: {
    carTyreDefault: string
    carTyreList: Record<string, WheelParamEntry>
  }
  animationParams?: Record<
    string,
    {
      key: string
      ratio_speed: [number, number]
      startFrame: number
    }
  >
}

export interface TextureChangeSpec {
  colorName?: string
  textureSuffix?: string
  textureSpecific?: string
  materialName: string[]
}

export interface WheelAttributeTransform {
  position?: [number, number, number]
  scale?: [number, number, number]
}

export interface StyleMaterialParam {
  name?: string
  modelName?: string
  materialName?: string
  gradualDuration?: number
  envBackgroundName?: string
  hdrName?: string
  wheelName?: string
  materialIdentical?: boolean
  isModelChange?: boolean
  isModelUpdated?: boolean
  materialCopy?: {
    objectName: string
    targetName: string
    immutable?: string[]
  }
  modelChangeGroup?: {
    visible?: string[]
    invisible?: string[]
  }
  textureChangeGroup?: Record<string, TextureChangeSpec>
  wheelAttribute?: {
    _Left_Front?: WheelAttributeTransform
    _Right_Front?: WheelAttributeTransform
    _Left_Back?: WheelAttributeTransform
    _Right_Back?: WheelAttributeTransform
  }
  animationStateGroup?: {
    enable?: string[]
    disable?: string[]
  }
}

export interface StyleRule {
  styleCode: string
  describe: string
  materialParams: StyleMaterialParam[]
}

export interface KitMaterialConfig {
  materialConstructor:
    | 'MeshCustomPhysicalMaterial'
    | 'MeshBasicMaterial'
    | 'MeshPhongMaterial'
    | 'ReflectorMaterial'
    | string
  mapKey?: string
  mapRepeat?: number
  aoMapKey?: string
  normalMapKey?: string
  normalRepeat?: number
  bumpMapKey?: string
  alphaMapKey?: string
  specularColorMapKey?: string
  specularColorRepeat?: number
  lightMapKey?: string
  lightMapRepeat?: number
  microflakeNormalMapKey?: string
  microflakeNormalMapRepeat?: number
  flakeLightMapKey?: string
  params: Record<string, unknown>
}

export interface StyleRef {
  key: string
  category: string
  code: string
  describe?: string
  exists?: boolean
}

export interface OptionItem {
  ssuId: number
  name: string
  itemIdentifier: string
  priceCents: number
  priceYuan: number
  defaultSelect: boolean
  operateType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | string
  mutexMap?: Record<string, number[]>
  styleRefs: StyleRef[]
  defaultSsuNode?: {
    ssuId: number
    name: string
    priceCents: number
    defaultSelect: boolean
    styleRefs?: StyleRef[]
  } | null
}

export interface OptionCategory {
  name: string
  groupId: number
  items: OptionItem[]
}

export interface OptionTab {
  name: string
  order: number
  tabTag: string
  categories: OptionCategory[]
}

export interface GradeOptionsData {
  meta: {
    slug: GradeSlug
    name: string
    ssuId: string
    priceCents: number
    priceYuan: number
    bundleVersion: string
  }
  defaults: {
    defaultConfigSsuInfo: Record<string, number>
    defaultUnityCodeMap: Record<string, string>
  }
  tabs: OptionTab[]
}

export interface Su7KitBundle {
  version: string
  resourceMapping: Record<string, ResourceMappingEntry>
  defaultParams: DefaultParams
  styles: Record<string, Record<string, StyleRule>>
  materials: Record<string, KitMaterialConfig>
  availableFiles: Record<string, string>
  grades: Record<GradeSlug, GradeOptionsData>
}
