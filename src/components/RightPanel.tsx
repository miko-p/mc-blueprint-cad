import React, { useMemo, useState } from "react";
import {
  Boxes,
  Circle,
  ClipboardPaste,
  Compass,
  Copy,
  Cpu,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Minus,
  MousePointerSquareDashed,
  Pencil,
  Pipette,
  Plus,
  RotateCw,
  Scissors,
  Search,
  Sparkles,
  Square,
  SquareDashed,
  Star,
  Trash2,
} from "lucide-react";
import {
  BLOCK_CATEGORIES,
  getAllBlocks,
  getBlockDef,
} from "../core/blocks";
import { AxisDir, FacingDir, HalfType, SlabType } from "../core/blockStates";
import { DatumAxis } from "../core/datum";
import { ArrayMode, FeatureOperation, FeatureShape } from "../core/parametric";
import {
  isTauriRuntime,
  loadReferenceImage,
  loadResourcePack,
  pickReferenceImageDialog,
} from "../core/tauriBridge";
import { CompositeWorld } from "../core/voxelEngine";
import { CadTool, useEditorStore } from "../store/editorStore";

interface RightPanelProps {
  composite: CompositeWorld;
}

export const RightPanel: React.FC<RightPanelProps> = ({ composite }) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const viewLayout = useEditorStore((s) => s.viewLayout);
  const selectedBlockId = useEditorStore((s) => s.selectedBlockId);
  const setSelectedBlockId = useEditorStore((s) => s.setSelectedBlockId);
  const blockProps = useEditorStore((s) => s.blockProps);
  const updateBlockProps = useEditorStore((s) => s.updateBlockProps);
  const rotateSelectedBlockOrientation = useEditorStore(
    (s) => s.rotateSelectedBlockOrientation
  );
  const toolOptions = useEditorStore((s) => s.toolOptions);
  const updateToolOptions = useEditorStore((s) => s.updateToolOptions);
  const clearActiveDatumSlice = useEditorStore((s) => s.clearActiveDatumSlice);
  const resourcePack = useEditorStore((s) => s.resourcePack);

  const layers = useEditorStore((s) => s.layers);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const layerFeatures = useEditorStore((s) => s.layerFeatures);
  const selectedFeatureId = useEditorStore((s) => s.selectedFeatureId);
  const updateParametricFeature = useEditorStore(
    (s) => s.updateParametricFeature
  );
  const activeDatumId = useEditorStore((s) => s.activeDatumId);
  const datums = useEditorStore((s) => s.datums);
  const prefabs = useEditorStore((s) => s.prefabs);
  const selectedPrefabId = useEditorStore((s) => s.selectedPrefabId);
  const prefabRotation = useEditorStore((s) => s.prefabRotation);
  const selectPrefabForStamp = useEditorStore((s) => s.selectPrefabForStamp);
  const rotatePrefabStamp = useEditorStore((s) => s.rotatePrefabStamp);
  const saveActiveLayerAsPrefab = useEditorStore((s) => s.saveActiveLayerAsPrefab);
  const removePrefab = useEditorStore((s) => s.removePrefab);
  const referenceImages = useEditorStore((s) => s.referenceImages);
  const addReferenceImage = useEditorStore((s) => s.addReferenceImage);
  const updateReferenceImage = useEditorStore((s) => s.updateReferenceImage);
  const removeReferenceImage = useEditorStore((s) => s.removeReferenceImage);
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);
  const applyLoadedResourcePack = useEditorStore(
    (s) => s.applyLoadedResourcePack
  );
  const catalogRevision = useEditorStore((s) => s.catalogRevision);
  const favoriteBlockIds = useEditorStore((s) => s.favoriteBlockIds);
  const toggleFavoriteBlock = useEditorStore((s) => s.toggleFavoriteBlock);

  const selectionBox = useEditorStore((s) => s.selectionBox);
  const setSelectionBox = useEditorStore((s) => s.setSelectionBox);
  const clipboard = useEditorStore((s) => s.clipboard);
  const clipboardRotation = useEditorStore((s) => s.clipboardRotation);
  const clipboardMirrorX = useEditorStore((s) => s.clipboardMirrorX);
  const clipboardMirrorZ = useEditorStore((s) => s.clipboardMirrorZ);
  const copySelection = useEditorStore((s) => s.copySelection);
  const cutSelection = useEditorStore((s) => s.cutSelection);
  const deleteSelection = useEditorStore((s) => s.deleteSelection);
  const beginPasteMode = useEditorStore((s) => s.beginPasteMode);
  const rotateClipboardCW = useEditorStore((s) => s.rotateClipboardCW);
  const toggleClipboardMirrorX = useEditorStore((s) => s.toggleClipboardMirrorX);
  const toggleClipboardMirrorZ = useEditorStore((s) => s.toggleClipboardMirrorZ);

  const [rightTab, setRightTab] = useState<"blocks" | "prefabs" | "refs">("blocks");
  const [show2DOptions, setShow2DOptions] = useState(false);
  const [newPrefabName, setNewPrefabName] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("全部");
  const [visibleLimit, setVisibleLimit] = useState<number>(160);
  const [unlockingJar, setUnlockingJar] = useState(false);

  const handleUnlockAllJarBlocks = async () => {
    if (!resourcePack.sourcePath) {
      setStatusMessage("请先点击顶部「材质包」加载本机 MC 客户端 .jar 文件");
      return;
    }
    setUnlockingJar(true);
    try {
      const fullPack = await loadResourcePack(resourcePack.sourcePath, []);
      applyLoadedResourcePack(fullPack);
    } catch (e) {
      setStatusMessage(`扫描全量原版方块失败：${String(e)}`);
    } finally {
      setUnlockingJar(false);
    }
  };

  const handleImportRefImage = async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("导入本地参考图片需要在 Tauri 桌面客户端运行");
      return;
    }
    const path = await pickReferenceImageDialog();
    if (!path) return;
    try {
      const loaded = await loadReferenceImage(path);
      addReferenceImage({
        name: loaded.name,
        datumId: activeDatumId,
        dataUrl: loaded.data_url,
        visible: true,
        opacity: 0.45,
        offsetU: 0,
        offsetV: 0,
        widthBlocks: 24,
        heightBlocks: 24,
      });
    } catch (e) {
      setStatusMessage(`导入参考图失败：${String(e)}`);
    }
  };

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const selectedFeature =
    activeLayer?.kind === "parametric" && selectedFeatureId
      ? (layerFeatures[activeLayer.id] ?? []).find(
          (f) => f.id === selectedFeatureId
        ) ?? null
      : null;

  const allBlocks = useMemo(() => {
    void catalogRevision;
    return getAllBlocks();
  }, [catalogRevision]);

  const favSet = useMemo(() => new Set(favoriteBlockIds), [favoriteBlockIds]);

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBlocks.filter((b) => {
      if (selectedCategory === "⭐收藏") {
        if (!favSet.has(b.id)) return false;
      } else if (selectedCategory !== "全部" && b.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        (b.enName?.toLowerCase().includes(q) ?? false) ||
        b.id.toLowerCase().includes(q)
      );
    });
  }, [allBlocks, search, selectedCategory, favSet]);

  const displayedBlocks = useMemo(
    () => filteredBlocks.slice(0, visibleLimit),
    [filteredBlocks, visibleLimit]
  );

  const tools: {
    id: CadTool;
    label: string;
    keyHint: string;
    danger?: boolean;
    accent?: "amber" | "violet";
    icon: React.ReactNode;
  }[] = [
    { id: "brush", label: "画笔", keyHint: "B", icon: <Pencil className="w-3.5 h-3.5" /> },
    { id: "line", label: "直线", keyHint: "L", icon: <Minus className="w-3.5 h-3.5 -rotate-45" /> },
    { id: "rect", label: "矩形", keyHint: "R", icon: <Square className="w-3.5 h-3.5" /> },
    { id: "circle", label: "圆", keyHint: "C", icon: <Circle className="w-3.5 h-3.5" /> },
    { id: "select", label: "框选", keyHint: "M", accent: "amber", icon: <MousePointerSquareDashed className="w-3.5 h-3.5" /> },
    { id: "eyedropper", label: "吸管", keyHint: "I", icon: <Pipette className="w-3.5 h-3.5" /> },
    { id: "eraser", label: "橡皮", keyHint: "E", danger: true, icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: "box_erase", label: "框选删", keyHint: "X", danger: true, icon: <SquareDashed className="w-3.5 h-3.5" /> },
    { id: "paste", label: "粘贴", keyHint: "Ctrl+V", accent: "violet", icon: <ClipboardPaste className="w-3.5 h-3.5" /> },
  ];

  const activeDef = getBlockDef(selectedBlockId);
  const hasBlockStateControls =
    activeDef.shape === "stairs" ||
    activeDef.shape === "slab" ||
    activeDef.shape === "pillar" ||
    activeDef.shape === "lantern" ||
    activeDef.shape === "trapdoor" ||
    activeDef.shape === "door" ||
    activeDef.shape === "fence_gate" ||
    activeDef.shape === "button" ||
    activeDef.id === "minecraft:chain";

  return (
    <aside className="w-68 bg-[#0f172a] border-l border-slate-800 flex flex-col shrink-0 overflow-hidden">
      {/* ===== Parametric Feature Inspector (when a SolidWorks Feature is selected) ===== */}
      {selectedFeature && activeLayer ? (
        <div className="p-2.5 border-b border-violet-500/40 bg-[#14132d] space-y-2 text-xs max-h-[54%] overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 font-semibold text-violet-300">
              <Cpu className="w-3.5 h-3.5" />
              <span>参数化特征编辑器</span>
            </span>
            <button
              onClick={() =>
                updateParametricFeature(activeLayer.id, selectedFeature.id, {
                  blockState: useEditorStore.getState().getActiveBlockState(),
                })
              }
              className="px-1.5 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 border border-sky-400/40 text-[10px] text-sky-200"
            >
              套用当前方块
            </button>
          </div>

          <input
            value={selectedFeature.name}
            onChange={(e) =>
              updateParametricFeature(activeLayer.id, selectedFeature.id, {
                name: e.target.value,
              })
            }
            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-400"
          />

          {/* Operation & Shape */}
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={selectedFeature.operation}
              onChange={(e) =>
                updateParametricFeature(activeLayer.id, selectedFeature.id, {
                  operation: e.target.value as FeatureOperation,
                })
              }
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px]"
            >
              <option value="extrude">拉伸凸台 (Extrude)</option>
              <option value="extrude_cut">拉伸切除 (Cut)</option>
            </select>
            <select
              value={selectedFeature.shape}
              onChange={(e) =>
                updateParametricFeature(activeLayer.id, selectedFeature.id, {
                  shape: e.target.value as FeatureShape,
                })
              }
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px]"
            >
              <option value="rect">矩形轮廓</option>
              <option value="circle">圆形轮廓</option>
              <option value="line">直线轮廓</option>
            </select>
          </div>

          {/* Datum Axis & Offset + Extrude Height */}
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div>
              <label className="text-[10px] text-slate-400">基准轴</label>
              <select
                value={selectedFeature.datumAxis}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    datumAxis: e.target.value as DatumAxis,
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5"
              >
                <option value="Y">Y 水平</option>
                <option value="Z">Z 正面</option>
                <option value="X">X 侧面</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400">面偏移</label>
              <input
                type="number"
                value={selectedFeature.datumOffset}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    datumOffset: Number(e.target.value),
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">拉伸高度</label>
              <input
                type="number"
                value={selectedFeature.extrudeHeight}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    extrudeHeight: Number(e.target.value) || 1,
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono text-sky-300"
              />
            </div>
          </div>

          {/* Shape Parameters */}
          {selectedFeature.shape === "circle" ? (
            <div className="space-y-1.5 bg-slate-950/60 p-2 rounded border border-slate-800">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">圆半径 Radius</span>
                <span className="font-mono text-violet-300 font-semibold">
                  {selectedFeature.radius} 格
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={24}
                value={selectedFeature.radius}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    radius: Number(e.target.value),
                  })
                }
                className="w-full accent-violet-400"
              />
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">中心U</span>
                  <input
                    type="number"
                    value={selectedFeature.cu}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        cu: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">中心V</span>
                  <input
                    type="number"
                    value={selectedFeature.cv}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        cv: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1 bg-slate-950/60 p-1.5 rounded border border-slate-800 text-[10px]">
              {(["u0", "v0", "u1", "v1"] as const).map((field) => (
                <label key={field}>
                  <span className="text-slate-400 block uppercase">{field}</span>
                  <input
                    type="number"
                    value={selectedFeature[field]}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        [field]: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedFeature.filled}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    filled: e.target.checked,
                  })
                }
                className="accent-violet-400"
              />
              <span className="text-slate-300">实心填充</span>
            </label>
            <span className="text-[10px] text-slate-400 truncate">
              材质: {getBlockDef(selectedFeature.blockState).name}
            </span>
          </div>

          {/* SolidWorks Linear / Circular Array */}
          <div className="bg-slate-950/70 p-2 rounded border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-violet-300 font-medium">阵列模式 (Array)</span>
              <select
                value={selectedFeature.arrayMode}
                onChange={(e) =>
                  updateParametricFeature(activeLayer.id, selectedFeature.id, {
                    arrayMode: e.target.value as ArrayMode,
                  })
                }
                className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px]"
              >
                <option value="none">无阵列</option>
                <option value="linear">线性阵列</option>
                <option value="circular">环形阵列</option>
              </select>
            </div>

            {selectedFeature.arrayMode === "linear" && (
              <div className="grid grid-cols-4 gap-1 text-[10px]">
                <label>
                  <span className="text-slate-400 block">数量</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={selectedFeature.linearCount}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        linearCount: Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-400 block">步距U</span>
                  <input
                    type="number"
                    value={selectedFeature.linearStepU}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        linearStepU: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-400 block">步距V</span>
                  <input
                    type="number"
                    value={selectedFeature.linearStepV}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        linearStepV: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-400 block">层距</span>
                  <input
                    type="number"
                    value={selectedFeature.linearStepDepth}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        linearStepDepth: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
              </div>
            )}

            {selectedFeature.arrayMode === "circular" && (
              <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                <label>
                  <span className="text-slate-400 block">份数 (360°)</span>
                  <input
                    type="number"
                    min={2}
                    max={36}
                    value={selectedFeature.circularCount}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        circularCount: Math.max(2, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono text-violet-300"
                  />
                </label>
                <label>
                  <span className="text-slate-400 block">中心U</span>
                  <input
                    type="number"
                    value={selectedFeature.circularCenterU}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        circularCenterU: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-400 block">中心V</span>
                  <input
                    type="number"
                    value={selectedFeature.circularCenterV}
                    onChange={(e) =>
                      updateParametricFeature(activeLayer.id, selectedFeature.id, {
                        circularCenterV: Number(e.target.value),
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1 py-0.5 font-mono"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      ) : viewLayout !== "3d" ? (
        /* ===== Compact 2D CAD Tools (Auto-hidden in pure 3D mode!) ===== */
        <div className="px-2.5 py-2 border-b border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-400">
              2D 草图工具
            </span>
            <button
              onClick={() => setShow2DOptions((v) => !v)}
              className={`px-1.5 py-0.5 rounded text-[10px] border transition ${
                show2DOptions
                  ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
              title="展开/收起拉伸高度、实心/空心、2D镜像与洋葱皮设置"
            >
              拉伸{toolOptions.extrudeHeight > 0 ? `+${toolOptions.extrudeHeight}` : toolOptions.extrudeHeight}·{toolOptions.filled ? "实心" : "空心"} {show2DOptions ? "▴" : "▾"}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {tools.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  if (t.id === "paste") beginPasteMode();
                  else setActiveTool(t.id);
                }}
                className={`flex flex-col items-center justify-center py-1 rounded text-[10px] border transition ${
                  activeTool === t.id
                    ? t.danger
                      ? "bg-rose-500/25 border-rose-400 text-rose-200 font-medium"
                      : t.accent === "amber"
                      ? "bg-amber-500/25 border-amber-400 text-amber-200 font-medium"
                      : t.accent === "violet"
                      ? "bg-violet-500/25 border-violet-400 text-violet-200 font-medium"
                      : "bg-sky-500/25 border-sky-400 text-sky-200 font-medium"
                    : t.danger
                    ? "bg-slate-900/70 border-slate-800 text-rose-300/90 hover:bg-rose-950/50 hover:border-rose-500/40"
                    : "bg-slate-900/70 border-slate-800 text-slate-300 hover:bg-slate-800"
                }`}
                title={`${t.label} (${t.keyHint})`}
              >
                {t.icon}
                <span className="mt-0.5 leading-none">{t.label}</span>
              </button>
            ))}
          </div>

          {/* Selection & Clipboard Action Bar (only visible during 2D select/paste) */}
          {(activeTool === "select" || activeTool === "paste") && (
            <div className="p-1.5 rounded bg-slate-900/90 border border-amber-500/35 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-amber-300 font-medium">
                  {activeTool === "paste" && clipboard
                    ? `粘贴预览 (${clipboard.voxels.length}块)`
                    : selectionBox
                    ? `选区 ${selectionBox.maxX - selectionBox.minX + 1}×${selectionBox.maxY - selectionBox.minY + 1}×${selectionBox.maxZ - selectionBox.minZ + 1}`
                    : "在 2D 视口拖拽框选"}
                </span>
                {selectionBox && (
                  <button
                    onClick={() => setSelectionBox(null)}
                    className="text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    清除
                  </button>
                )}
              </div>

              {activeTool === "paste" && clipboard ? (
                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={rotateClipboardCW}
                    className="py-1 rounded bg-violet-500/25 border border-violet-400/50 text-violet-200 text-[10px]"
                  >
                    旋转 {clipboardRotation * 90}°
                  </button>
                  <button
                    onClick={toggleClipboardMirrorX}
                    className={`py-1 rounded border text-[10px] ${
                      clipboardMirrorX
                        ? "bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200"
                        : "bg-slate-800 border-slate-700 text-slate-300"
                    }`}
                  >
                    X镜像
                  </button>
                  <button
                    onClick={toggleClipboardMirrorZ}
                    className={`py-1 rounded border text-[10px] ${
                      clipboardMirrorZ
                        ? "bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200"
                        : "bg-slate-800 border-slate-700 text-slate-300"
                    }`}
                  >
                    Z镜像
                  </button>
                </div>
              ) : (
                <>
                  <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer">
                    <span>选满建筑全高度 (Full Depth)</span>
                    <input
                      type="checkbox"
                      checked={toolOptions.selectFullDepth}
                      onChange={(e) =>
                        updateToolOptions({ selectFullDepth: e.target.checked })
                      }
                      className="accent-amber-400"
                    />
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      onClick={() => copySelection(composite)}
                      disabled={!selectionBox}
                      className="flex items-center justify-center gap-0.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-[10px] text-sky-200"
                      title="复制选区 (Ctrl+C)"
                    >
                      <Copy className="w-2.5 h-2.5" />
                      <span>复制</span>
                    </button>
                    <button
                      onClick={() => cutSelection(composite)}
                      disabled={!selectionBox}
                      className="flex items-center justify-center gap-0.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-[10px] text-amber-200"
                      title="剪切选区 (Ctrl+X)"
                    >
                      <Scissors className="w-2.5 h-2.5" />
                      <span>剪切</span>
                    </button>
                    <button
                      onClick={beginPasteMode}
                      disabled={!clipboard}
                      className="flex items-center justify-center gap-0.5 py-1 rounded bg-violet-600/35 hover:bg-violet-600/60 disabled:opacity-35 text-[10px] text-violet-100"
                      title="进入粘贴模式 (Ctrl+V)"
                    >
                      <ClipboardPaste className="w-2.5 h-2.5" />
                      <span>粘贴</span>
                    </button>
                    <button
                      onClick={deleteSelection}
                      disabled={!selectionBox}
                      className="flex items-center justify-center gap-0.5 py-1 rounded bg-rose-900/50 hover:bg-rose-800/60 disabled:opacity-35 text-[10px] text-rose-200"
                      title="删除选区 (Delete)"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                      <span>删除</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Collapsible 2D Sketch Options Drawer */}
          {show2DOptions && (
            <div className="pt-1 space-y-2 text-xs">
              <div className="bg-slate-900/70 border border-slate-800 rounded p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-300 font-medium">
                    基准面拉伸 (Extrude)
                  </span>
                  <span className="font-mono text-sky-300 font-semibold">
                    {toolOptions.extrudeHeight > 0
                      ? `+${toolOptions.extrudeHeight}`
                      : toolOptions.extrudeHeight}{" "}
                    格
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={-16}
                    max={24}
                    value={toolOptions.extrudeHeight}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateToolOptions({ extrudeHeight: v === 0 ? 1 : v });
                    }}
                    className="flex-1 accent-sky-400"
                  />
                  <div className="flex gap-1">
                    {[1, 4, 6].map((h) => (
                      <button
                        key={h}
                        onClick={() => updateToolOptions({ extrudeHeight: h })}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          toolOptions.extrudeHeight === h
                            ? "bg-sky-500 text-white"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => updateToolOptions({ filled: !toolOptions.filled })}
                  className={`py-1 px-2 rounded border text-[11px] ${
                    toolOptions.filled
                      ? "bg-sky-500/20 border-sky-400/60 text-sky-200"
                      : "bg-slate-900/60 border-slate-800 text-slate-400"
                  }`}
                >
                  {toolOptions.filled ? "实心填充" : "空心轮廓"}
                </button>

                <button
                  onClick={() =>
                    updateToolOptions({ evenCenter: !toolOptions.evenCenter })
                  }
                  className={`py-1 px-2 rounded border text-[11px] ${
                    toolOptions.evenCenter
                      ? "bg-sky-500/20 border-sky-400/60 text-sky-200"
                      : "bg-slate-900/60 border-slate-800 text-slate-400"
                  }`}
                >
                  {toolOptions.evenCenter ? "圆心: 2×2" : "圆心: 1×1"}
                </button>

                <button
                  onClick={() =>
                    updateToolOptions({ mirrorU: !toolOptions.mirrorU })
                  }
                  className={`flex items-center justify-center gap-1 py-1 px-2 rounded border text-[11px] ${
                    toolOptions.mirrorU
                      ? "bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200"
                      : "bg-slate-900/60 border-slate-800 text-slate-400"
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" />
                  <span>水平镜像</span>
                </button>

                <button
                  onClick={() =>
                    updateToolOptions({ mirrorV: !toolOptions.mirrorV })
                  }
                  className={`flex items-center justify-center gap-1 py-1 px-2 rounded border text-[11px] ${
                    toolOptions.mirrorV
                      ? "bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200"
                      : "bg-slate-900/60 border-slate-800 text-slate-400"
                  }`}
                >
                  <FlipVertical2 className="w-3 h-3" />
                  <span>垂直镜像</span>
                </button>
              </div>

              <label className="flex items-center justify-between px-1 text-[11px] text-slate-400 cursor-pointer">
                <span>穿透删除所有可见图层</span>
                <input
                  type="checkbox"
                  checked={toolOptions.eraseAllVisibleLayers}
                  onChange={(e) =>
                    updateToolOptions({ eraseAllVisibleLayers: e.target.checked })
                  }
                  className="accent-rose-400"
                />
              </label>

              <label className="flex items-center justify-between px-1 text-[11px] text-slate-400 cursor-pointer">
                <span>相邻层洋葱皮参考</span>
                <input
                  type="checkbox"
                  checked={toolOptions.onionSkin}
                  onChange={(e) =>
                    updateToolOptions({ onionSkin: e.target.checked })
                  }
                  className="accent-sky-400"
                />
              </label>

              <button
                onClick={clearActiveDatumSlice}
                title="清空当前基准面上的方块（支持 Ctrl+Z 撤回）"
                className="w-full flex items-center justify-center gap-1 py-1 rounded text-[11px] border bg-slate-900/70 border-slate-800 text-rose-300/90 hover:bg-rose-950/50 hover:border-rose-500/40 transition"
              >
                <Trash2 className="w-3 h-3" />
                <span>清空当前基准面</span>
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* ===== BlockState Orientation Bar (Stairs / Slabs / Logs) ===== */}
      {hasBlockStateControls && (
        <div className="px-2.5 py-2 bg-[#101c34] border-b border-slate-800 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-amber-300 font-medium">
              <Compass className="w-3.5 h-3.5" />
              <span>方块状态 (BlockState)</span>
            </span>
            <button
              onClick={rotateSelectedBlockOrientation}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300"
              title="按 Tab 快速旋转朝向"
            >
              <RotateCw className="w-3 h-3" />
              <span>旋转 (Tab)</span>
            </button>
          </div>

          {activeDef.shape === "stairs" && (
            <div className="space-y-1">
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ["north", "北 N"],
                    ["east", "东 E"],
                    ["south", "南 S"],
                    ["west", "西 W"],
                  ] as [FacingDir, string][]
                ).map(([dir, lbl]) => (
                  <button
                    key={dir}
                    onClick={() => updateBlockProps({ facing: dir })}
                    className={`py-0.5 rounded text-[10px] border ${
                      blockProps.facing === dir
                        ? "bg-amber-500/25 border-amber-400 text-amber-200"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ["bottom", "正放 (Bottom)"],
                    ["top", "倒置 (Top)"],
                  ] as [HalfType, string][]
                ).map(([h, lbl]) => (
                  <button
                    key={h}
                    onClick={() => updateBlockProps({ half: h })}
                    className={`py-0.5 rounded text-[10px] border ${
                      blockProps.half === h
                        ? "bg-sky-500/25 border-sky-400 text-sky-200"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeDef.shape === "slab" && (
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["bottom", "下半砖"],
                  ["top", "上半砖"],
                  ["double", "双层整块"],
                ] as [SlabType, string][]
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  onClick={() => updateBlockProps({ slabType: st })}
                  className={`py-0.5 rounded text-[10px] border ${
                    blockProps.slabType === st
                      ? "bg-amber-500/25 border-amber-400 text-amber-200"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {(activeDef.shape === "pillar" || activeDef.id === "minecraft:chain") && (
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["y", "竖直 Y"],
                  ["x", "东西 X"],
                  ["z", "南北 Z"],
                ] as [AxisDir, string][]
              ).map(([ax, lbl]) => (
                <button
                  key={ax}
                  onClick={() => updateBlockProps({ axis: ax })}
                  className={`py-0.5 rounded text-[10px] border ${
                    blockProps.axis === ax
                      ? "bg-amber-500/25 border-amber-400 text-amber-200"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {activeDef.shape === "lantern" && (
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => updateBlockProps({ hanging: false })}
                className={`py-0.5 rounded text-[10px] border ${
                  !blockProps.hanging
                    ? "bg-amber-500/25 border-amber-400 text-amber-200"
                    : "bg-slate-900 border-slate-800 text-slate-400"
                }`}
              >
                落地放置
              </button>
              <button
                onClick={() => updateBlockProps({ hanging: true })}
                className={`py-0.5 rounded text-[10px] border ${
                  blockProps.hanging
                    ? "bg-amber-500/25 border-amber-400 text-amber-200"
                    : "bg-slate-900 border-slate-800 text-slate-400"
                }`}
              >
                顶面悬挂 (Hanging)
              </button>
            </div>
          )}

          {activeDef.shape === "trapdoor" && (
            <div className="space-y-1">
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ["north", "北 N"],
                    ["east", "东 E"],
                    ["south", "南 S"],
                    ["west", "西 W"],
                  ] as [FacingDir, string][]
                ).map(([dir, lbl]) => (
                  <button
                    key={dir}
                    onClick={() => updateBlockProps({ facing: dir })}
                    className={`py-0.5 rounded text-[10px] border ${
                      blockProps.facing === dir
                        ? "bg-amber-500/25 border-amber-400 text-amber-200"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  onClick={() => updateBlockProps({ open: !blockProps.open })}
                  className={`py-0.5 rounded text-[10px] border ${
                    blockProps.open
                      ? "bg-sky-500/25 border-sky-400 text-sky-200"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {blockProps.open ? "竖立打开 (Open)" : "平铺闭合 (Closed)"}
                </button>
                <button
                  onClick={() =>
                    updateBlockProps({
                      half: blockProps.half === "bottom" ? "top" : "bottom",
                    })
                  }
                  className="py-0.5 rounded text-[10px] border bg-slate-900 border-slate-800 text-slate-300"
                >
                  {blockProps.half === "top" ? "靠上 (Top)" : "靠下 (Bottom)"}
                </button>
              </div>
            </div>
          )}

          {(activeDef.shape === "door" ||
            activeDef.shape === "fence_gate" ||
            activeDef.shape === "button") && (
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ["north", "北 N"],
                  ["east", "东 E"],
                  ["south", "南 S"],
                  ["west", "西 W"],
                ] as [FacingDir, string][]
              ).map(([dir, lbl]) => (
                <button
                  key={dir}
                  onClick={() => updateBlockProps({ facing: dir })}
                  className={`py-0.5 rounded text-[10px] border ${
                    blockProps.facing === dir
                      ? "bg-amber-500/25 border-amber-400 text-amber-200"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Bottom Half Tabs: Blocks / Prefabs / Reference Images ===== */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-2 pt-1.5 pb-1 border-b border-slate-800 grid grid-cols-3 gap-1 bg-slate-900/60">
          {(
            [
              { id: "blocks", label: "方块库" },
              { id: "prefabs", label: `组件 (${prefabs.length})` },
              { id: "refs", label: `底图 (${referenceImages.length})` },
            ] as { id: "blocks" | "prefabs" | "refs"; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRightTab(tab.id)}
              className={`py-1 rounded text-[11px] font-medium transition ${
                rightTab === tab.id
                  ? "bg-sky-500/25 text-sky-200 border border-sky-400/50"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {rightTab === "blocks" && (
          <>
            <div className="px-2.5 pt-2 pb-1.5 border-b border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                  方块库 ({allBlocks.length})
                </span>
                <div className="flex items-center gap-1 min-w-0">
                  {resourcePack.sourcePath && (
                    <button
                      onClick={handleUnlockAllJarBlocks}
                      disabled={unlockingJar}
                      title="扫描已加载的 MC 客户端 .jar，解锁并注册其余全部原版方块"
                      className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-600/30 hover:bg-violet-600/50 border border-violet-400/40 text-[9px] text-violet-200 shrink-0"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>{unlockingJar ? "扫描中..." : "解锁全原版"}</span>
                    </button>
                  )}
                  <span className="text-[11px] text-sky-300 truncate max-w-24">
                    {activeDef.name}
                  </span>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setVisibleLimit(160);
                  }}
                  placeholder="搜索中文名 / 英文名 / ID..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-400 rounded pl-7 pr-2 py-1 text-xs outline-none"
                />
              </div>

              <div className="flex gap-1 overflow-x-auto pb-1">
                {["⭐收藏", "全部", ...BLOCK_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setVisibleLimit(160);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] shrink-0 transition ${
                      selectedCategory === cat
                        ? cat === "⭐收藏"
                          ? "bg-amber-500/25 text-amber-200 border border-amber-400/50"
                          : "bg-sky-500/25 text-sky-200 border border-sky-400/50"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              <div className="grid grid-cols-4 gap-1.5 content-start">
                {displayedBlocks.map((b) => {
                  const selected = b.id === selectedBlockId;
                  const isFav = favSet.has(b.id);
                  const texStem = b.textures.side ?? b.textures.all ?? b.textures.top;
                  const texUrl = texStem ? resourcePack.textures[texStem] : undefined;

                  return (
                    <button
                      key={b.id}
                      onClick={() => {
                        setSelectedBlockId(b.id);
                        if (
                          activeTool === "eraser" ||
                          activeTool === "box_erase" ||
                          activeTool === "eyedropper" ||
                          activeTool === "prefab" ||
                          activeTool === "paste"
                        ) {
                          setActiveTool("brush");
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        toggleFavoriteBlock(b.id);
                      }}
                      title={`${b.name} (${b.id}) — 右键收藏/取消收藏`}
                      className={`group relative flex flex-col items-center p-1 rounded border transition ${
                        selected
                          ? "bg-sky-500/25 border-sky-400 ring-1 ring-sky-400/50"
                          : "bg-slate-900/60 border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteBlock(b.id);
                        }}
                        className={`absolute top-0.5 right-0.5 p-0.5 rounded transition ${
                          isFav
                            ? "text-amber-400 opacity-100"
                            : "text-slate-500 opacity-0 group-hover:opacity-80 hover:text-amber-300"
                        }`}
                      >
                        <Star
                          className="w-2.5 h-2.5"
                          fill={isFav ? "currentColor" : "none"}
                        />
                      </span>
                      {texUrl ? (
                        <img
                          src={texUrl}
                          alt={b.name}
                          className="w-8 h-8 rounded-sm pixelated object-cover object-top border border-slate-700/60"
                        />
                      ) : (
                        <div
                          className="w-8 h-8 rounded-sm border border-white/15"
                          style={{ backgroundColor: b.color }}
                        />
                      )}
                      <span className="mt-1 text-[9px] text-slate-300 truncate w-full text-center">
                        {b.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredBlocks.length > visibleLimit && (
                <div className="mt-2 flex items-center justify-center gap-2">
                  <button
                    onClick={() => setVisibleLimit((v) => v + 240)}
                    className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-sky-300"
                  >
                    加载更多（已显示 {displayedBlocks.length} / {filteredBlocks.length}）
                  </button>
                  <button
                    onClick={() => setVisibleLimit(filteredBlocks.length)}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-400"
                  >
                    显示全部
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {rightTab === "prefabs" && (
          <div className="flex-1 flex flex-col min-h-0 p-2 space-y-2 text-xs">
            <div className="flex items-center gap-1">
              <input
                value={newPrefabName}
                onChange={(e) => setNewPrefabName(e.target.value)}
                placeholder="输入组件名..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] outline-none focus:border-emerald-400"
              />
              <button
                onClick={() => {
                  saveActiveLayerAsPrefab(newPrefabName);
                  setNewPrefabName("");
                }}
                className="flex items-center gap-1 px-2 py-1 bg-emerald-600/80 hover:bg-emerald-500 text-white rounded text-[11px] shrink-0"
                title="把当前活动图层的所有方块保存为可复用组件"
              >
                <Plus className="w-3 h-3" />
                <span>存当前层</span>
              </button>
            </div>

            <div className="flex items-center justify-between bg-slate-900/70 border border-slate-800 rounded px-2 py-1 text-[11px]">
              <span className="text-slate-400">
                放置旋转角度:{" "}
                <strong className="text-emerald-300 font-mono">
                  {prefabRotation * 90}°
                </strong>
              </span>
              <button
                onClick={rotatePrefabStamp}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300"
              >
                <RotateCw className="w-3 h-3" />
                <span>旋转 (Tab)</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {prefabs.map((p) => {
                const isSelected =
                  activeTool === "prefab" && selectedPrefabId === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => selectPrefabForStamp(p.id)}
                    className={`p-2 rounded border cursor-pointer transition ${
                      isSelected
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-100"
                        : "bg-slate-900/60 border-slate-800 hover:border-slate-600 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Boxes className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="font-medium truncate">{p.name}</span>
                      </div>
                      {!p.builtIn && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removePrefab(p.id);
                          }}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span>
                        {p.sizeX}×{p.sizeY}×{p.sizeZ}
                      </span>
                      <span>{p.voxels.length} 方块 · 点选2D盖章</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {rightTab === "refs" && (
          <div className="flex-1 flex flex-col min-h-0 p-2 space-y-2 text-xs">
            <button
              onClick={handleImportRefImage}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-amber-600/30 hover:bg-amber-600/50 border border-amber-400/50 text-amber-200 rounded text-xs font-medium"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>导入参考底图到当前基准面</span>
            </button>

            <div className="flex-1 overflow-y-auto space-y-2">
              {referenceImages.length === 0 ? (
                <div className="text-[11px] text-slate-500 text-center py-6 leading-relaxed">
                  暂无参考底图。导入建筑平面图/立面图后，将在对应基准面的 2D 网格下方半透明显示，方便精准描图。
                </div>
              ) : (
                referenceImages.map((r) => {
                  const boundDatum = datums.find((d) => d.id === r.datumId);
                  return (
                    <div
                      key={r.id}
                      className="p-2 rounded bg-slate-900/70 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            onClick={() =>
                              updateReferenceImage(r.id, { visible: !r.visible })
                            }
                            className="text-amber-300"
                          >
                            {r.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 opacity-40" />
                            )}
                          </button>
                          <span className="truncate font-medium text-slate-200">
                            {r.name}
                          </span>
                        </div>
                        <button
                          onClick={() => removeReferenceImage(r.id)}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        绑定面：{boundDatum?.name ?? r.datumId}
                      </div>
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-slate-400 shrink-0">透明度</span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={r.opacity}
                          onChange={(e) =>
                            updateReferenceImage(r.id, {
                              opacity: Number(e.target.value),
                            })
                          }
                          className="flex-1 accent-amber-400"
                        />
                        <span className="font-mono text-amber-300 w-7 text-right">
                          {Math.round(r.opacity * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 text-[10px]">
                        <label>
                          <span className="text-slate-500 block">宽(格)</span>
                          <input
                            type="number"
                            min={2}
                            value={r.widthBlocks}
                            onChange={(e) =>
                              updateReferenceImage(r.id, {
                                widthBlocks: Math.max(2, Number(e.target.value)),
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 font-mono"
                          />
                        </label>
                        <label>
                          <span className="text-slate-500 block">高(格)</span>
                          <input
                            type="number"
                            min={2}
                            value={r.heightBlocks}
                            onChange={(e) =>
                              updateReferenceImage(r.id, {
                                heightBlocks: Math.max(2, Number(e.target.value)),
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 font-mono"
                          />
                        </label>
                        <label>
                          <span className="text-slate-500 block">偏U</span>
                          <input
                            type="number"
                            value={r.offsetU}
                            onChange={(e) =>
                              updateReferenceImage(r.id, {
                                offsetU: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 font-mono"
                          />
                        </label>
                        <label>
                          <span className="text-slate-500 block">偏V</span>
                          <input
                            type="number"
                            value={r.offsetV}
                            onChange={(e) =>
                              updateReferenceImage(r.id, {
                                offsetV: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded px-1 py-0.5 font-mono"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
