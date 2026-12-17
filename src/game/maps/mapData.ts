import type { GameMapId, WeatherMood } from '../types'
import { GP_TRACK_MINIMAP_POINTS } from '../trackData'

export interface MapLandmark {
  x: number
  z: number
  label: string
  color: string
}

export interface MapRoadSegment {
  points: Array<[number, number]>
  width: number
  closed?: boolean
  color?: string
}

export interface GameMapMeta {
  id: GameMapId
  name: string
  subtitle: string
  recommendedMood: WeatherMood
  spawnPosition: [number, number, number]
  spawnRotationY: number
  minimapRange: number
  roads: MapRoadSegment[]
  landmarks: MapLandmark[]
}

function makeOvalPoints(rx: number, rz: number, cx = 0, cz = 0, segs = 48): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz])
  }
  return pts
}

export const GAME_MAPS: GameMapMeta[] = [
  {
    id: 'proving-ground',
    name: 'GP 性能测试场',
    subtitle: '1.08km 起伏 GP 回路 · S 弯 / 发卡弯 · 砂石缓冲 · 维修区 P 房',
    recommendedMood: 'day',
    spawnPosition: [-160, 0.72, 0],
    spawnRotationY: 0,
    minimapRange: 270,
    roads: [
      { points: GP_TRACK_MINIMAP_POINTS, width: 18, closed: true, color: '#64748b' },
      { points: [[-140, 19.5], [120, 19.5]], width: 10, color: '#94a3b8' },
      { points: makeOvalPoints(36, 36, -68, -68, 32), width: 8, closed: true, color: '#f97316' },
      { points: [[-65, 72], [125, 72]], width: 14, color: '#38bdf8' },
    ],
    landmarks: [
      { x: -160, z: 0, label: 'P1 发车格', color: '#22d3ee' },
      { x: -10, z: 34, label: '维修区 P 房', color: '#e2e8f0' },
      { x: 110, z: 116, label: '高速 S 弯', color: '#f97316' },
      { x: -217, z: 90, label: '西端发卡弯', color: '#ef4444' },
      { x: -68, z: -68, label: '漂移广场', color: '#f97316' },
      { x: 30, z: 72, label: '锥桶绕桩', color: '#facc15' },
      { x: 98, z: -74, label: '飞跃坡道', color: '#38bdf8' },
    ],
  },
  {
    id: 'coastal-highway',
    name: '蔚蓝海滨跨海公路',
    subtitle: '海天一色跨海大桥 · 山崖隧道 · 海岸高速巡航',
    recommendedMood: 'sunset',
    spawnPosition: [-210, 0.72, 5],
    spawnRotationY: 0,
    minimapRange: 300,
    roads: [
      { points: [[-260, 0], [260, 0]], width: 22, color: '#64748b' },
      {
        points: [
          [260, 0],
          [275, -45],
          [240, -110],
          [0, -125],
          [-240, -110],
          [-275, -45],
          [-260, 0],
        ],
        width: 18,
        color: '#475569',
      },
    ],
    landmarks: [
      { x: 0, z: 0, label: '跨海斜拉桥', color: '#38bdf8' },
      { x: 0, z: -125, label: '海崖隧道', color: '#fb923c' },
      { x: -245, z: 0, label: '海湾广场', color: '#22d3ee' },
      { x: 245, z: 0, label: '东岸观景台', color: '#facc15' },
    ],
  },
  {
    id: 'cyber-city',
    name: '赛博霓虹都市高架',
    subtitle: '霓虹高楼群 · 多车道湿滑高架 · 激光龙门光道',
    recommendedMood: 'night',
    spawnPosition: [-170, 0.72, 6],
    spawnRotationY: 0,
    minimapRange: 250,
    roads: [
      {
        points: [
          [-190, 0],
          [190, 0],
          [215, 35],
          [190, 125],
          [-190, 125],
          [-215, 35],
        ],
        width: 22,
        closed: true,
        color: '#22d3ee',
      },
      { points: [[0, -120], [0, 155]], width: 20, color: '#f97316' },
      {
        points: [
          [-190, 0],
          [-215, -60],
          [-160, -120],
          [160, -120],
          [215, -60],
          [190, 0],
        ],
        width: 18,
        color: '#a855f7',
      },
    ],
    landmarks: [
      { x: 0, z: 0, label: '霓虹十字核心', color: '#22d3ee' },
      { x: 0, z: 125, label: '光幕隧道', color: '#f97316' },
      { x: 0, z: -120, label: '天际线漂移区', color: '#c084fc' },
    ],
  },
]

export function getMapMeta(id: GameMapId): GameMapMeta {
  return GAME_MAPS.find((m) => m.id === id) ?? GAME_MAPS[0]
}
