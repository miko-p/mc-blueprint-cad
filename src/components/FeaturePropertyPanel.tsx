import React, { useMemo } from "react";
import { Cpu, Crosshair, Eye, EyeOff, Trash2 } from "lucide-react";
import { DatumAxis } from "../core/datum";
import {
  ArchStyle,
  ArrayMode,
  BevelEdges,
  BevelMode,
  FeatureOperation,
  FeatureShape,
  LoftEasing,
  MirrorMode,
  ParametricFeature,
  PatternMode,
  RoofCurvePreset,
  RoofLayout,
  evaluateRoofCurveHeightNormalized,
  isModifierOperation,
} from "../core/parametric";
import { CompositeWorld } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface FeaturePropertyPanelProps {
  composite: CompositeWorld;
}

const OP_OPTIONS: { value: FeatureOperation; label: string }[] = [
  { value: "extrude", label: "拉伸凸台 (Extrude)" },
  { value: "extrude_cut", label: "拉伸切除 (Extrude Cut)" },
  { value: "revolve", label: "旋转凸台 (Revolve)" },
  { value: "revolve_cut", label: "旋转切除 (Revolve Cut)" },
  { value: "loft", label: "放样过渡 (Loft)" },
  { value: "sweep", label: "路径扫描 (Sweep)" },
  { value: "roof_curve", label: "屋顶弧线 (Roof Curve)" },
  { value: "shell", label: "抽壳修饰 (Shell)" },
  { value: "chamfer_fillet", label: "倒角/圆角 (Bevel)" },
  { value: "mirror", label: "实时镜像/对称 (Mirror)" },
  { value: "pattern", label: "3D特征阵列 (Pattern)" },
];

const SHAPE_OPTIONS: { value: FeatureShape; label: string }[] = [
  { value: "rect", label: "矩形" },
  { value: "circle", label: "圆" },
  { value: "line", label: "直线" },
  { value: "ellipse", label: "椭圆" },
  { value: "polygon", label: "多边形" },
  { value: "arch", label: "拱门" },
  { value: "bezier", label: "贝塞尔弧" },
];

export const FeaturePropertyPanel: React.FC<FeaturePropertyPanelProps> = ({
  composite,
}) => {
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const layerFeatures = useEditorStore((s) => s.layerFeatures);
  const selectedFeatureId = useEditorStore((s) => s.selectedFeatureId);
  const updateParametricFeature = useEditorStore(
    (s) => s.updateParametricFeature
  );
  const toggleParametricFeature = useEditorStore(
    (s) => s.toggleParametricFeature
  );
  const removeParametricFeature = useEditorStore(
    (s) => s.removeParametricFeature
  );
  const getActiveBlockState = useEditorStore((s) => s.getActiveBlockState);

  const features = layerFeatures[activeLayerId] ?? [];
  const feature = features.find((f) => f.id === selectedFeatureId) ?? null;

  const roofSvgPath = useMemo(() => {
    if (!feature || feature.operation !== "roof_curve") return "";
    const preset = feature.roofCurvePreset ?? "juzhe";
    const curvature = feature.roofCurvature ?? -0.38;
    const ct = feature.roofBezierCtrlT ?? 0.5;
    const ch = feature.roofBezierCtrlH ?? 0.25;
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const h = evaluateRoofCurveHeightNormalized(t, preset, curvature, ct, ch);
      const x = 8 + t * 184;
      const y = 62 - h * 50;
      pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [feature]);

  if (!feature) {
    return (
      <div className="p-4 text-center text-xs text-slate-400 space-y-2">
        <Cpu className="w-7 h-7 mx-auto text-violet-400/60" />
        <p className="font-medium text-slate-300">未选中任何 SolidWorks 特征</p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          点击左侧特征树中的特征，或在顶部 Ribbon「特征 / 曲面屋顶 / 修饰与阵列」新建一个特征后，即可在此实时调节参数。
        </p>
      </div>
    );
  }

  const update = (patch: Partial<ParametricFeature>) =>
    updateParametricFeature(activeLayerId, feature.id, patch);

  const isMod = isModifierOperation(feature.operation);
  const needsBounds =
    feature.shape === "rect" ||
    feature.shape === "line" ||
    feature.shape === "arch" ||
    feature.shape === "bezier" ||
    feature.operation === "roof_curve" ||
    feature.operation === "sweep";
  const needsCenterR =
    feature.shape === "circle" ||
    feature.shape === "ellipse" ||
    feature.shape === "polygon";

  const numInput = (
    label: string,
    val: number,
    onChange: (v: number) => void,
    step = 1,
    min?: number,
    max?: number
  ) => (
    <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={val}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] font-mono text-slate-100"
      />
    </label>
  );

  return (
    <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1 text-xs">
      {/* Header */}
      <div className="bg-violet-950/35 border border-violet-500/30 rounded-lg p-2 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <input
            type="text"
            value={feature.name}
            onChange={(e) => update({ name: e.target.value })}
            className="flex-1 bg-slate-950/90 border border-slate-700 rounded px-2 py-1 text-xs font-medium text-violet-100"
          />
          <button
            onClick={() => toggleParametricFeature(activeLayerId, feature.id)}
            title={feature.enabled ? "压缩(禁用)此特征" : "启用此特征"}
            className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
          >
            {feature.enabled ? (
              <Eye className="w-3.5 h-3.5 text-violet-300" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 opacity-45" />
            )}
          </button>
          <button
            onClick={() => removeParametricFeature(activeLayerId, feature.id)}
            title="删除特征"
            className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
          <span>特征类型</span>
          <select
            value={feature.operation}
            onChange={(e) =>
              update({ operation: e.target.value as FeatureOperation })
            }
            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100"
          >
            {OP_OPTIONS.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Generative Datum + Block */}
      {!isMod && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>基准面轴</span>
              <select
                value={feature.datumAxis}
                onChange={(e) =>
                  update({ datumAxis: e.target.value as DatumAxis })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="Y">Y 水平面</option>
                <option value="Z">Z 正立面</option>
                <option value="X">X 侧立面</option>
              </select>
            </label>
            {numInput("基准偏移", feature.datumOffset, (v) =>
              update({ datumOffset: v })
            )}
          </div>

          {feature.operation !== "extrude_cut" &&
            feature.operation !== "revolve_cut" && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>方块材质 (BlockState)</span>
                  <button
                    onClick={() => update({ blockState: getActiveBlockState() })}
                    className="text-sky-400 hover:underline"
                  >
                    设为当前方块
                  </button>
                </div>
                <input
                  type="text"
                  value={feature.blockState}
                  onChange={(e) => update({ blockState: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                />
              </div>
            )}
        </div>
      )}

      {/* 2D Sketch Shape Controls */}
      {!isMod && feature.operation !== "roof_curve" && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5 items-end">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>草图截面形状</span>
              <select
                value={feature.shape}
                onChange={(e) =>
                  update({ shape: e.target.value as FeatureShape })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                {SHAPE_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 pb-1">
              <input
                type="checkbox"
                checked={feature.filled}
                onChange={(e) => update({ filled: e.target.checked })}
                className="accent-sky-500"
              />
              <span>实心填充</span>
            </label>
          </div>

          {needsBounds && (
            <div className="grid grid-cols-4 gap-1">
              {numInput("U0", feature.u0, (v) => update({ u0: v }))}
              {numInput("V0", feature.v0, (v) => update({ v0: v }))}
              {numInput("U1", feature.u1, (v) => update({ u1: v }))}
              {numInput("V1", feature.v1, (v) => update({ v1: v }))}
            </div>
          )}

          {needsCenterR && (
            <div className="grid grid-cols-3 gap-1">
              {numInput("中心U", feature.cu, (v) => update({ cu: v }))}
              {numInput("中心V", feature.cv, (v) => update({ cv: v }))}
              {feature.shape !== "ellipse" &&
                numInput(
                  "半径R",
                  feature.radius,
                  (v) => update({ radius: Math.max(0, v) }),
                  1,
                  0
                )}
            </div>
          )}

          {feature.shape === "ellipse" && (
            <div className="grid grid-cols-2 gap-1.5">
              {numInput("U半轴 rx", feature.rx ?? 6, (v) =>
                update({ rx: Math.max(0, v) })
              )}
              {numInput("V半轴 rv", feature.rv ?? 4, (v) =>
                update({ rv: Math.max(0, v) })
              )}
            </div>
          )}

          {feature.shape === "polygon" && (
            <div className="grid grid-cols-2 gap-1.5">
              {numInput(
                "边数 (3-16)",
                feature.polygonSides ?? 6,
                (v) =>
                  update({
                    polygonSides: Math.max(3, Math.min(16, Math.round(v))),
                  }),
                1,
                3,
                16
              )}
              {numInput("旋转角度°", feature.polygonRotation ?? 0, (v) =>
                update({ polygonRotation: v })
              )}
            </div>
          )}

          {feature.shape === "arch" && (
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>拱门造型</span>
              <select
                value={feature.archStyle ?? "semicircle"}
                onChange={(e) =>
                  update({ archStyle: e.target.value as ArchStyle })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="semicircle">半圆拱</option>
                <option value="pointed">哥特尖拱</option>
                <option value="flat">平缓弧拱</option>
              </select>
            </label>
          )}

          {feature.shape === "bezier" && (
            <div className="grid grid-cols-2 gap-1.5">
              {numInput("控制点 U", feature.ctrlU ?? 0, (v) =>
                update({ ctrlU: v })
              )}
              {numInput("控制点 V", feature.ctrlV ?? 6, (v) =>
                update({ ctrlV: v })
              )}
            </div>
          )}
        </div>
      )}

      {/* Extrude / Draft Controls */}
      {(feature.operation === "extrude" ||
        feature.operation === "extrude_cut") && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {numInput("拉伸深度/高度", feature.extrudeHeight, (v) =>
              update({ extrudeHeight: v })
            )}
            {numInput(
              "拔模斜度/层",
              feature.draftPerStep ?? 0,
              (v) => update({ draftPerStep: v }),
              0.02,
              -0.5,
              0.5
            )}
          </div>
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <span>特征内联阵列</span>
            <select
              value={feature.arrayMode}
              onChange={(e) =>
                update({ arrayMode: e.target.value as ArrayMode })
              }
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
            >
              <option value="none">无阵列</option>
              <option value="linear">线性阵列</option>
              <option value="circular">圆周阵列</option>
            </select>
          </label>
          {feature.arrayMode === "linear" && (
            <div className="grid grid-cols-4 gap-1">
              {numInput("数量", feature.linearCount, (v) =>
                update({ linearCount: v })
              )}
              {numInput("步U", feature.linearStepU, (v) =>
                update({ linearStepU: v })
              )}
              {numInput("步V", feature.linearStepV, (v) =>
                update({ linearStepV: v })
              )}
              {numInput("步深", feature.linearStepDepth, (v) =>
                update({ linearStepDepth: v })
              )}
            </div>
          )}
          {feature.arrayMode === "circular" && (
            <div className="grid grid-cols-3 gap-1">
              {numInput("数量", feature.circularCount, (v) =>
                update({ circularCount: v })
              )}
              {numInput("心U", feature.circularCenterU, (v) =>
                update({ circularCenterU: v })
              )}
              {numInput("心V", feature.circularCenterV, (v) =>
                update({ circularCenterV: v })
              )}
            </div>
          )}
        </div>
      )}

      {/* Revolve Controls */}
      {(feature.operation === "revolve" ||
        feature.operation === "revolve_cut") && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-3 gap-1">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>旋转轴</span>
              <select
                value={feature.revolveAxis ?? "Y"}
                onChange={(e) =>
                  update({ revolveAxis: e.target.value as DatumAxis })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="Y">Y 竖轴</option>
                <option value="Z">Z 前后轴</option>
                <option value="X">X 左右轴</option>
              </select>
            </label>
            {numInput("轴心 A", feature.revolveCenterA ?? 0, (v) =>
              update({ revolveCenterA: v })
            )}
            {numInput("轴心 B", feature.revolveCenterB ?? 0, (v) =>
              update({ revolveCenterB: v })
            )}
          </div>
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <div className="flex justify-between">
              <span>旋转角度</span>
              <span className="font-mono text-emerald-300">
                {feature.revolveAngleDeg ?? 360}°
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={360}
              step={15}
              value={feature.revolveAngleDeg ?? 360}
              onChange={(e) =>
                update({ revolveAngleDeg: Number(e.target.value) })
              }
              className="accent-emerald-500"
            />
          </label>
        </div>
      )}

      {/* Loft Controls */}
      {feature.operation === "loft" && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {numInput("放样高度", feature.extrudeHeight, (v) =>
              update({ extrudeHeight: v })
            )}
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>顶截面形状</span>
              <select
                value={feature.loftTopShape ?? feature.shape}
                onChange={(e) =>
                  update({ loftTopShape: e.target.value as FeatureShape })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                {SHAPE_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <div className="flex justify-between">
              <span>顶截面缩放比例</span>
              <span className="font-mono text-violet-300">
                {(feature.loftTopScale ?? 0.45).toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={2.0}
              step={0.05}
              value={feature.loftTopScale ?? 0.45}
              onChange={(e) =>
                update({ loftTopScale: Number(e.target.value) })
              }
              className="accent-violet-500"
            />
          </label>
          <div className="grid grid-cols-3 gap-1">
            {numInput("顶偏U", feature.loftTopOffsetU ?? 0, (v) =>
              update({ loftTopOffsetU: v })
            )}
            {numInput("顶偏V", feature.loftTopOffsetV ?? 0, (v) =>
              update({ loftTopOffsetV: v })
            )}
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>过渡曲线</span>
              <select
                value={feature.loftEasing ?? "linear"}
                onChange={(e) =>
                  update({ loftEasing: e.target.value as LoftEasing })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-[11px] text-slate-100"
              >
                <option value="linear">线性直线</option>
                <option value="concave">内凹收分</option>
                <option value="convex">外凸穹顶</option>
                <option value="s_curve">S型缓动</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Sweep Controls */}
      {feature.operation === "sweep" && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-3 gap-1">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>扫描截面</span>
              <select
                value={feature.sweepProfileShape ?? "circle"}
                onChange={(e) =>
                  update({
                    sweepProfileShape: e.target.value as
                      | "rect"
                      | "circle"
                      | "arch"
                      | "polygon",
                  })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-[11px] text-slate-100"
              >
                <option value="circle">圆形</option>
                <option value="rect">方形</option>
                <option value="arch">拱形</option>
                <option value="polygon">菱形</option>
              </select>
            </label>
            {numInput(
              "截面半径",
              feature.sweepProfileRadius ?? 1,
              (v) => update({ sweepProfileRadius: Math.max(0, Math.min(6, v)) }),
              1,
              0,
              6
            )}
            {numInput("终点抬升", feature.sweepRise ?? 0, (v) =>
              update({ sweepRise: v })
            )}
          </div>
        </div>
      )}

      {/* Roof Curve Controls + Interactive SVG Profile */}
      {feature.operation === "roof_curve" && (
        <div className="bg-slate-900/60 border border-amber-500/30 rounded-lg p-2 space-y-2">
          <div className="text-[11px] font-semibold text-amber-300">
            屋顶弧线截面实时预览
          </div>
          <svg
            viewBox="0 0 200 70"
            className="w-full h-18 bg-slate-950 rounded border border-slate-800"
          >
            <line
              x1="8"
              y1="62"
              x2="192"
              y2="12"
              stroke="#334155"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <path
              d={roofSvgPath}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="8" cy="62" r="2.5" fill="#38bdf8" />
            <circle cx="192" cy="12" r="2.5" fill="#f59e0b" />
          </svg>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>屋顶形制</span>
              <select
                value={feature.roofLayout ?? "pyramidal"}
                onChange={(e) =>
                  update({ roofLayout: e.target.value as RoofLayout })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="pyramidal">四角攒尖顶</option>
                <option value="hip">庑殿/四坡顶</option>
                <option value="gable">悬山/双坡顶</option>
                <option value="single_slope">单坡顶</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>弧线公式</span>
              <select
                value={feature.roofCurvePreset ?? "juzhe"}
                onChange={(e) =>
                  update({ roofCurvePreset: e.target.value as RoofCurvePreset })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="juzhe">中式举折凹弧</option>
                <option value="catenary">悬链线</option>
                <option value="parabolic">抛物线</option>
                <option value="dome">穹顶圆弧</option>
                <option value="onion">洋葱顶</option>
                <option value="bezier">自定义贝塞尔</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {numInput("U0", feature.u0, (v) => update({ u0: v }))}
            {numInput("V0", feature.v0, (v) => update({ v0: v }))}
            {numInput("U1", feature.u1, (v) => update({ u1: v }))}
            {numInput("V1", feature.v1, (v) => update({ v1: v }))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {numInput("屋顶高", feature.extrudeHeight, (v) =>
              update({ extrudeHeight: Math.max(1, v) })
            )}
            {numInput("屋面厚度", feature.roofThickness ?? 1, (v) =>
              update({ roofThickness: Math.max(1, Math.min(4, v)) })
            )}
          </div>

          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <div className="flex justify-between">
              <span>弧度曲率 (负=举折凹弧, 正=外凸)</span>
              <span className="font-mono text-amber-300">
                {(feature.roofCurvature ?? -0.38).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={feature.roofCurvature ?? -0.38}
              onChange={(e) =>
                update({ roofCurvature: Number(e.target.value) })
              }
              className="accent-amber-500"
            />
          </label>

          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <div className="flex justify-between">
              <span>四角飞檐起翘 (Corner Lift)</span>
              <span className="font-mono text-amber-300">
                +{feature.roofCornerLift ?? 2} 格
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={1}
              value={feature.roofCornerLift ?? 2}
              onChange={(e) =>
                update({ roofCornerLift: Number(e.target.value) })
              }
              className="accent-amber-500"
            />
          </label>

          {(feature.roofCurvePreset ?? "juzhe") === "bezier" && (
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                <span>控制点 T: {(feature.roofBezierCtrlT ?? 0.5).toFixed(2)}</span>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={feature.roofBezierCtrlT ?? 0.5}
                  onChange={(e) =>
                    update({ roofBezierCtrlT: Number(e.target.value) })
                  }
                  className="accent-emerald-500"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                <span>控制点 H: {(feature.roofBezierCtrlH ?? 0.25).toFixed(2)}</span>
                <input
                  type="range"
                  min={0}
                  max={1.1}
                  step={0.05}
                  value={feature.roofBezierCtrlH ?? 0.25}
                  onChange={(e) =>
                    update({ roofBezierCtrlH: Number(e.target.value) })
                  }
                  className="accent-emerald-500"
                />
              </label>
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>垂脊/正脊材质 (留空则同屋面)</span>
              <button
                onClick={() => update({ roofRidgeBlock: getActiveBlockState() })}
                className="text-sky-400 hover:underline"
              >
                设为当前方块
              </button>
            </div>
            <input
              type="text"
              placeholder="例如 minecraft:stone_bricks"
              value={feature.roofRidgeBlock ?? ""}
              onChange={(e) => update({ roofRidgeBlock: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
            />
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={Boolean(feature.roofAutoStairs)}
              onChange={(e) => update({ roofAutoStairs: e.target.checked })}
              className="accent-amber-500"
            />
            <span>自动匹配楼梯平滑坡面 (有对应楼梯时)</span>
          </label>
        </div>
      )}

      {/* Shell Modifier */}
      {feature.operation === "shell" && (
        <div className="bg-slate-900/60 border border-sky-500/30 rounded-lg p-2 space-y-2">
          {numInput(
            "壳体壁厚 (格)",
            feature.shellThickness ?? 1,
            (v) =>
              update({ shellThickness: Math.max(1, Math.min(5, Math.round(v))) }),
            1,
            1,
            5
          )}
          <div className="flex flex-col gap-1 text-[11px] text-slate-300">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={feature.shellOpenBottom ?? true}
                onChange={(e) => update({ shellOpenBottom: e.target.checked })}
                className="accent-sky-500"
              />
              <span>底部开口 (保留地面通道)</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={feature.shellOpenTop ?? false}
                onChange={(e) => update({ shellOpenTop: e.target.checked })}
                className="accent-sky-500"
              />
              <span>顶部开口</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={feature.shellOpenSides ?? false}
                onChange={(e) => update({ shellOpenSides: e.target.checked })}
                className="accent-sky-500"
              />
              <span>外侧壁开口</span>
            </label>
          </div>
        </div>
      )}

      {/* Chamfer / Fillet Modifier */}
      {feature.operation === "chamfer_fillet" && (
        <div className="bg-slate-900/60 border border-amber-500/30 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>修饰方式</span>
              <select
                value={feature.bevelMode ?? "chamfer"}
                onChange={(e) =>
                  update({ bevelMode: e.target.value as BevelMode })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="chamfer">斜倒角 (Chamfer)</option>
                <option value="fillet">倒圆角 (Fillet)</option>
              </select>
            </label>
            {numInput(
              "倒角半径 (1-5)",
              feature.bevelRadius ?? 2,
              (v) =>
                update({ bevelRadius: Math.max(1, Math.min(5, Math.round(v))) }),
              1,
              1,
              5
            )}
          </div>
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <span>作用棱边</span>
            <select
              value={feature.bevelEdges ?? "vertical"}
              onChange={(e) =>
                update({ bevelEdges: e.target.value as BevelEdges })
              }
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
            >
              <option value="vertical">竖直四角棱边</option>
              <option value="top">顶部外边缘</option>
              <option value="all">全部外棱边</option>
            </select>
          </label>
        </div>
      )}

      {/* Live Mirror / Radial4 Symmetry Modifier */}
      {feature.operation === "mirror" && (
        <div className="bg-slate-900/60 border border-violet-500/30 rounded-lg p-2 space-y-2">
          <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
            <span>对称模式</span>
            <select
              value={feature.mirrorMode ?? "radial4"}
              onChange={(e) =>
                update({ mirrorMode: e.target.value as MirrorMode })
              }
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
            >
              <option value="radial4">4象限旋转对称 (单格中轴)</option>
              <option value="X">沿 X 轴左右镜像</option>
              <option value="Z">沿 Z 轴前后镜像</option>
              <option value="XZ">XZ 双轴四面镜像</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {numInput("中心轴 X", feature.mirrorCenterX ?? 0, (v) =>
              update({ mirrorCenterX: v })
            )}
            {numInput("中心轴 Z", feature.mirrorCenterZ ?? 0, (v) =>
              update({ mirrorCenterZ: v })
            )}
          </div>
          <button
            onClick={() => {
              if (!composite.bounds) return;
              update({
                mirrorCenterX: Math.round(
                  (composite.bounds.minX + composite.bounds.maxX) / 2
                ),
                mirrorCenterZ: Math.round(
                  (composite.bounds.minZ + composite.bounds.maxZ) / 2
                ),
              });
            }}
            className="w-full py-1 rounded bg-violet-600/30 hover:bg-violet-600/50 border border-violet-400/40 text-[11px] text-violet-100 flex items-center justify-center gap-1"
          >
            <Crosshair className="w-3 h-3" />
            <span>自动对齐当前建筑中心</span>
          </button>
        </div>
      )}

      {/* 3D Pattern Modifier */}
      {feature.operation === "pattern" && (
        <div className="bg-slate-900/60 border border-sky-500/30 rounded-lg p-2 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
              <span>阵列类型</span>
              <select
                value={feature.patternMode ?? "linear"}
                onChange={(e) =>
                  update({ patternMode: e.target.value as PatternMode })
                }
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100"
              >
                <option value="linear">3D 线性阵列</option>
                <option value="circular">圆周阵列</option>
              </select>
            </label>
            {numInput(
              "实例数量",
              feature.patternCount ?? 3,
              (v) =>
                update({
                  patternCount: Math.max(1, Math.min(24, Math.round(v))),
                }),
              1,
              1,
              24
            )}
          </div>
          {(feature.patternMode ?? "linear") === "linear" ? (
            <div className="grid grid-cols-3 gap-1">
              {numInput("步距 X", feature.patternStepX ?? 8, (v) =>
                update({ patternStepX: v })
              )}
              {numInput("步距 Y", feature.patternStepY ?? 0, (v) =>
                update({ patternStepY: v })
              )}
              {numInput("步距 Z", feature.patternStepZ ?? 0, (v) =>
                update({ patternStepZ: v })
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                {numInput("圆心 X", feature.patternCenterX ?? 0, (v) =>
                  update({ patternCenterX: v })
                )}
                {numInput("圆心 Z", feature.patternCenterZ ?? 0, (v) =>
                  update({ patternCenterZ: v })
                )}
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={feature.patternAutoRotate ?? true}
                  onChange={(e) =>
                    update({ patternAutoRotate: e.target.checked })
                  }
                  className="accent-sky-500"
                />
                <span>自动旋转楼梯/原木朝向</span>
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
