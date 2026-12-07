import React, { useEffect, useState } from "react";
import { Bot, Check, Copy, Pause, Play, Trash2, X } from "lucide-react";
import {
  AiLogEntry,
  clearAiLogs,
  getAiLogs,
  subscribeAiLogs,
} from "../core/mcpExecutor";
import {
  McpBridgeStatus,
  setMcpBridgeEnabled,
} from "../core/tauriBridge";

interface AiBridgeModalProps {
  open: boolean;
  onClose: () => void;
  bridgeStatus: McpBridgeStatus | null;
  onStatusChange: (st: McpBridgeStatus | null) => void;
}

const MCP_SERVER_SCRIPT =
  "C:\\Users\\miko5\\.gemini\\antigravity\\scratch\\mc-blueprint-cad\\mcp-server\\index.mjs";

export const AiBridgeModal: React.FC<AiBridgeModalProps> = ({
  open,
  onClose,
  bridgeStatus,
  onStatusChange,
}) => {
  const [logs, setLogs] = useState<AiLogEntry[]>(() => getAiLogs());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLogs(getAiLogs());
    return subscribeAiLogs(() => setLogs([...getAiLogs()]));
  }, [open]);

  if (!open) return null;

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        "mc-blueprint-cad": {
          command: "node",
          args: [MCP_SERVER_SCRIPT],
        },
      },
    },
    null,
    2
  );

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(mcpConfigJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleEnabled = async () => {
    if (!bridgeStatus) return;
    const next = await setMcpBridgeEnabled(!bridgeStatus.enabled);
    if (next) onStatusChange(next);
  };

  const enabled = bridgeStatus?.enabled ?? false;
  const running = bridgeStatus?.running ?? false;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[84vh]">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              AI 实时驱动桥接（MCP Server Bridge）
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs flex-1 overflow-y-auto">
          {/* Status & Pause/Resume Control */}
          <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    running && enabled
                      ? "bg-emerald-400 animate-pulse"
                      : "bg-amber-400"
                  }`}
                />
                <span className="font-semibold text-slate-100">
                  {running
                    ? enabled
                      ? "本地桥接运行中 — 等待外部 AI 连接"
                      : "本地桥接已暂停 — 外部 AI 写请求将被拦截"
                    : "本地桥接仅在 Tauri 桌面客户端中运行"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                监听地址：{bridgeStatus?.endpoint ?? "http://127.0.0.1:17420"}（仅限本机回环，严格遵守图层锁定与 Ctrl+Z 撤回）
              </div>
            </div>

            {running && (
              <button
                onClick={handleToggleEnabled}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-medium shrink-0 transition ${
                  enabled
                    ? "bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white"
                }`}
              >
                {enabled ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>暂停 AI</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>恢复 AI</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Ready-to-copy MCP JSON Config */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">
                一键挂载到 Antigravity / Claude Desktop / Cursor（MCP 配置）
              </span>
              <button
                onClick={handleCopyConfig}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white text-[11px]"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>复制配置 JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-sky-200 overflow-x-auto select-text">
              {mcpConfigJson}
            </pre>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              挂载后，外部 AI 可直接调用 <strong>16 项 CAD 原语</strong>（建图层、参数化拉伸/切除/阵列、批量放块、抓拍 3D 多角度 PNG 截图自检、浮空结构健康体检、导出 `.litematic`）。你在本窗口实时围观并可随时接管精修！
            </p>
          </div>

          {/* Live AI Activity Log */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">
                实时 AI 施工指令日志 ({logs.length})
              </span>
              {logs.length > 0 && (
                <button
                  onClick={clearAiLogs}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-300"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>清空</span>
                </button>
              )}
            </div>
            <div className="max-h-48 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/70">
              {logs.length === 0 ? (
                <div className="p-4 text-center text-slate-500">
                  暂无 AI 调用记录。配置上方 MCP 后，直接对外部 AI 说「用 mc-blueprint-cad 帮我设计一座中式塔楼」即可看到它在这里一层层画图！
                </div>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-slate-500 shrink-0">
                        {entry.time}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] shrink-0 ${
                          entry.ok
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {entry.tool}
                      </span>
                      <span className="text-slate-300 truncate">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {entry.durationMs}ms
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
