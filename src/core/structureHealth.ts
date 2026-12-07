import { getBlockDef, normalizeBlockIdForDataVersion } from "./blocks";
import { parseBlockState } from "./blockStates";
import { DatumAxis, DatumPlane, worldToPlane } from "./datum";
import { classifyDetailKind } from "./styleDna";
import { CompositeWorld, coordKey, parseCoordKey } from "./voxelEngine";

export interface FloatingClusterSummary {
  size: number;
  sampleCoords: [number, number, number][];
}

export interface IncompatibleBlockWarning {
  blockId: string;
  suggestedBlockId: string;
  count: number;
}

export interface StructureHealthReport {
  healthy: boolean;
  architectureScore: number; // 0..100 composite structural + aesthetic quality score
  totalBlocks: number;
  bounds: CompositeWorld["bounds"];
  groundY: number | null;
  groundedBlocks: number;
  floatingBlockCount: number;
  floatingClusters: FloatingClusterSummary[];
  materialVariety: number;
  detailBlockCount: number;
  detailRatioPercent: number;
  lightingCount: number;
  flatWallPenaltyCount: number;
  incompatibleBlocks: IncompatibleBlockWarning[];
  warnings: string[];
  suggestions: string[];
}

const NEIGHBORS_6: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/**
 * Runs 6-connected BFS from ground level PLUS comprehensive architectural aesthetics &
 * Minecraft version compatibility audit (detail ratio, flat box-wall detection, lighting, MC 26.3 IDs).
 */
export function checkStructureHealth(
  composite: CompositeWorld,
  targetMcDataVersion = 5023
): StructureHealthReport {
  if (composite.totalBlocks === 0 || !composite.bounds) {
    return {
      healthy: true,
      architectureScore: 0,
      totalBlocks: 0,
      bounds: null,
      groundY: null,
      groundedBlocks: 0,
      floatingBlockCount: 0,
      floatingClusters: [],
      materialVariety: 0,
      detailBlockCount: 0,
      detailRatioPercent: 0,
      lightingCount: 0,
      flatWallPenaltyCount: 0,
      incompatibleBlocks: [],
      warnings: ["当前画布为空，尚未放置任何方块"],
      suggestions: [],
    };
  }

  const groundY = composite.bounds.minY;
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const k of composite.voxels.keys()) {
    const [, y] = parseCoordKey(k);
    if (y === groundY) {
      visited.add(k);
      queue.push(k);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const [x, y, z] = parseCoordKey(cur);
    for (const [dx, dy, dz] of NEIGHBORS_6) {
      const nk = coordKey(x + dx, y + dy, z + dz);
      if (!visited.has(nk) && composite.voxels.has(nk)) {
        visited.add(nk);
        queue.push(nk);
      }
    }
  }

  const groundedBlocks = visited.size;
  const floatingClusters: FloatingClusterSummary[] = [];
  let floatingBlockCount = 0;

  for (const k of composite.voxels.keys()) {
    if (visited.has(k)) continue;
    const cQueue: string[] = [k];
    visited.add(k);
    const samples: [number, number, number][] = [];
    let cHead = 0;
    while (cHead < cQueue.length) {
      const cur = cQueue[cHead++];
      const [x, y, z] = parseCoordKey(cur);
      if (samples.length < 5) samples.push([x, y, z]);
      for (const [dx, dy, dz] of NEIGHBORS_6) {
        const nk = coordKey(x + dx, y + dy, z + dz);
        if (!visited.has(nk) && composite.voxels.has(nk)) {
          visited.add(nk);
          cQueue.push(nk);
        }
      }
    }
    floatingBlockCount += cQueue.length;
    floatingClusters.push({
      size: cQueue.length,
      sampleCoords: samples,
    });
  }

  floatingClusters.sort((a, b) => b.size - a.size);

  // Aesthetic & version compatibility audit
  let detailBlockCount = 0;
  let lightingCount = 0;
  const incompatibleMap = new Map<string, { suggested: string; count: number }>();

  for (const [stateStr, cnt] of composite.blockCounts.entries()) {
    const baseId = parseBlockState(stateStr).blockId;
    const kind = classifyDetailKind(baseId);
    if (kind.isDetail) detailBlockCount += cnt;
    if (kind.isLighting) lightingCount += cnt;

    const normalized = normalizeBlockIdForDataVersion(baseId, targetMcDataVersion);
    if (normalized !== baseId) {
      const prev = incompatibleMap.get(baseId);
      incompatibleMap.set(baseId, {
        suggested: normalized,
        count: (prev?.count ?? 0) + cnt,
      });
    }
  }

  const detailRatioPercent = Number(
    ((detailBlockCount / composite.totalBlocks) * 100).toFixed(1)
  );
  const incompatibleBlocks: IncompatibleBlockWarning[] = Array.from(
    incompatibleMap.entries()
  ).map(([blockId, v]) => ({
    blockId,
    suggestedBlockId: v.suggested,
    count: v.count,
  }));

  // Flat "box wall" detector: sample exposed vertical exterior faces that have zero relief
  // in a 5-block horizontal × 3-block vertical patch of identical full cubes.
  let flatWallPenaltyCount = 0;
  const { minX, maxX, minY, maxY, minZ, maxZ } = composite.bounds;
  if (composite.totalBlocks >= 150 && maxY - minY >= 4) {
    const checkFlatPatch = (
      axis: "Z" | "X",
      planeCoord: number,
      outDir: number
    ) => {
      const uMin = axis === "Z" ? minX : minZ;
      const uMax = axis === "Z" ? maxX : maxZ;
      for (let y = minY + 2; y <= maxY - 2; y += 3) {
        let run = 0;
        let runBlock = "";
        for (let u = uMin; u <= uMax; u++) {
          const x = axis === "Z" ? u : planeCoord;
          const z = axis === "Z" ? planeCoord : u;
          const ox = axis === "Z" ? u : planeCoord + outDir;
          const oz = axis === "Z" ? planeCoord + outDir : u;
          const v = composite.voxels.get(coordKey(x, y, z));
          const outV = composite.voxels.get(coordKey(ox, y, oz));
          if (v && !outV) {
            const bid = parseBlockState(v.blockId).blockId;
            const kind = classifyDetailKind(bid);
            if (!kind.isDetail && !kind.isGlass && !kind.isNature) {
              if (bid === runBlock) {
                run++;
              } else {
                run = 1;
                runBlock = bid;
              }
              if (run === 8) {
                flatWallPenaltyCount++;
                run = 0;
              }
              continue;
            }
          }
          run = 0;
          runBlock = "";
        }
      }
    };
    checkFlatPatch("Z", maxZ, 1);
    checkFlatPatch("Z", minZ, -1);
    checkFlatPatch("X", maxX, 1);
    checkFlatPatch("X", minX, -1);
  }

  const warnings: string[] = [];
  const suggestions: string[] = [];
  let score = 100;

  if (floatingBlockCount > 0) {
    warnings.push(
      `检测到 ${floatingBlockCount} 个悬空/未接地连接方块（共 ${floatingClusters.length} 处孤立区块），请检查是否需要增加支柱或删除多余散块。`
    );
    score -= Math.min(35, 12 + Math.ceil(floatingBlockCount / 10));
  }

  if (incompatibleBlocks.length > 0) {
    for (const inc of incompatibleBlocks) {
      warnings.push(
        `版本兼容告警：检测到 ${inc.count} 个 ${inc.blockId}，在当前目标版本 (DataVersion ${targetMcDataVersion}) 中应替换为 ${inc.suggestedBlockId}。`
      );
    }
    score -= 10;
  }

  if (composite.totalBlocks >= 120 && composite.blockCounts.size <= 2) {
    warnings.push("材质种类过少（≤2 种），建议增加框架、屋顶与装饰色板提升建筑层次。");
    score -= 15;
  }

  if (composite.totalBlocks >= 200 && detailRatioPercent < 10) {
    warnings.push(
      `亚方块微雕占比偏低（当前仅 ${detailRatioPercent}%），建筑轮廓可能偏方块化。`
    );
    suggestions.push(
      "建议在窗框、屋檐、柱础与栏杆处增加 stairs（楼梯）、slab（半砖）、wall（石墙）和 glass_pane（玻璃板），将微雕占比提升至 15%~25%。"
    );
    score -= 15;
  } else if (composite.totalBlocks >= 200 && detailRatioPercent < 15) {
    suggestions.push(
      `微雕占比 ${detailRatioPercent}%（良好），可继续用楼梯/半砖优化屋脊与窗楣轮廓以冲击大师级（≥20%）。`
    );
    score -= 5;
  }

  if (flatWallPenaltyCount > 0) {
    warnings.push(
      `检测到 ${flatWallPenaltyCount} 处连续 ≥8 格的无凹凸纯平外墙（火柴盒倾向）。`
    );
    suggestions.push(
      "建议在外墙增设凸出 +1/+2 格的壁柱、凹陷玻璃板拱窗、腰线半砖或挑檐打破大面积平墙。"
    );
    score -= Math.min(18, flatWallPenaltyCount * 4);
  }

  if (composite.totalBlocks >= 250 && lightingCount === 0) {
    suggestions.push(
      "当前建筑尚未放置任何照明光源（glowstone / lantern / sea_lantern），建议补充夜景与室内照明以提升夜间观感并防刷怪。"
    );
    score -= 6;
  }

  score = Math.max(0, Math.min(100, score));

  return {
    healthy: floatingBlockCount === 0 && incompatibleBlocks.length === 0,
    architectureScore: score,
    totalBlocks: composite.totalBlocks,
    bounds: composite.bounds,
    groundY,
    groundedBlocks,
    floatingBlockCount,
    floatingClusters: floatingClusters.slice(0, 10),
    materialVariety: composite.blockCounts.size,
    detailBlockCount,
    detailRatioPercent,
    lightingCount,
    flatWallPenaltyCount,
    incompatibleBlocks,
    warnings,
    suggestions,
  };
}

/**
 * Renders a compact, coordinate-indexed ASCII map of any Datum Plane slice
 * so LLMs can inspect exact walls, openings, and symmetry cell-by-cell.
 */
export function renderDatumSliceAscii(
  composite: CompositeWorld,
  axis: DatumAxis,
  offset: number,
  maxSpan = 48
): {
  axis: DatumAxis;
  offset: number;
  blockCountOnSlice: number;
  uRange: [number, number] | null;
  vRange: [number, number] | null;
  legend: Record<string, string>;
  ascii: string;
} {
  const dummy: DatumPlane = {
    id: "inspect",
    name: `${axis}=${offset}`,
    axis,
    offset,
    visible: false,
    color: "#38bdf8",
  };

  const cells = new Map<string, string>();
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  for (const [k, voxel] of composite.voxels.entries()) {
    const [x, y, z] = parseCoordKey(k);
    const proj = worldToPlane(dummy, x, y, z);
    if (proj.depth !== 0) continue;
    cells.set(`${proj.u},${proj.v}`, voxel.blockId);
    if (proj.u < minU) minU = proj.u;
    if (proj.u > maxU) maxU = proj.u;
    if (proj.v < minV) minV = proj.v;
    if (proj.v > maxV) maxV = proj.v;
  }

  if (cells.size === 0) {
    return {
      axis,
      offset,
      blockCountOnSlice: 0,
      uRange: null,
      vRange: null,
      legend: {},
      ascii: `(基准面 ${axis}=${offset} 当前无方块)`,
    };
  }

  if (maxU - minU + 1 > maxSpan) maxU = minU + maxSpan - 1;
  if (maxV - minV + 1 > maxSpan) maxV = minV + maxSpan - 1;

  const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz";
  const blockToSym = new Map<string, string>();
  const legend: Record<string, string> = {};

  for (const stateStr of cells.values()) {
    if (!blockToSym.has(stateStr)) {
      const sym = symbols[blockToSym.size % symbols.length];
      blockToSym.set(stateStr, sym);
      legend[sym] = `${getBlockDef(stateStr).name} (${stateStr})`;
    }
  }

  const lines: string[] = [];
  const uAxisName = axis === "X" ? "Z" : "X";
  const vAxisName = axis === "Y" ? "Z" : "Y";
  lines.push(
    `Slice ${axis}=${offset} | Horizontal=${uAxisName}[${minU}..${maxU}] Vertical=${vAxisName}[${minV}..${maxV}]`
  );

  const vDescending = axis !== "Y";
  const vList: number[] = [];
  if (vDescending) {
    for (let v = maxV; v >= minV; v--) vList.push(v);
  } else {
    for (let v = minV; v <= maxV; v++) vList.push(v);
  }

  for (const v of vList) {
    let row = `${String(v).padStart(4, " ")} | `;
    for (let u = minU; u <= maxU; u++) {
      const st = cells.get(`${u},${v}`);
      row += st ? blockToSym.get(st) ?? "#" : ".";
    }
    lines.push(row);
  }

  return {
    axis,
    offset,
    blockCountOnSlice: cells.size,
    uRange: [minU, maxU],
    vRange: [minV, maxV],
    legend,
    ascii: lines.join("\n"),
  };
}
