import { getBlockDef } from "./blocks";
import { parseBlockState } from "./blockStates";
import { ExportBlockEntry } from "./tauriBridge";
import { coordKey } from "./voxelEngine";

export interface PaletteUsageEntry {
  blockId: string;
  name: string;
  count: number;
  percent: number;
  role: "wall" | "trim_detail" | "glass" | "lighting" | "nature" | "other";
}

export interface MicroDetailBreakdown {
  detailBlockCount: number;
  detailRatioPercent: number;
  stairsCount: number;
  slabCount: number;
  wallCount: number;
  paneBarsCount: number;
  fenceGateCount: number;
  rodChainCount: number;
  lightingCount: number;
  trapdoorCount: number;
}

export interface AdjacencyMotif {
  pair: string;
  count: number;
  description: string;
}

export interface StyleDnaProfile {
  id: string;
  name: string;
  sourcePath: string | null;
  createdAt: string;
  tags: string[];
  notes: string;
  dimensions: {
    sizeX: number;
    sizeY: number;
    sizeZ: number;
    aspectHeightToWidth: number;
  };
  totalBlocks: number;
  uniqueBlockTypes: number;
  inferredStoryHeight: number | null;
  microDetail: MicroDetailBreakdown;
  paletteSummary: {
    dominantWalls: PaletteUsageEntry[];
    trimsAndDetails: PaletteUsageEntry[];
    lightingBlocks: PaletteUsageEntry[];
    glassBlocks: PaletteUsageEntry[];
    topOverall: PaletteUsageEntry[];
  };
  topMotifs: AdjacencyMotif[];
  sampleSliceAscii: string;
}

export interface StyleLibraryData {
  version: number;
  activeDnaId: string | null;
  profiles: StyleDnaProfile[];
  customRules: {
    id: string;
    category: "人物尺度" | "凹凸轮廓" | "材质配色" | "结构施工" | "内景与夜景" | "自定义";
    title: string;
    rule: string;
    enabled: boolean;
  }[];
  disabledBuiltinRuleIds: string[];
}

export function classifyDetailKind(blockId: string): {
  isDetail: boolean;
  isStair: boolean;
  isSlab: boolean;
  isWall: boolean;
  isPaneOrBars: boolean;
  isFence: boolean;
  isRodOrChain: boolean;
  isLighting: boolean;
  isTrapdoor: boolean;
  isGlass: boolean;
  isNature: boolean;
} {
  const id = blockId.replace("minecraft:", "");
  const isStair = id.endsWith("_stairs");
  const isSlab = id.endsWith("_slab");
  const isWall = id.endsWith("_wall");
  const isPaneOrBars = id.endsWith("_pane") || id === "iron_bars";
  const isFence = id.endsWith("_fence") || id.endsWith("_fence_gate");
  const isRodOrChain =
    id === "end_rod" ||
    id === "lightning_rod" ||
    id === "chain" ||
    id.endsWith("_chain");
  const isTrapdoor = id.endsWith("_trapdoor");
  const isLighting =
    id === "glowstone" ||
    id === "sea_lantern" ||
    id === "lantern" ||
    id === "soul_lantern" ||
    id === "shroomlight" ||
    id === "jack_o_lantern" ||
    id === "redstone_lamp" ||
    id === "beacon" ||
    id.includes("froglight") ||
    id.includes("torch") ||
    id.includes("campfire");
  const isGlass = id.includes("glass");
  const isNature =
    id.includes("leaves") ||
    id.includes("grass") ||
    id.includes("moss") ||
    id.includes("flower") ||
    id.includes("fern") ||
    id.includes("sapling") ||
    id.includes("vine") ||
    id === "dirt" ||
    id === "podzol";

  const isDetail =
    isStair ||
    isSlab ||
    isWall ||
    isPaneOrBars ||
    isFence ||
    isRodOrChain ||
    isTrapdoor ||
    isLighting ||
    id.endsWith("_carpet") ||
    id.endsWith("_button") ||
    id.endsWith("_sign");

  return {
    isDetail,
    isStair,
    isSlab,
    isWall,
    isPaneOrBars,
    isFence,
    isRodOrChain,
    isLighting,
    isTrapdoor,
    isGlass,
    isNature,
  };
}

function inferStoryHeight(yCounts: Map<number, number>, minY: number, maxY: number): number | null {
  const height = maxY - minY + 1;
  if (height < 6) return null;

  // Floor slabs produce local peaks in horizontal block density across Y.
  const peaks: number[] = [];
  for (let y = minY; y <= maxY; y++) {
    const c = yCounts.get(y) ?? 0;
    const prev = yCounts.get(y - 1) ?? 0;
    const next = yCounts.get(y + 1) ?? 0;
    if (c > 20 && c >= prev * 1.15 && c >= next * 1.15) {
      peaks.push(y);
    }
  }
  if (peaks.length < 2) {
    return height <= 14 ? Math.max(4, Math.round(height / 2)) : 6;
  }
  const diffs: number[] = [];
  for (let i = 1; i < peaks.length; i++) {
    const d = peaks[i] - peaks[i - 1];
    if (d >= 3 && d <= 18) diffs.push(d);
  }
  if (diffs.length === 0) return null;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)];
}

/**
 * Reverse-engineers architectural "Style DNA" from any real human-built schematic
 * (imported .litematic/.nbt or current CAD composite blocks).
 */
export function extractStyleDnaFromBlocks(
  name: string,
  sourcePath: string | null,
  blocks: ExportBlockEntry[],
  tags: string[] = [],
  notes = ""
): StyleDnaProfile {
  const nonAir = blocks.filter((b) => b.block_id && b.block_id !== "minecraft:air");
  const totalBlocks = nonAir.length;

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  const counts = new Map<string, number>();
  const yCounts = new Map<number, number>();
  const grid = new Map<string, string>();

  let detailBlockCount = 0;
  let stairsCount = 0;
  let slabCount = 0;
  let wallCount = 0;
  let paneBarsCount = 0;
  let fenceGateCount = 0;
  let rodChainCount = 0;
  let lightingCount = 0;
  let trapdoorCount = 0;

  for (const b of nonAir) {
    const baseId = parseBlockState(b.block_id).blockId;
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.z < minZ) minZ = b.z;
    if (b.x > maxX) maxX = b.x;
    if (b.y > maxY) maxY = b.y;
    if (b.z > maxZ) maxZ = b.z;

    counts.set(baseId, (counts.get(baseId) ?? 0) + 1);
    yCounts.set(b.y, (yCounts.get(b.y) ?? 0) + 1);
    // Store spatial map for motif mining (cap at 180k for instant analysis)
    if (grid.size < 180000) {
      grid.set(coordKey(b.x, b.y, b.z), baseId);
    }

    const kind = classifyDetailKind(baseId);
    if (kind.isDetail) detailBlockCount++;
    if (kind.isStair) stairsCount++;
    if (kind.isSlab) slabCount++;
    if (kind.isWall) wallCount++;
    if (kind.isPaneOrBars) paneBarsCount++;
    if (kind.isFence) fenceGateCount++;
    if (kind.isRodOrChain) rodChainCount++;
    if (kind.isLighting) lightingCount++;
    if (kind.isTrapdoor) trapdoorCount++;
  }

  const sizeX = totalBlocks > 0 ? maxX - minX + 1 : 0;
  const sizeY = totalBlocks > 0 ? maxY - minY + 1 : 0;
  const sizeZ = totalBlocks > 0 ? maxZ - minZ + 1 : 0;
  const baseSpan = Math.max(1, Math.max(sizeX, sizeZ));

  const allEntries: PaletteUsageEntry[] = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([blockId, count]) => {
      const k = classifyDetailKind(blockId);
      const role: PaletteUsageEntry["role"] = k.isLighting
        ? "lighting"
        : k.isGlass
        ? "glass"
        : k.isNature
        ? "nature"
        : k.isDetail
        ? "trim_detail"
        : "wall";
      return {
        blockId,
        name: getBlockDef(blockId).name,
        count,
        percent: totalBlocks > 0 ? Number(((count / totalBlocks) * 100).toFixed(1)) : 0,
        role,
      };
    });

  // Mine top 3D adjacency motifs between distinct blocks (especially involving detail blocks!)
  const pairCounts = new Map<string, number>();
  const sampleStep = Math.max(1, Math.floor(nonAir.length / 25000));
  const DIRS: [number, number, number][] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let i = 0; i < nonAir.length; i += sampleStep) {
    const b = nonAir[i];
    const idA = parseBlockState(b.block_id).blockId;
    const kA = classifyDetailKind(idA);
    for (const [dx, dy, dz] of DIRS) {
      const idB = grid.get(coordKey(b.x + dx, b.y + dy, b.z + dz));
      if (!idB || idB === idA) continue;
      const kB = classifyDetailKind(idB);
      // Prioritize architectural craft combinations (at least one trim/detail/glass/lighting block)
      if (!kA.isDetail && !kB.isDetail && !kA.isGlass && !kB.isGlass) continue;
      const pairKey = idA < idB ? `${idA} + ${idB}` : `${idB} + ${idA}`;
      pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1);
    }
  }

  const topMotifs: AdjacencyMotif[] = Array.from(pairCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([pair, count]) => {
      const [a, b] = pair.split(" + ");
      return {
        pair,
        count: count * sampleStep,
        description: `${getBlockDef(a).name} 与 ${getBlockDef(b).name} 邻接微雕组合`,
      };
    });

  // Build compact horizontal floor-plan sample ASCII at ~25% height
  let sampleSliceAscii = "(空蓝图)";
  if (totalBlocks > 0) {
    const targetY = Math.min(maxY, minY + Math.max(1, Math.floor(sizeY * 0.25)));
    const maxW = Math.min(28, sizeX);
    const maxD = Math.min(20, sizeZ);
    const startX = minX + Math.floor((sizeX - maxW) / 2);
    const startZ = minZ + Math.floor((sizeZ - maxD) / 2);
    const rows: string[] = [`Sample Plan Slice Y=${targetY} (center ${maxW}×${maxD}):`];
    for (let z = startZ; z < startZ + maxD; z++) {
      let line = "";
      for (let x = startX; x < startX + maxW; x++) {
        const bid = grid.get(coordKey(x, targetY, z));
        if (!bid) {
          line += ".";
        } else {
          const k = classifyDetailKind(bid);
          if (k.isGlass) line += "G";
          else if (k.isLighting) line += "*";
          else if (k.isStair || k.isSlab || k.isWall) line += "+";
          else line += "#";
        }
      }
      rows.push(line);
    }
    rows.push("Legend: #=主体实块 +=楼梯/半砖/墙 G=玻璃 *=光源 .=空气");
    sampleSliceAscii = rows.join("\n");
  }

  return {
    id: `dna-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: name.trim() || "未命名真人参考风格",
    sourcePath,
    createdAt: new Date().toISOString(),
    tags,
    notes,
    dimensions: {
      sizeX,
      sizeY,
      sizeZ,
      aspectHeightToWidth: Number((sizeY / baseSpan).toFixed(2)),
    },
    totalBlocks,
    uniqueBlockTypes: counts.size,
    inferredStoryHeight: totalBlocks > 0 ? inferStoryHeight(yCounts, minY, maxY) : null,
    microDetail: {
      detailBlockCount,
      detailRatioPercent:
        totalBlocks > 0 ? Number(((detailBlockCount / totalBlocks) * 100).toFixed(1)) : 0,
      stairsCount,
      slabCount,
      wallCount,
      paneBarsCount,
      fenceGateCount,
      rodChainCount,
      lightingCount,
      trapdoorCount,
    },
    paletteSummary: {
      dominantWalls: allEntries.filter((e) => e.role === "wall").slice(0, 6),
      trimsAndDetails: allEntries.filter((e) => e.role === "trim_detail").slice(0, 8),
      lightingBlocks: allEntries.filter((e) => e.role === "lighting").slice(0, 5),
      glassBlocks: allEntries.filter((e) => e.role === "glass").slice(0, 4),
      topOverall: allEntries.slice(0, 12),
    },
    topMotifs,
    sampleSliceAscii,
  };
}

export function formatStyleDnaAsMarkdown(dna: StyleDnaProfile): string {
  const lines: string[] = [
    `### 真人建筑风格 DNA：${dna.name}`,
    `- **参考尺度**：\`${dna.dimensions.sizeX} × ${dna.dimensions.sizeY} × ${dna.dimensions.sizeZ}\`（共 ${dna.totalBlocks.toLocaleString()} 方块，${dna.uniqueBlockTypes} 种材质，高宽比 ${dna.dimensions.aspectHeightToWidth}，推断典型层高 ≈ ${dna.inferredStoryHeight ?? "未知"} 格）`,
    `- **亚方块微雕密度**：**${dna.microDetail.detailRatioPercent}%**（楼梯 ${dna.microDetail.stairsCount} / 半砖 ${dna.microDetail.slabCount} / 石墙 ${dna.microDetail.wallCount} / 玻璃板与栏杆 ${dna.microDetail.paneBarsCount} / 光源 ${dna.microDetail.lightingCount}）`,
  ];

  if (dna.paletteSummary.dominantWalls.length > 0) {
    lines.push(
      `- **主体墙面色板**：${dna.paletteSummary.dominantWalls
        .map((e) => `${e.name}(\`${e.blockId}\`, ${e.percent}%)`)
        .join("、")}`
    );
  }
  if (dna.paletteSummary.trimsAndDetails.length > 0) {
    lines.push(
      `- **常用收边与微雕方块**：${dna.paletteSummary.trimsAndDetails
        .map((e) => `${e.name}(\`${e.blockId}\`, ${e.percent}%)`)
        .join("、")}`
    );
  }
  if (dna.paletteSummary.lightingBlocks.length > 0) {
    lines.push(
      `- **夜景照明光源**：${dna.paletteSummary.lightingBlocks
        .map((e) => `${e.name}(\`${e.blockId}\`, ${e.count}个)`)
        .join("、")}`
    );
  }
  if (dna.topMotifs.length > 0) {
    lines.push("- **真人高频微雕组合手法（请模仿应用到新建筑的窗套/柱头/屋檐）**：");
    for (const m of dna.topMotifs.slice(0, 5)) {
      lines.push(`  - ${m.description}（\`${m.pair}\` × ${m.count}）`);
    }
  }
  if (dna.notes.trim()) {
    lines.push(`- **人工补充风格笔记**：${dna.notes.trim()}`);
  }
  return lines.join("\n");
}
