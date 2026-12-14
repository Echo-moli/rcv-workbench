import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  FileCode2,
  FolderOpen,
  Gem,
  Globe,
  Loader2,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import {
  SAMPLE_FRONTEND_BUNDLES,
  type FrontendAnalysisResult,
  type UploadedRawFile,
} from '../utils/multiFrontendAnalyzer';
import { FunctionalDesignPanel } from '../components/VisualParser/FunctionalDesignPanel';
import { PrdDocumentPanel } from '../components/VisualParser/PrdDocumentPanel';
import { ApiDocumentPanel } from '../components/VisualParser/ApiDocumentPanel';
import { AnatomyTopologyGraph } from '../components/VisualParser/AnatomyTopologyGraph';
import { ComprehensiveAnalysisTabs } from '../components/VisualParser/ComprehensiveAnalysisTabs';

type ParserSubTab = 'design' | 'prd' | 'api' | 'topology' | 'design-audit';

const ALLOWED_EXTENSIONS = new Set([
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.vue',
  '.wxml',
  '.wxss',
  '.css',
  '.scss',
  '.less',
  '.html',
  '.htm',
  '.json',
  '.wxs',
  '.map',
  '.har',
]);

const SKIP_SEGMENTS = ['node_modules/', '.git/', 'dist/', '.next/', '.nuxt/', 'build/', '__pycache__/'];
const MAX_FILE_BYTES = 2 * 1024 * 1024;

function shouldAcceptFile(file: File, relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/').toLowerCase();
  if (SKIP_SEGMENTS.some((seg) => norm.includes(seg))) return false;
  if (file.size > MAX_FILE_BYTES) return false;
  const dotIdx = norm.lastIndexOf('.');
  if (dotIdx < 0) return false;
  return ALLOWED_EXTENSIONS.has(norm.slice(dotIdx));
}

export const VisualParserView: React.FC = () => {
  const {
    dataset,
    analysisResult,
    isCustomProject,
    hasSelectedProject,
    setHasSelectedProject,
    runVisualAnalysis,
    applyAnalysisToWorkbench,
    selectDefaultSandboxProject,
    setActiveTab,
    themeMode,
  } = useWorkbench();

  const isLight = themeMode === 'light';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanLabel, setScanLabel] = useState('正在反推功能设计、需求文档与接口规格...');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<ParserSubTab>('design');

  const clearTimer = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimer(), [clearTimer]);

  useEffect(() => {
    if (hasSelectedProject && !isCustomProject && !analysisResult && SAMPLE_FRONTEND_BUNDLES[0]) {
      runVisualAnalysis(SAMPLE_FRONTEND_BUNDLES[0].files, '智能导游微信小程序');
    }
  }, [hasSelectedProject, isCustomProject, analysisResult, runVisualAnalysis]);

  const startBriefScan = (label: string, onComplete: () => void) => {
    clearTimer();
    setScanLabel(label);
    setIsScanning(true);
    setHasSelectedProject(true);
    setActiveSubTab('design');
    scanTimerRef.current = window.setTimeout(() => {
      onComplete();
      setIsScanning(false);
    }, 900);
  };

  const handleFiles = async (rawList: FileList | File[]) => {
    setUploadError(null);
    const arr = Array.from(rawList);
    if (arr.length === 0) return;

    const accepted: UploadedRawFile[] = [];
    let inferredFolder = '';

    for (const file of arr) {
      const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const relPath = webkitPath && webkitPath.length > 0 ? webkitPath : file.name;
      if (!inferredFolder && webkitPath && webkitPath.includes('/')) {
        inferredFolder = webkitPath.split('/')[0];
      }
      if (!shouldAcceptFile(file, relPath)) continue;
      try {
        const content = await file.text();
        accepted.push({ path: relPath.replace(/\\/g, '/'), content, size: file.size });
      } catch {
        // skip unreadable file
      }
    }

    if (accepted.length === 0) {
      setUploadError('未识别到可解析的前端文本文件（支持 .js/.ts/.tsx/.vue/.wxml/.wxss/.css/.json/.map/.har）。');
      return;
    }

    const projectName =
      inferredFolder ||
      (accepted.length === 1 ? accepted[0].path : `上传工程 (${accepted.length} 文件)`);

    startBriefScan(`正在解析 ${projectName}（${accepted.length} 个文件）...`, () => {
      const res: FrontendAnalysisResult = runVisualAnalysis(accepted, projectName);
      applyAnalysisToWorkbench(res, 'parser');
    });
  };

  const handleSelectSandbox = () => {
    const bundle = SAMPLE_FRONTEND_BUNDLES[0];
    if (!bundle) return;
    startBriefScan('正在反推智能导游微信小程序的需求文档与接口文档...', () => {
      runVisualAnalysis(bundle.files, '智能导游微信小程序');
      selectDefaultSandboxProject('parser');
    });
  };

  const handleSelectSampleBundle = (index: 1 | 2, displayTitle: string) => {
    const bundle = SAMPLE_FRONTEND_BUNDLES[index];
    if (!bundle) return;
    startBriefScan(`正在反推 ${displayTitle} 的需求文档与接口文档...`, () => {
      const res = runVisualAnalysis(bundle.files, displayTitle);
      applyAnalysisToWorkbench(res, 'parser');
    });
  };

  // =========================================================================
  // STATE A: Clean Centered Welcome & Dropzone Screen (!hasSelectedProject)
  // =========================================================================
  if (!hasSelectedProject) {
    return (
      <section className="mx-auto flex max-w-2xl flex-col items-center py-10">
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
          上传前端代码，自动反推架构与后端接口
        </h1>
        <p className="mt-2.5 text-center text-sm text-slate-500">
          支持微信小程序、React、Vue、SourceMap (.map) 与抓包文件 — 自动反推功能设计、需求文档与接口文档
        </p>

        {/* Single Spacious Dropzone Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
          }}
          className={`mt-8 flex w-full flex-col items-center rounded-2xl border-2 border-dashed p-10 text-center transition ${
            isDragOver
              ? 'border-blue-500 bg-blue-50/50'
              : isLight
                ? 'border-slate-300 bg-white hover:border-slate-400'
                : 'border-slate-700 bg-slate-900 hover:border-slate-600'
          }`}
        >
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl ${
              isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Upload className="h-5 w-5" />
          </div>

          <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-100">
            将前端文件夹或代码文件拖拽到此处
          </p>
          <p className="mt-1 text-xs text-slate-500">
            纯浏览器本地解析，代码不上传任何外部服务器
          </p>

          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".js,.ts,.tsx,.jsx,.vue,.wxml,.wxss,.css,.scss,.less,.html,.json,.wxs,.map,.har"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="keep-white inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" />
              <span>选择文件夹</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <FileCode2 className="h-4 w-4" />
              <span>选择多个文件</span>
            </button>
          </div>

          {uploadError && <p className="mt-4 text-xs text-rose-600">{uploadError}</p>}
        </div>

        {/* 3 Ultra-Clean Sample Cards */}
        <p className="mt-8 text-xs text-slate-400">或点击示例工程立即体验</p>
        <div className="mt-3 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={handleSelectSandbox}
            className={`flex flex-col items-start rounded-xl border p-4 text-left transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                : 'border-slate-800 bg-slate-900 hover:border-slate-600'
            }`}
          >
            <Smartphone className="h-4 w-4 text-blue-600" />
            <div className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              智能导游微信小程序
            </div>
            <div className="mt-1 text-[11px] text-slate-500">完整毕设样本 · 16 个文件</div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSampleBundle(1, 'React 智慧票务网页')}
            className={`flex flex-col items-start rounded-xl border p-4 text-left transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                : 'border-slate-800 bg-slate-900 hover:border-slate-600'
            }`}
          >
            <Globe className="h-4 w-4 text-blue-600" />
            <div className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              React 智慧票务网页
            </div>
            <div className="mt-1 text-[11px] text-slate-500">TypeScript + Axios · 5 个文件</div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSampleBundle(2, 'Vue 3 + SourceMap 琥珀包')}
            className={`flex flex-col items-start rounded-xl border p-4 text-left transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                : 'border-slate-800 bg-slate-900 hover:border-slate-600'
            }`}
          >
            <Gem className="h-4 w-4 text-blue-600" />
            <div className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              Vue 3 + SourceMap 琥珀包
            </div>
            <div className="mt-1 text-[11px] text-slate-500">含 .js.map 源码还原 · 4 个文件</div>
          </button>
        </div>
      </section>
    );
  }

  // Custom JSON imported directly without raw source upload
  if (!isScanning && isCustomProject && !analysisResult) {
    return (
      <section className="mx-auto flex h-[calc(100vh-145px)] max-w-lg flex-col items-center justify-center">
        <div
          className={`flex w-full flex-col items-center rounded-2xl border p-8 text-center ${
            isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
          }`}
        >
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            已载入自定义三源 JSON：{dataset.metadata.miniProgramName || dataset.metadata.projectName}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            包含 {dataset.modules.length} 个模块、{dataset.apiEndpoints.length} 个接口与{' '}
            {dataset.stateNodes.length} 个状态节点。由于该数据通过 JSON 直接导入，不含原始前端源码文件，请前往后续视图查看。
          </p>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setHasSelectedProject(false)}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              重新上传源码
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ct')}
              className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              <span>进入视觉透视</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // Brief Calm Scanning State (~0.9s)
  // =========================================================================
  if (isScanning || !analysisResult) {
    return (
      <section className="mx-auto flex h-[calc(100vh-145px)] max-w-md flex-col items-center justify-center">
        <div
          className={`flex w-full flex-col items-center rounded-2xl border p-8 text-center ${
            isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
          }`}
        >
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
          <div className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {scanLabel}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            正在提取功能模块、业务规则、数据字典与完整接口文档
          </p>
          <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-blue-600" />
          </div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // STATE B: Clean Single-Screen Document & Analysis Studio
  // =========================================================================
  const subTabs: Array<{ id: ParserSubTab; label: string }> = [
    { id: 'design', label: '功能设计' },
    { id: 'prd', label: '需求文档 (PRD)' },
    { id: 'api', label: '接口文档 (API)' },
    { id: 'topology', label: '架构流向图' },
    { id: 'design-audit', label: '色板与体检' },
  ];

  const isDocSplitTab = activeSubTab === 'design' || activeSubTab === 'prd' || activeSubTab === 'api';

  return (
    <section className="flex flex-col">
      {/* Single Clean Top Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
              isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
            }`}
          >
            {subTabs.map((t) => {
              const active = activeSubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSubTab(t.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-slate-900 text-white keep-white'
                        : 'bg-slate-700 text-white keep-white'
                      : isLight
                        ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500">
            {analysisResult.totalFiles} 文件 · {analysisResult.prdDocument.businessRules.length} 规则 ·{' '}
            {analysisResult.apiDocument.endpoints.length} 接口
          </span>

          <button
            type="button"
            onClick={() => setHasSelectedProject(false)}
            className="text-xs font-medium text-slate-500 underline-offset-4 transition hover:text-blue-600 hover:underline cursor-pointer"
          >
            重新上传
          </button>
        </div>

        {/* Single Primary Blue Button */}
        <button
          type="button"
          onClick={() => setActiveTab('ct')}
          className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 cursor-pointer"
        >
          <span>下一步：视觉透视</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Single Clean Main Card fitting 100vh */}
      <div
        className={`h-[calc(100vh-155px)] rounded-2xl border ${
          isDocSplitTab ? 'overflow-hidden' : 'overflow-auto p-5'
        } ${isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'}`}
      >
        {activeSubTab === 'design' && (
          <FunctionalDesignPanel result={analysisResult} themeMode={themeMode} />
        )}
        {activeSubTab === 'prd' && (
          <PrdDocumentPanel result={analysisResult} themeMode={themeMode} />
        )}
        {activeSubTab === 'api' && (
          <ApiDocumentPanel result={analysisResult} themeMode={themeMode} />
        )}
        {activeSubTab === 'topology' && (
          <AnatomyTopologyGraph result={analysisResult} themeMode={themeMode} simpleMode />
        )}
        {activeSubTab === 'design-audit' && (
          <ComprehensiveAnalysisTabs
            result={analysisResult}
            activeTab="design-audit"
            themeMode={themeMode}
          />
        )}
      </div>
    </section>
  );
};

export default VisualParserView;
