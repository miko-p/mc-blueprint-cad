import React, { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Eraser,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { checkStructureHealth } from "../core/structureHealth";
import { CompositeWorld, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface HealthInspectorModalProps {
  composite: CompositeWorld;
}

export const HealthInspectorModal: React.FC<HealthInspectorModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showHealthModal);
  const setOpen = useEditorStore((s) => s.setShowHealthModal);
  const mcVersion = useEditorStore((s) => s.mcVersion);
  const mcDataVersion = useEditorStore((s) => s.mcDataVersion);
  const healthHighlightCoords = useEditorStore((s) => s.healthHighlightCoords);
  const setHealthHighlight = useEditorStore((s) => s.setHealthHighlight);
  const replaceBlocksInScope = useEditorStore((s) => s.replaceBlocksInScope);

  const report = useMemo(() => {
    if (!open) return null;
    return checkStructureHealth(composite, mcDataVersion);
  }, [open, composite, mcDataVersion]);

  if (!open || !report) return null;

  const scoreTone =
    report.architectureScore >= 85
      ? "text-emerald-400 border-emerald-500/50 bg-emerald-500/10"
      : report.architectureScore >= 65
      ? "text-sky-400 border-sky-500/50 bg-sky-500/10"
      : "text-amber-400 border-amber-500/50 bg-amber-500/10";

  const focusCluster = (sampleCoords: [number, number, number][]) => {
    if (sampleCoords.length === 0) return;
    const vecs = sampleCoords.map(([x, y, z]) => ({ x, y, z }));
    setHealthHighlight(vecs, vecs[0]);
    setOpen(false);
  };

  const highlightIncompatible = (blockId: string) => {
    const coords: { x: number; y: number; z: number }[] = [];
    for (const [k, v] of composite.voxels.entries()) {
      if (v.blockId === blockId || v.blockId.startsWith(`${blockId}[`)) {
        const [x, y, z] = parseCoordKey(k);
        coords.push({ x, y, z });
      }
    }
    if (coords.length > 0) {
      setHealthHighlight(coords, coords[0]);
      setOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              3D 建筑结构与美学体检报告（MC {mcVersion}）
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {healthHighlightCoords.length > 0 && (
              <button
                onClick={() => setHealthHighlight([], null)}
                className="flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/35"
              >
                <Eraser className="w-3 h-3" />
                <span>清除 3D 红框高亮 ({healthHighlightCoords.length})</span>
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              className="p-1 text-slate-400 hover:text-white rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Top Scorecard */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              className={`rounded-lg border p-3.5 flex flex-col items-center justify-center ${scoreTone}`}
            >
              <div className="text-3xl font-mono font-bold">
                {report.architectureScore}
                <span className="text-sm opacity-70">/100</span>
              </div>
              <div className="text-[11px] mt-1 font-medium">
                {report.healthy ? "结构健康 · 无浮空/版本冲突" : "检测到待修复结构/版本问题"}
              </div>
            </div>

            <div className="sm:col-span-2 grid grid-cols-2 gap-2">
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-slate-400 text-[11px]">亚方块微雕密度</div>
                <div className="text-lg font-mono font-semibold text-teal-300">
                  {report.detailRatioPercent}%
                </div>
                <div className="text-[10px] text-slate-500">建议 ≥ 15%（大师级 ≥ 22%）</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-slate-400 text-[11px]">悬空/未接地块</div>
                <div
                  className={`text-lg font-mono font-semibold ${
                    report.floatingBlockCount === 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {report.floatingBlockCount} 块
                </div>
                <div className="text-[10px] text-slate-500">
                  孤立区块：{report.floatingClusters.length} 处
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-slate-400 text-[11px]">夜景照明光源</div>
                <div className="text-lg font-mono font-semibold text-amber-300">
                  {report.lightingCount} 个
                </div>
                <div className="text-[10px] text-slate-500">
                  材质种类：{report.materialVariety} 种
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-slate-400 text-[11px]">大面积纯平外墙告警</div>
                <div
                  className={`text-lg font-mono font-semibold ${
                    report.flatWallPenaltyCount === 0
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                >
                  {report.flatWallPenaltyCount} 处
                </div>
                <div className="text-[10px] text-slate-500">连续 ≥8 格无凹凸平墙</div>
              </div>
            </div>
          </div>

          {/* Floating Clusters with 1-Click 3D Red Highlight & Focus */}
          {report.floatingClusters.length > 0 && (
            <div className="bg-rose-950/25 border border-rose-500/40 rounded-lg p-3 space-y-2">
              <div className="font-semibold text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>浮空/未接地孤立区块（点击一键在 3D 视口红框高亮定位）</span>
              </div>
              <div className="space-y-1.5">
                {report.floatingClusters.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 bg-slate-950/70 border border-rose-500/30 rounded px-2.5 py-1.5"
                  >
                    <div className="font-mono text-[11px] text-slate-200">
                      区块 #{idx + 1}：共{" "}
                      <span className="text-rose-300 font-bold">{c.size}</span> 块 ·
                      示例坐标 ({c.sampleCoords[0]?.join(", ")})
                    </div>
                    <button
                      onClick={() => focusCluster(c.sampleCoords)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px]"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>3D 高亮定位</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MC 26.3 Incompatible Block One-Click Fix */}
          {report.incompatibleBlocks.length > 0 && (
            <div className="bg-amber-950/25 border border-amber-500/40 rounded-lg p-3 space-y-2">
              <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                <Wrench className="w-4 h-4" />
                <span>目标版本 MC {mcVersion} 兼容性告警</span>
              </div>
              {report.incompatibleBlocks.map((inc) => (
                <div
                  key={inc.blockId}
                  className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-amber-500/30 rounded px-2.5 py-1.5"
                >
                  <div className="text-slate-200">
                    检测到 <span className="font-mono text-amber-300">{inc.count}</span>{" "}
                    个 <code>{inc.blockId}</code>，建议替换为{" "}
                    <code className="text-emerald-300">{inc.suggestedBlockId}</code>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => highlightIncompatible(inc.blockId)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
                    >
                      3D 定位
                    </button>
                    <button
                      onClick={() =>
                        replaceBlocksInScope(
                          composite,
                          inc.blockId,
                          inc.suggestedBlockId,
                          "all_visible",
                          true
                        )
                      }
                      className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
                    >
                      一键全局修复
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Warnings & Suggestions */}
          {report.warnings.length === 0 && report.suggestions.length === 0 ? (
            <div className="bg-emerald-950/25 border border-emerald-500/40 rounded-lg p-4 flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>建筑结构稳固、微雕密度与版本兼容性均表现优秀，可直接导出蓝图！</span>
            </div>
          ) : (
            <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="font-semibold text-sky-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>诊断明细与美学优化建议</span>
              </div>
              <ul className="space-y-1.5 list-disc list-inside text-slate-300 leading-relaxed">
                {report.warnings.map((w, i) => (
                  <li key={`w-${i}`} className="text-amber-200">
                    {w}
                  </li>
                ))}
                {report.suggestions.map((s, i) => (
                  <li key={`s-${i}`} className="text-slate-300">
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
