import React from 'react';
import {
  Globe,
  Lock,
  ServerCrash,
  CheckCircle2,
  MousePointerClick,
  WifiOff,
  Archive,
} from 'lucide-react';
import type { DetectedFramework, MiniProgramPage, UiProbeElement } from '../../types/rcv';

interface WebAppPreviewFrameProps {
  pages: MiniProgramPage[];
  activePage: MiniProgramPage;
  onSelectPage: (pageId: string) => void;
  selectedUiId: string | null;
  onSelectUi: (uiId: string) => void;
  systemResurrected: boolean;
  targetPlatform?: DetectedFramework;
  projectName: string;
}

const FRAMEWORK_LABEL: Record<string, string> = {
  react: 'React',
  vue: 'Vue 3',
  'bundle-sourcemap': 'SourceMap 还原',
  mixed: '多栈 Web',
  'web-h5': 'Web App',
};

export const WebAppPreviewFrame: React.FC<WebAppPreviewFrameProps> = ({
  pages,
  activePage,
  onSelectPage,
  selectedUiId,
  onSelectUi,
  systemResurrected,
  targetPlatform = 'web-h5',
  projectName,
}) => {
  const fwLabel = FRAMEWORK_LABEL[targetPlatform] ?? 'Web App';

  return (
    <div className="keep-dark flex h-[545px] max-h-[calc(100vh-215px)] min-h-[450px] w-full flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0B1120] shadow-xl">
      {/* macOS Browser Titlebar & Route Tabs */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-[#0F172A] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500/85" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/85" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/85" />
        </div>

        <div className="flex flex-1 items-center gap-1 overflow-x-auto px-2">
          {pages.map((p) => {
            const isAct = p.id === activePage.id;
            return (
              <button
                key={p.id}
                type="button"
                title={`${p.title} (${p.route})`}
                onClick={() => onSelectPage(p.id)}
                className={`max-w-[118px] shrink-0 truncate rounded-md px-2 py-0.5 text-[10px] transition ${
                  isAct
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.title}
              </button>
            );
          })}
        </div>

        <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
          {fwLabel}
        </span>
      </div>

      {/* URL Address Bar */}
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-800 bg-[#0C1322] px-3 py-1.5">
        <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-slate-950/90 px-2.5 py-1 text-[10px] font-mono text-slate-300">
          {systemResurrected ? (
            <Lock className="h-3 w-3 text-emerald-400 shrink-0" />
          ) : (
            <WifiOff className="h-3 w-3 text-rose-400 shrink-0" />
          )}
          <span className="truncate">https://preview.local{activePage.route}</span>
        </div>
        <span
          className={`shrink-0 font-mono text-[10px] font-semibold ${
            systemResurrected ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {systemResurrected ? '200 OK' : '502 ERR'}
        </span>
      </div>

      {/* Clean Interactive Web Viewport */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-slate-100">
        <div className="rounded-xl bg-slate-900/90 px-3 py-2 border border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="h-4 w-4 text-blue-400 shrink-0" />
              <div className="truncate text-xs font-semibold text-white">
                {activePage.title || projectName}
              </div>
            </div>
            <span className="shrink-0 text-[10px] text-slate-400">
              {activePage.elements.length} 个交互组件
            </span>
          </div>
          {activePage.description && (
            <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-400">
              {activePage.description}
            </p>
          )}
        </div>

        {!systemResurrected ? (
          <div className="rounded-xl border border-rose-500/45 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <ServerCrash className="h-4 w-4 text-rose-400 shrink-0" />
              <span>后端接口失联 (502) · 点击下方组件查看详情</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>已通过契约模拟接管，原前端零改动正常运行</span>
          </div>
        )}

        <div className="space-y-2">
          {activePage.elements.map((probe: UiProbeElement) => {
            const isSelected = probe.id === selectedUiId;
            return (
              <button
                key={probe.id}
                type="button"
                onClick={() => onSelectUi(probe.id)}
                className={`flex w-full flex-col rounded-xl p-3 text-left transition-all ${
                  isSelected
                    ? 'ring-2 ring-blue-500 bg-blue-500/15'
                    : !systemResurrected
                      ? 'border border-dashed border-rose-500/40 bg-rose-950/20 hover:ring-1 hover:ring-blue-400'
                      : 'border border-slate-800 bg-slate-900/80 hover:ring-1 hover:ring-blue-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-100">
                    {probe.label}
                  </span>
                  <span
                    className={`shrink-0 text-[10px] font-medium ${
                      systemResurrected ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {systemResurrected ? '已连通' : '502 失联'}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                  <MousePointerClick className="h-3 w-3 text-blue-400 shrink-0" />
                  <span className="truncate">{probe.description}</span>
                </div>
              </button>
            );
          })}
        </div>

        {!systemResurrected && (
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-[10px] text-slate-400">
            <Archive className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>仅浏览器本地缓存残留可见</span>
          </div>
        )}
      </div>
    </div>
  );
};
