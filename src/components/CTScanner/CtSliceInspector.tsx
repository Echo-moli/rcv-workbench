import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Play,
  CheckCircle2,
  AlertCircle,
  Code2,
  Database,
  Globe,
  Layers,
} from 'lucide-react';
import type {
  ApiEndpoint,
  MiniProgramModule,
  StatechartNode,
  UiProbeElement,
} from '../../types/rcv';

interface CtSliceInspectorProps {
  probe: UiProbeElement | null;
  module: MiniProgramModule | null;
  stateNode: StatechartNode | null;
  api: ApiEndpoint | null;
  systemResurrected: boolean;
  onResurrect: () => void;
}

const STORAGE_KEY_LABELS: Record<string, string> = {
  recent_search_keywords: '最近搜索词',
  last_scenic_id: '上次浏览景区',
  offline_tile_version: '离线地图版本',
  map_zoom_level: '地图缩放级别',
  audio_progress_map: '语音播放进度',
  audio_playback_rate: '语音倍速',
  preferred_route_theme: '偏好游览主题',
  offline_pkg_manifest: '离线包清单',
  pending_checkin_queue: '离线待补传打卡',
  auth_token: '登录凭证',
  api_base_url: '服务器地址',
};

function humanize(text: string): string {
  return text
    .replace(/LBS\s*定位推荐/g, '附近景点定位推荐')
    .replace(/LBS\s*推荐元数据/g, '附近景点定位推荐')
    .replace(/LBS/g, '附近定位')
    .replace(/端侧\s*Storage/g, '手机本地缓存')
    .replace(/wx\.Storage/gi, '手机本地缓存')
    .replace(/Storage/g, '手机本地缓存')
    .replace(/（code_only\s*发现）/g, '（仅在源码中发现）')
    .replace(/\(code_only\)/g, '（仅在源码中发现）');
}

export const CtSliceInspector: React.FC<CtSliceInspectorProps> = ({
  probe,
  module,
  stateNode,
  api,
  systemResurrected,
  onResurrect,
}) => {
  const [showCode, setShowCode] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [mockTesting, setMockTesting] = useState(false);
  const [mockLatency, setMockLatency] = useState<number | null>(null);
  const mockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (mockTimerRef.current !== null) window.clearTimeout(mockTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (mockTimerRef.current !== null) {
      window.clearTimeout(mockTimerRef.current);
      mockTimerRef.current = null;
    }
    setShowCode(false);
    setShowJson(false);
    setMockTesting(false);
    setMockLatency(null);
  }, [probe?.id]);

  const handleTestMock = () => {
    if (!api) return;
    setMockTesting(true);
    setMockLatency(null);
    if (mockTimerRef.current !== null) window.clearTimeout(mockTimerRef.current);
    mockTimerRef.current = window.setTimeout(() => {
      mockTimerRef.current = null;
      setMockTesting(false);
      setMockLatency(api.mockLatencyMs);
    }, 260);
  };

  if (!probe) {
    return (
      <div className="glass-panel flex h-full flex-col items-center justify-center rounded-2xl p-8 text-center">
        <Layers className="mb-3 h-8 w-8 text-slate-400" />
        <p className="text-sm font-medium text-slate-200">请点击左侧界面中的任意元素</p>
        <p className="mt-1 text-xs text-slate-400">
          右侧将展示它对应的代码文件、页面状态与所需后端接口。
        </p>
      </div>
    );
  }

  const allStorageKeys = Array.from(
    new Set([...(probe.storageKey ? [probe.storageKey] : []), ...(module?.storageKeys ?? [])])
  );

  return (
    <div className="glass-panel flex h-full flex-col overflow-y-auto rounded-2xl p-6">
      {/* Header */}
      <div className="pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-100">你点击了：{probe.label}</h2>
          {module && (
            <span className="rounded-full bg-slate-800/80 px-2.5 py-0.5 text-xs font-medium text-slate-300">
              可信度 {Math.round(module.confidence * 100)}%
            </span>
          )}
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          {humanize(probe.description)}
        </p>
      </div>

      {/* Clean Divided 3-Section Sheet */}
      <div className="divide-y divide-slate-800/70 border-t border-slate-800/70">
        {/* Section 1 · 所在代码文件 */}
        <section className="py-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Code2 className="h-3.5 w-3.5 text-blue-500" />
            <span>1. 所在代码文件</span>
          </div>

          <div className="mt-2 font-mono text-sm font-medium text-slate-100">
            {module?.path ?? `miniprogram/${probe.moduleId}`}
          </div>
          {module && (
            <p className="mt-1 text-sm text-slate-400">{humanize(module.summary)}</p>
          )}

          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-500 hover:underline"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showCode ? 'rotate-180' : ''}`}
              />
              <span>{showCode ? '收起代码片段' : '查看代码片段'}</span>
            </button>

            {showCode && (
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                <pre className="keep-dark overflow-x-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {probe.wxmlSnippet}
                </pre>
                <pre className="keep-dark overflow-x-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {probe.jsSnippet}
                </pre>
              </div>
            )}
          </div>
        </section>

        {/* Section 2 · 页面状态与缓存 */}
        <section className="py-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Database className="h-3.5 w-3.5 text-blue-500" />
            <span>2. 页面状态与缓存</span>
          </div>

          <div className="mt-2 text-sm font-semibold text-slate-100">
            {stateNode?.label ?? probe.stateId}
          </div>
          {stateNode && (
            <p className="mt-1 text-sm text-slate-400">{humanize(stateNode.description)}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400">本地缓存：</span>
            {allStorageKeys.length > 0 ? (
              allStorageKeys.map((key) => (
                <span
                  key={key}
                  className="rounded-md bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300"
                >
                  {STORAGE_KEY_LABELS[key] ?? key}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500">无本地缓存读写</span>
            )}
          </div>
        </section>

        {/* Section 3 · 所需后端接口 */}
        <section className="py-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Globe className="h-3.5 w-3.5 text-blue-500" />
            <span>3. 所需后端接口</span>
          </div>

          {api ? (
            <div className="mt-2.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-slate-200">
                  {api.method}
                </span>
                <span className="font-mono text-sm font-medium text-slate-100">{api.path}</span>
                {!systemResurrected && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-500">
                    <AlertCircle className="h-3.5 w-3.5" />
                    当前失联
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-400">{humanize(api.summary)}</p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleTestMock}
                  disabled={mockTesting}
                  className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{mockTesting ? '测试中...' : '测试模拟请求'}</span>
                </button>

                {!systemResurrected && (
                  <button
                    type="button"
                    onClick={onResurrect}
                    className="text-xs font-medium text-blue-500 hover:underline"
                  >
                    点此恢复左侧界面 →
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowJson((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showJson ? 'rotate-180' : ''}`}
                  />
                  <span>{showJson ? '收起返回示例' : '查看返回示例 JSON'}</span>
                </button>
              </div>

              {mockLatency !== null && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-500">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {api.contractVerified
                      ? `模拟返回成功 (200 OK · ${mockLatency}ms)，原前端可直接渲染。`
                      : `已返回降级占位响应 (501 · ${mockLatency}ms)，避免前端白屏。`}
                  </span>
                </div>
              )}

              {showJson && (
                <pre className="keep-dark max-h-40 overflow-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {JSON.stringify(api.responseExample, null, 2)}
                </pre>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-400">
              该元素仅执行前端本地交互，不需要调用后端接口。
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
