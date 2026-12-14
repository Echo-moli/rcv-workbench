import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Download, Play } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { exportApiDocMarkdown } from '../../utils/multiFrontendAnalyzer';
import type { ApiEndpoint } from '../../types/rcv';

interface MockRunResult {
  apiId: string;
  status: number;
  latencyMs: number;
  timestamp: string;
  payload: Record<string, unknown>;
}

const METHOD_BADGE: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  POST: 'text-blue-600 bg-blue-50 border-blue-200',
  PUT: 'text-amber-600 bg-amber-50 border-amber-200',
  DELETE: 'text-rose-600 bg-rose-50 border-rose-200',
};

const METHOD_BADGE_DARK: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  POST: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  PUT: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  DELETE: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
};

export const OpenApiMockTab: React.FC = () => {
  const { dataset, selectedApiId, selectApi, setSystemResurrected, themeMode, analysisResult } =
    useWorkbench();
  const isLight = themeMode === 'light';
  const [isSending, setIsSending] = useState(false);
  const [lastRun, setLastRun] = useState<MockRunResult | null>(null);
  const [showAdapter, setShowAdapter] = useState(false);
  const sendTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sendTimerRef.current !== null) window.clearTimeout(sendTimerRef.current);
    };
  }, []);

  const isWebPlatform = Boolean(
    dataset.metadata.targetPlatform && dataset.metadata.targetPlatform !== 'wechat-miniprogram'
  );

  useEffect(() => {
    setLastRun(null);
    setShowAdapter(false);
    if (dataset.apiEndpoints.length > 0) {
      const exists = dataset.apiEndpoints.some((a) => a.id === selectedApiId);
      if (!exists) {
        selectApi(dataset.apiEndpoints[0].id);
      }
    }
  }, [dataset.metadata.projectName, dataset.apiEndpoints]);

  const activeApi: ApiEndpoint | null = useMemo(
    () => dataset.apiEndpoints.find((a) => a.id === selectedApiId) ?? dataset.apiEndpoints[0] ?? null,
    [dataset.apiEndpoints, selectedApiId]
  );

  const activeRun = lastRun && activeApi && lastRun.apiId === activeApi.id ? lastRun : null;

  const handleSendTest = () => {
    if (!activeApi || isSending) return;
    setIsSending(true);
    setSystemResurrected(true);
    const jitter = Math.floor(Math.random() * 12) - 5;
    const latencyMs = Math.max(14, activeApi.mockLatencyMs + jitter);
    const status = activeApi.id === 'api-audio-stream' ? 206 : 200;

    if (sendTimerRef.current !== null) window.clearTimeout(sendTimerRef.current);
    sendTimerRef.current = window.setTimeout(() => {
      sendTimerRef.current = null;
      setLastRun({
        apiId: activeApi.id,
        status,
        latencyMs,
        timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        payload: activeApi.responseExample,
      });
      setIsSending(false);
    }, 260);
  };

  const handleExportApiDoc = () => {
    if (!analysisResult) return;
    const md = exportApiDocMarkdown(analysisResult);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${analysisResult.projectName || 'api-spec'}-接口文档.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (dataset.apiEndpoints.length === 0) {
    return (
      <div
        className={`flex h-[calc(100vh-145px)] flex-col items-center justify-center rounded-2xl border p-8 text-center ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <p className="text-sm font-medium text-slate-700">当前工程未检测到后端 API 调用</p>
        <p className="mt-1 text-xs text-slate-400">
          可在第 1 步上传包含请求逻辑的前端源码，或切换到示例工程体验。
        </p>
      </div>
    );
  }

  return (
    <div className="grid h-[calc(100vh-145px)] grid-cols-1 gap-4 lg:grid-cols-[310px_1fr]">
      {/* Left: Minimalist API List */}
      <aside
        className={`flex flex-col overflow-hidden rounded-2xl border ${
          isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-4 py-3 text-xs font-medium ${
            isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}
        >
          <span>待复活接口</span>
          <span className="font-mono">{dataset.apiEndpoints.length}</span>
        </div>

        <div
          className={`flex-1 overflow-y-auto divide-y ${
            isLight ? 'divide-slate-100' : 'divide-slate-800'
          }`}
        >
          {dataset.apiEndpoints.map((api) => {
            const active = activeApi?.id === api.id;
            return (
              <button
                key={api.id}
                type="button"
                onClick={() => selectApi(api.id)}
                className={`w-full px-4 py-3 text-left transition ${
                  active
                    ? isLight
                      ? 'bg-blue-50/70'
                      : 'bg-slate-800/80'
                    : isLight
                      ? 'hover:bg-slate-50'
                      : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      isLight ? METHOD_BADGE[api.method] : METHOD_BADGE_DARK[api.method]
                    }`}
                  >
                    {api.method}
                  </span>
                  <span
                    className={`truncate text-xs font-medium ${
                      active
                        ? isLight
                          ? 'text-blue-700'
                          : 'text-white'
                        : isLight
                          ? 'text-slate-800'
                          : 'text-slate-200'
                    }`}
                  >
                    {api.summary}
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                  {api.path}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: ONE Single Flat Card with Hairline Sections */}
      {activeApi && (
        <div
          className={`overflow-y-auto rounded-2xl border p-6 ${
            isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
          }`}
        >
          <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
            {/* Section 1: Title, Path & Single Primary Blue Action */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
              <div>
                <h3
                  className={`text-base font-semibold ${
                    isLight ? 'text-slate-900' : 'text-slate-100'
                  }`}
                >
                  {activeApi.summary}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                      isLight ? METHOD_BADGE[activeApi.method] : METHOD_BADGE_DARK[activeApi.method]
                    }`}
                  >
                    {activeApi.method}
                  </span>
                  <span>{activeApi.path}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {analysisResult && (
                  <button
                    type="button"
                    onClick={handleExportApiDoc}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition ${
                      isLight
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出接口文档 (.md)
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={isSending}
                  className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isSending ? '请求中...' : '发送测试请求'}
                </button>
              </div>
            </div>

            {/* Section 2: Clean Parameter Rows */}
            <div className="py-5">
              <div className="mb-2.5 text-xs font-semibold text-slate-500">请求参数</div>
              <div
                className={`divide-y rounded-xl border ${
                  isLight
                    ? 'divide-slate-100 border-slate-200 bg-slate-50/50'
                    : 'divide-slate-800 border-slate-800 bg-slate-950/40'
                }`}
              >
                {Object.entries(activeApi.requestSchema).map(([field, desc]) => (
                  <div
                    key={field}
                    className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs"
                  >
                    <span
                      className={`font-mono font-medium ${
                        isLight ? 'text-slate-800' : 'text-slate-200'
                      }`}
                    >
                      {field}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Simulated Response Body */}
            <div className="py-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">模拟返回结果</span>
                {activeRun ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    HTTP {activeRun.status} · {activeRun.latencyMs}ms · 原前端 0 行改动
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">
                    点击右上角「发送测试请求」验证零改动拦截响应
                  </span>
                )}
              </div>

              <div className="keep-dark rounded-xl bg-slate-950 p-4">
                <pre className="max-h-60 overflow-auto font-mono text-xs leading-relaxed text-slate-200">
                  {JSON.stringify(activeRun ? activeRun.payload : activeApi.responseExample, null, 2)}
                </pre>
              </div>
            </div>

            {/* Section 4: Quiet Collapsible Field Adapter Rules */}
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setShowAdapter((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-800"
              >
                <span>查看字段兼容规则</span>
                {showAdapter ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showAdapter && (
                <div className="mt-3 space-y-2 text-xs text-slate-500">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-mono">
                      {isWebPlatform
                        ? `fetch / axios("${activeApi.path}")`
                        : `wx.cloud.callFunction("${activeApi.cloudbaseFnName}")`}
                    </span>
                    <span className="font-mono text-slate-700">→ {activeApi.selfHostedHandler}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-mono">errCode / snake_case</span>
                    <span className="font-mono text-slate-700">→ code / camelCase（自动兼容）</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
