import React, { useMemo, useState } from "react";
import { ClipboardList, FileSpreadsheet, FileText, X } from "lucide-react";
import { getBlockDef } from "../core/blocks";
import { parseBlockState } from "../core/blockStates";
import {
  isTauriRuntime,
  pickSaveBomDialog,
  writeTextFile,
} from "../core/tauriBridge";
import { CompositeWorld } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface BomModalProps {
  composite: CompositeWorld;
}

export const BomModal: React.FC<BomModalProps> = ({ composite }) => {
  const open = useEditorStore((s) => s.showBomModal);
  const setOpen = useEditorStore((s) => s.setShowBomModal);
  const projectName = useEditorStore((s) => s.projectName);
  const layers = useEditorStore((s) => s.layers);
  const resourcePack = useEditorStore((s) => s.resourcePack);
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);

  const [scopeLayerId, setScopeLayerId] = useState<string>("ALL");

  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    if (scopeLayerId === "ALL") {
      for (const [bid, cnt] of composite.blockCounts.entries()) {
        counts.set(bid, cnt);
      }
    } else {
      for (const v of composite.voxels.values()) {
        if (v.layerId !== scopeLayerId) continue;
        const baseId = parseBlockState(v.blockId).blockId;
        counts.set(baseId, (counts.get(baseId) ?? 0) + 1);
      }
    }
    const list = Array.from(counts.entries())
      .map(([blockId, count]) => ({
        blockId,
        def: getBlockDef(blockId),
        count,
        stacks: Math.floor(count / 64),
        rem: count % 64,
        shulkers: count / (64 * 27),
      }))
      .sort((a, b) => b.count - a.count);
    return list;
  }, [composite, scopeLayerId]);

  const totalCount = useMemo(
    () => rows.reduce((acc, r) => acc + r.count, 0),
    [rows]
  );

  if (!open) return null;

  const handleExport = async (ext: "csv" | "md") => {
    if (rows.length === 0) return;

    let content = "";
    if (ext === "csv") {
      // UTF-8 BOM for Excel Chinese compatibility
      const header = "方块名称,Minecraft ID,总数量,组数(64),余数,潜影盒(27组)\n";
      const body = rows
        .map(
          (r) =>
            `"${r.def.name}","${r.blockId}",${r.count},${r.stacks},${r.rem},${r.shulkers.toFixed(2)}`
        )
        .join("\n");
      content = "\uFEFF" + header + body;
    } else {
      const scopeName =
        scopeLayerId === "ALL"
          ? "全部可见图层"
          : layers.find((l) => l.id === scopeLayerId)?.name ?? "选定图层";
      const header = `# ${projectName} — 工程材料清单 (BOM)\n\n- 统计范围：${scopeName}\n- 总方块数：${totalCount}\n- 建筑包围盒：${
        composite.bounds
          ? `${composite.bounds.sizeX} × ${composite.bounds.sizeY} × ${composite.bounds.sizeZ}`
          : "0 × 0 × 0"
      }\n\n| 方块名称 | Minecraft ID | 数量 | 组数 (64) | 潜影盒 (27组) |\n| --- | --- | ---: | ---: | ---: |\n`;
      const body = rows
        .map(
          (r) =>
            `| ${r.def.name} | \`${r.blockId}\` | ${r.count} | ${r.stacks}组+${r.rem} | ${r.shulkers.toFixed(2)}盒 |`
        )
        .join("\n");
      content = header + body + "\n";
    }

    if (!isTauriRuntime()) {
      setStatusMessage("导出 BOM 文件需要在 Tauri 桌面客户端运行");
      return;
    }

    const path = await pickSaveBomDialog(projectName || "blueprint", ext);
    if (!path) return;
    try {
      await writeTextFile(path, content);
      setStatusMessage(`已导出 BOM 清单：${path}`);
    } catch (e) {
      setStatusMessage(`导出 BOM 失败：${String(e)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              工程材料统计表 (BOM — Bill of Materials)
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 flex-1 min-h-0 text-xs">
          {/* Scope Filter & Summary */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">统计范围:</span>
              <select
                value={scopeLayerId}
                onChange={(e) => setScopeLayerId(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none"
              >
                <option value="ALL">全部可见图层（合成结果）</option>
                {layers
                  .filter((l) => l.visible)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      仅图层：{l.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex items-center gap-3 font-mono text-sky-300">
              <span>种类: {rows.length}</span>
              <span>总数: {totalCount} 块</span>
              <span>
                约 {(totalCount / (64 * 27)).toFixed(2)} 潜影盒
              </span>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-y-auto rounded border border-slate-800 bg-slate-950/70">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-900 text-[11px] text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3">方块</th>
                  <th className="py-2 px-2">Minecraft ID</th>
                  <th className="py-2 px-2 text-right">总数</th>
                  <th className="py-2 px-2 text-right">组 (64)</th>
                  <th className="py-2 px-3 text-right">潜影盒</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-[11px]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      当前范围暂无方块
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const stem =
                      r.def.textures.side ?? r.def.textures.all ?? r.def.textures.top;
                    const tex = stem ? resourcePack.textures[stem] : undefined;
                    const pct = totalCount > 0 ? (r.count / totalCount) * 100 : 0;
                    return (
                      <tr key={r.blockId} className="hover:bg-slate-900/60">
                        <td className="py-1.5 px-3">
                          <div className="flex items-center gap-2">
                            {tex ? (
                              <img
                                src={tex}
                                alt={r.def.name}
                                className="w-5 h-5 rounded-xs pixelated object-cover object-top"
                              />
                            ) : (
                              <span
                                className="w-5 h-5 rounded-xs border border-white/15 shrink-0"
                                style={{ backgroundColor: r.def.color }}
                              />
                            )}
                            <div>
                              <div className="text-slate-200 font-medium">
                                {r.def.name}
                              </div>
                              <div className="w-24 h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                                <div
                                  className="h-full bg-sky-400"
                                  style={{ width: `${Math.max(2, pct)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10px] text-slate-400">
                          {r.blockId}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-sky-300 font-semibold">
                          {r.count}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-slate-300">
                          {r.stacks}组+{r.rem}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-slate-400">
                          {r.shulkers.toFixed(2)}盒
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleExport("csv")}
                disabled={rows.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/80 hover:bg-emerald-500 disabled:opacity-40 text-white rounded"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>导出 Excel (.csv)</span>
              </button>
              <button
                onClick={() => handleExport("md")}
                disabled={rows.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 border border-slate-700 rounded"
              >
                <FileText className="w-3.5 h-3.5 text-sky-400" />
                <span>导出 Markdown (.md)</span>
              </button>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="px-3 py-1.5 text-slate-400 hover:text-slate-200 rounded"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
