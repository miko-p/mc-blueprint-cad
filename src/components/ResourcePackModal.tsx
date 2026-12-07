import React, { useEffect, useState } from "react";
import { FolderSearch, Image as ImageIcon, Loader2, RefreshCw, X } from "lucide-react";
import { getAllRequestedTextureStems } from "../core/blocks";
import {
  DiscoveredPack,
  isTauriRuntime,
  loadResourcePack,
  pickResourcePackDialog,
  scanMinecraftPacks,
} from "../core/tauriBridge";
import { useEditorStore } from "../store/editorStore";

export const ResourcePackModal: React.FC = () => {
  const open = useEditorStore((s) => s.showResourceModal);
  const setOpen = useEditorStore((s) => s.setShowResourceModal);
  const applyLoadedResourcePack = useEditorStore(
    (s) => s.applyLoadedResourcePack
  );
  const resourcePack = useEditorStore((s) => s.resourcePack);

  const [packs, setPacks] = useState<DiscoveredPack[]>([]);
  const [scanning, setScanning] = useState(false);
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const found = await scanMinecraftPacks();
      setPacks(found);
    } catch (e) {
      setError(String(e));
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (open) {
      runScan();
    }
  }, [open]);

  if (!open) return null;

  const handleLoadPack = async (archivePath: string) => {
    setLoadingPath(archivePath);
    setError(null);
    try {
      const stems = getAllRequestedTextureStems();
      const loaded = await loadResourcePack(archivePath, stems);
      applyLoadedResourcePack(loaded);
      setOpen(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoadingPath(null);
    }
  };

  const handleBrowseManual = async () => {
    const path = await pickResourcePackDialog();
    if (path) {
      await handleLoadPack(path);
    }
  };

  const inDesktop = isTauriRuntime();

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              加载 Minecraft 原版方块资源包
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
          <p className="text-slate-300 leading-relaxed">
            加载本机 Minecraft 客户端版本{" "}
            <code className="text-sky-300 bg-slate-900 px-1 rounded">.jar</code>{" "}
            后，软件将自动解析{" "}
            <code className="text-emerald-300 bg-slate-900 px-1 rounded">blockstates / models</code>{" "}
            与官方简体中文语言文件，**一次性注册该版本全部 ~1,000+ 种原版方块与真实贴图**！兼容官方启动器、PCL2、HMCL 与 Prism。
          </p>

          {resourcePack.loaded && (
            <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              当前已加载：<strong>{resourcePack.sourceName}</strong>（
              {resourcePack.loadedCount} 张贴图）
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/40 text-rose-300">
              {error}
            </div>
          )}

          {/* Auto-discovered local MC versions */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span>自动扫描到的本机客户端 / 材质包</span>
              <button
                onClick={runScan}
                disabled={scanning}
                className="flex items-center gap-1 text-sky-400 hover:text-sky-300"
              >
                <RefreshCw className={`w-3 h-3 ${scanning ? "animate-spin" : ""}`} />
                <span>重新扫描</span>
              </button>
            </div>

            <div className="max-h-44 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/80">
              {!inDesktop ? (
                <div className="p-4 text-center text-slate-500">
                  当前处于浏览器开发预览模式，请在 Tauri 桌面端中加载本地 .jar 文件。
                </div>
              ) : scanning ? (
                <div className="p-4 flex items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>正在扫描 .minecraft 目录...</span>
                </div>
              ) : packs.length === 0 ? (
                <div className="p-4 text-center text-slate-500">
                  未在默认 %APPDATA%\.minecraft 中发现版本 .jar。如果你使用 PCL2/HMCL
                  自定义目录，请点击下方「手动浏览选择」。
                </div>
              ) : (
                packs.map((p) => (
                  <div
                    key={p.path}
                    className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-900/80"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 font-medium truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {p.path}
                      </div>
                    </div>
                    <button
                      onClick={() => handleLoadPack(p.path)}
                      disabled={loadingPath !== null}
                      className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded shrink-0 flex items-center gap-1"
                    >
                      {loadingPath === p.path && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      <span>加载</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={handleBrowseManual}
              disabled={!inDesktop || loadingPath !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 rounded border border-slate-700"
            >
              <FolderSearch className="w-3.5 h-3.5 text-sky-400" />
              <span>手动浏览选择 .jar / .zip</span>
            </button>

            <button
              onClick={() => setOpen(false)}
              className="px-3 py-1.5 text-slate-400 hover:text-slate-200 rounded"
            >
              暂跳过（使用内置蓝图配色）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
