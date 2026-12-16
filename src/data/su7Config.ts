export interface PaintOption {
  id: string
  name: string
  enName: string
  hex: string
  metalness: number
  roughness: number
  clearcoat: number
  clearcoatRoughness: number
  badge?: string
}

export interface CaliperOption {
  id: string
  name: string
  hex: string
}

export interface WheelOption {
  id: string
  name: string
  size: string
  desc: string
  rimColor: string
  accentColor: string
  roughness: number
  metalness: number
  aeroDisc: boolean
}

export type CameraPresetId = 'hero' | 'front' | 'rear' | 'side' | 'wheel' | 'cockpit'
export type CockpitMode = 'pano' | 'isolated' | 'full'
export type PanoSeatId = 'passenger' | 'driver' | 'rear'
export type CockpitViewId =
  | 'overview'
  | 'driver'
  | 'copilot'
  | 'rear'
  | 'hud-roof'
  | 'door-audio'

export interface CameraPreset {
  id: CameraPresetId
  label: string
  enLabel: string
  position: [number, number, number]
  target: [number, number, number]
  fov?: number
}

export interface CockpitViewPreset {
  id: CockpitViewId
  label: string
  desc: string
  position: [number, number, number]
  target: [number, number, number]
  fov: number
  showRoof?: boolean
  showDoors?: boolean
}

export interface PanoSeatPreset {
  id: PanoSeatId
  label: string
  yawDeg: number
  pitchDeg: number
  defaultFov: number
  minFov: number
  maxFov: number
}

export const PANO_SEATS: PanoSeatPreset[] = [
  {
    id: 'passenger',
    label: '副驾',
    yawDeg: -42,
    pitchDeg: -11,
    defaultFov: 66,
    minFov: 44,
    maxFov: 78,
  },
  {
    id: 'driver',
    label: '主驾',
    yawDeg: 11,
    pitchDeg: -12,
    defaultFov: 66,
    minFov: 44,
    maxFov: 78,
  },
  {
    id: 'rear',
    label: '后排',
    yawDeg: 0,
    pitchDeg: -8,
    defaultFov: 68,
    minFov: 44,
    maxFov: 80,
  },
]

export type EnvironmentId = 'track-dark' | 'studio-bright' | 'cyber-night' | 'wind-tunnel'

export interface EnvironmentOption {
  id: EnvironmentId
  name: string
  subtitle: string
  bg: string
  accent: string
  isLight: boolean
}

export interface HotspotItem {
  id: string
  title: string
  tag: string
  metric: string
  description: string
  position: [number, number, number]
  cameraPos: [number, number, number]
  cameraTarget: [number, number, number]
}

export interface InteriorThemeOption {
  id: string
  name: string
  seatTint: string
  trimTint: string
  swatch: string
}

export interface AmbientColorOption {
  id: string
  name: string
  hex: string
}

export const INTERIOR_THEMES: InteriorThemeOption[] = [
  {
    id: 'amber',
    name: '琥珀棕 (原厂)',
    seatTint: '#ffffff',
    trimTint: '#ffffff',
    swatch: '#a67b51',
  },
  {
    id: 'twilight',
    name: '暮光红运动',
    seatTint: '#d85c5c',
    trimTint: '#d0d5dd',
    swatch: '#b91c1c',
  },
  {
    id: 'galaxy',
    name: '银河浅灰',
    seatTint: '#cbd5e1',
    trimTint: '#e2e8f0',
    swatch: '#94a3b8',
  },
  {
    id: 'obsidian',
    name: '曜石全黑',
    seatTint: '#52525b',
    trimTint: '#71717a',
    swatch: '#27272a',
  },
]

export const AMBIENT_COLORS: AmbientColorOption[] = [
  { id: 'cyan', name: '冰川青', hex: '#22d3ee' },
  { id: 'orange', name: '熔岩橙', hex: '#f97316' },
  { id: 'purple', name: '霞光紫', hex: '#c084fc' },
  { id: 'ice', name: '极光白', hex: '#e2e8f0' },
]

export const SU7_PAINTS: PaintOption[] = [
  {
    id: 'gulf-blue',
    name: '海湾蓝',
    enName: 'Aqua Blue',
    hex: '#199dc4',
    metalness: 0.48,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    badge: '首发主色',
  },
  {
    id: 'lava-orange',
    name: '熔岩橙',
    enName: 'Lava Orange',
    hex: '#e8521a',
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    badge: '赛道专属',
  },
  {
    id: 'olive-green',
    name: '橄榄绿',
    enName: 'Verdant Green',
    hex: '#4f5d44',
    metalness: 0.55,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  },
  {
    id: 'radiant-purple',
    name: '霞光紫',
    enName: 'Radiant Purple',
    hex: '#7e6a8f',
    metalness: 0.52,
    roughness: 0.22,
    clearcoat: 0.95,
    clearcoatRoughness: 0.09,
  },
  {
    id: 'elegant-gray',
    name: '雅灰',
    enName: 'Elegant Gray',
    hex: '#7e8690',
    metalness: 0.58,
    roughness: 0.24,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  },
  {
    id: 'basalt-gray',
    name: '寒武岩灰',
    enName: 'Basalt Gray',
    hex: '#3b414a',
    metalness: 0.62,
    roughness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  },
  {
    id: 'magenta',
    name: '璀璨洋红',
    enName: 'Brilliant Magenta',
    hex: '#a91952',
    metalness: 0.5,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    badge: '限定',
  },
  {
    id: 'pearl-white',
    name: '珍珠白',
    enName: 'Pearl White',
    hex: '#edf0f5',
    metalness: 0.22,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  },
  {
    id: 'diamond-black',
    name: '钻石黑',
    enName: 'Diamond Black',
    hex: '#14171d',
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  },
]

export const CALIPER_OPTIONS: CaliperOption[] = [
  { id: 'yellow', name: 'Brembo 竞速黄', hex: '#facc15' },
  { id: 'red', name: '赛道烈焰红', hex: '#ef4444' },
  { id: 'cyan', name: '海湾电光蓝', hex: '#06b6d4' },
  { id: 'lime', name: '碳纤荧光绿', hex: '#84cc16' },
  { id: 'stealth', name: '曜石暗夜黑', hex: '#27272a' },
]

export const WHEEL_OPTIONS: WheelOption[] = [
  {
    id: 'stock-plum',
    name: '原厂梅花运动轮毂',
    size: '20"',
    desc: '高光双色切削工艺 · 兼顾空气动力学与刚性',
    rimColor: '#cbd5e1',
    accentColor: '#94a3b8',
    roughness: 0.22,
    metalness: 0.88,
    aeroDisc: false,
  },
  {
    id: 'aero-19',
    name: '低风阻碳纤轮毂',
    size: '19"',
    desc: '碳纤维低风阻导流盖 · 提升续航表现',
    rimColor: '#1f2937',
    accentColor: '#38bdf8',
    roughness: 0.32,
    metalness: 0.72,
    aeroDisc: true,
  },
  {
    id: 'forged-21',
    name: '锻造双五辐曜黑',
    size: '21"',
    desc: '轻量化锻造工艺 · 熏黑哑光运动涂层',
    rimColor: '#27272a',
    accentColor: '#f97316',
    roughness: 0.36,
    metalness: 0.85,
    aeroDisc: false,
  },
  {
    id: 'track-gold',
    name: '赛道锻造香槟金',
    size: '21"',
    desc: '赛道版专属金色锻造漆面 · 极致视觉张力',
    rimColor: '#d4af37',
    accentColor: '#fef08a',
    roughness: 0.24,
    metalness: 0.92,
    aeroDisc: false,
  },
]

// Note: carModel.glb rotated 180deg around Y faces +X (front axle +1.543, rear axle -1.456, up +Y, sides ±Z)
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: '性能全景',
    enLabel: 'HERO 3/4',
    position: [6.45, 2.02, 5.95],
    target: [0.15, 0.48, 0],
    fov: 37,
  },
  {
    id: 'front',
    label: '水滴前脸',
    enLabel: 'FRONT',
    position: [5.2, 1.12, 0.5],
    target: [0.45, 0.52, 0],
    fov: 35,
  },
  {
    id: 'rear',
    label: '光环尾翼',
    enLabel: 'REAR AERO',
    position: [-5.4, 1.62, -2.55],
    target: [-1.05, 0.52, 0],
    fov: 36,
  },
  {
    id: 'side',
    label: '黄金侧颜',
    enLabel: '0.195 CD',
    position: [0.05, 1.02, 6.1],
    target: [0, 0.48, 0],
    fov: 32,
  },
  {
    id: 'wheel',
    label: '卡钳轮毂',
    enLabel: 'BREMBO',
    position: [1.62, 0.5, 2.75],
    target: [1.54, 0.375, 0.84],
    fov: 32,
  },
  {
    id: 'cockpit',
    label: '环绕座舱',
    enLabel: 'COCKPIT',
    position: [-0.46, 1.14, 0.0],
    target: [0.65, 0.88, -0.06],
    fov: 56,
  },
]

export const COCKPIT_VIEWS: CockpitViewPreset[] = [
  {
    id: 'overview',
    label: '座舱全景',
    desc: '独立座舱 360° 剖面总览',
    position: [-1.85, 2.38, 2.1],
    target: [0.08, 0.72, -0.02],
    fov: 38,
  },
  {
    id: 'driver',
    label: '主驾视角',
    desc: '方向盘 · 翻转仪表 · 16.1" 中控屏',
    position: [-0.46, 1.14, 0.0],
    target: [0.65, 0.88, -0.06],
    fov: 56,
  },
  {
    id: 'copilot',
    label: '副驾零重力',
    desc: '副驾零重力座椅与腿托细节',
    position: [0.64, 1.24, -0.52],
    target: [-0.14, 0.72, 0.34],
    fov: 46,
  },
  {
    id: 'rear',
    label: '后排空间',
    desc: '后排座椅 · 中央扶手 · 出风口',
    position: [0.42, 1.56, 0.68],
    target: [-0.96, 0.74, -0.04],
    fov: 46,
  },
  {
    id: 'hud-roof',
    label: 'HUD · 顶棚',
    desc: '56" WHUD · 织物/仿麂皮顶棚 · 天空声道',
    position: [-0.52, 0.96, 0.06],
    target: [0.55, 1.12, -0.22],
    fov: 54,
    showRoof: true,
  },
  {
    id: 'door-audio',
    label: '门板 · 音响',
    desc: '前门内饰缝线与 14/25 扬声器网罩',
    position: [0.16, 0.94, 0.36],
    target: [0.42, 0.74, -0.78],
    fov: 44,
    showDoors: true,
  },
]

export const ENVIRONMENTS: EnvironmentOption[] = [
  {
    id: 'track-dark',
    name: '碳纤赛道棚',
    subtitle: '高对比聚光 · 碳纤反射地面',
    bg: '#07090d',
    accent: '#38bdf8',
    isLight: false,
  },
  {
    id: 'cyber-night',
    name: '赛博夜景',
    subtitle: '霓虹环形光台 · 车灯辉光特效',
    bg: '#04050a',
    accent: '#f97316',
    isLight: false,
  },
  {
    id: 'wind-tunnel',
    name: '风洞实验室',
    subtitle: '0.195 Cd 气动流线实时模拟',
    bg: '#060c14',
    accent: '#22d3ee',
    isLight: false,
  },
  {
    id: 'studio-bright',
    name: '极简白昼棚',
    subtitle: '工业级柔和无影棚光影',
    bg: '#e5e9f0',
    accent: '#0284c7',
    isLight: true,
  },
]

export const SU7_HOTSPOTS: HotspotItem[] = [
  {
    id: 'lidar',
    title: '鹅卵石激光雷达',
    tag: 'XIAOMI PILOT MAX',
    metric: '508 TOPS · 200m 探测',
    description: '车顶一体化集成 128 线激光雷达，搭配双 NVIDIA Orin 芯片与端到端大模型，支持全场景城市 NOA。',
    position: [0.78, 1.44, 0],
    cameraPos: [2.4, 2.05, 2.0],
    cameraTarget: [0.65, 1.18, 0],
  },
  {
    id: 'headlight',
    title: '水滴矩阵自适应大灯',
    tag: 'LIGHTING',
    metric: '4 透镜 · 12 像素矩阵',
    description: '米字型分体式水滴造型，支持 160° 超广角照明与 ADB 智能防眩目，兼具凌厉辨识度与空气动力学导流。',
    position: [2.25, 0.72, 0.74],
    cameraPos: [3.8, 1.05, 1.7],
    cameraTarget: [2.1, 0.65, 0.3],
  },
  {
    id: 'powertrain',
    title: '电动前备箱 & 超级电驱',
    tag: '105L 超大前备箱',
    metric: '673 PS · 2.78s 破百',
    description: '全系标配电动开启前备箱与高效碳化硅电驱平台，Max 版最高转速 21,000 rpm，极速 265 km/h。',
    position: [1.55, 0.95, 0],
    cameraPos: [3.2, 1.65, 2.8],
    cameraTarget: [0.7, 0.72, 0],
  },
  {
    id: 'brakes',
    title: 'Brembo 四活塞固定卡钳',
    tag: 'TRACK BRAKING',
    metric: '33.3m 百公里刹停',
    description: '前 Brembo 四活塞固定卡钳匹配打孔通风盘与低拖滞卡钳，搭配博世 DPB + ESP 10.0 双重制动冗余。',
    position: [1.54, 0.375, 0.88],
    cameraPos: [1.95, 0.5, 2.55],
    cameraTarget: [1.54, 0.375, 0.84],
  },
  {
    id: 'wing',
    title: '电动可调尾翼 & 0.195 Cd',
    tag: 'ACTIVE AERO',
    metric: '最大下压力 130 kg',
    description: '支持 0° / 5° / 12° / 25° 四档角度随速自动调节，与 8 组风道及 17 处风口协同造就全球量产车最低风阻。',
    position: [-2.25, 1.06, 0],
    cameraPos: [-3.9, 1.45, 2.1],
    cameraTarget: [-1.8, 0.8, 0],
  },
  {
    id: 'taillight',
    title: '贯穿式光环尾灯',
    tag: 'HALO TAIL',
    metric: '360 颗 632nm 超红光 LED',
    description: '借鉴土星环设计语言，2.48 米渐进式动效灯带，点亮后极具运动跑车辨识度。',
    position: [-2.38, 0.84, 0.45],
    cameraPos: [-3.95, 1.1, -1.55],
    cameraTarget: [-2.1, 0.75, 0],
  },
]
