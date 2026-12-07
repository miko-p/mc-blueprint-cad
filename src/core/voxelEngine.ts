import { parseBlockState } from "./blockStates";
import { CUT_MARKER, ParametricFeature, evaluateParametricLayer } from "./parametric";

export const CHUNK_SIZE = 16;

export type BlendMode = "overwrite" | "fill_air" | "subtract" | "mask_replace";
export type LayerKind = "voxel" | "parametric";

export interface LayerMeta {
  id: string;
  name: string;
  kind?: LayerKind; // default: "voxel"
  visible: boolean;
  locked: boolean;
  ghostXRay: boolean;
  blendMode: BlendMode;
  maskTargetBlock?: string; // base blockId matched when blendMode === "mask_replace"
}

export interface VoxelBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
}

export interface CompositeVoxel {
  /** Full canonical BlockState string, e.g. "minecraft:stone_brick_stairs[facing=north,half=bottom]" */
  blockId: string;
  layerId: string;
  ghostXRay: boolean;
}

export interface CompositeWorld {
  /** Key: "x,y,z" -> resolved voxel */
  voxels: Map<string, CompositeVoxel>;
  /** Key: "cx,cy,cz" -> list of world coord keys inside that chunk */
  chunks: Map<string, string[]>;
  totalBlocks: number;
  bounds: VoxelBounds | null;
  /** Aggregated by base block ID (ignoring facing/half properties) for accurate BOM */
  blockCounts: Map<string, number>;
}

export function coordKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function parseCoordKey(key: string): [number, number, number] {
  const parts = key.split(",");
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

export function chunkKeyFor(x: number, y: number, z: number): string {
  const cx = Math.floor(x / CHUNK_SIZE);
  const cy = Math.floor(y / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  return `${cx},${cy},${cz}`;
}

/**
 * Composites all visible layers (both voxel & parametric) from bottom (index 0)
 * to top (index N-1) using Photoshop-style voxel blend modes:
 * - overwrite: replaces lower voxel
 * - fill_air: writes only where lower voxel is empty
 * - subtract: carves/removes lower voxel wherever this layer has a block
 * - mask_replace: replaces lower voxel only if its base blockId matches maskTargetBlock
 * Also honors CUT_MARKER from SolidWorks Extrude Cut parametric features.
 */
export function compositeLayers(
  layers: LayerMeta[],
  layerVoxels: Record<string, Record<string, string>>,
  layerFeatures: Record<string, ParametricFeature[]> = {}
): CompositeWorld {
  const voxels = new Map<string, CompositeVoxel>();

  for (const layer of layers) {
    if (!layer.visible) continue;

    const map =
      layer.kind === "parametric"
        ? evaluateParametricLayer(layerFeatures[layer.id] ?? [])
        : layerVoxels[layer.id];

    if (!map) continue;

    for (const [k, stateStr] of Object.entries(map)) {
      if (!stateStr || stateStr === "minecraft:air") continue;

      if (stateStr === CUT_MARKER || layer.blendMode === "subtract") {
        voxels.delete(k);
        continue;
      }

      if (layer.blendMode === "fill_air" && voxels.has(k)) {
        continue;
      }

      if (layer.blendMode === "mask_replace") {
        const existing = voxels.get(k);
        if (!existing) continue;
        if (layer.maskTargetBlock) {
          const existingBase = parseBlockState(existing.blockId).blockId;
          if (existingBase !== layer.maskTargetBlock) continue;
        }
      }

      voxels.set(k, {
        blockId: stateStr,
        layerId: layer.id,
        ghostXRay: layer.ghostXRay,
      });
    }
  }

  const chunks = new Map<string, string[]>();
  const blockCounts = new Map<string, number>();

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const [k, v] of voxels.entries()) {
    const [x, y, z] = parseCoordKey(k);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;

    const ck = chunkKeyFor(x, y, z);
    let list = chunks.get(ck);
    if (!list) {
      list = [];
      chunks.set(ck, list);
    }
    list.push(k);

    const baseId = parseBlockState(v.blockId).blockId;
    blockCounts.set(baseId, (blockCounts.get(baseId) ?? 0) + 1);
  }

  const bounds: VoxelBounds | null =
    voxels.size === 0
      ? null
      : {
          minX,
          minY,
          minZ,
          maxX,
          maxY,
          maxZ,
          sizeX: maxX - minX + 1,
          sizeY: maxY - minY + 1,
          sizeZ: maxZ - minZ + 1,
        };

  return {
    voxels,
    chunks,
    totalBlocks: voxels.size,
    bounds,
    blockCounts,
  };
}
