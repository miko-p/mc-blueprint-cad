import React from "react";
import { Sparkles, X } from "lucide-react";
import { EXTRA_STARTER_TEMPLATES, StarterTemplate } from "../core/templates";
import { useEditorStore } from "../store/editorStore";

interface TemplateGalleryModalProps {
  open: boolean;
  onClose: () => void;
}

export const TemplateGalleryModal: React.FC<TemplateGalleryModalProps> = ({
  open,
  onClose,
}) => {
  const loadStarterDemo = useEditorStore((s) => s.loadStarterDemo);
  const hydrateProject = useEditorStore((s) => s.hydrateProject);

  if (!open) return null;

  const handleLoadExtra = (tpl: StarterTemplate) => {
    hydrateProject({
      projectName: `示例_${tpl.name}`,
      projectPath: null,
      mcVersion: useEditorStore.getState().mcVersion,
      mcDataVersion: useEditorStore.getState().mcDataVersion,
      datums: tpl.datums.map((d) => ({ ...d })),
      layers: tpl.layers.map((l) => ({ ...l })),
      layerVoxels: tpl.layerVoxels,
      layerFeatures: tpl.layerFeatures,
    });
    useEditorStore.getState().setActiveLayer(tpl.activeLayerId);
    useEditorStore.getState().setSelectedFeatureId(tpl.selectedFeatureId);
    useEditorStore
      .getState()
      .setStatusMessage(`已载入示例模板「${tpl.name}」`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              内置建筑工程示例模板库
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 gap-3 text-xs">
          {/* Template 1: Watchtower */}
          <div className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 hover:border-sky-500/60 transition flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-sky-200">
                1. 中世纪参数化哨塔
              </div>
              <p className="text-slate-400">
                4 图层结构：真实楼梯坡屋顶、横放原木房梁、内饰填充层（Fill Air）+ 参数化正门拉伸切除与外围灯柱环形阵列。
              </p>
              <div className="flex gap-1.5 pt-1">
                {["4图层", "坡屋顶楼梯", "拉伸切除门洞", "环形阵列"].map((tag) => (
                  <span
                    key={tag}
                    className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={() => {
                loadStarterDemo();
                onClose();
              }}
              className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-medium shrink-0"
            >
              载入工程
            </button>
          </div>

          {/* Template 2 & 3 */}
          {EXTRA_STARTER_TEMPLATES.map((tpl, idx) => (
            <div
              key={tpl.id}
              className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 hover:border-sky-500/60 transition flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-amber-200">
                  {idx + 2}. {tpl.name}
                </div>
                <p className="text-slate-400">{tpl.subtitle}</p>
                <div className="flex gap-1.5 pt-1 flex-wrap">
                  {tpl.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <button
                onClick={() => handleLoadExtra(tpl)}
                className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-medium shrink-0"
              >
                载入工程
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
