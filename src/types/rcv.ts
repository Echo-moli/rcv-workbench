export type WorkbenchTab =
  | 'overview'
  | 'parser'
  | 'city'
  | 'fingerprint'
  | 'ct'
  | 'statechart'
  | 'contract'
  | 'verify';

export type DetectedFramework =
  | 'wechat-miniprogram'
  | 'react'
  | 'vue'
  | 'web-h5'
  | 'bundle-sourcemap'
  | 'mixed';

export type RcvPhase = 'R' | 'C' | 'V';

export type EvidenceSource = 'code' | 'doc' | 'trace';

export type DiffStatus = 'consistent' | 'doc_only' | 'code_only';

export type ReconstructGrade = 'A' | 'B' | 'C';

export type ProvenanceTier = '端侧残留' | '文献规则' | '公开数据';

export type ModuleCategory = 'pages' | 'components' | 'services' | 'utils' | 'store';

export interface MiniProgramModule {
  id: string;
  name: string;
  path: string;
  category: ModuleCategory;
  district: string;
  loc: number;
  complexity: number;
  /** Box-plot normalized height tier (1 = Q1 low, 5 = Q4+ outlier) */
  heightTier: 1 | 2 | 3 | 4 | 5;
  storageKeys: string[];
  apiIds: string[];
  stateIds: string[];
  uiElementIds: string[];
  dependencies: string[];
  evidenceSources: EvidenceSource[];
  /** 0.0 - 1.0 confidence score */
  confidence: number;
  diffStatus: DiffStatus;
  grade: ReconstructGrade;
  summary: string;
  codeSnippet: string;
}

export interface ThreeSourceDiffItem {
  id: string;
  entityType: 'api' | 'module' | 'storage' | 'flow';
  name: string;
  moduleId?: string;
  apiId?: string;
  status: DiffStatus;
  inCode: boolean;
  inDoc: boolean;
  inTrace: boolean;
  confidence: number;
  detail: string;
  resolution: string;
}

export interface ReconstructabilityItem {
  id: string;
  featureName: string;
  moduleId: string;
  apiIds: string[];
  /** 0 - 100 */
  evidenceScore: number;
  /** 0 - 100 */
  businessValue: number;
  /** 0 - 100 */
  rebuildCost: number;
  grade: ReconstructGrade;
  rationale: string;
  status: 'reconstructed' | 'mocked' | 'deferred';
}

export interface UiProbeElement {
  id: string;
  pageId: string;
  label: string;
  elementType:
    | 'button'
    | 'card'
    | 'map-pin'
    | 'audio-bar'
    | 'tab'
    | 'badge'
    | 'input'
    | 'list-item';
  /** Percentage coordinates (0-100) inside the simulated WeChat Mini Program screen */
  x: number;
  y: number;
  w: number;
  h: number;
  moduleId: string;
  stateId: string;
  apiId?: string;
  storageKey?: string;
  wxmlSnippet: string;
  jsSnippet: string;
  description: string;
}

export interface MiniProgramPage {
  id: string;
  title: string;
  route: string;
  moduleId: string;
  description: string;
  elements: UiProbeElement[];
}

export interface StatechartNode {
  id: string;
  label: string;
  enLabel: string;
  type: 'initial' | 'normal' | 'composite' | 'offline' | 'error' | 'final';
  group: 'discovery' | 'navigation' | 'audio' | 'offline' | 'user';
  /** Logical layout coordinates for SVG canvas (0-1000 x 0-600) */
  x: number;
  y: number;
  moduleId: string;
  apiIds: string[];
  uiElementIds: string[];
  entryAction?: string;
  exitAction?: string;
  invariants?: string[];
  description: string;
}

export interface StatechartTransition {
  id: string;
  from: string;
  to: string;
  event: string;
  guard?: string;
  action?: string;
  apiId?: string;
  isOfflineFallback?: boolean;
  e2ePathIds?: string[];
}

export interface ApiEndpoint {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  summary: string;
  tag: string;
  moduleIds: string[];
  stateIds: string[];
  uiElementIds: string[];
  diffStatus: DiffStatus;
  confidence: number;
  evidenceSources: EvidenceSource[];
  requestSchema: Record<string, string>;
  responseExample: Record<string, unknown>;
  mockLatencyMs: number;
  contractVerified: boolean;
  cloudbaseFnName: string;
  selfHostedHandler: string;
}

export type AiLoopStage =
  | 'generate'
  | 'static_check'
  | 'contract_test'
  | 'human_adjudicate';

export interface AiLoopTask {
  id: string;
  apiId: string;
  title: string;
  stage: AiLoopStage;
  status: 'passed' | 'running' | 'failed' | 'needs_review';
  iteration: number;
  staticIssues: number;
  contractPassRate: number;
  promptSummary: string;
  diffNote: string;
  humanDecision?: string;
}

export interface ArchitectureComparisonMetric {
  id: string;
  dimension: string;
  cloudbaseScore: number;
  cloudRunScore?: number;
  selfHostedScore: number;
  cloudbaseDetail: string;
  cloudRunDetail?: string;
  selfHostedDetail: string;
  winner: 'cloudbase' | 'cloudrun' | 'self_hosted' | 'tie';
}

export interface SeedDataItem {
  id: string;
  entity: string;
  tableName: string;
  recordCount: number;
  provenance: ProvenanceTier;
  confidence: number;
  sourceDetail: string;
  sampleJson: Record<string, unknown>;
  apiIds: string[];
}

export interface E2eTimelineFrame {
  step: number;
  timestampMs: number;
  action: string;
  screenTitle: string;
  activeUiId?: string;
  activeStateId: string;
  activeApiId?: string;
  status: 'ok' | 'warn' | 'fallback';
  screenshotNote: string;
  telemetryLog: string;
}

export interface E2ePath {
  id: string;
  name: string;
  routeSummary: string;
  priority: 'P0' | 'P1' | 'P2';
  status: 'passed' | 'degraded' | 'failed';
  durationMs: number;
  assertionsPassed: number;
  assertionsTotal: number;
  moduleIds: string[];
  apiIds: string[];
  stateIds: string[];
  frames: E2eTimelineFrame[];
}

export interface DrDrillStep {
  id: string;
  stepOrder: number;
  title: string;
  faultInjection: string;
  expectedBehavior: string;
  actualRtoSec: number;
  targetRtoSec: number;
  status: 'passed' | 'simulated';
  affectedStateIds: string[];
  affectedApiIds: string[];
}

export interface ExperimentRecord {
  id: string;
  group: 'controlled' | 'ablation';
  label: string;
  variant: string;
  contractCoveragePct: number;
  pageAvailabilityPct: number;
  hallucinationRatePct: number;
  rebuildHours: number;
  e2ePassRatePct: number;
  notes: string;
}

export interface VPhaseMetrics {
  contractCoveragePct: number;
  pageAvailabilityPct: number;
  e2ePassCount: number;
  e2eTotalCount: number;
  avgMockLatencyMs: number;
  drDrillRtoSec: number;
  seedDataIntegrityPct: number;
}

export interface DatasetMetadata {
  projectName: string;
  miniProgramName: string;
  version: string;
  isSandboxDemo: boolean;
  sandboxBannerText: string;
  generatedAt: string;
  targetPlatform?: DetectedFramework;
  legacyAssetsSummary: {
    frontendFiles: number;
    thesisChapters: number;
    runtimeTraces: number;
  };
}

export interface RcvDataset {
  metadata: DatasetMetadata;
  modules: MiniProgramModule[];
  threeSourceDiffs: ThreeSourceDiffItem[];
  reconstructabilityMatrix: ReconstructabilityItem[];
  miniProgramPages: MiniProgramPage[];
  stateNodes: StatechartNode[];
  stateTransitions: StatechartTransition[];
  apiEndpoints: ApiEndpoint[];
  aiLoopTasks: AiLoopTask[];
  architectureComparison: ArchitectureComparisonMetric[];
  seedDataPipeline: SeedDataItem[];
  e2ePaths: E2ePath[];
  drDrillSteps: DrDrillStep[];
  experiments: ExperimentRecord[];
  vPhaseMetrics: VPhaseMetrics;
}
