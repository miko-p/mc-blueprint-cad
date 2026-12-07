import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Box,
  ChevronDown,
  ClipboardList,
  Columns2,
  Dices,
  Dna,
  Download,
  FileImage,
  FilePlus2,
  FolderOpen,
  Grid2x2,
  Hammer,
  HelpCircle,
  History,
  Image as ImageIcon,
  Layers2,
  PanelLeft,
  PanelRight,
  Redo2,
  RefreshCw,
  Save,
  Sparkles,
  Undo2,
  Upload,
  Wrench,
} from "lucide-react";
import { RenderStyle } from "../core/mesher";
import { ViewLayout, useEditorStore } from "../store/editorStore";

interface ToolbarProps {
  onOpenProject: () => void;
  onOpenRecentProject: (path: string) => void;
  onSaveProject: () => void;
  onImportBlueprint: () => void;
  onOpenTemplates: () => void;
  onOpenHelp: () => void;
  onOpenAiBridge: () => void;
  aiBridgeEnabled: boolean;
}

type OpenMenu = null | "file" | "render" | "tools" | "ai";

export const Toolbar: React.FC<ToolbarProps> = ({
  onOpenProject,
  onOpenRecentProject,
  onSaveProject,
  onImportBlueprint,
  onOpenTemplates,
  onOpenHelp,
  onOpenAiBridge,
  aiBridgeEnabled,
}) => {
  const projectName = useEditorStore((s) => s.projectName);
  const setProjectMeta = useEditorStore((s) => s.setProjectMeta);
  const newProject = useEditorStore((s) => s.newProject);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const undoStack = useEditorStore((s) => s.undoStack);
  const redoStack = useEditorStore((s) => s.redoStack);
  const undoLen = undoStack.length;
  const redoLen = redoStack.length;
  const lastUndoLabel = undoLen > 0 ? undoStack[undoLen - 1].label : "";
  const lastRedoLabel = redoLen > 0 ? redoStack[redoLen - 1].label : "";
  const viewLayout = useEditorStore((s) => s.viewLayout);
  const setViewLayout = useEditorStore((s) => s.setViewLayout);
  const renderStyle = useEditorStore((s) => s.renderStyle);
  const setRenderStyle = useEditorStore((s) => s.setRenderStyle);
  const resourcePack = useEditorStore((s) => s.resourcePack);
  const setShowResourceModal = useEditorStore((s) => s.setShowResourceModal);
  const setShowExportModal = useEditorStore((s) => s.setShowExportModal);
  const setShowBomModal = useEditorStore((s) => s.setShowBomModal);
  const setShowStyleModal = useEditorStore((s) => s.setShowStyleModal);
  const setShowReplaceModal = useEditorStore((s) => s.setShowReplaceModal);
  const setShowRandomizeModal = useEditorStore((s) => s.setShowRandomizeModal);
  const setShowHealthModal = useEditorStore((s) => s.setShowHealthModal);
  const setShowGeneratorModal = useEditorStore((s) => s.setShowGeneratorModal);
  const setShowPosterModal = useEditorStore((s) => s.setShowPosterModal);
  const activeStyleDnaId = useEditorStore((s) => s.activeStyleDnaId);
  const recentProjectPaths = useEditorStore((s) => s.recentProjectPaths);
  const showLeftSidebar = useEditorStore((s) => s.showLeftSidebar);
  const showRightSidebar = useEditorStore((s) => s.showRightSidebar);
  const toggleLeftSidebar = useEditorStore((s) => s.toggleLeftSidebar);
  const toggleRightSidebar = useEditorStore((s) => s.toggleRightSidebar);

  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [openMenu]);

  const toggleMenu = (m: Exclude<OpenMenu, null>) =>
    setOpenMenu((prev) => (prev === m ? null : m));

  const renderLabel: Record<RenderStyle, string> = {
    textured: "原版材质",
    clay: "白模AO",
    blueprint: "蓝图线框",
  };

  const layoutBtn = (id: ViewLayout, label: string, icon: React.ReactNode) => (
    <button
      onClick={() => setViewLayout(id)}
      title={label}
      className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition ${
        viewLayout === id
          ? "bg-sky-500/25 text-sky-300 border border-sky-400/50 font-medium"
          : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 border border-transparent"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <header
      ref={headerRef}
      className="h-11 bg-[#0f172a] border-b border-slate-800/90 px-2.5 flex items-center justify-between gap-2 shrink-0 select-none"
    >
      {/* Left Zone: Sidebar Toggle + Brand + File Menu + Project Name + Undo/Redo */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          onClick={toggleLeftSidebar}
          title={showLeftSidebar ? "折叠左侧图层/基准面栏 (F1 专注画布)" : "展开左侧图层/基准面栏"}
          className={`p-1.5 rounded transition ${
            showLeftSidebar
              ? "text-sky-300 bg-sky-500/15 hover:bg-sky-500/25"
              : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="w-6 h-6 rounded bg-sky-500/20 border border-sky-400/50 flex items-center justify-center text-sky-400 font-bold text-[11px] shrink-0">
          MC
        </div>

        {/* File Dropdown Menu */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("file")}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition ${
              openMenu === "file"
                ? "bg-slate-800 text-sky-300"
                : "text-slate-200 hover:bg-slate-800/80"
            }`}
          >
            <span>文件</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === "file" && (
            <div className="absolute left-0 top-full mt-1.5 w-64 bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl z-50 py-1.5 text-xs">
              <button
                onClick={() => {
                  setOpenMenu(null);
                  newProject();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-slate-200 hover:bg-sky-500/20 hover:text-sky-200"
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className="w-3.5 h-3.5 text-slate-400" />
                  新建空白工程
                </span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  onOpenTemplates();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-amber-200 hover:bg-amber-500/15"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  内置建筑模板库
                </span>
              </button>

              <div className="my-1 border-t border-slate-800" />

              <button
                onClick={() => {
                  setOpenMenu(null);
                  onOpenProject();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-slate-200 hover:bg-sky-500/20"
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                  打开工程 (.mcbcad)
                </span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  onSaveProject();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-slate-200 hover:bg-sky-500/20"
              >
                <span className="flex items-center gap-2">
                  <Save className="w-3.5 h-3.5 text-sky-400" />
                  保存工程
                </span>
                <span className="text-[10px] font-mono text-slate-500">Ctrl+S</span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  onImportBlueprint();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-emerald-200 hover:bg-emerald-500/15"
              >
                <span className="flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  导入蓝图 (.litematic / .nbt)
                </span>
              </button>

              {recentProjectPaths.length > 0 && (
                <>
                  <div className="my-1 border-t border-slate-800" />
                  <div className="px-3 py-1 text-[10px] text-slate-500 flex items-center gap-1">
                    <History className="w-3 h-3" />
                    <span>最近工程</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    {recentProjectPaths.map((p) => {
                      const base = p.split(/[\\/]/).pop() || p;
                      return (
                        <button
                          key={p}
                          onClick={() => {
                            setOpenMenu(null);
                            onOpenRecentProject(p);
                          }}
                          title={p}
                          className="w-full text-left px-3 py-1 text-slate-300 hover:bg-sky-500/20 hover:text-sky-200 truncate block"
                        >
                          {base}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <input
          value={projectName}
          onChange={(e) => setProjectMeta(e.target.value)}
          className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 focus:border-sky-400 outline-none rounded px-2 py-1 text-xs text-slate-100 w-36 transition"
          title="工程名称"
        />

        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-800">
          <button
            onClick={undo}
            disabled={undoLen === 0}
            title={undoLen > 0 ? `撤回：${lastUndoLabel} (Ctrl+Z)` : "撤回 (Ctrl+Z)"}
            className="flex items-center gap-1 px-1.5 py-1 text-xs rounded hover:bg-slate-800 text-slate-200 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Undo2 className="w-3.5 h-3.5 text-sky-400" />
            {undoLen > 0 && (
              <span className="text-[10px] font-mono text-sky-300">{undoLen}</span>
            )}
          </button>
          <button
            onClick={redo}
            disabled={redoLen === 0}
            title={redoLen > 0 ? `重做：${lastRedoLabel} (Ctrl+Y)` : "重做 (Ctrl+Y)"}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-200 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Redo2 className="w-3.5 h-3.5 text-sky-400" />
          </button>
        </div>
      </div>

      {/* Center Zone: Clean Viewport Switcher + Compact Render Style Pill */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5 bg-slate-900/90 p-0.5 rounded-md border border-slate-800">
          {layoutBtn("split", "双视口", <Columns2 className="w-3.5 h-3.5" />)}
          {layoutBtn("2d", "2D", <Grid2x2 className="w-3.5 h-3.5" />)}
          {layoutBtn("3d", "3D", <Box className="w-3.5 h-3.5" />)}
        </div>

        <div className="relative hidden sm:block">
          <button
            onClick={() => toggleMenu("render")}
            title="切换渲染风格（原版材质 / 白模AO / 蓝图线框）"
            className="flex items-center gap-1 px-2 py-1 text-xs rounded-md bg-slate-900/90 border border-slate-800 hover:border-slate-700 text-slate-300 transition"
          >
            <Layers2 className="w-3.5 h-3.5 text-sky-400" />
            <span>{renderLabel[renderStyle]}</span>
            <ChevronDown className="w-3 h-3 text-slate-500" />
          </button>
          {openMenu === "render" && (
            <div className="absolute left-0 top-full mt-1.5 w-36 bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl z-50 py-1 text-xs">
              {(["textured", "clay", "blueprint"] as RenderStyle[]).map((st) => (
                <button
                  key={st}
                  onClick={() => {
                    setRenderStyle(st);
                    setOpenMenu(null);
                  }}
                  className={`w-full text-left px-3 py-1.5 transition ${
                    renderStyle === st
                      ? "bg-sky-500/20 text-sky-300 font-medium"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {renderLabel[st]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Zone: Tools Menu + AI Menu + Resource Pack + Export CTA + Help + Right Sidebar Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Tools Dropdown */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("tools")}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded border transition ${
              openMenu === "tools"
                ? "bg-slate-800 border-sky-400/50 text-sky-200"
                : "bg-slate-900/80 border-slate-800 hover:border-slate-700 text-slate-200"
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-400" />
            <span>工具箱</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === "tools" && (
            <div className="absolute right-0 top-full mt-1.5 w-60 bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl z-50 py-1.5 text-xs">
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowGeneratorModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-amber-500/15 hover:text-amber-200"
              >
                <Hammer className="w-3.5 h-3.5 text-amber-400" />
                <span>建筑构件生成器（屋顶/拱门/树）</span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowRandomizeModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-teal-500/15 hover:text-teal-200"
              >
                <Dices className="w-3.5 h-3.5 text-teal-400" />
                <span>同色系墙体材质随机化</span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowReplaceModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-sky-500/15 hover:text-sky-200"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
                <span>批量替换方块材质</span>
              </button>

              <div className="my-1 border-t border-slate-800" />

              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowHealthModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-emerald-500/15 hover:text-emerald-200"
              >
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>3D 建筑结构与美学体检</span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowBomModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-sky-500/15 hover:text-sky-200"
              >
                <ClipboardList className="w-3.5 h-3.5 text-sky-400" />
                <span>BOM 工程材料清单</span>
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowPosterModal(true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-slate-200 hover:bg-sky-500/15 hover:text-sky-200"
              >
                <FileImage className="w-3.5 h-3.5 text-sky-300" />
                <span>高清工程海报 / 分层施工图册</span>
              </button>
            </div>
          )}
        </div>

        {/* AI Dropdown */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("ai")}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border transition ${
              aiBridgeEnabled
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20"
                : "bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                aiBridgeEnabled ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <Bot className="w-3.5 h-3.5" />
            <span>AI</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {openMenu === "ai" && (
            <div className="absolute right-0 top-full mt-1.5 w-60 bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl z-50 py-1.5 text-xs">
              <button
                onClick={() => {
                  setOpenMenu(null);
                  setShowStyleModal(true);
                }}
                className="w-full px-3 py-2 flex items-center justify-between text-slate-200 hover:bg-emerald-500/15 hover:text-emerald-200"
              >
                <span className="flex items-center gap-2">
                  <Dna className="w-3.5 h-3.5 text-emerald-400" />
                  规划规范 & 真人风格 DNA 库
                </span>
                {activeStyleDnaId && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                )}
              </button>
              <button
                onClick={() => {
                  setOpenMenu(null);
                  onOpenAiBridge();
                }}
                className="w-full px-3 py-2 flex items-center justify-between text-slate-200 hover:bg-sky-500/15 hover:text-sky-200"
              >
                <span className="flex items-center gap-2">
                  <Bot className="w-3.5 h-3.5 text-sky-400" />
                  AI MCP 实时桥接与日志
                </span>
                <span className="text-[10px] text-emerald-400">
                  {aiBridgeEnabled ? "在线" : "关闭"}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Resource Pack Status */}
        <button
          onClick={() => setShowResourceModal(true)}
          className={`flex items-center gap-1.5 px-2 py-1 text-xs rounded border transition ${
            resourcePack.loaded
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20"
              : "bg-slate-900/80 border-slate-800 text-slate-300 hover:border-sky-400/60"
          }`}
          title="加载或更换本机 MC 原版资源包 (.jar / .zip)"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span className="max-w-20 truncate hidden lg:inline">
            {resourcePack.loaded ? `${resourcePack.sourceName}` : "材质包"}
          </span>
        </button>

        {/* Primary Export CTA */}
        <button
          onClick={() => setShowExportModal(true)}
          className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white rounded shadow-sm transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>导出蓝图</span>
        </button>

        <button
          onClick={onOpenHelp}
          title="快捷键与工作流速查手册"
          className="p-1.5 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          onClick={toggleRightSidebar}
          title={showRightSidebar ? "折叠右侧工具与方块库栏 (F1 专注画布)" : "展开右侧工具与方块库栏"}
          className={`p-1.5 rounded transition ${
            showRightSidebar
              ? "text-sky-300 bg-sky-500/15 hover:bg-sky-500/25"
              : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
