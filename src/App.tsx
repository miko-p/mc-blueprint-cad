import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toolbar } from "./components/Toolbar";
import { CommandRibbon } from "./components/CommandRibbon";
import { LeftSidebar } from "./components/LeftSidebar";
import { RightPanel } from "./components/RightPanel";
import { Viewport2D } from "./components/Viewport2D";
import { Viewport3D } from "./components/Viewport3D";
import { ResourcePackModal } from "./components/ResourcePackModal";
import { ExportLitematicModal } from "./components/ExportLitematicModal";
import { BomModal } from "./components/BomModal";
import { TemplateGalleryModal } from "./components/TemplateGalleryModal";
import { HelpModal } from "./components/HelpModal";
import { AiBridgeModal } from "./components/AiBridgeModal";
import { StyleLibraryModal } from "./components/StyleLibraryModal";
import { MaterialReplaceModal } from "./components/MaterialReplaceModal";
import { RandomizeSurfaceModal } from "./components/RandomizeSurfaceModal";
import { ArrayModal } from "./components/ArrayModal";
import { HealthInspectorModal } from "./components/HealthInspectorModal";
import { StructureGeneratorModal } from "./components/StructureGeneratorModal";
import { PosterExportModal } from "./components/PosterExportModal";
import { executeMcpTool } from "./core/mcpExecutor";
import { StyleLibraryData } from "./core/styleDna";
import { compositeLayers } from "./core/voxelEngine";
import { TextureAtlasData, buildTextureAtlas } from "./core/mesher";
import {
  McpBridgeStatus,
  ProjectPayload,
  checkAutosaveExists,
  clearAutosaveProject,
  getMcpBridgeStatus,
  importBlueprintFile,
  isTauriRuntime,
  listenMcpRpcRequests,
  loadAutosaveProject,
  loadMcbcadProject,
  loadStyleLibraryJson,
  pickImportBlueprintDialog,
  pickOpenProjectDialog,
  pickSaveProjectDialog,
  respondMcpRpc,
  saveAutosaveProject,
  saveMcbcadProject,
} from "./core/tauriBridge";
import { useEditorStore } from "./store/editorStore";

export const App: React.FC = () => {
  const layers = useEditorStore((s) => s.layers);
  const layerVoxels = useEditorStore((s) => s.layerVoxels);
  const layerFeatures = useEditorStore((s) => s.layerFeatures);
  const voxelRevision = useEditorStore((s) => s.voxelRevision);
  const viewLayout = useEditorStore((s) => s.viewLayout);
  const showLeftSidebar = useEditorStore((s) => s.showLeftSidebar);
  const showRightSidebar = useEditorStore((s) => s.showRightSidebar);
  const resourcePack = useEditorStore((s) => s.resourcePack);
  const statusMessage = useEditorStore((s) => s.statusMessage);
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);
  const setProjectMeta = useEditorStore((s) => s.setProjectMeta);
  const hydrateProject = useEditorStore((s) => s.hydrateProject);

  // Compute composited world whenever layers, voxels, or parametric features change
  const composite = useMemo(() => {
    void voxelRevision;
    return compositeLayers(layers, layerVoxels, layerFeatures);
  }, [layers, layerVoxels, layerFeatures, voxelRevision]);

  // Build shared Three.js Texture Atlas whenever loaded MC textures change
  const [atlas, setAtlas] = useState<TextureAtlasData | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAiBridge, setShowAiBridge] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<McpBridgeStatus | null>(null);
  const [hasAutosave, setHasAutosave] = useState(false);
  const compositeRef = useRef(composite);
  compositeRef.current = composite;

  const buildCurrentProjectPayload = useCallback((): ProjectPayload => {
    const state = useEditorStore.getState();
    return {
      manifest: {
        format_version: 1,
        project_name: state.projectName,
        mc_version: state.mcVersion,
        mc_data_version: state.mcDataVersion,
        saved_at: new Date().toISOString(),
      },
      datums_json: JSON.stringify(state.datums),
      layers_json: JSON.stringify(state.layers),
      voxels_json: JSON.stringify(state.layerVoxels),
      features_json: JSON.stringify(state.layerFeatures),
      prefabs_json: JSON.stringify(state.prefabs),
      references_json: JSON.stringify(state.referenceImages),
    };
  }, []);

  // Hydrate persisted AI Style DNA Library & check for crash-recovery autosave on startup
  useEffect(() => {
    loadStyleLibraryJson()
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as StyleLibraryData;
        if (parsed && typeof parsed === "object") {
          useEditorStore.getState().hydrateStyleLibrary(parsed);
        }
      })
      .catch(() => {});

    if (isTauriRuntime()) {
      checkAutosaveExists()
        .then((exists) => setHasAutosave(exists))
        .catch(() => {});
    }
  }, []);

  // Periodic 90s auto-save protection for unsaved edits in desktop runtime
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const timer = window.setInterval(() => {
      const state = useEditorStore.getState();
      if (
        state.voxelRevision !== state.lastSavedRevision &&
        compositeRef.current.totalBlocks > 0
      ) {
        saveAutosaveProject(buildCurrentProjectPayload()).catch(() => {});
      }
    }, 90_000);
    return () => window.clearInterval(timer);
  }, [buildCurrentProjectPayload]);

  // Connect live AI MCP RPC Bridge listener
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    getMcpBridgeStatus()
      .then((st) => setBridgeStatus(st))
      .catch(() => {});

    listenMcpRpcRequests(async (req) => {
      const resp = await executeMcpTool(req.tool, req.args);
      await respondMcpRpc(req.id, resp);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);
  useEffect(() => {
    let active = true;
    buildTextureAtlas(resourcePack.textures).then((built) => {
      if (!active) {
        built.texture.dispose();
        return;
      }
      setAtlas((prev) => {
        prev?.texture.dispose();
        return built;
      });
    });
    return () => {
      active = false;
    };
  }, [resourcePack.textures]);

  const handleSaveProject = useCallback(async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("保存 .mcbcad 工程需要在 Tauri 桌面客户端运行");
      return;
    }
    const state = useEditorStore.getState();
    const targetPath =
      state.projectPath || (await pickSaveProjectDialog(state.projectName));
    if (!targetPath) return;

    try {
      await saveMcbcadProject(targetPath, buildCurrentProjectPayload());
      setProjectMeta(state.projectName, targetPath);
      useEditorStore.getState().addRecentProjectPath(targetPath);
      useEditorStore.getState().markProjectSaved();
      clearAutosaveProject().catch(() => {});
      setHasAutosave(false);
      setStatusMessage(`已保存工程：${targetPath}`);
    } catch (e) {
      setStatusMessage(`保存失败：${String(e)}`);
    }
  }, [buildCurrentProjectPayload, setProjectMeta, setStatusMessage]);

  const openProjectAtPath = useCallback(
    async (path: string) => {
      try {
        const payload = await loadMcbcadProject(path);
        hydrateProject({
          projectName: payload.manifest.project_name,
          projectPath: path,
          mcVersion: payload.manifest.mc_version,
          mcDataVersion: payload.manifest.mc_data_version,
          datums: JSON.parse(payload.datums_json),
          layers: JSON.parse(payload.layers_json),
          layerVoxels: JSON.parse(payload.voxels_json),
          layerFeatures: payload.features_json
            ? JSON.parse(payload.features_json)
            : {},
          prefabs: payload.prefabs_json
            ? JSON.parse(payload.prefabs_json)
            : undefined,
          referenceImages: payload.references_json
            ? JSON.parse(payload.references_json)
            : [],
        });
        useEditorStore.getState().addRecentProjectPath(path);
        useEditorStore.getState().markProjectSaved();
      } catch (e) {
        setStatusMessage(`打开工程失败：${String(e)}`);
      }
    },
    [hydrateProject, setStatusMessage]
  );

  const handleOpenProject = useCallback(async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("打开 .mcbcad 工程需要在 Tauri 桌面客户端运行");
      return;
    }
    const path = await pickOpenProjectDialog();
    if (!path) return;
    await openProjectAtPath(path);
  }, [openProjectAtPath, setStatusMessage]);

  const handleRestoreAutosave = useCallback(async () => {
    try {
      const payload = await loadAutosaveProject();
      if (!payload) {
        setHasAutosave(false);
        return;
      }
      hydrateProject({
        projectName: payload.manifest.project_name,
        projectPath: null,
        mcVersion: payload.manifest.mc_version,
        mcDataVersion: payload.manifest.mc_data_version,
        datums: JSON.parse(payload.datums_json),
        layers: JSON.parse(payload.layers_json),
        layerVoxels: JSON.parse(payload.voxels_json),
        layerFeatures: payload.features_json
          ? JSON.parse(payload.features_json)
          : {},
        prefabs: payload.prefabs_json ? JSON.parse(payload.prefabs_json) : undefined,
        referenceImages: payload.references_json
          ? JSON.parse(payload.references_json)
          : [],
      });
      setHasAutosave(false);
      setStatusMessage(
        `已恢复上次自动备份快照（备份时间：${payload.manifest.saved_at}）`
      );
    } catch (e) {
      setStatusMessage(`恢复自动备份失败：${String(e)}`);
    }
  }, [hydrateProject, setStatusMessage]);

  const handleDismissAutosave = useCallback(async () => {
    setHasAutosave(false);
    await clearAutosaveProject().catch(() => {});
  }, []);

  const handleImportBlueprint = useCallback(async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("导入 .litematic / .nbt 蓝图需要在 Tauri 桌面客户端运行");
      return;
    }
    const path = await pickImportBlueprintDialog();
    if (!path) return;
    try {
      const imported = await importBlueprintFile(path);
      useEditorStore
        .getState()
        .importRegionsAsLayers(imported.source_name, imported.regions);
    } catch (e) {
      setStatusMessage(`导入蓝图失败：${String(e)}`);
    }
  }, [setStatusMessage]);

  // Global CAD Keyboard Shortcuts (uses e.code so Chinese IME never blocks Ctrl+Z / hotkeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");

      const store = useEditorStore.getState();

      // Allow Ctrl+Z / Ctrl+Y / Ctrl+S unless user is actively typing in a text input
      if ((e.ctrlKey || e.metaKey) && (e.code === "KeyZ" || e.key.toLowerCase() === "z")) {
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
          return;
        }
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.code === "KeyY" || e.key.toLowerCase() === "y")) {
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
          return;
        }
        e.preventDefault();
        store.redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.code === "KeyS" || e.key.toLowerCase() === "s")) {
        e.preventDefault();
        handleSaveProject();
        return;
      }

      // Clipboard Copy / Cut / Paste shortcuts
      if ((e.ctrlKey || e.metaKey) && !isTextInput) {
        if (e.code === "KeyC") {
          e.preventDefault();
          store.copySelection(composite);
          return;
        }
        if (e.code === "KeyX") {
          e.preventDefault();
          store.cutSelection(composite);
          return;
        }
        if (e.code === "KeyV") {
          e.preventDefault();
          store.beginPasteMode();
          return;
        }
      }

      if (e.code === "F1") {
        e.preventDefault();
        store.toggleZenMode();
        return;
      }

      if (isTextInput || e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.code) {
        case "KeyB":
          store.setActiveTool("brush");
          break;
        case "KeyE":
          store.setActiveTool("eraser");
          break;
        case "KeyX":
          store.setActiveTool("box_erase");
          break;
        case "KeyM":
          store.setActiveTool("select");
          break;
        case "KeyL":
          store.setActiveTool("line");
          break;
        case "KeyR":
          store.setActiveTool("rect");
          break;
        case "KeyC":
          store.setActiveTool("circle");
          break;
        case "KeyI":
          store.setActiveTool("eyedropper");
          break;
        case "Delete":
        case "Backspace":
          if (store.selectionBox) {
            e.preventDefault();
            store.deleteSelection();
          }
          break;
        case "Escape":
          store.setSelectionBox(null);
          if (store.activeTool === "paste" || store.activeTool === "select") {
            store.setActiveTool("brush");
          }
          break;
        case "BracketLeft":
          store.nudgeActiveDatumOffset(-1);
          break;
        case "BracketRight":
          store.nudgeActiveDatumOffset(1);
          break;
        case "Tab":
          e.preventDefault();
          if (store.activeTool === "paste") {
            store.rotateClipboardCW();
          } else if (store.activeTool === "prefab") {
            store.rotatePrefabStamp();
          } else {
            store.rotateSelectedBlockOrientation();
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSaveProject, composite]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0b1220] text-slate-100 overflow-hidden">
      <Toolbar
        onOpenProject={handleOpenProject}
        onOpenRecentProject={openProjectAtPath}
        onSaveProject={handleSaveProject}
        onImportBlueprint={handleImportBlueprint}
        onOpenTemplates={() => setShowTemplates(true)}
        onOpenHelp={() => setShowHelp(true)}
        onOpenAiBridge={() => setShowAiBridge(true)}
        aiBridgeEnabled={bridgeStatus?.enabled ?? true}
      />

      <CommandRibbon />

      {hasAutosave && (
        <div className="bg-amber-950/75 border-b border-amber-500/40 px-4 py-1.5 flex items-center justify-between gap-3 text-xs text-amber-200 shrink-0">
          <span>
            检测到上次退出前存在未手动保存的工程自动备份快照，是否立即恢复？
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRestoreAutosave}
              className="px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-medium transition"
            >
              恢复未保存快照
            </button>
            <button
              onClick={handleDismissAutosave}
              className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition"
            >
              忽略并清理
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showLeftSidebar && <LeftSidebar />}

        {/* Central Synchronized Dual / Single Viewport */}
        <main className="flex-1 flex min-w-0 min-h-0 bg-[#080f1d]">
          {(viewLayout === "split" || viewLayout === "2d") && (
            <div
              className={`min-w-0 min-h-0 ${
                viewLayout === "split"
                  ? "w-1/2 border-r border-slate-800"
                  : "w-full"
              }`}
            >
              <Viewport2D composite={composite} />
            </div>
          )}

          {(viewLayout === "split" || viewLayout === "3d") && (
            <div
              className={`min-w-0 min-h-0 ${
                viewLayout === "split" ? "w-1/2" : "w-full"
              }`}
            >
              <Viewport3D composite={composite} atlas={atlas} />
            </div>
          )}
        </main>

        {showRightSidebar && <RightPanel composite={composite} />}
      </div>

      {/* Bottom Engineering Status Bar */}
      <footer className="h-6 bg-[#0a101d] border-t border-slate-800 px-3 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
        <span className="truncate">{statusMessage}</span>
        <div className="flex items-center gap-3 font-mono shrink-0">
          <span className="hidden md:inline text-slate-500">F1 专注画布</span>
          <span>
            {composite.bounds
              ? `${composite.bounds.sizeX}×${composite.bounds.sizeY}×${composite.bounds.sizeZ}`
              : "0×0×0"}
          </span>
          <span>{composite.totalBlocks.toLocaleString()} 块</span>
          <span>MC {useEditorStore.getState().mcVersion}</span>
        </div>
      </footer>

      <ResourcePackModal />
      <ExportLitematicModal composite={composite} />
      <BomModal composite={composite} />
      <StyleLibraryModal composite={composite} />
      <MaterialReplaceModal composite={composite} />
      <RandomizeSurfaceModal composite={composite} />
      <ArrayModal composite={composite} />
      <HealthInspectorModal composite={composite} />
      <StructureGeneratorModal composite={composite} />
      <PosterExportModal composite={composite} />
      <TemplateGalleryModal
        open={showTemplates}
        onClose={() => setShowTemplates(false)}
      />
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      <AiBridgeModal
        open={showAiBridge}
        onClose={() => setShowAiBridge(false)}
        bridgeStatus={bridgeStatus}
        onStatusChange={setBridgeStatus}
      />
    </div>
  );
};

export default App;
