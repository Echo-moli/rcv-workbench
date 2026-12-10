import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { WorkbenchTab } from '../../types/rcv';

const STEP2_MODES: { id: WorkbenchTab; label: string }[] = [
  { id: 'ct', label: '界面透视' },
  { id: 'city', label: '3D 城市' },
  { id: 'fingerprint', label: '代码气泡与分级' },
  { id: 'statechart', label: '交互流程' },
];

interface Step2ModeBarProps {
  rightSlot?: React.ReactNode;
}

export const Step2ModeBar: React.FC<Step2ModeBarProps> = ({ rightSlot }) => {
  const { activeTab, setActiveTab, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Neutral Segmented Control */}
      <div
        className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
          isLight
            ? 'border-slate-200 bg-white shadow-xs'
            : 'border-slate-800 bg-slate-900'
        }`}
        role="tablist"
        aria-label="视觉透视子视图"
      >
        {STEP2_MODES.map((mode) => {
          const active = activeTab === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(mode.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? isLight
                    ? 'bg-slate-900 text-white keep-white'
                    : 'bg-slate-700 text-white keep-white'
                  : isLight
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {/* Right: Optional Contextual Controls + Next Step Primary CTA */}
      <div className="flex flex-wrap items-center gap-2.5">
        {rightSlot}
        <button
          type="button"
          onClick={() => setActiveTab('contract')}
          className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
        >
          <span>下一步：复活后端</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
