import React from 'react';
import { CheckCircle2, Laptop, Smartphone } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';

interface RingProps {
  percent: number;
  color: string;
  label: string;
  isLight: boolean;
}

const ProgressRing: React.FC<RingProps> = ({ percent, color, label, isLight }) => {
  const size = 56;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-[56px] w-[56px] shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isLight ? '#E2E8F0' : 'rgba(148, 163, 184, 0.16)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 600ms ease-out' }}
        />
      </svg>
      <span
        className={`absolute font-mono text-[11px] font-bold ${
          isLight ? 'text-slate-900' : 'text-slate-100'
        }`}
      >
        {label}
      </span>
    </div>
  );
};

export const TelemetryKpiStrip: React.FC = () => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const m = dataset.vPhaseMetrics;
  const e2ePct =
    m.e2eTotalCount > 0 ? Math.round((m.e2ePassCount / m.e2eTotalCount) * 100) : 0;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: 接口复活率 */}
      <div className="glass-panel flex items-center gap-3.5 rounded-2xl px-4 py-3">
        <ProgressRing
          percent={m.contractCoveragePct}
          color={isLight ? '#0284C7' : '#06B6D4'}
          label={`${m.contractCoveragePct.toFixed(0)}%`}
          isLight={isLight}
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">接口复活率</div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            平均响应 <span className="font-mono text-cyan-300">{m.avgMockLatencyMs}ms</span>
          </p>
        </div>
      </div>

      {/* KPI 2: 页面可用率 */}
      <div className="glass-panel flex items-center gap-3.5 rounded-2xl px-4 py-3">
        <ProgressRing
          percent={m.pageAvailabilityPct}
          color={isLight ? '#059669' : '#10B981'}
          label={`${m.pageAvailabilityPct.toFixed(0)}%`}
          isLight={isLight}
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">页面可用率</div>
          <p className="mt-0.5 text-[11px] text-slate-400">零白屏崩溃 · 完整度 {m.seedDataIntegrityPct}%</p>
        </div>
      </div>

      {/* KPI 3: 8 条自动回归通过 */}
      <div className="glass-panel flex items-center gap-3.5 rounded-2xl px-4 py-3">
        <ProgressRing
          percent={e2ePct}
          color={isLight ? '#D97706' : '#F59E0B'}
          label={`${m.e2ePassCount}/${m.e2eTotalCount}`}
          isLight={isLight}
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            {m.e2eTotalCount} 条自动回归通过
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">覆盖首页、地图、语音与离线</p>
        </div>
      </div>

      {/* KPI 4: 双环境实测 */}
      <div className="glass-panel flex flex-col justify-center gap-2 rounded-2xl px-4 py-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-100">
          <span>双环境实测通过</span>
          <span className="font-mono text-[10px] text-cyan-300">恢复 {m.drDrillRtoSec}s</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-200">
              <Laptop className="h-3 w-3 text-emerald-400" />
              开发者工具
            </span>
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-200">
              <Smartphone className="h-3 w-3 text-emerald-400" />
              真机实测
            </span>
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          </div>
        </div>
      </div>
    </div>
  );
};
