import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkbenchProvider, useWorkbench } from '../src/store/WorkbenchContext';
import { createInitialSimContext, simulateTransition } from '../src/utils/stateMachineEngine';
import { TOUR_GUIDE_DATASET } from '../src/data/tourGuideData';
import { CTScannerView } from '../src/views/CTScannerView';
import { StatechartView } from '../src/views/StatechartView';
import { CrossLinkBar } from '../src/components/Layout/CrossLinkBar';
import { TimeTravelE2eReplay } from '../src/components/VerifyHarden/TimeTravelE2eReplay';
import { App } from '../src/App';

describe('stateMachineEngine deterministic simulation', () => {
  it('evolves context snapshot deterministically across transitions and offline fallback', () => {
    const nodesById = new Map(TOUR_GUIDE_DATASET.stateNodes.map((n) => [n.id, n]));
    let ctx = createInitialSimContext();

    const tr1 = TOUR_GUIDE_DATASET.stateTransitions.find((t) => t.event === 'APP_READY')!;
    const step1 = simulateTransition({
      currentStateId: tr1.from,
      transition: tr1,
      context: ctx,
      nodesById,
      stepNumber: 1,
      formatTime: () => '12:00:00',
    });
    expect(step1.nextStateId).toBe(tr1.to);
    expect(step1.nextContext.lastApiCalled).toBe('GET /api/v1/scenics');
    expect(step1.changedKeys).toContain('lastApiCalled');
    expect(step1.traceEntry.time).toBe('12:00:00');
    ctx = step1.nextContext;

    const offlineTr = TOUR_GUIDE_DATASET.stateTransitions.find((t) => t.isOfflineFallback)!;
    const step2 = simulateTransition({
      currentStateId: offlineTr.from,
      transition: offlineTr,
      context: ctx,
      nodesById,
      stepNumber: 2,
      formatTime: () => '12:00:05',
    });
    expect(step2.nextContext.offlineMode).toBe(true);
    expect(step2.traceEntry.isOfflineFallback).toBe(true);
  });
});

describe('WorkbenchContext selection anchoring & JSON import integrity', () => {
  it('clears stale API/State/UI anchors when selecting a module without linked APIs', () => {
    const Probe: React.FC = () => {
      const wb = useWorkbench();
      const modWithApi = wb.dataset.modules.find((m) => m.apiIds.length > 0)!;
      const modWithoutApi = wb.dataset.modules.find((m) => m.apiIds.length === 0)!;
      return (
        <div>
          <button onClick={() => wb.selectModule(modWithApi.id)}>pick-with-api</button>
          <button onClick={() => wb.selectModule(modWithoutApi.id)}>pick-no-api</button>
          <div data-testid="api-id">{wb.selectedApiId ?? 'null'}</div>
        </div>
      );
    };

    render(
      <WorkbenchProvider>
        <Probe />
      </WorkbenchProvider>
    );

    fireEvent.click(screen.getByText('pick-with-api'));
    expect(screen.getByTestId('api-id').textContent).not.toBe('null');

    fireEvent.click(screen.getByText('pick-no-api'));
    expect(screen.getByTestId('api-id').textContent).toBe('null');
  });

  it('rejects oversized (>5MB) JSON and strips dangling references without shallow-merging sandbox data', () => {
    let importResult: { ok: boolean; error?: string } = { ok: false };
    let snapshotModules = 0;
    let snapshotStates = 0;
    let snapshotDanglingCount = 0;

    const Probe: React.FC = () => {
      const wb = useWorkbench();
      snapshotModules = wb.dataset.modules.length;
      snapshotStates = wb.dataset.stateNodes.length;
      snapshotDanglingCount = wb.dataset.modules[0]?.apiIds.length ?? 0;

      const customPayload = JSON.stringify({
        metadata: { projectName: '自定义项目', miniProgramName: '自定义项目' },
        modules: [
          {
            ...TOUR_GUIDE_DATASET.modules[0],
            id: 'custom-mod-1',
            apiIds: ['api-ghost-999'],
            stateIds: ['st-ghost-999'],
            uiElementIds: ['ui-ghost-999'],
            dependencies: ['mod-ghost-999'],
          },
        ],
        apiEndpoints: [],
      });

      return (
        <div>
          <button
            onClick={() => {
              importResult = wb.importCustomJson('x'.repeat(5 * 1024 * 1024 + 10));
            }}
          >
            import-huge
          </button>
          <button
            onClick={() => {
              importResult = wb.importCustomJson(customPayload);
            }}
          >
            import-custom
          </button>
        </div>
      );
    };

    render(
      <WorkbenchProvider>
        <Probe />
      </WorkbenchProvider>
    );

    fireEvent.click(screen.getByText('import-huge'));
    expect(importResult.ok).toBe(false);
    expect(importResult.error).toContain('5MB');

    fireEvent.click(screen.getByText('import-custom'));
    expect(importResult.ok).toBe(true);
    expect(snapshotModules).toBe(1);
    expect(snapshotStates).toBe(0);
    expect(snapshotDanglingCount).toBe(0);
  });
});

describe('UI mounting, CrossLinkBar dismissal, StateSimulatorPanel & TimeTravelE2eReplay', () => {
  it('mounts Overview, GuidedTour, LiveAnalyzer, and JsonImport entry points in App', async () => {
    render(<App />);
    expect(screen.getByLabelText('故事总览')).toBeInTheDocument();
    expect(screen.getByLabelText('现场真解析')).toBeInTheDocument();
    expect(screen.getByLabelText('导入 JSON')).toBeInTheDocument();
    expect(screen.getByLabelText('新手导览')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('导入 JSON'));
    expect(screen.getByText('导入真实三源逆向分析 JSON')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('关闭弹窗'));
    fireEvent.click(screen.getByLabelText('故事总览'));
    await waitFor(() => {
      expect(screen.getByText(/后端被误删|三步无损复活|RCV/i)).toBeInTheDocument();
    });
  });

  it('respects CrossLinkBar dismissal on CTScannerView without auto-reselecting immediately', () => {
    render(
      <WorkbenchProvider>
        <CrossLinkBar />
        <CTScannerView />
      </WorkbenchProvider>
    );

    expect(screen.getByText('当前联动焦点')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('清除焦点并隐藏联动条'));
    expect(screen.queryByText('当前联动焦点')).not.toBeInTheDocument();
  });

  it('mounts StateSimulatorPanel inside StatechartView and records trace log steps', () => {
    render(
      <WorkbenchProvider>
        <StatechartView />
      </WorkbenchProvider>
    );

    expect(screen.getByText('已走过的操作足迹')).toBeInTheDocument();
    const simButtons = screen.getAllByText('点击模拟');
    expect(simButtons.length).toBeGreaterThan(0);
    fireEvent.click(simButtons[0]);
    expect(screen.getByText('1 步')).toBeInTheDocument();
  });

  it('provides accessible aria-labels on TimeTravelE2eReplay controls', () => {
    render(
      <WorkbenchProvider>
        <TimeTravelE2eReplay />
      </WorkbenchProvider>
    );
    expect(screen.getByLabelText('重置到第 1 步')).toBeInTheDocument();
    expect(screen.getByLabelText('上一帧')).toBeInTheDocument();
    expect(screen.getByLabelText('下一帧')).toBeInTheDocument();
    expect(screen.getByLabelText('回放时间轴进度')).toBeInTheDocument();
  });
});
