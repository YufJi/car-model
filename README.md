# Xiaomi SU7 3D Studio（个人学习项目）

基于 React、TypeScript、Three.js（React Three Fiber / Drei / Postprocessing）构建的 3D 汽车展厅与参数化选配技术学习项目，用于实践 Draco 压缩 glTF/GLB 解析、Basis Universal（KTX2）贴图解码、HDR 棚拍环境光照、PBR 清漆车漆材质校准以及多通道原生骨骼动画驱动。

---

## 免责声明（Disclaimer）

> **请在使用、浏览或参考本项目前仔细阅读以下声明：**

1. **仅限个人学习与技术研究**：本项目纯粹为个人前端 3D 渲染与 WebGL 交互技术学习、研究和实验用途而开发，**严禁用于任何商业用途、盈利活动、广告宣传或二次分发**。
2. **非官方声明**：本项目与小米集团（Xiaomi Corporation）、小米汽车（Xiaomi EV）及其关联公司**不存在任何官方合作、授权、背书或从属关系**，亦不代表任何官方产品展示或配置承诺。
3. **知识产权归属**：本项目所涉及的车型名称、品牌标识（如 Xiaomi、MI、SU7、Brembo 等）、车身工业设计、3D 模型几何、贴图、环境光照及配置参数等一切相关商标、著作权与知识产权均归其各自合法权利人所有。本项目不包含任何商品价格展示、售卖或商业交易功能。
4. **模型效果与数据准确性**：页面展示的车身漆面、材质光影、内饰配色、选装组合及性能参数均为前端 WebGL 实时渲染模拟效果，仅用于技术演示，不保证与实车或官方信息完全一致，请一切以官方渠道发布为准。
5. **风险与侵权处理**：使用或修改本项目代码所产生的任何直接或间接风险均由使用者自行承担。如权利人认为本项目中存在任何涉嫌侵犯合法权益的资源或内容，请及时联系项目维护者，我们将在核实后第一时间予以删除或下架处理。

---

## 功能特性

- **多车型版本切换**：支持 `SU7` / `SU7 Pro` / `SU7 Max` 三档预设切换，联动车身尾标、座椅标识与性能仪表参数。
- **车身车漆与表面工艺**：8 款官方配色（卡布里蓝、赤霞红、雅灰、靛石绿、流金粉、珍珠白、霞光紫、曜石黑），叠加金属亮漆、哑光缎面、全碳纤维涂装切换。
- **6 套真实 3D 轮毂与制动系统**：19" 钻石、20" 梅花、20" 米型、20" 锋刃、21" 双层锻造梅花、21" 运动轮毂+黑化套装，支持标准 / Brembo 四活塞卡钳与 5 色卡钳切换，四轮与通风刹车盘动态同步滚动而卡钳保持静止。
- **4K 360° 全景座舱 + 独立 3D 解剖精模**：默认“环绕座舱”采用 12 张 4096×2048 官方 4K 360° 全景图（4 套内饰主题：迷雾紫 / 砂陶米 / 暮光红 / 暗夜黑 × 3 个座位视角：副驾 / 主驾 / 后排），具备沉浸式展厅界面与受控 FOV 缩放（44°–80°）；同时支持一键切换至 16 套独立座舱 3D GLB 精模（6 组细节机位 + 顶棚剖切 / 门板隐藏解剖）及整车内实景模式。
- **7 轴原生骨骼动画与操控**：无框四门开合、电动前备箱（`bonnet`）、电动后备箱（`trunk`）、原生电动尾翼（`empennage` 0° / 12° / 25° 随速升降）、车灯/急刹高亮、空气悬架高度、动态车轮行驶模拟、座舱透视与线框模式。
- **多棚拍环境与自定义模型预览**：内置碳纤赛道棚、赛博夜景、风洞实验室、极简白昼棚 4 种场景（接入官方 `studio.hdr` 环境反射），支持拖拽导入本地 `.glb` / `.gltf` 模型与棚拍截图导出。

## 技术栈

- **框架**：React 18 + TypeScript 5 + Vite 6 + Tailwind CSS 4
- **3D 引擎**：Three.js (`0.169`) + `@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing`
- **资产解码**：`DRACOLoader`（`/public/draco/`）+ `KTX2Loader`（`/public/basis/`）+ `RGBELoader`

## 目录结构

```text
car-model/
├── public/
│   ├── basis/                  # Basis Universal (KTX2) WASM 解码器
│   ├── draco/                  # Draco 几何解码器
│   ├── data/su7-kit-data.json  # 车型选项、样式动作、网格映射与材质定义包
│   └── models/
│       ├── su7-kit/            # 整车母体 carModel.glb 及外部 KTX2 / HDR / WebP 贴图
│       ├── su7-interior/       # 16 套独立座舱 GLB 精模及 manifest.json
│       └── su7-pano/           # 12 张 4096×2048 4K 360° 座舱全景 WebP 贴图
├── src/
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
│   ├── types/car.ts            # 应用交互状态定义
│   └── utils/carbonTexture.ts  # 程序化碳纤维纹理生成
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
