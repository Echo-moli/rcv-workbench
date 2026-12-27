import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import { DrDrillSimulator } from '../components/VerifyHarden/DrDrillSimulator';
import { TimeTravelE2eReplay } from '../components/VerifyHarden/TimeTravelE2eReplay';
import { ExperimentChartsPanel } from '../components/VerifyHarden/ExperimentChartsPanel';
import { EmpiricalStatsLab } from '../components/VerifyHarden/EmpiricalStatsLab';

type VerifySubTab = 'dr' | 'e2e' | 'experiments' | 'stats_lab';

const TABS: { id: VerifySubTab; label: string }[] = [
  { id: 'dr', label: '模拟删服演练' },
  { id: 'e2e', label: '自动测试回放' },
  { id: 'experiments', label: '效率对比图表' },
  { id: 'stats_lab', label: '实证统计实验室' },
];

export const VerifyHardenView: React.FC = () => {
  const { dataset, setActiveTab, setHasSelectedProject, themeMode } = useWorkbench();
  const [subTab, setSubTab] = useState<VerifySubTab>('dr');
  const isLight = themeMode === 'light';
  const m = dataset.vPhaseMetrics;

  const handleRestartUpload = () => {
    setHasSelectedProject(false);
    setActiveTab('parser');
  };

  return (
    <section>
      {/* Single Clean Top Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Clean 3-Pill Segmented Control */}
        <div
          className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
            isLight
              ? 'border-slate-200 bg-white shadow-xs'
              : 'border-slate-800 bg-slate-900'
          }`}
          role="tablist"
        >
          {TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? isLight
                      ? 'keep-white bg-slate-900 text-white'
                      : 'keep-white bg-slate-700 text-white'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right: Quiet Inline Metrics + Subtle Restart Button */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="hidden items-center gap-2 text-xs text-slate-500 xl:flex">
            <span>
              接口恢复 <strong className="font-mono text-slate-800">{Math.round(m.contractCoveragePct)}%</strong>
            </span>
            <span>·</span>
            <span>
              页面可用 <strong className="font-mono text-slate-800">{Math.round(m.pageAvailabilityPct)}%</strong>
            </span>
            <span>·</span>
            <span>
              自动测试{' '}
              <strong className="font-mono text-slate-800">
                {m.e2ePassCount}/{m.e2eTotalCount}
              </strong>{' '}
              通过
            </span>
          </div>

          <button
            type="button"
            onClick={handleRestartUpload}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            完成 · 重新上传测试
          </button>
        </div>
      </div>

      {/* Single Clean Card Workspace */}
      {subTab === 'dr' && <DrDrillSimulator />}
      {subTab === 'e2e' && <TimeTravelE2eReplay />}
      {subTab === 'experiments' && <ExperimentChartsPanel />}
      {subTab === 'stats_lab' && <EmpiricalStatsLab />}
    </section>
  );
};

export default VerifyHardenView;
