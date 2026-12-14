import type { StatechartNode, StatechartTransition } from '../types/rcv';
import type { SimContextSnapshot, SimTraceEntry } from '../components/Statechart/StateSimulatorPanel';

export function createInitialSimContext(): SimContextSnapshot {
  return {
    scenicId: null,
    currentPoiId: null,
    gpsFenceActive: false,
    audioStatus: 'idle',
    offlineMode: false,
    offlineBundleVerified: false,
    routeWaypoints: 0,
    pendingCheckinQueue: 0,
    lastApiCalled: '—',
    lastSetDataPatch: '{}',
  };
}

export interface SimulationStepResult {
  nextStateId: string;
  nextContext: SimContextSnapshot;
  changedKeys: string[];
  traceEntry: SimTraceEntry;
}

/**
 * Pure deterministic state-machine transition evaluator used by StatechartView
 * and StateSimulatorPanel. Accepts an optional `formatTime` function for deterministic tests.
 */
export function simulateTransition(params: {
  currentStateId: string;
  transition: StatechartTransition;
  context: SimContextSnapshot;
  nodesById: Map<string, StatechartNode>;
  stepNumber: number;
  formatTime?: () => string;
}): SimulationStepResult {
  const { currentStateId, transition, context, nodesById, stepNumber, formatTime } = params;
  const fromNode = nodesById.get(currentStateId);
  const toNode = nodesById.get(transition.to);

  const next: SimContextSnapshot = { ...context };
  const evt = transition.event;
  const action = transition.action ?? toNode?.entryAction ?? '';

  if (evt === 'APP_READY') {
    next.lastApiCalled = 'GET /api/v1/scenics';
    next.lastSetDataPatch = '{ scenicList: [...], hydrated: true }';
  } else if (evt === 'SELECT_SCENIC') {
    next.scenicId = 'scenic-westlake';
    next.lastApiCalled = 'GET /api/v1/scenics/westlake/pois';
    next.lastSetDataPatch = '{ scenicId: "scenic-westlake" }';
  } else if (evt === 'PLAN_ROUTE') {
    next.routeWaypoints = 6;
    next.lastApiCalled = 'POST /api/v1/routes/plan';
    next.lastSetDataPatch = '{ polyline: [6 waypoints] }';
  } else if (evt === 'ARRIVE_WAYPOINT' || evt.includes('FENCE_ENTER')) {
    next.gpsFenceActive = true;
    next.currentPoiId = 'poi-broken-bridge';
    next.lastApiCalled = 'GET /api/v1/pois/poi-broken-bridge';
    next.lastSetDataPatch = '{ activePoiId: "poi-broken-bridge", fenceActive: true }';
  } else if (evt === 'PLAY_AUDIO' || evt === 'RESUME_AUDIO') {
    next.audioStatus = 'playing';
    next.lastSetDataPatch = '{ audioStatus: "playing" }';
  } else if (evt === 'PAUSE_AUDIO') {
    next.audioStatus = 'paused';
    next.lastSetDataPatch = '{ audioStatus: "paused" }';
  } else if (evt === 'TAP_CHECKIN') {
    if (next.offlineMode) {
      next.pendingCheckinQueue += 1;
      next.lastApiCalled = 'queued (offline)';
      next.lastSetDataPatch = `{ pendingCheckinQueue: ${next.pendingCheckinQueue} }`;
    } else {
      next.lastApiCalled = 'POST /api/v1/footprints/checkin';
      next.lastSetDataPatch = '{ checkedIn: true }';
    }
  } else if (evt === 'START_OFFLINE_DL') {
    next.offlineBundleVerified = true;
    next.lastApiCalled = 'GET /api/v1/offline/manifest';
    next.lastSetDataPatch = '{ offlineBundleVerified: true }';
  } else if (transition.isOfflineFallback || evt.includes('NET_LOST') || evt === 'NETWORK_TIMEOUT') {
    next.offlineMode = true;
    next.pendingCheckinQueue = Math.max(1, next.pendingCheckinQueue);
    next.lastApiCalled = 'fallback: localStorage';
    next.lastSetDataPatch = '{ offlineMode: true }';
  } else if (evt === 'NETWORK_RECOVERED') {
    next.offlineMode = false;
    next.pendingCheckinQueue = 0;
    next.lastApiCalled = 'POST /cloud/tour-footprint-sync';
    next.lastSetDataPatch = '{ offlineMode: false, pendingCheckinQueue: 0 }';
  } else {
    next.lastApiCalled = transition.apiId ?? (action || 'local-transition');
    next.lastSetDataPatch = `{ activeState: "${toNode?.id ?? transition.to}" }`;
  }

  const changedKeys = (Object.keys(next) as Array<keyof SimContextSnapshot>).filter(
    (k) => next[k] !== context[k]
  );

  const time = formatTime
    ? formatTime()
    : new Date().toLocaleTimeString('zh-CN', { hour12: false });

  const traceEntry: SimTraceEntry = {
    step: stepNumber,
    time,
    event: transition.event,
    fromLabel: fromNode?.label ?? currentStateId,
    toLabel: toNode?.label ?? transition.to,
    action: transition.action,
    isOfflineFallback: transition.isOfflineFallback,
  };

  return {
    nextStateId: transition.to,
    nextContext: next,
    changedKeys,
    traceEntry,
  };
}
