import React, { createContext, useContext, useMemo, useState, useCallback, useEffect } from 'react';
import { TOUR_GUIDE_DATASET } from '../data/tourGuideData';
import {
  analyzeFrontendFiles,
  synthesizeRcvDatasetFromAnalysis,
  type FrontendAnalysisResult,
  type UploadedRawFile,
} from '../utils/multiFrontendAnalyzer';
import type {
  ApiEndpoint,
  MiniProgramModule,
  RcvDataset,
  RcvPhase,
  StatechartNode,
  UiProbeElement,
  WorkbenchTab,
} from '../types/rcv';

export type ThemeMode = 'dark' | 'light';

export interface GuidedTourStep {
  step: number;
  tab: WorkbenchTab;
  badge: string;
  title: string;
  description: string;
  tip: string;
}

export const GUIDED_TOUR_STEPS: GuidedTourStep[] = [
  {
    step: 0,
    tab: 'overview',
    badge: '第 1 站 · 故事背景',
    title: '后端被误删后，如何 3 步无损复活小程序？',
    description:
      '原“智能导游”小程序的服务器和数据库已彻底丢失，仅剩前端源码、硕士论文和本地缓存。我们通过 RCV 三步法：先透视前端找回接口，再零改动复活后端，最后自动验收并演练防二次删服。',
    tip: '点击「下一步」，马上给小程序拍一张“CT 透视片”！',
  },
  {
    step: 1,
    tab: 'ct',
    badge: '第 2 站 · 给小程序拍 CT',
    title: '点一下左边手机上的按钮，右边立刻透视底层全链路',
    description:
      '先体验“服务器被删后的瘫痪状态”，再一键复活后端！在左侧模拟手机界面中点击任意按钮，右侧会分层展示它藏在哪个源码文件、控制什么状态、需要复活哪个接口。',
    tip: '试着点击手机上方的「一键复活后端」感受起死回生！',
  },
  {
    step: 2,
    tab: 'city',
    badge: '第 3 站 · 3D 代码城市与战争迷雾',
    title: '每栋楼是一个代码文件，战争迷雾帮你锁定最优先复活的主路',
    description:
      '把整个小程序变成一座 3D 城市：楼越高代表代码越复杂。开启“战争迷雾”后，只点亮游客真实走过的核心路径，一眼分清哪些模块必须先复活、哪些可以延后。',
    tip: '拖动鼠标可以 360° 旋转城市，点击上方「战争迷雾」体验动态点亮。',
  },
  {
    step: 3,
    tab: 'contract',
    badge: '第 4 站 · 契约复活与 AI 重建',
    title: '原前端一行不改：先 Mock 跑通，再让 AI 按契约逐个生成后端',
    description:
      '点击「发送模拟请求」即可验证原前端能直接跑通；随后由 AI 依据单接口契约自动生成后端代码，并经过静态检查、契约测试与人工裁决，杜绝 AI 瞎编字段。',
    tip: '可以切换上方子标签，查看 AI 闭环、部署方案对比与种子数据来源。',
  },
  {
    step: 4,
    tab: 'verify',
    badge: '第 5 站 · 自动验收与防删演练',
    title: '8 条核心路径自动验收 + 一键模拟“服务器再次被误删”',
    description:
      '自动化测试机器人会回放 8 条真实游客操作路径；下方还能一键触发“云服务器被误删”灾备演练，亲眼见证系统如何在分钟级自动降级并恢复上线。',
    tip: '导览即将结束，您可以随时切换顶部的「论文白底」或「现场真解析」深入体验！',
  },
];

export interface WorkbenchContextValue {
  dataset: RcvDataset;
  activeTab: WorkbenchTab;
  activePhase: RcvPhase;
  setActiveTab: (tab: WorkbenchTab) => void;

  /** UX Simplification: true = 极简大白话模式, false = 专家全量模式 */
  simpleMode: boolean;
  setSimpleMode: (simple: boolean) => void;

  /** Theme mode: 'dark' (演示深色) | 'light' (论文白底) */
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;

  /** Dramatic dead-backend -> 1-click resurrection state for Phone Simulator & Views */
  systemResurrected: boolean;
  setSystemResurrected: (resurrected: boolean) => void;

  /** Live in-browser Mini-Program static analyzer modal state */
  liveAnalyzerOpen: boolean;
  setLiveAnalyzerOpen: (open: boolean) => void;

  /** Custom three-source JSON import modal state */
  jsonImportOpen: boolean;
  setJsonImportOpen: (open: boolean) => void;

  /** Full platform engineering artifacts export hub modal state */
  exportHubOpen: boolean;
  setExportHubOpen: (open: boolean) => void;

  /** Step 0 Multi-Framework Visual Frontend Parser State */
  analysisResult: FrontendAnalysisResult | null;
  setAnalysisResult: (result: FrontendAnalysisResult | null) => void;
  runVisualAnalysis: (files: UploadedRawFile[], projectName?: string) => FrontendAnalysisResult;
  applyAnalysisToWorkbench: (result: FrontendAnalysisResult, targetTab?: WorkbenchTab) => void;
  isCustomProject: boolean;
  hasSelectedProject: boolean;
  setHasSelectedProject: (selected: boolean) => void;
  selectDefaultSandboxProject: (targetTab?: WorkbenchTab) => void;

  /** 5-step Guided Story Tour */
  tourStep: number | null;
  startTour: () => void;
  nextTourStep: () => void;
  prevTourStep: () => void;
  goToTourStep: (step: number) => void;
  closeTour: () => void;

  selectedModuleId: string | null;
  selectedApiId: string | null;
  selectedStateId: string | null;
  selectedUiId: string | null;

  selectedModule: MiniProgramModule | null;
  selectedApi: ApiEndpoint | null;
  selectedState: StatechartNode | null;
  selectedUi: UiProbeElement | null;

  selectModule: (moduleId: string | null) => void;
  selectApi: (apiId: string | null) => void;
  selectState: (stateId: string | null) => void;
  selectUi: (uiId: string | null) => void;
  clearSelection: () => void;

  jumpToViewWithEntity: (
    tab: WorkbenchTab,
    entity?: {
      moduleId?: string | null;
      apiId?: string | null;
      stateId?: string | null;
      uiId?: string | null;
    }
  ) => void;

  fogOfWarEnabled: boolean;
  setFogOfWarEnabled: (enabled: boolean) => void;
  activatedPathIds: string[];
  toggleActivatedPath: (pathId: string) => void;
  setActivatedPathIds: (pathIds: string[]) => void;
  /** Module IDs illuminated by currently activated E2E paths */
  illuminatedModuleIds: Set<string>;
  /** API IDs illuminated by currently activated E2E paths */
  illuminatedApiIds: Set<string>;

  importCustomJson: (rawJson: string) => { ok: boolean; error?: string };
  resetToSandboxData: () => void;
}

const TAB_TO_PHASE: Record<WorkbenchTab, RcvPhase> = {
  overview: 'R',
  parser: 'R',
  city: 'R',
  fingerprint: 'R',
  ct: 'R',
  statechart: 'R',
  contract: 'C',
  verify: 'V',
};

const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export const WorkbenchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dataset, setDataset] = useState<RcvDataset>(TOUR_GUIDE_DATASET);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('parser');
  const [simpleMode, setSimpleMode] = useState<boolean>(true);
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [systemResurrected, setSystemResurrected] = useState<boolean>(false);
  const [liveAnalyzerOpen, setLiveAnalyzerOpen] = useState<boolean>(false);
  const [jsonImportOpen, setJsonImportOpen] = useState<boolean>(false);
  const [exportHubOpen, setExportHubOpen] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<FrontendAnalysisResult | null>(null);
  const [isCustomProject, setIsCustomProject] = useState<boolean>(false);
  const [hasSelectedProject, setHasSelectedProject] = useState<boolean>(false);
  const [tourStep, setTourStep] = useState<number | null>(null);

  // Sync .theme-light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'light') {
      root.classList.add('theme-light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }
  }, [themeMode]);

  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Default to null so CrossLinkBar stays hidden until the user clicks an entity
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedApiId, setSelectedApiId] = useState<string | null>(null);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [selectedUiId, setSelectedUiId] = useState<string | null>(null);

  const [fogOfWarEnabled, setFogOfWarEnabled] = useState<boolean>(false);
  const [activatedPathIds, setActivatedPathIds] = useState<string[]>([
    'e2e-01',
    'e2e-02',
    'e2e-03',
  ]);

  const startTour = useCallback(() => {
    setTourStep(0);
    setActiveTab(GUIDED_TOUR_STEPS[0].tab);
  }, []);

  const goToTourStep = useCallback((step: number) => {
    if (step < 0 || step >= GUIDED_TOUR_STEPS.length) {
      setTourStep(null);
      return;
    }
    setTourStep(step);
    setActiveTab(GUIDED_TOUR_STEPS[step].tab);
  }, []);

  const nextTourStep = useCallback(() => {
    setTourStep((prev) => {
      if (prev === null) return null;
      const next = prev + 1;
      if (next >= GUIDED_TOUR_STEPS.length) return null;
      setActiveTab(GUIDED_TOUR_STEPS[next].tab);
      return next;
    });
  }, []);

  const prevTourStep = useCallback(() => {
    setTourStep((prev) => {
      if (prev === null || prev <= 0) return prev;
      const next = prev - 1;
      setActiveTab(GUIDED_TOUR_STEPS[next].tab);
      return next;
    });
  }, []);

  const closeTour = useCallback(() => {
    setTourStep(null);
  }, []);

  const allUiElements = useMemo(
    () => dataset.miniProgramPages.flatMap((p) => p.elements),
    [dataset]
  );

  const selectedModule = useMemo(
    () => dataset.modules.find((m) => m.id === selectedModuleId) ?? null,
    [dataset.modules, selectedModuleId]
  );

  const selectedApi = useMemo(
    () => dataset.apiEndpoints.find((a) => a.id === selectedApiId) ?? null,
    [dataset.apiEndpoints, selectedApiId]
  );

  const selectedState = useMemo(
    () => dataset.stateNodes.find((s) => s.id === selectedStateId) ?? null,
    [dataset.stateNodes, selectedStateId]
  );

  const selectedUi = useMemo(
    () => allUiElements.find((u) => u.id === selectedUiId) ?? null,
    [allUiElements, selectedUiId]
  );

  const selectModule = useCallback(
    (moduleId: string | null) => {
      if (!moduleId) {
        setSelectedModuleId(null);
        return;
      }
      const mod = dataset.modules.find((m) => m.id === moduleId);
      if (!mod) {
        setSelectedModuleId(null);
        setSelectedApiId(null);
        setSelectedStateId(null);
        setSelectedUiId(null);
        return;
      }
      setSelectedModuleId(mod.id);
      const validApiId = mod.apiIds.find((id) => dataset.apiEndpoints.some((a) => a.id === id)) ?? null;
      const validStateId = mod.stateIds.find((id) => dataset.stateNodes.some((s) => s.id === id)) ?? null;
      const validUiId = mod.uiElementIds.find((id) => allUiElements.some((u) => u.id === id)) ?? null;
      setSelectedApiId(validApiId);
      setSelectedStateId(validStateId);
      setSelectedUiId(validUiId);
    },
    [dataset.modules, dataset.apiEndpoints, dataset.stateNodes, allUiElements]
  );

  const selectApi = useCallback(
    (apiId: string | null) => {
      if (!apiId) {
        setSelectedApiId(null);
        return;
      }
      const api = dataset.apiEndpoints.find((a) => a.id === apiId);
      if (!api) {
        setSelectedApiId(null);
        setSelectedModuleId(null);
        setSelectedStateId(null);
        setSelectedUiId(null);
        return;
      }
      setSelectedApiId(api.id);
      const validModId = api.moduleIds.find((id) => dataset.modules.some((m) => m.id === id)) ?? null;
      const validStateId = api.stateIds.find((id) => dataset.stateNodes.some((s) => s.id === id)) ?? null;
      const validUiId = api.uiElementIds.find((id) => allUiElements.some((u) => u.id === id)) ?? null;
      setSelectedModuleId(validModId);
      setSelectedStateId(validStateId);
      setSelectedUiId(validUiId);
    },
    [dataset.apiEndpoints, dataset.modules, dataset.stateNodes, allUiElements]
  );

  const selectState = useCallback(
    (stateId: string | null) => {
      if (!stateId) {
        setSelectedStateId(null);
        return;
      }
      const st = dataset.stateNodes.find((s) => s.id === stateId);
      if (!st) {
        setSelectedStateId(null);
        setSelectedModuleId(null);
        setSelectedApiId(null);
        setSelectedUiId(null);
        return;
      }
      setSelectedStateId(st.id);
      const validModId = dataset.modules.some((m) => m.id === st.moduleId) ? st.moduleId : null;
      const validApiId = st.apiIds.find((id) => dataset.apiEndpoints.some((a) => a.id === id)) ?? null;
      const validUiId = st.uiElementIds.find((id) => allUiElements.some((u) => u.id === id)) ?? null;
      setSelectedModuleId(validModId);
      setSelectedApiId(validApiId);
      setSelectedUiId(validUiId);
    },
    [dataset.stateNodes, dataset.modules, dataset.apiEndpoints, allUiElements]
  );

  const selectUi = useCallback(
    (uiId: string | null) => {
      if (!uiId) {
        setSelectedUiId(null);
        return;
      }
      const ui = allUiElements.find((u) => u.id === uiId);
      if (!ui) {
        setSelectedUiId(null);
        setSelectedModuleId(null);
        setSelectedStateId(null);
        setSelectedApiId(null);
        return;
      }
      setSelectedUiId(ui.id);
      const validModId = dataset.modules.some((m) => m.id === ui.moduleId) ? ui.moduleId : null;
      const validStateId = dataset.stateNodes.some((s) => s.id === ui.stateId) ? ui.stateId : null;
      const validApiId =
        ui.apiId && dataset.apiEndpoints.some((a) => a.id === ui.apiId) ? ui.apiId : null;
      setSelectedModuleId(validModId);
      setSelectedStateId(validStateId);
      setSelectedApiId(validApiId);
    },
    [allUiElements, dataset.modules, dataset.stateNodes, dataset.apiEndpoints]
  );

  const clearSelection = useCallback(() => {
    setSelectedModuleId(null);
    setSelectedApiId(null);
    setSelectedStateId(null);
    setSelectedUiId(null);
  }, []);

  const jumpToViewWithEntity = useCallback(
    (
      tab: WorkbenchTab,
      entity?: {
        moduleId?: string | null;
        apiId?: string | null;
        stateId?: string | null;
        uiId?: string | null;
      }
    ) => {
      if (entity) {
        if (entity.moduleId !== undefined) setSelectedModuleId(entity.moduleId);
        if (entity.apiId !== undefined) setSelectedApiId(entity.apiId);
        if (entity.stateId !== undefined) setSelectedStateId(entity.stateId);
        if (entity.uiId !== undefined) setSelectedUiId(entity.uiId);
      }
      setActiveTab(tab);
    },
    []
  );

  const toggleActivatedPath = useCallback((pathId: string) => {
    setActivatedPathIds((prev) =>
      prev.includes(pathId) ? prev.filter((id) => id !== pathId) : [...prev, pathId]
    );
  }, []);

  const illuminatedModuleIds = useMemo(() => {
    const ids = new Set<string>();
    dataset.e2ePaths.forEach((p) => {
      if (activatedPathIds.includes(p.id)) {
        p.moduleIds.forEach((m) => ids.add(m));
      }
    });
    return ids;
  }, [dataset.e2ePaths, activatedPathIds]);

  const illuminatedApiIds = useMemo(() => {
    const ids = new Set<string>();
    dataset.e2ePaths.forEach((p) => {
      if (activatedPathIds.includes(p.id)) {
        p.apiIds.forEach((a) => ids.add(a));
      }
    });
    return ids;
  }, [dataset.e2ePaths, activatedPathIds]);

  const importCustomJson = useCallback((rawJson: string): { ok: boolean; error?: string } => {
    const MAX_JSON_BYTES = 5 * 1024 * 1024;
    if (rawJson.length > MAX_JSON_BYTES) {
      return { ok: false, error: 'JSON 文件超过 5MB 上限，请精简后再导入。' };
    }
    try {
      const parsed = JSON.parse(rawJson) as Partial<RcvDataset>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'JSON 根节点必须为对象。' };
      }
      if (!Array.isArray(parsed.modules) || parsed.modules.length === 0) {
        return { ok: false, error: '缺少有效的 modules 数组（至少包含 1 个模块）。' };
      }
      if (!Array.isArray(parsed.apiEndpoints)) {
        return { ok: false, error: '缺少 apiEndpoints 数组。' };
      }
      const hasInvalidModule = parsed.modules.some(
        (m) => !m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id.trim()
      );
      if (hasInvalidModule) {
        return { ok: false, error: 'modules 数组中存在缺少有效 id 字段的条目。' };
      }
      const hasInvalidApi = parsed.apiEndpoints.some(
        (a) => !a || typeof a !== 'object' || typeof a.id !== 'string' || !a.id.trim()
      );
      if (hasInvalidApi) {
        return { ok: false, error: 'apiEndpoints 数组中存在缺少有效 id 字段的条目。' };
      }

      // Build referentially consistent entity sets (never shallow-merge stale sandbox entities)
      const moduleIdSet = new Set(parsed.modules.map((m) => m.id));
      const apiIdSet = new Set(parsed.apiEndpoints.map((a) => a.id));
      const rawStates = Array.isArray(parsed.stateNodes) ? parsed.stateNodes : [];
      const stateIdSet = new Set(rawStates.map((s) => s.id));
      const rawPages = Array.isArray(parsed.miniProgramPages) ? parsed.miniProgramPages : [];
      const uiIdSet = new Set(rawPages.flatMap((p) => (Array.isArray(p.elements) ? p.elements.map((e) => e.id) : [])));

      const sanitizedModules = parsed.modules.map((m) => ({
        ...m,
        storageKeys: Array.isArray(m.storageKeys) ? m.storageKeys : [],
        dependencies: Array.isArray(m.dependencies) ? m.dependencies.filter((id) => moduleIdSet.has(id)) : [],
        apiIds: Array.isArray(m.apiIds) ? m.apiIds.filter((id) => apiIdSet.has(id)) : [],
        stateIds: Array.isArray(m.stateIds) ? m.stateIds.filter((id) => stateIdSet.has(id)) : [],
        uiElementIds: Array.isArray(m.uiElementIds) ? m.uiElementIds.filter((id) => uiIdSet.has(id)) : [],
      }));

      const sanitizedApis = parsed.apiEndpoints.map((a) => ({
        ...a,
        moduleIds: Array.isArray(a.moduleIds) ? a.moduleIds.filter((id) => moduleIdSet.has(id)) : [],
        stateIds: Array.isArray(a.stateIds) ? a.stateIds.filter((id) => stateIdSet.has(id)) : [],
        uiElementIds: Array.isArray(a.uiElementIds) ? a.uiElementIds.filter((id) => uiIdSet.has(id)) : [],
      }));

      const sanitizedStates = rawStates.map((s) => ({
        ...s,
        moduleId: moduleIdSet.has(s.moduleId) ? s.moduleId : '',
        apiIds: Array.isArray(s.apiIds) ? s.apiIds.filter((id) => apiIdSet.has(id)) : [],
        uiElementIds: Array.isArray(s.uiElementIds) ? s.uiElementIds.filter((id) => uiIdSet.has(id)) : [],
      }));

      const sanitizedTransitions = (Array.isArray(parsed.stateTransitions) ? parsed.stateTransitions : []).filter(
        (tr) => stateIdSet.has(tr.from) && stateIdSet.has(tr.to)
      );

      const sanitizedPages = rawPages.map((p) => ({
        ...p,
        moduleId: moduleIdSet.has(p.moduleId) ? p.moduleId : '',
        elements: (Array.isArray(p.elements) ? p.elements : []).map((el) => ({
          ...el,
          moduleId: moduleIdSet.has(el.moduleId) ? el.moduleId : '',
          stateId: stateIdSet.has(el.stateId) ? el.stateId : '',
          apiId: el.apiId && apiIdSet.has(el.apiId) ? el.apiId : undefined,
        })),
      }));

      const sanitizedE2ePaths = (Array.isArray(parsed.e2ePaths) ? parsed.e2ePaths : []).map((p) => ({
        ...p,
        moduleIds: Array.isArray(p.moduleIds) ? p.moduleIds.filter((id) => moduleIdSet.has(id)) : [],
        apiIds: Array.isArray(p.apiIds) ? p.apiIds.filter((id) => apiIdSet.has(id)) : [],
        stateIds: Array.isArray(p.stateIds) ? p.stateIds.filter((id) => stateIdSet.has(id)) : [],
        frames: Array.isArray(p.frames) ? p.frames : [],
      }));

      const verifiedApis = sanitizedApis.filter((a) => a.contractVerified).length;
      const avgLatency =
        sanitizedApis.length > 0
          ? Number(
              (
                sanitizedApis.reduce((sum, a) => sum + (Number.isFinite(a.mockLatencyMs) ? a.mockLatencyMs : 30), 0) /
                sanitizedApis.length
              ).toFixed(1)
            )
          : 0;

      const merged: RcvDataset = {
        metadata: {
          ...TOUR_GUIDE_DATASET.metadata,
          ...(parsed.metadata ?? {}),
          isSandboxDemo: parsed.metadata?.isSandboxDemo ?? false,
          sandboxBannerText:
            parsed.metadata?.sandboxBannerText ??
            '已导入自定义三源分析 JSON 数据（支持一键恢复演示沙箱）',
        },
        modules: sanitizedModules,
        threeSourceDiffs: Array.isArray(parsed.threeSourceDiffs) ? parsed.threeSourceDiffs : [],
        reconstructabilityMatrix: Array.isArray(parsed.reconstructabilityMatrix)
          ? parsed.reconstructabilityMatrix
          : [],
        miniProgramPages: sanitizedPages,
        stateNodes: sanitizedStates,
        stateTransitions: sanitizedTransitions,
        apiEndpoints: sanitizedApis,
        aiLoopTasks: Array.isArray(parsed.aiLoopTasks) ? parsed.aiLoopTasks : [],
        architectureComparison: Array.isArray(parsed.architectureComparison)
          ? parsed.architectureComparison
          : TOUR_GUIDE_DATASET.architectureComparison,
        seedDataPipeline: Array.isArray(parsed.seedDataPipeline) ? parsed.seedDataPipeline : [],
        e2ePaths: sanitizedE2ePaths,
        drDrillSteps: Array.isArray(parsed.drDrillSteps) ? parsed.drDrillSteps : [],
        experiments: Array.isArray(parsed.experiments)
          ? parsed.experiments
          : TOUR_GUIDE_DATASET.experiments,
        vPhaseMetrics: parsed.vPhaseMetrics ?? {
          contractCoveragePct:
            sanitizedApis.length > 0 ? Math.round((verifiedApis / sanitizedApis.length) * 1000) / 10 : 0,
          pageAvailabilityPct: sanitizedPages.length > 0 ? 100 : 0,
          e2ePassCount: sanitizedE2ePaths.filter((p) => p.status === 'passed').length,
          e2eTotalCount: sanitizedE2ePaths.length,
          avgMockLatencyMs: avgLatency,
          drDrillRtoSec: 0,
          seedDataIntegrityPct: 0,
        },
      };

      setDataset(merged);
      setAnalysisResult(null);
      setIsCustomProject(true);
      setHasSelectedProject(true);
      setActivatedPathIds(sanitizedE2ePaths.slice(0, 3).map((p) => p.id));
      setSelectedModuleId(null);
      setSelectedApiId(null);
      setSelectedStateId(null);
      setSelectedUiId(null);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? `JSON 解析失败：${err.message}` : '未知 JSON 解析错误',
      };
    }
  }, []);

  const runVisualAnalysis = useCallback(
    (files: UploadedRawFile[], projectName?: string): FrontendAnalysisResult => {
      const res = analyzeFrontendFiles(files, projectName);
      setAnalysisResult(res);
      return res;
    },
    []
  );

  const applyAnalysisToWorkbench = useCallback(
    (result: FrontendAnalysisResult, targetTab: WorkbenchTab = 'ct') => {
      const synthesized = synthesizeRcvDatasetFromAnalysis(result);
      setDataset(synthesized);
      setAnalysisResult(result);
      setIsCustomProject(true);
      setHasSelectedProject(true);
      setSelectedModuleId(null);
      setSelectedApiId(null);
      setSelectedStateId(null);
      setSelectedUiId(null);
      setActiveTab(targetTab);
    },
    []
  );

  const selectDefaultSandboxProject = useCallback((targetTab: WorkbenchTab = 'ct') => {
    setDataset(TOUR_GUIDE_DATASET);
    setIsCustomProject(false);
    setHasSelectedProject(true);
    setSelectedModuleId(null);
    setSelectedApiId(null);
    setSelectedStateId(null);
    setSelectedUiId(null);
    setActiveTab(targetTab);
  }, []);

  const resetToSandboxData = useCallback(() => {
    setDataset(TOUR_GUIDE_DATASET);
    setIsCustomProject(false);
    setHasSelectedProject(false);
    setSelectedModuleId(null);
    setSelectedApiId(null);
    setSelectedStateId(null);
    setSelectedUiId(null);
  }, []);

  const value: WorkbenchContextValue = {
    dataset,
    activeTab,
    activePhase: TAB_TO_PHASE[activeTab],
    setActiveTab,
    simpleMode,
    setSimpleMode,
    themeMode,
    setThemeMode,
    toggleThemeMode,
    systemResurrected,
    setSystemResurrected,
    liveAnalyzerOpen,
    setLiveAnalyzerOpen,
    jsonImportOpen,
    setJsonImportOpen,
    exportHubOpen,
    setExportHubOpen,
    analysisResult,
    setAnalysisResult,
    runVisualAnalysis,
    applyAnalysisToWorkbench,
    isCustomProject,
    hasSelectedProject,
    setHasSelectedProject,
    selectDefaultSandboxProject,
    tourStep,
    startTour,
    nextTourStep,
    prevTourStep,
    goToTourStep,
    closeTour,
    selectedModuleId,
    selectedApiId,
    selectedStateId,
    selectedUiId,
    selectedModule,
    selectedApi,
    selectedState,
    selectedUi,
    selectModule,
    selectApi,
    selectState,
    selectUi,
    clearSelection,
    jumpToViewWithEntity,
    fogOfWarEnabled,
    setFogOfWarEnabled,
    activatedPathIds,
    toggleActivatedPath,
    setActivatedPathIds,
    illuminatedModuleIds,
    illuminatedApiIds,
    importCustomJson,
    resetToSandboxData,
  };

  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
};

export function useWorkbench(): WorkbenchContextValue {
  const ctx = useContext(WorkbenchContext);
  if (!ctx) {
    throw new Error('useWorkbench must be used within a WorkbenchProvider');
  }
  return ctx;
}
