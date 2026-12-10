import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { RotateCcw } from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import type { StatechartNode, StatechartTransition } from '../types/rcv';
import { Step2ModeBar } from '../components/Layout/Step2ModeBar';
import { StatechartCanvas } from '../components/Statechart/StatechartCanvas';
import { StateDetailCard } from '../components/Statechart/StateDetailCard';

const PLAIN_ACTION_LABEL: Record<string, string> = {
  APP_READY: '启动加载景区',
  SELECT_SCENIC: '进入智慧地图',
  PLAN_ROUTE: '规划游览路线',
  ARRIVE_WAYPOINT: '到达景点围栏',
  'TAP_MARKER / FENCE_ENTER': '点击景点锚点',
  PLAY_AUDIO: '播放语音讲解',
  PAUSE_AUDIO: '暂停讲解',
  RESUME_AUDIO: '继续播放',
  TAP_CHECKIN: '现场打卡',
  START_OFFLINE_DL: '下载离线包',
  'BUNDLE_VERIFIED + NET_LOST': '模拟断网切换',
  NETWORK_TIMEOUT: '弱网切离线',
  NETWORK_RECOVERED: '联网补传打卡',
  LAUNCH_AR_STUB: '触发 AR 降级',
};

export const StatechartView: React.FC = () => {
  const { dataset, selectedState, selectState, jumpToViewWithEntity, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  const initialNodeId = useMemo(
    () =>
      dataset.stateNodes.find((n) => n.type === 'initial')?.id ??
      dataset.stateNodes[0]?.id ??
      'st-init',
    [dataset.stateNodes]
  );

  const [simStateId, setSimStateId] = useState<string>(initialNodeId);
  const [lastTransitionId, setLastTransitionId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    setSimStateId(initialNodeId);
    setLastTransitionId(null);
  }, [initialNodeId, dataset.metadata.projectName]);

  const nodesById = useMemo(() => {
    const map = new Map<string, StatechartNode>();
    dataset.stateNodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [dataset.stateNodes]);

  const allUiElements = useMemo(
    () => dataset.miniProgramPages.flatMap((p) => p.elements),
    [dataset.miniProgramPages]
  );

  const currentSimState = nodesById.get(simStateId) ?? dataset.stateNodes[0] ?? null;
  const inspectedState = selectedState ?? currentSimState;

  const outgoingTransitions = useMemo(
    () => dataset.stateTransitions.filter((tr) => tr.from === simStateId),
    [dataset.stateTransitions, simStateId]
  );

  const handleFireTransition = useCallback(
    (tr: StatechartTransition) => {
      setSimStateId(tr.to);
      setLastTransitionId(tr.id);
      selectState(tr.to);
    },
    [selectState]
  );

  const handleReset = useCallback(() => {
    setSimStateId(initialNodeId);
    setLastTransitionId(null);
    selectState(initialNodeId);
  }, [initialNodeId, selectState]);

  const inspectedModule = useMemo(
    () =>
      inspectedState
        ? dataset.modules.find((m) => m.id === inspectedState.moduleId) ?? null
        : null,
    [dataset.modules, inspectedState]
  );

  const inspectedApis = useMemo(
    () =>
      inspectedState
        ? dataset.apiEndpoints.filter((a) => inspectedState.apiIds.includes(a.id))
        : [],
    [dataset.apiEndpoints, inspectedState]
  );

  const inspectedUiElements = useMemo(
    () =>
      inspectedState
        ? allUiElements.filter((u) => inspectedState.uiElementIds.includes(u.id))
        : [],
    [allUiElements, inspectedState]
  );

  const floatingSimulatorBar = (
    <div
      className={`inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 shadow-md ${
        isLight
          ? 'border-slate-200 bg-white/95 text-slate-800'
          : 'border-slate-700 bg-slate-900/95 text-slate-200'
      }`}
    >
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        <span>当前：{currentSimState?.label ?? '—'}</span>
      </span>

      <span className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700" />

      {outgoingTransitions.length > 0 ? (
        outgoingTransitions.slice(0, 3).map((tr) => (
          <button
            key={tr.id}
            type="button"
            onClick={() => handleFireTransition(tr)}
            className="keep-white rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-blue-700"
          >
            {PLAIN_ACTION_LABEL[tr.event] ?? tr.event}
          </button>
        ))
      ) : (
        <span className="text-xs text-slate-400">已到达终点</span>
      )}

      <button
        type="button"
        onClick={handleReset}
        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${
          isLight
            ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
        }`}
      >
        <RotateCcw className="h-3 w-3" />
        <span>重置</span>
      </button>
    </div>
  );

  return (
    <div className="flex flex-col">
      {/* Single Top Bar */}
      <Step2ModeBar />

      {/* Clean 2-Column 100vh Layout */}
      <div className="flex h-[calc(100vh-145px)] min-h-[540px] flex-col gap-5 lg:flex-row">
        <div className="min-w-0 flex-1 h-full">
          <StatechartCanvas
            nodes={dataset.stateNodes}
            transitions={dataset.stateTransitions}
            selectedStateId={inspectedState?.id ?? null}
            simStateId={simStateId}
            lastTransitionId={lastTransitionId}
            zoom={zoom}
            onZoomChange={setZoom}
            onSelectNode={(stateId) => selectState(stateId)}
            onFireTransition={handleFireTransition}
            floatingBar={floatingSimulatorBar}
          />
        </div>

        <div className="h-full lg:w-80 lg:shrink-0">
          <StateDetailCard
            stateNode={inspectedState}
            module={inspectedModule}
            apis={inspectedApis}
            uiElements={inspectedUiElements}
            onJump={jumpToViewWithEntity}
          />
        </div>
      </div>
    </div>
  );
};

export default StatechartView;
