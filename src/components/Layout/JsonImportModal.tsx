import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Download, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';

interface JsonImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const JsonImportModal: React.FC<JsonImportModalProps> = ({ open, onClose }) => {
  const { dataset, importCustomJson, resetToSandboxData } = useWorkbench();
  const [rawText, setRawText] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result ?? ''));
      setFeedback(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImport = () => {
    if (!rawText.trim()) {
      setFeedback({ type: 'err', msg: '请先上传 JSON 文件或粘贴三源分析结果。' });
      return;
    }
    const res = importCustomJson(rawText);
    if (res.ok) {
      setFeedback({ type: 'ok', msg: '导入成功！工作台全部 6 个视图已切换至自定义三源数据。' });
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
        setFeedback(null);
      }, 900);
    } else {
      setFeedback({ type: 'err', msg: res.error ?? '导入失败。' });
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rcv-three-source-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-2xl rounded-2xl border border-slate-700/60 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              导入真实三源逆向分析 JSON
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              遵循学术诚信原则：默认展示「演示沙箱样本」，支持随时导入真实 AST + 论文 + Trace 融合 JSON。
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20">
              <Upload className="h-3.5 w-3.5" />
              <span>选择本地 .json 文件</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                <span>下载标准 JSON 模板</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetToSandboxData();
                  setFeedback({ type: 'ok', msg: '已恢复内置演示沙箱样本。' });
                }}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 transition hover:bg-amber-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>恢复沙箱样本</span>
              </button>
            </div>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            placeholder='粘贴包含 "modules" 与 "apiEndpoints" 字段的 RcvDataset JSON...'
            className="w-full rounded-xl border border-slate-700/80 bg-[#070B14] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                feedback.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleImport}
            className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            解析并载入工作台
          </button>
        </div>
      </div>
    </div>
  );
};
