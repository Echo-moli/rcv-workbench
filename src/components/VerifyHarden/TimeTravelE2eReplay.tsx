import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Download, Pause, Play, RotateCcw, SkipBack, SkipForward, Terminal } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { computeMultiDimCoverage, generateAutomator2026Kit } from '../../utils/platformArtifacts';
import type { E2ePath } from '../../types/rcv';

export const TimeTravelE2eReplay: React.FC = () => {
  const {
    dataset,
    themeMode,
    activatedPathIds,
    toggleActivatedPath,
    setActiveTab,
    selectModule,
    selectApi,
    selectState,
  } = useWorkbench();

  const isLight = themeMode === 'light';
  const [selectedPathId, setSelectedPathId] = useState<string>(dataset.e2ePaths[0]?.id ?? '');
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showCompatKit, setShowCompatKit] = useState<boolean>(false);

  const multiDimCov = useMemo(() => computeMultiDimCoverage(dataset), [dataset]);
  const automatorKit = useMemo(() => generateAutomator2026Kit(dataset), [dataset]);

  const downloadText = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    setSelectedPathId(dataset.e2ePaths[0]?.id ?? '');
    setFrameIndex(0);
    setIsPlaying(false);
  }, [dataset.metadata.projectName, dataset.e2ePaths]);

  const activePath: E2ePath | null = useMemo(
    () => dataset.e2ePaths.find((p) => p.id === selectedPathId) ?? dataset.e2ePaths[0] ?? null,
    [dataset.e2ePaths, selectedPathId]
  );

  const frames = activePath?.frames ?? [];
  const safeFrameIdx = Math.min(frameIndex, Math.max(0, frames.length - 1));
  const currentFrame = frames[safeFrameIdx] ?? null;

  useEffect(() => {
    setFrameIndex(0);
    setIsPlaying(false);
  }, [selectedPathId]);

  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    if (safeFrameIdx >= frames.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => Math.min(frames.length - 1, prev + 1));
    }, 1350);
    return () => window.clearInterval(timer);
  }, [isPlaying, frames.length, safeFrameIdx]);

  const handleIlluminateInCity = () => {
    if (!activePath) return;
    if (!activatedPathIds.includes(activePath.id)) {
      toggleActivatedPath(activePath.id);
    }
    if (activePath.moduleIds[0]) selectModule(activePath.moduleIds[0]);
    if (currentFrame?.activeApiId) selectApi(currentFrame.activeApiId);
    if (currentFrame?.activeStateId) selectState(currentFrame.activeStateId);
    setActiveTab('city');
  };

  return (
    <div
      className={`grid h-[calc(100vh-145px)] grid-cols-1 overflow-hidden rounded-2xl border lg:grid-cols-[310px_1fr] ${
        isLight
          ? 'divide-y border-slate-200 bg-white shadow-xs lg:divide-x lg:divide-y-0 divide-slate-200'
          : 'divide-y border-slate-800 bg-slate-900 lg:divide-x lg:divide-y-0 divide-slate-800'
      }`}
    >
      {/* Left: Clean Path List */}
      <aside className="flex flex-col overflow-hidden">
        <div
          className={`flex items-center justify-between border-b px-4 py-3 text-xs font-medium ${
            isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}
        >
          <span>自动化回归路线</span>
          <span className="font-mono">{dataset.e2ePaths.length} 条</span>
        </div>
        <div
          className={`flex-1 overflow-y-auto divide-y ${
            isLight ? 'divide-slate-100' : 'divide-slate-800'
          }`}
        >
          {dataset.e2ePaths.map((path) => {
            const active = activePath?.id === path.id;
            return (
              <button
                key={path.id}
                type="button"
                onClick={() => setSelectedPathId(path.id)}
                className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition ${
                  active
                    ? isLight
                      ? 'bg-blue-50/70'
                      : 'bg-slate-800/80'
                    : isLight
                      ? 'hover:bg-slate-50'
                      : 'hover:bg-slate-800/40'
                }`}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    path.status === 'passed' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-xs font-medium ${
                      active
                        ? isLight
                          ? 'text-blue-700'
                          : 'text-white'
                        : isLight
                          ? 'text-slate-800'
                          : 'text-slate-200'
                    }`}
                  >
                    {path.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    {path.assertionsPassed}/{path.assertionsTotal} 断言通过 · {path.durationMs}ms
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Clean Frame Stage & Scrubber */}
      <div className="flex flex-col justify-between overflow-y-auto p-6">
        {activePath && currentFrame ? (
          <>
            <div className="space-y-4">
              {/* Multi-Dimensional Verification Coverage Strip */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'}`}>
                  <div className="text-[10px] text-slate-500">A/B 操作覆盖率</div>
                  <div className="font-mono text-sm font-bold text-blue-600">
                    {multiDimCov.operationCoveragePct}% ({multiDimCov.verifiedOperationCount}/{multiDimCov.abTargetApiCount})
                  </div>
                </div>
                <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'}`}>
                  <div className="text-[10px] text-slate-500">Schema/状态码覆盖</div>
                  <div className="font-mono text-sm font-bold text-emerald-600">
                    {multiDimCov.statusSchemaCoveragePct}%
                  </div>
                </div>
                <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'}`}>
                  <div className="text-[10px] text-slate-500">页面可用率</div>
                  <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                    {multiDimCov.pageAvailabilityPct}% ({multiDimCov.pageCount} 页)
                  </div>
                </div>
                <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'}`}>
                  <div className="text-[10px] text-slate-500">C 级优雅降级桩</div>
                  <div className="font-mono text-sm font-bold text-amber-600">
                    {multiDimCov.gradeCGracefulCount} 项零阻断
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">
                    第 {safeFrameIdx + 1} / {frames.length} 步 · {currentFrame.timestampMs}ms
                  </div>
                  <h3
                    className={`mt-1 text-base font-semibold ${
                      isLight ? 'text-slate-900' : 'text-slate-100'
                    }`}
                  >
                    当前页面：{currentFrame.screenTitle}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCompatKit((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    {automatorKit.title}
                    {showCompatKit ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleIlluminateInCity}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                  >
                    在 3D 城市中点亮此路线
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {showCompatKit && (
                <div className={`rounded-xl border p-3.5 text-xs ${isLight ? 'border-blue-200 bg-blue-50/40' : 'border-blue-500/30 bg-slate-950/60'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {automatorKit.subtitle}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadText(automatorKit.launcherFilename, automatorKit.compatLauncherMjs)}
                        className="keep-white inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                      >
                        <Download className="h-3 w-3" /> {automatorKit.launcherFilename}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadText(automatorKit.specFilename, automatorKit.keyPathsSpecMjs)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          isLight ? 'border-slate-200 bg-white text-slate-700' : 'border-slate-700 bg-slate-800 text-slate-200'
                        }`}
                      >
                        <Download className="h-3 w-3" /> {automatorKit.specFilename}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div
                className={`rounded-xl border p-4 ${
                  isLight
                    ? 'border-slate-200 bg-slate-50/70'
                    : 'border-slate-800 bg-slate-950/50'
                }`}
              >
                <div className="text-xs font-medium text-slate-500">本步验证结论</div>
                <p
                  className={`mt-1.5 text-sm leading-relaxed ${
                    isLight ? 'text-slate-800' : 'text-slate-200'
                  }`}
                >
                  {currentFrame.screenshotNote}
                </p>
              </div>

              <div className="keep-dark rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-300">
                <div className="text-slate-400">$ {currentFrame.action}</div>
                <div className="mt-1 text-emerald-400">{currentFrame.telemetryLog}</div>
              </div>
            </div>

            {/* Bottom Scrubber Controls */}
            <div
              className={`mt-6 border-t pt-5 ${
                isLight ? 'border-slate-100' : 'border-slate-800'
              }`}
            >
              <div className="mb-4 flex items-center gap-2">
                {frames.map((f, idx) => {
                  const isCurrent = idx === safeFrameIdx;
                  return (
                    <button
                      key={f.step}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setFrameIndex(idx);
                      }}
                      className={`flex-1 rounded-lg border py-2 text-center text-xs font-medium transition ${
                        isCurrent
                          ? 'keep-white border-blue-600 bg-blue-600 text-white'
                          : isLight
                            ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            : 'border-slate-800 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      第 {f.step} 步
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="重置到第 1 步"
                    title="重置到第 1 步"
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex(0);
                    }}
                    className={`rounded-lg border p-2 ${
                      isLight
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="上一帧"
                    title="上一帧"
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex((i) => Math.max(0, i - 1));
                    }}
                    disabled={safeFrameIdx <= 0}
                    className={`rounded-lg border p-2 disabled:opacity-40 ${
                      isLight
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? '暂停回放' : '开始回放'}
                    onClick={() => {
                      if (safeFrameIdx >= frames.length - 1) setFrameIndex(0);
                      setIsPlaying((p) => !p);
                    }}
                    disabled={frames.length <= 1}
                    className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-40"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isPlaying ? '暂停' : '播放'}
                  </button>
                  <button
                    type="button"
                    aria-label="下一帧"
                    title="下一帧"
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex((i) => Math.min(frames.length - 1, i + 1));
                    }}
                    disabled={safeFrameIdx >= frames.length - 1}
                    className={`rounded-lg border p-2 disabled:opacity-40 ${
                      isLight
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  type="range"
                  aria-label="回放时间轴进度"
                  min={0}
                  max={Math.max(0, frames.length - 1)}
                  step={1}
                  value={safeFrameIdx}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setFrameIndex(Number(e.target.value));
                  }}
                  className="h-1.5 flex-1 cursor-pointer accent-blue-600"
                />
                <span className="font-mono text-xs text-slate-400">
                  {currentFrame.timestampMs}ms / {activePath.durationMs}ms
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            当前工程暂无可回放路径。
          </div>
        )}
      </div>
    </div>
  );
};
