import React from 'react';
import { Sun, Moon, BookOpen, FlaskConical, FileJson, Compass, Package } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { WorkbenchTab } from '../../types/rcv';

const STEP2_TABS: WorkbenchTab[] = ['ct', 'city', 'fingerprint', 'statechart'];

interface StepItem {
  id: 'step1' | 'step2' | 'step3' | 'step4';
  label: string;
  targetTab: WorkbenchTab;
}

const STEPS: StepItem[] = [
  { id: 'step1', label: '1. 上传解析', targetTab: 'parser' },
  { id: 'step2', label: '2. 视觉透视', targetTab: 'ct' },
  { id: 'step3', label: '3. 复活后端', targetTab: 'contract' },
  { id: 'step4', label: '4. 验收报告', targetTab: 'verify' },
];

export const CockpitHeader: React.FC = () => {
  const {
    dataset,
    activeTab,
    setActiveTab,
    themeMode,
    toggleThemeMode,
    hasSelectedProject,
    setHasSelectedProject,
    startTour,
    setLiveAnalyzerOpen,
    setJsonImportOpen,
    setExportHubOpen,
  } = useWorkbench();

  const isLight = themeMode === 'light';

  const handleStepClick = (step: StepItem) => {
    if (step.id !== 'step1' && !hasSelectedProject) {
      setHasSelectedProject(true);
    }
    setActiveTab(step.targetTab);
  };

  return (
    <header
      className={`sticky top-0 z-40 h-14 border-b backdrop-blur-md transition-colors ${
        isLight
          ? 'border-slate-200 bg-white/95'
          : 'border-slate-800 bg-slate-900/95'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-2 px-4 lg:gap-3 lg:px-6">
        {/* Left: Minimal Brand + Quiet Project Switcher */}
        <div className="flex min-w-0 shrink items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('parser')}
            className="flex shrink-0 items-center gap-2 text-left transition hover:opacity-85"
          >
            <span className="keep-white flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 font-mono text-[11px] font-bold text-white">
              RCV
            </span>
            <span
              className={`hidden whitespace-nowrap text-sm font-semibold tracking-tight sm:inline ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}
            >
              前端逆向复活平台
            </span>
          </button>

          {hasSelectedProject && (
            <div
              className={`hidden min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs xl:inline-flex ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-600'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span className="max-w-[96px] truncate font-medium">
                {dataset.metadata.miniProgramName}
              </span>
              <button
                type="button"
                onClick={() => {
                  setHasSelectedProject(false);
                  setActiveTab('parser');
                }}
                className={`shrink-0 whitespace-nowrap text-[11px] font-medium transition ${
                  isLight
                    ? 'text-blue-600 hover:text-blue-700'
                    : 'text-blue-400 hover:text-blue-300'
                }`}
              >
                切换
              </button>
            </div>
          )}
        </div>

        {/* Center: Clean 4-Step Linear Stepper */}
        <nav
          className={`flex shrink-0 items-center gap-0.5 rounded-xl p-1 ${
            isLight ? 'bg-slate-100/90' : 'bg-slate-800/80'
          }`}
          aria-label="4步向导"
        >
          {STEPS.map((step) => {
            const isActive =
              step.id === 'step2'
                ? STEP2_TABS.includes(activeTab)
                : activeTab === step.targetTab;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => handleStepClick(step)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all xl:px-3 ${
                  isActive
                    ? 'keep-white bg-blue-600 text-white shadow-sm'
                    : isLight
                      ? 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                      : 'text-slate-400 hover:bg-slate-700/70 hover:text-slate-100'
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Tools + Theme Toggle */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            aria-label="故事总览"
            title="故事总览"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition xl:inline-flex ${
              activeTab === 'overview'
                ? 'keep-white border-blue-600 bg-blue-600 text-white'
                : isLight
                  ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>总览</span>
          </button>

          <button
            type="button"
            onClick={() => setLiveAnalyzerOpen(true)}
            aria-label="现场真解析"
            title="现场真解析：浏览器端实时解析小程序源码"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition lg:inline-flex ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5 text-cyan-500" />
            <span>真解析</span>
          </button>

          <button
            type="button"
            onClick={() => setJsonImportOpen(true)}
            aria-label="导入 JSON"
            title="导入三源分析 JSON"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition lg:inline-flex ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <FileJson className="h-3.5 w-3.5 text-amber-500" />
            <span>导入</span>
          </button>

          <button
            type="button"
            onClick={() => setExportHubOpen(true)}
            aria-label="导出工程包"
            title="导出 R/C/V 全阶段工程产物（OpenAPI / PROV-O / PostGIS / DR IaC / 实证报告）"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition md:inline-flex ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <Package className="h-3.5 w-3.5 text-blue-500" />
            <span>导出</span>
          </button>

          <button
            type="button"
            onClick={startTour}
            aria-label="新手导览"
            title="开启 5 步故事导览"
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition 2xl:inline-flex ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-emerald-500" />
            <span>导览</span>
          </button>

          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={isLight ? '切换为深色模式' : '切换为浅色模式'}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
            title={isLight ? '切换为深色模式' : '切换为浅色模式'}
          >
            {isLight ? (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-500" />
                <span>深色</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>浅色</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
