import React, { useMemo, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import { getBlockDef, normalizeBlockIdForDataVersion } from "../core/blocks";
import { parseBlockState } from "../core/blockStates";
import {
  ExportBlockEntry,
  ExportRegionInput,
  exportLitematicFile,
  exportMultiFormatFile,
  isTauriRuntime,
  pickExportBlueprintDialog,
} from "../core/tauriBridge";
import { CompositeWorld, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface ExportLitematicModalProps {
  composite: CompositeWorld;
}

type ExportFormat = "litematic" | "schem" | "nbt";

const MC_PROFILES = [
  { label: "Minecraft 26.3 (DataVersion 5023, Litematic v7)", mcVersion: "26.3", dataVersion: 5023, liteVer: 7 },
  { label: "Minecraft 1.21.4 (DataVersion 4189, Litematic v7)", mcVersion: "1.21.4", dataVersion: 4189, liteVer: 7 },
  { label: "Minecraft 1.21.1 (DataVersion 3955, Litematic v7)", mcVersion: "1.21.1", dataVersion: 3955, liteVer: 7 },
  { label: "Minecraft 1.20.4 (DataVersion 3700, Litematic v6)", mcVersion: "1.20.4", dataVersion: 3700, liteVer: 6 },
];

export const ExportLitematicModal: React.FC<ExportLitematicModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showExportModal);
  const setOpen = useEditorStore((s) => s.setShowExportModal);
  const projectName = useEditorStore((s) => s.projectName);
  const layers = useEditorStore((s) => s.layers);
  const mcVersion = useEditorStore((s) => s.mcVersion);
  const setMcTarget = useEditorStore((s) => s.setMcTarget);
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);

  const [format, setFormat] = useState<ExportFormat>("litematic");
  const [author, setAuthor] = useState("MC-BluePrint CAD");
  const [description, setDescription] = useState("由 MC-BluePrint CAD 工程制图台导出");
  const [splitByLayer, setSplitByLayer] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeProfile =
    MC_PROFILES.find((p) => p.mcVersion === mcVersion) ?? MC_PROFILES[0];

  const bomList = useMemo(() => {
    return Array.from(composite.blockCounts.entries()).sort((a, b) => b[1] - a[1]);
  }, [composite.blockCounts]);

  if (!open) return null;

  const handleExport = async () => {
    if (composite.totalBlocks === 0) {
      setError("当前没有可导出的方块，请先在基准面上绘制或载入示例工程。");
      return;
    }
    if (!isTauriRuntime()) {
      setError("导出本地蓝图文件需要在 Tauri 桌面客户端中运行。");
      return;
    }

    setError(null);
    const outPath = await pickExportBlueprintDialog(projectName || "blueprint", format);
    if (!outPath) return;

    setExporting(true);
    try {
      if (format === "litematic") {
        const regions: ExportRegionInput[] = [];
        if (splitByLayer) {
          const byLayer = new Map<string, ExportBlockEntry[]>();
          for (const [k, v] of composite.voxels.entries()) {
            const [x, y, z] = parseCoordKey(k);
            const parsed = parseBlockState(v.blockId);
            let arr = byLayer.get(v.layerId);
            if (!arr) {
              arr = [];
              byLayer.set(v.layerId, arr);
            }
            arr.push({
              x,
              y,
              z,
              block_id: normalizeBlockIdForDataVersion(parsed.blockId, activeProfile.dataVersion),
              properties: parsed.properties,
            });
          }
          for (const layer of layers) {
            const blocks = byLayer.get(layer.id);
            if (blocks && blocks.length > 0) {
              regions.push({ name: layer.name, blocks });
            }
          }
        } else {
          const blocks: ExportBlockEntry[] = [];
          for (const [k, v] of composite.voxels.entries()) {
            const [x, y, z] = parseCoordKey(k);
            const parsed = parseBlockState(v.blockId);
            blocks.push({
              x,
              y,
              z,
              block_id: normalizeBlockIdForDataVersion(parsed.blockId, activeProfile.dataVersion),
              properties: parsed.properties,
            });
          }
          regions.push({ name: projectName || "Main", blocks });
        }

        const res = await exportLitematicFile({
          output_path: outPath,
          name: projectName || "MC-BluePrint",
          author,
          description,
          mc_data_version: activeProfile.dataVersion,
          litematic_version: activeProfile.liteVer,
          regions,
        });

        setStatusMessage(
          `导出 .litematic 成功：${res.output_path}（${res.total_blocks} 方块，${res.region_count} 区域，尺寸 ${res.size.join("×")}）`
        );
      } else {
        const blocks: ExportBlockEntry[] = [];
        for (const [k, v] of composite.voxels.entries()) {
          const [x, y, z] = parseCoordKey(k);
          const parsed = parseBlockState(v.blockId);
          blocks.push({
            x,
            y,
            z,
            block_id: normalizeBlockIdForDataVersion(parsed.blockId, activeProfile.dataVersion),
            properties: parsed.properties,
          });
        }
        const res = await exportMultiFormatFile({
          output_path: outPath,
          format,
          name: projectName || "MC-BluePrint",
          author,
          mc_data_version: activeProfile.dataVersion,
          blocks,
        });
        setStatusMessage(
          `导出 .${res.format} 成功：${res.output_path}（${res.total_blocks} 方块，尺寸 ${res.size.join("×")}）`
        );
      }

      setOpen(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              导出 Minecraft 蓝图文件
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {error && (
            <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/40 text-rose-300">
              {error}
            </div>
          )}

          {/* Format Selector Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "litematic", title: ".litematic", desc: "Litematica 投影（支持分图层）" },
                { id: "schem", title: ".schem", desc: "WorldEdit / FAWE (Sponge v2)" },
                { id: "nbt", title: ".nbt", desc: "MC 原版结构方块格式" },
              ] as { id: ExportFormat; title: string; desc: string }[]
            ).map((fmt) => (
              <button
                key={fmt.id}
                onClick={() => setFormat(fmt.id)}
                className={`p-2 rounded border text-left transition ${
                  format === fmt.id
                    ? "bg-sky-500/20 border-sky-400 text-sky-100"
                    : "bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-600"
                }`}
              >
                <div className="font-mono font-semibold text-xs">{fmt.title}</div>
                <div className="text-[10px] opacity-80 mt-0.5">{fmt.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">作者 (Author)</label>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">目标游戏版本</label>
              <select
                value={activeProfile.mcVersion}
                onChange={(e) => {
                  const found = MC_PROFILES.find(
                    (p) => p.mcVersion === e.target.value
                  );
                  if (found) setMcTarget(found.mcVersion, found.dataVersion);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-400"
              >
                {MC_PROFILES.map((p) => (
                  <option key={p.mcVersion} value={p.mcVersion}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {format === "litematic" && (
            <>
              <div>
                <label className="block text-slate-400 mb-1">蓝图描述</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-400"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={splitByLayer}
                  onChange={(e) => setSplitByLayer(e.target.checked)}
                  className="accent-sky-400"
                />
                <div>
                  <div className="text-slate-200 font-medium">
                    按可见图层拆分为多 Sub-Region（仅限互不重叠的分栋建筑）
                  </div>
                  <div className="text-[10px] text-amber-300/90">
                    默认取消勾选合并为单 Region：避免多图层 3D 包围盒重叠时 Litematica 的空气方块互相覆盖导致缺块
                  </div>
                </div>
              </label>
            </>
          )}

          {/* Compact BOM Preview */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>材料统计预览</span>
              <span className="font-mono text-sky-300">
                总计 {composite.totalBlocks} 方块 · 尺寸{" "}
                {composite.bounds
                  ? `${composite.bounds.sizeX}×${composite.bounds.sizeY}×${composite.bounds.sizeZ}`
                  : "0×0×0"}
              </span>
            </div>
            <div className="max-h-32 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/70">
              {bomList.length === 0 ? (
                <div className="p-3 text-center text-slate-500">当前工程暂无方块</div>
              ) : (
                bomList.map(([bid, count]) => {
                  const stacks = Math.floor(count / 64);
                  const rem = count % 64;
                  return (
                    <div
                      key={bid}
                      className="px-3 py-1.5 flex items-center justify-between text-[11px]"
                    >
                      <span className="text-slate-200">{getBlockDef(bid).name}</span>
                      <span className="font-mono text-slate-300">
                        {count}（{stacks}组+{rem}）
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setOpen(false)}
              className="px-3 py-1.5 text-slate-400 hover:text-slate-200 rounded"
            >
              取消
            </button>
            <button
              onClick={handleExport}
              disabled={exporting || composite.totalBlocks === 0}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-medium rounded"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>选择路径并导出 .{format}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
