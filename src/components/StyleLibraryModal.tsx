import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Dna,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  ArchitectRuleItem,
  formatRulesAsMarkdown,
} from "../core/architectRules";
import {
  extractStyleDnaFromBlocks,
  formatStyleDnaAsMarkdown,
} from "../core/styleDna";
import {
  ExportBlockEntry,
  importBlueprintFile,
  isTauriRuntime,
  pickImportBlueprintDialog,
  saveStyleLibraryJson,
} from "../core/tauriBridge";
import { CompositeWorld, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface StyleLibraryModalProps {
  composite: CompositeWorld;
}

type StyleTab = "dna" | "rules" | "prompt";

const RULE_CATEGORIES: ArchitectRuleItem["category"][] = [
  "人物尺度",
  "凹凸轮廓",
  "材质配色",
  "结构施工",
  "内景与夜景",
  "自定义",
];

export const StyleLibraryModal: React.FC<StyleLibraryModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showStyleModal);
  const setOpen = useEditorStore((s) => s.setShowStyleModal);
  const projectName = useEditorStore((s) => s.projectName);
  const profiles = useEditorStore((s) => s.styleDnaProfiles);
  const activeStyleDnaId = useEditorStore((s) => s.activeStyleDnaId);
  const architectRules = useEditorStore((s) => s.architectRules);
  const addStyleDnaProfile = useEditorStore((s) => s.addStyleDnaProfile);
  const removeStyleDnaProfile = useEditorStore((s) => s.removeStyleDnaProfile);
  const setActiveStyleDnaId = useEditorStore((s) => s.setActiveStyleDnaId);
  const toggleArchitectRule = useEditorStore((s) => s.toggleArchitectRule);
  const addCustomArchitectRule = useEditorStore((s) => s.addCustomArchitectRule);
  const removeCustomArchitectRule = useEditorStore(
    (s) => s.removeCustomArchitectRule
  );
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);

  const [tab, setTab] = useState<StyleTab>("dna");
  const [importing, setImporting] = useState(false);
  const [expandedAsciiId, setExpandedAsciiId] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Custom rule form state
  const [newRuleCat, setNewRuleCat] =
    useState<ArchitectRuleItem["category"]>("自定义");
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleBody, setNewRuleBody] = useState("");

  const activeDna = useMemo(
    () => profiles.find((p) => p.id === activeStyleDnaId) ?? null,
    [profiles, activeStyleDnaId]
  );

  const combinedPromptMarkdown = useMemo(() => {
    const dnaMd = activeDna ? formatStyleDnaAsMarkdown(activeDna) : null;
    return formatRulesAsMarkdown(architectRules, dnaMd);
  }, [architectRules, activeDna]);

  if (!open) return null;

  const persistLibrary = async () => {
    try {
      const data = useEditorStore.getState().exportStyleLibraryData();
      await saveStyleLibraryJson(JSON.stringify(data, null, 2));
    } catch {
      // Ignore persistence errors in non-writable environments
    }
  };

  const handleImportRealBlueprint = async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("导入外部 .litematic / .nbt 真人蓝图需要在桌面客户端运行");
      return;
    }
    const path = await pickImportBlueprintDialog();
    if (!path) return;
    setImporting(true);
    try {
      const imported = await importBlueprintFile(path);
      const allBlocks: ExportBlockEntry[] = [];
      for (const reg of imported.regions) {
        for (const b of reg.blocks) {
          allBlocks.push(b);
        }
      }
      if (allBlocks.length === 0) {
        setStatusMessage("导入的蓝图没有检测到非空气方块");
        return;
      }
      const profile = extractStyleDnaFromBlocks(
        imported.source_name,
        path,
        allBlocks,
        [imported.format.toUpperCase(), "真人参考"]
      );
      addStyleDnaProfile(profile, true);
      await persistLibrary();
    } catch (e) {
      setStatusMessage(`分析真人蓝图 DNA 失败：${String(e)}`);
    } finally {
      setImporting(false);
    }
  };

  const handleExtractFromCanvas = async () => {
    if (composite.totalBlocks === 0) {
      setStatusMessage("当前画布为空，无法提取风格 DNA");
      return;
    }
    const blocks: ExportBlockEntry[] = [];
    for (const [key, v] of composite.voxels.entries()) {
      const [x, y, z] = parseCoordKey(key);
      blocks.push({ x, y, z, block_id: v.blockId });
    }
    const profile = extractStyleDnaFromBlocks(
      `${projectName || "当前工程"}_DNA`,
      null,
      blocks,
      ["画布提取"]
    );
    addStyleDnaProfile(profile, true);
    await persistLibrary();
  };

  const handleToggleActivate = async (id: string) => {
    setActiveStyleDnaId(activeStyleDnaId === id ? null : id);
    await persistLibrary();
  };

  const handleDeleteDna = async (id: string) => {
    removeStyleDnaProfile(id);
    await persistLibrary();
  };

  const handleToggleRule = async (id: string) => {
    toggleArchitectRule(id);
    await persistLibrary();
  };

  const handleAddCustomRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleTitle.trim() || !newRuleBody.trim()) return;
    addCustomArchitectRule(newRuleTitle, newRuleBody, newRuleCat);
    setNewRuleTitle("");
    setNewRuleBody("");
    await persistLibrary();
  };

  const handleDeleteCustomRule = async (id: string) => {
    removeCustomArchitectRule(id);
    await persistLibrary();
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(combinedPromptMarkdown);
      setCopiedPrompt(true);
      setStatusMessage("已复制完整 AI 建筑规划规范 + 激活风格 DNA 提示词");
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setStatusMessage("剪贴板复制失败，请手动选中文本框内容复制");
    }
  };

  const enabledRulesCount = architectRules.filter((r) => r.enabled).length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dna className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              AI 建筑规划规则 & 真人风格 DNA 逆向学习库
            </h2>
            {activeDna && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                已激活参考：{activeDna.name}
              </span>
            )}
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-2 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2">
          <button
            onClick={() => setTab("dna")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition ${
              tab === "dna"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Dna className="w-3.5 h-3.5" />
            <span>真人风格 DNA 库 ({profiles.length})</span>
          </button>
          <button
            onClick={() => setTab("rules")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition ${
              tab === "rules"
                ? "border-sky-400 text-sky-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>
              AI 规划规则 ({enabledRulesCount}/{architectRules.length})
            </span>
          </button>
          <button
            onClick={() => setTab("prompt")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition ${
              tab === "prompt"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>一键导出 AI 提示词</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === "dna" && (
            <>
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300 leading-relaxed max-w-xl">
                  导入任意真人建筑大师的{" "}
                  <code className="text-emerald-300">.litematic / .nbt</code>{" "}
                  蓝图，自动逆向提取其
                  <strong className="text-slate-100">
                    三轴尺度、推断层高、60-30-10 色板、亚方块微雕占比（楼梯/半砖/石墙）与高频微雕组合手法
                  </strong>
                  ，通过 MCP 实时注入给 AI 参考。
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleImportRealBlueprint}
                    disabled={importing}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {importing ? "正在解析 DNA..." : "导入真人蓝图学习"}
                    </span>
                  </button>
                  <button
                    onClick={handleExtractFromCanvas}
                    disabled={composite.totalBlocks === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 disabled:opacity-40 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    <span>从当前画布提取</span>
                  </button>
                </div>
              </div>

              {profiles.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-800 rounded-lg text-slate-400 text-xs space-y-2">
                  <Dna className="w-8 h-8 mx-auto text-slate-600" />
                  <div>尚未入库任何真人风格 DNA</div>
                  <div className="text-[11px] text-slate-500">
                    点击右上角「导入真人蓝图学习」导入圣瓦西里大教堂、中世纪古堡或任意大神作品即可自动提炼规律
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {profiles.map((p) => {
                    const isActive = p.id === activeStyleDnaId;
                    const asciiOpen = expandedAsciiId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-lg border p-3.5 transition ${
                          isActive
                            ? "bg-emerald-950/25 border-emerald-500/60"
                            : "bg-slate-900/60 border-slate-800"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-100">
                                {p.name}
                              </span>
                              {isActive && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                  默认 AI 参考风格
                                </span>
                              )}
                              {p.tags.map((t) => (
                                <span
                                  key={t}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>
                                尺寸：{p.dimensions.sizeX}×{p.dimensions.sizeY}×
                                {p.dimensions.sizeZ}
                              </span>
                              <span>
                                总方块：{p.totalBlocks.toLocaleString()}
                              </span>
                              <span>材质种类：{p.uniqueBlockTypes}</span>
                              <span>
                                推断层高：
                                {p.inferredStoryHeight
                                  ? `≈${p.inferredStoryHeight}格`
                                  : "单层/不定"}
                              </span>
                              <span className="text-emerald-300 font-semibold">
                                微雕密度：{p.microDetail.detailRatioPercent}%
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => handleToggleActivate(p.id)}
                              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded border transition ${
                                isActive
                                  ? "bg-emerald-600/30 border-emerald-400 text-emerald-200"
                                  : "bg-slate-800 border-slate-700 text-slate-300 hover:border-emerald-400/60"
                              }`}
                            >
                              <Star className="w-3 h-3" />
                              <span>{isActive ? "已激活" : "设为参考"}</span>
                            </button>
                            <button
                              onClick={() => handleDeleteDna(p.id)}
                              title="删除此风格 DNA"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Micro detail breakdown */}
                        <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
                          <div className="bg-slate-950/60 rounded px-2 py-1 border border-slate-800/80">
                            <span className="text-slate-500">楼梯</span>{" "}
                            <span className="font-mono text-slate-200">
                              {p.microDetail.stairsCount}
                            </span>
                          </div>
                          <div className="bg-slate-950/60 rounded px-2 py-1 border border-slate-800/80">
                            <span className="text-slate-500">半砖</span>{" "}
                            <span className="font-mono text-slate-200">
                              {p.microDetail.slabCount}
                            </span>
                          </div>
                          <div className="bg-slate-950/60 rounded px-2 py-1 border border-slate-800/80">
                            <span className="text-slate-500">石墙</span>{" "}
                            <span className="font-mono text-slate-200">
                              {p.microDetail.wallCount}
                            </span>
                          </div>
                          <div className="bg-slate-950/60 rounded px-2 py-1 border border-slate-800/80">
                            <span className="text-slate-500">玻璃板/栏</span>{" "}
                            <span className="font-mono text-slate-200">
                              {p.microDetail.paneBarsCount}
                            </span>
                          </div>
                          <div className="bg-slate-950/60 rounded px-2 py-1 border border-slate-800/80">
                            <span className="text-slate-500">照明光源</span>{" "}
                            <span className="font-mono text-amber-300">
                              {p.microDetail.lightingCount}
                            </span>
                          </div>
                        </div>

                        {/* Palette chips */}
                        <div className="mt-2.5 space-y-1.5 text-[11px]">
                          {p.paletteSummary.dominantWalls.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-slate-500 shrink-0">
                                主体墙面：
                              </span>
                              {p.paletteSummary.dominantWalls.map((e) => (
                                <span
                                  key={e.blockId}
                                  className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700/80"
                                  title={e.blockId}
                                >
                                  {e.name}{" "}
                                  <span className="text-slate-400 font-mono">
                                    {e.percent}%
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                          {p.paletteSummary.trimsAndDetails.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-slate-500 shrink-0">
                                微雕收边：
                              </span>
                              {p.paletteSummary.trimsAndDetails
                                .slice(0, 6)
                                .map((e) => (
                                  <span
                                    key={e.blockId}
                                    className="px-1.5 py-0.5 rounded bg-sky-950/60 text-sky-200 border border-sky-800/60"
                                    title={e.blockId}
                                  >
                                    {e.name}{" "}
                                    <span className="text-sky-400 font-mono">
                                      {e.percent}%
                                    </span>
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>

                        {/* Top adjacency motifs */}
                        {p.topMotifs.length > 0 && (
                          <div className="mt-2 text-[11px] text-slate-400">
                            <span className="text-slate-500">高频微雕工法：</span>
                            {p.topMotifs
                              .slice(0, 3)
                              .map((m) => m.description)
                              .join(" · ")}
                          </div>
                        )}

                        <div className="mt-2">
                          <button
                            onClick={() =>
                              setExpandedAsciiId(asciiOpen ? null : p.id)
                            }
                            className="text-[11px] text-sky-400 hover:text-sky-300"
                          >
                            {asciiOpen ? "收起平面剖切样本 ▲" : "查看平面剖切样本 ▼"}
                          </button>
                          {asciiOpen && (
                            <pre className="mt-1.5 p-2 rounded bg-slate-950 border border-slate-800 text-[10px] leading-tight font-mono text-emerald-300 overflow-x-auto">
                              {p.sampleSliceAscii}
                            </pre>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === "rules" && (
            <>
              <div className="text-xs text-slate-400">
                勾选启用的规划规则会自动通过 MCP 工具{" "}
                <code className="text-sky-300">get_architect_rules</code>{" "}
                及 MCP Prompt 下发给 AI，约束建筑尺度、凹凸浮雕进深、微雕占比与 MC 26.3 兼容性。
              </div>

              <div className="space-y-2">
                {architectRules.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-lg border p-3 flex items-start gap-3 transition ${
                      r.enabled
                        ? "bg-slate-900/80 border-slate-700"
                        : "bg-slate-950/40 border-slate-800/70 opacity-60"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={() => handleToggleRule(r.id)}
                      className="mt-0.5 accent-sky-500 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          {r.category}
                        </span>
                        <span className="text-xs font-semibold text-slate-100">
                          {r.title}
                        </span>
                        {r.builtin && (
                          <span className="text-[10px] text-slate-500">
                            内置
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {r.rule}
                      </p>
                    </div>
                    {!r.builtin && (
                      <button
                        onClick={() => handleDeleteCustomRule(r.id)}
                        title="删除自定义规则"
                        className="p-1 text-slate-400 hover:text-rose-400 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add custom rule */}
              <form
                onSubmit={handleAddCustomRule}
                className="bg-slate-900/90 border border-slate-700 rounded-lg p-3 space-y-2.5"
              >
                <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加自定义建筑规划规则</span>
                </div>
                <div className="flex gap-2">
                  <select
                    value={newRuleCat}
                    onChange={(e) =>
                      setNewRuleCat(
                        e.target.value as ArchitectRuleItem["category"]
                      )
                    }
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400"
                  >
                    {RULE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="规则标题（例如：所有屋檐必须双层出挑并用萤石暗藏补光）"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
                  />
                </div>
                <textarea
                  value={newRuleBody}
                  onChange={(e) => setNewRuleBody(e.target.value)}
                  rows={2}
                  placeholder="详细施工规范说明..."
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!newRuleTitle.trim() || !newRuleBody.trim()}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white rounded transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>保存规则</span>
                  </button>
                </div>
              </form>
            </>
          )}

          {tab === "prompt" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-slate-400">
                  以下内容与 MCP{" "}
                  <code className="text-amber-300">get_architect_rules</code>{" "}
                  返回完全一致，也可直接复制粘贴到任意 AI 对话中使用：
                </div>
                <button
                  onClick={handleCopyPrompt}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-amber-600 hover:bg-amber-500 text-white shrink-0 transition"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>一键复制规范</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                readOnly
                value={combinedPromptMarkdown}
                rows={18}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs font-mono text-slate-200 leading-relaxed outline-none"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
