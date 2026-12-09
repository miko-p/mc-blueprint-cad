#!/usr/bin/env node
/**
 * MC-BluePrint CAD — Standalone Zero-Dependency MCP Server (stdio JSON-RPC 2.0)
 *
 * Allows any MCP-compatible AI client (Antigravity, Claude Desktop, Cursor, etc.)
 * to drive the live MC-BluePrint CAD desktop application via its localhost bridge
 * (http://127.0.0.1:17420), build layered/parametric Minecraft architectures,
 * run structural floating-block health checks, and inspect real 3D/2D PNG renders.
 */

import readline from "node:readline";

const BRIDGE_URL = process.env.MCBCAD_BRIDGE_URL || "http://127.0.0.1:17420";
const SERVER_INFO = {
  name: "mc-blueprint-cad",
  version: "1.4.0",
};

const FALLBACK_ARCHITECT_RULES_MD = `# MC-BluePrint CAD — AI 建筑大师工程规划规范 (Offline Fallback)

1. **[人物尺度]** 以史蒂夫 1.8 格身高为基准：普通民居层高 4~5 格，巴洛克/古典宫殿层高 5~7 格，门洞 ≥2~3 格高。
2. **[凹凸轮廓]** 外立面必须具备 2~3 层进深浮雕（内凹玻璃板 + 楼梯/石墙窗套与壁柱 + 独立外挑柱廊与檐口），禁止火柴盒平墙。
3. **[微雕密度]** 亚方块微雕（stairs / slab / wall / pane / fence / lantern / end_rod）占比建议 ≥ 15%（精雕 ≥ 22%）。
4. **[材质配色]** 保持 60-30-10 色板层次；外围绿植树木与建筑最外沿必须保持 ≥ 2~3 格空气净空，严禁穿模。
5. **[MC 26.3 兼容]** MC 26.3 (DataVersion 5023) 使用 \`minecraft:iron_chain\` 替代旧版 \`minecraft:chain\`；导出 .litematic 默认单 Region (\`splitByLayer: false\`) 防止空气覆盖缺块。
6. **[施工闭环]** 建造前调用 \`get_architect_rules\` 与 \`list_style_dna\`；完成后必须执行 \`check_structure_health\` 并调用 \`capture_viewports\` 视觉自检。
`;

const PROMPTS = [
  {
    name: "master_architect_workflow",
    description:
      "Standard 4-phase master Minecraft architectural workflow with real-build Style DNA learning, 3-depth micro-detail rules, structural + aesthetic scorecard check, and viewport self-inspection.",
    arguments: [
      {
        name: "building_type",
        description: "Target architecture style or landmark (e.g. Baroque Palace, Medieval Watchtower, Tang Pavilion)",
        required: false,
      },
    ],
  },
];

const RESOURCES = [
  {
    uri: "mcbcad://rules/architect",
    name: "AI Architect Planning Rules & Active Style DNA",
    description:
      "Live Markdown rulebook configured in MC-BluePrint CAD along with the currently activated real-build Style DNA profile.",
    mimeType: "text/markdown",
  },
];

const TOOLS = [
  {
    name: "get_project_state",
    description:
      "Read the live MC-BluePrint CAD project state: project name, Datum Planes, Layer Stack (with kind/blendMode/locked/features), available Prefabs, bounding box, total blocks, and top BOM materials. Always call this first before editing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "new_project",
    description: "Reset the desktop canvas to a clean new multi-layer CAD project.",
    inputSchema: {
      type: "object",
      properties: {
        projectName: { type: "string", description: "Optional project name" },
      },
    },
  },
  {
    name: "inspect_datum_slice",
    description:
      "Render an exact coordinate-aligned ASCII floorplan or elevation slice on any orthogonal Datum Plane (axis Y/X/Z at integer offset), with a symbol legend. Ideal for verifying wall alignment, doors, windows, and symmetry.",
    inputSchema: {
      type: "object",
      required: ["axis", "offset"],
      properties: {
        axis: { type: "string", enum: ["Y", "X", "Z"] },
        offset: { type: "integer", description: "Coordinate along the axis" },
      },
    },
  },
  {
    name: "create_datum",
    description:
      "Create and activate a SolidWorks-style Datum Plane (Top Y, Front Z, or Right X at an integer offset).",
    inputSchema: {
      type: "object",
      required: ["axis", "offset"],
      properties: {
        axis: { type: "string", enum: ["Y", "X", "Z"] },
        offset: { type: "integer" },
        name: { type: "string" },
      },
    },
  },
  {
    name: "create_layer",
    description:
      "Create and activate a Unified Hybrid Layer (supports both direct voxels and live SolidWorks features in the same layer).",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string" },
        kind: {
          type: "string",
          enum: ["unified", "voxel", "parametric"],
          default: "unified",
          description: "Deprecated — all layers are now unified hybrid layers",
        },
        blendMode: {
          type: "string",
          enum: ["overwrite", "fill_air", "subtract", "mask_replace"],
          default: "overwrite",
        },
        maskTargetBlock: {
          type: "string",
          description: "Base block ID to match when blendMode='mask_replace'",
        },
      },
    },
  },
  {
    name: "update_layer",
    description: "Activate, rename, toggle visibility/ghostXRay, or change blendMode of an existing layer.",
    inputSchema: {
      type: "object",
      required: ["layerId"],
      properties: {
        layerId: { type: "string" },
        activate: { type: "boolean" },
        name: { type: "string" },
        visible: { type: "boolean" },
        ghostXRay: { type: "boolean" },
        blendMode: { type: "string", enum: ["overwrite", "fill_air", "subtract", "mask_replace"] },
        maskTargetBlock: { type: "string" },
      },
    },
  },
  {
    name: "add_or_update_feature",
    description:
      "Add or modify a live SolidWorks feature on any unified layer: extrude (with optional draftPerStep), extrude_cut, revolve, revolve_cut, loft, sweep, roof_curve (Chinese juzhe/catenary/parabolic/dome/onion/bezier + corner lift), shell, chamfer_fillet, mirror (X/Z/XZ/radial4), and pattern.",
    inputSchema: {
      type: "object",
      properties: {
        layerId: { type: "string" },
        featureId: { type: "string", description: "Omit to create new; pass existing ID to edit live" },
        name: { type: "string" },
        enabled: { type: "boolean" },
        operation: {
          type: "string",
          enum: [
            "extrude",
            "extrude_cut",
            "revolve",
            "revolve_cut",
            "loft",
            "sweep",
            "roof_curve",
            "shell",
            "chamfer_fillet",
            "mirror",
            "pattern",
          ],
          default: "extrude",
        },
        shape: {
          type: "string",
          enum: ["rect", "circle", "line", "ellipse", "polygon", "arch", "bezier"],
          default: "rect",
        },
        datumAxis: { type: "string", enum: ["Y", "X", "Z"], default: "Y" },
        datumOffset: { type: "integer", default: 0 },
        u0: { type: "integer" },
        v0: { type: "integer" },
        u1: { type: "integer" },
        v1: { type: "integer" },
        cu: { type: "integer" },
        cv: { type: "integer" },
        radius: { type: "integer" },
        evenCenter: { type: "boolean" },
        rx: { type: "integer" },
        rv: { type: "integer" },
        polygonSides: { type: "integer" },
        polygonRotation: { type: "number" },
        archStyle: { type: "string", enum: ["semicircle", "pointed", "flat"] },
        ctrlU: { type: "integer" },
        ctrlV: { type: "integer" },
        filled: { type: "boolean" },
        extrudeHeight: { type: "integer", default: 4 },
        blockState: { type: "string", default: "minecraft:stone_bricks" },
        draftPerStep: { type: "number" },
        arrayMode: { type: "string", enum: ["none", "linear", "circular"], default: "none" },
        linearCount: { type: "integer" },
        linearStepU: { type: "integer" },
        linearStepV: { type: "integer" },
        linearStepDepth: { type: "integer" },
        circularCount: { type: "integer" },
        circularCenterU: { type: "integer" },
        circularCenterV: { type: "integer" },
        revolveAxis: { type: "string", enum: ["Y", "X", "Z"] },
        revolveCenterA: { type: "integer" },
        revolveCenterB: { type: "integer" },
        revolveAngleDeg: { type: "number" },
        loftTopShape: { type: "string", enum: ["rect", "circle", "line", "ellipse", "polygon", "arch", "bezier"] },
        loftTopScale: { type: "number" },
        loftTopOffsetU: { type: "number" },
        loftTopOffsetV: { type: "number" },
        loftEasing: { type: "string", enum: ["linear", "concave", "convex", "s_curve"] },
        sweepProfileShape: { type: "string", enum: ["rect", "circle", "arch", "polygon"] },
        sweepProfileRadius: { type: "integer" },
        sweepRise: { type: "integer" },
        roofLayout: { type: "string", enum: ["single_slope", "gable", "pyramidal", "hip"] },
        roofCurvePreset: { type: "string", enum: ["juzhe", "catenary", "parabolic", "dome", "onion", "bezier"] },
        roofCurvature: { type: "number" },
        roofCornerLift: { type: "number" },
        roofBezierCtrlT: { type: "number" },
        roofBezierCtrlH: { type: "number" },
        roofThickness: { type: "integer" },
        roofRidgeBlock: { type: "string" },
        roofAutoStairs: { type: "boolean" },
        shellThickness: { type: "integer" },
        shellOpenBottom: { type: "boolean" },
        shellOpenTop: { type: "boolean" },
        shellOpenSides: { type: "boolean" },
        bevelMode: { type: "string", enum: ["chamfer", "fillet"] },
        bevelRadius: { type: "integer" },
        bevelEdges: { type: "string", enum: ["vertical", "top", "all"] },
        mirrorMode: { type: "string", enum: ["X", "Z", "XZ", "radial4"] },
        mirrorCenterX: { type: "integer" },
        mirrorCenterZ: { type: "integer" },
        patternMode: { type: "string", enum: ["linear", "circular"] },
        patternCount: { type: "integer" },
        patternStepX: { type: "integer" },
        patternStepY: { type: "integer" },
        patternStepZ: { type: "integer" },
        patternCenterX: { type: "integer" },
        patternCenterZ: { type: "integer" },
        patternAutoRotate: { type: "boolean" },
      },
    },
  },
  {
    name: "bake_layer_features",
    description:
      "Bake all SolidWorks parametric & modifier features on a unified layer into static editable voxel blocks.",
    inputSchema: {
      type: "object",
      properties: {
        layerId: { type: "string" },
      },
    },
  },
  {
    name: "draw_on_datum",
    description:
      "Draw a CAD 2D primitive (rect, circle, line, ellipse, polygon, arch, or bezier) on a Datum Plane and extrude along its normal into a layer.",
    inputSchema: {
      type: "object",
      required: ["axis", "offset", "shape"],
      properties: {
        layerId: { type: "string" },
        axis: { type: "string", enum: ["Y", "X", "Z"] },
        offset: { type: "integer" },
        shape: { type: "string", enum: ["rect", "circle", "line", "ellipse", "polygon", "arch", "bezier"] },
        u0: { type: "integer" },
        v0: { type: "integer" },
        u1: { type: "integer" },
        v1: { type: "integer" },
        cu: { type: "integer" },
        cv: { type: "integer" },
        radius: { type: "integer" },
        evenCenter: { type: "boolean" },
        rx: { type: "integer" },
        rv: { type: "integer" },
        polygonSides: { type: "integer" },
        polygonRotation: { type: "number" },
        archStyle: { type: "string", enum: ["semicircle", "pointed", "flat"] },
        ctrlU: { type: "integer" },
        ctrlV: { type: "integer" },
        filled: { type: "boolean", default: false },
        extrudeHeight: { type: "integer", default: 1 },
        blockState: { type: "string", default: "minecraft:stone_bricks" },
        erase: { type: "boolean", default: false },
      },
    },
  },
  {
    name: "place_blocks",
    description:
      "Batch place or erase explicit 3D voxels with full BlockState properties (e.g. 'minecraft:deepslate_tile_stairs[facing=north,half=bottom]', 'minecraft:lantern[hanging=true]', 'minecraft:spruce_log[axis=x]', 'minecraft:oak_door[facing=south,half=lower]', or 'minecraft:air' to erase).",
    inputSchema: {
      type: "object",
      required: ["blocks"],
      properties: {
        layerId: { type: "string" },
        blocks: {
          type: "array",
          items: {
            type: "object",
            required: ["x", "y", "z", "blockState"],
            properties: {
              x: { type: "integer" },
              y: { type: "integer" },
              z: { type: "integer" },
              blockState: { type: "string" },
            },
          },
        },
      },
    },
  },
  {
    name: "stamp_prefab",
    description:
      "Stamp a reusable Prefab architectural module onto the active/target voxel layer with automatic 90-degree BlockState orientation rotation.",
    inputSchema: {
      type: "object",
      required: ["prefabId", "x", "y", "z"],
      properties: {
        layerId: { type: "string" },
        prefabId: { type: "string" },
        x: { type: "integer" },
        y: { type: "integer" },
        z: { type: "integer" },
        rotationSteps: { type: "integer", enum: [0, 1, 2, 3], default: 0 },
      },
    },
  },
  {
    name: "transform_layer",
    description:
      "Rotate a voxel layer 90° clockwise around Y or mirror across X/Z with automatic stair/log BlockState orientation mapping.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        layerId: { type: "string" },
        action: { type: "string", enum: ["rotate_cw", "mirror_x", "mirror_z"] },
      },
    },
  },
  {
    name: "execute_build_batch",
    description:
      "Execute an ordered pipeline of multiple CAD tool steps in a single round-trip (e.g. create layers -> draw foundation -> extrude walls -> cut openings -> place roof). Stops cleanly if any step hits a locked layer or error.",
    inputSchema: {
      type: "object",
      required: ["steps"],
      properties: {
        steps: {
          type: "array",
          items: {
            type: "object",
            required: ["tool"],
            properties: {
              tool: { type: "string" },
              args: { type: "object" },
            },
          },
        },
      },
    },
  },
  {
    name: "check_structure_health",
    description:
      "Run a comprehensive 3D structural & aesthetic scorecard on the composited architecture: 6-neighbor floating cluster check, sub-block micro-detail density (detailRatioPercent), flat box-wall detection, lighting count, MC 26.3 block compatibility check, 0-100 architectureScore, and actionable suggestions.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_architect_rules",
    description:
      "Fetch the user's active AI architectural planning rulebook and currently activated real-build Style DNA profile from MC-BluePrint CAD. Always call this at the start of any architectural design task.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_style_dna",
    description:
      "List all saved real-build Style DNA profiles extracted from human Minecraft schematics (dimensions, inferred story height, 60-30-10 palette, micro-detail density, and top 3D adjacency motifs).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "analyze_reference_blueprint",
    description:
      "Reverse-engineer a real human .litematic or .nbt schematic on disk into a structured Style DNA profile (scale, story height, palette ratios, stairs/slab/wall micro-detail density, top 3D adjacency motifs, ASCII slice) and optionally save & activate it in the Style Library.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Absolute path to a .litematic or .nbt file" },
        name: { type: "string", description: "Optional display name for the extracted Style DNA" },
        saveToLibrary: { type: "boolean", default: true },
        activate: { type: "boolean", default: true },
        tags: { type: "array", items: { type: "string" } },
        notes: { type: "string" },
      },
    },
  },
  {
    name: "extract_prefab_from_box",
    description:
      "Extract a 3D bounding box region from the current canvas into a reusable architectural Prefab (e.g. bay window, column capital, spire, chandelier) that can be stamped with stamp_prefab across the building.",
    inputSchema: {
      type: "object",
      required: ["minX", "minY", "minZ", "maxX", "maxY", "maxZ", "name"],
      properties: {
        minX: { type: "integer" },
        minY: { type: "integer" },
        minZ: { type: "integer" },
        maxX: { type: "integer" },
        maxY: { type: "integer" },
        maxZ: { type: "integer" },
        name: { type: "string" },
      },
    },
  },
  {
    name: "replace_blocks",
    description:
      "Batch replace one block material with another across the current selection, active layer, or all visible layers, automatically preserving BlockState properties (stairs facing/half, slab type, log axis) when preserveProperties=true.",
    inputSchema: {
      type: "object",
      required: ["fromBlockId", "toBlockId"],
      properties: {
        fromBlockId: { type: "string", description: "Base block ID to replace, e.g. 'minecraft:raw_gold_block'" },
        toBlockId: { type: "string", description: "Target replacement block ID, e.g. 'minecraft:glowstone'" },
        scope: {
          type: "string",
          enum: ["selection", "active_layer", "all_visible"],
          default: "all_visible",
        },
        preserveProperties: { type: "boolean", default: true },
      },
    },
  },
  {
    name: "randomize_surface",
    description:
      "Apply same-color architectural texture randomization & weathering (uniform noise, 3D cluster patches, or bottom-to-top Y lightness gradient) to a 3D box, active selection, or active layer. If palette is omitted, automatically picks harmonious CIELAB same-color & shape-matched blocks from sourceBlockId while preserving stairs/slab BlockState properties.",
    inputSchema: {
      type: "object",
      properties: {
        scope: { type: "string", enum: ["box", "selection", "active_layer"], default: "box" },
        minX: { type: "integer" },
        minY: { type: "integer" },
        minZ: { type: "integer" },
        maxX: { type: "integer" },
        maxY: { type: "integer" },
        maxZ: { type: "integer" },
        sourceBlockId: {
          type: "string",
          description: "Optional base block ID filter to randomize only that wall/floor material (e.g. 'minecraft:stone_bricks')",
        },
        pattern: {
          type: "string",
          enum: ["cluster", "uniform", "gradient_y"],
          default: "cluster",
        },
        palette: {
          type: "array",
          description: "Optional custom weighted block palette; omit for automatic CIELAB same-color weathering palette",
          items: {
            type: "object",
            required: ["blockId", "weight"],
            properties: {
              blockId: { type: "string" },
              weight: { type: "number" },
            },
          },
        },
        seed: { type: "integer" },
        noiseScale: { type: "number", default: 0.34 },
        fuzziness: { type: "number", default: 0.22 },
        preserveProperties: { type: "boolean", default: true },
      },
    },
  },
  {
    name: "array_copy_box",
    description:
      "Linearly or 360-deg radially array-duplicate any 3D bounding box region (colonnades, bay windows, spires, turrets) with automatic 90-degree BlockState orientation rotation in radial mode.",
    inputSchema: {
      type: "object",
      required: ["minX", "minY", "minZ", "maxX", "maxY", "maxZ", "mode", "count"],
      properties: {
        minX: { type: "integer" },
        minY: { type: "integer" },
        minZ: { type: "integer" },
        maxX: { type: "integer" },
        maxY: { type: "integer" },
        maxZ: { type: "integer" },
        mode: { type: "string", enum: ["linear", "radial"] },
        count: { type: "integer" },
        stepX: { type: "integer", default: 0 },
        stepY: { type: "integer", default: 0 },
        stepZ: { type: "integer", default: 0 },
        centerX: { type: "integer", default: 0 },
        centerZ: { type: "integer", default: 0 },
        autoRotate: { type: "boolean", default: true },
      },
    },
  },
  {
    name: "generate_architectural_element",
    description:
      "Procedurally generate a ready-to-use architectural element (roof: gable/hip/spire/onion_dome; arch: semicircular/gothic/flying_buttress; spiral_staircase; organic tree: broadleaf/pine/weeping) with exact stair/slab orientations.",
    inputSchema: {
      type: "object",
      required: ["element", "originX", "originY", "originZ"],
      properties: {
        element: {
          type: "string",
          enum: ["roof", "arch", "spiral_staircase", "tree"],
        },
        originX: { type: "integer" },
        originY: { type: "integer" },
        originZ: { type: "integer" },
        layerName: {
          type: "string",
          description: "Optional new layer name to isolate the generated element",
        },
        params: {
          type: "object",
          description: "Element-specific parameters (style, spanX, spanZ, span, height, depth, overhang, radius, canopyRadius, mainBlock, trunkBlock, leafBlock, seed, etc.)",
        },
      },
    },
  },
  {
    name: "capture_viewports",
    description:
      "Capture live PNG renders directly from MC-BluePrint CAD's 3D Three.js viewport (iso, front, right, top, current) and/or 2D Datum Sketch canvas, returning multimodal PNG images so you can visually inspect your build and self-correct errors. Optionally set sliceMaxY to inspect interiors.",
    inputSchema: {
      type: "object",
      properties: {
        views: {
          type: "array",
          items: { type: "string", enum: ["iso", "front", "right", "top", "current", "2d"] },
          default: ["iso", "front", "top"],
        },
        sliceMaxY: {
          type: "integer",
          description: "Optional Y-layer construction slice clip height to inspect interior rooms",
        },
      },
    },
  },
  {
    name: "undo",
    description: "Undo the last N modeling steps on the live canvas.",
    inputSchema: {
      type: "object",
      properties: {
        steps: { type: "integer", default: 1 },
      },
    },
  },
  {
    name: "export_blueprint",
    description:
      "Export the current blueprint directly to disk as .litematic (single merged Region by default to prevent overlapping-region air clobbering in Litematica), .schem (WorldEdit Sponge v2), or .nbt (Vanilla Structure).",
    inputSchema: {
      type: "object",
      required: ["outputPath"],
      properties: {
        outputPath: { type: "string", description: "Absolute destination file path" },
        format: { type: "string", enum: ["litematic", "schem", "nbt"], default: "litematic" },
        splitByLayer: {
          type: "boolean",
          default: false,
          description: "Only set true when layer bounding boxes do not overlap in 3D space",
        },
        mcDataVersion: {
          type: "integer",
          description: "Optional Minecraft DataVersion override (e.g. 5023 for MC 26.3, 4189 for MC 1.21.4)",
        },
        author: { type: "string" },
        description: { type: "string" },
      },
    },
  },
];

async function callDesktopBridge(tool, args) {
  let res;
  try {
    res = await fetch(`${BRIDGE_URL}/rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool, args: args ?? {} }),
    });
  } catch (err) {
    return {
      ok: false,
      error: `无法连接到 MC-BluePrint CAD 桌面客户端 (${BRIDGE_URL})。请先启动 MC-BluePrint CAD 桌面程序并确认顶部栏「AI MCP」桥接已开启。原始错误: ${err.message}`,
    };
  }

  try {
    return await res.json();
  } catch (err) {
    return { ok: false, error: `解析桌面端响应失败 (HTTP ${res.status}): ${err.message}` };
  }
}

function sendJsonRpc(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handleRequest(msg) {
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === "initialize") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {}, prompts: {}, resources: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === "ping") {
      sendJsonRpc({ jsonrpc: "2.0", id, result: {} });
      return;
    }

    if (method === "prompts/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: { prompts: PROMPTS },
      });
      return;
    }

    if (method === "prompts/get") {
      const promptName = params?.name;
      if (promptName !== "master_architect_workflow") {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown prompt: ${promptName}` },
        });
        return;
      }
      const buildingType = params?.arguments?.building_type || "Minecraft architectural build";
      const rulesResp = await callDesktopBridge("get_architect_rules", {});
      const rulesText =
        rulesResp.ok && rulesResp.data?.markdown
          ? rulesResp.data.markdown
          : FALLBACK_ARCHITECT_RULES_MD;
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          description: "Master Minecraft architectural planning & build workflow",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `你正在通过 MC-BluePrint CAD MCP 建造「${buildingType}」。请严格按照以下规范与 4 阶段工作流执行：\n\n${rulesText}\n\n执行流程：\n1. 先调用 get_project_state 和 list_style_dna 确认画布状态与已入库真人参考风格。\n2. 按 01_场地基座 → 02_主体壳体 → 03_立面凹凸浮雕与柱廊（善用 stairs/slab/wall/pane）→ 04_屋顶天际线 → 05+_分层内景与夜景光源 施工。\n3. 完成后必须调用 check_structure_health 确认零浮空且 architectureScore ≥ 80，并调用 capture_viewports 检查 iso/front/top 与内部剖切图。`,
              },
            },
          ],
        },
      });
      return;
    }

    if (method === "resources/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: { resources: RESOURCES },
      });
      return;
    }

    if (method === "resources/read") {
      const uri = params?.uri;
      if (uri !== "mcbcad://rules/architect") {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown resource URI: ${uri}` },
        });
        return;
      }
      const rulesResp = await callDesktopBridge("get_architect_rules", {});
      const markdown =
        rulesResp.ok && rulesResp.data?.markdown
          ? rulesResp.data.markdown
          : FALLBACK_ARCHITECT_RULES_MD;
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: "text/markdown",
              text: markdown,
            },
          ],
        },
      });
      return;
    }

    if (method === "tools/list") {
      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: { tools: TOOLS },
      });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments ?? {};
      const resp = await callDesktopBridge(toolName, toolArgs);

      if (!resp.ok) {
        sendJsonRpc({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: resp.error || "Unknown CAD bridge error" }],
          },
        });
        return;
      }

      const content = [
        {
          type: "text",
          text: JSON.stringify(resp.data ?? { ok: true }, null, 2),
        },
      ];
      if (Array.isArray(resp.images)) {
        for (const img of resp.images) {
          content.push({
            type: "image",
            data: img.data,
            mimeType: img.mimeType || "image/png",
          });
        }
      }

      sendJsonRpc({
        jsonrpc: "2.0",
        id,
        result: { content },
      });
      return;
    }

    sendJsonRpc({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    sendJsonRpc({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: String(err) },
    });
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const parsed = JSON.parse(trimmed);
    handleRequest(parsed);
  } catch (err) {
    sendJsonRpc({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: `Parse error: ${err.message}` },
    });
  }
});
