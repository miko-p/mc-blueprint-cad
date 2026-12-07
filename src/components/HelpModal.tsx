import React from "react";
import { HelpCircle, Keyboard, X } from "lucide-react";

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  const shortcutGroups = [
    {
      title: "CAD 绘图与选区工具",
      items: [
        ["B / E / X", "画笔 / 橡皮 / 框选删除"],
        ["L / R / C", "直线（按住 Shift 正交45°）/ 矩形 / 圆"],
        ["M / I", "框选 3D 区域 / 吸管取块"],
        ["Ctrl+C / Ctrl+X / Ctrl+V", "复制选区 / 剪切选区 / 进入粘贴预览"],
        ["Delete / Esc", "删除当前选区 / 清除选区或退出粘贴"],
        ["Ctrl+Z / Ctrl+Y", "跨图层原子撤回 / 重做（兼容中文输入法）"],
        ["Ctrl+S", "保存 .mcbcad 工程文件"],
      ],
    },
    {
      title: "基准面、朝向与 3D 视口键位",
      items: [
        ["[ / ]", "当前基准面偏移 -1 / +1（快速切换楼层或立面）"],
        ["Tab", "旋转方块朝向 / 旋转粘贴预览 90° / 旋转组件 90°"],
        ["2D 视口操作", "左键绘制 · Alt+左键快捷删 · 右键/中键平移 · 滚轮缩放"],
        ["3D「观察」模式", "左键旋转视角 · 右键平移 · 滚轮缩放 · Alt+左键点删"],
        ["3D「编辑」模式", "左键点放/拉框填充/框删 · 右键旋转视角 · 中键平移 · Shift+左键吸管"],
        ["3D「选面建面」", "点击方块面贴合建基准面 · 按住 Shift 点击切入层内开窗"],
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              MC-BluePrint CAD V1.0 — 快捷键与工作流速查
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {shortcutGroups.map((grp) => (
            <div key={grp.title} className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
                <Keyboard className="w-3.5 h-3.5" />
                <span>{grp.title}</span>
              </div>
              <div className="rounded border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/70">
                {grp.items.map(([key, desc]) => (
                  <div
                    key={key}
                    className="px-3 py-1.5 flex items-center justify-between gap-3"
                  >
                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[11px] text-amber-300 shrink-0">
                      {key}
                    </kbd>
                    <span className="text-slate-300 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="p-3 rounded bg-sky-950/40 border border-sky-500/30 text-slate-300 leading-relaxed">
            <strong className="text-sky-300">推荐建筑工作流：</strong>
            ① 加载本机 MC `.jar` 自动注册 1,000+ 全量方块与中文名 →
            ② 在 `Top (Y=0)` 基准面用矩形/圆拉出地基，或建一个「参数层」画穹顶与柱阵 →
            ③ 切到 3D「选面建面」点墙体建正立面开窗 →
            ④ 分图层装饰灯笼/楼梯/内饰并随时核对「BOM」材料表 →
            ⑤ 一键导出 `.litematic` / `.schem` / `.nbt` 进游戏施工！
          </div>
        </div>
      </div>
    </div>
  );
};
