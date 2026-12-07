import React, { useEffect, useState } from "react";
import { CopyPlus, Orbit, Rows3, X } from "lucide-react";
import { CompositeWorld } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface ArrayModalProps {
  composite: CompositeWorld;
}

export const ArrayModal: React.FC<ArrayModalProps> = ({ composite }) => {
  const open = useEditorStore((s) => s.showArrayModal);
  const setOpen = useEditorStore((s) => s.setShowArrayModal);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const arrayDuplicateSelection = useEditorStore(
    (s) => s.arrayDuplicateSelection
  );

  const [mode, setMode] = useState<"linear" | "radial">("linear");
  const [linCount, setLinCount] = useState(3);
  const [stepX, setStepX] = useState(4);
  const [stepY, setStepY] = useState(0);
  const [stepZ, setStepZ] = useState(0);

  const [radCount, setRadCount] = useState(4);
  const [centerX, setCenterX] = useState(0);
  const [centerZ, setCenterZ] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);

  useEffect(() => {
    if (!open || !selectionBox) return;
    const sx = selectionBox.maxX - selectionBox.minX + 1;
    setStepX(sx);
    setStepY(0);
    setStepZ(0);
    if (composite.bounds) {
      setCenterX(Math.round((composite.bounds.minX + composite.bounds.maxX) / 2));
      setCenterZ(Math.round((composite.bounds.minZ + composite.bounds.maxZ) / 2));
    }
  }, [open, selectionBox, composite.bounds]);

  if (!open) return null;

  const handleApply = () => {
    if (!selectionBox) return;
    if (mode === "linear") {
      arrayDuplicateSelection(composite, {
        mode: "linear",
        count: linCount,
        stepX,
        stepY,
        stepZ,
      });
    } else {
      arrayDuplicateSelection(composite, {
        mode: "radial",
        count: radCount,
        centerX,
        centerZ,
        autoRotate,
      });
    }
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CopyPlus className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              3D 选区阵列复制器（线性 / 360° 环形）
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setMode("linear")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded border transition ${
                mode === "linear"
                  ? "bg-indigo-500/20 border-indigo-400 text-indigo-200 font-semibold"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>线性等距阵列 (柱廊/拱窗)</span>
            </button>
            <button
              onClick={() => setMode("radial")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded border transition ${
                mode === "radial"
                  ? "bg-indigo-500/20 border-indigo-400 text-indigo-200 font-semibold"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>360° 环形阵列 (塔楼/圆厅)</span>
            </button>
          </div>

          {mode === "linear" ? (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">额外复制份数 (1~40)</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={linCount}
                  onChange={(e) => setLinCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-right font-mono text-slate-100"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-rose-300 block mb-1">X 步距 (格)</label>
                  <input
                    type="number"
                    value={stepX}
                    onChange={(e) => setStepX(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-emerald-300 block mb-1">Y 步距 (格)</label>
                  <input
                    type="number"
                    value={stepY}
                    onChange={(e) => setStepY(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-sky-300 block mb-1">Z 步距 (格)</label>
                  <input
                    type="number"
                    value={stepZ}
                    onChange={(e) => setStepZ(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100"
                  />
                </div>
              </div>
              {selectionBox && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
                  <span className="text-slate-500">快捷填入步距：</span>
                  <button
                    onClick={() => {
                      setStepX(selectionBox.maxX - selectionBox.minX + 1);
                      setStepY(0);
                      setStepZ(0);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    沿 +X 紧贴
                  </button>
                  <button
                    onClick={() => {
                      setStepX(0);
                      setStepY(0);
                      setStepZ(selectionBox.maxZ - selectionBox.minZ + 1);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    沿 +Z 紧贴
                  </button>
                  <button
                    onClick={() => {
                      setStepX(0);
                      setStepY(selectionBox.maxY - selectionBox.minY + 1);
                      setStepZ(0);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    沿 +Y 叠层
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">圆周总份数（含原选区，2~32）</span>
                <input
                  type="number"
                  min={2}
                  max={32}
                  value={radCount}
                  onChange={(e) => setRadCount(Math.max(2, Math.min(32, Number(e.target.value) || 4)))}
                  className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-right font-mono text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-rose-300 block mb-1">旋转中心 X</label>
                  <input
                    type="number"
                    value={centerX}
                    onChange={(e) => setCenterX(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-sky-300 block mb-1">旋转中心 Z</label>
                  <input
                    type="number"
                    value={centerZ}
                    onChange={(e) => setCenterZ(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRotate}
                  onChange={(e) => setAutoRotate(e.target.checked)}
                  className="accent-indigo-400"
                />
                <span>自动旋转楼梯 / 门 / 原木朝向（90° 象限精确映射）</span>
              </label>
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-end gap-2">
          <button
            onClick={() => setOpen(false)}
            className="px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            取消
          </button>
          <button
            onClick={handleApply}
            disabled={!selectionBox}
            className="px-4 py-1.5 text-xs font-medium rounded bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition"
          >
            生成阵列（可 Ctrl+Z 撤回）
          </button>
        </div>
      </div>
    </div>
  );
};
