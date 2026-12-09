import { formatRulesAsMarkdown } from "./architectRules";
import { getBlockDef, normalizeBlockIdForDataVersion } from "./blocks";
import { parseBlockState } from "./blockStates";
import { DatumAxis, DatumPlane, Vec3i } from "./datum";
import {
  ArchStyle as SketchArchStyle,
  ArrayMode,
  BevelEdges,
  BevelMode,
  FeatureOperation,
  FeatureShape,
  LoftEasing,
  MirrorMode,
  ParametricFeature,
  PatternMode,
  RoofCurvePreset,
  RoofLayout,
  createDefaultFeature,
} from "./parametric";
import { createPrefabFromVoxelMap } from "./prefabs";
import {
  extrudePlanePoints,
  rasterizeArch,
  rasterizeBezierCurve,
  rasterizeCircle,
  rasterizeEllipse,
  rasterizeLine,
  rasterizePolygon,
  rasterizeRect,
} from "./sketchAlgorithms";
import {
  checkStructureHealth,
  renderDatumSliceAscii,
} from "./structureHealth";
import {
  extractStyleDnaFromBlocks,
  formatStyleDnaAsMarkdown,
} from "./styleDna";
import {
  ArchStyle,
  RoofStyle,
  TreeStyle,
  generateArch,
  generateOrganicTree,
  generateRoof,
  generateSpiralStaircase,
} from "./structureGenerators";
import {
  RandomizePaletteEntry,
  RandomizePattern,
  suggestSimilarColorBlocks,
} from "./surfaceRandomizer";
import {
  ExportBlockEntry,
  ExportRegionInput,
  exportLitematicFile,
  exportMultiFormatFile,
  importBlueprintFile,
  saveStyleLibraryJson,
} from "./tauriBridge";
import {
  Capture3DPreset,
  captureViewport2DPng,
  captureViewport3DPng,
} from "./viewportCapture";
import {
  BlendMode,
  LayerKind,
  compositeLayers,
  parseCoordKey,
} from "./voxelEngine";
import { useEditorStore } from "../store/editorStore";

export interface McpImageAttachment {
  label: string;
  mimeType: "image/png";
  data: string; // raw base64 PNG
}

export interface McpToolResponse {
  ok: boolean;
  data?: unknown;
  images?: McpImageAttachment[];
  error?: string;
}

export interface AiLogEntry {
  id: string;
  time: string;
  tool: string;
  ok: boolean;
  summary: string;
  durationMs: number;
}

const aiLogListeners = new Set<() => void>();
let aiLogs: AiLogEntry[] = [];

export function getAiLogs(): AiLogEntry[] {
  return aiLogs;
}

export function clearAiLogs() {
  aiLogs = [];
  aiLogListeners.forEach((fn) => fn());
}

export function subscribeAiLogs(fn: () => void): () => void {
  aiLogListeners.add(fn);
  return () => aiLogListeners.delete(fn);
}

function appendAiLog(entry: AiLogEntry) {
  aiLogs = [entry, ...aiLogs].slice(0, 60);
  aiLogListeners.forEach((fn) => fn());
}

function getCurrentComposite() {
  const s = useEditorStore.getState();
  return compositeLayers(s.layers, s.layerVoxels, s.layerFeatures);
}

function waitAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    } else {
      setTimeout(resolve, 16);
    }
  });
}

async function runSingleTool(
  tool: string,
  args: Record<string, unknown>
): Promise<McpToolResponse> {
  const store = useEditorStore.getState();

  switch (tool) {
    case "get_project_state": {
      const comp = getCurrentComposite();
      const topBom = Array.from(comp.blockCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 25)
        .map(([blockId, count]) => ({
          blockId,
          name: getBlockDef(blockId).name,
          count,
        }));
      return {
        ok: true,
        data: {
          projectName: store.projectName,
          mcVersion: store.mcVersion,
          activeDatumId: store.activeDatumId,
          datums: store.datums.map((d) => ({
            id: d.id,
            name: d.name,
            axis: d.axis,
            offset: d.offset,
            visible: d.visible,
          })),
          activeLayerId: store.activeLayerId,
          layers: store.layers.map((l) => ({
            id: l.id,
            name: l.name,
            kind: "unified",
            visible: l.visible,
            locked: l.locked,
            ghostXRay: l.ghostXRay,
            blendMode: l.blendMode,
            maskTargetBlock: l.maskTargetBlock,
            blockCount: Object.keys(store.layerVoxels[l.id] ?? {}).length,
            features: (store.layerFeatures[l.id] ?? []).map((f) => ({
              id: f.id,
              name: f.name,
              enabled: f.enabled,
              operation: f.operation,
              shape: f.shape,
              datumAxis: f.datumAxis,
              datumOffset: f.datumOffset,
              extrudeHeight: f.extrudeHeight,
              arrayMode: f.arrayMode,
              blockState: f.blockState,
            })),
          })),
          prefabs: store.prefabs.map((p) => ({
            id: p.id,
            name: p.name,
            size: [p.sizeX, p.sizeY, p.sizeZ],
          })),
          totalBlocks: comp.totalBlocks,
          bounds: comp.bounds,
          topBom,
        },
      };
    }

    case "new_project": {
      store.newProject();
      if (typeof args.projectName === "string" && args.projectName.trim()) {
        useEditorStore.getState().setProjectMeta(args.projectName.trim(), null);
      }
      return {
        ok: true,
        data: { projectName: useEditorStore.getState().projectName },
      };
    }

    case "inspect_datum_slice": {
      const axis = (args.axis as DatumAxis) || "Y";
      const offset = Number(args.offset ?? 0);
      const comp = getCurrentComposite();
      return {
        ok: true,
        data: renderDatumSliceAscii(comp, axis, offset),
      };
    }

    case "create_datum": {
      const axis = (args.axis as DatumAxis) || "Y";
      const offset = Number(args.offset ?? 0);
      const name = typeof args.name === "string" ? args.name : undefined;
      store.addDatum(axis, offset, name);
      const next = useEditorStore.getState();
      const created = next.datums.find((d) => d.id === next.activeDatumId);
      return { ok: true, data: created };
    }

    case "create_layer": {
      const name = typeof args.name === "string" ? args.name : undefined;
      const blendMode = (args.blendMode as BlendMode) || "overwrite";
      const kind = (args.kind as LayerKind) || "unified";
      store.addLayer(name, blendMode, kind);
      const next = useEditorStore.getState();
      if (typeof args.maskTargetBlock === "string" && blendMode === "mask_replace") {
        next.setLayerMaskTarget(next.activeLayerId, args.maskTargetBlock);
      }
      const created = useEditorStore
        .getState()
        .layers.find((l) => l.id === useEditorStore.getState().activeLayerId);
      return { ok: true, data: created };
    }

    case "update_layer": {
      const layerId =
        typeof args.layerId === "string" ? args.layerId : store.activeLayerId;
      const target = store.layers.find((l) => l.id === layerId);
      if (!target) return { ok: false, error: `找不到图层 ID: ${layerId}` };

      if (args.activate === true) store.setActiveLayer(layerId);
      if (typeof args.visible === "boolean" && args.visible !== target.visible) {
        store.toggleLayerVisible(layerId);
      }
      if (typeof args.ghostXRay === "boolean" && args.ghostXRay !== target.ghostXRay) {
        store.toggleLayerGhost(layerId);
      }
      if (typeof args.blendMode === "string") {
        store.setLayerBlendMode(layerId, args.blendMode as BlendMode);
      }
      if (typeof args.maskTargetBlock === "string") {
        store.setLayerMaskTarget(layerId, args.maskTargetBlock);
      }
      if (typeof args.name === "string" && args.name.trim()) {
        store.renameLayer(layerId, args.name.trim());
      }
      return {
        ok: true,
        data: useEditorStore.getState().layers.find((l) => l.id === layerId),
      };
    }

    case "add_or_update_feature": {
      const layerId =
        typeof args.layerId === "string" ? args.layerId : store.activeLayerId;
      const layer = store.layers.find((l) => l.id === layerId);
      if (!layer) return { ok: false, error: `找不到图层: ${layerId}` };
      if (layer.locked) return { ok: false, error: `图层「${layer.name}」已锁定，AI 无权修改` };

      const buildFeaturePatch = (): Partial<ParametricFeature> => {
        const patch: Partial<ParametricFeature> = {};
        if (typeof args.name === "string") patch.name = args.name;
        if (typeof args.enabled === "boolean") patch.enabled = args.enabled;
        if (typeof args.operation === "string") patch.operation = args.operation as FeatureOperation;
        if (typeof args.shape === "string") patch.shape = args.shape as FeatureShape;
        if (typeof args.datumAxis === "string") patch.datumAxis = args.datumAxis as DatumAxis;
        if (args.datumOffset !== undefined) patch.datumOffset = Number(args.datumOffset);
        if (args.u0 !== undefined) patch.u0 = Number(args.u0);
        if (args.v0 !== undefined) patch.v0 = Number(args.v0);
        if (args.u1 !== undefined) patch.u1 = Number(args.u1);
        if (args.v1 !== undefined) patch.v1 = Number(args.v1);
        if (args.cu !== undefined) patch.cu = Number(args.cu);
        if (args.cv !== undefined) patch.cv = Number(args.cv);
        if (args.radius !== undefined) patch.radius = Number(args.radius);
        if (typeof args.evenCenter === "boolean") patch.evenCenter = args.evenCenter;
        if (args.rx !== undefined) patch.rx = Number(args.rx);
        if (args.rv !== undefined) patch.rv = Number(args.rv);
        if (args.polygonSides !== undefined) patch.polygonSides = Number(args.polygonSides);
        if (args.polygonRotation !== undefined) patch.polygonRotation = Number(args.polygonRotation);
        if (typeof args.archStyle === "string") patch.archStyle = args.archStyle as SketchArchStyle;
        if (args.ctrlU !== undefined) patch.ctrlU = Number(args.ctrlU);
        if (args.ctrlV !== undefined) patch.ctrlV = Number(args.ctrlV);
        if (typeof args.filled === "boolean") patch.filled = args.filled;
        if (args.extrudeHeight !== undefined) patch.extrudeHeight = Number(args.extrudeHeight);
        if (typeof args.blockState === "string") patch.blockState = args.blockState;
        if (args.draftPerStep !== undefined) patch.draftPerStep = Number(args.draftPerStep);
        if (typeof args.arrayMode === "string") patch.arrayMode = args.arrayMode as ArrayMode;
        if (args.linearCount !== undefined) patch.linearCount = Number(args.linearCount);
        if (args.linearStepU !== undefined) patch.linearStepU = Number(args.linearStepU);
        if (args.linearStepV !== undefined) patch.linearStepV = Number(args.linearStepV);
        if (args.linearStepDepth !== undefined) patch.linearStepDepth = Number(args.linearStepDepth);
        if (args.circularCount !== undefined) patch.circularCount = Number(args.circularCount);
        if (args.circularCenterU !== undefined) patch.circularCenterU = Number(args.circularCenterU);
        if (args.circularCenterV !== undefined) patch.circularCenterV = Number(args.circularCenterV);
        if (typeof args.revolveAxis === "string") patch.revolveAxis = args.revolveAxis as DatumAxis;
        if (args.revolveCenterA !== undefined) patch.revolveCenterA = Number(args.revolveCenterA);
        if (args.revolveCenterB !== undefined) patch.revolveCenterB = Number(args.revolveCenterB);
        if (args.revolveAngleDeg !== undefined) patch.revolveAngleDeg = Number(args.revolveAngleDeg);
        if (typeof args.loftTopShape === "string") patch.loftTopShape = args.loftTopShape as FeatureShape;
        if (args.loftTopScale !== undefined) patch.loftTopScale = Number(args.loftTopScale);
        if (args.loftTopOffsetU !== undefined) patch.loftTopOffsetU = Number(args.loftTopOffsetU);
        if (args.loftTopOffsetV !== undefined) patch.loftTopOffsetV = Number(args.loftTopOffsetV);
        if (typeof args.loftEasing === "string") patch.loftEasing = args.loftEasing as LoftEasing;
        if (typeof args.sweepProfileShape === "string") {
          patch.sweepProfileShape = args.sweepProfileShape as "rect" | "circle" | "arch" | "polygon";
        }
        if (args.sweepProfileRadius !== undefined) patch.sweepProfileRadius = Number(args.sweepProfileRadius);
        if (args.sweepRise !== undefined) patch.sweepRise = Number(args.sweepRise);
        if (typeof args.roofLayout === "string") patch.roofLayout = args.roofLayout as RoofLayout;
        if (typeof args.roofCurvePreset === "string") patch.roofCurvePreset = args.roofCurvePreset as RoofCurvePreset;
        if (args.roofCurvature !== undefined) patch.roofCurvature = Number(args.roofCurvature);
        if (args.roofCornerLift !== undefined) patch.roofCornerLift = Number(args.roofCornerLift);
        if (args.roofBezierCtrlT !== undefined) patch.roofBezierCtrlT = Number(args.roofBezierCtrlT);
        if (args.roofBezierCtrlH !== undefined) patch.roofBezierCtrlH = Number(args.roofBezierCtrlH);
        if (args.roofThickness !== undefined) patch.roofThickness = Number(args.roofThickness);
        if (typeof args.roofRidgeBlock === "string") patch.roofRidgeBlock = args.roofRidgeBlock;
        if (typeof args.roofAutoStairs === "boolean") patch.roofAutoStairs = args.roofAutoStairs;
        if (args.shellThickness !== undefined) patch.shellThickness = Number(args.shellThickness);
        if (typeof args.shellOpenBottom === "boolean") patch.shellOpenBottom = args.shellOpenBottom;
        if (typeof args.shellOpenTop === "boolean") patch.shellOpenTop = args.shellOpenTop;
        if (typeof args.shellOpenSides === "boolean") patch.shellOpenSides = args.shellOpenSides;
        if (typeof args.bevelMode === "string") patch.bevelMode = args.bevelMode as BevelMode;
        if (args.bevelRadius !== undefined) patch.bevelRadius = Number(args.bevelRadius);
        if (typeof args.bevelEdges === "string") patch.bevelEdges = args.bevelEdges as BevelEdges;
        if (typeof args.mirrorMode === "string") patch.mirrorMode = args.mirrorMode as MirrorMode;
        if (args.mirrorCenterX !== undefined) patch.mirrorCenterX = Number(args.mirrorCenterX);
        if (args.mirrorCenterZ !== undefined) patch.mirrorCenterZ = Number(args.mirrorCenterZ);
        if (typeof args.patternMode === "string") patch.patternMode = args.patternMode as PatternMode;
        if (args.patternCount !== undefined) patch.patternCount = Number(args.patternCount);
        if (args.patternStepX !== undefined) patch.patternStepX = Number(args.patternStepX);
        if (args.patternStepY !== undefined) patch.patternStepY = Number(args.patternStepY);
        if (args.patternStepZ !== undefined) patch.patternStepZ = Number(args.patternStepZ);
        if (args.patternCenterX !== undefined) patch.patternCenterX = Number(args.patternCenterX);
        if (args.patternCenterZ !== undefined) patch.patternCenterZ = Number(args.patternCenterZ);
        if (typeof args.patternAutoRotate === "boolean") patch.patternAutoRotate = args.patternAutoRotate;
        return patch;
      };

      const featureId = typeof args.featureId === "string" ? args.featureId : null;
      const existingList = store.layerFeatures[layerId] ?? [];
      const existing = featureId
        ? existingList.find((f) => f.id === featureId)
        : null;

      if (existing) {
        store.updateParametricFeature(layerId, existing.id, buildFeaturePatch());
        return {
          ok: true,
          data: { action: "updated", featureId: existing.id },
        };
      }

      const axis = (args.datumAxis as DatumAxis) || "Y";
      const offset = Number(args.datumOffset ?? 0);
      const dummyDatum: DatumPlane = {
        id: "mcp",
        name: `${axis}=${offset}`,
        axis,
        offset,
        visible: false,
        color: "#38bdf8",
      };
      const feat = createDefaultFeature(
        ((args.shape as FeatureShape) || "rect"),
        dummyDatum,
        typeof args.blockState === "string"
          ? args.blockState
          : "minecraft:stone_bricks",
        ((args.operation as FeatureOperation) || "extrude")
      );
      Object.assign(feat, buildFeaturePatch());

      store.addParametricFeature(layerId, feat);
      return {
        ok: true,
        data: { action: "created", featureId: feat.id, name: feat.name },
      };
    }

    case "bake_layer_features": {
      const layerId =
        typeof args.layerId === "string" ? args.layerId : store.activeLayerId;
      const layer = store.layers.find((l) => l.id === layerId);
      if (!layer) return { ok: false, error: `找不到图层: ${layerId}` };
      if (layer.locked) return { ok: false, error: `图层「${layer.name}」已锁定` };
      store.bakeLayerFeatures(layerId);
      const next = useEditorStore.getState();
      return {
        ok: true,
        data: {
          layerId,
          bakedBlocks: Object.keys(next.layerVoxels[layerId] ?? {}).length,
        },
      };
    }

    case "draw_on_datum": {
      const layerId =
        typeof args.layerId === "string" ? args.layerId : store.activeLayerId;
      const layer = store.layers.find((l) => l.id === layerId);
      if (!layer) return { ok: false, error: `找不到图层: ${layerId}` };
      if (layer.locked) return { ok: false, error: `图层「${layer.name}」已锁定，AI 无权修改` };

      store.setActiveLayer(layerId);

      const axis = (args.axis as DatumAxis) || "Y";
      const offset = Number(args.offset ?? 0);
      const shape = (args.shape as string) || "rect";
      const filled = Boolean(args.filled ?? false);
      const evenCenter = Boolean(args.evenCenter ?? false);
      const extrudeHeight = Number(args.extrudeHeight ?? 1);
      const erase = Boolean(args.erase ?? false);
      const blockState =
        typeof args.blockState === "string"
          ? args.blockState
          : "minecraft:stone_bricks";

      let pts2D = [];
      if (shape === "line") {
        pts2D = rasterizeLine(
          Number(args.u0 ?? 0),
          Number(args.v0 ?? 0),
          Number(args.u1 ?? 0),
          Number(args.v1 ?? 0),
          false
        );
      } else if (shape === "circle") {
        pts2D = rasterizeCircle(
          Number(args.cu ?? 0),
          Number(args.cv ?? 0),
          Number(args.radius ?? 4),
          evenCenter,
          filled
        );
      } else if (shape === "ellipse") {
        pts2D = rasterizeEllipse(
          Number(args.cu ?? 0),
          Number(args.cv ?? 0),
          Number(args.rx ?? args.radius ?? 6),
          Number(args.rv ?? 4),
          filled
        );
      } else if (shape === "polygon") {
        pts2D = rasterizePolygon(
          Number(args.cu ?? 0),
          Number(args.cv ?? 0),
          Number(args.radius ?? 5),
          Number(args.polygonSides ?? 6),
          Number(args.polygonRotation ?? 0),
          filled
        );
      } else if (shape === "arch") {
        pts2D = rasterizeArch(
          Number(args.u0 ?? -3),
          Number(args.v0 ?? 0),
          Number(args.u1 ?? 3),
          Number(args.v1 ?? 5),
          (args.archStyle as SketchArchStyle) || "semicircle",
          filled
        );
      } else if (shape === "bezier") {
        pts2D = rasterizeBezierCurve(
          { u: Number(args.u0 ?? -4), v: Number(args.v0 ?? 0) },
          { u: Number(args.ctrlU ?? 0), v: Number(args.ctrlV ?? 5) },
          { u: Number(args.u1 ?? 4), v: Number(args.v1 ?? 0) },
          filled
        );
      } else {
        pts2D = rasterizeRect(
          Number(args.u0 ?? 0),
          Number(args.v0 ?? 0),
          Number(args.u1 ?? 0),
          Number(args.v1 ?? 0),
          filled
        );
      }

      const dummyDatum: DatumPlane = {
        id: "mcp-draw",
        name: `${axis}=${offset}`,
        axis,
        offset,
        visible: false,
        color: "#38bdf8",
      };
      const worldCoords = extrudePlanePoints(dummyDatum, pts2D, extrudeHeight);
      if (erase) {
        useEditorStore
          .getState()
          .eraseVoxelBatch(worldCoords, `AI 基准面擦除 (${shape})`, false);
      } else {
        useEditorStore
          .getState()
          .applyVoxelBatch(worldCoords, blockState, `AI 基准面绘制 (${shape})`);
      }

      return {
        ok: true,
        data: { layerId, placedCount: worldCoords.length, shape, axis, offset, extrudeHeight },
      };
    }

    case "place_blocks": {
      const layerId =
        typeof args.layerId === "string" ? args.layerId : store.activeLayerId;
      const layer = store.layers.find((l) => l.id === layerId);
      if (!layer) return { ok: false, error: `找不到图层: ${layerId}` };
      if (layer.locked) return { ok: false, error: `图层「${layer.name}」已锁定，AI 无权修改` };

      const blocks = Array.isArray(args.blocks) ? args.blocks : [];
      if (blocks.length === 0) {
        return { ok: false, error: "blocks 数组不能为空" };
      }

      store.setActiveLayer(layerId);

      // Group blocks by blockState to batch cleanly
      const byState = new Map<string, Vec3i[]>();
      const eraseCoords: Vec3i[] = [];
      for (const item of blocks) {
        const b = item as Record<string, unknown>;
        const coord: Vec3i = {
          x: Math.round(Number(b.x ?? 0)),
          y: Math.round(Number(b.y ?? 0)),
          z: Math.round(Number(b.z ?? 0)),
        };
        const st = typeof b.blockState === "string" ? b.blockState : "";
        if (!st || st === "minecraft:air") {
          eraseCoords.push(coord);
        } else {
          let arr = byState.get(st);
          if (!arr) {
            arr = [];
            byState.set(st, arr);
          }
          arr.push(coord);
        }
      }

      for (const [st, coords] of byState.entries()) {
        useEditorStore
          .getState()
          .applyVoxelBatch(coords, st, `AI 批量放置 (${getBlockDef(st).name})`);
      }
      if (eraseCoords.length > 0) {
        useEditorStore
          .getState()
          .eraseVoxelBatch(eraseCoords, "AI 批量删除方块", false);
      }

      return {
        ok: true,
        data: {
          layerId,
          placed: blocks.length - eraseCoords.length,
          erased: eraseCoords.length,
        },
      };
    }

    case "stamp_prefab": {
      const prefabId = String(args.prefabId ?? "");
      const prefab = store.prefabs.find((p) => p.id === prefabId);
      if (!prefab) {
        return {
          ok: false,
          error: `找不到组件 ID: ${prefabId}，请先调用 get_project_state 查看可用 prefabs`,
        };
      }
      if (typeof args.layerId === "string") {
        store.setActiveLayer(args.layerId);
      }
      const rot = (((Number(args.rotationSteps ?? 0) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
      useEditorStore.setState({ selectedPrefabId: prefabId, prefabRotation: rot });
      useEditorStore.getState().stampPrefabAt({
        x: Math.round(Number(args.x ?? 0)),
        y: Math.round(Number(args.y ?? 0)),
        z: Math.round(Number(args.z ?? 0)),
      });
      return {
        ok: true,
        data: { prefabId, rotationDeg: rot * 90 },
      };
    }

    case "transform_layer": {
      if (typeof args.layerId === "string") {
        store.setActiveLayer(args.layerId);
      }
      const action = String(args.action ?? "rotate_cw");
      if (action === "rotate_cw") useEditorStore.getState().rotateActiveLayerCW();
      else if (action === "mirror_x") useEditorStore.getState().mirrorActiveLayer("X");
      else if (action === "mirror_z") useEditorStore.getState().mirrorActiveLayer("Z");
      else return { ok: false, error: `未知变换类型: ${action}` };
      return { ok: true, data: { action } };
    }

    case "undo": {
      const steps = Math.max(1, Math.min(20, Number(args.steps ?? 1)));
      for (let i = 0; i < steps; i++) {
        useEditorStore.getState().undo();
      }
      return {
        ok: true,
        data: {
          undoneSteps: steps,
          remainingUndo: useEditorStore.getState().undoStack.length,
        },
      };
    }

    case "check_structure_health": {
      const comp = getCurrentComposite();
      return {
        ok: true,
        data: checkStructureHealth(comp, store.mcDataVersion),
      };
    }

    case "get_architect_rules": {
      const activeDna =
        store.styleDnaProfiles.find((p) => p.id === store.activeStyleDnaId) ??
        null;
      const dnaMd = activeDna ? formatStyleDnaAsMarkdown(activeDna) : null;
      return {
        ok: true,
        data: {
          enabledRuleCount: store.architectRules.filter((r) => r.enabled).length,
          rules: store.architectRules.filter((r) => r.enabled),
          activeStyleDna: activeDna
            ? {
                id: activeDna.id,
                name: activeDna.name,
                dimensions: activeDna.dimensions,
                inferredStoryHeight: activeDna.inferredStoryHeight,
                detailRatioPercent: activeDna.microDetail.detailRatioPercent,
                topMotifs: activeDna.topMotifs.slice(0, 5),
              }
            : null,
          markdown: formatRulesAsMarkdown(store.architectRules, dnaMd),
        },
      };
    }

    case "list_style_dna": {
      return {
        ok: true,
        data: {
          activeStyleDnaId: store.activeStyleDnaId,
          profiles: store.styleDnaProfiles.map((p) => ({
            id: p.id,
            name: p.name,
            active: p.id === store.activeStyleDnaId,
            dimensions: p.dimensions,
            totalBlocks: p.totalBlocks,
            inferredStoryHeight: p.inferredStoryHeight,
            detailRatioPercent: p.microDetail.detailRatioPercent,
            markdown: formatStyleDnaAsMarkdown(p),
          })),
        },
      };
    }

    case "analyze_reference_blueprint": {
      const path = String(args.path ?? "").trim();
      if (!path) {
        return { ok: false, error: "必须提供参考蓝图的绝对路径 path" };
      }
      const imported = await importBlueprintFile(path);
      const allBlocks: ExportBlockEntry[] = [];
      for (const reg of imported.regions) {
        for (const b of reg.blocks) {
          allBlocks.push(b);
        }
      }
      if (allBlocks.length === 0) {
        return { ok: false, error: "蓝图文件中未检测到有效方块" };
      }
      const customName =
        typeof args.name === "string" && args.name.trim()
          ? args.name.trim()
          : imported.source_name;
      const tags = Array.isArray(args.tags)
        ? args.tags.map((t) => String(t))
        : [imported.format.toUpperCase(), "MCP逆向分析"];
      const notes = typeof args.notes === "string" ? args.notes : "";

      const profile = extractStyleDnaFromBlocks(
        customName,
        path,
        allBlocks,
        tags,
        notes
      );

      const saveToLibrary = args.saveToLibrary !== false;
      const activate = args.activate !== false;
      if (saveToLibrary) {
        store.addStyleDnaProfile(profile, activate);
        try {
          const libData = useEditorStore.getState().exportStyleLibraryData();
          await saveStyleLibraryJson(JSON.stringify(libData, null, 2));
        } catch {
          // Non-fatal if persistence unavailable
        }
      }

      return {
        ok: true,
        data: {
          savedToLibrary: saveToLibrary,
          activated: saveToLibrary && activate,
          profile,
          markdown: formatStyleDnaAsMarkdown(profile),
        },
      };
    }

    case "extract_prefab_from_box": {
      const minX = Math.round(Math.min(Number(args.minX ?? 0), Number(args.maxX ?? 0)));
      const maxX = Math.round(Math.max(Number(args.minX ?? 0), Number(args.maxX ?? 0)));
      const minY = Math.round(Math.min(Number(args.minY ?? 0), Number(args.maxY ?? 0)));
      const maxY = Math.round(Math.max(Number(args.minY ?? 0), Number(args.maxY ?? 0)));
      const minZ = Math.round(Math.min(Number(args.minZ ?? 0), Number(args.maxZ ?? 0)));
      const maxZ = Math.round(Math.max(Number(args.minZ ?? 0), Number(args.maxZ ?? 0)));
      const name = String(args.name ?? "提取建筑构件").trim() || "提取建筑构件";

      const comp = getCurrentComposite();
      const map: Record<string, string> = {};
      for (const [k, v] of comp.voxels.entries()) {
        const [x, y, z] = parseCoordKey(k);
        if (
          x >= minX &&
          x <= maxX &&
          y >= minY &&
          y <= maxY &&
          z >= minZ &&
          z <= maxZ
        ) {
          map[k] = v.blockId;
        }
      }
      const prefab = createPrefabFromVoxelMap(name, map);
      if (!prefab) {
        return {
          ok: false,
          error: `指定包围盒 [${minX}..${maxX}, ${minY}..${maxY}, ${minZ}..${maxZ}] 内没有方块`,
        };
      }
      useEditorStore.setState((s) => ({
        prefabs: [...s.prefabs, prefab],
        statusMessage: `AI 已将选区提取为可复用构件「${prefab.name}」`,
      }));
      return {
        ok: true,
        data: {
          prefabId: prefab.id,
          name: prefab.name,
          size: [prefab.sizeX, prefab.sizeY, prefab.sizeZ],
          voxelCount: prefab.voxels.length,
        },
      };
    }

    case "replace_blocks": {
      const fromBlockId = String(args.fromBlockId ?? "").trim();
      const toBlockId = String(args.toBlockId ?? "").trim();
      if (!fromBlockId || !toBlockId) {
        return { ok: false, error: "必须提供 fromBlockId 与 toBlockId" };
      }
      const rawScope = String(args.scope ?? "all_visible");
      const scope =
        rawScope === "selection" || rawScope === "active_layer"
          ? rawScope
          : "all_visible";
      const preserveProperties = args.preserveProperties !== false;
      const comp = getCurrentComposite();
      const replacedCount = store.replaceBlocksInScope(
        comp,
        fromBlockId,
        toBlockId,
        scope,
        preserveProperties
      );
      return {
        ok: true,
        data: {
          replacedCount,
          fromBlockId,
          toBlockId,
          scope,
          preserveProperties,
        },
      };
    }

    case "randomize_surface": {
      const comp = getCurrentComposite();
      const hasBox =
        args.minX !== undefined &&
        args.maxX !== undefined &&
        args.minY !== undefined &&
        args.maxY !== undefined &&
        args.minZ !== undefined &&
        args.maxZ !== undefined;

      const prevSelBox = store.selectionBox;
      const prevSelKeys = store.selectionKeys;

      let scope: "selection" | "active_layer" =
        args.scope === "active_layer" ? "active_layer" : "selection";

      if (hasBox) {
        scope = "selection";
        const minX = Math.round(Math.min(Number(args.minX), Number(args.maxX)));
        const maxX = Math.round(Math.max(Number(args.minX), Number(args.maxX)));
        const minY = Math.round(Math.min(Number(args.minY), Number(args.maxY)));
        const maxY = Math.round(Math.max(Number(args.minY), Number(args.maxY)));
        const minZ = Math.round(Math.min(Number(args.minZ), Number(args.maxZ)));
        const maxZ = Math.round(Math.max(Number(args.minZ), Number(args.maxZ)));
        store.setSelectionBox({ minX, minY, minZ, maxX, maxY, maxZ }, null);
      }

      const sourceBlockId =
        typeof args.sourceBlockId === "string" && args.sourceBlockId.trim()
          ? args.sourceBlockId.trim()
          : "";

      let palette: RandomizePaletteEntry[] = [];
      if (Array.isArray(args.palette) && args.palette.length > 0) {
        palette = args.palette.map((p) => {
          const obj = p as Record<string, unknown>;
          return {
            blockId: String(obj.blockId ?? ""),
            weight: Number(obj.weight ?? 20),
          };
        });
      } else {
        // Auto-suggest CIELAB same-color palette from sourceBlockId or top block in project
        const base =
          sourceBlockId ||
          Array.from(comp.blockCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
          "minecraft:stone_bricks";
        palette = suggestSimilarColorBlocks(base, 5).map((c) => ({
          blockId: c.blockId,
          weight: c.recommendedWeight,
        }));
      }

      const patternRaw = String(args.pattern ?? "cluster");
      const pattern: RandomizePattern =
        patternRaw === "uniform" || patternRaw === "gradient_y"
          ? patternRaw
          : "cluster";

      const modifiedCount = useEditorStore
        .getState()
        .randomizeSelectionSurface(
          comp,
          {
            palette,
            pattern,
            seed: Number(args.seed ?? Math.floor(Math.random() * 999999)),
            noiseScale:
              args.noiseScale !== undefined ? Number(args.noiseScale) : 0.34,
            fuzziness:
              args.fuzziness !== undefined ? Number(args.fuzziness) : 0.22,
            preserveProperties: args.preserveProperties !== false,
            sourceFilterBlockIds: sourceBlockId ? [sourceBlockId] : undefined,
          },
          scope
        );

      if (hasBox) {
        useEditorStore.getState().setSelectionBox(prevSelBox, prevSelKeys);
      }

      return {
        ok: true,
        data: {
          modifiedCount,
          pattern,
          palette,
        },
      };
    }

    case "array_copy_box": {
      const comp = getCurrentComposite();
      const minX = Math.round(Math.min(Number(args.minX ?? 0), Number(args.maxX ?? 0)));
      const maxX = Math.round(Math.max(Number(args.minX ?? 0), Number(args.maxX ?? 0)));
      const minY = Math.round(Math.min(Number(args.minY ?? 0), Number(args.maxY ?? 0)));
      const maxY = Math.round(Math.max(Number(args.minY ?? 0), Number(args.maxY ?? 0)));
      const minZ = Math.round(Math.min(Number(args.minZ ?? 0), Number(args.maxZ ?? 0)));
      const maxZ = Math.round(Math.max(Number(args.minZ ?? 0), Number(args.maxZ ?? 0)));

      const prevSelBox = store.selectionBox;
      const prevSelKeys = store.selectionKeys;
      store.setSelectionBox({ minX, minY, minZ, maxX, maxY, maxZ }, null);

      const mode = String(args.mode ?? "linear") === "radial" ? "radial" : "linear";
      const placedCount =
        mode === "linear"
          ? useEditorStore.getState().arrayDuplicateSelection(comp, {
              mode: "linear",
              count: Number(args.count ?? 2),
              stepX: Number(args.stepX ?? 0),
              stepY: Number(args.stepY ?? 0),
              stepZ: Number(args.stepZ ?? 0),
            })
          : useEditorStore.getState().arrayDuplicateSelection(comp, {
              mode: "radial",
              count: Number(args.count ?? 4),
              centerX: Number(args.centerX ?? 0),
              centerZ: Number(args.centerZ ?? 0),
              autoRotate: args.autoRotate !== false,
            });

      useEditorStore.getState().setSelectionBox(prevSelBox, prevSelKeys);
      return {
        ok: true,
        data: { mode, placedCount },
      };
    }

    case "generate_architectural_element": {
      const element = String(args.element ?? "roof");
      const originX = Math.round(Number(args.originX ?? 0));
      const originY = Math.round(Number(args.originY ?? 0));
      const originZ = Math.round(Number(args.originZ ?? 0));
      const layerName =
        typeof args.layerName === "string" && args.layerName.trim()
          ? args.layerName.trim()
          : undefined;
      const p = (args.params as Record<string, unknown>) ?? {};

      let voxels;
      if (element === "roof") {
        voxels = generateRoof({
          originX,
          originY,
          originZ,
          style: (String(p.style ?? "gable") as RoofStyle),
          spanX: Number(p.spanX ?? 11),
          spanZ: Number(p.spanZ ?? 15),
          height: Number(p.height ?? 7),
          overhang: p.overhang !== undefined ? Number(p.overhang) : 1,
          mainBlock: typeof p.mainBlock === "string" ? p.mainBlock : undefined,
          stairBlock: typeof p.stairBlock === "string" ? p.stairBlock : undefined,
          slabBlock: typeof p.slabBlock === "string" ? p.slabBlock : undefined,
          trimBlock: typeof p.trimBlock === "string" ? p.trimBlock : undefined,
        });
      } else if (element === "arch") {
        voxels = generateArch({
          originX,
          originY,
          originZ,
          style: (String(p.style ?? "semicircular") as ArchStyle),
          axis: String(p.axis ?? "X") === "Z" ? "Z" : "X",
          span: Number(p.span ?? 9),
          height: Number(p.height ?? 10),
          depth: Number(p.depth ?? 2),
          mainBlock: typeof p.mainBlock === "string" ? p.mainBlock : undefined,
          stairBlock: typeof p.stairBlock === "string" ? p.stairBlock : undefined,
          trimBlock: typeof p.trimBlock === "string" ? p.trimBlock : undefined,
        });
      } else if (element === "spiral_staircase") {
        voxels = generateSpiralStaircase({
          originX,
          originY,
          originZ,
          radius: Number(p.radius ?? 3),
          height: Number(p.height ?? 12),
          clockwise: p.clockwise !== false,
          pillarBlock: typeof p.pillarBlock === "string" ? p.pillarBlock : undefined,
          stepSlabBlock: typeof p.stepSlabBlock === "string" ? p.stepSlabBlock : undefined,
          railingBlock: typeof p.railingBlock === "string" ? p.railingBlock : undefined,
        });
      } else if (element === "tree") {
        voxels = generateOrganicTree({
          originX,
          originY,
          originZ,
          style: (String(p.style ?? "broadleaf") as TreeStyle),
          height: Number(p.height ?? 10),
          canopyRadius: Number(p.canopyRadius ?? 4),
          trunkBlock: typeof p.trunkBlock === "string" ? p.trunkBlock : undefined,
          leafBlock: typeof p.leafBlock === "string" ? p.leafBlock : undefined,
          seed: p.seed !== undefined ? Number(p.seed) : 42,
        });
      } else {
        return {
          ok: false,
          error: `不支持的构件类型: ${element}（支持 roof / arch / spiral_staircase / tree）`,
        };
      }

      const placedCount = useEditorStore
        .getState()
        .applyGeneratedVoxels(voxels, `AI 生成构件 (${element})`, layerName);

      return {
        ok: true,
        data: {
          element,
          placedCount,
          activeLayerId: useEditorStore.getState().activeLayerId,
        },
      };
    }

    case "capture_viewports": {
      const views = Array.isArray(args.views)
        ? (args.views as string[])
        : ["iso", "front", "top"];
      const prevSlice = { ...store.sliceClip };

      if (typeof args.sliceMaxY === "number") {
        store.setSliceClip({ enabled: true, maxY: Math.round(args.sliceMaxY) });
      }
      await waitAnimationFrame();

      const images: McpImageAttachment[] = [];
      for (const v of views) {
        if (v === "2d") {
          const png = captureViewport2DPng();
          if (png) {
            images.push({ label: "2D Datum Sketch", mimeType: "image/png", data: png });
          }
        } else if (["iso", "front", "right", "top", "current"].includes(v)) {
          const png = captureViewport3DPng(v as Capture3DPreset);
          if (png) {
            images.push({
              label: `3D View (${v})`,
              mimeType: "image/png",
              data: png,
            });
          }
        }
      }

      if (typeof args.sliceMaxY === "number") {
        useEditorStore.getState().setSliceClip(prevSlice);
      }

      if (images.length === 0) {
        return {
          ok: false,
          error: "无法捕获视口画面，请确认桌面端 3D/2D 视口处于打开状态",
        };
      }

      return {
        ok: true,
        data: {
          capturedViews: images.map((i) => i.label),
          sliceMaxY: args.sliceMaxY ?? null,
        },
        images,
      };
    }

    case "execute_build_batch": {
      const steps = Array.isArray(args.steps) ? args.steps : [];
      if (steps.length === 0) {
        return { ok: false, error: "steps 数组不能为空" };
      }
      const results: { index: number; tool: string; ok: boolean; data?: unknown; error?: string }[] = [];
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i] as Record<string, unknown>;
        const subTool = String(st.tool ?? "");
        const subArgs = (st.args as Record<string, unknown>) ?? {};
        if (subTool === "execute_build_batch") {
          results.push({ index: i, tool: subTool, ok: false, error: "不支持嵌套批量执行" });
          break;
        }
        const r = await runSingleTool(subTool, subArgs);
        results.push({
          index: i,
          tool: subTool,
          ok: r.ok,
          data: r.data,
          error: r.error,
        });
        if (!r.ok) {
          return {
            ok: false,
            error: `批量建造在第 ${i + 1} 步 (${subTool}) 失败：${r.error}`,
            data: { completedSteps: i, results },
          };
        }
      }
      const comp = getCurrentComposite();
      return {
        ok: true,
        data: {
          completedSteps: results.length,
          totalBlocks: comp.totalBlocks,
          bounds: comp.bounds,
          results,
        },
      };
    }

    case "export_blueprint": {
      const outputPath = String(args.outputPath ?? "").trim();
      if (!outputPath) {
        return { ok: false, error: "必须提供绝对路径 outputPath" };
      }
      const format = (String(args.format ?? "litematic") as "litematic" | "schem" | "nbt");
      const comp = getCurrentComposite();
      if (comp.totalBlocks === 0) {
        return { ok: false, error: "当前工程没有方块可导出" };
      }

      const targetDataVersion =
        typeof args.mcDataVersion === "number" && Number.isFinite(args.mcDataVersion)
          ? Math.round(args.mcDataVersion)
          : store.mcDataVersion;

      if (format === "litematic") {
        // Default to single merged region so overlapping CAD layer bounding boxes never clobber blocks with air in Litematica.
        const splitByLayer = args.splitByLayer === true;
        const regions: ExportRegionInput[] = [];
        if (splitByLayer) {
          const byLayer = new Map<string, ExportBlockEntry[]>();
          for (const [k, v] of comp.voxels.entries()) {
            const [x, y, z] = parseCoordKey(k);
            const parsed = parseBlockState(v.blockId);
            let arr = byLayer.get(v.layerId);
            if (!arr) {
              arr = [];
              byLayer.set(v.layerId, arr);
            }
            arr.push({
              x,
              y,
              z,
              block_id: normalizeBlockIdForDataVersion(parsed.blockId, targetDataVersion),
              properties: parsed.properties,
            });
          }
          for (const layer of store.layers) {
            const blocks = byLayer.get(layer.id);
            if (blocks && blocks.length > 0) regions.push({ name: layer.name, blocks });
          }
        } else {
          const blocks: ExportBlockEntry[] = [];
          for (const [k, v] of comp.voxels.entries()) {
            const [x, y, z] = parseCoordKey(k);
            const parsed = parseBlockState(v.blockId);
            blocks.push({
              x,
              y,
              z,
              block_id: normalizeBlockIdForDataVersion(parsed.blockId, targetDataVersion),
              properties: parsed.properties,
            });
          }
          regions.push({ name: store.projectName || "Main", blocks });
        }

        const res = await exportLitematicFile({
          output_path: outputPath,
          name: store.projectName || "MC-BluePrint",
          author: String(args.author ?? "AI + MC-BluePrint CAD"),
          description: String(args.description ?? "Generated via MC-BluePrint CAD MCP"),
          mc_data_version: targetDataVersion,
          litematic_version: targetDataVersion >= 3900 ? 7 : 6,
          regions,
        });
        return { ok: true, data: res };
      }

      const blocks: ExportBlockEntry[] = [];
      for (const [k, v] of comp.voxels.entries()) {
        const [x, y, z] = parseCoordKey(k);
        const parsed = parseBlockState(v.blockId);
        blocks.push({
          x,
          y,
          z,
          block_id: normalizeBlockIdForDataVersion(parsed.blockId, targetDataVersion),
          properties: parsed.properties,
        });
      }
      const res = await exportMultiFormatFile({
        output_path: outputPath,
        format,
        name: store.projectName || "MC-BluePrint",
        author: String(args.author ?? "AI + MC-BluePrint CAD"),
        mc_data_version: targetDataVersion,
        blocks,
      });
      return { ok: true, data: res };
    }

    default:
      return { ok: false, error: `未知的 MCP CAD 工具: ${tool}` };
  }
}

export async function executeMcpTool(
  tool: string,
  args: Record<string, unknown> = {}
): Promise<McpToolResponse> {
  const t0 = performance.now();
  let resp: McpToolResponse;
  try {
    resp = await runSingleTool(tool, args);
  } catch (e) {
    resp = { ok: false, error: String(e) };
  }
  const durationMs = Math.round(performance.now() - t0);

  const summary = resp.ok
    ? resp.images
      ? `抓取 ${resp.images.length} 张视口截图`
      : JSON.stringify(resp.data ?? "ok").slice(0, 90)
    : `失败: ${resp.error ?? "unknown"}`;

  appendAiLog({
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    time: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
    tool,
    ok: resp.ok,
    summary,
    durationMs,
  });

  return resp;
}
