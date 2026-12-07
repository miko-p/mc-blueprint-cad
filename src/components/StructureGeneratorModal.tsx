import React, { useEffect, useState } from "react";
import {
  Dices,
  Hammer,
  Home,
  Landmark,
  Layers,
  TreePine,
  X,
} from "lucide-react";
import {
  ArchStyle,
  RoofStyle,
  TreeStyle,
  generateArch,
  generateOrganicTree,
  generateRoof,
  generateSpiralStaircase,
} from "../core/structureGenerators";
import { CompositeWorld } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface StructureGeneratorModalProps {
  composite: CompositeWorld;
}

type GenTab = "roof" | "arch" | "spiral" | "tree";

export const StructureGeneratorModal: React.FC<StructureGeneratorModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showGeneratorModal);
  const setOpen = useEditorStore((s) => s.setShowGeneratorModal);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const applyGeneratedVoxels = useEditorStore((s) => s.applyGeneratedVoxels);

  const [tab, setTab] = useState<GenTab>("roof");
  const [originX, setOriginX] = useState(0);
  const [originY, setOriginY] = useState(0);
  const [originZ, setOriginZ] = useState(0);
  const [createNewLayer, setCreateNewLayer] = useState(true);

  // Roof state
  const [roofStyle, setRoofStyle] = useState<RoofStyle>("gable");
  const [roofSpanX, setRoofSpanX] = useState(11);
  const [roofSpanZ, setRoofSpanZ] = useState(15);
  const [roofHeight, setRoofHeight] = useState(7);
  const [roofOverhang, setRoofOverhang] = useState(1);
  const [roofMainBlock, setRoofMainBlock] = useState("minecraft:deepslate_tiles");
  const [roofTrimBlock, setRoofTrimBlock] = useState("minecraft:stone_brick_stairs");

  // Arch state
  const [archStyle, setArchStyle] = useState<ArchStyle>("gothic");
  const [archAxis, setArchAxis] = useState<"X" | "Z">("X");
  const [archSpan, setArchSpan] = useState(9);
  const [archHeight, setArchHeight] = useState(10);
  const [archDepth, setArchDepth] = useState(2);
  const [archMainBlock, setArchMainBlock] = useState("minecraft:stone_bricks");

  // Spiral Staircase state
  const [spiralRadius, setSpiralRadius] = useState(3);
  const [spiralHeight, setSpiralHeight] = useState(12);
  const [spiralClockwise, setSpiralClockwise] = useState(true);
  const [spiralPillar, setSpiralPillar] = useState("minecraft:stone_bricks");
  const [spiralStep, setSpiralStep] = useState("minecraft:oak_slab");
  const [spiralRail, setSpiralRail] = useState("minecraft:oak_fence");

  // Tree state
  const [treeStyle, setTreeStyle] = useState<TreeStyle>("broadleaf");
  const [treeHeight, setTreeHeight] = useState(10);
  const [treeRadius, setTreeRadius] = useState(4);
  const [treeTrunk, setTreeTrunk] = useState("minecraft:oak_log");
  const [treeLeaf, setTreeLeaf] = useState("minecraft:oak_leaves");
  const [treeSeed, setTreeSeed] = useState(() => Math.floor(Math.random() * 9999));

  useEffect(() => {
    if (!open) return;
    if (selectionBox) {
      setOriginX(Math.round((selectionBox.minX + selectionBox.maxX) / 2));
      setOriginY(selectionBox.minY);
      setOriginZ(Math.round((selectionBox.minZ + selectionBox.maxZ) / 2));
    } else if (composite.bounds) {
      setOriginX(Math.round((composite.bounds.minX + composite.bounds.maxX) / 2));
      setOriginY(composite.bounds.minY);
      setOriginZ(Math.round((composite.bounds.minZ + composite.bounds.maxZ) / 2));
    }
  }, [open, selectionBox, composite.bounds]);

  if (!open) return null;

  const handleGenerate = (overrideSeed?: number) => {
    if (tab === "roof") {
      const voxels = generateRoof({
        originX,
        originY,
        originZ,
        style: roofStyle,
        spanX: roofSpanX,
        spanZ: roofSpanZ,
        height: roofHeight,
        overhang: roofOverhang,
        mainBlock: roofMainBlock,
        trimBlock: roofTrimBlock,
      });
      const styleLabel =
        roofStyle === "gable"
          ? "人字屋顶"
          : roofStyle === "hip"
          ? "四坡歇山顶"
          : roofStyle === "spire"
          ? "攒尖宝顶"
          : "洋葱穹顶";
      applyGeneratedVoxels(
        voxels,
        `生成${styleLabel}`,
        createNewLayer ? `生成_${styleLabel}` : undefined
      );
    } else if (tab === "arch") {
      const voxels = generateArch({
        originX,
        originY,
        originZ,
        style: archStyle,
        axis: archAxis,
        span: archSpan,
        height: archHeight,
        depth: archDepth,
        mainBlock: archMainBlock,
      });
      const styleLabel =
        archStyle === "gothic"
          ? "哥特尖拱"
          : archStyle === "flying_buttress"
          ? "飞扶壁"
          : "罗马半圆拱";
      applyGeneratedVoxels(
        voxels,
        `生成${styleLabel}`,
        createNewLayer ? `生成_${styleLabel}` : undefined
      );
    } else if (tab === "spiral") {
      const voxels = generateSpiralStaircase({
        originX,
        originY,
        originZ,
        radius: spiralRadius,
        height: spiralHeight,
        clockwise: spiralClockwise,
        pillarBlock: spiralPillar,
        stepSlabBlock: spiralStep,
        railingBlock: spiralRail,
      });
      applyGeneratedVoxels(
        voxels,
        "生成螺旋楼梯",
        createNewLayer ? "生成_螺旋楼梯" : undefined
      );
    } else {
      const usedSeed = overrideSeed ?? treeSeed;
      const voxels = generateOrganicTree({
        originX,
        originY,
        originZ,
        style: treeStyle,
        height: treeHeight,
        canopyRadius: treeRadius,
        trunkBlock: treeTrunk,
        leafBlock: treeLeaf,
        seed: usedSeed,
      });
      applyGeneratedVoxels(
        voxels,
        "生成自然树木",
        createNewLayer ? "生成_自然树木" : undefined
      );
    }
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              建筑构件参数化生成器（屋顶 / 拱门 / 螺旋楼梯 / 自然树木）
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-4 pt-2 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2 text-xs">
          {(
            [
              { id: "roof", label: "屋顶/穹顶", icon: <Home className="w-3.5 h-3.5" /> },
              { id: "arch", label: "拱门/飞扶壁", icon: <Landmark className="w-3.5 h-3.5" /> },
              { id: "spiral", label: "螺旋楼梯", icon: <Layers className="w-3.5 h-3.5" /> },
              { id: "tree", label: "自然树木", icon: <TreePine className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition ${
                tab === t.id
                  ? "border-amber-400 text-amber-300 font-semibold"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Shared Anchor Position */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">生成锚点 (X, Y, Z)：</span>
              <input
                type="number"
                value={originX}
                onChange={(e) => setOriginX(Number(e.target.value) || 0)}
                className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 font-mono text-center text-rose-200"
              />
              <input
                type="number"
                value={originY}
                onChange={(e) => setOriginY(Number(e.target.value) || 0)}
                className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 font-mono text-center text-emerald-200"
              />
              <input
                type="number"
                value={originZ}
                onChange={(e) => setOriginZ(Number(e.target.value) || 0)}
                className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 font-mono text-center text-sky-200"
              />
            </div>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={createNewLayer}
                onChange={(e) => setCreateNewLayer(e.target.checked)}
                className="accent-amber-400"
              />
              <span>自动放到独立新图层</span>
            </label>
          </div>

          {tab === "roof" && (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "gable", label: "人字坡顶" },
                    { id: "hip", label: "四坡歇山顶" },
                    { id: "spire", label: "攒尖宝顶" },
                    { id: "onion_dome", label: "洋葱穹顶" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setRoofStyle(st.id)}
                    className={`py-1.5 rounded border ${
                      roofStyle === st.id
                        ? "bg-amber-500/20 border-amber-400 text-amber-200 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">X 跨度</label>
                  <input
                    type="number"
                    min={3}
                    max={64}
                    value={roofSpanX}
                    onChange={(e) => setRoofSpanX(Number(e.target.value) || 9)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Z 进深</label>
                  <input
                    type="number"
                    min={3}
                    max={64}
                    value={roofSpanZ}
                    onChange={(e) => setRoofSpanZ(Number(e.target.value) || 13)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">屋顶高度</label>
                  <input
                    type="number"
                    min={2}
                    max={48}
                    value={roofHeight}
                    onChange={(e) => setRoofHeight(Number(e.target.value) || 6)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">挑檐 (0~3)</label>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={roofOverhang}
                    onChange={(e) => setRoofOverhang(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">主屋面方块 ID</label>
                  <input
                    value={roofMainBlock}
                    onChange={(e) => setRoofMainBlock(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">收边/肋条方块 ID</label>
                  <input
                    value={roofTrimBlock}
                    onChange={(e) => setRoofTrimBlock(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === "arch" && (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "semicircular", label: "半圆罗马拱" },
                    { id: "gothic", label: "哥特尖券拱" },
                    { id: "flying_buttress", label: "哥特飞扶壁" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setArchStyle(st.id)}
                    className={`py-1.5 rounded border ${
                      archStyle === st.id
                        ? "bg-amber-500/20 border-amber-400 text-amber-200 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">跨度方向</label>
                  <select
                    value={archAxis}
                    onChange={(e) => setArchAxis(e.target.value as "X" | "Z")}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="X">沿 X 轴</option>
                    <option value="Z">沿 Z 轴</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">跨度 (格)</label>
                  <input
                    type="number"
                    min={3}
                    max={48}
                    value={archSpan}
                    onChange={(e) => setArchSpan(Number(e.target.value) || 7)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">总高度</label>
                  <input
                    type="number"
                    min={3}
                    max={48}
                    value={archHeight}
                    onChange={(e) => setArchHeight(Number(e.target.value) || 8)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">厚度 (进深)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={archDepth}
                    onChange={(e) => setArchDepth(Number(e.target.value) || 2)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">主石材方块 ID（自动推导配套倒置楼梯）</label>
                <input
                  value={archMainBlock}
                  onChange={(e) => setArchMainBlock(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                />
              </div>
            </div>
          )}

          {tab === "spiral" && (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">楼梯半径 (2~8)</label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={spiralRadius}
                    onChange={(e) => setSpiralRadius(Number(e.target.value) || 3)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">垂直总高 (格)</label>
                  <input
                    type="number"
                    min={3}
                    max={48}
                    value={spiralHeight}
                    onChange={(e) => setSpiralHeight(Number(e.target.value) || 12)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">盘旋方向</label>
                  <select
                    value={spiralClockwise ? "cw" : "ccw"}
                    onChange={(e) => setSpiralClockwise(e.target.value === "cw")}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="cw">顺时针上行</option>
                    <option value="ccw">逆时针上行</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">中心柱方块</label>
                  <input
                    value={spiralPillar}
                    onChange={(e) => setSpiralPillar(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">踏步半砖</label>
                  <input
                    value={spiralStep}
                    onChange={(e) => setSpiralStep(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">外圈栏杆</label>
                  <input
                    value={spiralRail}
                    onChange={(e) => setSpiralRail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === "tree" && (
            <div className="space-y-3 bg-slate-900/70 border border-slate-800 rounded-lg p-3">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: "broadleaf",
                      label: "自然阔叶橡树",
                      trunk: "minecraft:oak_log",
                      leaf: "minecraft:oak_leaves",
                    },
                    {
                      id: "pine",
                      label: "多层针叶松柏",
                      trunk: "minecraft:spruce_log",
                      leaf: "minecraft:spruce_leaves",
                    },
                    {
                      id: "weeping",
                      label: "垂枝樱花/柳树",
                      trunk: "minecraft:cherry_log",
                      leaf: "minecraft:cherry_leaves",
                    },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setTreeStyle(st.id);
                      setTreeTrunk(st.trunk);
                      setTreeLeaf(st.leaf);
                    }}
                    className={`py-1.5 rounded border ${
                      treeStyle === st.id
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">树高 (5~28)</label>
                  <input
                    type="number"
                    min={5}
                    max={28}
                    value={treeHeight}
                    onChange={(e) => setTreeHeight(Number(e.target.value) || 10)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">树冠半径 (2~9)</label>
                  <input
                    type="number"
                    min={2}
                    max={9}
                    value={treeRadius}
                    onChange={(e) => setTreeRadius(Number(e.target.value) || 4)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">随机形态种子</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      value={treeSeed}
                      onChange={(e) => setTreeSeed(Number(e.target.value) || 1)}
                      className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                    />
                    <button
                      onClick={() => setTreeSeed(Math.floor(Math.random() * 99999))}
                      className="px-2 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                      title="随机种子"
                    >
                      <Dices className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">树干方块 ID</label>
                  <input
                    value={treeTrunk}
                    onChange={(e) => setTreeTrunk(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">树叶方块 ID</label>
                  <input
                    value={treeLeaf}
                    onChange={(e) => setTreeLeaf(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono"
                  />
                </div>
              </div>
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
            onClick={() => handleGenerate()}
            className="px-4 py-1.5 text-xs font-medium rounded bg-amber-600 hover:bg-amber-500 text-white transition"
          >
            生成到画布（支持 Ctrl+Z 撤回）
          </button>
        </div>
      </div>
    </div>
  );
};
