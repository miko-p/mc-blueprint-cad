import React, { useEffect, useState } from "react";
import { BookOpen, Download, Image as ImageIcon, RefreshCw, X } from "lucide-react";
import {
  PosterViewsBundle,
  buildConstructionGuideHtml,
  captureFourPosterViews,
  renderEngineeringPosterPng,
} from "../core/posterExporter";
import { checkStructureHealth } from "../core/structureHealth";
import {
  isTauriRuntime,
  pickSavePosterDialog,
  writeBase64File,
  writeTextFile,
} from "../core/tauriBridge";
import { CompositeWorld } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface PosterExportModalProps {
  composite: CompositeWorld;
}

export const PosterExportModal: React.FC<PosterExportModalProps> = ({
  composite,
}) => {
  const open = useEditorStore((s) => s.showPosterModal);
  const setOpen = useEditorStore((s) => s.setShowPosterModal);
  const projectName = useEditorStore((s) => s.projectName);
  const mcVersion = useEditorStore((s) => s.mcVersion);
  const mcDataVersion = useEditorStore((s) => s.mcDataVersion);
  const setStatusMessage = useEditorStore((s) => s.setStatusMessage);

  const [rendering, setRendering] = useState(false);
  const [posterBase64, setPosterBase64] = useState<string | null>(null);
  const [viewsBundle, setViewsBundle] = useState<PosterViewsBundle | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const generatePreview = async () => {
    if (composite.totalBlocks === 0) return;
    setRendering(true);
    setMessage(null);
    try {
      const views = captureFourPosterViews();
      setViewsBundle(views);
      const health = checkStructureHealth(composite, mcDataVersion);
      const pngB64 = await renderEngineeringPosterPng(
        composite,
        projectName,
        mcVersion,
        health,
        views
      );
      setPosterBase64(pngB64);
    } catch (e) {
      setMessage(`生成海报失败：${String(e)}`);
    } finally {
      setRendering(false);
    }
  };

  useEffect(() => {
    if (open && composite.totalBlocks > 0) {
      generatePreview();
    }
  }, [open]);

  if (!open) return null;

  const handleSavePng = async () => {
    if (!posterBase64) return;
    if (!isTauriRuntime()) {
      const link = document.createElement("a");
      link.href = `data:image/png;base64,${posterBase64}`;
      link.download = `${projectName || "blueprint"}_poster.png`;
      link.click();
      return;
    }
    const path = await pickSavePosterDialog(projectName || "blueprint", "png");
    if (!path) return;
    try {
      await writeBase64File(path, posterBase64);
      setMessage(`已保存高清工程海报：${path}`);
      setStatusMessage(`已导出 1920×1200 高清工程海报：${path}`);
    } catch (e) {
      setMessage(`保存失败：${String(e)}`);
    }
  };

  const handleSaveHtmlGuide = async () => {
    const views = viewsBundle ?? captureFourPosterViews();
    const health = checkStructureHealth(composite, mcDataVersion);
    const html = buildConstructionGuideHtml(
      composite,
      projectName,
      mcVersion,
      health,
      views
    );
    if (!isTauriRuntime()) {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${projectName || "blueprint"}_guide.html`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const path = await pickSavePosterDialog(projectName || "blueprint", "html");
    if (!path) return;
    try {
      await writeTextFile(path, html);
      setMessage(`已导出分层施工图册（双击用浏览器打开，支持 Ctrl+P 打印 PDF）：${path}`);
      setStatusMessage(`已导出分层施工图册：${path}`);
    } catch (e) {
      setMessage(`导出失败：${String(e)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              高清工程海报 (.png) & 分层施工图册 (.html) 导出
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {composite.totalBlocks === 0 ? (
            <div className="text-center py-16 text-xs text-slate-400">
              当前画布为空，请先绘制建筑或导入蓝图再导出海报与施工图册。
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden flex items-center justify-center min-h-[320px]">
                {rendering ? (
                  <div className="text-xs text-sky-300 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>正在抓取 3D 等轴测与三视图并合成 1920×1200 高清海报...</span>
                  </div>
                ) : posterBase64 ? (
                  <img
                    src={`data:image/png;base64,${posterBase64}`}
                    alt="Engineering Poster Preview"
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="text-xs text-slate-500">请确认 3D 视口已开启以抓取预览</div>
                )}
              </div>

              {message && (
                <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 rounded px-3 py-1.5">
                  {message}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={generatePreview}
            disabled={rendering || composite.totalBlocks === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rendering ? "animate-spin" : ""}`} />
            <span>重新抓取四视图</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveHtmlGuide}
              disabled={composite.totalBlocks === 0}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>导出分层施工图册 (.html)</span>
            </button>
            <button
              onClick={handleSavePng}
              disabled={!posterBase64}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>保存高清海报 (.png)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
