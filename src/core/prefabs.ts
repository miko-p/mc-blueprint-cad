import {
  mirrorBlockState,
  rotateBlockStateCW,
  rotateCoordYCW,
} from "./blockStates";
import { Vec3i } from "./datum";
import { parseCoordKey } from "./voxelEngine";

export interface PrefabVoxel {
  dx: number;
  dy: number;
  dz: number;
  blockState: string;
}

export interface PrefabDef {
  id: string;
  name: string;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  voxels: PrefabVoxel[];
  builtIn?: boolean;
}

export interface ReferenceImage {
  id: string;
  name: string;
  datumId: string;
  dataUrl: string;
  visible: boolean;
  opacity: number;
  offsetU: number;
  offsetV: number;
  widthBlocks: number;
  heightBlocks: number;
}

export function createPrefabFromVoxelMap(
  name: string,
  voxelMap: Record<string, string>
): PrefabDef | null {
  const entries = Object.entries(voxelMap);
  if (entries.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const parsed: { x: number; y: number; z: number; st: string }[] = [];
  for (const [k, st] of entries) {
    if (!st || st === "minecraft:air") continue;
    const [x, y, z] = parseCoordKey(k);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
    parsed.push({ x, y, z, st });
  }
  if (parsed.length === 0) return null;

  return {
    id: `prefab-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: name.trim() || "自定义构件",
    sizeX: maxX - minX + 1,
    sizeY: maxY - minY + 1,
    sizeZ: maxZ - minZ + 1,
    voxels: parsed.map((p) => ({
      dx: p.x - minX,
      dy: p.y - minY,
      dz: p.z - minZ,
      blockState: p.st,
    })),
  };
}

/**
 * Evaluates a Prefab placed at world origin `anchor`, rotated clockwise around Y
 * by `rotationSteps * 90°`, automatically transforming all BlockState facing/axis properties.
 */
export function transformVoxelList(
  voxels: PrefabVoxel[],
  anchor: Vec3i,
  rotationSteps: 0 | 1 | 2 | 3 = 0,
  mirrorX = false,
  mirrorZ = false
): { coord: Vec3i; blockState: string }[] {
  if (voxels.length === 0) return [];
  const raw = voxels.map((v) => {
    let x = v.dx;
    let y = v.dy;
    let z = v.dz;
    let st = v.blockState;

    if (mirrorX) {
      x = -x;
      st = mirrorBlockState(st, "X");
    }
    if (mirrorZ) {
      z = -z;
      st = mirrorBlockState(st, "Z");
    }
    const r = rotateCoordYCW(x, y, z, rotationSteps, 0, 0);
    st = rotateBlockStateCW(st, rotationSteps);
    return { x: r.x, y: r.y, z: r.z, blockState: st };
  });

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.z < minZ) minZ = p.z;
  }

  return raw.map((p) => ({
    coord: {
      x: anchor.x + (p.x - minX),
      y: anchor.y + (p.y - minY),
      z: anchor.z + (p.z - minZ),
    },
    blockState: p.blockState,
  }));
}

export function instantiatePrefab(
  prefab: PrefabDef,
  anchor: Vec3i,
  rotationSteps: 0 | 1 | 2 | 3 = 0
): { coord: Vec3i; blockState: string }[] {
  return transformVoxelList(prefab.voxels, anchor, rotationSteps, false, false);
}

export const BUILTIN_PREFABS: PrefabDef[] = [
  {
    id: "builtin-lantern-pillar",
    name: "古典石砖灯柱 (3×5×3)",
    sizeX: 3,
    sizeY: 5,
    sizeZ: 3,
    builtIn: true,
    voxels: [
      { dx: 1, dy: 0, dz: 1, blockState: "minecraft:deepslate_bricks" },
      { dx: 0, dy: 0, dz: 1, blockState: "minecraft:stone_brick_stairs[facing=east,half=bottom]" },
      { dx: 2, dy: 0, dz: 1, blockState: "minecraft:stone_brick_stairs[facing=west,half=bottom]" },
      { dx: 1, dy: 0, dz: 0, blockState: "minecraft:stone_brick_stairs[facing=south,half=bottom]" },
      { dx: 1, dy: 0, dz: 2, blockState: "minecraft:stone_brick_stairs[facing=north,half=bottom]" },
      { dx: 1, dy: 1, dz: 1, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 2, dz: 1, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 3, dz: 1, blockState: "minecraft:sea_lantern" },
      { dx: 1, dy: 4, dz: 1, blockState: "minecraft:deepslate_tile_slab[type=bottom]" },
    ],
  },
  {
    id: "builtin-arch-window",
    name: "哥特拱窗模块 (5×5×1)",
    sizeX: 5,
    sizeY: 5,
    sizeZ: 1,
    builtIn: true,
    voxels: [
      { dx: 0, dy: 0, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 0, dz: 0, blockState: "minecraft:stone_brick_slab[type=top]" },
      { dx: 2, dy: 0, dz: 0, blockState: "minecraft:stone_brick_slab[type=top]" },
      { dx: 3, dy: 0, dz: 0, blockState: "minecraft:stone_brick_slab[type=top]" },
      { dx: 4, dy: 0, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 0, dy: 1, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 1, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 2, dy: 1, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 3, dy: 1, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 4, dy: 1, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 0, dy: 2, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 2, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 2, dy: 2, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 3, dy: 2, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 4, dy: 2, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 0, dy: 3, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 1, dy: 3, dz: 0, blockState: "minecraft:stone_brick_stairs[facing=west,half=top]" },
      { dx: 2, dy: 3, dz: 0, blockState: "minecraft:light_blue_stained_glass" },
      { dx: 3, dy: 3, dz: 0, blockState: "minecraft:stone_brick_stairs[facing=east,half=top]" },
      { dx: 4, dy: 3, dz: 0, blockState: "minecraft:stone_bricks" },
      { dx: 0, dy: 4, dz: 0, blockState: "minecraft:deepslate_bricks" },
      { dx: 1, dy: 4, dz: 0, blockState: "minecraft:deepslate_bricks" },
      { dx: 2, dy: 4, dz: 0, blockState: "minecraft:deepslate_bricks" },
      { dx: 3, dy: 4, dz: 0, blockState: "minecraft:deepslate_bricks" },
      { dx: 4, dy: 4, dz: 0, blockState: "minecraft:deepslate_bricks" },
    ],
  },
  {
    id: "builtin-portal-gate",
    name: "石砖拱门框 (5×5×2)",
    sizeX: 5,
    sizeY: 5,
    sizeZ: 2,
    builtIn: true,
    voxels: [
      ...[0, 1].flatMap((dz) => [
        { dx: 0, dy: 0, dz, blockState: "minecraft:deepslate_bricks" },
        { dx: 0, dy: 1, dz, blockState: "minecraft:stone_bricks" },
        { dx: 0, dy: 2, dz, blockState: "minecraft:stone_bricks" },
        { dx: 0, dy: 3, dz, blockState: "minecraft:stone_bricks" },
        { dx: 0, dy: 4, dz, blockState: "minecraft:deepslate_bricks" },
        { dx: 4, dy: 0, dz, blockState: "minecraft:deepslate_bricks" },
        { dx: 4, dy: 1, dz, blockState: "minecraft:stone_bricks" },
        { dx: 4, dy: 2, dz, blockState: "minecraft:stone_bricks" },
        { dx: 4, dy: 3, dz, blockState: "minecraft:stone_bricks" },
        { dx: 4, dy: 4, dz, blockState: "minecraft:deepslate_bricks" },
        { dx: 1, dy: 3, dz, blockState: "minecraft:stone_brick_stairs[facing=west,half=top]" },
        { dx: 3, dy: 3, dz, blockState: "minecraft:stone_brick_stairs[facing=east,half=top]" },
        { dx: 1, dy: 4, dz, blockState: "minecraft:deepslate_bricks" },
        { dx: 2, dy: 4, dz, blockState: "minecraft:chiseled_stone_bricks" },
        { dx: 3, dy: 4, dz, blockState: "minecraft:deepslate_bricks" },
      ]),
    ],
  },
];
