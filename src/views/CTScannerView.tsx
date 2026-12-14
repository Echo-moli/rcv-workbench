import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Zap } from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import { Step2ModeBar } from '../components/Layout/Step2ModeBar';
import { MiniProgramPhone } from '../components/CTScanner/MiniProgramPhone';
import { WebAppPreviewFrame } from '../components/CTScanner/WebAppPreviewFrame';
import { CtSliceInspector } from '../components/CTScanner/CtSliceInspector';

export const CTScannerView: React.FC = () => {
  const {
    dataset,
    selectedUi,
    selectUi,
    systemResurrected,
    setSystemResurrected,
    isCustomProject,
    themeMode,
  } = useWorkbench();

  const isLight = themeMode === 'light';
  const targetPlatform = dataset.metadata.targetPlatform;
  const isWebPlatform =
    isCustomProject && Boolean(targetPlatform) && targetPlatform !== 'wechat-miniprogram';

  const pages = dataset.miniProgramPages;
  const [activePageId, setActivePageId] = useState<string>(
    selectedUi?.pageId ?? pages[0]?.id ?? ''
  );
  const autoSelectedProjectRef = useRef<string | null>(null);

  // Sync activePageId on dataset change, and auto-select first probe ONLY once per project
  // (so dismissing CrossLinkBar via clearSelection() is respected and not immediately re-selected)
  useEffect(() => {
    const firstPage = pages[0];
    if (!firstPage) return;
    if (!pages.some((p) => p.id === activePageId)) {
      setActivePageId(firstPage.id);
    }
    const projectKey = `${dataset.metadata.projectName}::${pages.length}`;
    if (autoSelectedProjectRef.current !== projectKey) {
      autoSelectedProjectRef.current = projectKey;
      const allElementIds = new Set(pages.flatMap((p) => p.elements.map((e) => e.id)));
      if (!selectedUi || !allElementIds.has(selectedUi.id)) {
        setActivePageId(firstPage.id);
        if (firstPage.elements[0]) {
          selectUi(firstPage.elements[0].id);
        }
      }
    }
  }, [dataset.metadata.projectName, pages, activePageId, selectedUi, selectUi]);

  // Keep phone/browser synced when selectedUi changes via cross-view navigation
  useEffect(() => {
    if (selectedUi && pages.some((p) => p.id === selectedUi.pageId) && selectedUi.pageId !== activePageId) {
      setActivePageId(selectedUi.pageId);
    }
  }, [selectedUi, pages, activePageId]);

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0],
    [pages, activePageId]
  );

  const activeProbe = useMemo(() => {
    if (selectedUi && activePage?.elements.some((el) => el.id === selectedUi.id)) {
      return selectedUi;
    }
    return selectedUi ?? activePage?.elements[0] ?? null;
  }, [selectedUi, activePage]);

  const linkedModule = useMemo(
    () =>
      activeProbe
        ? dataset.modules.find((m) => m.id === activeProbe.moduleId) ?? null
        : null,
    [dataset.modules, activeProbe]
  );

  const linkedState = useMemo(
    () =>
      activeProbe
        ? dataset.stateNodes.find((s) => s.id === activeProbe.stateId) ?? null
        : null,
    [dataset.stateNodes, activeProbe]
  );

  const linkedApi = useMemo(
    () =>
      activeProbe?.apiId
        ? dataset.apiEndpoints.find((a) => a.id === activeProbe.apiId) ?? null
        : null,
    [dataset.apiEndpoints, activeProbe]
  );

  const handleSelectPage = (pageId: string) => {
    setActivePageId(pageId);
    const targetPage = pages.find((p) => p.id === pageId);
    if (targetPage && targetPage.elements.length > 0) {
      selectUi(targetPage.elements[0].id);
    }
  };

  if (!activePage) {
    return (
      <div className="flex flex-col">
        <Step2ModeBar />
        <section className="glass-panel flex h-[calc(100vh-145px)] items-center justify-center rounded-2xl p-8 text-sm text-slate-400">
          当前工程未提取到可视化界面元素。
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Single Top Bar */}
      <Step2ModeBar />

      {/* Clean 2-Column 100vh Layout */}
      <div className="flex h-[calc(100vh-145px)] min-h-[540px] flex-col gap-6 lg:flex-row">
        {/* Left Column: Single Segmented Resurrection Toggle + Phone / Web Frame */}
        <div
          className={`flex shrink-0 flex-col items-center gap-3 ${
            isWebPlatform ? 'lg:w-[440px]' : 'lg:w-[350px]'
          }`}
        >
          {/* ONE Clean Segmented Toggle above the simulator */}
          <div
            className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
              isLight
                ? 'border-slate-200 bg-white shadow-xs'
                : 'border-slate-800 bg-slate-900'
            }`}
          >
            <button
              type="button"
              onClick={() => setSystemResurrected(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                !systemResurrected
                  ? 'keep-white bg-rose-600 text-white'
                  : isLight
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !systemResurrected ? 'bg-white' : 'bg-rose-500'
                }`}
              />
              <span>复活前：接口故障</span>
            </button>

            <button
              type="button"
              onClick={() => setSystemResurrected(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                systemResurrected
                  ? 'keep-white bg-blue-600 text-white'
                  : isLight
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>一键复活预览</span>
            </button>
          </div>

          {/* Simulator Frame */}
          <div className="flex w-full flex-1 items-start justify-center">
            {isWebPlatform ? (
              <WebAppPreviewFrame
                pages={pages}
                activePage={activePage}
                onSelectPage={handleSelectPage}
                selectedUiId={activeProbe?.id ?? null}
                onSelectUi={(uiId) => selectUi(uiId)}
                systemResurrected={systemResurrected}
                targetPlatform={targetPlatform}
                projectName={dataset.metadata.miniProgramName || dataset.metadata.projectName}
              />
            ) : (
              <MiniProgramPhone
                pages={pages}
                activePage={activePage}
                onSelectPage={handleSelectPage}
                selectedUiId={activeProbe?.id ?? null}
                onSelectUi={(uiId) => selectUi(uiId)}
                systemResurrected={systemResurrected}
              />
            )}
          </div>
        </div>

        {/* Right Column: ONE Calm Single Sheet Inspector */}
        <div className="min-w-0 flex-1 h-full">
          <CtSliceInspector
            probe={activeProbe}
            module={linkedModule}
            stateNode={linkedState}
            api={linkedApi}
            systemResurrected={systemResurrected}
            onResurrect={() => setSystemResurrected(true)}
          />
        </div>
      </div>
    </div>
  );
};

export default CTScannerView;
