import { create } from "zustand";
import {
  DEFAULT_ARCHITECT_RULES,
  ArchitectRuleItem,
} from "../core/architectRules";
import {
  getBlockDef,
  registerDiscoveredBlocks,
  registerDiscoveredJarBlocks,
} from "../core/blocks";
import {
  AxisDir,
  FacingDir,
  HalfType,
  SlabType,
  formatBlockState,
  mirrorBlockState,
  parseBlockState,
  rotateBlockStateCW,
  rotateCoordYCW,
} from "../core/blockStates";
import { StyleDnaProfile, StyleLibraryData } from "../core/styleDna";
import { GeneratedVoxel } from "../core/structureGenerators";
import {
  RandomizeOptions,
  computeRandomizedVoxels,
} from "../core/surfaceRandomizer";
import { DEFAULT_DATUMS, DatumAxis, DatumPlane, Vec3i } from "../core/datum";
import { RenderStyle } from "../core/mesher";
import {
  ArchStyle,
  CUT_MARKER,
  ERASE_MARKER,
  ParametricFeature,
  evaluateUnifiedLayer,
} from "../core/parametric";
import {
  BUILTIN_PREFABS,
  PrefabDef,
  PrefabVoxel,
  ReferenceImage,
  createPrefabFromVoxelMap,
  instantiatePrefab,
  transformVoxelList,
} from "../core/prefabs";
import { ExportRegionInput, LoadedResourcePack } from "../core/tauriBridge";
import {
  BlendMode,
  CompositeWorld,
  LayerKind,
  LayerMeta,
  coordKey,
  parseCoordKey,
} from "../core/voxelEngine";

export type CadTool =
  | "brush"
  | "eraser"
  | "box_erase"
  | "line"
  | "rect"
  | "circle"
  | "ellipse"
  | "polygon"
  | "arch"
  | "bezier"
  | "eyedropper"
  | "prefab"
  | "select"
  | "paste";
export type ViewLayout = "split" | "2d" | "3d";
export type Viewport3DMode =
  | "orbit"
  | "build"
  | "box_fill"
  | "box_erase"
  | "select_box"
  | "select_part"
  | "select_plane"
  | "pick_datum"
  | "measure";

export type RibbonTab = "sketch" | "features" | "roof" | "modify" | "evaluate";
export type RightPanelTab = "blocks" | "feature" | "prefabs" | "refs";

export type LightingPreset = "day" | "sunset" | "night";
export type WandMatchMode = "connected" | "same_material";

export interface Symmetry3DOptions {
  mirrorX: boolean;
  mirrorZ: boolean;
  axisX: number;
  axisZ: number;
  showPlanes: boolean;
}

export type ArrayCopyConfig =
  | {
      mode: "linear";
      count: number;
      stepX: number;
      stepY: number;
      stepZ: number;
    }
  | {
      mode: "radial";
      count: number;
      centerX: number;
      centerZ: number;
      autoRotate: boolean;
    };

export interface CameraFocusTarget {
  x: number;
  y: number;
  z: number;
  nonce: number;
}

export interface SelectionBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface ClipboardData {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  voxels: PrefabVoxel[];
}

export interface BlockPropertyOptions {
  facing: FacingDir;
  half: HalfType;
  slabType: SlabType;
  axis: AxisDir;
  hanging: boolean;
  open: boolean;
}

export interface ToolOptions {
  filled: boolean;
  evenCenter: boolean;
  extrudeHeight: number;
  mirrorU: boolean;
  mirrorV: boolean;
  axisU: number;
  axisV: number;
  onionSkin: boolean;
  orthoLock: boolean;
  eraseAllVisibleLayers: boolean;
  selectFullDepth: boolean;
  polygonSides: number;
  archStyle: ArchStyle;
  bezierBulge: number;
  sketchAsFeature: boolean;
}

export interface VoxelDelta {
  key: string;
  prevBlock: string | undefined;
  nextBlock: string | undefined;
}

export interface LayerDeltaBatch {
  layerId: string;
  deltas: VoxelDelta[];
}

export interface HistoryCommand {
  label: string;
  entries: LayerDeltaBatch[];
}

export interface ResourcePackState {
  loaded: boolean;
  sourceName: string | null;
  sourcePath: string | null;
  loadedCount: number;
  textures: Record<string, string>;
}

export interface EditorState {
  projectName: string;
  projectPath: string | null;
  mcVersion: string;
  mcDataVersion: number;

  datums: DatumPlane[];
  activeDatumId: string;

  layers: LayerMeta[];
  activeLayerId: string;
  layerVoxels: Record<string, Record<string, string>>;
  layerFeatures: Record<string, ParametricFeature[]>;
  selectedFeatureId: string | null;
  voxelRevision: number;

  activeTool: CadTool;
  selectedBlockId: string;
  blockProps: BlockPropertyOptions;
  toolOptions: ToolOptions;

  viewLayout: ViewLayout;
  viewport3DMode: Viewport3DMode;
  renderStyle: RenderStyle;
  lightingPreset: LightingPreset;

  resourcePack: ResourcePackState;
  showResourceModal: boolean;
  showExportModal: boolean;
  showBomModal: boolean;
  showStyleModal: boolean;
  showReplaceModal: boolean;
  showRandomizeModal: boolean;
  showArrayModal: boolean;
  showHealthModal: boolean;
  showGeneratorModal: boolean;
  showPosterModal: boolean;
  showLeftSidebar: boolean;
  showRightSidebar: boolean;
  activeRibbonTab: RibbonTab;
  ribbonCollapsed: boolean;
  rightPanelTab: RightPanelTab;
  statusMessage: string;

  // V1.3.0: 3D Real-Time Mirror Symmetry & Health Inspector Highlights
  symmetry3D: Symmetry3DOptions;
  healthHighlightCoords: Vec3i[];
  cameraFocusTarget: CameraFocusTarget | null;

  // Phase 3 & 3.5: Prefabs, Reference Images, 3D Slice Clipping, Selection & Clipboard
  prefabs: PrefabDef[];
  selectedPrefabId: string | null;
  prefabRotation: 0 | 1 | 2 | 3;
  referenceImages: ReferenceImage[];
  sliceClip: {
    enabled: boolean;
    axis: DatumAxis;
    maxY: number;
    offset: number;
    invert: boolean;
    showPlane: boolean;
  };
  measurePointA: [number, number, number] | null;
  measurePointB: [number, number, number] | null;

  selectionBox: SelectionBox | null;
  selectionKeys: string[] | null;
  wandMatchMode: WandMatchMode;
  clipboard: ClipboardData | null;
  clipboardRotation: 0 | 1 | 2 | 3;
  clipboardMirrorX: boolean;
  clipboardMirrorZ: boolean;
  catalogRevision: number;
  favoriteBlockIds: string[];

  // V1.2.0: Style DNA Library, Architect Rules & Recent Projects
  styleDnaProfiles: StyleDnaProfile[];
  activeStyleDnaId: string | null;
  architectRules: ArchitectRuleItem[];
  recentProjectPaths: string[];
  lastSavedRevision: number;

  undoStack: HistoryCommand[];
  redoStack: HistoryCommand[];

  // Helpers
  getActiveBlockState: () => string;

  // Basic Actions
  setProjectMeta: (name: string, path?: string | null) => void;
  setMcTarget: (mcVersion: string, mcDataVersion: number) => void;
  setActiveTool: (tool: CadTool) => void;
  setSelectedBlockId: (blockId: string) => void;
  updateBlockProps: (patch: Partial<BlockPropertyOptions>) => void;
  rotateSelectedBlockOrientation: () => void;
  updateToolOptions: (patch: Partial<ToolOptions>) => void;
  setViewLayout: (layout: ViewLayout) => void;
  setViewport3DMode: (mode: Viewport3DMode) => void;
  setRenderStyle: (style: RenderStyle) => void;
  setLightingPreset: (preset: LightingPreset) => void;
  setShowResourceModal: (open: boolean) => void;
  setShowExportModal: (open: boolean) => void;
  setShowBomModal: (open: boolean) => void;
  setShowStyleModal: (open: boolean) => void;
  setShowReplaceModal: (open: boolean) => void;
  setShowRandomizeModal: (open: boolean) => void;
  setShowArrayModal: (open: boolean) => void;
  setShowHealthModal: (open: boolean) => void;
  setShowGeneratorModal: (open: boolean) => void;
  setShowPosterModal: (open: boolean) => void;
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleZenMode: () => void;
  setActiveRibbonTab: (tab: RibbonTab) => void;
  toggleRibbonCollapsed: () => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  updateSymmetry3D: (patch: Partial<Symmetry3DOptions>) => void;
  setHealthHighlight: (coords: Vec3i[], focusCenter?: Vec3i | null) => void;
  setStatusMessage: (msg: string) => void;
  setResourcePack: (pack: ResourcePackState) => void;
  setSliceClip: (
    patch: Partial<{
      enabled: boolean;
      axis: DatumAxis;
      maxY: number;
      offset: number;
      invert: boolean;
      showPlane: boolean;
    }>
  ) => void;
  pickMeasurePoint: (coord: [number, number, number]) => void;
  clearMeasure: () => void;

  // Phase 3: Prefab, Reference Image, and Blueprint Import actions
  selectPrefabForStamp: (prefabId: string) => void;
  rotatePrefabStamp: () => void;
  saveActiveLayerAsPrefab: (name: string) => void;
  removePrefab: (id: string) => void;
  stampPrefabAt: (anchor: Vec3i) => void;
  addReferenceImage: (img: Omit<ReferenceImage, "id">) => void;
  updateReferenceImage: (id: string, patch: Partial<ReferenceImage>) => void;
  removeReferenceImage: (id: string) => void;
  importRegionsAsLayers: (sourceName: string, regions: ExportRegionInput[]) => void;

  // Box Selection, 3D Part Manipulation, Clipboard Copy/Cut/Paste & Full Jar Discovery
  setSelectionBox: (box: SelectionBox | null, keys?: string[] | null) => void;
  setWandMatchMode: (mode: WandMatchMode) => void;
  selectConnectedPartAt: (origin: Vec3i, composite: CompositeWorld) => number;
  selectPlanarSurfaceAt: (
    origin: Vec3i,
    normalAxis: DatumAxis,
    composite: CompositeWorld,
    sameMaterialOnly?: boolean
  ) => number;
  adjustSelectionBounds: (patch: Partial<SelectionBox>) => void;
  trimSelectionToContent: (composite: CompositeWorld) => boolean;
  randomizeSelectionSurface: (
    composite: CompositeWorld,
    options: RandomizeOptions,
    scope?: "selection" | "active_layer"
  ) => number;
  arrayDuplicateSelection: (
    composite: CompositeWorld,
    config: ArrayCopyConfig
  ) => number;
  applyGeneratedVoxels: (
    voxels: GeneratedVoxel[],
    label?: string,
    createNewLayerName?: string
  ) => number;
  translateSelection: (
    composite: CompositeWorld,
    dx: number,
    dy: number,
    dz: number,
    cloneMode?: boolean
  ) => number;
  transformSelectionInPlace: (
    composite: CompositeWorld,
    op: "rotate_cw" | "mirror_x" | "mirror_z"
  ) => number;
  extractSelectionToNewLayer: (composite: CompositeWorld, name?: string) => number;
  saveSelectionAsPrefab: (composite: CompositeWorld, name: string) => PrefabDef | null;
  replaceBlocksInScope: (
    composite: CompositeWorld,
    fromBlockId: string,
    toBlockId: string,
    scope: "selection" | "active_layer" | "all_visible",
    preserveProperties?: boolean
  ) => number;
  copySelection: (composite: CompositeWorld) => void;
  cutSelection: (composite: CompositeWorld) => void;
  deleteSelection: () => void;
  beginPasteMode: () => void;
  rotateClipboardCW: () => void;
  toggleClipboardMirrorX: () => void;
  toggleClipboardMirrorZ: () => void;
  pasteClipboardAt: (anchor: Vec3i) => void;
  registerJarTexturesAsBlocks: (stems: string[]) => number;
  applyLoadedResourcePack: (loaded: LoadedResourcePack) => void;
  toggleFavoriteBlock: (blockId: string) => void;

  // V1.2.0: Style DNA Library, Architect Rules & Recent Projects
  hydrateStyleLibrary: (data: StyleLibraryData) => void;
  exportStyleLibraryData: () => StyleLibraryData;
  addStyleDnaProfile: (profile: StyleDnaProfile, activate?: boolean) => void;
  removeStyleDnaProfile: (id: string) => void;
  setActiveStyleDnaId: (id: string | null) => void;
  toggleArchitectRule: (id: string) => void;
  addCustomArchitectRule: (
    title: string,
    rule: string,
    category?: ArchitectRuleItem["category"]
  ) => void;
  removeCustomArchitectRule: (id: string) => void;
  addRecentProjectPath: (path: string) => void;
  markProjectSaved: () => void;

  // Datum actions
  setActiveDatum: (id: string) => void;
  addDatum: (axis: DatumAxis, offset: number, name?: string) => void;
  removeDatum: (id: string) => void;
  nudgeActiveDatumOffset: (delta: number) => void;
  setDatumOffset: (id: string, offset: number) => void;
  toggleDatumVisibility: (id: string) => void;

  // Layer actions
  setActiveLayer: (id: string) => void;
  addLayer: (name?: string, blendMode?: BlendMode, kind?: LayerKind) => void;
  removeLayer: (id: string) => void;
  renameLayer: (id: string, name: string) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;
  toggleLayerVisible: (id: string) => void;
  toggleLayerLocked: (id: string) => void;
  toggleLayerGhost: (id: string) => void;
  setLayerBlendMode: (id: string, mode: BlendMode) => void;
  setLayerMaskTarget: (id: string, maskTargetBlock: string) => void;

  // Parametric Feature actions
  setSelectedFeatureId: (id: string | null) => void;
  addParametricFeature: (layerId: string, feature: ParametricFeature) => void;
  updateParametricFeature: (
    layerId: string,
    featureId: string,
    patch: Partial<ParametricFeature>
  ) => void;
  removeParametricFeature: (layerId: string, featureId: string) => void;
  toggleParametricFeature: (layerId: string, featureId: string) => void;
  moveParametricFeature: (
    layerId: string,
    featureId: string,
    direction: "up" | "down"
  ) => void;
  duplicateParametricFeature: (layerId: string, featureId: string) => void;
  bakeLayerFeatures: (layerId: string) => void;
  rasterizeParametricLayer: (layerId: string) => void;

  // Layer-level CAD geometric transforms (with BlockState orientation mapping)
  rotateActiveLayerCW: () => void;
  mirrorActiveLayer: (axis: "X" | "Z") => void;

  // Voxel editing & History
  applyVoxelBatch: (
    coords: Vec3i[],
    blockId: string | null,
    label?: string,
    useSymmetry3D?: boolean
  ) => void;
  eraseVoxelBatch: (
    coords: Vec3i[],
    label?: string,
    allVisibleLayers?: boolean,
    useSymmetry3D?: boolean
  ) => void;
  clearActiveDatumSlice: () => void;
  undo: () => void;
  redo: () => void;

  // Project lifecycle
  newProject: () => void;
  loadStarterDemo: () => void;
  hydrateProject: (data: {
    projectName: string;
    projectPath: string | null;
    mcVersion: string;
    mcDataVersion: number;
    datums: DatumPlane[];
    layers: LayerMeta[];
    layerVoxels: Record<string, Record<string, string>>;
    layerFeatures?: Record<string, ParametricFeature[]>;
    prefabs?: PrefabDef[];
    referenceImages?: ReferenceImage[];
  }) => void;
}

const MAX_HISTORY = 60;
const MAX_TOTAL_HISTORY_DELTAS = 250000;

function pushHistoryCapped(
  stack: HistoryCommand[],
  cmd: HistoryCommand
): HistoryCommand[] {
  const next = [...stack.slice(-(MAX_HISTORY - 1)), cmd];
  let total = 0;
  for (let i = next.length - 1; i >= 0; i--) {
    let cmdDeltas = 0;
    for (const e of next[i].entries) cmdDeltas += e.deltas.length;
    total += cmdDeltas;
    if (total > MAX_TOTAL_HISTORY_DELTAS && i < next.length - 1) {
      return next.slice(i + 1);
    }
  }
  return next;
}

export function expandWithSymmetry3D(
  items: { x: number; y: number; z: number; blockState: string }[],
  sym: Symmetry3DOptions
): { x: number; y: number; z: number; blockState: string }[] {
  if (!sym.mirrorX && !sym.mirrorZ) return items;
  const out = [...items];
  if (sym.mirrorX) {
    const len = out.length;
    for (let i = 0; i < len; i++) {
      const it = out[i];
      out.push({
        x: Math.round(2 * sym.axisX - it.x),
        y: it.y,
        z: it.z,
        blockState: mirrorBlockState(it.blockState, "X"),
      });
    }
  }
  if (sym.mirrorZ) {
    const len = out.length;
    for (let i = 0; i < len; i++) {
      const it = out[i];
      out.push({
        x: it.x,
        y: it.y,
        z: Math.round(2 * sym.axisZ - it.z),
        blockState: mirrorBlockState(it.blockState, "Z"),
      });
    }
  }
  return out;
}

function createInitialLayers(): {
  layers: LayerMeta[];
  layerVoxels: Record<string, Record<string, string>>;
  layerFeatures: Record<string, ParametricFeature[]>;
} {
  return {
    layers: [
      {
        id: "layer-structure",
        name: "结构框架层",
        kind: "unified",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
      {
        id: "layer-facade",
        name: "外墙与屋顶层",
        kind: "unified",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "overwrite",
      },
      {
        id: "layer-interior",
        name: "内饰填充层",
        kind: "unified",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode: "fill_air",
      },
    ],
    layerVoxels: {
      "layer-structure": {},
      "layer-facade": {},
      "layer-interior": {},
    },
    layerFeatures: {},
  };
}

function makeStarterDemoData(): {
  layers: LayerMeta[];
  layerVoxels: Record<string, Record<string, string>>;
  layerFeatures: Record<string, ParametricFeature[]>;
} {
  const base = createInitialLayers();
  const structure: Record<string, string> = {};
  const facade: Record<string, string> = {};
  const interior: Record<string, string> = {};

  // 11x11 Watchtower foundation & corner pillars (-5..5)
  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      structure[coordKey(x, 0, z)] =
        (x + z) % 2 === 0
          ? "minecraft:stone_bricks"
          : "minecraft:polished_andesite";
    }
  }
  const corners: [number, number][] = [
    [-5, -5],
    [5, -5],
    [-5, 5],
    [5, 5],
  ];
  for (const [cx, cz] of corners) {
    for (let y = 1; y <= 6; y++) {
      structure[coordKey(cx, y, cz)] = "minecraft:spruce_log[axis=y]";
    }
  }
  // Upper horizontal timber beams & ring beam at y=6
  for (let i = -4; i <= 4; i++) {
    structure[coordKey(i, 6, -5)] = "minecraft:spruce_log[axis=x]";
    structure[coordKey(i, 6, 5)] = "minecraft:spruce_log[axis=x]";
    structure[coordKey(-5, 6, i)] = "minecraft:spruce_log[axis=z]";
    structure[coordKey(5, 6, i)] = "minecraft:spruce_log[axis=z]";
  }
  for (const [cx, cz] of corners) {
    structure[coordKey(cx, 6, cz)] = "minecraft:deepslate_bricks";
  }

  // Facade walls (y=1..5)
  for (let y = 1; y <= 5; y++) {
    for (let i = -4; i <= 4; i++) {
      facade[coordKey(i, y, -5)] =
        y >= 2 && y <= 4 && Math.abs(i) <= 1
          ? "minecraft:light_blue_stained_glass"
          : "minecraft:stone_bricks";
      facade[coordKey(i, y, 5)] = "minecraft:stone_bricks";
      const sideBlock =
        y >= 2 && y <= 4 && Math.abs(i) <= 1
          ? "minecraft:light_blue_stained_glass"
          : "minecraft:oak_planks";
      facade[coordKey(-5, y, i)] = sideBlock;
      facade[coordKey(5, y, i)] = sideBlock;
    }
  }

  // Pitched Stair Roof with real oriented stairs (y=7..9)
  for (let step = 0; step < 3; step++) {
    const r = 6 - step;
    const y = 7 + step;
    for (let i = -r; i <= r; i++) {
      // North edge (-r) faces south; South edge (+r) faces north
      facade[coordKey(i, y, -r)] =
        "minecraft:deepslate_tile_stairs[facing=south,half=bottom]";
      facade[coordKey(i, y, r)] =
        "minecraft:deepslate_tile_stairs[facing=north,half=bottom]";
      // West edge (-r) faces east; East edge (+r) faces west
      if (Math.abs(i) < r) {
        facade[coordKey(-r, y, i)] =
          "minecraft:deepslate_tile_stairs[facing=east,half=bottom]";
        facade[coordKey(r, y, i)] =
          "minecraft:deepslate_tile_stairs[facing=west,half=bottom]";
      }
    }
  }
  // Roof cap slabs at y=10
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      facade[coordKey(x, 10, z)] = "minecraft:deepslate_tile_slab[type=bottom]";
    }
  }

  // Interior floor carpet & chandelier
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      interior[coordKey(x, 1, z)] =
        Math.abs(x) <= 2 && Math.abs(z) <= 2
          ? "minecraft:red_terracotta"
          : "minecraft:oak_planks";
    }
  }
  interior[coordKey(0, 5, 0)] = "minecraft:sea_lantern";
  interior[coordKey(-4, 2, -4)] = "minecraft:bookshelf";
  interior[coordKey(-3, 2, -4)] = "minecraft:bookshelf";
  interior[coordKey(4, 2, -4)] = "minecraft:bookshelf";
  interior[coordKey(3, 2, -4)] = "minecraft:bookshelf";

  // 4th Layer: SolidWorks Parametric Feature Layer (Extrude Cut doorway + Circular Array pillars!)
  const paramLayer: LayerMeta = {
    id: "layer-parametric-demo",
    name: "参数化特征层 (门洞切除+柱列)",
    kind: "unified",
    visible: true,
    locked: false,
    ghostXRay: false,
    blendMode: "overwrite",
  };

  const demoFeatures: ParametricFeature[] = [
    {
      id: "feat-demo-door-cut",
      name: "正门拉伸切除 (Z=5)",
      enabled: true,
      operation: "extrude_cut",
      shape: "rect",
      datumAxis: "Z",
      datumOffset: 5,
      u0: -1,
      v0: 1,
      u1: 1,
      v1: 3,
      cu: 0,
      cv: 0,
      radius: 2,
      evenCenter: false,
      filled: true,
      extrudeHeight: 2,
      blockState: "minecraft:stone_bricks",
      arrayMode: "none",
      linearCount: 1,
      linearStepU: 0,
      linearStepV: 0,
      linearStepDepth: 0,
      circularCount: 4,
      circularCenterU: 0,
      circularCenterV: 0,
    },
    {
      id: "feat-demo-pillars",
      name: "外围灯柱环形阵列 (×4)",
      enabled: true,
      operation: "extrude",
      shape: "rect",
      datumAxis: "Y",
      datumOffset: 0,
      u0: 8,
      v0: 0,
      u1: 8,
      v1: 0,
      cu: 8,
      cv: 0,
      radius: 1,
      evenCenter: false,
      filled: true,
      extrudeHeight: 4,
      blockState: "minecraft:quartz_pillar",
      arrayMode: "circular",
      linearCount: 3,
      linearStepU: 4,
      linearStepV: 0,
      linearStepDepth: 0,
      circularCount: 4,
      circularCenterU: 0,
      circularCenterV: 0,
    },
  ];

  return {
    layers: [...base.layers, paramLayer],
    layerVoxels: {
      "layer-structure": structure,
      "layer-facade": facade,
      "layer-interior": interior,
      "layer-parametric-demo": {},
    },
    layerFeatures: {
      "layer-parametric-demo": demoFeatures,
    },
  };
}

const initial = createInitialLayers();

export const useEditorStore = create<EditorState>((set, get) => ({
  projectName: "未命名建筑蓝图",
  projectPath: null,
  mcVersion: "26.3",
  mcDataVersion: 5023,

  datums: DEFAULT_DATUMS.map((d) => ({ ...d })),
  activeDatumId: DEFAULT_DATUMS[0].id,

  layers: initial.layers,
  activeLayerId: initial.layers[0].id,
  layerVoxels: initial.layerVoxels,
  layerFeatures: initial.layerFeatures,
  selectedFeatureId: null,
  voxelRevision: 1,

  activeTool: "rect",
  selectedBlockId: "minecraft:stone_bricks",
  blockProps: {
    facing: "north",
    half: "bottom",
    slabType: "bottom",
    axis: "y",
    hanging: false,
    open: false,
  },
  toolOptions: {
    filled: false,
    evenCenter: false,
    extrudeHeight: 1,
    mirrorU: false,
    mirrorV: false,
    axisU: 0,
    axisV: 0,
    onionSkin: true,
    orthoLock: false,
    eraseAllVisibleLayers: true,
    selectFullDepth: false,
    polygonSides: 6,
    archStyle: "semicircle",
    bezierBulge: 4,
    sketchAsFeature: false,
  },

  viewLayout: "split",
  viewport3DMode: "orbit",
  renderStyle: "textured",
  lightingPreset: "day",

  resourcePack: {
    loaded: false,
    sourceName: null,
    sourcePath: null,
    loadedCount: 0,
    textures: {},
  },
  showResourceModal: true,
  showExportModal: false,
  showBomModal: false,
  showStyleModal: false,
  showReplaceModal: false,
  showRandomizeModal: false,
  showArrayModal: false,
  showHealthModal: false,
  showGeneratorModal: false,
  showPosterModal: false,
  showLeftSidebar: true,
  showRightSidebar: true,
  activeRibbonTab: "sketch",
  ribbonCollapsed: false,
  rightPanelTab: "blocks",
  statusMessage: "就绪 — 可先加载本机 Minecraft 资源包，或直接在基准面上绘制",

  symmetry3D: {
    mirrorX: false,
    mirrorZ: false,
    axisX: 0,
    axisZ: 0,
    showPlanes: true,
  },
  healthHighlightCoords: [],
  cameraFocusTarget: null,

  prefabs: BUILTIN_PREFABS.map((p) => ({ ...p })),
  selectedPrefabId: BUILTIN_PREFABS[0].id,
  prefabRotation: 0,
  referenceImages: [],
  sliceClip: {
    enabled: false,
    axis: "Y",
    maxY: 16,
    offset: 16,
    invert: false,
    showPlane: true,
  },
  measurePointA: null,
  measurePointB: null,

  selectionBox: null,
  selectionKeys: null,
  wandMatchMode: "connected",
  clipboard: null,
  clipboardRotation: 0,
  clipboardMirrorX: false,
  clipboardMirrorZ: false,
  catalogRevision: 1,
  favoriteBlockIds: (() => {
    const defaults = [
      "minecraft:stone_bricks",
      "minecraft:deepslate_bricks",
      "minecraft:oak_planks",
      "minecraft:spruce_log",
      "minecraft:stone_brick_stairs",
      "minecraft:lantern",
      "minecraft:glass",
      "minecraft:oak_door",
    ];
    try {
      if (typeof localStorage !== "undefined") {
        const saved = localStorage.getItem("mcbcad_favorites");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  })(),

  styleDnaProfiles: [],
  activeStyleDnaId: null,
  architectRules: DEFAULT_ARCHITECT_RULES.map((r) => ({ ...r })),
  recentProjectPaths: (() => {
    try {
      if (typeof localStorage !== "undefined") {
        const saved = localStorage.getItem("mcbcad_recent_projects");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed.slice(0, 8);
        }
      }
    } catch {
      // ignore
    }
    return [];
  })(),
  lastSavedRevision: 0,

  undoStack: [],
  redoStack: [],

  getActiveBlockState: () => {
    const s = get();
    const def = getBlockDef(s.selectedBlockId);
    if (def.shape === "stairs") {
      return formatBlockState(def.id, {
        facing: s.blockProps.facing,
        half: s.blockProps.half,
      });
    }
    if (def.shape === "slab") {
      return formatBlockState(def.id, {
        type: s.blockProps.slabType,
      });
    }
    if (def.shape === "pillar" || (def.shape === "rod" && def.id === "minecraft:chain")) {
      return formatBlockState(def.id, {
        axis: s.blockProps.axis,
      });
    }
    if (def.shape === "lantern") {
      return formatBlockState(def.id, {
        hanging: s.blockProps.hanging ? "true" : "false",
      });
    }
    if (def.shape === "trapdoor") {
      return formatBlockState(def.id, {
        facing: s.blockProps.facing,
        half: s.blockProps.half,
        open: s.blockProps.open ? "true" : "false",
      });
    }
    if (def.shape === "door") {
      return formatBlockState(def.id, {
        facing: s.blockProps.facing,
        half: "lower",
        hinge: "left",
        open: s.blockProps.open ? "true" : "false",
      });
    }
    if (def.shape === "fence_gate") {
      return formatBlockState(def.id, {
        facing: s.blockProps.facing,
        open: s.blockProps.open ? "true" : "false",
      });
    }
    if (def.shape === "button") {
      return formatBlockState(def.id, {
        facing: s.blockProps.facing,
        face: "floor",
      });
    }
    if (def.defaultProperties && Object.keys(def.defaultProperties).length > 0) {
      return formatBlockState(def.id, def.defaultProperties);
    }
    return def.id;
  },

  setProjectMeta: (name, path) =>
    set((s) => ({
      projectName: name,
      projectPath: path !== undefined ? path : s.projectPath,
    })),

  setMcTarget: (mcVersion, mcDataVersion) => set({ mcVersion, mcDataVersion }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setSelectedBlockId: (selectedBlockId) => set({ selectedBlockId }),
  updateBlockProps: (patch) =>
    set((s) => ({ blockProps: { ...s.blockProps, ...patch } })),

  rotateSelectedBlockOrientation: () =>
    set((s) => {
      const def = getBlockDef(s.selectedBlockId);
      if (def.shape === "pillar" || def.id === "minecraft:chain") {
        const order: AxisDir[] = ["y", "x", "z"];
        const nextAxis = order[(order.indexOf(s.blockProps.axis) + 1) % 3];
        return {
          blockProps: { ...s.blockProps, axis: nextAxis },
          statusMessage: `原木/锁链轴向切换为：${nextAxis.toUpperCase()}`,
        };
      }
      if (def.shape === "slab") {
        const order: SlabType[] = ["bottom", "top", "double"];
        const nextType = order[(order.indexOf(s.blockProps.slabType) + 1) % 3];
        return {
          blockProps: { ...s.blockProps, slabType: nextType },
          statusMessage: `台阶类型切换为：${nextType}`,
        };
      }
      if (def.shape === "lantern") {
        const nextHang = !s.blockProps.hanging;
        return {
          blockProps: { ...s.blockProps, hanging: nextHang },
          statusMessage: `灯笼状态切换为：${nextHang ? "悬挂 (Hanging)" : "落地 (Standing)"}`,
        };
      }
      const dirs: FacingDir[] = ["north", "east", "south", "west"];
      const nextFacing = dirs[(dirs.indexOf(s.blockProps.facing) + 1) % 4];
      return {
        blockProps: { ...s.blockProps, facing: nextFacing },
        statusMessage: `方块朝向已顺时针旋转至：${nextFacing}`,
      };
    }),

  updateToolOptions: (patch) =>
    set((s) => ({ toolOptions: { ...s.toolOptions, ...patch } })),
  setViewLayout: (viewLayout) => set({ viewLayout }),
  setViewport3DMode: (viewport3DMode) => set({ viewport3DMode }),
  setRenderStyle: (renderStyle) => set({ renderStyle }),
  setLightingPreset: (lightingPreset) => set({ lightingPreset }),
  setShowResourceModal: (showResourceModal) => set({ showResourceModal }),
  setShowExportModal: (showExportModal) => set({ showExportModal }),
  setShowBomModal: (showBomModal) => set({ showBomModal }),
  setShowStyleModal: (showStyleModal) => set({ showStyleModal }),
  setShowReplaceModal: (showReplaceModal) => set({ showReplaceModal }),
  setShowRandomizeModal: (showRandomizeModal) => set({ showRandomizeModal }),
  setShowArrayModal: (showArrayModal) => set({ showArrayModal }),
  setShowHealthModal: (showHealthModal) => set({ showHealthModal }),
  setShowGeneratorModal: (showGeneratorModal) => set({ showGeneratorModal }),
  setShowPosterModal: (showPosterModal) => set({ showPosterModal }),
  toggleLeftSidebar: () => set((s) => ({ showLeftSidebar: !s.showLeftSidebar })),
  toggleRightSidebar: () => set((s) => ({ showRightSidebar: !s.showRightSidebar })),
  toggleZenMode: () =>
    set((s) => {
      const anyOpen = s.showLeftSidebar || s.showRightSidebar;
      return {
        showLeftSidebar: !anyOpen,
        showRightSidebar: !anyOpen,
        statusMessage: anyOpen
          ? "已进入专注画布模式（按 F1 或点击顶栏边栏图标恢复）"
          : "已恢复左右侧边栏",
      };
    }),
  setActiveRibbonTab: (activeRibbonTab) => set({ activeRibbonTab }),
  toggleRibbonCollapsed: () =>
    set((s) => ({ ribbonCollapsed: !s.ribbonCollapsed })),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
  updateSymmetry3D: (patch) =>
    set((s) => ({ symmetry3D: { ...s.symmetry3D, ...patch } })),
  setHealthHighlight: (coords, focusCenter = null) =>
    set({
      healthHighlightCoords: coords,
      cameraFocusTarget: focusCenter
        ? { ...focusCenter, nonce: Date.now() }
        : null,
    }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),
  setResourcePack: (resourcePack) => set({ resourcePack }),
  setSliceClip: (patch) =>
    set((s) => {
      const next = { ...s.sliceClip, ...patch };
      if (patch.maxY !== undefined && patch.offset === undefined && next.axis === "Y") {
        next.offset = patch.maxY;
      } else if (patch.offset !== undefined && patch.maxY === undefined && next.axis === "Y") {
        next.maxY = patch.offset;
      }
      return { sliceClip: next };
    }),
  pickMeasurePoint: (coord) =>
    set((s) => {
      if (!s.measurePointA || (s.measurePointA && s.measurePointB)) {
        return {
          measurePointA: coord,
          measurePointB: null,
          statusMessage: `3D 测距起点 A(${coord[0]}, ${coord[1]}, ${coord[2]}) — 请点击终点 B`,
        };
      }
      const a = s.measurePointA;
      const dx = Math.abs(coord[0] - a[0]);
      const dy = Math.abs(coord[1] - a[1]);
      const dz = Math.abs(coord[2] - a[2]);
      const dist = Math.hypot(dx, dy, dz).toFixed(2);
      return {
        measurePointB: coord,
        statusMessage: `3D 测距：Δ(${dx}, ${dy}, ${dz}) · 包围盒 ${dx + 1}×${dy + 1}×${dz + 1} · 直线距离 ${dist} 格`,
      };
    }),
  clearMeasure: () => set({ measurePointA: null, measurePointB: null }),

  selectPrefabForStamp: (prefabId) =>
    set((s) => {
      const p = s.prefabs.find((item) => item.id === prefabId);
      return {
        selectedPrefabId: prefabId,
        activeTool: "prefab",
        statusMessage: p
          ? `已选择组件「${p.name}」：在 2D 基准面上点击放置（按 Tab 顺时针旋转 90°）`
          : s.statusMessage,
      };
    }),

  rotatePrefabStamp: () =>
    set((s) => {
      const nextRot = ((s.prefabRotation + 1) % 4) as 0 | 1 | 2 | 3;
      return {
        prefabRotation: nextRot,
        statusMessage: `组件放置角度已旋转至：${nextRot * 90}°`,
      };
    }),

  saveActiveLayerAsPrefab: (name) =>
    set((s) => {
      const layer = s.layers.find((l) => l.id === s.activeLayerId);
      if (!layer) return s;
      const voxelMap = evaluateUnifiedLayer(
        s.layerVoxels[layer.id],
        s.layerFeatures[layer.id]
      );
      const cleanMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(voxelMap)) {
        if (v !== CUT_MARKER && v !== ERASE_MARKER) cleanMap[k] = v;
      }
      const created = createPrefabFromVoxelMap(name || layer.name, cleanMap);
      if (!created) {
        return { statusMessage: "当前图层为空，无法保存为组件" };
      }
      return {
        prefabs: [created, ...s.prefabs],
        selectedPrefabId: created.id,
        statusMessage: `已将当前图层保存为新组件：「${created.name}」(${created.sizeX}×${created.sizeY}×${created.sizeZ})`,
      };
    }),

  removePrefab: (id) =>
    set((s) => {
      const next = s.prefabs.filter((p) => p.id !== id || p.builtIn);
      return {
        prefabs: next,
        selectedPrefabId:
          s.selectedPrefabId === id ? next[0]?.id ?? null : s.selectedPrefabId,
      };
    }),

  stampPrefabAt: (anchor) => {
    const state = get();
    const prefab = state.prefabs.find((p) => p.id === state.selectedPrefabId);
    if (!prefab) return;
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer || activeLayer.locked) {
      set({ statusMessage: "请先选中一个未锁定的图层再盖章放置组件" });
      return;
    }

    const placed = instantiatePrefab(prefab, anchor, state.prefabRotation);
    const currentMap = state.layerVoxels[activeLayer.id] ?? {};
    const nextMap = { ...currentMap };
    const deltas: VoxelDelta[] = [];

    for (const item of placed) {
      const k = coordKey(item.coord.x, item.coord.y, item.coord.z);
      const prevBlock = currentMap[k];
      if (prevBlock === item.blockState) continue;
      nextMap[k] = item.blockState;
      deltas.push({ key: k, prevBlock, nextBlock: item.blockState });
    }
    if (deltas.length === 0) return;

    const cmd: HistoryCommand = {
      label: `放置组件：${prefab.name}`,
      entries: [{ layerId: activeLayer.id, deltas }],
    };
    set({
      layerVoxels: { ...state.layerVoxels, [activeLayer.id]: nextMap },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已放置组件「${prefab.name}」（${deltas.length} 块，旋转 ${state.prefabRotation * 90}°）`,
    });
  },

  addReferenceImage: (img) =>
    set((s) => {
      const created: ReferenceImage = {
        ...img,
        id: `ref-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      };
      return {
        referenceImages: [...s.referenceImages, created],
        statusMessage: `已导入参考底图：${created.name}（可在 2D 视口下描图）`,
      };
    }),

  updateReferenceImage: (id, patch) =>
    set((s) => ({
      referenceImages: s.referenceImages.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    })),

  removeReferenceImage: (id) =>
    set((s) => ({
      referenceImages: s.referenceImages.filter((r) => r.id !== id),
      statusMessage: "已移除参考底图",
    })),

  importRegionsAsLayers: (sourceName, regions) =>
    set((s) => {
      const nextLayers = [...s.layers];
      const nextVoxels = { ...s.layerVoxels };
      let lastLayerId = s.activeLayerId;
      let totalImported = 0;

      for (const r of regions) {
        const lid = `layer-imp-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        const map: Record<string, string> = {};
        for (const b of r.blocks) {
          const st = formatBlockState(b.block_id, b.properties);
          map[coordKey(b.x, b.y, b.z)] = st;
        }
        if (Object.keys(map).length === 0) continue;
        totalImported += Object.keys(map).length;
        nextLayers.push({
          id: lid,
          name: `导入_${r.name}`,
          kind: "voxel",
          visible: true,
          locked: false,
          ghostXRay: false,
          blendMode: "overwrite",
        });
        nextVoxels[lid] = map;
        lastLayerId = lid;
      }

      return {
        layers: nextLayers,
        activeLayerId: lastLayerId,
        layerVoxels: nextVoxels,
        voxelRevision: s.voxelRevision + 1,
        statusMessage: `已成功导入蓝图「${sourceName}」：共 ${regions.length} 个图层，${totalImported} 个方块`,
      };
    }),

  setSelectionBox: (selectionBox, keys = null) =>
    set({ selectionBox, selectionKeys: selectionBox ? keys ?? null : null }),

  setWandMatchMode: (wandMatchMode) => set({ wandMatchMode }),

  selectConnectedPartAt: (origin, composite) => {
    const state = get();
    const startKey = coordKey(origin.x, origin.y, origin.z);
    const startVoxel = composite.voxels.get(startKey);
    if (!startVoxel) {
      set({ statusMessage: "点击位置无方块，未选中部件" });
      return 0;
    }

    const startBaseId = parseBlockState(startVoxel.blockId).blockId;
    const matchMode = state.wandMatchMode;
    const MAX_PART_BLOCKS = 20000;
    const visited = new Set<string>([startKey]);
    const queue: string[] = [startKey];
    const DIRS: [number, number, number][] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];

    let minX = origin.x,
      minY = origin.y,
      minZ = origin.z;
    let maxX = origin.x,
      maxY = origin.y,
      maxZ = origin.z;

    let head = 0;
    while (head < queue.length && visited.size < MAX_PART_BLOCKS) {
      const cur = queue[head++];
      const [x, y, z] = parseCoordKey(cur);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;

      for (const [dx, dy, dz] of DIRS) {
        const nk = coordKey(x + dx, y + dy, z + dz);
        if (visited.has(nk)) continue;
        const nv = composite.voxels.get(nk);
        if (!nv) continue;
        if (matchMode === "same_material") {
          if (parseBlockState(nv.blockId).blockId !== startBaseId) continue;
        } else {
          // connected: stay within same layer so user selects the whole architectural part cleanly
          if (nv.layerId !== startVoxel.layerId) continue;
        }
        visited.add(nk);
        queue.push(nk);
        if (visited.size >= MAX_PART_BLOCKS) break;
      }
    }

    const keys = Array.from(visited);
    const box: SelectionBox = { minX, minY, minZ, maxX, maxY, maxZ };
    set({
      selectionBox: box,
      selectionKeys: keys,
      statusMessage: `3D 魔棒已选中部件：${keys.length} 块（${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}）— 拖动三轴箭头平移，按住 Alt 拖动复制`,
    });
    return keys.length;
  },

  selectPlanarSurfaceAt: (origin, normalAxis, composite, sameMaterialOnly = true) => {
    const startKey = coordKey(origin.x, origin.y, origin.z);
    const startVoxel = composite.voxels.get(startKey);
    if (!startVoxel) return 0;

    const baseMaterial = parseBlockState(startVoxel.blockId).blockId;
    const planeDirs: [number, number, number][] =
      normalAxis === "Y"
        ? [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 0, 1],
            [0, 0, -1],
          ]
        : normalAxis === "Z"
        ? [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
          ]
        : [
            [0, 1, 0],
            [0, -1, 0],
            [0, 0, 1],
            [0, 0, -1],
          ];

    const visited = new Set<string>([startKey]);
    const queue: string[] = [startKey];
    let head = 0;
    const MAX_PLANE_BLOCKS = 20000;

    let minX = origin.x,
      maxX = origin.x;
    let minY = origin.y,
      maxY = origin.y;
    let minZ = origin.z,
      maxZ = origin.z;

    while (head < queue.length && visited.size < MAX_PLANE_BLOCKS) {
      const curr = queue[head++];
      const [cx, cy, cz] = parseCoordKey(curr);
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      if (cz < minZ) minZ = cz;
      if (cz > maxZ) maxZ = cz;

      for (const [dx, dy, dz] of planeDirs) {
        const nk = coordKey(cx + dx, cy + dy, cz + dz);
        if (visited.has(nk)) continue;
        const nv = composite.voxels.get(nk);
        if (!nv) continue;
        if (sameMaterialOnly) {
          if (parseBlockState(nv.blockId).blockId !== baseMaterial) continue;
        }
        visited.add(nk);
        queue.push(nk);
        if (visited.size >= MAX_PLANE_BLOCKS) break;
      }
    }

    const keys = Array.from(visited);
    const box: SelectionBox = { minX, minY, minZ, maxX, maxY, maxZ };
    set({
      selectionBox: box,
      selectionKeys: keys,
      statusMessage: `3D 面选已选中整面墙体/平面：${keys.length} 块（${getBlockDef(baseMaterial).name}）— 点击底部「同色随机」即可一键做旧随机化`,
    });
    return keys.length;
  },

  adjustSelectionBounds: (patch) =>
    set((s) => {
      if (!s.selectionBox) return s;
      const merged = { ...s.selectionBox, ...patch };
      const minX = Math.min(merged.minX, merged.maxX);
      const maxX = Math.max(merged.minX, merged.maxX);
      const minY = Math.min(merged.minY, merged.maxY);
      const maxY = Math.max(merged.minY, merged.maxY);
      const minZ = Math.min(merged.minZ, merged.maxZ);
      const maxZ = Math.max(merged.minZ, merged.maxZ);
      return {
        selectionBox: { minX, minY, minZ, maxX, maxY, maxZ },
        selectionKeys: null,
        statusMessage: `选区边界已微调：${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}`,
      };
    }),

  trimSelectionToContent: (composite) => {
    const s = get();
    const box = s.selectionBox;
    if (!box) return false;
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    let count = 0;

    for (const k of composite.voxels.keys()) {
      const [x, y, z] = parseCoordKey(k);
      if (
        x >= box.minX &&
        x <= box.maxX &&
        y >= box.minY &&
        y <= box.maxY &&
        z >= box.minZ &&
        z <= box.maxZ
      ) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        count++;
      }
    }
    if (count === 0) {
      set({ statusMessage: "当前选区内没有非空气方块，无法收缩贴合" });
      return false;
    }
    set({
      selectionBox: { minX, minY, minZ, maxX, maxY, maxZ },
      selectionKeys: null,
      statusMessage: `选区已贴合内容收缩为 ${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}（含 ${count} 块）`,
    });
    return true;
  },

  randomizeSelectionSurface: (composite, options, scope = "selection") => {
    const state = get();
    const box = state.selectionBox;
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    if (scope === "selection" && !box) {
      set({ statusMessage: "请先在 3D 视口选中墙体或区域再执行材质随机化" });
      return 0;
    }

    const editableLayers = new Map(
      state.layers
        .filter((l) => {
          if (l.locked) return false;
          if (scope === "active_layer") return l.id === state.activeLayerId;
          return l.visible;
        })
        .map((l) => [l.id, l])
    );

    const targets: { x: number; y: number; z: number; blockId: string; layerId: string }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (!editableLayers.has(v.layerId)) continue;
      if (scope === "selection" && box) {
        if (keySet) {
          if (!keySet.has(k)) continue;
        } else {
          const [x, y, z] = parseCoordKey(k);
          if (
            x < box.minX ||
            x > box.maxX ||
            y < box.minY ||
            y > box.maxY ||
            z < box.minZ ||
            z > box.maxZ
          ) {
            continue;
          }
        }
      }
      const [x, y, z] = parseCoordKey(k);
      targets.push({ x, y, z, blockId: v.blockId, layerId: v.layerId });
    }

    if (targets.length === 0) {
      set({ statusMessage: "目标范围内没有可编辑的方块" });
      return 0;
    }

    const computed = computeRandomizedVoxels(targets, options);
    if (computed.length === 0) return 0;

    const layerByCoord = new Map<string, string>();
    for (const t of targets) {
      layerByCoord.set(coordKey(t.x, t.y, t.z), t.layerId);
    }

    const writeByLayer = new Map<string, { key: string; blockState: string }[]>();
    const pushWrite = (lid: string, key: string, blockState: string) => {
      let arr = writeByLayer.get(lid);
      if (!arr) {
        arr = [];
        writeByLayer.set(lid, arr);
      }
      arr.push({ key, blockState });
    };

    for (const r of computed) {
      const k = coordKey(r.x, r.y, r.z);
      const lid = layerByCoord.get(k) ?? state.activeLayerId;
      const expanded = expandWithSymmetry3D(
        [{ x: r.x, y: r.y, z: r.z, blockState: r.nextBlockState }],
        state.symmetry3D
      );
      for (const ex of expanded) {
        const ek = coordKey(ex.x, ex.y, ex.z);
        const existingComp = composite.voxels.get(ek);
        if (!existingComp) continue;
        const targetLid = editableLayers.has(existingComp.layerId)
          ? existingComp.layerId
          : lid;
        if (!editableLayers.has(targetLid)) continue;
        pushWrite(targetLid, ek, ex.blockState);
      }
    }

    const nextLayerVoxels = { ...state.layerVoxels };
    const entries: LayerDeltaBatch[] = [];
    let modified = 0;

    for (const [lid, writes] of writeByLayer.entries()) {
      const orig = state.layerVoxels[lid] ?? {};
      const next = { ...orig };
      const deltas: VoxelDelta[] = [];
      const seen = new Set<string>();
      for (const w of writes) {
        if (seen.has(w.key)) continue;
        seen.add(w.key);
        const prev = orig[w.key];
        if (prev === w.blockState) continue;
        next[w.key] = w.blockState;
        deltas.push({ key: w.key, prevBlock: prev, nextBlock: w.blockState });
        modified++;
      }
      if (deltas.length > 0) {
        nextLayerVoxels[lid] = next;
        entries.push({ layerId: lid, deltas });
      }
    }

    if (entries.length === 0) {
      set({ statusMessage: "同色随机化完成（方块已处于该纹理分布）" });
      return 0;
    }

    const patternName =
      options.pattern === "cluster"
        ? "团簇风化"
        : options.pattern === "gradient_y"
        ? "高度渐变"
        : "均匀噪点";
    const cmd: HistoryCommand = {
      label: `同色材质随机化 (${patternName}, ${modified}块)`,
      entries,
    };

    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已完成「${patternName}」同色随机化：更新了 ${modified} 个方块（Ctrl+Z 可一键撤回）`,
    });
    return modified;
  },

  arrayDuplicateSelection: (composite, config) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) {
      set({ statusMessage: "请先框选或魔棒选中部件，再执行阵列复制" });
      return 0;
    }
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const editableLayers = new Set(
      state.layers
        .filter((l) => l.visible && !l.locked)
        .map((l) => l.id)
    );

    const picked: { x: number; y: number; z: number; layerId: string; blockId: string }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (!editableLayers.has(v.layerId)) continue;
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      picked.push({ x, y, z, layerId: v.layerId, blockId: v.blockId });
    }
    if (picked.length === 0) {
      set({ statusMessage: "选区内没有可阵列复制的未锁定方块" });
      return 0;
    }

    const nextLayerVoxels = { ...state.layerVoxels };
    const touched = new Set<string>(picked.map((p) => p.layerId));
    const origMaps = new Map<string, Record<string, string>>();
    for (const lid of touched) {
      const orig = state.layerVoxels[lid] ?? {};
      origMaps.set(lid, orig);
      nextLayerVoxels[lid] = { ...orig };
    }

    const writtenKeysByLayer = new Map<string, Set<string>>();
    const markWritten = (lid: string, k: string, val: string) => {
      nextLayerVoxels[lid][k] = val;
      let s = writtenKeysByLayer.get(lid);
      if (!s) {
        s = new Set<string>();
        writtenKeysByLayer.set(lid, s);
      }
      s.add(k);
    };

    if (config.mode === "linear") {
      const count = Math.max(1, Math.min(40, Math.round(config.count)));
      for (let i = 1; i <= count; i++) {
        const dx = config.stepX * i;
        const dy = config.stepY * i;
        const dz = config.stepZ * i;
        for (const p of picked) {
          markWritten(p.layerId, coordKey(p.x + dx, p.y + dy, p.z + dz), p.blockId);
        }
      }
    } else {
      const count = Math.max(2, Math.min(32, Math.round(config.count)));
      const cx = config.centerX;
      const cz = config.centerZ;
      for (let i = 1; i < count; i++) {
        const angleRad = (i * 2 * Math.PI) / count;
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);
        const rotSteps = (Math.round((i * 4) / count) % 4) as 0 | 1 | 2 | 3;

        for (const p of picked) {
          const rx = p.x - cx;
          const rz = p.z - cz;
          let nx: number;
          let nz: number;
          if (count === 4 || (count % 4 === 0 && (i * 4) % count === 0)) {
            const r = rotateCoordYCW(p.x, p.y, p.z, rotSteps, cx, cz);
            nx = r.x;
            nz = r.z;
          } else {
            nx = Math.round(cx + rx * cosA - rz * sinA);
            nz = Math.round(cz + rx * sinA + rz * cosA);
          }
          const nextState = config.autoRotate
            ? rotateBlockStateCW(p.blockId, rotSteps)
            : p.blockId;
          markWritten(p.layerId, coordKey(nx, p.y, nz), nextState);
        }
      }
    }

    const entries: LayerDeltaBatch[] = [];
    let totalPlaced = 0;
    for (const [lid, keys] of writtenKeysByLayer.entries()) {
      const orig = origMaps.get(lid)!;
      const next = nextLayerVoxels[lid];
      const deltas: VoxelDelta[] = [];
      for (const k of keys) {
        if (orig[k] !== next[k]) {
          deltas.push({ key: k, prevBlock: orig[k], nextBlock: next[k] });
          totalPlaced++;
        }
      }
      if (deltas.length > 0) entries.push({ layerId: lid, deltas });
    }

    if (entries.length === 0) return 0;

    const cmd: HistoryCommand = {
      label:
        config.mode === "linear"
          ? `选区线性阵列 ×${config.count} (${totalPlaced}块)`
          : `选区环形阵列 ×${config.count} (${totalPlaced}块)`,
      entries,
    };

    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `${cmd.label} 已生成（支持 Ctrl+Z 一步撤回）`,
    });
    return totalPlaced;
  },

  applyGeneratedVoxels: (voxels, label = "参数化构件生成", createNewLayerName) => {
    if (voxels.length === 0) return 0;
    if (createNewLayerName && createNewLayerName.trim()) {
      get().addLayer(createNewLayerName.trim(), "overwrite", "unified");
    }
    const state = get();
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer || activeLayer.locked) {
      set({ statusMessage: "当前激活图层已锁定，请切换或解锁图层" });
      return 0;
    }

    const orig = state.layerVoxels[activeLayer.id] ?? {};
    const next = { ...orig };
    const deltas: VoxelDelta[] = [];
    const seen = new Set<string>();

    for (const v of voxels) {
      const k = coordKey(v.x, v.y, v.z);
      if (seen.has(k)) continue;
      seen.add(k);
      const prev = orig[k];
      if (prev === v.blockState) continue;
      next[k] = v.blockState;
      deltas.push({ key: k, prevBlock: prev, nextBlock: v.blockState });
    }

    if (deltas.length === 0) return 0;

    const cmd: HistoryCommand = {
      label: `${label} (${deltas.length}块)`,
      entries: [{ layerId: activeLayer.id, deltas }],
    };

    set({
      layerVoxels: { ...state.layerVoxels, [activeLayer.id]: next },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `${label}：已在「${activeLayer.name}」生成 ${deltas.length} 个方块（可 Ctrl+Z 撤回）`,
    });
    return deltas.length;
  },

  translateSelection: (composite, dx, dy, dz, cloneMode = false) => {
    if (dx === 0 && dy === 0 && dz === 0) return 0;
    const state = get();
    const box = state.selectionBox;
    if (!box) return 0;

    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const editableLayers = new Map(
      state.layers
        .filter((l) => l.visible && !l.locked)
        .map((l) => [l.id, l])
    );

    const picked: { key: string; x: number; y: number; z: number; layerId: string; blockId: string }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      if (!editableLayers.has(v.layerId)) continue;
      picked.push({ key: k, x, y, z, layerId: v.layerId, blockId: v.blockId });
    }

    if (picked.length === 0) {
      set({ statusMessage: "选区内无可编辑的体素方块（请检查图层是否锁定或为参数化图层）" });
      return 0;
    }

    const nextLayerVoxels: Record<string, Record<string, string>> = { ...state.layerVoxels };
    const touchedLayers = new Set<string>(picked.map((p) => p.layerId));
    const originalMaps = new Map<string, Record<string, string>>();
    for (const lid of touchedLayers) {
      const orig = state.layerVoxels[lid] ?? {};
      originalMaps.set(lid, orig);
      nextLayerVoxels[lid] = { ...orig };
    }

    // 1. Erase old positions if Move (not Clone)
    if (!cloneMode) {
      for (const p of picked) {
        delete nextLayerVoxels[p.layerId][p.key];
      }
    }
    // 2. Write shifted positions
    const newKeys: string[] = [];
    for (const p of picked) {
      const nk = coordKey(p.x + dx, p.y + dy, p.z + dz);
      nextLayerVoxels[p.layerId][nk] = p.blockId;
      newKeys.push(nk);
    }

    // 3. Build atomic multi-layer history deltas
    const entries: LayerDeltaBatch[] = [];
    for (const lid of touchedLayers) {
      const orig = originalMaps.get(lid)!;
      const next = nextLayerVoxels[lid];
      const allKeys = new Set<string>();
      for (const p of picked) {
        if (p.layerId !== lid) continue;
        allKeys.add(p.key);
        allKeys.add(coordKey(p.x + dx, p.y + dy, p.z + dz));
      }
      const deltas: VoxelDelta[] = [];
      for (const k of allKeys) {
        if (orig[k] !== next[k]) {
          deltas.push({ key: k, prevBlock: orig[k], nextBlock: next[k] });
        }
      }
      if (deltas.length > 0) entries.push({ layerId: lid, deltas });
    }
    if (entries.length === 0) return 0;

    const nextBox: SelectionBox = {
      minX: box.minX + dx,
      minY: box.minY + dy,
      minZ: box.minZ + dz,
      maxX: box.maxX + dx,
      maxY: box.maxY + dy,
      maxZ: box.maxZ + dz,
    };

    const cmd: HistoryCommand = {
      label: `${cloneMode ? "3D 复制平移部件" : "3D 平移部件"} (${picked.length}块, Δ${dx},${dy},${dz})`,
      entries,
    };

    set({
      layerVoxels: nextLayerVoxels,
      selectionBox: nextBox,
      selectionKeys: keySet ? newKeys : null,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `${cloneMode ? "已复制并平移" : "已平移"} ${picked.length} 块（ΔX=${dx}, ΔY=${dy}, ΔZ=${dz}）`,
    });
    return picked.length;
  },

  transformSelectionInPlace: (composite, op) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) return 0;

    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const editableLayers = new Map(
      state.layers
        .filter((l) => l.visible && !l.locked)
        .map((l) => [l.id, l])
    );

    const picked: { key: string; x: number; y: number; z: number; layerId: string; blockId: string }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      if (!editableLayers.has(v.layerId)) continue;
      picked.push({ key: k, x, y, z, layerId: v.layerId, blockId: v.blockId });
    }
    if (picked.length === 0) {
      set({ statusMessage: "选区内无可变换的未锁定体素方块" });
      return 0;
    }

    const cx = Math.round((box.minX + box.maxX) / 2);
    const cz = Math.round((box.minZ + box.maxZ) / 2);

    const nextLayerVoxels: Record<string, Record<string, string>> = { ...state.layerVoxels };
    const touchedLayers = new Set<string>(picked.map((p) => p.layerId));
    const originalMaps = new Map<string, Record<string, string>>();
    for (const lid of touchedLayers) {
      const orig = state.layerVoxels[lid] ?? {};
      originalMaps.set(lid, orig);
      nextLayerVoxels[lid] = { ...orig };
    }

    for (const p of picked) {
      delete nextLayerVoxels[p.layerId][p.key];
    }

    let nMinX = Infinity,
      nMinY = Infinity,
      nMinZ = Infinity;
    let nMaxX = -Infinity,
      nMaxY = -Infinity,
      nMaxZ = -Infinity;
    const newKeys: string[] = [];
    const affectedByLayer = new Map<string, Set<string>>();

    for (const p of picked) {
      let nx = p.x;
      let ny = p.y;
      let nz = p.z;
      let nextState = p.blockId;
      if (op === "rotate_cw") {
        const rot = rotateCoordYCW(p.x, p.y, p.z, 1, cx, cz);
        nx = rot.x;
        ny = rot.y;
        nz = rot.z;
        nextState = rotateBlockStateCW(p.blockId);
      } else if (op === "mirror_x") {
        nx = box.minX + box.maxX - p.x;
        nextState = mirrorBlockState(p.blockId, "X");
      } else {
        nz = box.minZ + box.maxZ - p.z;
        nextState = mirrorBlockState(p.blockId, "Z");
      }

      const nk = coordKey(nx, ny, nz);
      nextLayerVoxels[p.layerId][nk] = nextState;
      newKeys.push(nk);

      if (nx < nMinX) nMinX = nx;
      if (ny < nMinY) nMinY = ny;
      if (nz < nMinZ) nMinZ = nz;
      if (nx > nMaxX) nMaxX = nx;
      if (ny > nMaxY) nMaxY = ny;
      if (nz > nMaxZ) nMaxZ = nz;

      let setL = affectedByLayer.get(p.layerId);
      if (!setL) {
        setL = new Set<string>();
        affectedByLayer.set(p.layerId, setL);
      }
      setL.add(p.key);
      setL.add(nk);
    }

    const entries: LayerDeltaBatch[] = [];
    for (const lid of touchedLayers) {
      const orig = originalMaps.get(lid)!;
      const next = nextLayerVoxels[lid];
      const keysL = affectedByLayer.get(lid) ?? new Set<string>();
      const deltas: VoxelDelta[] = [];
      for (const k of keysL) {
        if (orig[k] !== next[k]) {
          deltas.push({ key: k, prevBlock: orig[k], nextBlock: next[k] });
        }
      }
      if (deltas.length > 0) entries.push({ layerId: lid, deltas });
    }
    if (entries.length === 0) return 0;

    const labelMap = {
      rotate_cw: "原位顺时针旋转 90°",
      mirror_x: "原位 X 轴镜像",
      mirror_z: "原位 Z 轴镜像",
    };

    const cmd: HistoryCommand = {
      label: `选区${labelMap[op]} (${picked.length}块)`,
      entries,
    };

    set({
      layerVoxels: nextLayerVoxels,
      selectionBox: { minX: nMinX, minY: nMinY, minZ: nMinZ, maxX: nMaxX, maxY: nMaxY, maxZ: nMaxZ },
      selectionKeys: keySet ? newKeys : null,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `选区已${labelMap[op]}（${picked.length} 块，楼梯/门朝向已自动同步）`,
    });
    return picked.length;
  },

  extractSelectionToNewLayer: (composite, name) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) return 0;
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const editableLayers = new Set(
      state.layers
        .filter((l) => l.visible && !l.locked)
        .map((l) => l.id)
    );

    const picked: { key: string; layerId: string; blockId: string }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      if (!editableLayers.has(v.layerId)) continue;
      picked.push({ key: k, layerId: v.layerId, blockId: v.blockId });
    }
    if (picked.length === 0) {
      set({ statusMessage: "选区内没有可提取的方块" });
      return 0;
    }

    const newLayerId = `layer-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newLayerName = name?.trim() || `提取部件 ${state.layers.length + 1}`;
    const newLayer: LayerMeta = {
      id: newLayerId,
      name: newLayerName,
      kind: "voxel",
      visible: true,
      locked: false,
      ghostXRay: false,
      blendMode: "overwrite",
    };

    const nextLayerVoxels: Record<string, Record<string, string>> = { ...state.layerVoxels };
    const newMap: Record<string, string> = {};
    const touched = new Set<string>();
    for (const p of picked) {
      touched.add(p.layerId);
      if (!nextLayerVoxels[p.layerId] || nextLayerVoxels[p.layerId] === state.layerVoxels[p.layerId]) {
        nextLayerVoxels[p.layerId] = { ...(state.layerVoxels[p.layerId] ?? {}) };
      }
      delete nextLayerVoxels[p.layerId][p.key];
      newMap[p.key] = p.blockId;
    }
    nextLayerVoxels[newLayerId] = newMap;

    const entries: LayerDeltaBatch[] = [];
    for (const lid of touched) {
      const orig = state.layerVoxels[lid] ?? {};
      const next = nextLayerVoxels[lid];
      const deltas: VoxelDelta[] = [];
      for (const p of picked) {
        if (p.layerId !== lid) continue;
        if (orig[p.key] !== next[p.key]) {
          deltas.push({ key: p.key, prevBlock: orig[p.key], nextBlock: next[p.key] });
        }
      }
      if (deltas.length > 0) entries.push({ layerId: lid, deltas });
    }
    entries.push({
      layerId: newLayerId,
      deltas: picked.map((p) => ({ key: p.key, prevBlock: undefined, nextBlock: p.blockId })),
    });

    const cmd: HistoryCommand = {
      label: `提取部件为新图层「${newLayerName}」`,
      entries,
    };

    set({
      layers: [...state.layers, newLayer],
      activeLayerId: newLayerId,
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已将 ${picked.length} 块提取至新图层「${newLayerName}」`,
    });
    return picked.length;
  },

  saveSelectionAsPrefab: (composite, name) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) {
      set({ statusMessage: "请先在 2D 或 3D 视口中框选部件再保存为组件" });
      return null;
    }
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const voxelMap: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of composite.voxels.entries()) {
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      voxelMap[k] = v.blockId;
      count++;
    }
    if (count === 0) {
      set({ statusMessage: "选区内无方块，无法创建 Prefab 组件" });
      return null;
    }
    const prefab = createPrefabFromVoxelMap(name.trim() || `精选构件_${state.prefabs.length + 1}`, voxelMap);
    if (!prefab) return null;
    set({
      prefabs: [...state.prefabs, prefab],
      selectedPrefabId: prefab.id,
      statusMessage: `已将选区（${count} 块）存为可复用构件「${prefab.name}」，手动与 AI 均可直接复用`,
    });
    return prefab;
  },

  replaceBlocksInScope: (
    composite,
    fromBlockId,
    toBlockId,
    scope,
    preserveProperties = true
  ) => {
    const state = get();
    const targetFromBase = parseBlockState(fromBlockId).blockId;
    const parsedTo = parseBlockState(toBlockId);
    if (!targetFromBase || !parsedTo.blockId) return 0;

    const box = state.selectionBox;
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    if (scope === "selection" && !box) {
      set({ statusMessage: "当前未框选区域，无法在选区内替换材质" });
      return 0;
    }

    const candidateLayers = state.layers.filter((l) => {
      if (l.locked) return false;
      if (scope === "active_layer") return l.id === state.activeLayerId;
      return l.visible;
    });
    const allowedLayerIds = new Set(candidateLayers.map((l) => l.id));

    const nextLayerVoxels: Record<string, Record<string, string>> = { ...state.layerVoxels };
    const entries: LayerDeltaBatch[] = [];
    let totalReplaced = 0;

    if (scope === "selection" && box) {
      const byLayer = new Map<string, { key: string; nextState: string }[]>();
      for (const [k, v] of composite.voxels.entries()) {
        if (!allowedLayerIds.has(v.layerId)) continue;
        if (keySet && !keySet.has(k)) continue;
        const [x, y, z] = parseCoordKey(k);
        if (
          !keySet &&
          (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
        ) {
          continue;
        }
        const parsedOld = parseBlockState(v.blockId);
        if (parsedOld.blockId !== targetFromBase) continue;
        const nextState =
          preserveProperties && Object.keys(parsedOld.properties).length > 0 && Object.keys(parsedTo.properties).length === 0
            ? formatBlockState(parsedTo.blockId, parsedOld.properties)
            : toBlockId;
        if (nextState === v.blockId) continue;
        let arr = byLayer.get(v.layerId);
        if (!arr) {
          arr = [];
          byLayer.set(v.layerId, arr);
        }
        arr.push({ key: k, nextState });
      }
      for (const [lid, items] of byLayer.entries()) {
        const orig = state.layerVoxels[lid] ?? {};
        const next = { ...orig };
        const deltas: VoxelDelta[] = [];
        for (const it of items) {
          const prev = orig[it.key];
          if (prev === it.nextState) continue;
          next[it.key] = it.nextState;
          deltas.push({ key: it.key, prevBlock: prev, nextBlock: it.nextState });
          totalReplaced++;
        }
        if (deltas.length > 0) {
          nextLayerVoxels[lid] = next;
          entries.push({ layerId: lid, deltas });
        }
      }
    } else {
      for (const layer of candidateLayers) {
        const orig = state.layerVoxels[layer.id] ?? {};
        const deltas: VoxelDelta[] = [];
        let next: Record<string, string> | null = null;
        for (const [k, oldState] of Object.entries(orig)) {
          const parsedOld = parseBlockState(oldState);
          if (parsedOld.blockId !== targetFromBase) continue;
          const nextState =
            preserveProperties && Object.keys(parsedOld.properties).length > 0 && Object.keys(parsedTo.properties).length === 0
              ? formatBlockState(parsedTo.blockId, parsedOld.properties)
              : toBlockId;
          if (nextState === oldState) continue;
          if (!next) next = { ...orig };
          next[k] = nextState;
          deltas.push({ key: k, prevBlock: oldState, nextBlock: nextState });
          totalReplaced++;
        }
        if (next && deltas.length > 0) {
          nextLayerVoxels[layer.id] = next;
          entries.push({ layerId: layer.id, deltas });
        }
      }
    }

    if (totalReplaced === 0) {
      set({ statusMessage: `未在指定范围内找到可替换的「${getBlockDef(targetFromBase).name}」` });
      return 0;
    }

    const cmd: HistoryCommand = {
      label: `批量替换材质 (${getBlockDef(targetFromBase).name} → ${getBlockDef(parsedTo.blockId).name}, ${totalReplaced}块)`,
      entries,
    };
    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已批量替换 ${totalReplaced} 块：${getBlockDef(targetFromBase).name} → ${getBlockDef(parsedTo.blockId).name}（Ctrl+Z 可撤回）`,
    });
    return totalReplaced;
  },

  copySelection: (composite) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) {
      set({ statusMessage: "请先用「框选 (M)」或 3D 框选/魔棒选中部件再复制" });
      return;
    }
    const keySet = state.selectionKeys ? new Set(state.selectionKeys) : null;
    const voxels: PrefabVoxel[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (keySet && !keySet.has(k)) continue;
      const [x, y, z] = parseCoordKey(k);
      if (
        !keySet &&
        (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY || z < box.minZ || z > box.maxZ)
      ) {
        continue;
      }
      voxels.push({
        dx: x - box.minX,
        dy: y - box.minY,
        dz: z - box.minZ,
        blockState: v.blockId,
      });
    }
    if (voxels.length === 0) {
      set({ statusMessage: "当前选区内没有方块可复制" });
      return;
    }
    const sizeX = box.maxX - box.minX + 1;
    const sizeY = box.maxY - box.minY + 1;
    const sizeZ = box.maxZ - box.minZ + 1;
    set({
      clipboard: { sizeX, sizeY, sizeZ, voxels },
      clipboardRotation: 0,
      clipboardMirrorX: false,
      clipboardMirrorZ: false,
      statusMessage: `已复制选区：${voxels.length} 个方块（${sizeX}×${sizeY}×${sizeZ}），按 Ctrl+V 进入粘贴预览`,
    });
  },

  cutSelection: (composite) => {
    const state = get();
    const box = state.selectionBox;
    if (!box) {
      set({ statusMessage: "请先框选区域再剪切" });
      return;
    }
    state.copySelection(composite);
    const coords: Vec3i[] = [];
    if (state.selectionKeys) {
      for (const k of state.selectionKeys) {
        const [x, y, z] = parseCoordKey(k);
        coords.push({ x, y, z });
      }
    } else {
      for (let x = box.minX; x <= box.maxX; x++) {
        for (let y = box.minY; y <= box.maxY; y++) {
          for (let z = box.minZ; z <= box.maxZ; z++) {
            coords.push({ x, y, z });
          }
        }
      }
    }
    state.eraseVoxelBatch(coords, "剪切选区");
  },

  deleteSelection: () => {
    const state = get();
    const box = state.selectionBox;
    if (!box) return;
    const coords: Vec3i[] = [];
    if (state.selectionKeys) {
      for (const k of state.selectionKeys) {
        const [x, y, z] = parseCoordKey(k);
        coords.push({ x, y, z });
      }
    } else {
      for (let x = box.minX; x <= box.maxX; x++) {
        for (let y = box.minY; y <= box.maxY; y++) {
          for (let z = box.minZ; z <= box.maxZ; z++) {
            coords.push({ x, y, z });
          }
        }
      }
    }
    state.eraseVoxelBatch(coords, "删除选区");
  },

  hydrateStyleLibrary: (data) => {
    const disabledSet = new Set(data.disabledBuiltinRuleIds ?? []);
    const mergedBuiltins = DEFAULT_ARCHITECT_RULES.map((r) => ({
      ...r,
      enabled: !disabledSet.has(r.id),
    }));
    const customs: ArchitectRuleItem[] = (data.customRules ?? []).map((r) => ({
      ...r,
      builtin: false,
    }));
    set({
      styleDnaProfiles: Array.isArray(data.profiles) ? data.profiles : [],
      activeStyleDnaId: data.activeDnaId ?? null,
      architectRules: [...mergedBuiltins, ...customs],
    });
  },

  exportStyleLibraryData: () => {
    const s = get();
    const disabledBuiltinRuleIds = s.architectRules
      .filter((r) => r.builtin && !r.enabled)
      .map((r) => r.id);
    const customRules = s.architectRules
      .filter((r) => !r.builtin)
      .map(({ id, category, title, rule, enabled }) => ({
        id,
        category,
        title,
        rule,
        enabled,
      }));
    return {
      version: 1,
      activeDnaId: s.activeStyleDnaId,
      profiles: s.styleDnaProfiles,
      customRules,
      disabledBuiltinRuleIds,
    };
  },

  addStyleDnaProfile: (profile, activate = true) =>
    set((s) => ({
      styleDnaProfiles: [profile, ...s.styleDnaProfiles.filter((p) => p.id !== profile.id)],
      activeStyleDnaId: activate ? profile.id : s.activeStyleDnaId,
      statusMessage: `已学习真人建筑风格 DNA「${profile.name}」（微雕占比 ${profile.microDetail.detailRatioPercent}%）`,
    })),

  removeStyleDnaProfile: (id) =>
    set((s) => ({
      styleDnaProfiles: s.styleDnaProfiles.filter((p) => p.id !== id),
      activeStyleDnaId: s.activeStyleDnaId === id ? null : s.activeStyleDnaId,
    })),

  setActiveStyleDnaId: (id) =>
    set((s) => {
      const found = s.styleDnaProfiles.find((p) => p.id === id);
      return {
        activeStyleDnaId: id,
        statusMessage: found
          ? `已激活参考风格 DNA「${found.name}」，外部 AI 将自动读取其比例与工法`
          : "已取消激活默认参考风格",
      };
    }),

  toggleArchitectRule: (id) =>
    set((s) => ({
      architectRules: s.architectRules.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    })),

  addCustomArchitectRule: (title, rule, category = "自定义") =>
    set((s) => ({
      architectRules: [
        ...s.architectRules,
        {
          id: `custom-rule-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          category,
          title: title.trim() || "自定义规则",
          rule: rule.trim(),
          enabled: true,
          builtin: false,
        },
      ],
      statusMessage: `已新增 AI 建筑规划规则「${title.trim()}」`,
    })),

  removeCustomArchitectRule: (id) =>
    set((s) => ({
      architectRules: s.architectRules.filter((r) => r.builtin || r.id !== id),
    })),

  addRecentProjectPath: (path) =>
    set((s) => {
      const next = [path, ...s.recentProjectPaths.filter((p) => p !== path)].slice(0, 8);
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("mcbcad_recent_projects", JSON.stringify(next));
        }
      } catch {
        // ignore
      }
      return { recentProjectPaths: next };
    }),

  markProjectSaved: () => set((s) => ({ lastSavedRevision: s.voxelRevision })),

  beginPasteMode: () =>
    set((s) => {
      if (!s.clipboard || s.clipboard.voxels.length === 0) {
        return { statusMessage: "剪贴板为空，请先用「框选 (M)」并 Ctrl+C 复制区域" };
      }
      return {
        activeTool: "paste",
        statusMessage: `粘贴模式已开启（${s.clipboard.voxels.length} 块）：在 2D 或 3D 视口中点击落位，按 Tab 旋转 90°`,
      };
    }),

  rotateClipboardCW: () =>
    set((s) => {
      const next = ((s.clipboardRotation + 1) % 4) as 0 | 1 | 2 | 3;
      return {
        clipboardRotation: next,
        statusMessage: `粘贴预览已顺时针旋转至 ${next * 90}°（楼梯/原木朝向已同步变换）`,
      };
    }),

  toggleClipboardMirrorX: () =>
    set((s) => ({
      clipboardMirrorX: !s.clipboardMirrorX,
      statusMessage: `粘贴预览 X 轴镜像：${!s.clipboardMirrorX ? "开启" : "关闭"}`,
    })),

  toggleClipboardMirrorZ: () =>
    set((s) => ({
      clipboardMirrorZ: !s.clipboardMirrorZ,
      statusMessage: `粘贴预览 Z 轴镜像：${!s.clipboardMirrorZ ? "开启" : "关闭"}`,
    })),

  pasteClipboardAt: (anchor) => {
    const state = get();
    if (!state.clipboard || state.clipboard.voxels.length === 0) return;
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer || activeLayer.locked) {
      set({ statusMessage: "请先选中一个未锁定的图层再粘贴" });
      return;
    }

    const placed = transformVoxelList(
      state.clipboard.voxels,
      anchor,
      state.clipboardRotation,
      state.clipboardMirrorX,
      state.clipboardMirrorZ
    );

    const currentMap = state.layerVoxels[activeLayer.id] ?? {};
    const nextMap = { ...currentMap };
    const deltas: VoxelDelta[] = [];

    for (const item of placed) {
      const k = coordKey(item.coord.x, item.coord.y, item.coord.z);
      const prevBlock = currentMap[k];
      if (prevBlock === item.blockState) continue;
      nextMap[k] = item.blockState;
      deltas.push({ key: k, prevBlock, nextBlock: item.blockState });
    }
    if (deltas.length === 0) return;

    const cmd: HistoryCommand = {
      label: `粘贴选区 (${deltas.length}块)`,
      entries: [{ layerId: activeLayer.id, deltas }],
    };
    set({
      layerVoxels: { ...state.layerVoxels, [activeLayer.id]: nextMap },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已粘贴 ${deltas.length} 个方块到图层「${activeLayer.name}」（可继续点击粘贴或按 Esc 退出）`,
    });
  },

  registerJarTexturesAsBlocks: (stems) => {
    const added = registerDiscoveredJarBlocks(stems);
    set((s) => ({
      catalogRevision: s.catalogRevision + 1,
      statusMessage:
        added.length > 0
          ? `已解锁 ${added.length} 个原版扩展方块`
          : "已扫描完毕，所有可用原版方块均已注册",
    }));
    return added.length;
  },

  applyLoadedResourcePack: (loaded) => {
    let totalRegistered = 0;
    let added = 0;
    if (loaded.discovered_blocks && loaded.discovered_blocks.length > 0) {
      const res = registerDiscoveredBlocks(loaded.discovered_blocks);
      added = res.addedCount;
      totalRegistered = res.totalCount;
    } else {
      const extra = registerDiscoveredJarBlocks(Object.keys(loaded.textures));
      added = extra.length;
      totalRegistered = added;
    }

    const langHint = loaded.has_zh_lang ? "含官方简体中文译名" : "已启用智能中文拼译";
    set((s) => ({
      resourcePack: {
        loaded: true,
        sourceName: loaded.source_name,
        sourcePath: loaded.source_path,
        loadedCount: loaded.loaded_count,
        textures: loaded.textures,
      },
      catalogRevision: s.catalogRevision + 1,
      statusMessage: `已加载 ${loaded.source_name}：共注册 ${totalRegistered} 个原版方块（新增 ${added} 个，${langHint}，提取 ${loaded.loaded_count} 张贴图）`,
    }));
  },

  toggleFavoriteBlock: (blockId) =>
    set((s) => {
      const exists = s.favoriteBlockIds.includes(blockId);
      const next = exists
        ? s.favoriteBlockIds.filter((id) => id !== blockId)
        : [blockId, ...s.favoriteBlockIds];
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("mcbcad_favorites", JSON.stringify(next));
        }
      } catch {
        // ignore storage errors
      }
      return { favoriteBlockIds: next };
    }),

  setActiveDatum: (id) =>
    set((s) => ({
      activeDatumId: id,
      datums: s.datums.map((d) => ({
        ...d,
        visible: d.id === id ? true : d.visible,
      })),
    })),

  addDatum: (axis, offset, name) =>
    set((s) => {
      const id = `datum-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const colorMap: Record<DatumAxis, string> = {
        Y: "#38bdf8",
        Z: "#34d399",
        X: "#fb923c",
      };
      const defaultName =
        axis === "Y"
          ? `楼层基准面 (Y=${offset})`
          : axis === "Z"
          ? `正立面基准面 (Z=${offset})`
          : `侧立面基准面 (X=${offset})`;
      const newDatum: DatumPlane = {
        id,
        name: name?.trim() || defaultName,
        axis,
        offset,
        visible: true,
        color: colorMap[axis],
      };
      return {
        datums: [...s.datums, newDatum],
        activeDatumId: id,
        statusMessage: `已新建并切换至基准面：${newDatum.name}`,
      };
    }),

  removeDatum: (id) =>
    set((s) => {
      const target = s.datums.find((d) => d.id === id);
      if (!target || target.isDefault || s.datums.length <= 1) return s;
      const nextDatums = s.datums.filter((d) => d.id !== id);
      const nextActive =
        s.activeDatumId === id ? nextDatums[0].id : s.activeDatumId;
      return { datums: nextDatums, activeDatumId: nextActive };
    }),

  nudgeActiveDatumOffset: (delta) =>
    set((s) => ({
      datums: s.datums.map((d) => {
        if (d.id !== s.activeDatumId) return d;
        const nextOffset = d.offset + delta;
        const updatedName = d.name.replace(/\(([XYZ])=-?\d+\)/, `($1=${nextOffset})`);
        return { ...d, offset: nextOffset, name: updatedName };
      }),
    })),

  setDatumOffset: (id, offset) =>
    set((s) => ({
      datums: s.datums.map((d) => {
        if (d.id !== id) return d;
        const updatedName = d.name.replace(/\(([XYZ])=-?\d+\)/, `($1=${offset})`);
        return { ...d, offset, name: updatedName };
      }),
    })),

  toggleDatumVisibility: (id) =>
    set((s) => ({
      datums: s.datums.map((d) =>
        d.id === id ? { ...d, visible: !d.visible } : d
      ),
    })),

  setActiveLayer: (activeLayerId) =>
    set((s) => {
      const feats = s.layerFeatures[activeLayerId] ?? [];
      return {
        activeLayerId,
        selectedFeatureId: feats.length > 0 ? feats[0].id : null,
      };
    }),

  addLayer: (name, blendMode = "overwrite", _kind = "unified") =>
    set((s) => {
      const id = `layer-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const defaultName = `设计图层 ${s.layers.length + 1}`;
      const layer: LayerMeta = {
        id,
        name: name?.trim() || defaultName,
        kind: "unified",
        visible: true,
        locked: false,
        ghostXRay: false,
        blendMode,
      };
      return {
        layers: [...s.layers, layer],
        activeLayerId: id,
        layerVoxels: { ...s.layerVoxels, [id]: {} },
        layerFeatures: { ...s.layerFeatures, [id]: [] },
        selectedFeatureId: null,
        statusMessage: `已新建统一设计图层：${layer.name}（同时支持手绘体素与 SolidWorks 参数特征）`,
      };
    }),

  removeLayer: (id) =>
    set((s) => {
      if (s.layers.length <= 1) return s;
      const nextLayers = s.layers.filter((l) => l.id !== id);
      const nextVoxels = { ...s.layerVoxels };
      delete nextVoxels[id];
      const nextFeatures = { ...s.layerFeatures };
      delete nextFeatures[id];
      const nextActive =
        s.activeLayerId === id
          ? nextLayers[nextLayers.length - 1].id
          : s.activeLayerId;
      return {
        layers: nextLayers,
        activeLayerId: nextActive,
        layerVoxels: nextVoxels,
        layerFeatures: nextFeatures,
        voxelRevision: s.voxelRevision + 1,
      };
    }),

  renameLayer: (id, name) =>
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, name } : l)),
    })),

  moveLayer: (id, direction) =>
    set((s) => {
      const idx = s.layers.findIndex((l) => l.id === id);
      if (idx === -1) return s;
      const targetIdx = direction === "up" ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= s.layers.length) return s;
      const next = [...s.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { layers: next, voxelRevision: s.voxelRevision + 1 };
    }),

  toggleLayerVisible: (id) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, visible: !l.visible } : l
      ),
      voxelRevision: s.voxelRevision + 1,
    })),

  toggleLayerLocked: (id) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, locked: !l.locked } : l
      ),
    })),

  toggleLayerGhost: (id) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, ghostXRay: !l.ghostXRay } : l
      ),
      voxelRevision: s.voxelRevision + 1,
    })),

  setLayerBlendMode: (id, blendMode) =>
    set((s) => ({
      layers: s.layers.map((l) => (l.id === id ? { ...l, blendMode } : l)),
      voxelRevision: s.voxelRevision + 1,
    })),

  setLayerMaskTarget: (id, maskTargetBlock) =>
    set((s) => ({
      layers: s.layers.map((l) =>
        l.id === id ? { ...l, maskTargetBlock } : l
      ),
      voxelRevision: s.voxelRevision + 1,
    })),

  setSelectedFeatureId: (selectedFeatureId) =>
    set((s) => ({
      selectedFeatureId,
      rightPanelTab: selectedFeatureId ? "feature" : s.rightPanelTab,
    })),

  addParametricFeature: (layerId, feature) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      return {
        layerFeatures: {
          ...s.layerFeatures,
          [layerId]: [...prev, feature],
        },
        selectedFeatureId: feature.id,
        rightPanelTab: "feature",
        voxelRevision: s.voxelRevision + 1,
        statusMessage: `已添加特征「${feature.name}」（可在右侧特征属性栏实时调参）`,
      };
    }),

  updateParametricFeature: (layerId, featureId, patch) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      return {
        layerFeatures: {
          ...s.layerFeatures,
          [layerId]: prev.map((f) =>
            f.id === featureId ? { ...f, ...patch } : f
          ),
        },
        voxelRevision: s.voxelRevision + 1,
      };
    }),

  removeParametricFeature: (layerId, featureId) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      const next = prev.filter((f) => f.id !== featureId);
      return {
        layerFeatures: {
          ...s.layerFeatures,
          [layerId]: next,
        },
        selectedFeatureId:
          s.selectedFeatureId === featureId ? next[0]?.id ?? null : s.selectedFeatureId,
        voxelRevision: s.voxelRevision + 1,
        statusMessage: "已删除参数化特征",
      };
    }),

  toggleParametricFeature: (layerId, featureId) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      return {
        layerFeatures: {
          ...s.layerFeatures,
          [layerId]: prev.map((f) =>
            f.id === featureId ? { ...f, enabled: !f.enabled } : f
          ),
        },
        voxelRevision: s.voxelRevision + 1,
      };
    }),

  moveParametricFeature: (layerId, featureId, direction) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      const idx = prev.findIndex((f) => f.id === featureId);
      if (idx === -1) return s;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return s;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return {
        layerFeatures: { ...s.layerFeatures, [layerId]: next },
        voxelRevision: s.voxelRevision + 1,
      };
    }),

  duplicateParametricFeature: (layerId, featureId) =>
    set((s) => {
      const prev = s.layerFeatures[layerId] ?? [];
      const src = prev.find((f) => f.id === featureId);
      if (!src) return s;
      const copy: ParametricFeature = {
        ...src,
        id: `feat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: `${src.name} 副本`,
      };
      return {
        layerFeatures: { ...s.layerFeatures, [layerId]: [...prev, copy] },
        selectedFeatureId: copy.id,
        rightPanelTab: "feature",
        voxelRevision: s.voxelRevision + 1,
        statusMessage: `已复制特征：${copy.name}`,
      };
    }),

  bakeLayerFeatures: (layerId) =>
    set((s) => {
      const layer = s.layers.find((l) => l.id === layerId);
      if (!layer) return s;
      const evaluated = evaluateUnifiedLayer(
        s.layerVoxels[layerId],
        s.layerFeatures[layerId]
      );
      const cleanVoxels: Record<string, string> = {};
      for (const [k, v] of Object.entries(evaluated)) {
        if (v !== CUT_MARKER && v !== ERASE_MARKER) cleanVoxels[k] = v;
      }
      const nextFeatures = { ...s.layerFeatures, [layerId]: [] };
      return {
        layers: s.layers.map((l) =>
          l.id === layerId ? { ...l, kind: "unified" } : l
        ),
        layerVoxels: {
          ...s.layerVoxels,
          [layerId]: cleanVoxels,
        },
        layerFeatures: nextFeatures,
        selectedFeatureId: null,
        rightPanelTab: s.rightPanelTab === "feature" ? "blocks" : s.rightPanelTab,
        voxelRevision: s.voxelRevision + 1,
        statusMessage: `已将「${layer.name}」的所有特征烘培合并为体素方块（共 ${Object.keys(cleanVoxels).length} 块）`,
      };
    }),

  rasterizeParametricLayer: (layerId) => {
    get().bakeLayerFeatures(layerId);
  },

  rotateActiveLayerCW: () => {
    const state = get();
    const layer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!layer || layer.locked) {
      set({ statusMessage: "请选中一个未锁定的图层后再执行 90° 旋转" });
      return;
    }
    const oldMap = state.layerVoxels[layer.id] ?? {};
    const keys = Object.keys(oldMap);
    if (keys.length === 0) return;

    const newMap: Record<string, string> = {};
    for (const k of keys) {
      const [x, y, z] = parseCoordKey(k);
      const rot = rotateCoordYCW(x, y, z, 1, 0, 0);
      const nextState = rotateBlockStateCW(oldMap[k], 1);
      newMap[coordKey(rot.x, rot.y, rot.z)] = nextState;
    }

    const allKeys = new Set([...keys, ...Object.keys(newMap)]);
    const deltas: VoxelDelta[] = [];
    for (const k of allKeys) {
      if (oldMap[k] !== newMap[k]) {
        deltas.push({ key: k, prevBlock: oldMap[k], nextBlock: newMap[k] });
      }
    }
    if (deltas.length === 0) return;

    const cmd: HistoryCommand = {
      label: `顺时针旋转 90° (${layer.name})`,
      entries: [{ layerId: layer.id, deltas }],
    };
    set({
      layerVoxels: { ...state.layerVoxels, [layer.id]: newMap },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已将图层「${layer.name}」顺时针旋转 90°（楼梯/原木朝向已自动映射）`,
    });
  },

  mirrorActiveLayer: (axis) => {
    const state = get();
    const layer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!layer || layer.locked) {
      set({ statusMessage: "请选中一个未锁定的图层后再执行镜像翻转" });
      return;
    }
    const oldMap = state.layerVoxels[layer.id] ?? {};
    const keys = Object.keys(oldMap);
    if (keys.length === 0) return;

    const newMap: Record<string, string> = {};
    for (const k of keys) {
      const [x, y, z] = parseCoordKey(k);
      const mx = axis === "X" ? -x : x;
      const mz = axis === "Z" ? -z : z;
      const nextState = mirrorBlockState(oldMap[k], axis);
      newMap[coordKey(mx, y, mz)] = nextState;
    }

    const allKeys = new Set([...keys, ...Object.keys(newMap)]);
    const deltas: VoxelDelta[] = [];
    for (const k of allKeys) {
      if (oldMap[k] !== newMap[k]) {
        deltas.push({ key: k, prevBlock: oldMap[k], nextBlock: newMap[k] });
      }
    }
    if (deltas.length === 0) return;

    const cmd: HistoryCommand = {
      label: `沿 ${axis} 轴镜像 (${layer.name})`,
      entries: [{ layerId: layer.id, deltas }],
    };
    set({
      layerVoxels: { ...state.layerVoxels, [layer.id]: newMap },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `已将图层「${layer.name}」沿 ${axis} 轴镜像（楼梯朝向已自动翻转）`,
    });
  },

  applyVoxelBatch: (coords, blockId, label = "编辑方块", useSymmetry3D = false) => {
    const state = get();
    if (blockId === null) {
      state.eraseVoxelBatch(
        coords,
        label,
        state.toolOptions.eraseAllVisibleLayers,
        useSymmetry3D
      );
      return;
    }

    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer) return;
    if (activeLayer.locked) {
      set({ statusMessage: `图层「${activeLayer.name}」已锁定，请先解锁后再绘制` });
      return;
    }

    const currentMap = state.layerVoxels[activeLayer.id] ?? {};
    const nextMap = { ...currentMap };
    const deltas: VoxelDelta[] = [];
    const seen = new Set<string>();

    const baseItems = coords.map((c) => ({
      x: c.x,
      y: c.y,
      z: c.z,
      blockState: blockId,
    }));
    const finalItems = useSymmetry3D
      ? expandWithSymmetry3D(baseItems, state.symmetry3D)
      : baseItems;

    for (const item of finalItems) {
      const k = coordKey(item.x, item.y, item.z);
      if (seen.has(k)) continue;
      seen.add(k);

      const prevBlock = currentMap[k];
      if (prevBlock === item.blockState) continue;

      nextMap[k] = item.blockState;
      deltas.push({ key: k, prevBlock, nextBlock: item.blockState });
    }

    if (deltas.length === 0) return;

    const cmd: HistoryCommand = {
      label,
      entries: [{ layerId: activeLayer.id, deltas }],
    };

    set({
      layerVoxels: {
        ...state.layerVoxels,
        [activeLayer.id]: nextMap,
      },
      voxelRevision: state.voxelRevision + 1,
      undoStack: pushHistoryCapped(state.undoStack, cmd),
      redoStack: [],
      statusMessage: `${label}：修改了 ${deltas.length} 个方块（图层：${activeLayer.name}）`,
    });
  },

  eraseVoxelBatch: (coords, label = "删除方块", allVisibleLayers, useSymmetry3D = false) => {
    const state = get();
    const eraseAll =
      allVisibleLayers !== undefined
        ? allVisibleLayers
        : state.toolOptions.eraseAllVisibleLayers;

    const targetLayers = eraseAll
      ? state.layers.filter((l) => l.visible && !l.locked)
      : state.layers.filter((l) => l.id === state.activeLayerId && !l.locked);

    if (targetLayers.length === 0) {
      set({ statusMessage: "没有可删除的未锁定图层，请先切换或解锁图层" });
      return;
    }

    const expandedErase = useSymmetry3D
      ? expandWithSymmetry3D(
          coords.map((c) => ({ x: c.x, y: c.y, z: c.z, blockState: "minecraft:air" })),
          state.symmetry3D
        )
      : coords;

    const coordKeys = Array.from(
      new Set(expandedErase.map((c) => coordKey(c.x, c.y, c.z)))
    );
    if (coordKeys.length === 0) return;

    const nextLayerVoxels = { ...state.layerVoxels };
    const entries: LayerDeltaBatch[] = [];
    let totalDeleted = 0;

    for (const layer of targetLayers) {
      const currentMap = state.layerVoxels[layer.id] ?? {};
      const features = state.layerFeatures[layer.id] ?? [];
      const hasFeatures = features.some((f) => f.enabled);
      const featureOnlyMap = hasFeatures ? evaluateUnifiedLayer({}, features) : {};
      const unifiedMap = hasFeatures
        ? evaluateUnifiedLayer(currentMap, features)
        : currentMap;

      const deltas: VoxelDelta[] = [];
      let nextMap: Record<string, string> | null = null;

      for (const k of coordKeys) {
        const prevBlock = currentMap[k];
        const existsInFeatureOnly =
          featureOnlyMap[k] !== undefined &&
          featureOnlyMap[k] !== CUT_MARKER &&
          featureOnlyMap[k] !== ERASE_MARKER;
        const existsInUnified =
          unifiedMap[k] !== undefined &&
          unifiedMap[k] !== CUT_MARKER &&
          unifiedMap[k] !== ERASE_MARKER;

        if (prevBlock === undefined && !existsInUnified) continue;
        if (prevBlock === ERASE_MARKER) continue;

        if (!nextMap) nextMap = { ...currentMap };
        if (existsInFeatureOnly || (hasFeatures && existsInUnified && prevBlock === undefined)) {
          nextMap[k] = ERASE_MARKER;
          deltas.push({ key: k, prevBlock, nextBlock: ERASE_MARKER });
        } else {
          delete nextMap[k];
          deltas.push({ key: k, prevBlock, nextBlock: undefined });
        }
      }

      if (nextMap && deltas.length > 0) {
        nextLayerVoxels[layer.id] = nextMap;
        entries.push({ layerId: layer.id, deltas });
        totalDeleted += deltas.length;
      }
    }

    if (entries.length === 0) {
      if (!eraseAll) {
        const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
        set({
          statusMessage: `当前图层「${activeLayer?.name ?? ""}」该位置无方块（可开启「穿透删除所有可见层」）`,
        });
      }
      return;
    }

    const cmd: HistoryCommand = { label, entries };
    const nextUndo = [...state.undoStack, cmd];
    if (nextUndo.length > MAX_HISTORY) nextUndo.shift();

    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: nextUndo,
      redoStack: [],
      statusMessage: `${label}：删除了 ${totalDeleted} 个方块（涉及 ${entries.length} 个图层，可 Ctrl+Z 撤回）`,
    });
  },

  clearActiveDatumSlice: () => {
    const state = get();
    const datum =
      state.datums.find((d) => d.id === state.activeDatumId) ?? state.datums[0];
    if (!datum) return;

    const eraseAll = state.toolOptions.eraseAllVisibleLayers;
    const targetLayers = eraseAll
      ? state.layers.filter((l) => l.visible && !l.locked)
      : state.layers.filter((l) => l.id === state.activeLayerId && !l.locked);

    const coords: Vec3i[] = [];
    for (const layer of targetLayers) {
      const map = evaluateUnifiedLayer(
        state.layerVoxels[layer.id],
        state.layerFeatures[layer.id]
      );
      for (const [k, val] of Object.entries(map)) {
        if (val === CUT_MARKER || val === ERASE_MARKER) continue;
        const [x, y, z] = k.split(",").map(Number);
        const onSlice =
          (datum.axis === "Y" && y === datum.offset) ||
          (datum.axis === "Z" && z === datum.offset) ||
          (datum.axis === "X" && x === datum.offset);
        if (onSlice) coords.push({ x, y, z });
      }
    }

    if (coords.length === 0) {
      set({ statusMessage: `当前基准面 ${datum.name} 上没有可清空的体素方块` });
      return;
    }
    state.eraseVoxelBatch(
      coords,
      `清空基准面 ${datum.axis}=${datum.offset}`,
      eraseAll
    );
  },

  undo: () => {
    const state = get();
    if (state.undoStack.length === 0) {
      set({ statusMessage: "没有可撤回的操作" });
      return;
    }
    const cmd = state.undoStack[state.undoStack.length - 1];
    const nextLayerVoxels = { ...state.layerVoxels };

    for (const entry of cmd.entries) {
      const currentMap = nextLayerVoxels[entry.layerId];
      if (!currentMap) continue;
      const nextMap = { ...currentMap };
      for (const d of entry.deltas) {
        if (d.prevBlock === undefined) {
          delete nextMap[d.key];
        } else {
          nextMap[d.key] = d.prevBlock;
        }
      }
      nextLayerVoxels[entry.layerId] = nextMap;
    }

    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, cmd],
      statusMessage: `已撤回：${cmd.label}（剩余可撤回 ${state.undoStack.length - 1} 步）`,
    });
  },

  redo: () => {
    const state = get();
    if (state.redoStack.length === 0) {
      set({ statusMessage: "没有可重做的操作" });
      return;
    }
    const cmd = state.redoStack[state.redoStack.length - 1];
    const nextLayerVoxels = { ...state.layerVoxels };

    for (const entry of cmd.entries) {
      const currentMap = nextLayerVoxels[entry.layerId];
      if (!currentMap) continue;
      const nextMap = { ...currentMap };
      for (const d of entry.deltas) {
        if (d.nextBlock === undefined) {
          delete nextMap[d.key];
        } else {
          nextMap[d.key] = d.nextBlock;
        }
      }
      nextLayerVoxels[entry.layerId] = nextMap;
    }

    set({
      layerVoxels: nextLayerVoxels,
      voxelRevision: state.voxelRevision + 1,
      undoStack: [...state.undoStack, cmd],
      redoStack: state.redoStack.slice(0, -1),
      statusMessage: `已重做：${cmd.label}`,
    });
  },

  newProject: () => {
    const fresh = createInitialLayers();
    set({
      projectName: "未命名建筑蓝图",
      projectPath: null,
      datums: DEFAULT_DATUMS.map((d) => ({ ...d })),
      activeDatumId: DEFAULT_DATUMS[0].id,
      layers: fresh.layers,
      activeLayerId: fresh.layers[0].id,
      layerVoxels: fresh.layerVoxels,
      layerFeatures: fresh.layerFeatures,
      selectedFeatureId: null,
      voxelRevision: get().voxelRevision + 1,
      undoStack: [],
      redoStack: [],
      statusMessage: "已新建空白工程",
    });
  },

  loadStarterDemo: () => {
    const demo = makeStarterDemoData();
    set({
      projectName: "示例工程_参数化哨塔",
      projectPath: null,
      datums: [
        { ...DEFAULT_DATUMS[0], offset: 0, name: "一层基准面 Top (Y=0)" },
        {
          id: "datum-roof",
          name: "屋顶基准面 (Y=7)",
          axis: "Y",
          offset: 7,
          visible: false,
          color: "#38bdf8",
        },
        { ...DEFAULT_DATUMS[1], offset: 5, name: "正门立面 Front (Z=5)" },
        { ...DEFAULT_DATUMS[2] },
      ],
      activeDatumId: DEFAULT_DATUMS[0].id,
      layers: demo.layers,
      activeLayerId: "layer-parametric-demo",
      layerVoxels: demo.layerVoxels,
      layerFeatures: demo.layerFeatures,
      selectedFeatureId: "feat-demo-pillars",
      voxelRevision: get().voxelRevision + 1,
      undoStack: [],
      redoStack: [],
      statusMessage:
        "已载入 Phase 2 参数化哨塔示例（含真实楼梯屋顶、横放原木、拉伸切除门洞与环形灯柱阵列）",
    });
  },

  hydrateProject: (data) =>
    set((s) => ({
      projectName: data.projectName,
      projectPath: data.projectPath,
      mcVersion: data.mcVersion,
      mcDataVersion: data.mcDataVersion,
      datums: data.datums.length > 0 ? data.datums : DEFAULT_DATUMS,
      activeDatumId: (data.datums[0] ?? DEFAULT_DATUMS[0]).id,
      layers: data.layers.map((l) => ({ ...l, kind: "unified" })),
      activeLayerId: data.layers[0]?.id ?? "",
      layerVoxels: data.layerVoxels,
      layerFeatures: data.layerFeatures ?? {},
      prefabs:
        data.prefabs && data.prefabs.length > 0
          ? data.prefabs
          : BUILTIN_PREFABS.map((p) => ({ ...p })),
      referenceImages: data.referenceImages ?? [],
      selectedFeatureId: null,
      voxelRevision: s.voxelRevision + 1,
      undoStack: [],
      redoStack: [],
      statusMessage: `已加载工程：${data.projectName}`,
    })),
}));
