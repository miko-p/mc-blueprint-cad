import { DEFAULT_DATUMS, DatumPlane } from "./datum";
import { ParametricFeature } from "./parametric";
import { LayerMeta, coordKey } from "./voxelEngine";

export interface StarterTemplate {
  id: string;
  name: string;
  subtitle: string;
  tags: string[];
  datums: DatumPlane[];
  layers: LayerMeta[];
  layerVoxels: Record<string, Record<string, string>>;
  layerFeatures: Record<string, ParametricFeature[]>;
  activeLayerId: string;
  selectedFeatureId: string | null;
}

function buildChinesePavilionTemplate(): StarterTemplate {
  const base: Record<string, string> = {};
  const pillars: Record<string, string> = {};
  const roof: Record<string, string> = {};
  const decor: Record<string, string> = {};

  // 1. Stone台基 (9x9 at Y=0 + 7x7 raised platform at Y=1 + access stairs)
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      base[coordKey(x, 0, z)] =
        Math.abs(x) === 4 || Math.abs(z) === 4
          ? "minecraft:polished_andesite"
          : "minecraft:stone_bricks";
    }
  }
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      base[coordKey(x, 1, z)] =
        (x + z) % 2 === 0 ? "minecraft:smooth_stone" : "minecraft:quartz_block";
    }
  }
  // 4-sided entrance stairs at Y=1
  for (let i = -1; i <= 1; i++) {
    base[coordKey(i, 1, 4)] = "minecraft:stone_brick_stairs[facing=north,half=bottom]";
    base[coordKey(i, 1, -4)] = "minecraft:stone_brick_stairs[facing=south,half=bottom]";
    base[coordKey(4, 1, i)] = "minecraft:stone_brick_stairs[facing=west,half=bottom]";
    base[coordKey(-4, 1, i)] = "minecraft:stone_brick_stairs[facing=east,half=bottom]";
  }

  // 2. Crimson/Red Pillars & Timber Ring Beams (Y=2..6)
  const corners: [number, number][] = [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ];
  for (const [cx, cz] of corners) {
    for (let y = 2; y <= 6; y++) {
      pillars[coordKey(cx, y, cz)] = "minecraft:red_terracotta";
    }
  }
  for (let i = -3; i <= 3; i++) {
    pillars[coordKey(i, 6, -3)] = "minecraft:spruce_log[axis=x]";
    pillars[coordKey(i, 6, 3)] = "minecraft:spruce_log[axis=x]";
    pillars[coordKey(-3, 6, i)] = "minecraft:spruce_log[axis=z]";
    pillars[coordKey(3, 6, i)] = "minecraft:spruce_log[axis=z]";
  }
  // Railing walls between pillars (leaving 3-wide openings in center)
  for (const s of [-2, 2]) {
    decor[coordKey(s, 2, 3)] = "minecraft:dark_oak_fence";
    decor[coordKey(s, 2, -3)] = "minecraft:dark_oak_fence";
    decor[coordKey(3, 2, s)] = "minecraft:dark_oak_fence";
    decor[coordKey(-3, 2, s)] = "minecraft:dark_oak_fence";
  }

  // 3. Swept Pyramidal Pagoda Roof (Y=7..11) with upturned eaves corners!
  const tiers: [number, number][] = [
    [5, 7],
    [4, 8],
    [3, 9],
    [2, 10],
    [1, 11],
  ];
  for (const [r, y] of tiers) {
    for (let i = -r; i <= r; i++) {
      roof[coordKey(i, y, -r)] =
        "minecraft:deepslate_tile_stairs[facing=south,half=bottom]";
      roof[coordKey(i, y, r)] =
        "minecraft:deepslate_tile_stairs[facing=north,half=bottom]";
      if (Math.abs(i) < r) {
        roof[coordKey(-r, y, i)] =
          "minecraft:deepslate_tile_stairs[facing=east,half=bottom]";
        roof[coordKey(r, y, i)] =
          "minecraft:deepslate_tile_stairs[facing=west,half=bottom]";
      }
    }
    // Upturned corner eave slabs
    if (r >= 4) {
      for (const sx of [-r, r]) {
        for (const sz of [-r, r]) {
          roof[coordKey(sx, y, sz)] = "minecraft:deepslate_tile_slab[type=top]";
        }
      }
    }
  }
  // Golden finial pinnacle at top
  roof[coordKey(0, 11, 0)] = "minecraft:deepslate_tiles";
  roof[coordKey(0, 12, 0)] = "minecraft:gold_block";
  roof[coordKey(0, 13, 0)] = "minecraft:lightning_rod[facing=up]";

  // 4. Hanging Lanterns under eaves + Central Seating & Table
  decor[coordKey(-4, 6, -4)] = "minecraft:lantern[hanging=true]";
  decor[coordKey(4, 6, -4)] = "minecraft:lantern[hanging=true]";
  decor[coordKey(-4, 6, 4)] = "minecraft:lantern[hanging=true]";
  decor[coordKey(4, 6, 4)] = "minecraft:lantern[hanging=true]";
  decor[coordKey(0, 9, 0)] = "minecraft:chain[axis=y]";
  decor[coordKey(0, 8, 0)] = "minecraft:chain[axis=y]";
  decor[coordKey(0, 7, 0)] = "minecraft:lantern[hanging=true]";
  decor[coordKey(0, 2, 0)] = "minecraft:polished_diorite_slab[type=top]";
  decor[coordKey(1, 2, 0)] = "minecraft:spruce_stairs[facing=east,half=bottom]";
  decor[coordKey(-1, 2, 0)] = "minecraft:spruce_stairs[facing=west,half=bottom]";

  return {
    id: "tpl-chinese-pavilion",
    name: "中式四角攒尖亭",
    subtitle: "展示台基、朱红立柱、深板岩飞檐楼梯屋顶、悬挂灯笼与锁链装饰（4 图层）",
    tags: ["中式古建", "悬挂灯笼", "飞檐楼梯", "4图层"],
    datums: [
      { ...DEFAULT_DATUMS[0], offset: 1, name: "亭台地面 Top (Y=1)" },
      { id: "d-eaves", name: "屋檐基准面 (Y=7)", axis: "Y", offset: 7, visible: false, color: "#38bdf8" },
      { ...DEFAULT_DATUMS[1] },
      { ...DEFAULT_DATUMS[2] },
    ],
    layers: [
      { id: "pav-base", name: "石材台基层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "overwrite" },
      { id: "pav-pillars", name: "梁柱结构层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "overwrite" },
      { id: "pav-roof", name: "飞檐攒尖屋顶层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "overwrite" },
      { id: "pav-decor", name: "灯笼与石桌装饰层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "fill_air" },
    ],
    layerVoxels: {
      "pav-base": base,
      "pav-pillars": pillars,
      "pav-roof": roof,
      "pav-decor": decor,
    },
    layerFeatures: {},
    activeLayerId: "pav-decor",
    selectedFeatureId: null,
  };
}

function buildGlassDomeTemplate(): StarterTemplate {
  const garden: Record<string, string> = {};
  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      if (x * x + z * z <= 25) {
        garden[coordKey(x, 0, z)] =
          Math.abs(x) <= 1 || Math.abs(z) <= 1
            ? "minecraft:quartz_bricks"
            : "minecraft:grass_block";
      }
    }
  }
  garden[coordKey(0, 0, 0)] = "minecraft:sea_lantern";
  garden[coordKey(3, 1, 3)] = "minecraft:poppy";
  garden[coordKey(-3, 1, 3)] = "minecraft:dandelion";
  garden[coordKey(3, 1, -3)] = "minecraft:dandelion";
  garden[coordKey(-3, 1, -3)] = "minecraft:poppy";

  const domeFeatures: ParametricFeature[] = [
    {
      id: "dome-base-ring",
      name: "石砖环形基座 (R=8)",
      enabled: true,
      operation: "extrude",
      shape: "circle",
      datumAxis: "Y",
      datumOffset: 0,
      u0: 0,
      v0: 0,
      u1: 0,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 8,
      evenCenter: false,
      filled: false,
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
      id: "dome-glass-wall",
      name: "玻璃圆柱幕墙 (R=8, H=4)",
      enabled: true,
      operation: "extrude",
      shape: "circle",
      datumAxis: "Y",
      datumOffset: 2,
      u0: 0,
      v0: 0,
      u1: 0,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 8,
      evenCenter: false,
      filled: false,
      extrudeHeight: 4,
      blockState: "minecraft:light_blue_stained_glass",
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
      id: "dome-cap-1",
      name: "穹顶收口环 1 (R=7)",
      enabled: true,
      operation: "extrude",
      shape: "circle",
      datumAxis: "Y",
      datumOffset: 6,
      u0: 0,
      v0: 0,
      u1: 0,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 7,
      evenCenter: false,
      filled: false,
      extrudeHeight: 2,
      blockState: "minecraft:white_stained_glass",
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
      id: "dome-cap-2",
      name: "穹顶收口环 2 (R=5)",
      enabled: true,
      operation: "extrude",
      shape: "circle",
      datumAxis: "Y",
      datumOffset: 8,
      u0: 0,
      v0: 0,
      u1: 0,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 5,
      evenCenter: false,
      filled: false,
      extrudeHeight: 2,
      blockState: "minecraft:white_stained_glass",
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
      id: "dome-top-cap",
      name: "顶部采光盖 (R=3)",
      enabled: true,
      operation: "extrude",
      shape: "circle",
      datumAxis: "Y",
      datumOffset: 10,
      u0: 0,
      v0: 0,
      u1: 0,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 3,
      evenCenter: false,
      filled: true,
      extrudeHeight: 1,
      blockState: "minecraft:quartz_block",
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
      id: "dome-ribs",
      name: "外围石英立柱环形阵列 (×8)",
      enabled: true,
      operation: "extrude",
      shape: "rect",
      datumAxis: "Y",
      datumOffset: 0,
      u0: 9,
      v0: 0,
      u1: 9,
      v1: 0,
      cu: 0,
      cv: 0,
      radius: 1,
      evenCenter: false,
      filled: true,
      extrudeHeight: 6,
      blockState: "minecraft:quartz_pillar[axis=y]",
      arrayMode: "circular",
      linearCount: 1,
      linearStepU: 0,
      linearStepV: 0,
      linearStepDepth: 0,
      circularCount: 8,
      circularCenterU: 0,
      circularCenterV: 0,
    },
    {
      id: "dome-door-cut",
      name: "拱门入口拉伸切除 (Z=8)",
      enabled: true,
      operation: "extrude_cut",
      shape: "rect",
      datumAxis: "Z",
      datumOffset: 7,
      u0: -1,
      v0: 1,
      u1: 1,
      v1: 4,
      cu: 0,
      cv: 0,
      radius: 1,
      evenCenter: false,
      filled: true,
      extrudeHeight: 3,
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
  ];

  return {
    id: "tpl-glass-dome",
    name: "参数化圆形穹顶温室",
    subtitle: "纯 SolidWorks 参数化特征驱动！选中右侧任意圆环可实时拖动半径与环形柱阵份数",
    tags: ["全参数化", "圆形穹顶", "环形阵列×8", "拉伸切除"],
    datums: [
      { ...DEFAULT_DATUMS[0], offset: 0, name: "地面基准面 Top (Y=0)" },
      { id: "d-dome-mid", name: "穹顶收口面 (Y=6)", axis: "Y", offset: 6, visible: false, color: "#38bdf8" },
      { ...DEFAULT_DATUMS[1], offset: 8, name: "南入口面 Front (Z=8)" },
      { ...DEFAULT_DATUMS[2] },
    ],
    layers: [
      { id: "dome-garden", name: "温室花坛地面层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "overwrite" },
      { id: "dome-param", name: "参数化穹顶与柱廊层", kind: "unified", visible: true, locked: false, ghostXRay: false, blendMode: "overwrite" },
    ],
    layerVoxels: {
      "dome-garden": garden,
      "dome-param": {},
    },
    layerFeatures: {
      "dome-param": domeFeatures,
    },
    activeLayerId: "dome-param",
    selectedFeatureId: "dome-glass-wall",
  };
}

export const EXTRA_STARTER_TEMPLATES: StarterTemplate[] = [
  buildChinesePavilionTemplate(),
  buildGlassDomeTemplate(),
];
