import React from 'react';
import { ChevronLeft, ChevronRight, X, Sparkles, Check } from 'lucide-react';
import { GUIDED_TOUR_STEPS, useWorkbench } from '../../store/WorkbenchContext';

export const GuidedTourOverlay: React.FC = () => {
  const { tourStep, nextTourStep, prevTourStep, goToTourStep, closeTour } = useWorkbench();

  if (tourStep === null) return null;

  const current = GUIDED_TOUR_STEPS[tourStep];
  if (!current) return null;

  const isFirst = tourStep === 0;
  const isLast = tourStep === GUIDED_TOUR_STEPS.length - 1;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="glass-panel pointer-events-auto w-full max-w-2xl rounded-2xl border border-amber-400/45 bg-[#0B1222]/95 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                <Sparkles className="h-3 w-3" />
                {current.badge}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {tourStep + 1} / {GUIDED_TOUR_STEPS.length}
              </span>
            </div>
            <h3 className="text-sm font-bold text-white sm:text-base">{current.title}</h3>
          </div>

          <button
            type="button"
            onClick={closeTour}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            title="退出导览"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">{current.description}</p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
          {/* Step dots + tip */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              {GUIDED_TOUR_STEPS.map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => goToTourStep(s.step)}
                  aria-label={`跳转到第 ${s.step + 1} 步`}
                  className={`h-2 rounded-full transition-all ${
                    s.step === tourStep
                      ? 'w-6 bg-amber-400'
                      : s.step < tourStep
                        ? 'w-2 bg-emerald-400/80 hover:bg-emerald-300'
                        : 'w-2 bg-slate-700 hover:bg-slate-500'
                  }`}
                />
              ))}
            </div>
            <span className="hidden text-[11px] text-cyan-300/90 sm:inline">{current.tip}</span>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeTour}
              className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            >
              退出导览
            </button>
            {!isFirst && (
              <button
                type="button"
                onClick={prevTourStep}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>上一步</span>
              </button>
            )}
            <button
              type="button"
              onClick={nextTourStep}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              {isLast ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>完成导览</span>
                </>
              ) : (
                <>
                  <span>下一步</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
