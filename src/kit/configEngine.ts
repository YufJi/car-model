import type { GradeSlug } from './types'
import type { CarViewerState } from '../types/car'

export interface GradePresetMeta {
  slug: GradeSlug
  name: string
  shortName: string
  tagline: string
  automotiveTypeCode: string
  zeroToHundred: string
  horsepower: string
  cltcKm: string
  voltageLabel: string
  topSpeedKmh: number
  defaultWheelId: string
  defaultCaliperColorId: string
  defaultCaliperStyle: 'standard' | 'brembo'
  defaultPackages: {
    techComfort: boolean
    electricSpoiler: boolean
    carbonExterior: boolean
    sportBlackout: boolean
    carbonSteering: boolean
    speaker25: boolean
    rearScreen: boolean
  }
}

export const SU7_GRADES: GradePresetMeta[] = [
  {
    slug: 'standard',
    name: '新一代 SU7 标准版',
    shortName: 'SU7',
    tagline: '700 km · 320 PS',
    automotiveTypeCode: '01',
    zeroToHundred: '5.28 s',
    horsepower: '320 PS',
    cltcKm: '700 km',
    voltageLabel: '400V SiC',
    topSpeedKmh: 210,
    defaultWheelId: 'diamond-19',
    defaultCaliperColorId: 'silver',
    defaultCaliperStyle: 'standard',
    defaultPackages: {
      techComfort: false,
      electricSpoiler: false,
      carbonExterior: false,
      sportBlackout: false,
      carbonSteering: false,
      speaker25: false,
      rearScreen: false,
    },
  },
  {
    slug: 'pro',
    name: '新一代 SU7 Pro',
    shortName: 'SU7 Pro',
    tagline: '830 km · 长续航',
    automotiveTypeCode: '02',
    zeroToHundred: '5.70 s',
    horsepower: '320 PS',
    cltcKm: '830 km',
    voltageLabel: '400V SiC',
    topSpeedKmh: 210,
    defaultWheelId: 'diamond-19',
    defaultCaliperColorId: 'silver',
    defaultCaliperStyle: 'standard',
    defaultPackages: {
      techComfort: false,
      electricSpoiler: false,
      carbonExterior: false,
      sportBlackout: false,
      carbonSteering: false,
      speaker25: false,
      rearScreen: false,
    },
  },
  {
    slug: 'max',
    name: '新一代 SU7 Max',
    shortName: 'SU7 Max',
    tagline: '2.78 s · 673 PS',
    automotiveTypeCode: '03',
    zeroToHundred: '2.78 s',
    horsepower: '673 PS',
    cltcKm: '800 km',
    voltageLabel: '871V SiC',
    topSpeedKmh: 265,
    defaultWheelId: 'diamond-19',
    defaultCaliperColorId: 'red',
    defaultCaliperStyle: 'brembo',
    defaultPackages: {
      techComfort: true,
      electricSpoiler: true,
      carbonExterior: true,
      sportBlackout: false,
      carbonSteering: false,
      speaker25: true,
      rearScreen: false,
    },
  },
]

export interface KitPaintSpec {
  id: string
  name: string
  enName: string
  hex: string
  styleCode: string
  materialKey: string
  maxOnly?: boolean
  badge?: string
}

export const KIT_PAINTS: KitPaintSpec[] = [
  {
    id: 'capri-blue',
    name: '卡布里蓝',
    enName: 'Capri Blue',
    hex: '#0c87d9',
    styleCode: '28',
    materialKey: 'carBody_MT_CapriBlue',
    badge: '首发主色',
  },
  {
    id: 'lava-red',
    name: '赤霞红',
    enName: 'Lava Red',
    hex: '#b91c22',
    styleCode: '18',
    materialKey: 'carBody_MT_LavaRed',
    badge: '运动主色',
  },
  {
    id: 'mineral-gray',
    name: '雅灰',
    enName: 'Mineral Gray',
    hex: '#878c92',
    styleCode: '07',
    materialKey: 'carBody_MT_MineralGray',
  },
  {
    id: 'indigo-green',
    name: '靛石绿',
    enName: 'Indigo Green',
    hex: '#2b5c55',
    styleCode: '29',
    materialKey: 'carBody_MT_IndigoGreen',
  },
  {
    id: 'rouge-pink',
    name: '流金粉',
    enName: 'Rouge Pink',
    hex: '#c99ba2',
    styleCode: '26',
    materialKey: 'carBody_MT_RougePink',
  },
  {
    id: 'pearl-white',
    name: '珍珠白',
    enName: 'Snow White',
    hex: '#eef2f6',
    styleCode: '01',
    materialKey: 'carBody_MT_FrozenSnowWhite',
  },
  {
    id: 'mist-purple',
    name: '霞光紫',
    enName: 'Radiant Purple',
    hex: '#7e6988',
    styleCode: '08',
    materialKey: 'carBody_MT_MysteriousFog',
  },
  {
    id: 'obsidian-black',
    name: '曜石黑',
    enName: 'Samurai Black',
    hex: '#16191f',
    styleCode: '14',
    materialKey: 'carBody_MT_SamuraiBlack',
    maxOnly: true,
    badge: 'Max 专属',
  },
]

export interface KitWheelSpec {
  id: string
  name: string
  size: string
  tireLabel: string
  desc: string
  maxOnly?: boolean
  includesBlackout?: boolean
  styleKeys: string[]
}

export const KIT_WHEELS: KitWheelSpec[] = [
  {
    id: 'diamond-19',
    name: '19英寸钻石轮毂',
    size: '19"',
    tireLabel: '长续航胎',
    desc: 'ACAL38 低风阻双色钻石切削 · 标配长续航低滚阻胎',
    styleKeys: ['WheelRimStyle_38', 'FrontTireSpec_21', 'RearTireSpec_02'],
  },
  {
    id: 'plum-20',
    name: '20英寸梅花轮毂',
    size: '20"',
    tireLabel: '长续航胎',
    desc: 'ACAL02 经典五辐梅花运动造型 · 兼顾操控与静谧',
    styleKeys: ['WheelRimStyle_02', 'FrontTireSpec_12', 'RearTireSpec_13'],
  },
  {
    id: 'mi-20',
    name: '20英寸米型轮毂',
    size: '20"',
    tireLabel: '长续航胎',
    desc: 'ACAL10 高亮银米字几何多辐 · 精致豪华视觉张力',
    styleKeys: ['WheelRimStyle_10', 'FrontTireSpec_12', 'RearTireSpec_13'],
  },
  {
    id: 'blade-20',
    name: '20英寸锋刃轮毂',
    size: '20"',
    tireLabel: '运动胎',
    desc: 'ACAL41 熏黑双层锋刃造型 · 匹配高抓地力运动胎',
    styleKeys: ['WheelRimStyle_41', 'WheelRimColor_411', 'FrontTireSpec_02', 'RearTireSpec_03'],
  },
  {
    id: 'forged-plum-21',
    name: '21英寸双层锻造梅花',
    size: '21"',
    tireLabel: '长续航胎',
    desc: 'ACAL42 轻量化双层锻造工艺 · Max 进阶性能之选',
    maxOnly: true,
    styleKeys: ['WheelRimStyle_42', 'FrontTireSpec_40', 'RearTireSpec_42'],
  },
  {
    id: 'sport-black-21',
    name: '21英寸运动轮毂+黑化',
    size: '21"',
    tireLabel: '运动胎',
    desc: 'ACAL03 21" 树杈运动轮毂 · 联动黑化车标与碳纤前后 C 环',
    maxOnly: true,
    includesBlackout: true,
    styleKeys: ['WheelRimStyle_03', 'FrontTireSpec_39', 'RearTireSpec_41'],
  },
]

export interface KitCaliperSpec {
  id: string
  name: string
  hex: string
  styleCode: string
}

export const KIT_CALIPERS: KitCaliperSpec[] = [
  { id: 'silver', name: '原厂金属银', hex: '#9ca3af', styleCode: '00' },
  { id: 'yellow', name: 'Brembo 竞速黄', hex: '#f5b81b', styleCode: '01' },
  { id: 'red', name: '赛道烈焰红', hex: '#dc2626', styleCode: '03' },
  { id: 'green', name: '碳纤荧光绿', hex: '#4ade80', styleCode: '02' },
  { id: 'blue', name: '海湾电光蓝', hex: '#2563eb', styleCode: '04' },
]

export interface KitInteriorSpec {
  id: string
  name: string
  enName: string
  styleCode: string
  swatch: string
}

export const KIT_INTERIORS: KitInteriorSpec[] = [
  {
    id: 'nebula-purple',
    name: '迷雾紫',
    enName: 'Nebula Purple',
    styleCode: '08',
    swatch: '#7b5f82',
  },
  {
    id: 'pottery',
    name: '砂陶米',
    enName: 'Pottery Beige',
    styleCode: '17',
    swatch: '#c4ab92',
  },
  {
    id: 'twilight-red',
    name: '暮光红',
    enName: 'Twilight Red',
    styleCode: '04',
    swatch: '#a6333c',
  },
  {
    id: 'astral-black',
    name: '暗夜黑',
    enName: 'Astral Black',
    styleCode: '26',
    swatch: '#23262d',
  },
]

export interface ResolvedKitConfig {
  grade: GradePresetMeta
  paint: KitPaintSpec
  wheel: KitWheelSpec
  caliper: KitCaliperSpec
  interior: KitInteriorSpec
  styleKeys: string[]
  appearanceId: string
  hasElectricSpoiler: boolean
}

export function getGradePreset(slug: GradeSlug): GradePresetMeta {
  return SU7_GRADES.find((g) => g.slug === slug) ?? SU7_GRADES[2]
}

export function resolveKitConfiguration(state: CarViewerState): ResolvedKitConfig {
  const grade = getGradePreset(state.gradeSlug)
  const paint = KIT_PAINTS.find((p) => p.id === state.paintId) ?? KIT_PAINTS[0]
  const wheel = KIT_WHEELS.find((w) => w.id === state.wheelId) ?? KIT_WHEELS[0]
  const caliper = KIT_CALIPERS.find((c) => c.id === state.caliperId) ?? KIT_CALIPERS[2]
  const interior =
    KIT_INTERIORS.find((t) => t.id === state.interiorThemeId) ?? KIT_INTERIORS[0]

  const blackoutActive = state.packages.sportBlackout || Boolean(wheel.includesBlackout)
  const caliperStyleCode =
    state.caliperStyle === 'brembo' || caliper.id !== 'silver' ? '01' : '00'

  const mirrorCode = state.packages.carbonExterior
    ? '03'
    : state.mirrorFinish === 'body'
      ? '01'
      : '04'

  const styleKeys: string[] = [
    // 1. Grade badge / seat emblem / roof trim
    `AutomotiveType_${grade.automotiveTypeCode}`,
    // 2. Standard zero-gravity + sport seats
    'CopilotZeroGravitySeat_02',
    'DriverZeroGravitySeat_05',
    // 3. Body paint (sets carPaint + sameColor reference)
    `BodyPaintColor_${paint.styleCode}`,
    // 4. Exterior trim, mirrors, logos, C-rings, scuff plate
    blackoutActive ? 'BodyLogoColor_02' : 'BodyLogoColor_01',
    blackoutActive ? 'BodyTrimCRing_02' : 'BodyTrimCRing_01',
    `BodyMirrorMaterial_${mirrorCode}`,
    state.packages.carbonExterior ? 'scuffPlate_02' : 'scuffPlate_01',
    // 5. Wheel rim, front/rear tires, brake caliper geometry + paint
    ...wheel.styleKeys,
    `WheelCliperStyle_${caliperStyleCode}`,
    `WheelCliperColor_${caliper.styleCode}`,
    // 6. Interior theme KTX2 textures + headliner + steering wheel + speakers + rear screen
    `InteriorThemeColor_${interior.styleCode}`,
    state.packages.techComfort ? 'InterriorTrimLevel_08' : 'InterriorTrimLevel_02',
    state.packages.carbonSteering ? 'SteeringWheelMaterial_03' : 'SteeringWheelMaterial_01',
    state.packages.speaker25 ? 'Speaker_05' : 'Speaker_04',
    state.packages.rearScreen
      ? 'CenterConsoleDisplayScreen_01'
      : 'CenterConsoleDisplayScreen_00',
    // 7. Tech comfort package hardware: 56" HUD, auto-dimming mirrors, welcome puddle lamps
    state.packages.techComfort ? 'HeadUpDisplay_01' : 'HeadUpDisplay_00',
    state.packages.techComfort ? 'CarOsrvmEcMirror_01' : 'CarOsrvmEcMirror_00',
    state.packages.techComfort ? 'FloorLamp_01' : 'FloorLamp_00',
    // 8. Electric rear spoiler enablement
    state.packages.electricSpoiler ? 'Spoilers_01' : 'Spoilers_00',
  ]

  const pkgFlags = [
    state.packages.techComfort ? 'HUD' : null,
    state.packages.electricSpoiler ? 'WING' : null,
    state.packages.carbonExterior ? 'CFRP' : null,
    blackoutActive ? 'BLK' : null,
    state.packages.carbonSteering ? 'CSW' : null,
    state.packages.speaker25 ? '25SPK' : null,
    state.packages.rearScreen ? 'RSCR' : null,
  ]
    .filter(Boolean)
    .join('+')

  const appearanceId = `${grade.slug}-${paint.id}-${wheel.id}-${caliper.id}-${interior.id}${pkgFlags ? `-${pkgFlags}` : ''}`

  return {
    grade,
    paint,
    wheel,
    caliper,
    interior,
    styleKeys,
    appearanceId,
    hasElectricSpoiler: state.packages.electricSpoiler,
  }
}
