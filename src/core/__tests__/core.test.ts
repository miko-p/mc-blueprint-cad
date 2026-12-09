import { describe, expect, it, beforeEach } from "vitest";
import {
  getAllBlocks,
  getBlockDef,
  registerDiscoveredBlocks,
  registerDiscoveredJarBlocks,
} from "../blocks";
import { classifyBlockCategory, translateBlockIdToZh } from "../blockTranslator";
import {
  formatBlockState,
  mirrorBlockState,
  parseBlockState,
  rotateBlockStateCW,
} from "../blockStates";
import { DEFAULT_DATUMS, DatumPlane, planeToWorld, worldToPlane } from "../datum";
import {
  ERASE_MARKER,
  createDefaultFeature,
  evaluateParametricFeature,
  evaluateUnifiedLayer,
} from "../parametric";
import {
  BUILTIN_PREFABS,
  createPrefabFromVoxelMap,
  instantiatePrefab,
} from "../prefabs";
import { executeMcpTool } from "../mcpExecutor";
import { buildConstructionGuideHtml } from "../posterExporter";
import {
  generateArch,
  generateOrganicTree,
  generateRoof,
  generateSpiralStaircase,
} from "../structureGenerators";
import { checkStructureHealth } from "../structureHealth";
import { extractStyleDnaFromBlocks, formatStyleDnaAsMarkdown } from "../styleDna";
import {
  computeRandomizedVoxels,
  suggestSimilarColorBlocks,
} from "../surfaceRandomizer";
import { EXTRA_STARTER_TEMPLATES } from "../templates";
import {
  applySymmetry2D,
  extrudePlanePoints,
  rasterizeArch,
  rasterizeBezierCurve,
  rasterizeCircle,
  rasterizeEllipse,
  rasterizeLine,
  rasterizePolygon,
  rasterizeRect,
} from "../sketchAlgorithms";
import { LayerMeta, compositeLayers, coordKey } from "../voxelEngine";
import { useEditorStore } from "../../store/editorStore";

describe("DatumPlane coordinate transforms", () => {
  it("maps Top (Y), Front (Z), and Right (X) planes accurately back and forth", () => {
    const planes: DatumPlane[] = [
      { id: "y", name: "Y", axis: "Y", offset: 6, visible: true, color: "#fff" },
      { id: "z", name: "Z", axis: "Z", offset: -4, visible: true, color: "#fff" },
      { id: "x", name: "X", axis: "X", offset: 12, visible: true, color: "#fff" },
    ];

    for (const p of planes) {
      const w = planeToWorld(p, 3, -7);
      const back = worldToPlane(p, w.x, w.y, w.z);
      expect(back.u).toBe(3);
      expect(back.v).toBe(-7);
      expect(back.depth).toBe(0);
    }
  });
});

describe("CAD 2D sketch rasterization, symmetry, and extrusion", () => {
  it("draws Bresenham line and hollow/filled rectangles", () => {
    const line = rasterizeLine(0, 0, 4, 0);
    expect(line).toHaveLength(5);

    const hollow = rasterizeRect(0, 0, 3, 3, false);
    expect(hollow).toHaveLength(12); // 4x4 outer ring = 16 - 4

    const filled = rasterizeRect(0, 0, 3, 3, true);
    expect(filled).toHaveLength(16);
  });

  it("supports odd-center and even-center Minecraft circles", () => {
    const odd = rasterizeCircle(0, 0, 0, false, true);
    expect(odd).toHaveLength(1);

    const even = rasterizeCircle(0, 0, 0, true, true);
    expect(even).toHaveLength(4);

    const ring = rasterizeCircle(0, 0, 5, false, false);
    expect(ring.length).toBeGreaterThan(20);
  });

  it("applies UV symmetry and extrudes along datum normal", () => {
    const mirrored = applySymmetry2D([{ u: 3, v: 2 }], {
      mirrorU: true,
      mirrorV: true,
      axisU: 0,
      axisV: 0,
    });
    expect(mirrored).toHaveLength(4);

    const topDatum = DEFAULT_DATUMS[0]; // Y=0
    const extruded = extrudePlanePoints(topDatum, [{ u: 1, v: 2 }], 4);
    expect(extruded).toEqual([
      { x: 1, y: 0, z: 2 },
      { x: 1, y: 1, z: 2 },
      { x: 1, y: 2, z: 2 },
      { x: 1, y: 3, z: 2 },
    ]);
  });
});

describe("Photoshop-style Layer compositing & Undo/Redo", () => {
  it("respects overwrite and fill_air blend modes and layer visibility", () => {
    const layers: LayerMeta[] = [
      {
        id: "base",
        name: "Base",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
      {
        id: "fill",
        name: "Interior",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "fill_air",
      },
      {
        id: "top",
        name: "TopOverride",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
    ];

    const voxels = {
      base: {
        [coordKey(0, 0, 0)]: "minecraft:stone_bricks",
      },
      fill: {
        [coordKey(0, 0, 0)]: "minecraft:oak_planks", // blocked by base because fill_air
        [coordKey(1, 0, 0)]: "minecraft:oak_planks", // fills empty cell
      },
      top: {
        [coordKey(0, 0, 0)]: "minecraft:gold_block", // overwrites base
      },
    };

    const res = compositeLayers(layers, voxels);
    expect(res.totalBlocks).toBe(2);
    expect(res.voxels.get(coordKey(0, 0, 0))?.blockId).toBe("minecraft:gold_block");
    expect(res.voxels.get(coordKey(1, 0, 0))?.blockId).toBe("minecraft:oak_planks");
  });

  beforeEach(() => {
    useEditorStore.getState().newProject();
  });

  it("supports Command undo/redo and respects layer lock", () => {
    const store = useEditorStore.getState();
    const layerId = store.activeLayerId;

    store.applyVoxelBatch(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
      ],
      "minecraft:stone_bricks",
      "Draw Wall"
    );
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(2);

    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(0);

    useEditorStore.getState().redo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(2);

    // Locked layer ignores edits
    useEditorStore.getState().toggleLayerLocked(layerId);
    useEditorStore.getState().applyVoxelBatch([{ x: 5, y: 0, z: 5 }], "minecraft:glass");
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(2);
  });

  it("erases across all visible unlocked layers atomically and restores all layers on single undo", () => {
    const s = useEditorStore.getState();
    const layerA = s.layers[0].id;
    const layerB = s.layers[1].id;
    const layerC = s.layers[2].id;

    // Place blocks on 3 separate layers, lock layerC
    s.setActiveLayer(layerA);
    useEditorStore.getState().applyVoxelBatch([{ x: 0, y: 0, z: 0 }], "minecraft:stone_bricks");
    useEditorStore.getState().setActiveLayer(layerB);
    useEditorStore.getState().applyVoxelBatch([{ x: 0, y: 0, z: 0 }], "minecraft:oak_planks");
    useEditorStore.getState().setActiveLayer(layerC);
    useEditorStore.getState().applyVoxelBatch([{ x: 0, y: 0, z: 0 }], "minecraft:gold_block");
    useEditorStore.getState().toggleLayerLocked(layerC);

    // Switch back to layerA and erase with eraseAllVisibleLayers=true
    useEditorStore.getState().setActiveLayer(layerA);
    useEditorStore.getState().eraseVoxelBatch([{ x: 0, y: 0, z: 0 }], "穿透删除", true);

    const afterErase = useEditorStore.getState().layerVoxels;
    expect(afterErase[layerA][coordKey(0, 0, 0)]).toBeUndefined();
    expect(afterErase[layerB][coordKey(0, 0, 0)]).toBeUndefined();
    // Locked layerC must remain intact
    expect(afterErase[layerC][coordKey(0, 0, 0)]).toBe("minecraft:gold_block");

    // Single Undo restores BOTH layerA and layerB!
    useEditorStore.getState().undo();
    const afterUndo = useEditorStore.getState().layerVoxels;
    expect(afterUndo[layerA][coordKey(0, 0, 0)]).toBe("minecraft:stone_bricks");
    expect(afterUndo[layerB][coordKey(0, 0, 0)]).toBe("minecraft:oak_planks");
  });

  it("clears only the active datum slice and supports undo", () => {
    const s = useEditorStore.getState();
    const layerId = s.activeLayerId;
    s.applyVoxelBatch(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 1 },
        { x: 0, y: 2, z: 0 }, // different Y slice
      ],
      "minecraft:stone_bricks"
    );
    useEditorStore.getState().clearActiveDatumSlice(); // active datum is Y=0
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toEqual([
      coordKey(0, 2, 0),
    ]);

    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(3);
  });
});

describe("Phase 2: BlockState transforms, Parametric Features & Advanced Blend Modes", () => {
  it("rotates and mirrors stairs and logs BlockState properties accurately", () => {
    const stairN = formatBlockState("minecraft:stone_brick_stairs", {
      facing: "north",
      half: "bottom",
    });
    expect(stairN).toBe("minecraft:stone_brick_stairs[facing=north,half=bottom]");

    const stairE = rotateBlockStateCW(stairN, 1);
    expect(parseBlockState(stairE).properties.facing).toBe("east");
    expect(parseBlockState(stairE).properties.half).toBe("bottom");

    // Mirroring East across X flips to West
    const stairW = mirrorBlockState(stairE, "X");
    expect(parseBlockState(stairW).properties.facing).toBe("west");

    // Rotating X-axis log 90 deg becomes Z-axis log
    const logX = "minecraft:spruce_log[axis=x]";
    expect(parseBlockState(rotateBlockStateCW(logX, 1)).properties.axis).toBe("z");
  });

  it("evaluates parametric extrude_cut, linear array, circular array, and subtract/mask_replace blend modes", () => {
    const topDatum = DEFAULT_DATUMS[0];
    const feat = createDefaultFeature(
      "rect",
      topDatum,
      "minecraft:quartz_pillar",
      "extrude"
    );
    feat.u0 = 4;
    feat.v0 = 0;
    feat.u1 = 4;
    feat.v1 = 0;
    feat.filled = true;
    feat.extrudeHeight = 2;
    feat.arrayMode = "circular";
    feat.circularCount = 4;
    feat.circularCenterU = 0;
    feat.circularCenterV = 0;

    // 4 pillars around origin, height 2 => 8 blocks
    const pts = evaluateParametricFeature(feat);
    expect(pts).toHaveLength(8);

    // Test subtract + mask_replace + parametric extrude_cut in compositeLayers
    const cutFeat = createDefaultFeature("rect", topDatum, "minecraft:stone", "extrude_cut");
    cutFeat.u0 = 0;
    cutFeat.v0 = 0;
    cutFeat.u1 = 0;
    cutFeat.v1 = 0;
    cutFeat.filled = true;
    cutFeat.extrudeHeight = 1;

    const layers: LayerMeta[] = [
      {
        id: "l1",
        name: "Base",
        kind: "voxel",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
      {
        id: "l2",
        name: "MaskLayer",
        kind: "voxel",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "mask_replace",
        maskTargetBlock: "minecraft:stone",
      },
      {
        id: "l3",
        name: "ParamCut",
        kind: "parametric",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
    ];

    const voxels = {
      l1: {
        [coordKey(0, 0, 0)]: "minecraft:stone", // carved by l3 extrude_cut
        [coordKey(1, 0, 0)]: "minecraft:stone", // replaced by l2 mask_replace
        [coordKey(2, 0, 0)]: "minecraft:oak_planks", // NOT replaced by l2 (wrong target)
      },
      l2: {
        [coordKey(1, 0, 0)]: "minecraft:deepslate_bricks",
        [coordKey(2, 0, 0)]: "minecraft:deepslate_bricks",
      },
      l3: {},
    };

    const res = compositeLayers(layers, voxels, { l3: [cutFeat] });
    expect(res.voxels.has(coordKey(0, 0, 0))).toBe(false);
    expect(res.voxels.get(coordKey(1, 0, 0))?.blockId).toBe("minecraft:deepslate_bricks");
    expect(res.voxels.get(coordKey(2, 0, 0))?.blockId).toBe("minecraft:oak_planks");
  });

  it("rotates active voxel layer 90 deg CW with BlockState orientation mapping and supports Undo", () => {
    useEditorStore.getState().newProject();
    const layerId = useEditorStore.getState().activeLayerId;
    useEditorStore
      .getState()
      .applyVoxelBatch(
        [{ x: 2, y: 0, z: 0 }],
        "minecraft:oak_stairs[facing=north,half=bottom]"
      );

    useEditorStore.getState().rotateActiveLayerCW();
    // (2, 0, 0) rotated 90 deg CW around Y -> (0, 0, 2), facing north -> east
    const rotatedMap = useEditorStore.getState().layerVoxels[layerId];
    expect(rotatedMap[coordKey(2, 0, 0)]).toBeUndefined();
    expect(rotatedMap[coordKey(0, 0, 2)]).toBe(
      "minecraft:oak_stairs[facing=east,half=bottom]"
    );

    useEditorStore.getState().undo();
    const restoredMap = useEditorStore.getState().layerVoxels[layerId];
    expect(restoredMap[coordKey(2, 0, 0)]).toBe(
      "minecraft:oak_stairs[facing=north,half=bottom]"
    );
  });
});

describe("Phase 3: Prefabs, Blueprint Import Layers & BOM Aggregation", () => {
  it("normalizes and rotates Prefab instances with automatic BlockState facing mapping", () => {
    const prefab = createPrefabFromVoxelMap("CornerStair", {
      [coordKey(5, 2, 5)]: "minecraft:stone_brick_stairs[facing=north,half=bottom]",
      [coordKey(6, 2, 5)]: "minecraft:stone_bricks",
    });
    expect(prefab).not.toBeNull();
    expect(prefab!.sizeX).toBe(2);
    expect(prefab!.sizeY).toBe(1);
    expect(prefab!.sizeZ).toBe(1);

    const rotated = instantiatePrefab(prefab!, { x: 10, y: 0, z: 10 }, 1);
    const stair = rotated.find((r) =>
      r.blockState.startsWith("minecraft:stone_brick_stairs")
    );
    expect(stair?.blockState).toBe(
      "minecraft:stone_brick_stairs[facing=east,half=bottom]"
    );
  });

  it("stamps built-in Prefab with Undo support and imports blueprint regions as layers", () => {
    useEditorStore.getState().newProject();
    const layerId = useEditorStore.getState().activeLayerId;

    useEditorStore.getState().selectPrefabForStamp(BUILTIN_PREFABS[0].id);
    useEditorStore.getState().stampPrefabAt({ x: 0, y: 0, z: 0 });
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId]).length).toBe(
      BUILTIN_PREFABS[0].voxels.length
    );

    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(0);

    // Import blueprint regions
    const prevCount = useEditorStore.getState().layers.length;
    useEditorStore.getState().importRegionsAsLayers("ImportedKeep", [
      {
        name: "Tower",
        blocks: [
          {
            x: 0,
            y: 0,
            z: 0,
            block_id: "minecraft:stone_brick_stairs",
            properties: { facing: "west", half: "top" },
          },
        ],
      },
    ]);
    const st = useEditorStore.getState();
    expect(st.layers.length).toBe(prevCount + 1);
    const impLayer = st.layers[st.layers.length - 1];
    expect(st.layerVoxels[impLayer.id][coordKey(0, 0, 0)]).toBe(
      "minecraft:stone_brick_stairs[facing=west,half=top]"
    );
  });
});

describe("Block Catalog Expansion, Dynamic .jar Registration & Box Copy/Cut/Paste", () => {
  it("includes expanded lighting, stairs, walls, fences, trapdoors and registers dynamic jar blocks", () => {
    expect(getAllBlocks().length).toBeGreaterThanOrEqual(210);
    expect(getBlockDef("minecraft:lantern").shape).toBe("lantern");
    expect(getBlockDef("minecraft:soul_lantern").shape).toBe("lantern");
    expect(getBlockDef("minecraft:end_rod").shape).toBe("rod");
    expect(getBlockDef("minecraft:cherry_stairs").shape).toBe("stairs");
    expect(getBlockDef("minecraft:stone_brick_wall").shape).toBe("wall");
    expect(getBlockDef("minecraft:oak_trapdoor").shape).toBe("trapdoor");

    const added = registerDiscoveredJarBlocks([
      "copper_door_top", // should be skipped as sub-part suffix
      "sculk_catalyst", // should be registered dynamically
    ]);
    expect(added.some((b) => b.id === "minecraft:sculk_catalyst")).toBe(true);
    expect(added.some((b) => b.id === "minecraft:copper_door_top")).toBe(false);
  });

  it("copies, rotates, mirrors, pastes, and cuts a 3D selection box with full Undo", () => {
    useEditorStore.getState().newProject();
    const s = useEditorStore.getState();
    const layerId = s.activeLayerId;

    s.applyVoxelBatch(
      [{ x: 0, y: 0, z: 0 }],
      "minecraft:stone_brick_stairs[facing=north,half=bottom]"
    );
    s.applyVoxelBatch([{ x: 1, y: 0, z: 0 }], "minecraft:lantern[hanging=true]");

    // Select 2x1x1 box
    useEditorStore.getState().setSelectionBox({
      minX: 0,
      minY: 0,
      minZ: 0,
      maxX: 1,
      maxY: 0,
      maxZ: 0,
    });

    const comp = compositeLayers(
      useEditorStore.getState().layers,
      useEditorStore.getState().layerVoxels
    );
    useEditorStore.getState().copySelection(comp);
    expect(useEditorStore.getState().clipboard?.voxels).toHaveLength(2);

    // Rotate 90° CW and paste at (10, 0, 10)
    useEditorStore.getState().rotateClipboardCW();
    useEditorStore.getState().pasteClipboardAt({ x: 10, y: 0, z: 10 });

    const afterPaste = useEditorStore.getState().layerVoxels[layerId];
    // Stair rotated 90° CW: north -> east
    expect(
      Object.values(afterPaste).includes(
        "minecraft:stone_brick_stairs[facing=east,half=bottom]"
      )
    ).toBe(true);
    expect(Object.values(afterPaste).includes("minecraft:lantern[hanging=true]")).toBe(true);

    // Undo paste cleanly
    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(2);

    // Cut selection removes original 2 blocks and Undo restores them
    const comp2 = compositeLayers(
      useEditorStore.getState().layers,
      useEditorStore.getState().layerVoxels
    );
    useEditorStore.getState().cutSelection(comp2);
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(0);
    useEditorStore.getState().undo();
    expect(Object.keys(useEditorStore.getState().layerVoxels[layerId])).toHaveLength(2);
  });

  it("registers full discovered blockstates with official/fallback Chinese names, Creative categories, and favorites", () => {
    expect(translateBlockIdToZh("minecraft:weathered_cut_copper_stairs")).toBe(
      "锈蚀切制铜楼梯"
    );
    expect(translateBlockIdToZh("minecraft:red_glazed_terracotta")).toBe(
      "红色带釉陶瓦"
    );
    expect(classifyBlockCategory("minecraft:oak_fence_gate", "fence_gate")).toBe(
      "门窗栏杆与饰件"
    );
    expect(classifyBlockCategory("minecraft:redstone_repeater", "rail")).toBe(
      "红石与机关"
    );

    const res = registerDiscoveredBlocks([
      {
        id: "minecraft:waxed_weathered_cut_copper_stairs",
        zh_name: "涂蜡锈蚀切制铜楼梯",
        en_name: "Waxed Weathered Cut Copper Stairs",
        shape: "stairs",
        top: "weathered_cut_copper",
        bottom: "weathered_cut_copper",
        side: "weathered_cut_copper",
        all: "weathered_cut_copper",
      },
      {
        id: "minecraft:pale_oak_door",
        zh_name: null,
        en_name: "Pale Oak Door",
        shape: "door",
        top: "pale_oak_door_top",
        bottom: "pale_oak_door_bottom",
        side: "pale_oak_door_top",
        all: "pale_oak_door_top",
      },
    ]);
    expect(res.addedCount).toBe(2);
    expect(getBlockDef("minecraft:waxed_weathered_cut_copper_stairs").name).toBe(
      "涂蜡锈蚀切制铜楼梯"
    );
    expect(getBlockDef("minecraft:pale_oak_door").name).toBe("苍白橡木门");
    expect(getBlockDef("minecraft:pale_oak_door").category).toBe("门窗栏杆与饰件");

    // Toggle favorite
    const beforeFav = useEditorStore.getState().favoriteBlockIds.includes("minecraft:pale_oak_door");
    useEditorStore.getState().toggleFavoriteBlock("minecraft:pale_oak_door");
    expect(useEditorStore.getState().favoriteBlockIds.includes("minecraft:pale_oak_door")).toBe(
      !beforeFav
    );
  });

  it("evaluates all built-in architectural starter templates into non-empty 3D structures", () => {
    expect(EXTRA_STARTER_TEMPLATES.length).toBe(2);
    for (const tpl of EXTRA_STARTER_TEMPLATES) {
      const comp = compositeLayers(tpl.layers, tpl.layerVoxels, tpl.layerFeatures);
      expect(comp.totalBlocks).toBeGreaterThan(100);
      expect(comp.bounds).not.toBeNull();
    }
  });
});

describe("V1.1: AI MCP CAD Executor, Structural Health Check & Lock Guard", () => {
  it("executes a multi-step layered CAD batch, inspects ASCII slice, checks floating blocks, and enforces layer lock", async () => {
    await executeMcpTool("new_project", { projectName: "AI_Test_House" });

    // 1. Batch build: solid floor + hollow walls + parametric door cut
    const batchRes = await executeMcpTool("execute_build_batch", {
      steps: [
        {
          tool: "draw_on_datum",
          args: {
            axis: "Y",
            offset: 0,
            shape: "rect",
            u0: 0,
            v0: 0,
            u1: 4,
            v1: 4,
            filled: true,
            extrudeHeight: 1,
            blockState: "minecraft:stone_bricks",
          },
        },
        {
          tool: "create_layer",
          args: { name: "AI_Walls", kind: "voxel", blendMode: "overwrite" },
        },
        {
          tool: "draw_on_datum",
          args: {
            axis: "Y",
            offset: 1,
            shape: "rect",
            u0: 0,
            v0: 0,
            u1: 4,
            v1: 4,
            filled: false,
            extrudeHeight: 3,
            blockState: "minecraft:oak_planks",
          },
        },
        {
          tool: "create_layer",
          args: { name: "AI_DoorCut", kind: "parametric", blendMode: "overwrite" },
        },
        {
          tool: "add_or_update_feature",
          args: {
            name: "FrontDoorCut",
            operation: "extrude_cut",
            shape: "rect",
            datumAxis: "Z",
            datumOffset: 4,
            u0: 2,
            v0: 1,
            u1: 2,
            v1: 2,
            filled: true,
            extrudeHeight: 1,
          },
        },
      ],
    });
    expect(batchRes.ok).toBe(true);

    // 2. Inspect slice Y=1: doorway at (2, 4) must be carved empty ('.')
    const sliceRes = await executeMcpTool("inspect_datum_slice", {
      axis: "Y",
      offset: 1,
    });
    expect(sliceRes.ok).toBe(true);
    const sliceData = sliceRes.data as { blockCountOnSlice: number; ascii: string };
    expect(sliceData.blockCountOnSlice).toBe(15); // 16 perimeter wall - 1 door opening

    // 3. Structural health: grounded building should be healthy
    const healthOk = await executeMcpTool("check_structure_health", {});
    expect((healthOk.data as { healthy: boolean }).healthy).toBe(true);

    // Add a floating block high in the air -> health check must catch it!
    const wallLayer = useEditorStore
      .getState()
      .layers.find((l) => l.name === "AI_Walls")!;
    await executeMcpTool("place_blocks", {
      layerId: wallLayer.id,
      blocks: [{ x: 2, y: 12, z: 2, blockState: "minecraft:lantern[hanging=true]" }],
    });
    const healthFloat = await executeMcpTool("check_structure_health", {});
    const floatReport = healthFloat.data as {
      healthy: boolean;
      floatingBlockCount: number;
    };
    expect(floatReport.healthy).toBe(false);
    expect(floatReport.floatingBlockCount).toBe(1);

    // 4. Locking a layer MUST prevent AI writes
    useEditorStore.getState().toggleLayerLocked(wallLayer.id);
    const lockedAttempt = await executeMcpTool("place_blocks", {
      layerId: wallLayer.id,
      blocks: [{ x: 0, y: 10, z: 0, blockState: "minecraft:stone" }],
    });
    expect(lockedAttempt.ok).toBe(false);
  });
});

describe("V1.2: Style DNA Engine, Aesthetic Scorecard, 3D Part Manipulation & MCP v1.2", () => {
  it("extracts Style DNA from schematic blocks with palette, micro-detail density, and adjacency motifs", () => {
    const blocks = [
      // Ground & walls
      { x: 0, y: 0, z: 0, block_id: "minecraft:stone_bricks" },
      { x: 1, y: 0, z: 0, block_id: "minecraft:stone_bricks" },
      { x: 2, y: 0, z: 0, block_id: "minecraft:stone_bricks" },
      { x: 0, y: 1, z: 0, block_id: "minecraft:quartz_block" },
      { x: 1, y: 1, z: 0, block_id: "minecraft:light_blue_stained_glass_pane" },
      { x: 2, y: 1, z: 0, block_id: "minecraft:quartz_block" },
      // Stairs, slabs, walls, lighting micro-detail
      { x: 0, y: 2, z: 0, block_id: "minecraft:quartz_stairs[facing=north,half=top]" },
      { x: 1, y: 2, z: 0, block_id: "minecraft:quartz_slab[type=top]" },
      { x: 2, y: 2, z: 0, block_id: "minecraft:diorite_wall" },
      { x: 1, y: 3, z: 0, block_id: "minecraft:glowstone" },
    ];
    const dna = extractStyleDnaFromBlocks("Test_Baroque", null, blocks, ["Baroque"]);
    expect(dna.totalBlocks).toBe(10);
    expect(dna.dimensions.sizeX).toBe(3);
    expect(dna.dimensions.sizeY).toBe(4);
    expect(dna.dimensions.sizeZ).toBe(1);
    expect(dna.microDetail.stairsCount).toBe(1);
    expect(dna.microDetail.slabCount).toBe(1);
    expect(dna.microDetail.wallCount).toBe(1);
    expect(dna.microDetail.paneBarsCount).toBe(1);
    expect(dna.microDetail.lightingCount).toBe(1);
    expect(dna.microDetail.detailRatioPercent).toBe(50);
    expect(dna.topMotifs.length).toBeGreaterThan(0);

    const md = formatStyleDnaAsMarkdown(dna);
    expect(md).toContain("Test_Baroque");
    expect(md).toContain("50%");
  });

  it("scores structural + aesthetic quality and flags MC 26.3 legacy minecraft:chain", () => {
    const layers: LayerMeta[] = [
      {
        id: "l1",
        name: "Main",
        kind: "voxel",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
    ];
    const voxels: Record<string, Record<string, string>> = { l1: {} };
    // Build a 10x7x4 flat stone box (>150 blocks) with zero micro-details + 1 legacy minecraft:chain
    for (let x = 0; x < 10; x++) {
      for (let y = 0; y < 7; y++) {
        for (let z = 0; z < 4; z++) {
          if (x === 0 || x === 9 || y === 0 || z === 0 || z === 3) {
            voxels.l1[coordKey(x, y, z)] = "minecraft:stone";
          }
        }
      }
    }
    voxels.l1[coordKey(0, 6, 4)] = "minecraft:chain";

    const comp = compositeLayers(layers, voxels);
    const report = checkStructureHealth(comp, 5023);
    expect(report.floatingBlockCount).toBe(0);
    expect(report.healthy).toBe(false);
    expect(
      report.incompatibleBlocks.some(
        (b) =>
          b.blockId === "minecraft:chain" &&
          b.suggestedBlockId === "minecraft:iron_chain"
      )
    ).toBe(true);
    expect(report.flatWallPenaltyCount).toBeGreaterThan(0);
    expect(report.architectureScore).toBeLessThan(85);
    expect(report.suggestions.length).toBeGreaterThan(0);
  });

  it("supports 3D Magic Wand select, Move/Alt-Clone translate, in-place Rotate/Mirror, Extract Layer, Save Prefab, and Batch Material Replace with Undo", async () => {
    useEditorStore.getState().newProject();
    const s = useEditorStore.getState();
    const baseLayerId = s.activeLayerId;

    // Build a small 2-block connected stair-and-gold assembly at (0,0,0)-(1,0,0), plus a distant separate block at (10,0,10)
    s.applyVoxelBatch(
      [{ x: 0, y: 0, z: 0 }],
      "minecraft:quartz_stairs[facing=north,half=bottom]"
    );
    s.applyVoxelBatch([{ x: 1, y: 0, z: 0 }], "minecraft:raw_gold_block");
    s.applyVoxelBatch([{ x: 10, y: 0, z: 10 }], "minecraft:stone_bricks");

    const getComp = () => {
      const st = useEditorStore.getState();
      return compositeLayers(st.layers, st.layerVoxels, st.layerFeatures);
    };

    // 1. Magic Wand selects ONLY the 2 connected blocks, not the distant block
    const wandCount = useEditorStore
      .getState()
      .selectConnectedPartAt({ x: 0, y: 0, z: 0 }, getComp());
    expect(wandCount).toBe(2);
    expect(useEditorStore.getState().selectionKeys).toHaveLength(2);

    // 2. Translate (Move) by (+3, +1, 0)
    const moved = useEditorStore
      .getState()
      .translateSelection(getComp(), 3, 1, 0, false);
    expect(moved).toBe(2);
    expect(useEditorStore.getState().layerVoxels[baseLayerId][coordKey(0, 0, 0)]).toBeUndefined();
    expect(useEditorStore.getState().layerVoxels[baseLayerId][coordKey(3, 1, 0)]).toBe(
      "minecraft:quartz_stairs[facing=north,half=bottom]"
    );

    // 3. Alt-Clone translate by (0, 0, +4) keeps original at (3,1,0) AND creates clone at (3,1,4)
    const cloned = useEditorStore
      .getState()
      .translateSelection(getComp(), 0, 0, 4, true);
    expect(cloned).toBe(2);
    expect(useEditorStore.getState().layerVoxels[baseLayerId][coordKey(3, 1, 0)]).toBe(
      "minecraft:quartz_stairs[facing=north,half=bottom]"
    );
    expect(useEditorStore.getState().layerVoxels[baseLayerId][coordKey(3, 1, 4)]).toBe(
      "minecraft:quartz_stairs[facing=north,half=bottom]"
    );

    // 4. In-place 90° CW rotate of the cloned selection rotates stair facing north -> east
    const rotCount = useEditorStore
      .getState()
      .transformSelectionInPlace(getComp(), "rotate_cw");
    expect(rotCount).toBe(2);
    const hasEastStair = Object.values(
      useEditorStore.getState().layerVoxels[baseLayerId]
    ).includes("minecraft:quartz_stairs[facing=east,half=bottom]");
    expect(hasEastStair).toBe(true);

    // 5. Batch replace raw_gold_block -> glowstone across all_visible (2 instances) and quartz_stairs -> deepslate_brick_stairs preserving properties
    const repGold = await executeMcpTool("replace_blocks", {
      fromBlockId: "minecraft:raw_gold_block",
      toBlockId: "minecraft:glowstone",
      scope: "all_visible",
    });
    expect(repGold.ok).toBe(true);
    expect((repGold.data as { replacedCount: number }).replacedCount).toBe(2);

    const repStair = await executeMcpTool("replace_blocks", {
      fromBlockId: "minecraft:quartz_stairs",
      toBlockId: "minecraft:deepslate_brick_stairs",
      scope: "all_visible",
      preserveProperties: true,
    });
    expect(repStair.ok).toBe(true);
    expect(
      Object.values(useEditorStore.getState().layerVoxels[baseLayerId]).includes(
        "minecraft:deepslate_brick_stairs[facing=east,half=bottom]"
      )
    ).toBe(true);

    // Undo stair replace restores quartz_stairs atomically
    useEditorStore.getState().undo();
    expect(
      Object.values(useEditorStore.getState().layerVoxels[baseLayerId]).includes(
        "minecraft:quartz_stairs[facing=east,half=bottom]"
      )
    ).toBe(true);

    // 6. MCP v1.2 tools: get_architect_rules, list_style_dna, extract_prefab_from_box
    const rulesRes = await executeMcpTool("get_architect_rules", {});
    expect(rulesRes.ok).toBe(true);
    expect((rulesRes.data as { markdown: string }).markdown).toContain("AI 建筑大师工程规划规范");

    const prefabRes = await executeMcpTool("extract_prefab_from_box", {
      minX: 2,
      minY: 0,
      minZ: -1,
      maxX: 5,
      maxY: 2,
      maxZ: 2,
      name: "MCP_Extracted_Unit",
    });
    expect(prefabRes.ok).toBe(true);
    expect((prefabRes.data as { voxelCount: number }).voxelCount).toBe(2);
  });
});

describe("V1.3: Same-Color Texture Randomizer, Planar Wand, Box Fine-Tune, Array, 3D Symmetry, Generators & Poster", () => {
  it("recommends CIELAB same-color & shape-matched blocks and runs uniform/cluster/gradient_y preserving BlockStates", () => {
    const stoneRecs = suggestSimilarColorBlocks("minecraft:stone_bricks", 5);
    expect(stoneRecs.length).toBeGreaterThanOrEqual(3);
    expect(stoneRecs[0].blockId).toBe("minecraft:stone_bricks");
    expect(stoneRecs.every((r) => r.shape === "cube" || r.shape === "pillar")).toBe(true);

    const stairRecs = suggestSimilarColorBlocks("minecraft:stone_brick_stairs", 4);
    expect(stairRecs.every((r) => r.shape === "stairs")).toBe(true);

    const wall = [];
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 6; y++) {
        wall.push({
          x,
          y,
          z: 0,
          blockId: "minecraft:stone_brick_stairs[facing=north,half=bottom]",
        });
      }
    }
    const palette = stairRecs.slice(0, 3).map((r) => ({
      blockId: r.blockId,
      weight: 33,
    }));

    for (const pattern of ["uniform", "cluster", "gradient_y"] as const) {
      const res = computeRandomizedVoxels(wall, {
        palette,
        pattern,
        seed: 12345,
        preserveProperties: true,
      });
      expect(res).toHaveLength(wall.length);
      expect(res.every((v) => v.nextBlockState.includes("facing=north"))).toBe(true);
      expect(res.every((v) => v.nextBlockState.includes("half=bottom"))).toBe(true);
    }
  });

  it("selects planar wall via selectPlanarSurfaceAt, fine-tunes & trims bounds, mirrors 3D edits, and runs linear/radial arrays", async () => {
    useEditorStore.getState().newProject();
    const s = useEditorStore.getState();
    const layerId = s.activeLayerId;

    // Build a 5x4 stone_bricks wall on Z=0 plus an adjacent oak pillar at Z=1
    const wallCoords = [];
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 4; y++) {
        wallCoords.push({ x, y, z: 0 });
      }
    }
    s.applyVoxelBatch(wallCoords, "minecraft:stone_bricks");
    useEditorStore
      .getState()
      .applyVoxelBatch([{ x: 2, y: 0, z: 1 }], "minecraft:oak_planks");

    const getComp = () => {
      const st = useEditorStore.getState();
      return compositeLayers(st.layers, st.layerVoxels, st.layerFeatures);
    };

    // Planar surface wand on Z=0 selects ONLY the 20 coplanar stone_bricks blocks!
    const planeCount = useEditorStore
      .getState()
      .selectPlanarSurfaceAt({ x: 2, y: 1, z: 0 }, "Z", getComp(), true);
    expect(planeCount).toBe(20);

    // Adjust bounds oversized and trim tightly back to content
    useEditorStore.getState().setSelectionBox({
      minX: -5,
      minY: -2,
      minZ: -2,
      maxX: 10,
      maxY: 10,
      maxZ: 5,
    });
    expect(useEditorStore.getState().trimSelectionToContent(getComp())).toBe(true);
    expect(useEditorStore.getState().selectionBox).toEqual({
      minX: 0,
      minY: 0,
      minZ: 0,
      maxX: 4,
      maxY: 3,
      maxZ: 1,
    });

    // 3D Real-Time Mirror Symmetry along X=0 mirrors stairs with flipped facing!
    useEditorStore
      .getState()
      .updateSymmetry3D({ mirrorX: true, mirrorZ: false, axisX: 0 });
    useEditorStore
      .getState()
      .applyVoxelBatch(
        [{ x: 3, y: 5, z: 0 }],
        "minecraft:oak_stairs[facing=east,half=bottom]",
        "SymStair",
        true
      );
    expect(useEditorStore.getState().layerVoxels[layerId][coordKey(-3, 5, 0)]).toBe(
      "minecraft:oak_stairs[facing=west,half=bottom]"
    );
    useEditorStore.getState().updateSymmetry3D({ mirrorX: false, mirrorZ: false });

    // MCP v1.3: randomize_surface, array_copy_box, generate_architectural_element
    const randRes = await executeMcpTool("randomize_surface", {
      minX: 0,
      minY: 0,
      minZ: 0,
      maxX: 4,
      maxY: 3,
      maxZ: 0,
      sourceBlockId: "minecraft:stone_bricks",
      pattern: "cluster",
      seed: 77,
    });
    expect(randRes.ok).toBe(true);
    expect((randRes.data as { modifiedCount: number }).modifiedCount).toBeGreaterThan(0);

    const arrRes = await executeMcpTool("array_copy_box", {
      minX: 2,
      minY: 0,
      minZ: 1,
      maxX: 2,
      maxY: 0,
      maxZ: 1,
      mode: "linear",
      count: 3,
      stepX: 2,
      stepY: 0,
      stepZ: 0,
    });
    expect(arrRes.ok).toBe(true);
    expect((arrRes.data as { placedCount: number }).placedCount).toBe(3);

    const genRes = await executeMcpTool("generate_architectural_element", {
      element: "roof",
      originX: 0,
      originY: 10,
      originZ: 0,
      layerName: "MCP_Onion_Dome",
      params: { style: "onion_dome", spanX: 7, spanZ: 7, height: 8 },
    });
    expect(genRes.ok).toBe(true);
    expect((genRes.data as { placedCount: number }).placedCount).toBeGreaterThan(30);
  });

  it("generates all 4 architectural elements and compiles an offline HTML construction guide", () => {
    const roof = generateRoof({
      originX: 0,
      originY: 0,
      originZ: 0,
      style: "gable",
      spanX: 9,
      spanZ: 11,
      height: 5,
    });
    const arch = generateArch({
      originX: 0,
      originY: 0,
      originZ: 0,
      style: "gothic",
      axis: "X",
      span: 9,
      height: 9,
      depth: 2,
    });
    const spiral = generateSpiralStaircase({
      originX: 0,
      originY: 0,
      originZ: 0,
      radius: 3,
      height: 8,
    });
    const tree = generateOrganicTree({
      originX: 0,
      originY: 0,
      originZ: 0,
      style: "pine",
      height: 10,
      canopyRadius: 4,
      seed: 9,
    });

    expect(roof.length).toBeGreaterThan(50);
    expect(arch.length).toBeGreaterThan(40);
    expect(spiral.length).toBeGreaterThan(40);
    expect(tree.length).toBeGreaterThan(40);

    // Verify HTML construction guide generation
    useEditorStore.getState().newProject();
    useEditorStore.getState().applyGeneratedVoxels(arch, "TestArch");
    const st = useEditorStore.getState();
    const comp = compositeLayers(st.layers, st.layerVoxels, st.layerFeatures);
    const health = checkStructureHealth(comp, 5023);
    const html = buildConstructionGuideHtml(comp, "GothicArch", "26.3", health, {
      iso: null,
      front: null,
      right: null,
      top: null,
    });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("GothicArch");
    expect(html).toContain("<svg");
  });
});

describe("v1.4.0 SolidWorks Unified Layer & Engineering Features", () => {
  it("rasterizes ellipse, polygon, arch, and bezier curves without gaps", () => {
    const el = rasterizeEllipse(0, 0, 6, 3, false);
    expect(el.length).toBeGreaterThan(16);

    const hex = rasterizePolygon(0, 0, 5, 6, 0, true);
    expect(hex.length).toBeGreaterThan(40);

    const archHollow = rasterizeArch(-4, 0, 4, 6, "semicircle", false);
    const archFilled = rasterizeArch(-4, 0, 4, 6, "pointed", true);
    expect(archHollow.length).toBeGreaterThan(12);
    expect(archFilled.length).toBeGreaterThan(archHollow.length);

    const bez = rasterizeBezierCurve({ u: -6, v: 0 }, { u: 0, v: 6 }, { u: 6, v: 0 }, false);
    expect(bez.length).toBeGreaterThanOrEqual(13);
  });

  it("evaluates unified hybrid layers: manual voxels + features + erase override + bake", () => {
    const dY = DEFAULT_DATUMS[0];
    const feat = createDefaultFeature("rect", dY, "minecraft:stone_bricks", "extrude");
    feat.u0 = 0;
    feat.v0 = 0;
    feat.u1 = 2;
    feat.v1 = 2;
    feat.filled = true;
    feat.extrudeHeight = 2;

    const manual: Record<string, string> = {
      [coordKey(10, 0, 10)]: "minecraft:oak_planks",
      [coordKey(1, 0, 1)]: ERASE_MARKER,
    };

    const evaluated = evaluateUnifiedLayer(manual, [feat]);
    expect(evaluated[coordKey(10, 0, 10)]).toBe("minecraft:oak_planks");
    expect(evaluated[coordKey(0, 0, 0)]).toBe("minecraft:stone_bricks");
    expect(evaluated[coordKey(1, 0, 1)]).toBeUndefined();

    // Verify store bakeLayerFeatures merges everything cleanly
    useEditorStore.getState().newProject();
    const lid = useEditorStore.getState().activeLayerId;
    useEditorStore.getState().applyVoxelBatch([{ x: 10, y: 0, z: 10 }], "minecraft:oak_planks", "Manual");
    useEditorStore.getState().addParametricFeature(lid, feat);
    useEditorStore.getState().bakeLayerFeatures(lid);
    const after = useEditorStore.getState();
    expect(after.layerFeatures[lid]).toHaveLength(0);
    expect(after.layerVoxels[lid][coordKey(10, 0, 10)]).toBe("minecraft:oak_planks");
    expect(after.layerVoxels[lid][coordKey(0, 0, 0)]).toBe("minecraft:stone_bricks");
  });

  it("evaluates Draft Extrude, Revolve, Loft, Sweep, and Chinese Roof Curve", () => {
    const dY = DEFAULT_DATUMS[0];

    const draft = createDefaultFeature("rect", dY, "minecraft:stone_bricks", "extrude");
    draft.u0 = -4;
    draft.v0 = -4;
    draft.u1 = 4;
    draft.v1 = 4;
    draft.filled = true;
    draft.extrudeHeight = 5;
    draft.draftPerStep = -0.15;
    const draftPts = evaluateParametricFeature(draft);
    expect(draftPts.length).toBeGreaterThan(100);

    const rev = createDefaultFeature("line", DEFAULT_DATUMS[1], "minecraft:quartz_block", "revolve");
    rev.u0 = 3;
    rev.v0 = 0;
    rev.u1 = 3;
    rev.v1 = 4;
    rev.revolveAxis = "Y";
    rev.revolveAngleDeg = 360;
    expect(evaluateParametricFeature(rev).length).toBeGreaterThan(40);

    const loft = createDefaultFeature("rect", dY, "minecraft:deepslate_bricks", "loft");
    loft.u0 = -4;
    loft.v0 = -4;
    loft.u1 = 4;
    loft.v1 = 4;
    loft.loftTopShape = "circle";
    loft.loftTopScale = 0.5;
    loft.extrudeHeight = 6;
    expect(evaluateParametricFeature(loft).length).toBeGreaterThan(60);

    const sweep = createDefaultFeature("bezier", dY, "minecraft:oak_planks", "sweep");
    sweep.u0 = -4;
    sweep.v0 = 0;
    sweep.u1 = 4;
    sweep.v1 = 0;
    sweep.ctrlU = 0;
    sweep.ctrlV = 4;
    sweep.sweepProfileRadius = 1;
    expect(evaluateParametricFeature(sweep).length).toBeGreaterThan(20);

    const roof = createDefaultFeature("rect", dY, "minecraft:deepslate_tiles", "roof_curve");
    roof.u0 = -5;
    roof.v0 = -5;
    roof.u1 = 5;
    roof.v1 = 5;
    roof.extrudeHeight = 6;
    roof.roofLayout = "pyramidal";
    roof.roofCurvePreset = "juzhe";
    roof.roofCornerLift = 2;
    roof.roofRidgeBlock = "minecraft:stone_bricks";
    const roofMap = evaluateUnifiedLayer({}, [roof]);
    const values = Object.values(roofMap);
    expect(values).toContain("minecraft:deepslate_tiles");
    expect(values).toContain("minecraft:stone_bricks");
  });

  it("applies Shell, Chamfer, 4-Quadrant Radial Mirror (with stair facing), and Pattern to manual voxels", () => {
    const dY = DEFAULT_DATUMS[0];
    // Solid 5x5x5 cube -> Shell hollowing
    const solid: Record<string, string> = {};
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        for (let z = 0; z < 5; z++) {
          solid[coordKey(x, y, z)] = "minecraft:stone";
        }
      }
    }
    const shell = createDefaultFeature("rect", dY, "minecraft:stone", "shell");
    shell.shellThickness = 1;
    shell.shellOpenBottom = true;
    const shelled = evaluateUnifiedLayer(solid, [shell]);
    expect(Object.keys(shelled).length).toBeLessThan(125);
    expect(shelled[coordKey(2, 2, 2)]).toBeUndefined(); // interior hollowed
    expect(shelled[coordKey(2, 0, 2)]).toBeUndefined(); // bottom open

    const chamfer = createDefaultFeature("rect", dY, "minecraft:stone", "chamfer_fillet");
    chamfer.bevelMode = "chamfer";
    chamfer.bevelRadius = 2;
    chamfer.bevelEdges = "vertical";
    const chamfered = evaluateUnifiedLayer(solid, [chamfer]);
    expect(chamfered[coordKey(0, 2, 0)]).toBeUndefined(); // corner cut

    // 4-Quadrant Mirror on a single stair voxel at (2, 0, -3) facing north
    const quadrant: Record<string, string> = {
      [coordKey(2, 0, -3)]: "minecraft:oak_stairs[facing=north,half=bottom]",
    };
    const radial4 = createDefaultFeature("rect", dY, "minecraft:stone", "mirror");
    radial4.mirrorMode = "radial4";
    radial4.mirrorCenterX = 0;
    radial4.mirrorCenterZ = 0;
    const mirrored = evaluateUnifiedLayer(quadrant, [radial4]);
    expect(Object.keys(mirrored)).toHaveLength(4);
    expect(mirrored[coordKey(3, 0, 2)]).toBe("minecraft:oak_stairs[facing=east,half=bottom]");
    expect(mirrored[coordKey(-2, 0, 3)]).toBe("minecraft:oak_stairs[facing=south,half=bottom]");
    expect(mirrored[coordKey(-3, 0, -2)]).toBe("minecraft:oak_stairs[facing=west,half=bottom]");

    // Linear 3D Pattern
    const pat = createDefaultFeature("rect", dY, "minecraft:stone", "pattern");
    pat.patternMode = "linear";
    pat.patternCount = 3;
    pat.patternStepX = 10;
    pat.patternStepY = 0;
    pat.patternStepZ = 0;
    const patterned = evaluateUnifiedLayer(quadrant, [pat]);
    expect(patterned[coordKey(12, 0, -3)]).toBeDefined();
    expect(patterned[coordKey(22, 0, -3)]).toBeDefined();
  });

  it("allows MCP add_or_update_feature on regular unified layers + bake_layer_features", async () => {
    useEditorStore.getState().newProject();
    const res1 = await executeMcpTool("add_or_update_feature", {
      name: "MCP举折屋顶",
      operation: "roof_curve",
      u0: -4,
      v0: -4,
      u1: 4,
      v1: 4,
      extrudeHeight: 5,
      roofLayout: "pyramidal",
      roofCurvePreset: "juzhe",
      blockState: "minecraft:deepslate_tiles",
    });
    expect(res1.ok).toBe(true);

    const res2 = await executeMcpTool("bake_layer_features", {});
    expect(res2.ok).toBe(true);
    const data = res2.data as { bakedBlocks: number };
    expect(data.bakedBlocks).toBeGreaterThan(50);
  });
});
