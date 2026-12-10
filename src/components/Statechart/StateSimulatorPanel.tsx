import React, { useState, useEffect } from 'react';
import {
  Play,
  RotateCcw,
  Terminal,
  Activity,
  WifiOff,
  ArrowRight,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import type { StatechartNode, StatechartTransition } from '../../types/rcv';

export interface SimTraceEntry {
  step: number;
  time: string;
  event: string;
  fromLabel: string;
  toLabel: string;
  action?: string;
  isOfflineFallback?: boolean;
}

export interface SimContextSnapshot {
  scenicId: string | null;
  currentPoiId: string | null;
  gpsFenceActive: boolean;
  audioStatus: 'idle' | 'playing' | 'paused';
  offlineMode: boolean;
  offlineBundleVerified: boolean;
  routeWaypoints: number;
  pendingCheckinQueue: number;
  lastApiCalled: string;
  lastSetDataPatch: string;
}

interface StateSimulatorPanelProps {
  currentState: StatechartNode | null;
  outgoingTransitions: StatechartTransition[];
  nodesById: Map<string, StatechartNode>;
  contextSnapshot: SimContextSnapshot;
  changedKeys: string[];
  traceLog: SimTraceEntry[];
  simpleMode: boolean;
  onFireTransition: (tr: StatechartTransition) => void;
  onReset: () => void;
}

const PLAIN_EVENT_NAMES: Record<string, string> = {
  APP_READY: '打开小程序 · 加载景区列表',
  SELECT_SCENIC: '点击进入「西湖」智慧地图',
  PLAN_ROUTE: '点击「一键规划古迹漫步路线」',
  ARRIVE_WAYPOINT: '走到景点 35 米电子围栏内',
  'TAP_MARKER / FENCE_ENTER': '点击地图上的「断桥残雪」锚点',
  PLAY_AUDIO: '点击「播放语音导览」',
  PAUSE_AUDIO: '点击「暂停语音讲解」',
  RESUME_AUDIO: '点击「继续播放讲解」',
  TAP_CHECKIN: '点击「到此一游」现场打卡',
  START_OFFLINE_DL: '下载西湖离线导览包',
  'BUNDLE_VERIFIED + NET_LOST': '离线包校验通过 + 模拟景区断网',
  NETWORK_TIMEOUT: '模拟山地弱网超时 → 切离线模式',
  NETWORK_RECOVERED: '网络恢复 → 自动补传离线打卡',
  LAUNCH_AR_STUB: '点击实验性 AR 识景（触发 C 级降级）',
};

export const StateSimulatorPanel: React.FC<StateSimulatorPanelProps> = ({
  currentState,
  outgoingTransitions,
  nodesById,
  contextSnapshot,
  changedKeys,
  traceLog,
  simpleMode,
  onFireTransition,
  onReset,
}) => {
  const [showTechContext, setShowTechContext] = useState(!simpleMode);

  useEffect(() => {
    setShowTechContext(!simpleMode);
  }, [simpleMode]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Live Outgoing Event Triggers (Hero Interactive Control) */}
        <div
          className={`glass-panel flex flex-col rounded-2xl p-4 ${
            showTechContext ? 'lg:col-span-5' : 'lg:col-span-7'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
                <Play className="h-3.5 w-3.5 fill-current" />
              </span>
              <div>
                <h3 className="text-xs font-semibold text-slate-100">
                  {simpleMode ? '接下来游客可以点什么？' : '实时状态机演练台 · Event Triggers'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  当前停留在：
                  <span className="font-semibold text-amber-300">
                    {currentState?.label ?? '未初始化'}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
            >
              <RotateCcw className="h-3 w-3" />
              <span>从头重演</span>
            </button>
          </div>

          <div className="mt-3 flex flex-1 flex-col gap-2">
            {outgoingTransitions.length > 0 ? (
              outgoingTransitions.map((tr) => {
                const target = nodesById.get(tr.to);
                const plainTitle = PLAIN_EVENT_NAMES[tr.event] ?? tr.event;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onFireTransition(tr)}
                    className={`group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                      tr.isOfflineFallback
                        ? 'border-rose-400/35 bg-rose-500/10 hover:border-rose-400/70 hover:bg-rose-500/20'
                        : 'border-cyan-400/30 bg-cyan-500/10 hover:border-cyan-400/70 hover:bg-cyan-500/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-xs font-semibold ${
                            tr.isOfflineFallback ? 'text-rose-200' : 'text-cyan-100'
                          }`}
                        >
                          {simpleMode ? plainTitle : tr.event}
                        </span>
                        {tr.isOfflineFallback && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] text-rose-200">
                            <WifiOff className="h-2.5 w-2.5" /> 容灾降级
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <ArrowRight className="h-2.5 w-2.5 text-amber-400" />
                          进入「{target?.label ?? tr.to}」
                        </span>
                        {!simpleMode && tr.guard && (
                          <span className="font-mono text-[9px] text-amber-300/80">
                            [{tr.guard}]
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-cyan-200 group-hover:bg-cyan-500/30 group-hover:text-white">
                      点击模拟
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-4 text-center">
                <Sparkles className="mb-1.5 h-5 w-5 text-amber-400/70" />
                <p className="text-xs text-slate-300">当前已经走完这条支线，没有后续操作了。</p>
                <button
                  type="button"
                  onClick={onReset}
                  className="mt-2 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                >
                  回到「冷启动初始化」重新演练
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Optional Middle: Live data / setData Context Snapshot (Expert or expanded) */}
        {showTechContext && (
          <div className="glass-panel flex flex-col rounded-2xl p-4 lg:col-span-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400" />
                <h3 className="text-xs font-semibold text-slate-100">
                  实时 data / setData 上下文快照
                </h3>
              </div>
              <span className="font-mono text-[10px] text-emerald-300">
                Step #{traceLog.length}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              {(Object.entries(contextSnapshot) as Array<[string, unknown]>).map(([k, v]) => {
                const changed = changedKeys.includes(k);
                return (
                  <div
                    key={k}
                    className={`rounded-lg border px-2 py-1.5 transition-colors ${
                      changed
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                        : 'border-slate-800/80 bg-[#070C17] text-slate-300'
                    } ${k === 'lastSetDataPatch' || k === 'lastApiCalled' ? 'col-span-2' : ''}`}
                  >
                    <div className="text-[9px] text-slate-500">{k}</div>
                    <div className="truncate font-semibold">
                      {typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v ?? 'null')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Right: Timestamped Transition Trace Log */}
        <div
          className={`glass-panel flex flex-col rounded-2xl p-4 ${
            showTechContext ? 'lg:col-span-3' : 'lg:col-span-5'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-cyan-400" />
              <h3 className="text-xs font-semibold text-slate-100">
                {simpleMode ? '已走过的操作足迹' : '迁移轨迹日志'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-slate-500">{traceLog.length} 步</span>
              {simpleMode && (
                <button
                  type="button"
                  onClick={() => setShowTechContext((v) => !v)}
                  className="inline-flex items-center gap-0.5 rounded-md border border-slate-700/80 bg-slate-900/70 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  <span>{showTechContext ? '收起快照' : '展开技术快照'}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${
                      showTechContext ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}
            </div>
          </div>

          <div className="mt-2.5 max-h-[210px] flex-1 space-y-1.5 overflow-y-auto pr-1">
            {traceLog.length === 0 ? (
              <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs text-slate-500">
                点击左侧任意按钮，就能实时看到游客操作是如何驱动小程序页面流转的。
              </div>
            ) : (
              [...traceLog].reverse().map((entry) => (
                <div
                  key={entry.step}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    entry.isOfflineFallback
                      ? 'border-rose-400/35 bg-rose-500/10'
                      : 'border-slate-800/90 bg-[#070C17]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[9px] text-slate-400">
                    <span className="text-amber-300 font-semibold">
                      第 {entry.step} 步 ·{' '}
                      {simpleMode ? PLAIN_EVENT_NAMES[entry.event] ?? entry.event : entry.event}
                    </span>
                    <span>{entry.time}</span>
                  </div>
                  <div className="mt-0.5 text-slate-200">
                    {entry.fromLabel} → <span className="text-cyan-300">{entry.toLabel}</span>
                  </div>
                  {!simpleMode && entry.action && (
                    <div className="mt-0.5 truncate font-mono text-[9px] text-slate-500">
                      / {entry.action}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
