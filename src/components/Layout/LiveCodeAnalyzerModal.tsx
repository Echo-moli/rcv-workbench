import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Upload,
  FlaskConical,
  Copy,
  Check,
  Download,
  FileCode2,
  Webhook,
  Database,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  PRESET_MINI_PROGRAM_FILES,
  parseMiniProgramSource,
} from '../../utils/liveMiniProgramParser';
import { useWorkbench } from '../../store/WorkbenchContext';

type ResultTab = 'extracted' | 'openapi' | 'mock';

const METHOD_BADGE: Record<string, string> = {
  GET: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  POST: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  PUT: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  DELETE: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

export const LiveCodeAnalyzerModal: React.FC = () => {
  const { liveAnalyzerOpen, setLiveAnalyzerOpen } = useWorkbench();
  const [code, setCode] = useState<string>(PRESET_MINI_PROGRAM_FILES[0].code);
  const [activeFileName, setActiveFileName] = useState<string>(
    PRESET_MINI_PROGRAM_FILES[0].filename
  );
  const [resultTab, setResultTab] = useState<ResultTab>('extracted');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const parsed = useMemo(() => parseMiniProgramSource(code), [code]);

  if (!liveAnalyzerOpen) return null;

  const loadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setCode(String(reader.result ?? ''));
      setActiveFileName(file.name);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  };

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedKey(null);
    }, 1500);
  };

  const handleDownloadOpenApi = () => {
    const blob = new Blob([JSON.stringify(parsed.openApiSpec, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openapi-${activeFileName.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openApiJsonStr = JSON.stringify(parsed.openApiSpec, null, 2);
  const mockJsonStr = JSON.stringify(parsed.mockResponses, null, 2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-panel flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-500/40 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">
                  现场真解析 · 小程序源码实时逆向分析器
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  浏览器端实时解析 · 非硬编码
                </span>
              </div>
              <p className="text-xs text-slate-400">
                任意修改、粘贴或拖入您自己的小程序 .js / .ts / .wxml 代码，右侧毫秒级实时提取接口、状态、缓存并生成 OpenAPI 3.0 与 Mock！
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭现场真解析弹窗"
            onClick={() => setLiveAnalyzerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            title="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: Split 2 Columns */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Left: Live Editable Source Code Pane */}
          <div
            className={`flex min-h-0 flex-col p-4 transition ${
              isDragging ? 'bg-cyan-500/10' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_MINI_PROGRAM_FILES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCode(preset.code);
                      setActiveFileName(preset.filename);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      activeFileName === preset.filename
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                    }`}
                    title={preset.description}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-500/20">
                <Upload className="h-3.5 w-3.5" />
                <span>上传本地 .js/.wxml</span>
                <input
                  type="file"
                  accept=".js,.ts,.wxml,.txt"
                  className="hidden"
                  onChange={handleFileInput}
                />
              </label>
            </div>

            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5 font-mono">
                <FileCode2 className="h-3.5 w-3.5 text-amber-400" />
                {activeFileName}
              </span>
              <span className="font-mono">
                {parsed.lineCount} 行 · {parsed.charCount} 字符（直接编辑试试！）
              </span>
            </div>

            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              placeholder="在此粘贴任意微信小程序源码（包含 wx.request / wx.cloud.callFunction / Page.data / wx.getStorageSync 等）..."
              className="keep-dark min-h-[360px] flex-1 resize-none rounded-xl border border-slate-700/80 bg-[#070B14] p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          {/* Right: Live Extraction Results */}
          <div className="flex min-h-0 flex-col p-4">
            {/* KPI Strip */}
            <div className="mb-3 grid grid-cols-3 gap-2">
              <div className="glass-card rounded-xl p-2.5 text-center">
                <div className="text-[11px] text-slate-400">识别出网络接口</div>
                <div className="mt-0.5 font-mono text-xl font-bold text-cyan-300">
                  {parsed.apis.length}
                </div>
              </div>
              <div className="glass-card rounded-xl p-2.5 text-center">
                <div className="text-[11px] text-slate-400">页面状态字段</div>
                <div className="mt-0.5 font-mono text-xl font-bold text-amber-300">
                  {parsed.stateKeys.length}
                </div>
              </div>
              <div className="glass-card rounded-xl p-2.5 text-center">
                <div className="text-[11px] text-slate-400">本地缓存键</div>
                <div className="mt-0.5 font-mono text-xl font-bold text-emerald-300">
                  {parsed.storageKeys.length}
                </div>
              </div>
            </div>

            {/* Result Tabs */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setResultTab('extracted')}
                  className={`rounded-lg px-3 py-1 font-medium transition ${
                    resultTab === 'extracted'
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  提取结果明细
                </button>
                <button
                  type="button"
                  onClick={() => setResultTab('openapi')}
                  className={`rounded-lg px-3 py-1 font-medium transition ${
                    resultTab === 'openapi'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  OpenAPI 3.0 契约
                </button>
                <button
                  type="button"
                  onClick={() => setResultTab('mock')}
                  className={`rounded-lg px-3 py-1 font-medium transition ${
                    resultTab === 'mock'
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Mock 模拟响应
                </button>
              </div>

              {resultTab === 'openapi' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('openapi', openApiJsonStr)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50"
                  >
                    {copiedKey === 'openapi' ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>复制</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadOpenApi}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
                  >
                    <Download className="h-3 w-3" />
                    <span>下载 JSON</span>
                  </button>
                </div>
              )}

              {resultTab === 'mock' && (
                <button
                  type="button"
                  onClick={() => handleCopy('mock', mockJsonStr)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/50"
                >
                  {copiedKey === 'mock' ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>复制 Mock</span>
                </button>
              )}
            </div>

            {/* Tab Content */}
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {resultTab === 'extracted' && (
                <div className="space-y-4">
                  {/* Extracted APIs */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Webhook className="h-3.5 w-3.5 text-cyan-400" />
                      <span>提取到的后端接口调用 ({parsed.apis.length})</span>
                    </div>
                    {parsed.apis.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                        暂未检测到 <code>wx.request(...)</code> 或{' '}
                        <code>wx.cloud.callFunction(...)</code>，试着在左侧输入一个请求调用！
                      </div>
                    ) : (
                      parsed.apis.map((api) => (
                        <div
                          key={api.id}
                          className="glass-card space-y-2 rounded-xl p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  METHOD_BADGE[api.method] ?? METHOD_BADGE.GET
                                }`}
                              >
                                {api.method}
                              </span>
                              <span className="font-mono font-semibold text-slate-100">
                                {api.normalizedPath}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-400">
                              第 {api.line} 行 · 置信度 {Math.round(api.confidence * 100)}%
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                            <span>
                              入参:{' '}
                              <span className="font-mono text-cyan-300">
                                {api.paramKeys.length > 0 ? api.paramKeys.join(', ') : '无'}
                              </span>
                            </span>
                            <span>
                              响应字段:{' '}
                              <span className="font-mono text-emerald-300">
                                {api.responseFields.length > 0
                                  ? api.responseFields.join(', ')
                                  : '待补充'}
                              </span>
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Extracted State Keys */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Layers className="h-3.5 w-3.5 text-amber-400" />
                      <span>页面状态字段 Page.data / setData ({parsed.stateKeys.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {parsed.stateKeys.length === 0 ? (
                        <span className="text-xs text-slate-500">未检测到状态字段</span>
                      ) : (
                        parsed.stateKeys.map((sk, idx) => (
                          <span
                            key={`${sk.key}-${sk.line}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-200"
                          >
                            <span>{sk.key}</span>
                            <span className="text-[9px] opacity-75">
                              {sk.source} · L{sk.line}
                            </span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Extracted Storage Keys */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Database className="h-3.5 w-3.5 text-emerald-400" />
                      <span>端侧本地缓存 wx.Storage ({parsed.storageKeys.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {parsed.storageKeys.length === 0 ? (
                        <span className="text-xs text-slate-500">未检测到本地缓存读写</span>
                      ) : (
                        parsed.storageKeys.map((st, idx) => (
                          <span
                            key={`${st.key}-${st.line}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-200"
                          >
                            <span>{st.key}</span>
                            <span className="text-[9px] uppercase opacity-75">
                              {st.op} · L{st.line}
                            </span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {resultTab === 'openapi' && (
                <pre className="keep-dark overflow-x-auto rounded-xl border border-slate-800 bg-[#070B14] p-3.5 font-mono text-[11px] leading-relaxed text-amber-200">
                  {openApiJsonStr}
                </pre>
              )}

              {resultTab === 'mock' && (
                <pre className="keep-dark overflow-x-auto rounded-xl border border-slate-800 bg-[#070B14] p-3.5 font-mono text-[11px] leading-relaxed text-emerald-200">
                  {mockJsonStr}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
