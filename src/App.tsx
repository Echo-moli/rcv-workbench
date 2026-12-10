import React from 'react';
import { WorkbenchProvider, useWorkbench } from './store/WorkbenchContext';
import { CockpitHeader } from './components/Layout/CockpitHeader';
import { VisualParserView } from './views/VisualParserView';
import { SoftwareCityView } from './views/SoftwareCityView';
import { FingerprintMatrixView } from './views/FingerprintMatrixView';
import { CTScannerView } from './views/CTScannerView';
import { StatechartView } from './views/StatechartView';
import { ContractStudioView } from './views/ContractStudioView';
import { VerifyHardenView } from './views/VerifyHardenView';

const WorkbenchShell: React.FC = () => {
  const { activeTab } = useWorkbench();

  return (
    <div className="bg-telemetry-grid flex min-h-screen flex-col">
      <CockpitHeader />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-6 py-3.5">
        {(activeTab === 'parser' || activeTab === 'overview') && <VisualParserView />}
        {activeTab === 'ct' && <CTScannerView />}
        {activeTab === 'city' && <SoftwareCityView />}
        {activeTab === 'fingerprint' && <FingerprintMatrixView />}
        {activeTab === 'statechart' && <StatechartView />}
        {activeTab === 'contract' && <ContractStudioView />}
        {activeTab === 'verify' && <VerifyHardenView />}
      </main>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <WorkbenchProvider>
      <WorkbenchShell />
    </WorkbenchProvider>
  );
};

export default App;
