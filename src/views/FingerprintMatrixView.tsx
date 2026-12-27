import React, { useState } from 'react';
import { useWorkbench } from '../store/WorkbenchContext';
import { Step2ModeBar } from '../components/Layout/Step2ModeBar';
import { CirclePackingFingerprint } from '../components/FingerprintMatrix/CirclePackingFingerprint';
import { ReconstructabilityMatrix } from '../components/FingerprintMatrix/ReconstructabilityMatrix';
import { ThreeSourceDiffPanel } from '../components/FingerprintMatrix/ThreeSourceDiffPanel';
import { ProvenanceSchemaLab } from '../components/FingerprintMatrix/ProvenanceSchemaLab';

type SubTabId = 'bubbles' | 'priority' | 'diff' | 'provenance';

const SUB_TABS: Array<{ id: SubTabId; label: string }> = [
  { id: 'bubbles', label: '代码气泡' },
  { id: 'priority', label: '复活优先级' },
  { id: 'diff', label: '三源核对' },
  { id: 'provenance', label: '溯源与 Schema' },
];

export const FingerprintMatrixView: React.FC = () => {
  const { themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const [activeSubTab, setActiveSubTab] = useState<SubTabId>('bubbles');

  const subSwitcher = (
    <div
      className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
        isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
      }`}
    >
      {SUB_TABS.map((tab) => {
        const active = activeSubTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              active
                ? isLight
                  ? 'bg-slate-900 text-white keep-white'
                  : 'bg-slate-700 text-white keep-white'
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
  );

  return (
    <section className="flex flex-col">
      {/* Single Top Row: Step2ModeBar with integrated 3-pill switcher */}
      <Step2ModeBar rightSlot={subSwitcher} />

      {/* Single Spacious Visual Card fitting 100vh */}
      <div className="h-[calc(100vh-145px)] min-h-[520px] overflow-auto">
        {activeSubTab === 'bubbles' && <CirclePackingFingerprint />}
        {activeSubTab === 'priority' && <ReconstructabilityMatrix />}
        {activeSubTab === 'diff' && <ThreeSourceDiffPanel />}
        {activeSubTab === 'provenance' && <ProvenanceSchemaLab />}
      </div>
    </section>
  );
};

export default FingerprintMatrixView;
