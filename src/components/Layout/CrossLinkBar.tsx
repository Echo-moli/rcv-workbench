import React from 'react';
import {
  Link2,
  FileCode,
  MousePointerClick,
  GitCommitHorizontal,
  Webhook,
  ArrowUpRight,
  X,
} from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { WorkbenchTab } from '../../types/rcv';

const QUICK_JUMPS: { tab: WorkbenchTab; label: string }[] = [
  { tab: 'city', label: '① 3D城市' },
  { tab: 'fingerprint', label: '② 代码体检' },
  { tab: 'ct', label: '③ CT透视' },
  { tab: 'statechart', label: '④ 交互流程' },
  { tab: 'contract', label: '⑤ 后端复活' },
  { tab: 'verify', label: '⑥ 验收灾备' },
];

export const CrossLinkBar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    selectedModule,
    selectedUi,
    selectedState,
    selectedApi,
    clearSelection,
  } = useWorkbench();

  // Auto-hide when nothing is selected so screens stay spacious & uncluttered by default
  const hasSelection = Boolean(selectedModule || selectedUi || selectedState || selectedApi);
  if (!hasSelection) return null;

  return (
    <div className="border-b border-cyan-500/20 bg-[#0A1222]/90 px-4 py-1.5 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 font-medium text-cyan-300">
            <Link2 className="h-3.5 w-3.5" />
            当前联动焦点
          </span>

          {selectedModule && (
            <button
              type="button"
              onClick={() => setActiveTab('city')}
              className="flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-amber-200 transition hover:border-amber-400/50"
            >
              <FileCode className="h-3 w-3 text-amber-400" />
              <span className="text-slate-400">源码</span>
              <span className="font-mono font-medium">{selectedModule.name}</span>
            </button>
          )}

          {selectedUi && (
            <button
              type="button"
              onClick={() => setActiveTab('ct')}
              className="flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-cyan-200 transition hover:border-cyan-400/50"
            >
              <MousePointerClick className="h-3 w-3 text-cyan-400" />
              <span className="text-slate-400">界面</span>
              <span className="max-w-[150px] truncate font-medium">{selectedUi.label}</span>
            </button>
          )}

          {selectedState && (
            <button
              type="button"
              onClick={() => setActiveTab('statechart')}
              className="flex items-center gap-1 rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-violet-200 transition hover:border-violet-400/50"
            >
              <GitCommitHorizontal className="h-3 w-3 text-violet-400" />
              <span className="text-slate-400">流程</span>
              <span className="font-medium">{selectedState.label}</span>
            </button>
          )}

          {selectedApi && (
            <button
              type="button"
              onClick={() => setActiveTab('contract')}
              className="flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-200 transition hover:border-emerald-400/50"
            >
              <Webhook className="h-3 w-3 text-emerald-400" />
              <span className="text-slate-400">接口</span>
              <span className="font-mono font-medium">{selectedApi.path}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-1 lg:flex">
            {QUICK_JUMPS.filter((q) => q.tab !== activeTab).map((jump) => (
              <button
                key={jump.tab}
                type="button"
                onClick={() => setActiveTab(jump.tab)}
                className="flex items-center gap-0.5 rounded border border-slate-800 bg-slate-900/60 px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:border-cyan-500/40 hover:text-cyan-200"
              >
                <span>{jump.label}</span>
                <ArrowUpRight className="h-2.5 w-2.5" />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={clearSelection}
            className="inline-flex items-center gap-0.5 rounded-md border border-slate-700/80 px-2 py-0.5 text-[10px] text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            title="清除焦点并隐藏联动条"
          >
            <X className="h-3 w-3" />
            <span>收起</span>
          </button>
        </div>
      </div>
    </div>
  );
};
