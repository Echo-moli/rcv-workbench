import React, { Suspense, lazy } from 'react';
import { WorkbenchProvider, useWorkbench } from './store/WorkbenchContext';
import { CockpitHeader } from './components/Layout/CockpitHeader';
import { CrossLinkBar } from './components/Layout/CrossLinkBar';
import { GuidedTourOverlay } from './components/Layout/GuidedTourOverlay';
import { LiveCodeAnalyzerModal } from './components/Layout/LiveCodeAnalyzerModal';
import { JsonImportModal } from './components/Layout/JsonImportModal';
import { PlatformExportModal } from './components/Layout/PlatformExportModal';

const OverviewStoryView = lazy(() => import('./views/OverviewStoryView'));
const VisualParserView = lazy(() => import('./views/VisualParserView'));
const CTScannerView = lazy(() => import('./views/CTScannerView'));
const SoftwareCityView = lazy(() => import('./views/SoftwareCityView'));
const FingerprintMatrixView = lazy(() => import('./views/FingerprintMatrixView'));
const StatechartView = lazy(() => import('./views/StatechartView'));
const ContractStudioView = lazy(() => import('./views/ContractStudioView'));
const VerifyHardenView = lazy(() => import('./views/VerifyHardenView'));

const ViewFallback: React.FC = () => (
  <div className="flex h-[60vh] items-center justify-center text-xs text-slate-400">
    正在加载视图模块...
  </div>
);

const WorkbenchShell: React.FC = () => {
  const { activeTab, jsonImportOpen, setJsonImportOpen, exportHubOpen, setExportHubOpen } =
    useWorkbench();

  return (
    <div className="bg-telemetry-grid flex min-h-screen flex-col">
      <CockpitHeader />
      <CrossLinkBar />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-6 py-3.5">
        <Suspense fallback={<ViewFallback />}>
          {activeTab === 'overview' && <OverviewStoryView />}
          {activeTab === 'parser' && <VisualParserView />}
          {activeTab === 'ct' && <CTScannerView />}
          {activeTab === 'city' && <SoftwareCityView />}
          {activeTab === 'fingerprint' && <FingerprintMatrixView />}
          {activeTab === 'statechart' && <StatechartView />}
          {activeTab === 'contract' && <ContractStudioView />}
          {activeTab === 'verify' && <VerifyHardenView />}
        </Suspense>
      </main>

      <GuidedTourOverlay />
      <LiveCodeAnalyzerModal />
      <JsonImportModal open={jsonImportOpen} onClose={() => setJsonImportOpen(false)} />
      <PlatformExportModal open={exportHubOpen} onClose={() => setExportHubOpen(false)} />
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
