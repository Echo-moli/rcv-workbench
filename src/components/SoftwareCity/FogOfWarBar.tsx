import React from 'react';
import { CloudFog, Flame, Route, Sparkles, CheckSquare, Square, ShieldAlert } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';

export const FogOfWarBar: React.FC = () => {
  const {
    dataset,
    simpleMode,
    fogOfWarEnabled,
    setFogOfWarEnabled,
    activatedPathIds,
    toggleActivatedPath,
    setActivatedPathIds,
    illuminatedModuleIds,
    illuminatedApiIds,
  } = useWorkbench();

  const totalModules = dataset.modules.length;
  const activeCount = dataset.modules.filter((m) => illuminatedModuleIds.has(m.id)).length;
  const activeApiCount = dataset.apiEndpoints.filter((a) => illuminatedApiIds.has(a.id)).length;
  const dormantCount = Math.max(0, totalModules - activeCount);
  const coveragePct = totalModules > 0 ? Math.min(100, Math.round((activeCount / totalModules) * 100)) : 0;

  const p0Ids = dataset.e2ePaths.filter((p) => p.priority === 'P0').map((p) => p.id);
  const allIds = dataset.e2ePaths.map((p) => p.id);

  // In simpleMode, show the 4 clearest core journeys to avoid pill overload
  const visiblePaths = simpleMode ? dataset.e2ePaths.slice(0, 4) : dataset.e2ePaths;

  return (
    <div className="glass-panel rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Fog of War master toggle + clean coverage counter */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setFogOfWarEnabled(!fogOfWarEnabled)}
            className={`group flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              fogOfWarEnabled
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 glow-amber'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200'
            }`}
          >
            <CloudFog
              className={`h-4 w-4 transition-transform ${
                fogOfWarEnabled ? 'text-amber-400 scale-110' : 'text-slate-400 group-hover:text-cyan-400'
              }`}
            />
            <span>{fogOfWarEnabled ? '关闭战争迷雾' : '开启战争迷雾'}</span>
            <span
              className={`ml-1 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                fogOfWarEnabled
                  ? 'bg-amber-400/25 text-amber-200'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {fogOfWarEnabled ? '已开启' : '未开启'}
            </span>
          </button>

          {/* Coverage counter */}
          <div className="flex items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 px-3.5 py-1.5">
            <div className="flex items-center gap-1.5 text-xs">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-slate-400">{simpleMode ? '已点亮核心文件' : '已点亮活跃主路'}</span>
              <span className="font-mono font-semibold text-amber-300">
                {activeCount}/{totalModules}
              </span>
              {!simpleMode && (
                <>
                  <span className="text-slate-600">vs</span>
                  <span className="text-slate-400">沉睡分支</span>
                  <span className="font-mono font-semibold text-slate-300">{dormantCount}</span>
                </>
              )}
            </div>
            <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-800 sm:block">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-cyan-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${coveragePct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-cyan-300">{coveragePct}%</span>
            {!simpleMode && (
              <span className="hidden border-l border-slate-800 pl-2.5 font-mono text-[10px] text-slate-400 xl:inline">
                API 覆盖 {activeApiCount}/{dataset.apiEndpoints.length}
              </span>
            )}
          </div>
        </div>

        {/* Right: Expert batch actions (hidden in simpleMode) */}
        {!simpleMode && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActivatedPathIds(p0Ids);
                if (!fogOfWarEnabled) setFogOfWarEnabled(true);
              }}
              className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200 cursor-pointer"
            >
              仅点亮 P0 主路
            </button>
            <button
              type="button"
              onClick={() => {
                setActivatedPathIds(allIds);
                if (!fogOfWarEnabled) setFogOfWarEnabled(true);
              }}
              className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
            >
              全路径点亮
            </button>
            <button
              type="button"
              onClick={() => {
                setActivatedPathIds([]);
                if (!fogOfWarEnabled) setFogOfWarEnabled(true);
              }}
              className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-400 transition hover:border-rose-400/50 hover:text-rose-200 cursor-pointer"
            >
              清空迷雾
            </button>
          </div>
        )}
      </div>

      {/* E2E User Journey Toggle Pills */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
        <div className="mr-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <Route className="h-3.5 w-3.5 text-cyan-400" />
          <span>{simpleMode ? '选择游客操作路径点亮大楼：' : 'E2E 用户旅程点亮器：'}</span>
        </div>

        {visiblePaths.map((path) => {
          const active = activatedPathIds.includes(path.id);
          const priorityColor =
            path.priority === 'P0'
              ? 'text-amber-300 border-amber-500/40 bg-amber-500/15'
              : path.priority === 'P1'
                ? 'text-cyan-300 border-cyan-500/40 bg-cyan-500/15'
                : 'text-slate-300 border-slate-600/50 bg-slate-800/60';

          return (
            <button
              key={path.id}
              type="button"
              onClick={() => {
                toggleActivatedPath(path.id);
                if (!fogOfWarEnabled) setFogOfWarEnabled(true);
              }}
              title={`${path.routeSummary} · 经过 ${path.moduleIds.length} 个代码文件`}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] transition-all cursor-pointer ${
                active
                  ? 'border-amber-400/60 bg-amber-500/15 text-slate-100 shadow-[0_0_12px_-3px_rgba(245,158,11,0.45)]'
                  : 'border-slate-700/70 bg-slate-900/60 text-slate-400 hover:border-slate-500 hover:text-slate-200'
              }`}
            >
              {active ? (
                <CheckSquare className="h-3 w-3 text-amber-400" />
              ) : (
                <Square className="h-3 w-3 text-slate-500" />
              )}
              {!simpleMode && (
                <span className={`rounded border px-1 py-px font-mono text-[9px] font-semibold ${priorityColor}`}>
                  {path.priority}
                </span>
              )}
              <span className="max-w-[180px] truncate font-medium">{path.name}</span>
              <span className="font-mono text-[10px] text-slate-400">({path.moduleIds.length})</span>
              {!simpleMode && path.status === 'degraded' && (
                <ShieldAlert className="h-3 w-3 text-amber-400" aria-label="弱网降级路径" />
              )}
            </button>
          );
        })}

        {!fogOfWarEnabled && (
          <span className="ml-auto flex items-center gap-1 text-[11px] text-slate-500">
            <Sparkles className="h-3 w-3 text-amber-400/70" />
            点一下任意路径即可自动开启迷雾透视
          </span>
        )}
      </div>
    </div>
  );
};
