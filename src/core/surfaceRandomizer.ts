import { BlockDef, BlockShape, getAllBlocks, getBlockDef } from "./blocks";
import { formatBlockState, parseBlockState } from "./blockStates";

export type RandomizePattern = "uniform" | "cluster" | "gradient_y";

export interface RandomizePaletteEntry {
  blockId: string;
  weight: number; // positive relative weight (e.g. 40, 30, 20, 10)
}

export interface RandomizeCandidate {
  blockId: string;
  name: string;
  color: string;
  shape: BlockShape;
  deltaE: number;
  lightness: number;
  recommendedWeight: number;
  fromCuratedFamily: boolean;
}

export interface RandomizeOptions {
  palette: RandomizePaletteEntry[];
  pattern: RandomizePattern;
  seed: number;
  noiseScale?: number; // for cluster mode, default 0.35 (smaller = bigger patches)
  fuzziness?: number; // for gradient_y mode, default 0.22
  preserveProperties?: boolean; // default true
  sourceFilterBlockIds?: string[]; // optional: only randomize voxels matching these base block IDs
}

export interface TargetVoxelEntry {
  x: number;
  y: number;
  z: number;
  blockId: string; // full blockState string
}

export interface RandomizedVoxelResult {
  x: number;
  y: number;
  z: number;
  nextBlockState: string;
}

// Curated real-builder architectural weathering & tonal families
const CURATED_FAMILIES: string[][] = [
  // Classic grey stone masonry
  [
    "minecraft:stone_bricks",
    "minecraft:cracked_stone_bricks",
    "minecraft:mossy_stone_bricks",
    "minecraft:stone",
    "minecraft:cobblestone",
    "minecraft:andesite",
    "minecraft:polished_andesite",
    "minecraft:tuff",
    "minecraft:tuff_bricks",
    "minecraft:light_gray_concrete_powder",
  ],
  // White / marble / baroque plaster
  [
    "minecraft:quartz_block",
    "minecraft:smooth_quartz",
    "minecraft:quartz_bricks",
    "minecraft:calcite",
    "minecraft:diorite",
    "minecraft:polished_diorite",
    "minecraft:white_concrete",
    "minecraft:white_concrete_powder",
    "minecraft:white_wool",
    "minecraft:pale_oak_planks",
    "minecraft:bone_block",
  ],
  // Warm sandstone / limestone / yellow plaster
  [
    "minecraft:sandstone",
    "minecraft:smooth_sandstone",
    "minecraft:cut_sandstone",
    "minecraft:birch_planks",
    "minecraft:stripped_birch_log",
    "minecraft:end_stone",
    "minecraft:end_stone_bricks",
    "minecraft:yellow_terracotta",
    "minecraft:sand",
  ],
  // Deep slate / gothic dark stone
  [
    "minecraft:deepslate_bricks",
    "minecraft:cracked_deepslate_bricks",
    "minecraft:deepslate_tiles",
    "minecraft:cracked_deepslate_tiles",
    "minecraft:cobbled_deepslate",
    "minecraft:polished_deepslate",
    "minecraft:deepslate",
    "minecraft:polished_blackstone_bricks",
    "minecraft:blackstone",
    "minecraft:basalt",
    "minecraft:smooth_basalt",
    "minecraft:gray_concrete",
  ],
  // Oxidized copper / mint-green baroque & sea prismarine
  [
    "minecraft:oxidized_copper",
    "minecraft:oxidized_cut_copper",
    "minecraft:weathered_copper",
    "minecraft:weathered_cut_copper",
    "minecraft:prismarine",
    "minecraft:prismarine_bricks",
    "minecraft:dark_prismarine",
    "minecraft:warped_planks",
    "minecraft:cyan_terracotta",
    "minecraft:cyan_concrete",
    "minecraft:light_blue_terracotta",
  ],
  // Terracotta / red brick / warm clay
  [
    "minecraft:bricks",
    "minecraft:granite",
    "minecraft:polished_granite",
    "minecraft:terracotta",
    "minecraft:red_terracotta",
    "minecraft:orange_terracotta",
    "minecraft:mud_bricks",
    "minecraft:packed_mud",
    "minecraft:red_sandstone",
    "minecraft:cut_red_sandstone",
  ],
  // Warm dark wood / medieval timber
  [
    "minecraft:spruce_planks",
    "minecraft:stripped_spruce_log",
    "minecraft:spruce_log",
    "minecraft:dark_oak_planks",
    "minecraft:stripped_dark_oak_log",
    "minecraft:oak_planks",
    "minecraft:stripped_oak_log",
    "minecraft:jungle_planks",
    "minecraft:brown_terracotta",
  ],
  // Foliage / mossy greenery
  [
    "minecraft:moss_block",
    "minecraft:oak_leaves",
    "minecraft:spruce_leaves",
    "minecraft:azalea_leaves",
    "minecraft:flowering_azalea_leaves",
    "minecraft:green_concrete_powder",
    "minecraft:green_wool",
    "minecraft:lime_terracotta",
  ],
  // Gold / gilded accents
  [
    "minecraft:gold_block",
    "minecraft:raw_gold_block",
    "minecraft:yellow_concrete",
    "minecraft:yellow_wool",
    "minecraft:ochre_froglight",
    "minecraft:glowstone",
    "minecraft:honeycomb_block",
  ],
  // Crimson / red roof / oriental lacquer
  [
    "minecraft:red_nether_bricks",
    "minecraft:nether_bricks",
    "minecraft:crimson_planks",
    "minecraft:red_concrete",
    "minecraft:red_wool",
    "minecraft:mangrove_planks",
    "minecraft:red_terracotta",
  ],
];

// Exclude blocks that look strange as random wall fill unless manually added by user
const EXCLUDE_AUTO_TOKENS = [
  "ore",
  "spawner",
  "command",
  "structure",
  "jigsaw",
  "barrier",
  "tnt",
  "bed",
  "piston",
  "observer",
  "dispenser",
  "dropper",
  "furnace",
  "smoker",
  "crafting_table",
  "enchanting",
  "anvil",
  "beacon",
  "chest",
  "shulker",
  "rail",
  "redstone",
  "repeater",
  "comparator",
  "lever",
  "button",
  "pressure_plate",
  "door",
  "trapdoor",
  "sign",
  "banner",
  "cake",
  "composter",
  "cauldron",
  "brewing",
  "hopper",
  "bell",
  "campfire",
  "farmland",
  "sponge",
  "slime",
  "sculk_shrieker",
  "sculk_sensor",
  "coral",
  "glazed_terracotta",
  "ice",
  "glass",
];

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 128,
      parseInt(clean[1] + clean[1], 16) || 128,
      parseInt(clean[2] + clean[2], 16) || 128,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [128, 128, 128];
}

export function rgbToLab(r: number, g: number, b: number): LabColor {
  const srgbToLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  // sRGB D65 -> XYZ
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const f = (t: number) =>
    t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function hexToLab(hex: string): LabColor {
  const [r, g, b] = hexToRgb(hex);
  return rgbToLab(r, g, b);
}

export function deltaE76(c1: LabColor, c2: LabColor): number {
  const dL = c1.L - c2.L;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

function effectiveShape(def: BlockDef): BlockShape {
  return def.shape ?? "cube";
}

function isSuitableAutoCandidate(blockId: string, sourceShape: BlockShape, candShape: BlockShape): boolean {
  // Strictly preserve structural geometry: cube/pillar match cube/pillar, stairs match stairs, slab match slab, wall match wall
  const solidShapes: BlockShape[] = ["cube", "pillar"];
  if (solidShapes.includes(sourceShape)) {
    if (!solidShapes.includes(candShape)) return false;
  } else if (candShape !== sourceShape) {
    return false;
  }

  const short = blockId.replace("minecraft:", "");
  if (sourceShape === "cube" || sourceShape === "pillar") {
    for (const tok of EXCLUDE_AUTO_TOKENS) {
      if (short.includes(tok)) return false;
    }
  }
  return true;
}

/**
 * Recommends visually harmonious same-color architectural blocks for a given source block,
 * combining CIELAB perceptual color distance with curated MC masonry/weathering families.
 */
export function suggestSimilarColorBlocks(
  baseBlockIdOrState: string,
  maxResults = 6
): RandomizeCandidate[] {
  const baseId = parseBlockState(baseBlockIdOrState).blockId;
  const sourceDef = getBlockDef(baseId);
  const sourceShape = effectiveShape(sourceDef);
  const sourceLab = hexToLab(sourceDef.color);

  const familyPeers = new Set<string>();
  for (const fam of CURATED_FAMILIES) {
    if (fam.includes(baseId)) {
      for (const id of fam) familyPeers.add(id);
    }
  }

  const all = getAllBlocks();
  const seen = new Set<string>([baseId]);

  interface Scored {
    def: BlockDef;
    deltaE: number;
    score: number;
    lightness: number;
    fromFamily: boolean;
  }

  const scored: Scored[] = [];
  for (const def of all) {
    if (seen.has(def.id)) continue;
    seen.add(def.id);

    const candShape = effectiveShape(def);
    if (!isSuitableAutoCandidate(def.id, sourceShape, candShape)) continue;

    const lab = hexToLab(def.color);
    const dE = deltaE76(sourceLab, lab);
    const fromFamily = familyPeers.has(def.id);

    // Allow family peers slightly wider color distance; non-family must be closely matched in Lab space
    if (!fromFamily && dE > 24) continue;
    if (fromFamily && dE > 42) continue;

    const score = fromFamily ? dE * 0.45 - 6 : dE;
    scored.push({
      def,
      deltaE: Number(dE.toFixed(1)),
      score,
      lightness: Number(lab.L.toFixed(1)),
      fromFamily,
    });
  }

  scored.sort((a, b) => a.score - b.score);
  const picked = scored.slice(0, Math.max(1, maxResults - 1));

  // Distribute default weights: source block stays dominant (~45%), peers split remaining ~55%
  const results: RandomizeCandidate[] = [
    {
      blockId: sourceDef.id,
      name: sourceDef.name,
      color: sourceDef.color,
      shape: sourceShape,
      deltaE: 0,
      lightness: Number(sourceLab.L.toFixed(1)),
      recommendedWeight: picked.length === 0 ? 100 : 45,
      fromCuratedFamily: true,
    },
  ];

  if (picked.length > 0) {
    const rawWeights = picked.map((_, i) => Math.max(1, picked.length - i));
    const sumRaw = rawWeights.reduce((a, b) => a + b, 0);
    let remaining = 55;
    picked.forEach((p, idx) => {
      const w =
        idx === picked.length - 1
          ? Math.max(5, remaining)
          : Math.max(5, Math.round((rawWeights[idx] / sumRaw) * 55));
      remaining = Math.max(0, remaining - w);
      results.push({
        blockId: p.def.id,
        name: p.def.name,
        color: p.def.color,
        shape: effectiveShape(p.def),
        deltaE: p.deltaE,
        lightness: p.lightness,
        recommendedWeight: w,
        fromCuratedFamily: p.fromFamily,
      });
    });
  }

  return results;
}

// Fast deterministic integer hash -> [0, 1)
function hash3D(ix: number, iy: number, iz: number, seed: number): number {
  let h =
    (Math.imul(ix, 374761393) +
      Math.imul(iy, 668265263) +
      Math.imul(iz, 2147483647) +
      Math.imul(seed, 1597334677)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Smooth 3D value noise in [0, 1]
function valueNoise3D(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const c000 = hash3D(ix, iy, iz, seed);
  const c100 = hash3D(ix + 1, iy, iz, seed);
  const c010 = hash3D(ix, iy + 1, iz, seed);
  const c110 = hash3D(ix + 1, iy + 1, iz, seed);
  const c001 = hash3D(ix, iy, iz + 1, seed);
  const c101 = hash3D(ix + 1, iy, iz + 1, seed);
  const c011 = hash3D(ix, iy + 1, iz + 1, seed);
  const c111 = hash3D(ix + 1, iy + 1, iz + 1, seed);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);
  const y0 = lerp(x00, x10, fy);
  const y1 = lerp(x01, x11, fy);
  return lerp(y0, y1, fz);
}

function fbmNoise3D(x: number, y: number, z: number, seed: number): number {
  const n1 = valueNoise3D(x, y, z, seed);
  const n2 = valueNoise3D(x * 2.03 + 17.1, y * 2.03 - 9.4, z * 2.03 + 31.7, seed + 101);
  // Expand contrast slightly so cluster patches span [0, 1] cleanly
  const raw = n1 * 0.68 + n2 * 0.32;
  return Math.max(0, Math.min(0.999999, (raw - 0.18) / 0.64));
}

function pickWeighted(
  entries: { blockId: string; cumProb: number }[],
  t: number
): string {
  const clamped = Math.max(0, Math.min(0.999999, t));
  for (const e of entries) {
    if (clamped <= e.cumProb) return e.blockId;
  }
  return entries[entries.length - 1].blockId;
}

/**
 * Computes randomized replacement BlockStates for target voxels using the chosen
 * distribution pattern (uniform, 3D cluster weathering, or bottom-to-top Y gradient),
 * while automatically preserving stair/slab/log BlockState properties.
 */
export function computeRandomizedVoxels(
  targets: TargetVoxelEntry[],
  options: RandomizeOptions
): RandomizedVoxelResult[] {
  const validPalette = options.palette
    .filter((p) => p.blockId && p.weight > 0)
    .map((p) => ({
      blockId: parseBlockState(p.blockId).blockId,
      weight: p.weight,
    }));

  if (validPalette.length === 0 || targets.length === 0) return [];

  const filterSet =
    options.sourceFilterBlockIds && options.sourceFilterBlockIds.length > 0
      ? new Set(options.sourceFilterBlockIds.map((id) => parseBlockState(id).blockId))
      : null;

  const filtered = filterSet
    ? targets.filter((t) => filterSet.has(parseBlockState(t.blockId).blockId))
    : targets;

  if (filtered.length === 0) return [];

  // For gradient_y, sort darker -> lighter by CIELAB L* so bottom is darker/mossy and top is brighter
  const orderedPalette =
    options.pattern === "gradient_y"
      ? [...validPalette].sort(
          (a, b) =>
            hexToLab(getBlockDef(a.blockId).color).L -
            hexToLab(getBlockDef(b.blockId).color).L
        )
      : validPalette;

  const totalWeight = orderedPalette.reduce((sum, p) => sum + p.weight, 0);
  let acc = 0;
  const cumulative = orderedPalette.map((p) => {
    acc += p.weight / totalWeight;
    return { blockId: p.blockId, cumProb: acc };
  });

  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of filtered) {
    if (t.y < minY) minY = t.y;
    if (t.y > maxY) maxY = t.y;
  }
  const spanY = Math.max(1, maxY - minY);
  const scale = options.noiseScale ?? 0.35;
  const fuzz = options.fuzziness ?? 0.22;
  const preserve = options.preserveProperties !== false;

  const results: RandomizedVoxelResult[] = [];
  for (const v of filtered) {
    let sample = 0;
    if (options.pattern === "uniform") {
      sample = hash3D(v.x, v.y, v.z, options.seed);
    } else if (options.pattern === "cluster") {
      sample = fbmNoise3D(v.x * scale, v.y * scale, v.z * scale, options.seed);
    } else {
      const ny = (v.y - minY) / spanY;
      const jitter = (fbmNoise3D(v.x * 0.45, v.y * 0.45, v.z * 0.45, options.seed) - 0.5) * 2 * fuzz;
      sample = Math.max(0, Math.min(0.999999, ny + jitter));
    }

    const chosenBaseId = pickWeighted(cumulative, sample);
    const parsedOrig = parseBlockState(v.blockId);
    const nextState =
      preserve && Object.keys(parsedOrig.properties).length > 0
        ? formatBlockState(chosenBaseId, parsedOrig.properties)
        : chosenBaseId;

    results.push({
      x: v.x,
      y: v.y,
      z: v.z,
      nextBlockState: nextState,
    });
  }

  return results;
}
