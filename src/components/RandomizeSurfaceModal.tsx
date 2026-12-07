import React, { useEffect, useMemo, useState } from "react";
import { Dices, Plus, RotateCcw, Search, Sparkles, Trash2, X } from "lucide-react";
import { getAllBlocks, getBlockDef } from "../core/blocks";
import { parseBlockState } from "../core/blockStates";
import {
  RandomizePaletteEntry,
  RandomizePattern,
  suggestSimilarColorBlocks,
} from "../core/surfaceRandomizer";
import { CompositeWorld, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface RandomizeSurfaceModalProps {
  composite: CompositeWorld;
}

export const RandomizeSurfaceModal: React.FC<RandomizeSurfaceModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showRandomizeModal);
  const setOpen = useEditorStore((s) => s.setShowRandomizeModal);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const selectionKeys = useEditorStore((s) => s.selectionKeys);
  const catalogRevision = useEditorStore((s) => s.catalogRevision);
  const randomizeSelectionSurface = useEditorStore(
    (s) => s.randomizeSelectionSurface
  );

  const [scope, setScope] = useState<"selection" | "active_layer">(
    selectionBox ? "selection" : "active_layer"
  );
  const [sourceBlockId, setSourceBlockId] = useState<string>("");
  const [filterToSource, setFilterToSource] = useState<boolean>(true);
  const [pattern, setPattern] = useState<RandomizePattern>("cluster");
  const [noiseScale, setNoiseScale] = useState<number>(0.34);
  const [fuzziness, setFuzziness] = useState<number>(0.22);
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 99999));
  const [palette, setPalette] = useState<RandomizePaletteEntry[]>([]);
  const [addSearch, setAddSearch] = useState("");
  const [lastCount, setLastCount] = useState<number | null>(null);

  const effectiveScope =
    scope === "selection" && !selectionBox ? "active_layer" : scope;

  // Detect dominant materials in the selected wall / surface
  const scopeMaterials = useMemo(() => {
    const counts = new Map<string, number>();
    const activeLayerId = useEditorStore.getState().activeLayerId;
    const keySet =
      effectiveScope === "selection" && selectionKeys
        ? new Set(selectionKeys)
        : null;

    for (const [k, v] of composite.voxels.entries()) {
      if (effectiveScope === "active_layer" && v.layerId !== activeLayerId) {
        continue;
      }
      if (effectiveScope === "selection" && selectionBox) {
        if (keySet) {
          if (!keySet.has(k)) continue;
        } else {
          const [x, y, z] = parseCoordKey(k);
          if (
            x < selectionBox.minX ||
            x > selectionBox.maxX ||
            y < selectionBox.minY ||
            y > selectionBox.maxY ||
            z < selectionBox.minZ ||
            z > selectionBox.maxZ
          ) {
            continue;
          }
        }
      }
      const baseId = parseBlockState(v.blockId).blockId;
      counts.set(baseId, (counts.get(baseId) ?? 0) + 1);
    }

    return Array.from(counts.entries())
      .map(([blockId, count]) => ({
        blockId,
        def: getBlockDef(blockId),
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [composite, effectiveScope, selectionBox, selectionKeys]);

  // Auto-select top material and populate CIELAB same-color suggestions when opening
  useEffect(() => {
    if (!open) return;
    setScope(selectionBox ? "selection" : "active_layer");
    setLastCount(null);
    const dominant = scopeMaterials[0]?.blockId;
    if (dominant) {
      setSourceBlockId(dominant);
      const recs = suggestSimilarColorBlocks(dominant, 5);
      setPalette(
        recs.map((r) => ({ blockId: r.blockId, weight: r.recommendedWeight }))
      );
    }
  }, [open, selectionBox]);

  const handleSelectSourceMaterial = (bid: string) => {
    setSourceBlockId(bid);
    const recs = suggestSimilarColorBlocks(bid, 5);
    setPalette(
      recs.map((r) => ({ blockId: r.blockId, weight: r.recommendedWeight }))
    );
  };

  const addableBlocks = useMemo(() => {
    void catalogRevision;
    const q = addSearch.trim().toLowerCase();
    if (!q) return [];
    const existing = new Set(palette.map((p) => p.blockId));
    return getAllBlocks()
      .filter(
        (b) =>
          !existing.has(b.id) &&
          (b.name.toLowerCase().includes(q) ||
            b.id.toLowerCase().includes(q) ||
            (b.enName && b.enName.toLowerCase().includes(q)))
      )
      .slice(0, 12);
  }, [addSearch, palette, catalogRevision]);

  if (!open) return null;

  const totalWeight = Math.max(
    1,
    palette.reduce((acc, p) => acc + Math.max(0, p.weight), 0)
  );

  const runRandomize = (nextSeed: number) => {
    if (palette.length === 0) return;
    const count = randomizeSelectionSurface(
      composite,
      {
        palette,
        pattern,
        seed: nextSeed,
        noiseScale,
        fuzziness,
        preserveProperties: true,
        sourceFilterBlockIds:
          filterToSource && sourceBlockId ? [sourceBlockId] : undefined,
      },
      effectiveScope
    );
    setLastCount(count);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dices className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              同色系墙体/平面材质随机化与风化做旧
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 1. Scope & Target Material */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">作用范围：</span>
                <button
                  disabled={!selectionBox}
                  onClick={() => setScope("selection")}
                  className={`px-2.5 py-1 rounded border ${
                    effectiveScope === "selection"
                      ? "bg-teal-500/20 border-teal-400 text-teal-200"
                      : "bg-slate-950 border-slate-700 text-slate-400 disabled:opacity-35"
                  }`}
                >
                  当前 3D 选区/面选{selectionBox ? "" : "（未选中）"}
                </button>
                <button
                  onClick={() => setScope("active_layer")}
                  className={`px-2.5 py-1 rounded border ${
                    effectiveScope === "active_layer"
                      ? "bg-sky-500/20 border-sky-400 text-sky-200"
                      : "bg-slate-950 border-slate-700 text-slate-400"
                  }`}
                >
                  当前激活图层
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterToSource}
                  onChange={(e) => setFilterToSource(e.target.checked)}
                  className="accent-teal-400"
                />
                <span>仅随机化所选基准材质（保护窗框/雕饰不被误改）</span>
              </label>
            </div>

            {scopeMaterials.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] text-slate-400">
                  点选墙体主材质（自动按 CIELAB 视觉色差 + MC 建材色系推荐同色组合，并严格匹配实体/楼梯/半砖形状）：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {scopeMaterials.slice(0, 10).map((m) => (
                    <button
                      key={m.blockId}
                      onClick={() => handleSelectSourceMaterial(m.blockId)}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded border transition ${
                        sourceBlockId === m.blockId
                          ? "bg-teal-500/20 border-teal-400 text-teal-100"
                          : "bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-xs border border-white/25"
                        style={{ backgroundColor: m.def.color }}
                      />
                      <span>{m.def.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        ×{m.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Distribution Pattern */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
            <div className="font-medium text-slate-200">纹理分布算法</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: "cluster",
                    title: "3D 团簇风化（推荐）",
                    desc: "自然成片斑驳/苔藓/裂纹肌理，不杂乱",
                  },
                  {
                    id: "uniform",
                    title: "均匀微粒噪点",
                    desc: "像素级随机打散，适合鹅卵石/沙砾地面",
                  },
                  {
                    id: "gradient_y",
                    title: "底深顶浅高度渐变",
                    desc: "按亮度从墙根深色平滑过渡至高处浅色",
                  },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setPattern(mode.id)}
                  className={`text-left p-2.5 rounded-lg border transition ${
                    pattern === mode.id
                      ? "bg-teal-500/15 border-teal-400 text-teal-100"
                      : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <div className="font-semibold">{mode.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {mode.desc}
                  </div>
                </button>
              ))}
            </div>

            {pattern === "cluster" && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-slate-400 shrink-0">风化斑块大小：</span>
                <input
                  type="range"
                  min={0.14}
                  max={0.85}
                  step={0.03}
                  value={noiseScale}
                  onChange={(e) => setNoiseScale(Number(e.target.value))}
                  className="flex-1 accent-teal-400"
                />
                <span className="font-mono text-teal-300 w-16 text-right">
                  {noiseScale < 0.28 ? "大片斑驳" : noiseScale > 0.55 ? "细碎斑点" : "中等团簇"}
                </span>
              </div>
            )}

            {pattern === "gradient_y" && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-slate-400 shrink-0">渐变过渡柔和度：</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.5}
                  step={0.02}
                  value={fuzziness}
                  onChange={(e) => setFuzziness(Number(e.target.value))}
                  className="flex-1 accent-teal-400"
                />
                <span className="font-mono text-teal-300 w-12 text-right">
                  {Math.round(fuzziness * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* 3. Same-Color Palette Weights */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                <span>同色系随机色板与权重 ({palette.length} 种)</span>
              </span>
              {sourceBlockId && (
                <button
                  onClick={() => handleSelectSourceMaterial(sourceBlockId)}
                  className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>重置智能推荐</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {palette.map((entry, idx) => {
                const def = getBlockDef(entry.blockId);
                const pct = Math.round((entry.weight / totalWeight) * 100);
                return (
                  <div
                    key={entry.blockId}
                    className="flex items-center gap-2.5 bg-slate-950/70 border border-slate-800 rounded px-2.5 py-1.5"
                  >
                    <span
                      className="w-4 h-4 rounded-xs border border-white/25 shrink-0"
                      style={{ backgroundColor: def.color }}
                    />
                    <div className="w-40 min-w-0">
                      <div className="truncate text-slate-100 font-medium">
                        {def.name}
                      </div>
                      <div className="truncate text-[10px] font-mono text-slate-500">
                        {entry.blockId}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={entry.weight}
                      onChange={(e) => {
                        const w = Number(e.target.value);
                        setPalette((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, weight: w } : p))
                        );
                      }}
                      className="flex-1 accent-teal-400"
                    />
                    <span className="font-mono text-teal-300 w-10 text-right">
                      {pct}%
                    </span>
                    <button
                      disabled={palette.length <= 1}
                      onClick={() =>
                        setPalette((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-slate-500 hover:text-rose-400 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Add custom block to palette */}
            <div className="pt-1 space-y-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                <input
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="手动添加其他方块到随机池（输入中文名或 ID，如 mossy / calcite / tuff）..."
                  className="w-full bg-slate-950 border border-slate-700 rounded pl-8 pr-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-teal-400"
                />
              </div>
              {addableBlocks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {addableBlocks.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => {
                        setPalette((prev) => [
                          ...prev,
                          { blockId: b.id, weight: 15 },
                        ]);
                        setAddSearch("");
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-teal-600/30 border border-slate-700 text-[11px] text-slate-200"
                    >
                      <Plus className="w-3 h-3 text-teal-400" />
                      <span
                        className="w-2.5 h-2.5 rounded-xs"
                        style={{ backgroundColor: b.color }}
                      />
                      <span>{b.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-400">
            {lastCount !== null ? (
              <span className="text-emerald-300">
                已随机化 {lastCount} 个方块（可继续点击「换一批种子」或 Ctrl+Z 撤回）
              </span>
            ) : (
              <span>自动保留楼梯/半砖朝向与属性，支持 3D 镜像对称同步</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const nextSeed = Math.floor(Math.random() * 999999);
                setSeed(nextSeed);
                runRandomize(nextSeed);
              }}
              disabled={palette.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-teal-200 disabled:opacity-40 transition"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>换一批随机纹理</span>
            </button>
            <button
              onClick={() => runRandomize(seed)}
              disabled={palette.length === 0}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-40 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>应用同色随机</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
