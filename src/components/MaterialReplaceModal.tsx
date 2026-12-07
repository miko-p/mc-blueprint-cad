import React, { useMemo, useState } from "react";
import { ArrowRight, Check, RefreshCw, Search, X } from "lucide-react";
import { getAllBlocks, getBlockDef } from "../core/blocks";
import { parseBlockState } from "../core/blockStates";
import { CompositeWorld, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface MaterialReplaceModalProps {
  composite: CompositeWorld;
}

type ReplaceScope = "selection" | "active_layer" | "all_visible";

export const MaterialReplaceModal: React.FC<MaterialReplaceModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showReplaceModal);
  const setOpen = useEditorStore((s) => s.setShowReplaceModal);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const selectionKeys = useEditorStore((s) => s.selectionKeys);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const layers = useEditorStore((s) => s.layers);
  const catalogRevision = useEditorStore((s) => s.catalogRevision);
  const replaceBlocksInScope = useEditorStore((s) => s.replaceBlocksInScope);

  const [scope, setScope] = useState<ReplaceScope>(
    selectionBox ? "selection" : "all_visible"
  );
  const [fromBlockId, setFromBlockId] = useState<string>("");
  const [toBlockId, setToBlockId] = useState<string>("minecraft:glowstone");
  const [preserveProperties, setPreserveProperties] = useState<boolean>(true);
  const [targetSearch, setTargetSearch] = useState<string>("");
  const [lastResult, setLastResult] = useState<string | null>(null);

  const effectiveScope: ReplaceScope =
    scope === "selection" && !selectionBox ? "all_visible" : scope;

  const activeLayerName =
    layers.find((l) => l.id === activeLayerId)?.name ?? "当前图层";

  // Count blocks inside the chosen scope so user can click one to replace
  const sourceBlockEntries = useMemo(() => {
    const counts = new Map<string, number>();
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
  }, [composite, effectiveScope, selectionBox, selectionKeys, activeLayerId]);

  const filteredTargets = useMemo(() => {
    void catalogRevision;
    const all = getAllBlocks();
    const q = targetSearch.trim().toLowerCase();
    if (!q) return all.slice(0, 80);
    return all
      .filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          (b.enName && b.enName.toLowerCase().includes(q))
      )
      .slice(0, 80);
  }, [catalogRevision, targetSearch]);

  if (!open) return null;

  const resolvedFrom =
    fromBlockId || sourceBlockEntries[0]?.blockId || "";

  const handleExecute = () => {
    if (!resolvedFrom || !toBlockId) return;
    const count = replaceBlocksInScope(
      composite,
      resolvedFrom,
      toBlockId,
      effectiveScope,
      preserveProperties
    );
    const fromDef = getBlockDef(resolvedFrom);
    const toDef = getBlockDef(toBlockId);
    if (count > 0) {
      setLastResult(
        `已成功将 ${count} 个「${fromDef.name}」替换为「${toDef.name}」（支持 Ctrl+Z 一步撤回）`
      );
    } else {
      setLastResult("选定范围内未找到匹配方块，或目标图层处于锁定状态");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              批量材质替换器（全局 / 图层 / 选区）
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope & Options */}
        <div className="px-4 py-2.5 bg-slate-900/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">替换范围：</span>
            <button
              disabled={!selectionBox}
              onClick={() => setScope("selection")}
              className={`px-2.5 py-1 rounded border transition ${
                effectiveScope === "selection"
                  ? "bg-amber-500/20 border-amber-400 text-amber-200"
                  : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-35"
              }`}
            >
              当前选区{selectionBox ? "" : "（无选区）"}
            </button>
            <button
              onClick={() => setScope("active_layer")}
              className={`px-2.5 py-1 rounded border transition ${
                effectiveScope === "active_layer"
                  ? "bg-sky-500/20 border-sky-400 text-sky-200"
                  : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              激活图层 ({activeLayerName})
            </button>
            <button
              onClick={() => setScope("all_visible")}
              className={`px-2.5 py-1 rounded border transition ${
                effectiveScope === "all_visible"
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                  : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              全部可见图层
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveProperties}
              onChange={(e) => setPreserveProperties(e.target.checked)}
              className="accent-sky-500"
            />
            <span>保留楼梯/半砖朝向与属性</span>
          </label>
        </div>

        {/* Two-column picker */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800 overflow-hidden">
          {/* Left: Source block in current scope */}
          <div className="flex flex-col min-h-0 p-3 space-y-2">
            <div className="text-xs font-medium text-slate-300 flex items-center justify-between">
              <span>1. 选择要被替换的原材质</span>
              <span className="text-[10px] text-slate-500 font-mono">
                共 {sourceBlockEntries.length} 种
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 pr-1 max-h-[44vh]">
              {sourceBlockEntries.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">
                  当前范围内没有可替换的方块
                </div>
              ) : (
                sourceBlockEntries.map((item) => {
                  const selected = resolvedFrom === item.blockId;
                  return (
                    <button
                      key={item.blockId}
                      onClick={() => setFromBlockId(item.blockId)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs border transition ${
                        selected
                          ? "bg-sky-500/20 border-sky-400 text-sky-100"
                          : "bg-slate-900/60 border-slate-800/80 text-slate-300 hover:bg-slate-800/80"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-xs border border-white/20 shrink-0"
                          style={{ backgroundColor: item.def.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {item.def.name}
                          </div>
                          <div className="truncate text-[10px] font-mono text-slate-400">
                            {item.blockId}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-amber-300 shrink-0">
                        ×{item.count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Target replacement block */}
          <div className="flex flex-col min-h-0 p-3 space-y-2">
            <div className="text-xs font-medium text-slate-300">
              2. 选择替换为的新材质
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                value={targetSearch}
                onChange={(e) => setTargetSearch(e.target.value)}
                placeholder="搜索中文名或 ID（如 glowstone / quartz / 荧石）"
                className="w-full bg-slate-950 border border-slate-700 rounded pl-8 pr-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 pr-1 max-h-[38vh]">
              {filteredTargets.map((b) => {
                const selected = toBlockId === b.id;
                return (
                  <button
                    key={b.id}
                    onClick={() => setToBlockId(b.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs border transition ${
                      selected
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-100"
                        : "bg-slate-900/60 border-slate-800/80 text-slate-300 hover:bg-slate-800/80"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-xs border border-white/20 shrink-0"
                        style={{ backgroundColor: b.color }}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{b.name}</div>
                        <div className="truncate text-[10px] font-mono text-slate-400">
                          {b.id}
                        </div>
                      </div>
                    </div>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer action */}
        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-300 flex items-center gap-2 min-w-0">
            {resolvedFrom ? (
              <>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-medium">
                  {getBlockDef(resolvedFrom).name}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 font-medium">
                  {getBlockDef(toBlockId).name}
                </span>
              </>
            ) : (
              <span className="text-slate-500">请先选择原材质</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {lastResult && (
              <span className="text-[11px] text-emerald-300">{lastResult}</span>
            )}
            <button
              onClick={handleExecute}
              disabled={!resolvedFrom || !toBlockId || resolvedFrom === toBlockId}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white rounded transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>执行批量替换</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
