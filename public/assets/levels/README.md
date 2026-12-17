# GLB 关卡制作协议（LevelLoader）

模拟驾驶支持直接加载外部 `.glb` / `.gltf` 赛道关卡（支持 Draco 与 Meshopt 压缩）。
在游戏内**拖拽 `.glb` 文件到画面**、点击左上角「导入 GLB 关卡」，或在地址后追加 `?level=/assets/levels/sample-loop.glb` 即可试驾。

## 坐标系与单位

- 单位：米（1 unit = 1 m），与小米 SU7 车模（约 4.99m × 1.96m × 1.47m）一致。
- 坐标轴：glTF 标准 Y 轴向上，车头默认朝 +X 方向行驶（生成点节点可通过旋转调整朝向）。
- 导出前建议在 Blender 中应用缩放与旋转（Apply All Transforms），并将道路表面三角化。

## 节点命名规范

通过对象名中的**词元（underscore / hyphen 分隔，大小写不敏感）**自动识别用途：

| 前缀 / 词元 | 作用 | 是否渲染 | 物理 / 玩法行为 |
| --- | --- | --- | --- |
| `ROAD_*` / `ASPHALT_*` / `TRACK_*` | 赛用沥青路面 | 是 | 路面分区 → 沥青（抓地 100%） |
| `CURB_*` | FIA 路肩 | 是 | 高优先级路面分区 → 路肩（抓地 93% + 高频震动） |
| `GRAVEL_*` / `SANDRUNOFF_*` | 砂石缓冲区 | 是 | 路面分区 → 砂石（抓地 50% + 强阻力 + 扬尘） |
| `GRASS_*` / `TURF_*` | 草坪缓冲区 | 是 | 路面分区 → 草坪（抓地 68% + 阻力 + 轻度扬尘） |
| `CONCRETE_*` / `PIT_*` / `APRON_*` | 维修区 / 混凝土 | 是 | 路面分区 → 混凝土（抓地 103%） |
| `COL_*` / `*_col` / `COLLISION_*` | 碰撞网格 | **否（自动隐藏）** | 合并为 Rapier `TrimeshCollider`，1:1 实心碰撞 |
| `SPAWN_*`（如 `SPAWN_p1`） | 出生点 | **否（自动隐藏）** | 节点世界坐标（地面高度）决定发车位置，节点 Y 轴旋转决定车头朝向 |
| `CHECKPOINT_*` / `CP_*` | 预留检查点 | **否（自动隐藏）** | 预留后续圈速赛使用 |
| 其他节点 | 看台、建筑、树木、天空等装饰 | 是 | 仅视觉；无 `COL_*` 时自动退化为可见网格碰撞（上限 9 万三角面） |

> 若关卡中完全没有 `COL_*` 节点，`LevelLoader` 会自动使用可见网格生成碰撞体（上限 90,000 三角面），方便快速原型验证；
> 正式关卡建议单独制作低模 `COL_*` 碰撞网格（如地面、护栏、建筑方块），既快又稳。

## 路面识别原理

带路面前缀的网格会按世界空间三角形投影到 XZ 平面并建立空间哈希网格，车辆按四轮 + 车身 5 点实时采样，
优先级为：`CURB > GRAVEL > CONCRETE > ASPHALT > GRASS`。

## 示例关卡

`sample-loop.glb`（由 `node scripts/create-sample-level.mjs` 生成）演示了完整协议：

- `GRASS_ground`：草坪底板
- `ROAD_sample_oval`：椭圆沥青主回路
- `CURB_inner`：内侧红白路肩
- `GRAVEL_runoff`：东侧砂石缓冲区
- `COL_ground` + `COL_outer_walls`：碰撞地面与外圈护栏
- `SPAWN_p1`：出生点

## 快速验证

1. 启动 `npm run dev`。
2. 在浏览器中把 `.glb` 直接拖到模拟驾驶画面上，或打开 `http://127.0.0.1:5173/?level=/assets/levels/sample-loop.glb`。
3. 车辆会自动落到 `SPAWN_*` 位置，驶上 `GRAVEL_*` 与 `GRASS_*` 时可看到 HUD 路面状态与抓地力变化、扬尘与减速效果。
