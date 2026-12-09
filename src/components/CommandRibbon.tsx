import React from "react";
import {
  Activity,
  Box,
  Boxes,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardList,
  ClipboardPaste,
  Copy,
  Cpu,
  Dices,
  Dna,
  Eraser,
  FileImage,
  FlipHorizontal2,
  Hammer,
  Hexagon,
  Layers,
  Minus,
  MousePointerSquareDashed,
  Orbit,
  Pipette,
  Pyramid,
  RefreshCw,
  RotateCw,
  Ruler,
  Scissors,
  Slice,
  Sparkles,
  Spline,
  Square,
  SquareDashed,
  TrendingUp,
} from "lucide-react";
import {
  ArchStyle,
  FeatureOperation,
  FeatureShape,
  ParametricFeature,
  RoofCurvePreset,
  RoofLayout,
  createDefaultFeature,
} from "../core/parametric";
import { CadTool, RibbonTab, useEditorStore } from "../store/editorStore";

const RIBBON_TABS: { id: RibbonTab; label: string }[] = [
  { id: "sketch", label: "草图 (Sketch)" },
  { id: "features", label: "特征 (Features)" },
  { id: "roof", label: "曲面屋顶 (Roof & Curves)" },
  { id: "modify", label: "修饰与阵列 (Modify)" },
  { id: "evaluate", label: "评估与视图 (Evaluate)" },
];

export const CommandRibbon: React.FC = () => {
  const activeRibbonTab = useEditorStore((s) => s.activeRibbonTab);
  const setActiveRibbonTab = useEditorStore((s) => s.setActiveRibbonTab);
  const ribbonCollapsed = useEditorStore((s) => s.ribbonCollapsed);
  const toggleRibbonCollapsed = useEditorStore((s) => s.toggleRibbonCollapsed);

  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const toolOptions = useEditorStore((s) => s.toolOptions);
  const updateToolOptions = useEditorStore((s) => s.updateToolOptions);

  const datums = useEditorStore((s) => s.datums);
  const activeDatumId = useEditorStore((s) => s.activeDatumId);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const layerFeatures = useEditorStore((s) => s.layerFeatures);
  const addParametricFeature = useEditorStore((s) => s.addParametricFeature);
  const bakeLayerFeatures = useEditorStore((s) => s.bakeLayerFeatures);

  const sliceClip = useEditorStore((s) => s.sliceClip);
  const setSliceClip = useEditorStore((s) => s.setSliceClip);
  const viewport3DMode = useEditorStore((s) => s.viewport3DMode);
  const setViewport3DMode = useEditorStore((s) => s.setViewport3DMode);
  const setViewLayout = useEditorStore((s) => s.setViewLayout);
  const viewLayout = useEditorStore((s) => s.viewLayout);

  const setShowGeneratorModal = useEditorStore((s) => s.setShowGeneratorModal);
  const setShowRandomizeModal = useEditorStore((s) => s.setShowRandomizeModal);
  const setShowReplaceModal = useEditorStore((s) => s.setShowReplaceModal);
  const setShowHealthModal = useEditorStore((s) => s.setShowHealthModal);
  const setShowBomModal = useEditorStore((s) => s.setShowBomModal);
  const setShowStyleModal = useEditorStore((s) => s.setShowStyleModal);
  const setShowPosterModal = useEditorStore((s) => s.setShowPosterModal);

  const activeDatum = datums.find((d) => d.id === activeDatumId) ?? datums[0];
  const activeFeatures = layerFeatures[activeLayerId] ?? [];

  const spawnFeature = (
    operation: FeatureOperation,
    shape: FeatureShape = "rect",
    patch?: Partial<ParametricFeature>
  ) => {
    const state = useEditorStore.getState();
    const feat = createDefaultFeature(
      shape,
      activeDatum,
      state.getActiveBlockState(),
      operation
    );
    Object.assign(feat, patch);
    addParametricFeature(activeLayerId, feat);
  };

  const spawnRoof = (
    label: string,
    layout: RoofLayout,
    preset: RoofCurvePreset,
    curvature: number,
    cornerLift: number
  ) => {
    spawnFeature("roof_curve", "rect", {
      name: label,
      roofLayout: layout,
      roofCurvePreset: preset,
      roofCurvature: curvature,
      roofCornerLift: cornerLift,
    });
  };

  const sketchBtn = (
    id: CadTool,
    label: string,
    icon: React.ReactNode,
    hint?: string,
    accent?: "danger" | "amber" | "violet"
  ) => {
    const active = activeTool === id;
    const cls = active
      ? accent === "danger"
        ? "bg-rose-500/25 border-rose-400/70 text-rose-200"
        : accent === "amber"
        ? "bg-amber-500/25 border-amber-400/70 text-amber-200"
        : accent === "violet"
        ? "bg-violet-500/25 border-violet-400/70 text-violet-200"
        : "bg-sky-500/25 border-sky-400/70 text-sky-200 font-medium"
      : "bg-slate-900/50 border-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white";
    return (
      <button
        key={id}
        onClick={() => setActiveTool(id)}
        title={hint ? `${label} (${hint})` : label}
        className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition shrink-0 ${cls}`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  const cmdBtn = (
    key: string,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    tone: "sky" | "violet" | "rose" | "amber" | "emerald" | "slate" = "sky",
    active = false,
    title?: string
  ) => {
    const toneMap: Record<string, string> = {
      sky: active
        ? "bg-sky-500/25 border-sky-400 text-sky-200"
        : "bg-slate-900/60 border-slate-800 text-slate-200 hover:border-sky-500/50 hover:bg-sky-500/10",
      violet: active
        ? "bg-violet-500/25 border-violet-400 text-violet-200"
        : "bg-slate-900/60 border-slate-800 text-slate-200 hover:border-violet-500/50 hover:bg-violet-500/10",
      rose: active
        ? "bg-rose-500/25 border-rose-400 text-rose-200"
        : "bg-slate-900/60 border-slate-800 text-slate-200 hover:border-rose-500/50 hover:bg-rose-500/10",
      amber: active
        ? "bg-amber-500/25 border-amber-400 text-amber-200"
        : "bg-slate-900/60 border-slate-800 text-slate-200 hover:border-amber-500/50 hover:bg-amber-500/10",
      emerald: active
        ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
        : "bg-slate-900/60 border-slate-800 text-slate-200 hover:border-emerald-500/50 hover:bg-emerald-500/10",
      slate: active
        ? "bg-slate-700 border-slate-400 text-white"
        : "bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800",
    };
    return (
      <button
        key={key}
        onClick={onClick}
        title={title || label}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] transition shrink-0 ${toneMap[tone]}`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="bg-[#0c1424] border-b border-slate-800/90 select-none shrink-0">
      {/* Ribbon Tab Strip */}
      <div className="h-7 px-3 flex items-center justify-between border-b border-slate-800/70 bg-[#0b1120]">
        <div className="flex items-center gap-1">
          {RIBBON_TABS.map((t) => {
            const active = activeRibbonTab === t.id && !ribbonCollapsed;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveRibbonTab(t.id);
                  if (ribbonCollapsed) toggleRibbonCollapsed();
                }}
                className={`px-2.5 py-0.5 text-[11px] rounded-t border-b-2 transition ${
                  active
                    ? "border-sky-400 text-sky-300 bg-[#0f1a2e] font-semibold"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={toggleRibbonCollapsed}
          title={ribbonCollapsed ? "展开 SolidWorks 命令区" : "折叠 SolidWorks 命令区"}
          className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
        >
          {ribbonCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Ribbon Command Strip */}
      {!ribbonCollapsed && (
        <div className="min-h-[40px] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
          {activeRibbonTab === "sketch" && (
            <>
              {sketchBtn("brush", "画笔", <Hammer className="w-3.5 h-3.5" />, "B")}
              {sketchBtn("line", "直线", <Minus className="w-3.5 h-3.5 -rotate-45" />, "L")}
              {sketchBtn("rect", "矩形", <Square className="w-3.5 h-3.5" />, "R")}
              {sketchBtn("circle", "圆", <Circle className="w-3.5 h-3.5" />, "C")}
              {sketchBtn("ellipse", "椭圆", <Orbit className="w-3.5 h-3.5" />)}
              {sketchBtn("polygon", "多边形", <Hexagon className="w-3.5 h-3.5" />)}
              {sketchBtn("arch", "拱门", <Sparkles className="w-3.5 h-3.5" />)}
              {sketchBtn("bezier", "贝塞尔弧", <Spline className="w-3.5 h-3.5" />)}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {sketchBtn("select", "框选", <MousePointerSquareDashed className="w-3.5 h-3.5" />, "M", "amber")}
              {sketchBtn("eraser", "橡皮", <Eraser className="w-3.5 h-3.5" />, "E", "danger")}
              {sketchBtn("box_erase", "框选删", <SquareDashed className="w-3.5 h-3.5" />, "X", "danger")}
              {sketchBtn("eyedropper", "吸管", <Pipette className="w-3.5 h-3.5" />, "I")}
              {sketchBtn("paste", "粘贴", <ClipboardPaste className="w-3.5 h-3.5" />, "Ctrl+V", "violet")}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              <button
                onClick={() =>
                  updateToolOptions({ sketchAsFeature: !toolOptions.sketchAsFeature })
                }
                title="开启后，在 2D 画布绘制的图形将直接生成可编辑的 SolidWorks 参数特征"
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition shrink-0 ${
                  toolOptions.sketchAsFeature
                    ? "bg-violet-500/25 border-violet-400 text-violet-200 font-medium"
                    : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>
                  {toolOptions.sketchAsFeature ? "参数特征模式: 开" : "手绘体素模式"}
                </span>
              </button>

              {activeTool === "polygon" && (
                <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] shrink-0">
                  <span className="text-slate-400">边数</span>
                  <input
                    type="number"
                    min={3}
                    max={16}
                    value={toolOptions.polygonSides}
                    onChange={(e) =>
                      updateToolOptions({
                        polygonSides: Math.max(3, Math.min(16, Number(e.target.value) || 6)),
                      })
                    }
                    className="w-10 bg-slate-950 border border-slate-700 rounded px-1 text-center font-mono text-sky-300"
                  />
                </div>
              )}

              {activeTool === "arch" && (
                <select
                  value={toolOptions.archStyle}
                  onChange={(e) =>
                    updateToolOptions({ archStyle: e.target.value as ArchStyle })
                  }
                  className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-sky-200 shrink-0"
                >
                  <option value="semicircle">半圆拱</option>
                  <option value="pointed">哥特尖拱</option>
                  <option value="flat">平缓弧拱</option>
                </select>
              )}

              {activeTool === "bezier" && (
                <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] shrink-0">
                  <span className="text-slate-400">弧凸度</span>
                  <input
                    type="number"
                    min={-24}
                    max={24}
                    value={toolOptions.bezierBulge}
                    onChange={(e) =>
                      updateToolOptions({ bezierBulge: Number(e.target.value) || 0 })
                    }
                    className="w-11 bg-slate-950 border border-slate-700 rounded px-1 text-center font-mono text-sky-300"
                  />
                </div>
              )}
            </>
          )}

          {activeRibbonTab === "features" && (
            <>
              {cmdBtn(
                "extrude",
                "+ 拉伸凸台",
                <Box className="w-3.5 h-3.5 text-sky-400" />,
                () => spawnFeature("extrude", "rect"),
                "sky"
              )}
              {cmdBtn(
                "extrude_cut",
                "+ 拉伸切除",
                <Scissors className="w-3.5 h-3.5 text-rose-400" />,
                () => spawnFeature("extrude_cut", "rect"),
                "rose"
              )}
              {cmdBtn(
                "draft",
                "+ 拔模斜拉伸",
                <TrendingUp className="w-3.5 h-3.5 text-sky-300" />,
                () =>
                  spawnFeature("extrude", "rect", {
                    name: `拔模收分拉伸 (${activeDatum.axis}=${activeDatum.offset})`,
                    u0: -6,
                    v0: -6,
                    u1: 6,
                    v1: 6,
                    extrudeHeight: 8,
                    draftPerStep: -0.08,
                  }),
                "sky"
              )}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {cmdBtn(
                "revolve",
                "+ 旋转凸台",
                <RotateCw className="w-3.5 h-3.5 text-emerald-400" />,
                () =>
                  spawnFeature("revolve", "line", {
                    name: "旋转凸台 (Revolve)",
                    u0: 2,
                    v0: 0,
                    u1: 6,
                    v1: 8,
                    revolveAxis: "Y",
                    revolveAngleDeg: 360,
                  }),
                "emerald"
              )}
              {cmdBtn(
                "revolve_cut",
                "+ 旋转切除",
                <Scissors className="w-3.5 h-3.5 text-rose-400" />,
                () =>
                  spawnFeature("revolve_cut", "rect", {
                    name: "旋转切除 (Revolve Cut)",
                    u0: 1,
                    v0: 0,
                    u1: 3,
                    v1: 4,
                    revolveAxis: "Y",
                    revolveAngleDeg: 360,
                  }),
                "rose"
              )}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {cmdBtn(
                "loft",
                "+ 放样过渡 (Loft)",
                <Pyramid className="w-3.5 h-3.5 text-violet-400" />,
                () =>
                  spawnFeature("loft", "rect", {
                    name: "放样过渡 (Loft)",
                    u0: -6,
                    v0: -6,
                    u1: 6,
                    v1: 6,
                    extrudeHeight: 8,
                    loftTopShape: "circle",
                    loftTopScale: 0.45,
                  }),
                "violet"
              )}
              {cmdBtn(
                "sweep",
                "+ 路径扫描 (Sweep)",
                <Spline className="w-3.5 h-3.5 text-amber-400" />,
                () =>
                  spawnFeature("sweep", "bezier", {
                    name: "路径扫描 (Sweep)",
                    u0: -6,
                    v0: 0,
                    u1: 6,
                    v1: 0,
                    ctrlU: 0,
                    ctrlV: 6,
                    sweepProfileShape: "circle",
                    sweepProfileRadius: 1,
                  }),
                "amber"
              )}
            </>
          )}

          {activeRibbonTab === "roof" && (
            <>
              {cmdBtn(
                "juzhe",
                "+ 中式举折飞檐",
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />,
                () => spawnRoof("中式举折飞檐顶", "pyramidal", "juzhe", -0.42, 2),
                "amber"
              )}
              {cmdBtn(
                "catenary",
                "+ 悬链/抛物弧顶",
                <TrendingUp className="w-3.5 h-3.5 text-sky-400" />,
                () => spawnRoof("悬链双坡弧顶", "gable", "catenary", -0.35, 0),
                "sky"
              )}
              {cmdBtn(
                "dome",
                "+ 穹顶 / 洋葱顶",
                <Orbit className="w-3.5 h-3.5 text-violet-400" />,
                () => spawnRoof("参数化穹顶", "pyramidal", "dome", 0.35, 0),
                "violet"
              )}
              {cmdBtn(
                "bezier_roof",
                "+ 自定义贝塞尔屋顶",
                <Spline className="w-3.5 h-3.5 text-emerald-400" />,
                () => spawnRoof("自定义贝塞尔屋顶", "hip", "bezier", -0.3, 1),
                "emerald"
              )}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {cmdBtn(
                "struct_gen",
                "建筑构件生成器 (楼梯/拱门/大树)",
                <Hammer className="w-3.5 h-3.5 text-sky-300" />,
                () => setShowGeneratorModal(true),
                "slate"
              )}
            </>
          )}

          {activeRibbonTab === "modify" && (
            <>
              {cmdBtn(
                "shell",
                "+ 抽壳 (Shell)",
                <Layers className="w-3.5 h-3.5 text-sky-400" />,
                () =>
                  spawnFeature("shell", "rect", {
                    name: "抽壳修饰 (壁厚1)",
                    shellThickness: 1,
                    shellOpenBottom: true,
                  }),
                "sky"
              )}
              {cmdBtn(
                "chamfer",
                "+ 倒角 / 倒圆角",
                <Box className="w-3.5 h-3.5 text-amber-400" />,
                () =>
                  spawnFeature("chamfer_fillet", "rect", {
                    name: "倒角修饰 (R=2)",
                    bevelMode: "chamfer",
                    bevelRadius: 2,
                    bevelEdges: "vertical",
                  }),
                "amber"
              )}
              {cmdBtn(
                "radial4",
                "+ 4象限实时对称",
                <Copy className="w-3.5 h-3.5 text-violet-400" />,
                () =>
                  spawnFeature("mirror", "rect", {
                    name: "4象限旋转对称",
                    mirrorMode: "radial4",
                    mirrorCenterX: 0,
                    mirrorCenterZ: 0,
                  }),
                "violet"
              )}
              {cmdBtn(
                "mirror_xz",
                "+ X/Z 实时镜像",
                <FlipHorizontal2 className="w-3.5 h-3.5 text-emerald-400" />,
                () =>
                  spawnFeature("mirror", "rect", {
                    name: "X/Z 轴实时镜像",
                    mirrorMode: "X",
                    mirrorCenterX: 0,
                    mirrorCenterZ: 0,
                  }),
                "emerald"
              )}
              {cmdBtn(
                "pattern",
                "+ 3D 特征阵列",
                <Boxes className="w-3.5 h-3.5 text-sky-300" />,
                () =>
                  spawnFeature("pattern", "rect", {
                    name: "3D 线性特征阵列",
                    patternMode: "linear",
                    patternCount: 3,
                    patternStepX: 8,
                  }),
                "sky"
              )}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {cmdBtn(
                "randomize",
                "材质随机化",
                <Dices className="w-3.5 h-3.5 text-emerald-400" />,
                () => setShowRandomizeModal(true),
                "slate"
              )}
              {cmdBtn(
                "replace",
                "材质批量替换",
                <RefreshCw className="w-3.5 h-3.5 text-sky-400" />,
                () => setShowReplaceModal(true),
                "slate"
              )}
              {activeFeatures.length > 0 &&
                cmdBtn(
                  "bake",
                  "烘培特征到体素",
                  <Cpu className="w-3.5 h-3.5 text-amber-300" />,
                  () => bakeLayerFeatures(activeLayerId),
                  "amber"
                )}
            </>
          )}

          {activeRibbonTab === "evaluate" && (
            <>
              {cmdBtn(
                "section",
                sliceClip.enabled ? "关闭 3D 剖面视图" : "3D 剖面视图 (Section)",
                <Slice className="w-3.5 h-3.5 text-cyan-400" />,
                () => {
                  if (viewLayout === "2d") setViewLayout("split");
                  setSliceClip({ enabled: !sliceClip.enabled });
                },
                "sky",
                sliceClip.enabled
              )}
              {cmdBtn(
                "measure",
                viewport3DMode === "measure" ? "退出 3D 测距尺" : "3D 测距尺 (Measure)",
                <Ruler className="w-3.5 h-3.5 text-emerald-400" />,
                () => {
                  if (viewLayout === "2d") setViewLayout("split");
                  setViewport3DMode(
                    viewport3DMode === "measure" ? "orbit" : "measure"
                  );
                },
                "emerald",
                viewport3DMode === "measure"
              )}

              <div className="h-5 w-px bg-slate-800 mx-0.5 shrink-0" />

              {cmdBtn(
                "health",
                "结构健康体检",
                <Activity className="w-3.5 h-3.5 text-amber-400" />,
                () => setShowHealthModal(true),
                "slate"
              )}
              {cmdBtn(
                "bom",
                "材料清单 (BOM)",
                <ClipboardList className="w-3.5 h-3.5 text-sky-400" />,
                () => setShowBomModal(true),
                "slate"
              )}
              {cmdBtn(
                "dna",
                "风格 DNA",
                <Dna className="w-3.5 h-3.5 text-violet-400" />,
                () => setShowStyleModal(true),
                "slate"
              )}
              {cmdBtn(
                "poster",
                "蓝图海报",
                <FileImage className="w-3.5 h-3.5 text-pink-400" />,
                () => setShowPosterModal(true),
                "slate"
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
