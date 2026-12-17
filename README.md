# Xiaomi SU7 3D Studio & 模拟驾驶（个人学习项目）

基于 React、TypeScript、Three.js（React Three Fiber / Drei / Postprocessing）与 Rapier 3D 物理引擎构建的 3D 汽车模拟驾驶与静态性能展厅技术学习项目，用于实践 Draco/Meshopt glTF/GLB 解析、Basis Universal（KTX2）贴图解码、Raycast 四轮悬架物理仿真、Web Audio 程序化电驱声浪合成以及多通道原生骨骼动画驱动。

---

## 免责声明（Disclaimer）

> **请在使用、浏览或参考本项目前仔细阅读以下声明：**

1. **仅限个人学习与技术研究**：本项目纯粹为个人前端 3D 渲染与 WebGL 交互技术学习、研究和实验用途而开发，**严禁用于任何商业用途、盈利活动、广告宣传或二次分发**。
2. **非官方声明**：本项目与小米集团（Xiaomi Corporation）、小米汽车（Xiaomi EV）及其关联公司**不存在任何官方合作、授权、背书或从属关系**，亦不代表任何官方产品展示或配置承诺。
3. **知识产权归属**：本项目所涉及的车型名称、品牌标识（如 Xiaomi、MI、SU7、Brembo 等）、车身工业设计、3D 模型几何、贴图、环境光照及配置参数等一切相关商标、著作权与知识产权均归其各自合法权利人所有。本项目不包含任何商品价格展示、售卖或商业交易功能。
4. **模型效果与数据准确性**：页面展示的车身漆面、材质光影、内饰配色、选装组合及性能参数均为前端 WebGL 实时渲染模拟效果，仅用于技术演示，不保证与实车或官方信息完全一致，请一切以官方渠道发布为准。
5. **风险与侵权处理**：使用或修改本项目代码所产生的任何直接或间接风险均由使用者自行承担。如权利人认为本项目中存在任何涉嫌侵犯合法权益的资源或内容，请及时联系项目维护者，我们将在核实后第一时间予以删除或下架处理。

---

## 界面预览

> 以下截图与演示视频均来自本项目本地实际运行画面。

| 静态 3D 展厅 · 性能全景 | 静态 3D 展厅 · 黄金侧颜 |
| :---: | :---: |
| ![静态 3D 展厅性能全景](./docs/media/showroom-hero.jpg) | ![静态 3D 展厅黄金侧颜](./docs/media/showroom-side.jpg) |
| **静态 3D 展厅 · 光环尾翼** | **4K 环绕座舱** |
| ![静态 3D 展厅光环尾翼](./docs/media/showroom-rear.jpg) | ![4K 环绕座舱](./docs/media/showroom-cockpit.jpg) |
| **模拟驾驶 · 追尾视角** | **模拟驾驶 · 座舱视角** |
| ![模拟驾驶追尾视角](./docs/media/driving-chase.jpg) | ![模拟驾驶座舱视角](./docs/media/driving-cockpit.jpg) |

### 模拟驾驶演示

[![点击观看模拟驾驶演示视频](./docs/media/driving-demo-poster.jpg)](./docs/media/driving-demo.mp4)

![模拟驾驶演示动图](./docs/media/driving-demo.gif)

[▶ 点击观看 MP4 原视频（1280×720，约 6.5 秒）](./docs/media/driving-demo.mp4)

---

## 功能特性

### 模拟驾驶模式（展厅一键进入）
- **Rapier 3D 四轮 Raycast 物理与 SU7 电驱特性**：真实独立四轮悬架行程、前轮随速转向、四驱扭矩分配、舒适 / 运动 / Sport+ 三档驾驶模式、`Shift` Boost 瞬时加速与充能、滑行/刹车动能回收、随速升降电动尾翼与真实下压力，以及 `Space` 手刹漂移。
- **3 张主题开放地图 × 3 种天气时段**：GP 性能测试场（1.08km 起伏 GP 回路、372m 发车直道、高速 S 弯、4m 高程起伏、双顶点西端发卡弯、漂移广场、绕桩锥桶与飞跃坡道）、蔚蓝海滨跨海公路（跨海斜拉桥、海湾山崖与山体隧道）、赛博霓虹都市高架（湿滑夜路、霓虹摩天楼群与高架龙门光道），支持一键切换晴空正午、黄金日落与霓虹雨夜。
  - GP 性能测试场集成 **Poly Haven（CC0 公共领域授权）** 实拍 1K PBR 赛道材质（`asphalt_track`、`asphalt_pit_lane`、`grass_ground`、`bicolour_gravel`、`concrete_floor_02`）与扫描 3D 赛道模型（`concrete_road_barrier_02` 混凝土防撞墙、`old_tyre` FIA 防撞轮胎墙、`street_lamp_02` 维修区壁灯），纯数据层 `trackData.ts` 与 Three.js 几何层 `trackSpline.ts` 解耦，自动生成路面 Trimesh 碰撞、3D 倾斜路肩、FIA 红白路肩、弯道外侧砂石缓冲区、白线、防撞墩与发卡弯轮胎墙。
- **真实路面物理分区与反馈**：车辆按四轮 + 车身 5 点实时识别 **赛用沥青 / FIA 路肩 / 砂石缓冲区 / 草坪缓冲区 / 维修区混凝土**，分别驱动抓地力（100% / 93% / 50% / 68% / 103%）、引擎牵引、滚动阻力、侧向阻尼、路肩高频震动与悬架抖动、碎石/草坪扬尘粒子以及专属路面接触声浪；HUD 实时显示当前路面与抓地力百分比。
- **标准化 GLB 关卡加载协议（LevelLoader）**：支持将外部 `.glb` / `.gltf` 赛道直接拖入游戏画面（或点击左上角「导入 GLB 关卡」/ `?level=...`）试驾；按对象名前缀自动识别 `ROAD_* / CURB_* / GRAVEL_* / GRASS_* / CONCRETE_*` 路面、`COL_*` 实心 Trimesh 碰撞、`SPAWN_*` 出生点，详见 `public/assets/levels/README.md`，内置 `sample-loop.glb` 示例关卡。
- **资产减面管线、画质档位与引擎性能监视器**：`npm run optimize:assets` 使用 `@gltf-transform` + Meshopt 自动减面/压缩赛道模型（防撞墩 -96%、轮胎 -86%、壁灯 -93%）；按 `F3` 或点击左上角 FPS 徽章可展开引擎性能监视器（FPS 曲线、帧耗时、Rapier 物理耗时、Draw Calls、Triangles、几何/贴图数、`SIM WORKER` / `SIM MAIN` 仿真线程状态）并切换「流畅 / 均衡 / 极致」三档画质（DPR、阴影分辨率、Bloom、植被密度与雨滴数量）。
- **GP 三圈竞速、分段计时与幽灵车**：GP 性能测试场内置 3 圈计时赛，跨过起跑线自动开始计时，实时记录 S1 / S2 / S3 分段成绩与个人最佳分段；驶入砂石/草坪或切弯抄近道会判定本圈无效；有效最快圈以 20Hz 录制并持久化至 `localStorage`，之后以全息青蓝色低模 SU7 幽灵车同场回放，可在顶部计时条一键开关（幽灵 ON/OFF），完赛后展示总用时与最快圈。
- **6 辆 AI 赛车编队与实时排名**：6 辆不同涂装的程序化低模 SU7（约 400 面/辆）按 GP 赛车线与曲率速度曲线自动驾驶，具备入弯刹车、出弯加速、发车格保持/并入赛车线、前车避让与超车逻辑，并带运动学碰撞体；右上角实时显示 7 车排名与差距，可与 AI 同场竞速（按 `R` 重置发车格）。
- **纯 TypeScript 引擎内核 + Web Worker 仿真线程（`src/engine/`）**：`GameWorld` 统一驱动固定时间步（1/60s）、圈速/分段/幽灵车与 AI 编队仿真；`WorkerGameWorld` 通过 `sim.worker.ts` 将仿真迁移到独立 Web Worker，主线程专注 Rapier 物理与渲染，并以 60Hz 快照插值实现 120Hz 平滑渲染；当浏览器不支持 Worker 或 Worker 异常时自动回退到主线程本地 `GameWorld`，不中断驾驶。
- **生产分包与按需加载**：`vite.config.ts` 通过 `manualChunks` 将 React、Three.js、R3F、Postprocessing 与 Rapier 独立拆包；静态展厅 `ShowroomExperience` 作为默认入口立即加载，驾驶模拟器 `DrivingSimulator`（含懒加载物理阶段 `DrivingStage`）按需加载，2.08 MB 的 Rapier 仅在进入驾驶时下载，展厅模式完全不加载。
- **自由巡航 + 性能测速与漂移计分**：内置 0–100 km/h、0–200 km/h 弹射计时、100–0 m 刹停测距、实时侧滑角/连漂计分（成绩自动持久化至 `localStorage`），以及可撞飞物理锥桶和可飞跃 3D 坡道。
- **4 视角切换与 87 万面渲染优化**：支持第三人称追尾（动态速度 FOV）、引擎盖、第一人称座舱与电影侧追 4 套视角；全视角保留完整 3D 内饰（座椅/方向盘/中控大屏）。驾驶模式使用单网格低模阴影代理替代高模阴影通道，AI 车队静态件合并与轮毂 / 轮胎实例化，GP 赛道的围栏、灯塔、车库、看台与龙门架全部实例化并合并碰撞体；F3 实测追尾视角由约 900 Draw Calls / 1.77M 三角形降至约 500 / 1.20M，最高画质下可达 120 FPS。
- **程序化电驱声浪与完整 HUD**：Web Audio API 实时合成双电机高频声浪、漂移胎响、风噪、砂石/草坪/路肩接触噪声与碰撞反馈；配备实时 2D 雷达小地图、路面与抓地力状态条、电驱输出/动能回收/Boost 能量条、2D 实时 G 值球与实时车库改装抽屉（与静态展厅共享选配状态）。
- **键盘快捷键**：`W/A/S/D` 驾驶、`↑/↓/←/→` 方向键自由视角（松开自动回正）、`Space` 手刹漂移、`Shift` Boost 加速、`C` 切换视角、`M` 切换驾驶模式、`T` 切换天气时段、`L` 开关大灯、`V` 静音、`R` 重置车辆、`G` 车库改装（含双腔空气悬架升降）、`H` 快捷键说明、`F3` 性能监视器与画质档位。

### 静态 3D 性能展厅（默认入口）
- **多车型版本切换**：支持 `SU7` / `SU7 Pro` / `SU7 Max` 三档预设切换，联动车身尾标、座椅标识与性能仪表参数。
- **车身车漆与表面工艺**：8 款官方配色（卡布里蓝、赤霞红、雅灰、靛石绿、流金粉、珍珠白、霞光紫、曜石黑），叠加金属亮漆、哑光缎面、全碳纤维涂装切换。
- **6 套真实 3D 轮毂与制动系统**：19" 钻石、20" 梅花、20" 米型、20" 锋刃、21" 双层锻造梅花、21" 运动轮毂+黑化套装，支持标准 / Brembo 四活塞卡钳与 5 色卡钳切换，四轮与通风刹车盘动态同步滚动而卡钳保持静止。
- **4K 360° 全景座舱 + 独立 3D 解剖精模**：默认“环绕座舱”采用 12 张 4096×2048 官方 4K 360° 全景图（4 套内饰主题：迷雾紫 / 砂陶米 / 暮光红 / 暗夜黑 × 3 个座位视角：副驾 / 主驾 / 后排），具备沉浸式展厅界面与受控 FOV 缩放（44°–80°）；同时支持一键切换至 16 套独立座舱 3D GLB 精模（6 组细节机位 + 顶棚剖切 / 门板隐藏解剖）及整车内实景模式。
- **7 轴原生骨骼动画与操控**：无框四门开合、电动前备箱（`bonnet`）、电动后备箱（`trunk`）、原生电动尾翼（`empennage` 0° / 12° / 25° 随速升降）、车灯/急刹高亮、空气悬架高度、动态车轮行驶模拟、座舱透视与线框模式。
- **多棚拍环境与自定义模型预览**：内置碳纤赛道棚、赛博夜景、风洞实验室、极简白昼棚 4 种场景（接入官方 `studio.hdr` 环境反射），支持拖拽导入本地 `.glb` / `.gltf` 模型与棚拍截图导出。

## 技术栈

- **框架**：React 18 + TypeScript 5 + Vite 6 + Tailwind CSS 4
- **3D 引擎**：Three.js (`0.169`) + `@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing`
- **物理引擎**：`@react-three/rapier`（Rapier 3D `DynamicRayCastVehicleController`）
- **资产解码**：`DRACOLoader`（`/public/draco/`）+ `KTX2Loader`（`/public/basis/`）+ `RGBELoader`

## 构建与分包

- **生产构建产物**：主入口 `index` 约 117 kB（gzip 34 kB），原单包 3.70 MB（gzip 1.24 MB）；首屏静态依赖（入口 + React / Three / R3F / Postprocessing）合计约 1.45 MB（gzip 414 kB）。
- **驾驶按需加载**：`DrivingSimulator`（约 99 kB）与 `DrivingStage`（约 77 kB）承载 HUD、环境、Rapier 物理、地图、车辆与 AI，点击「模拟试驾」后加载并显示独立加载提示，其中 `vendor-rapier` 约 2.08 MB（gzip 769 kB）独立缓存。
- **默认静态展厅**：`ShowroomExperience` 作为默认入口随 `index` 直接加载，不下载 `DrivingSimulator`、`DrivingStage` 与 `vendor-rapier`。
- **仿真 Worker**：`sim.worker` 约 18 kB，仅包含纯 TS 引擎与赛道数据，不包含 Three.js。

## 目录结构

```text
car-model/
├── docs/media/                 # README 展示截图、模拟驾驶 MP4 视频与 GIF 动图
├── public/
│   ├── basis/                  # Basis Universal (KTX2) WASM 解码器
│   ├── draco/                  # Draco 几何解码器
│   ├── data/su7-kit-data.json  # 车型选项、样式动作、网格映射与材质定义包
│   ├── assets/
│   │   ├── circuit/            # Poly Haven CC0 实拍赛道 PBR 贴图与优化后 GLB 道具
│   │   └── levels/             # sample-loop.glb 示例关卡与 GLB 关卡制作协议 README
│   └── models/
│       ├── su7-kit/            # 整车母体 carModel.glb 及外部 KTX2 / HDR / WebP 贴图
│       ├── su7-interior/       # 16 套独立座舱 GLB 精模及 manifest.json
│       └── su7-pano/           # 12 张 4096×2048 4K 360° 座舱全景 WebP 贴图
├── src/
│   ├── App.tsx                 # 应用壳：模式切换与共享车辆配置状态
│   ├── ShowroomExperience.tsx  # 静态 3D 展厅（默认入口）
│   ├── kit/
│   │   ├── types.ts            # 选配数据包与规则类型定义
│   │   ├── configEngine.ts     # 车型预设、选配规则解析与外观签名
│   │   ├── materialFactory.ts  # KTX2/WebP 贴图加载与 PBR 材质校准工厂
│   │   └── assembler.ts        # 母体节点绑定、四轮克隆装配、样式执行与原生动画驱动
│   ├── components/
│   │   ├── SU7Model.tsx        # 3D 车模渲染、帧动画与自定义 GLB 加载
│   │   ├── SU7PanoramaViewer.tsx # 4K 360° 球面全景座舱渲染与受控 FOV 缩放
│   │   ├── SU7InteriorModel.tsx # 16 套独立座舱 GLB 按需加载缓存与顶棚/门板解剖视图
│   │   ├── ShowroomStage.tsx   # 4 套棚拍环境、HDR 反射、风洞流线与后处理 Bloom
│   │   ├── CameraRig.tsx       # 平滑相机预设与热点聚焦控制
│   │   └── PerformanceHud.tsx  # 选配工作台、版本切换与性能仪表 HUD
│   ├── data/su7Config.ts       # 相机预设、棚拍环境与车身技术热点坐标
│   ├── game/                   # SU7 3D 模拟驾驶（DrivingSimulator HUD/环境、DrivingStage 懒加载物理场景、trackData 纯赛道数据 / trackSpline 几何、路面物理、GLB 关卡加载、声浪）
│   ├── engine/                 # 纯 TS 引擎内核（GameWorld、RaceDirector、AiRaceField、WorkerGameWorld、sim.worker 与通信协议）
│   ├── types/car.ts            # 应用交互状态定义
│   └── utils/carbonTexture.ts  # 程序化碳纤维纹理生成
├── scripts/
│   ├── optimize-circuit-assets.mjs  # gltf-transform + Meshopt 赛道资产减面/压缩管线
│   └── create-sample-level.mjs      # 生成符合 LevelLoader 协议的示例 GLB 关卡
└── README.md
```

## 本地运行

环境要求：Node.js 20+

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 类型检查并构建生产包
npm run build

# 本地预览构建产物
npm run preview
```
