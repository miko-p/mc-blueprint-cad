# 更新日志与开发历程 (CHANGELOG)

本文档完整记录 **MC-BluePrint CAD** 从零搭建到 `v1.4.0` 的核心开发流程、架构演进与每个版本的功能交付。

---

## 开发历程总览

```mermaid
flowchart LR
    V10["v1.0.0\nCAD+PS图层+SolidWorks基准面\n全量原版方块双引擎"]
    V11["v1.1.0 - v1.1.1\nAI MCP Server 实时联动\nMC 26.3 单Region导出兼容"]
    V12["v1.2.0\n真人建筑风格DNA学习\n3D框选魔棒Gizmo与夜景发光"]
    V13["v1.3.0\nCIELAB同色材质随机化\n零盲区框选/阵列/镜像/生成器/海报"]
    V131["v1.3.1\nBlender/Figma极简界面重构\n侧边栏折叠与F1专注画布"]
    V140["v1.4.0\n统一混合图层 & SolidWorks全套\nCommandManager Ribbon与屋顶弧线"]

    V10 --> V11 --> V12 --> V13 --> V131 --> V140
```

---

## [1.4.0] - 2026-12-09 — 统一混合图层与 SolidWorks 全套工程套件

围绕“取消图层类型分裂、补齐 SolidWorks 工业建模与中式屋顶弧线能力”进行底层与界面全面升级：
- **统一混合图层架构**（[parametric.ts](src/core/parametric.ts)、[voxelEngine.ts](src/core/voxelEngine.ts)、[editorStore.ts](src/store/editorStore.ts)）：
  - 彻底取消「体素层 / 参数层」二元分裂，合并为单一混合图层；每层同时支持直接手绘/导入体素、手绘擦除覆盖（`ERASE_MARKER`）与实时 SolidWorks 特征树，并支持一键「烘培特征到体素 (Bake)」；旧版 `.mcbcad` 工程无缝向下兼容。
- **SolidWorks 顶部 CommandManager Ribbon & 4 页签属性栏**（[CommandRibbon.tsx](src/components/CommandRibbon.tsx)、[FeaturePropertyPanel.tsx](src/components/FeaturePropertyPanel.tsx)、[RightPanel.tsx](src/components/RightPanel.tsx)）：
  - 顶部新增可折叠 5 分页 Ribbon 命令区（`草图` / `特征` / `曲面屋顶` / `修饰与阵列` / `评估与视图`）；右侧栏精简为 `方块 | 特征 | 组件 | 底图` 4 页签。
- **2D 草图与 SolidWorks 3D 建模特征全套**：
  - **2D 草图扩展**（[sketchAlgorithms.ts](src/core/sketchAlgorithms.ts)、[Viewport2D.tsx](src/components/Viewport2D.tsx)）：新增椭圆、多边形（3–16 边）、拱门（半圆/哥特尖拱/平缓弧拱）、二次贝塞尔弧，支持开启「参数特征模式」直绘。
  - **生成式 3D 特征**：拔模斜拉伸（`extrude` + `draftPerStep`）、旋转凸台/切除（`revolve` / `revolve_cut`）、放样过渡（`loft`）、路径扫描（`sweep`）与全能 **屋顶弧线（`roof_curve`）**（支持四角攒尖/庑殿/双坡/单坡，内置中式举折凹弧、悬链线、抛物线、穹顶、洋葱顶、自定义贝塞尔 + 四角飞檐起翘与实时 SVG 截面预览）。
  - **整层修饰特征（同时作用于手绘体素与参数特征）**：抽壳（`shell`）、倒角/倒圆角（`chamfer_fillet`）、实时镜像/4象限旋转对称（`mirror`/`radial4`，自动旋转楼梯与原木朝向）、3D 特征阵列（`pattern`）。
- **3D 剖面视图与工程测距尺**（[Viewport3D.tsx](src/components/Viewport3D.tsx)）：支持 X/Y/Z 三轴实时剖面（含半透明剖切面与反向切换）及 3D 测距尺（实时显示 `ΔX/ΔY/ΔZ`、包围盒尺寸、直线距离与仰角）。
- **MCP Server v1.4.0**（[mcpExecutor.ts](src/core/mcpExecutor.ts)、[mcp-server/index.mjs](mcp-server/index.mjs)）：扩展至 **25 个工具**，全面同步新 SolidWorks 参数并新增 `bake_layer_features`。

---

## [1.3.1] - 2026-12-07 — Blender/Figma 风格极简界面重构

围绕“专业 CAD 画布最大化、减少视觉压迫”进行全界面瘦身：
- **顶部工具栏收拢**（[Toolbar.tsx](src/components/Toolbar.tsx)）：将 25 个平铺按钮精简为约 9 个分组入口——`文件 ▾`、`工程名`、`撤回/重做`、`双视口/2D/3D`、`渲染风格 ▾`、`工具箱 ▾`、`AI ▾`、`材质包`、`导出蓝图`，并新增左右边栏独立折叠开关。
- **3D 视口极简悬浮布局**（[Viewport3D.tsx](src/components/Viewport3D.tsx)）：
  - 8 个 3D 编辑模式转为左边缘 **Blender 风格竖排图标条**（鼠标悬停显示中文说明）；
  - 右上角视角预设、昼夜光照与 3D 镜像对称整合为 `对称 ▾` 与 `☀️ 视角 ▾` 两枚玻璃态胶囊；
  - 底部 3D 选区操作栏从 17 个散落按钮瘦身为 6 项单行胶囊（尺寸徽章、`微调`、`随机`、`阵列`、`变换 ▾`、`更多 ▾`、删除与关闭）。
- **侧边栏瘦身与 `F1` 专注模式**（[LeftSidebar.tsx](src/components/LeftSidebar.tsx)、[RightPanel.tsx](src/components/RightPanel.tsx)、[App.tsx](src/App.tsx)）：
  - 左右边栏更紧凑，按 `F1` 可一键进入/退出全屏专注画布模式；
  - 纯 3D 视图下自动隐藏 2D 专属草图工具栏，双视口/2D 下把拉伸/空心/镜像/洋葱皮参数收拢至可展开抽屉，移除底部冗余迷你 BOM，将 75%+ 垂直空间完整留给方块库与组件库。

---

## [1.3.0] - 2026-12-07 — 同色系材质随机化、零盲区 3D 框选与全能建筑工具链

针对大型与写实建筑建造中的核心痛点，新增 7 大桌面端功能并同步扩展 AI MCP 至 24 个工具：
- **同色系墙体/平面材质随机化引擎**（[surfaceRandomizer.ts](src/core/surfaceRandomizer.ts)、[RandomizeSurfaceModal.tsx](src/components/RandomizeSurfaceModal.tsx)）：
  - 基于 CIELAB 感知色差（ΔE76）+ MC 建材风化色系家族自动匹配同色系替换方案，严格限定几何形状（实块/楼梯/半砖/石墙互不混型）并保留 `facing`/`half`/`type` 等 BlockState 属性；
  - 支持 **3D 团簇风化 (`cluster`)**、**均匀微粒噪点 (`uniform`)** 与 **底深顶浅高度渐变 (`gradient_y`)** 三种纹理分布算法。
- **3D 框选彻底重构 & 3D 面选墙体魔棒**（[Viewport3D.tsx](src/components/Viewport3D.tsx)）：
  - 新增 **面选墙体 (`select_plane`)**：点击任意墙面或地面，沿点击面法线 4 邻域洪水填充选中整面同材质平面；
  - **零盲区框选**：未命中实体方块时自动回退至起点 `Y` 平面或当前激活基准面求交，解决柱间空隙与挑檐空气点选失效问题；
  - **两点跨视角框选**：轻点定起点 A 后可自由右键旋转视角到背面高处再点终点 B；
  - **6 面伸缩手柄与微调抽屉**：选区 6 面中心带可拖拽色标手柄，底部支持精确坐标输入与一键「贴合方块 (Trim)」。
- **选区阵列复制器**（[ArrayModal.tsx](src/components/ArrayModal.tsx)）：支持 X/Y/Z 线性阵列与 360° 环形阵列（自动旋转 90° 象限朝向）。
- **3D 建筑体检可视化面板**（[HealthInspectorModal.tsx](src/components/HealthInspectorModal.tsx)）：点击浮空区块或兼容问题可一键在 3D 视口以红框高亮并自动聚焦镜头，支持一键全局修复 `minecraft:chain`。
- **3D 实时镜像对称建模**（[editorStore.ts](src/store/editorStore.ts)）：支持 X / Z / 四象限镜像对称平面预览与自动翻转镜像侧楼梯/门/原木朝向。
- **参数化建筑构件生成器**（[structureGenerators.ts](src/core/structureGenerators.ts)、[StructureGeneratorModal.tsx](src/components/StructureGeneratorModal.tsx)）：支持人字/歇山/攒尖/洋葱屋顶、半圆/哥特/飞扶壁拱门、螺旋楼梯以及阔叶/针叶/垂枝树木一键生成。
- **高清工程海报 & 分层施工图册导出**（[posterExporter.ts](src/core/posterExporter.ts)、[PosterExportModal.tsx](src/components/PosterExportModal.tsx)）：支持导出 1920×1200 四视图工程海报 `.png` 与可打印逐层 SVG 施工图册 `.html`。
- **MCP Server v1.3**（[mcpExecutor.ts](src/core/mcpExecutor.ts)、[mcp-server/index.mjs](mcp-server/index.mjs)）：新增 `randomize_surface`、`array_copy_box`、`generate_architectural_element`（总计 24 个工具）。

---

## [1.2.0] - 2026-12-07 — AI 规划规范、真人风格 DNA 引擎与 3D 部件工作台

- **AI 建筑大师规划规则 & 真人风格 DNA 逆向学习**（[architectRules.ts](src/core/architectRules.ts)、[styleDna.ts](src/core/styleDna.ts)、[StyleLibraryModal.tsx](src/components/StyleLibraryModal.tsx)）：支持导入真人 `.litematic`/`.nbt` 蓝图提取尺度、推断层高、60-30-10 色板、微雕密度与高频 3D 邻接组合，持久化至 `%LOCALAPPDATA%\com.mcblueprint.cad\style_library.json`。
- **综合结构与美学体检评分**（[structureHealth.ts](src/core/structureHealth.ts)）：升级 0–100 `architectureScore`，新增亚方块微雕密度统计、火柴盒平墙检测与 MC 26.3 方块 ID 兼容校验。
- **3D 部件级选区操控**：新增 3D 框选 (`select_box`)、3D 魔棒选件 (`select_part`)、交互式 RGB 三轴平移与 `Alt + 拖动` 复制 Gizmo。
- **昼夜自发光渲染与稳定性升级**（[mesher.ts](src/core/mesher.ts)、[lib.rs](src-tauri/src/lib.rs)）：新增白天/黄昏/夜晚三档光照与发光方块自发光分桶；新增批量材质替换器（[MaterialReplaceModal.tsx](src/components/MaterialReplaceModal.tsx)）；集成 `tauri-plugin-single-instance` 杜绝双开崩溃；新增 90 秒自动备份恢复与最近工程列表。
- **MCP Server v1.2**：扩展至 21 个工具，并实现标准 MCP `prompts/list` & `prompts/get`、`resources/list` & `resources/read`。

---

## [1.1.0 - 1.1.1] - 2026-12-06 — AI MCP 实时桥接与 Minecraft 26.3 专项适配

- **AI MCP 实时联动桥接**（[mcp_bridge.rs](src-tauri/src/mcp_bridge.rs)、[AiBridgeModal.tsx](src/components/AiBridgeModal.tsx)、[mcp-server/index.mjs](mcp-server/index.mjs)）：在 Rust 桌面端内嵌 localhost HTTP RPC 桥接（`127.0.0.1:17420`），提供 16 个 MCP CAD 工具与 3D/2D 视口 PNG 实时截图反馈。
- **Minecraft 26.3 兼容修复**：
  - 将默认目标版本更新至 **MC 26.3 (`DataVersion 5023` / `Litematic Version 7`)**；
  - 导出时自动规范化跨版本方块 ID（如 `minecraft:chain` → `minecraft:iron_chain`）；
  - `.litematic` 默认切换为单合并 Region（`splitByLayer: false`），彻底解决多图层包围盒重叠时 `minecraft:air` 互相覆盖导致缺块的问题。

---

## [1.0.0] - 2026-12-05 — 初始工程化 CAD 版本

- 搭建 Tauri v2 (Rust) + React + TypeScript + Three.js + Zustand 桌面架构；
- 实现 SolidWorks 式三轴基准面（`Top Y` / `Front Z` / `Right X`）与参数化草图拉伸/切除/阵列；
- 实现 Photoshop 式非破坏性图层栈（`overwrite` / `fill_air` / `subtract` / `mask_replace`）与跨图层原子 `Ctrl+Z`；
- 实现 `.jar` 全量原版方块与简体中文贴图自动注册、18 种异形方块 3D 网格构建、`.mcbcad` 工程读写、`.litematic` / `.schem` / `.nbt` 导入导出及 BOM 材料表。
