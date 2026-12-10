import React, { useState } from 'react';
import { CloudFog, RotateCcw } from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import { Step2ModeBar } from '../components/Layout/Step2ModeBar';
import { CityCanvas3D } from '../components/SoftwareCity/CityCanvas3D';
import { CityInspectorPanel } from '../components/SoftwareCity/CityInspectorPanel';

function formatShortRouteLabel(name: string): string {
  const cleaned = name
    .replace(/^P[0-2][-\s]?\d*\s*/i, '')
    .replace(/(全链路验证|端到端验证|回归验证|主流程|流程|路径)$/g, '')
    .trim();
  const base = cleaned || name.trim();
  return base.length > 8 ? `${base.slice(0, 8)}…` : base;
}

export const SoftwareCityView: React.FC = () => {
  const {
    dataset,
    themeMode,
    selectedModuleId,
    selectedApiId,
    fogOfWarEnabled,
    setFogOfWarEnabled,
    activatedPathIds,
    toggleActivatedPath,
    illuminatedModuleIds,
    illuminatedApiIds,
    selectModule,
    selectApi,
  } = useWorkbench();

  const isLight = themeMode === 'light';
  const [resetSignal, setResetSignal] = useState(0);

  const quickPaths = dataset.e2ePaths.slice(0, 3);

  return (
    <section className="flex flex-col">
      {/* ONLY Top Bar */}
      <Step2ModeBar />

      {/* Clean 2-Column Layout fitting 100vh */}
      <div className="flex h-[calc(100vh-145px)] min-h-[520px] flex-col gap-4 lg:flex-row">
        {/* Left: Spacious 3D City Canvas */}
        <div
          className={`relative flex-1 min-w-0 overflow-hidden rounded-2xl border ${
            isLight ? 'border-slate-200 bg-slate-100 shadow-xs' : 'border-slate-800 bg-slate-950'
          }`}
        >
          {/* Single Minimal Floating Pill Bar at Top-Left */}
          <div
            className={`absolute left-3.5 top-3.5 z-10 flex flex-wrap items-center gap-1.5 rounded-xl border px-2 py-1.5 backdrop-blur-md ${
              isLight
                ? 'border-slate-200/90 bg-white/92 shadow-sm'
                : 'border-slate-700/80 bg-slate-900/90'
            }`}
          >
            <button
              type="button"
              onClick={() => setFogOfWarEnabled(!fogOfWarEnabled)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                fogOfWarEnabled
                  ? 'bg-blue-600 text-white keep-white'
                  : isLight
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <CloudFog className="h-3.5 w-3.5" />
              <span>战争迷雾</span>
            </button>

            <span className={`h-4 w-px ${isLight ? 'bg-slate-200' : 'bg-slate-700'}`} />

            {quickPaths.map((p) => {
              const active = fogOfWarEnabled && activatedPathIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    toggleActivatedPath(p.id);
                    if (!fogOfWarEnabled) setFogOfWarEnabled(true);
                  }}
                  title={p.name}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-slate-900 text-white keep-white'
                        : 'bg-slate-700 text-white keep-white'
                      : isLight
                        ? 'text-slate-600 hover:bg-slate-100'
                        : 'text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {formatShortRouteLabel(p.name)}
                </button>
              );
            })}

            <span className={`h-4 w-px ${isLight ? 'bg-slate-200' : 'bg-slate-700'}`} />

            <button
              type="button"
              onClick={() => setResetSignal((n) => n + 1)}
              title="重置视角"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition cursor-pointer ${
                isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置</span>
            </button>
          </div>

          <CityCanvas3D
            modules={dataset.modules}
            apiEndpoints={dataset.apiEndpoints}
            selectedModuleId={selectedModuleId}
            selectedApiId={selectedApiId}
            fogOfWarEnabled={fogOfWarEnabled}
            illuminatedModuleIds={illuminatedModuleIds}
            illuminatedApiIds={illuminatedApiIds}
            colorMode="category"
            themeMode={themeMode}
            simpleMode
            autoRotate
            showArcs
            resetSignal={resetSignal}
            onSelectModule={selectModule}
            onSelectApi={selectApi}
          />
        </div>

        {/* Right: Single Calm Simple Card (w-80) */}
        <div className="w-full shrink-0 lg:w-80">
          <CityInspectorPanel />
        </div>
      </div>
    </section>
  );
};

export default SoftwareCityView;
