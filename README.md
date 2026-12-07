# MC-BluePrint CAD v1.3.1（方块工程制图台）

一款融合 **AutoCAD 精确制图**、**Photoshop 非破坏性图层管理**、**SolidWorks 基准面与参数化特征**、**Blender 极简 3D 操控** 以及 **AI MCP 实时建筑协同** 的《我的世界》蓝图工程制图桌面客户端（完美兼容 **Minecraft 26.3**）。

## 核心特性

- **AI MCP 实时联动与真人建筑 DNA 学习（MCP Server v1.3 · 24 工具）**
  - 内置零依赖 Node.js MCP Server（[mcp-server/index.mjs](mcp-server/index.mjs)），支持 Antigravity、Claude Desktop、Cursor 等任意 MCP 客户端直连实时绘制、3D/2D 截图自检、结构与美学评分。
  - **真人风格 DNA 逆向学习**：导入任意真人 `.litematic` / `.nbt` 蓝图，自动提取三轴尺度、推断层高、60-30-10 色板、亚方块微雕密度（楼梯/半砖/石墙占比）与高频 3D 微雕工法。
  - **AI 建筑规划规则库**：内置人物尺度、三层进深浮雕、MC 26.3 方块 ID 规范、四阶段建模闭环，支持自由开关与自定义规则。
- **3D 部件操控、零盲区框选与同色系材质随机化**
  - **Blender/Figma 极简界面**：左边缘竖排 3D 工具条、紧凑胶囊菜单与 `F1` 一键专注画布模式。
  - **零盲区 3D 框选**：支持拖拽与跨视角两点框选（空气/空隙自动基准面落点），附带 6 面可拖拽边界伸缩手柄与坐标微调/贴合抽屉。
  - **3D 魔棒选件 & 面选墙体**：一键选中整块连通部件或整面同材质墙/地板，支持交互式 RGB 三轴平移与 `Alt` 克隆、原地 90° 旋转/镜像、线性与 360° 环形阵列。
  - **同色系材质随机化**：基于 CIELAB 视觉色差与精选建材色系家族自动匹配同形状方块，支持 **3D 团簇风化 / 均匀噪点 / 底深顶浅渐变**，并完整保留楼梯/半砖朝向。
  - **3D 实时镜像对称 & 建筑构件生成器**：支持 X / Z / 四象限实时镜像对称；内置人字/歇山/攒尖/洋葱屋顶、罗马/哥特/飞扶壁拱门、螺旋楼梯与自然树木一键生成。
- **全量原版方块双引擎注册（~1,000+ 方块） & 昼夜自发光**
  - 加载本机 Minecraft `.jar` 自动注册全部原版方块、简体中文名与真实贴图，支持 18 种异形几何与 **白天 / 黄昏 / 夜晚** 自发光着色渲染。
- **完整 Minecraft 工程与施工输出生态**
  - **导入 / 导出**：支持 `.litematic`（默认 MC 26.3 `DataVersion 5023` 单 Region 防空气覆盖）、`.schem`、`.nbt` 与 `.mcbcad` 工程包，支持 90 秒自动备份防丢与单实例启动保护。
  - **可视化输出**：一键导出 **BOM 材料表**（`.csv` / `.md`）、**1920×1200 高清工程海报**（`.png`）与可打印的 **逐层 SVG 施工图册**（`.html`）。

## 开发与构建命令

```powershell
# 安装依赖
npm.cmd install

# 开发热重载模式启动桌面客户端
npm.cmd run tauri dev

# 前端类型检查与单元测试
npm.cmd run typecheck
npm.cmd run test

# Rust 后端单元测试
cargo test --manifest-path src-tauri/Cargo.toml

# 构建正式优化 Release 版独立程序与 Windows 安装包
npm.cmd run tauri build
```
