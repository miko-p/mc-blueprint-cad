<div align="center">

# MC-BluePrint CAD

**Minecraft 方块工程制图桌面客户端（MC 26.3 · AI MCP · 3D 体素 CAD）**

[![Version](https://img.shields.io/badge/Version-v1.4.0-0ea5e9?style=flat-square)](https://github.com/miko-p/mc-blueprint-cad/releases)
[![Minecraft](https://img.shields.io/badge/Minecraft-26.3%20(DataVersion%205023)-10b981?style=flat-square)](https://github.com/miko-p/mc-blueprint-cad)
[![MCP](https://img.shields.io/badge/MCP%20Server-25%20Tools-8b5cf6?style=flat-square)](mcp-server/index.mjs)
[![Stack](https://img.shields.io/badge/Tauri%20v2-React%20%2B%20Three.js%20%2B%20Rust-f59e0b?style=flat-square)](src-tauri/Cargo.toml)

融合 **AutoCAD 精确制图**、**Photoshop 非破坏性图层**、**SolidWorks 基准面与参数化特征**、**Blender 极简 3D 操控** 与 **AI MCP 实时建筑协同** 的专业级《我的世界》蓝图工程制图工作台。

[下载最新版安装包 (Releases)](https://github.com/miko-p/mc-blueprint-cad/releases) · [更新日志与开发历程 (CHANGELOG)](CHANGELOG.md)

</div>

---

## 核心亮点

### 1. AI MCP 实时协同 & 真人建筑 DNA 逆向学习（25 个工具）
- **零依赖内置 MCP Server**（[mcp-server/index.mjs](mcp-server/index.mjs)）：支持 Antigravity、Claude Desktop、Cursor 等任意 MCP 客户端直接驱动桌面端画布，实现分阶段建造、ASCII 切片检查、多视角 3D/2D PNG 视觉自检与自动纠偏。
- **真人风格 DNA 逆向学习引擎**：导入任意真人建筑大师的 `.litematic` / `.nbt` 蓝图，自动提取三轴尺度、推断层高、60-30-10 色板比例、亚方块微雕密度（楼梯/半砖/石墙占比）与 Top 3D 邻接微雕工法。
- **AI 建筑大师规划规则库**：内置人物尺度（史蒂夫 1.8 格基准）、三层进深浮雕法则、MC 26.3 方块 ID 规范与施工闭环规则，支持自由开关、自定义规则与一键导出提示词。

### 2. Blender/Figma 风格极简界面 & 工业级 3D 操控
- **统一混合图层 & SolidWorks CommandManager 建模套件**：所有图层均同时支持手绘体素与 SolidWorks 特征树（可一键烘培 Bake）；顶部可折叠 5 分页 Ribbon 命令栏内置 **旋转凸台/切除、放样(Loft)、路径扫描(Sweep)、拔模拉伸、屋顶弧线(中式举折飞檐/悬链/穹顶/贝塞尔 + 实时 SVG 预览)、抽壳(Shell)、倒角/倒圆角、4象限实时对称、X/Y/Z 3D 剖面视图与 3D 工程测距尺**。
- **清爽可折叠工作区**：顶部单行分组菜单栏、3D 视口左边缘竖排图标条、右上紧凑 `对称 ▾` / `视角 ▾` 胶囊与 `F1` 一键专注画布模式；纯 3D 视图自动隐藏 2D 专属草图工具。
- **零盲区 3D 框选**：支持拖拽拉框与跨视角两点框选（空气/柱间空隙自动基准面落点），选中后可拖动包围盒 **6 面红/绿/蓝伸缩手柄** 或展开 **边界微调抽屉（含一键贴合方块 Trim）**。
- **魔棒选件 & 面选墙体**：一键选中整块连通部件或整面同材质墙/地板，支持交互式 **RGB 三轴平移与 `Alt + 拖动` 克隆**、原地 90° 旋转/镜像、线性阵列与 360° 环形阵列。
- **同色系材质随机化**：基于 **CIELAB 感知色差 + MC 建材风化色系家族** 自动推荐同形状方块，支持 **3D 团簇风化 / 均匀噪点 / 底深顶浅渐变**，完整保留楼梯/半砖朝向属性。
- **3D 实时镜像对称 & 建筑构件生成器**：支持 X / Z / 四象限实时镜像同步建模；内置人字/歇山/攒尖/洋葱屋顶、罗马/哥特/飞扶壁拱门、螺旋楼梯与自然阔叶/针叶/垂枝树木生成器。

### 3. 全量原版方块注册、昼夜着色与施工输出生态
- **全量原版方块双引擎注册**：加载本机 `.jar` 客户端自动解析 `blockstates`、`models` 与官方 `zh_cn.json`，支持 18 种异形几何与 **白天 / 黄昏 / 夜晚** 自发光夜景渲染。
- **3D 建筑结构与美学体检**：0–100 综合评分、6 邻域浮空检测（支持一键 3D 红框高亮与镜头聚焦）、大面积纯平外墙告警与 MC 26.3 兼容检查（自动识别 `minecraft:chain` → `minecraft:iron_chain` 一键修复）。
- **完整导入导出生态**：
  - 支持 `.mcbcad` 工程保存、90 秒自动备份崩溃恢复、最近工程列表与单实例防重复启动保护；
  - 导出 **`.litematic`**（默认 MC 26.3 `DataVersion 5023` 单 Region 防空气覆盖）、**`.schem`**、**`.nbt`**；
  - 一键生成 **BOM 材料表（`.csv` / `.md`）**、**1920×1200 高清工程海报（`.png`）** 与可打印的 **逐层 SVG 施工图册（`.html`）**。

---

## 系统架构与 AI 协同流程

```mermaid
flowchart LR
    AI["AI 客户端 (Antigravity / Claude / Cursor)"] <-- "stdio JSON-RPC 2.0\n(25 Tools · Prompts · Resources)" --> MCP["mcp-server/index.mjs"]
    MCP <-- "HTTP Localhost Bridge\n127.0.0.1:17420" --> RUST["Tauri Rust 后端\nLitematic/SCHEM/NBT/JAR/单实例/自动备份"]
    RUST <--> UI["React + Three.js CAD 前端\n2D/3D双视口 · 图层栈 · 参数化 · 选件随机化"]
```

---

## 快速开始

### 方式 A：直接下载 Windows 客户端（推荐）
前往 [GitHub Releases](https://github.com/miko-p/mc-blueprint-cad/releases) 下载最新 **`MC-BluePrint CAD_1.4.0_x64-setup.exe`** 安装包（或免安装版 `mc-blueprint-cad.exe`）。

### 方式 B：从源码构建运行
```powershell
# 1. 克隆仓库并安装前端依赖
git clone https://github.com/miko-p/mc-blueprint-cad.git
cd mc-blueprint-cad
npm install

# 2. 启动桌面客户端开发模式
npm run tauri dev

# 3. 类型检查与全量测试（前端 Vitest + Rust Cargo）
npm run typecheck
npm run test
cargo test --manifest-path src-tauri/Cargo.toml

# 4. 打包正式优化 Release 安装包
npm run tauri build
```

### 连接 AI MCP Server
打开客户端后，将以下配置写入你的 MCP 客户端（确保路径指向本仓库的 `mcp-server/index.mjs`）：

```json
{
  "mcpServers": {
    "mc-blueprint-cad": {
      "command": "node",
      "args": ["<你的路径>/mc-blueprint-cad/mcp-server/index.mjs"]
    }
  }
}
```

---

## 常用快捷键速查

| 快捷键 | 功能 |
| --- | --- |
| `F1` | 切换专注画布模式（一键隐藏/恢复左右侧边栏） |
| `B` / `L` / `R` / `C` | 2D 画笔 / 直线 / 矩形 / 圆 |
| `M` / `I` / `E` / `X` | 框选 / 吸管 / 橡皮 / 框删 |
| `Tab` | 旋转方块朝向（楼梯/门/原木/灯笼）或旋转粘贴/组件预览 |
| `[` / `]` | 基准面坐标 -1 / +1 电梯切层 |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | 复制 / 剪切 / 粘贴选区 |
| `Ctrl+Z` / `Ctrl+Y` | 原子级跨图层撤回 / 重做 |
| `方向键` / `PageUp` / `PageDown` | 选中 3D 部件时微移 1 格（`Shift` 5 格，`Alt` 复制平移） |

---

## 开发历程与更新日志

详细版本演进与技术架构历程请查看：[CHANGELOG.md](CHANGELOG.md)。
