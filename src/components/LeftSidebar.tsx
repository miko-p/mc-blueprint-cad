import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Ghost,
  Layers,
  Lock,
  Plus,
  RotateCw,
  Scissors,
  SquareStack,
  Trash2,
  Unlock,
} from "lucide-react";
import { getAllBlocks } from "../core/blocks";
import { DatumAxis } from "../core/datum";
import { FeatureOperation, createDefaultFeature } from "../core/parametric";
import { BlendMode } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

export const LeftSidebar: React.FC = () => {
  const datums = useEditorStore((s) => s.datums);
  const activeDatumId = useEditorStore((s) => s.activeDatumId);
  const setActiveDatum = useEditorStore((s) => s.setActiveDatum);
  const addDatum = useEditorStore((s) => s.addDatum);
  const removeDatum = useEditorStore((s) => s.removeDatum);
  const nudgeActiveDatumOffset = useEditorStore((s) => s.nudgeActiveDatumOffset);
  const toggleDatumVisibility = useEditorStore((s) => s.toggleDatumVisibility);

  const layers = useEditorStore((s) => s.layers);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const layerVoxels = useEditorStore((s) => s.layerVoxels);
  const layerFeatures = useEditorStore((s) => s.layerFeatures);
  const selectedFeatureId = useEditorStore((s) => s.selectedFeatureId);
  const setActiveLayer = useEditorStore((s) => s.setActiveLayer);
  const addLayer = useEditorStore((s) => s.addLayer);
  const removeLayer = useEditorStore((s) => s.removeLayer);
  const moveLayer = useEditorStore((s) => s.moveLayer);
  const toggleLayerVisible = useEditorStore((s) => s.toggleLayerVisible);
  const toggleLayerLocked = useEditorStore((s) => s.toggleLayerLocked);
  const toggleLayerGhost = useEditorStore((s) => s.toggleLayerGhost);
  const setLayerBlendMode = useEditorStore((s) => s.setLayerBlendMode);
  const setLayerMaskTarget = useEditorStore((s) => s.setLayerMaskTarget);

  const setSelectedFeatureId = useEditorStore((s) => s.setSelectedFeatureId);
  const addParametricFeature = useEditorStore((s) => s.addParametricFeature);
  const toggleParametricFeature = useEditorStore((s) => s.toggleParametricFeature);
  const removeParametricFeature = useEditorStore((s) => s.removeParametricFeature);
  const moveParametricFeature = useEditorStore((s) => s.moveParametricFeature);
  const duplicateParametricFeature = useEditorStore(
    (s) => s.duplicateParametricFeature
  );
  const bakeLayerFeatures = useEditorStore((s) => s.bakeLayerFeatures);
  const rotateActiveLayerCW = useEditorStore((s) => s.rotateActiveLayerCW);
  const mirrorActiveLayer = useEditorStore((s) => s.mirrorActiveLayer);

  const [showAddDatum, setShowAddDatum] = useState(false);
  const [newDatumAxis, setNewDatumAxis] = useState<DatumAxis>("Y");
  const [newDatumOffset, setNewDatumOffset] = useState<number>(4);

  const activeDatum = datums.find((d) => d.id === activeDatumId) ?? datums[0];
  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const activeFeatures = activeLayer ? layerFeatures[activeLayer.id] ?? [] : [];

  const handleCreateDatum = () => {
    addDatum(newDatumAxis, Number(newDatumOffset) || 0);
    setShowAddDatum(false);
  };

  const handleQuickAddFeature = (op: FeatureOperation) => {
    if (!activeLayer) return;
    const state = useEditorStore.getState();
    const feat = createDefaultFeature(
      op === "extrude_cut" || op === "roof_curve" ? "rect" : "circle",
      activeDatum,
      state.getActiveBlockState(),
      op
    );
    addParametricFeature(activeLayer.id, feat);
  };

  const displayLayers = [...layers].reverse();

  return (
    <aside className="w-60 bg-[#0f172a] border-r border-slate-800 flex flex-col shrink-0 overflow-hidden">
      {/* ===== SolidWorks Datum Planes ===== */}
      <div className="flex flex-col border-b border-slate-800 max-h-[30%]">
        <div className="px-3 py-2 flex items-center justify-between bg-slate-900/60 border-b border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <SquareStack className="w-3.5 h-3.5" />
            <span>基准面 (Datum Planes)</span>
          </div>
          <button
            onClick={() => setShowAddDatum((v) => !v)}
            className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-sky-300"
            title="新建偏移基准面"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeDatum && (
          <div className="px-3 py-1.5 bg-[#111c33] border-b border-slate-800/70 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              当前偏移{" "}
              <strong className="text-sky-300 font-mono">
                {activeDatum.axis}={activeDatum.offset}
              </strong>
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => nudgeActiveDatumOffset(-1)}
                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center"
                title="基准面偏移 -1 ([)"
              >
                <ChevronDown className="w-3 h-3" />
                <span>-1</span>
              </button>
              <button
                onClick={() => nudgeActiveDatumOffset(1)}
                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center"
                title="基准面偏移 +1 (])"
              >
                <ChevronUp className="w-3 h-3" />
                <span>+1</span>
              </button>
            </div>
          </div>
        )}

        {showAddDatum && (
          <div className="p-2.5 bg-slate-900 border-b border-slate-800 space-y-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(["Y", "Z", "X"] as DatumAxis[]).map((ax) => (
                <button
                  key={ax}
                  onClick={() => setNewDatumAxis(ax)}
                  className={`flex-1 py-1 rounded border text-[11px] font-medium ${
                    newDatumAxis === ax
                      ? "bg-sky-500/25 border-sky-400 text-sky-200"
                      : "bg-slate-800/60 border-slate-700 text-slate-400"
                  }`}
                >
                  {ax === "Y" ? "Y 水平面" : ax === "Z" ? "Z 正立面" : "X 侧立面"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-400 shrink-0">偏移值:</label>
              <input
                type="number"
                value={newDatumOffset}
                onChange={(e) => setNewDatumOffset(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100"
              />
              <button
                onClick={handleCreateDatum}
                className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded shrink-0"
              >
                添加
              </button>
            </div>
          </div>
        )}

        <div className="overflow-y-auto p-1.5 space-y-1">
          {datums.map((d) => {
            const isActive = d.id === activeDatumId;
            return (
              <div
                key={d.id}
                onClick={() => setActiveDatum(d.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded text-xs cursor-pointer border transition ${
                  isActive
                    ? "bg-sky-500/20 border-sky-400/60 text-sky-100"
                    : "bg-slate-900/40 border-transparent hover:bg-slate-800/70 text-slate-300"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: d.color }}
                  />
                  <span className="truncate">{d.name}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleDatumVisibility(d.id);
                    }}
                    title="在 3D 中显示/隐藏此基准面网格"
                    className="p-1 text-slate-400 hover:text-sky-300"
                  >
                    {d.visible ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3 opacity-40" />
                    )}
                  </button>
                  {!d.isDefault && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeDatum(d.id);
                      }}
                      title="删除自定义基准面"
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ===== Photoshop Layer Stack ===== */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className="px-2.5 py-2 flex items-center justify-between bg-slate-900/60 border-b border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
            <Layers className="w-3.5 h-3.5" />
            <span>图层栈 (Layers)</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => addLayer(undefined, "overwrite", "unified")}
              className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 border border-sky-400/40 text-[10px] text-sky-200 flex items-center gap-0.5"
              title="新建统一设计图层（同时支持手绘体素与 SolidWorks 参数特征）"
            >
              <Plus className="w-3 h-3" />
              <span>新建图层</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
          {displayLayers.map((layer, revIdx) => {
            const isActive = layer.id === activeLayerId;
            const voxelCount = Object.keys(layerVoxels[layer.id] ?? {}).length;
            const featCount = (layerFeatures[layer.id] ?? []).length;
            const isTop = revIdx === 0;
            const isBottom = revIdx === displayLayers.length - 1;

            return (
              <div
                key={layer.id}
                onClick={() => setActiveLayer(layer.id)}
                className={`rounded p-2 border transition cursor-pointer ${
                  isActive
                    ? "bg-indigo-500/20 border-indigo-400/60"
                    : "bg-slate-900/50 border-slate-800/80 hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLayerVisible(layer.id);
                      }}
                      className={`p-0.5 rounded ${
                        layer.visible
                          ? "text-sky-300 hover:bg-slate-700"
                          : "text-slate-600 hover:bg-slate-800"
                      }`}
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span
                      className={`text-xs font-medium truncate ${
                        layer.visible
                          ? "text-slate-100"
                          : "text-slate-500 line-through"
                      }`}
                    >
                      {layer.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLayerGhost(layer.id);
                      }}
                      title="幽灵/X-Ray 半透明线框模式"
                      className={`p-0.5 rounded ${
                        layer.ghostXRay
                          ? "text-cyan-300 bg-cyan-500/20"
                          : "text-slate-500 hover:text-slate-200"
                      }`}
                    >
                      <Ghost className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLayerLocked(layer.id);
                      }}
                      title={layer.locked ? "解锁图层" : "锁定防误触"}
                      className={`p-0.5 rounded ${
                        layer.locked
                          ? "text-amber-400 bg-amber-500/15"
                          : "text-slate-500 hover:text-slate-200"
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Blend mode & reorder */}
                <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                  <select
                    value={layer.blendMode}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setLayerBlendMode(layer.id, e.target.value as BlendMode)
                    }
                    className="bg-slate-950/90 border border-slate-700/80 rounded px-1 py-0.5 text-[10px] text-slate-300 outline-none"
                  >
                    <option value="overwrite">覆盖 (Overwrite)</option>
                    <option value="fill_air">仅填空气 (Fill Air)</option>
                    <option value="subtract">布尔挖空 (Subtract)</option>
                    <option value="mask_replace">遮罩替换 (Mask)</option>
                  </select>

                  <div className="flex items-center gap-0.5 text-slate-400">
                    <span className="font-mono pr-1">
                      {featCount > 0 ? `${voxelCount}块·${featCount}特` : `${voxelCount}`}
                    </span>
                    <button
                      disabled={isTop}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLayer(layer.id, "up");
                      }}
                      className="p-0.5 hover:text-white disabled:opacity-25"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      disabled={isBottom}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLayer(layer.id, "down");
                      }}
                      className="p-0.5 hover:text-white disabled:opacity-25"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {layers.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeLayer(layer.id);
                        }}
                        className="p-0.5 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Mask Replace target block picker */}
                {layer.blendMode === "mask_replace" && (
                  <div
                    className="mt-1.5 flex items-center gap-1 text-[10px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-slate-400 shrink-0">仅替换:</span>
                    <select
                      value={layer.maskTargetBlock ?? ""}
                      onChange={(e) =>
                        setLayerMaskTarget(layer.id, e.target.value)
                      }
                      className="flex-1 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-[10px] text-slate-200 outline-none"
                    >
                      <option value="">任意已有方块</option>
                      {getAllBlocks().map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ===== Unified SolidWorks FeatureManager Tree ===== */}
        {activeLayer && (
          <div className="border-t border-violet-500/30 bg-[#13132b] p-2 max-h-48 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-semibold text-violet-300">
                <Cpu className="w-3.5 h-3.5" />
                <span>特征树 ({activeFeatures.length})</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleQuickAddFeature("extrude")}
                  className="px-1.5 py-0.5 rounded bg-violet-600/40 hover:bg-violet-600/70 text-[10px] text-violet-100"
                  title="新建参数化拉伸特征"
                >
                  +拉伸
                </button>
                <button
                  onClick={() => handleQuickAddFeature("extrude_cut")}
                  className="px-1.5 py-0.5 rounded bg-rose-600/35 hover:bg-rose-600/60 text-[10px] text-rose-100 flex items-center gap-0.5"
                  title="新建参数化拉伸切除特征"
                >
                  <Scissors className="w-2.5 h-2.5" />
                  <span>+切除</span>
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-1 flex-1">
              {activeFeatures.length === 0 ? (
                <div className="text-[10px] text-slate-400 text-center py-1.5">
                  可直接手绘体素，或从顶部 Ribbon 添加 SolidWorks 特征
                </div>
              ) : (
                activeFeatures.map((f, fIdx) => (
                  <div
                    key={f.id}
                    onClick={() => setSelectedFeatureId(f.id)}
                    className={`px-1.5 py-1 rounded text-[11px] flex items-center justify-between gap-1 border cursor-pointer ${
                      selectedFeatureId === f.id
                        ? "bg-violet-500/25 border-violet-400 text-violet-100"
                        : "bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/80"
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleParametricFeature(activeLayer.id, f.id);
                        }}
                        className="text-slate-400 hover:text-white shrink-0"
                      >
                        {f.enabled ? (
                          <Eye className="w-3 h-3 text-violet-300" />
                        ) : (
                          <EyeOff className="w-3 h-3 opacity-40" />
                        )}
                      </button>
                      <span
                        className={`text-[9px] px-1 rounded shrink-0 ${
                          f.operation.includes("cut")
                            ? "bg-rose-500/25 text-rose-200"
                            : f.operation === "roof_curve"
                            ? "bg-amber-500/25 text-amber-200"
                            : "bg-sky-500/25 text-sky-200"
                        }`}
                      >
                        {f.operation === "extrude_cut"
                          ? "切除"
                          : f.operation === "revolve_cut"
                          ? "旋切"
                          : f.operation === "revolve"
                          ? "旋转"
                          : f.operation === "loft"
                          ? "放样"
                          : f.operation === "sweep"
                          ? "扫描"
                          : f.operation === "roof_curve"
                          ? "屋顶"
                          : f.operation === "shell"
                          ? "抽壳"
                          : f.operation === "chamfer_fillet"
                          ? "倒角"
                          : f.operation === "mirror"
                          ? "对称"
                          : f.operation === "pattern"
                          ? "阵列"
                          : "拉伸"}
                      </span>
                      <span className="truncate">{f.name}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        disabled={fIdx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveParametricFeature(activeLayer.id, f.id, "up");
                        }}
                        title="上移特征"
                        className="text-slate-500 hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp className="w-2.5 h-2.5" />
                      </button>
                      <button
                        disabled={fIdx === activeFeatures.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveParametricFeature(activeLayer.id, f.id, "down");
                        }}
                        title="下移特征"
                        className="text-slate-500 hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown className="w-2.5 h-2.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateParametricFeature(activeLayer.id, f.id);
                        }}
                        title="复制特征"
                        className="text-slate-500 hover:text-sky-300"
                      >
                        <Copy className="w-2.5 h-2.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeParametricFeature(activeLayer.id, f.id);
                        }}
                        title="删除特征"
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {activeFeatures.length > 0 && (
              <button
                onClick={() => bakeLayerFeatures(activeLayer.id)}
                className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-amber-200"
                title="将本层所有特征烘培合并为体素方块，便于逐格精修"
              >
                烘培特征到体素 (Bake)
              </button>
            )}
          </div>
        )}

        {/* Quick Layer Geometry Transform Strip */}
        <div className="px-2.5 py-1.5 bg-slate-950/80 border-t border-slate-800">
          <div className="grid grid-cols-3 gap-1">
            <button
              onClick={rotateActiveLayerCW}
              className="flex items-center justify-center gap-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
              title="绕原点顺时针旋转 90°"
            >
              <RotateCw className="w-3 h-3 text-sky-400" />
              <span>旋90°</span>
            </button>
            <button
              onClick={() => mirrorActiveLayer("X")}
              className="flex items-center justify-center gap-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
              title="沿 X 轴左右镜像翻转"
            >
              <FlipHorizontal className="w-3 h-3 text-fuchsia-400" />
              <span>X镜像</span>
            </button>
            <button
              onClick={() => mirrorActiveLayer("Z")}
              className="flex items-center justify-center gap-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
              title="沿 Z 轴前后镜像翻转"
            >
              <FlipVertical className="w-3 h-3 text-fuchsia-400" />
              <span>Z镜像</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
