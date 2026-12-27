import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Boxes, Layers, ShieldAlert, SlidersHorizontal, Sparkles, Target } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import {
  HARD_SAFETY_GATE_100_AXIS,
  enumerate125StateSpace,
  evaluateMatrixItem,
  evaluateReconstructability,
} from '../../utils/reconstructabilityModel';
import type { ReconstructabilityItem, ReconstructGrade } from '../../types/rcv';

const GRADE_META: Record<
  ReconstructGrade,
  {
    title: string;
    subtitle: string;
    hex: string;
    badgeCls: string;
    activeCardCls: string;
  }
> = {
  A: {
    title: 'A 级 · 可全量重建',
    subtitle: '三源闭环充分，优先 100% 复活',
    hex: '#10B981',
    badgeCls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    activeCardCls: 'border-emerald-400/70 bg-emerald-500/15 glow-emerald',
  },
  B: {
    title: 'B 级 · 需补设计',
    subtitle: '轻量适配 / 规则补全 / Mock 兜底',
    hex: '#F59E0B',
    badgeCls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    activeCardCls: 'border-amber-400/70 bg-amber-500/15 glow-amber',
  },
  C: {
    title: 'C 级 · 建议裁剪',
    subtitle: '证据缺失或成本过高，降级占位',
    hex: '#F43F5E',
    badgeCls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    activeCardCls: 'border-rose-400/70 bg-rose-500/15 glow-rose',
  },
};

const STATUS_LABELS: Record<ReconstructabilityItem['status'], string> = {
  reconstructed: '已全量复活',
  mocked: '契约适配 Mock',
  deferred: '降级占位/裁剪',
};

export const ReconstructabilityMatrix: React.FC = () => {
  const { dataset, simpleMode, themeMode, selectedModuleId, selectModule, jumpToViewWithEntity } = useWorkbench();
  const isLight = themeMode === 'light';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 720, height: 370 });
  const [gradeFilter, setGradeFilter] = useState<ReconstructGrade | 'ALL'>('ALL');
  const [hoveredItem, setHoveredItem] = useState<ReconstructabilityItem | null>(null);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [showWhatIf, setShowWhatIf] = useState<boolean>(false);
  const [simE, setSimE] = useState<number>(3.2);
  const [simV, setSimV] = useState<number>(4.8);
  const [simC, setSimC] = useState<number>(1.8);

  const stateSpace125 = useMemo(() => enumerate125StateSpace(), []);
  const whatIfEval = useMemo(
    () => evaluateReconstructability({ E: simE, V: simV, C: simC }),
    [simE, simV, simC]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(270, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gradeCounts = useMemo(() => {
    const counts: Record<ReconstructGrade, number> = { A: 0, B: 0, C: 0 };
    dataset.reconstructabilityMatrix.forEach((item) => {
      counts[item.grade] = (counts[item.grade] ?? 0) + 1;
    });
    return counts;
  }, [dataset.reconstructabilityMatrix]);

  const activeItem = useMemo(() => {
    if (hoveredItem) return hoveredItem;
    if (focusedItemId) {
      return dataset.reconstructabilityMatrix.find((i) => i.id === focusedItemId) ?? null;
    }
    if (selectedModuleId) {
      return dataset.reconstructabilityMatrix.find((i) => i.moduleId === selectedModuleId) ?? null;
    }
    return dataset.reconstructabilityMatrix[0] ?? null;
  }, [hoveredItem, focusedItemId, selectedModuleId, dataset.reconstructabilityMatrix]);

  const activeEval = useMemo(
    () => (activeItem ? evaluateMatrixItem(activeItem) : null),
    [activeItem]
  );

  // SVG plot geometry (extra top headroom so quadrant labels never collide with V=95..98 bubbles)
  const pad = { top: 32, right: 24, bottom: 38, left: 46 };
  const plotW = Math.max(120, size.width - pad.left - pad.right);
  const plotH = Math.max(120, size.height - pad.top - pad.bottom);

  const scaleX = (val: number) => pad.left + (Math.min(100, Math.max(0, val)) / 100) * plotW;
  const scaleY = (val: number) => pad.top + plotH - (Math.min(100, Math.max(0, val)) / 100) * plotH;
  const scaleR = (cost: number) => 9 + (Math.min(100, Math.max(0, cost)) / 100) * 16;

  const qX = scaleX(HARD_SAFETY_GATE_100_AXIS); // E = 3.5 -> 62.5% Hard Safety Gate
  const qY = scaleY(60);

  return (
    <div className="glass-panel flex h-full flex-col rounded-2xl p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              {simpleMode ? '复活优先级评估 · 哪些功能最值得先做' : 'A/B/C 可重建度评估矩阵 (Reconstructability Matrix)'}
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {simpleMode
              ? '越靠右上角越值得优先复活 · 点击上方绿/黄/红卡片可按优先级筛选'
              : 'X 轴 = 证据充分度 · Y 轴 = 业务价值 · 气泡半径 = 重建成本 · 点击气泡联动模块'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowWhatIf((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
              showWhatIf
                ? 'keep-white border-blue-600 bg-blue-600 text-white'
                : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-blue-400/50'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            硬门控试算器 (E&lt;3.5 禁 A)
          </button>
          {gradeFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setGradeFilter('ALL')}
              className="rounded-lg border border-slate-700 bg-slate-900/80 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50 cursor-pointer"
            >
              显示全部等级
            </button>
          )}
        </div>
      </div>

      {/* Interactive Hard Safety Gate What-If Simulator */}
      {showWhatIf && (
        <div
          className={`mt-3 rounded-xl border p-3.5 text-xs ${
            isLight ? 'border-blue-200 bg-blue-50/50' : 'border-blue-500/30 bg-slate-950/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              三维可重构性公式试算：S = 0.40e + 0.35v + 0.25(1−c) · 125 离散态分布 A={stateSpace125.counts.A} ({stateSpace125.percentages.A}%) / B={stateSpace125.counts.B} ({stateSpace125.percentages.B}%) / C={stateSpace125.counts.C} ({stateSpace125.percentages.C}%)
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${GRADE_META[whatIfEval.grade].badgeCls}`}
            >
              S = {whatIfEval.S.toFixed(3)} → Grade {whatIfEval.grade}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[11px]">
                <span>证据充分度 E (1–5)</span>
                <strong className={simE < 3.5 ? 'text-rose-600' : 'text-emerald-600'}>{simE.toFixed(1)}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={0.1}
                value={simE}
                onChange={(e) => setSimE(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[11px]">
                <span>业务价值 V (1–5)</span>
                <strong className="text-blue-600">{simV.toFixed(1)}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={0.1}
                value={simV}
                onChange={(e) => setSimV(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[11px]">
                <span>重建成本 C (1–5)</span>
                <strong className="text-amber-600">{simC.toFixed(1)}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={0.1}
                value={simC}
                onChange={(e) => setSimC(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </label>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
            {whatIfEval.safetyGateTriggered && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                证据安全硬门控触发！
              </span>
            )}
            <span className="text-slate-600 dark:text-slate-300">{whatIfEval.decisionRule}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">工程动作：{whatIfEval.recommendedAction}</div>
        </div>
      )}

      {/* Clickable A/B/C Summary KPI Cards */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(['A', 'B', 'C'] as const).map((g) => {
          const meta = GRADE_META[g];
          const isSelected = gradeFilter === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(isSelected ? 'ALL' : g)}
              className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                isSelected
                  ? meta.activeCardCls
                  : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-600/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold" style={{ color: meta.hex }}>
                  Grade {g}
                </span>
                <span className="font-mono text-base font-bold text-slate-100">{gradeCounts[g]}</span>
              </div>
              <div className="mt-0.5 truncate text-[10px] font-medium text-slate-300">
                {meta.title.split('·')[1]?.trim()}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive SVG Bubble Scatter Plot */}
      <div ref={containerRef} className="relative mt-2 min-h-[360px] flex-1">
        <svg width={size.width} height={size.height} className="block select-none">
          {/* Grid lines */}
          {[0, 20, 40, 60, 80, 100].map((tick) => {
            const x = scaleX(tick);
            const y = scaleY(tick);
            return (
              <g key={tick}>
                <line
                  x1={x}
                  y1={pad.top}
                  x2={x}
                  y2={pad.top + plotH}
                  stroke={isLight ? 'rgba(100,116,139,0.22)' : 'rgba(148,163,184,0.10)'}
                  strokeDasharray={tick === 60 ? '4 4' : undefined}
                />
                <line
                  x1={pad.left}
                  y1={y}
                  x2={pad.left + plotW}
                  y2={y}
                  stroke={isLight ? 'rgba(100,116,139,0.22)' : 'rgba(148,163,184,0.10)'}
                  strokeDasharray={tick === 60 ? '4 4' : undefined}
                />
                <text
                  x={x}
                  y={pad.top + plotH + 15}
                  textAnchor="middle"
                  fill={isLight ? '#475569' : '#64748B'}
                  fontSize={9.5}
                  className="font-mono"
                >
                  {tick}
                </text>
                <text
                  x={pad.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill={isLight ? '#475569' : '#64748B'}
                  fontSize={9.5}
                  className="font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Hard Safety Gate Blocked-A Zone (E < 3.5 -> X < 62.5) */}
          <rect
            x={pad.left}
            y={pad.top}
            width={Math.max(0, qX - pad.left)}
            height={plotH}
            fill={isLight ? 'rgba(244,63,94,0.045)' : 'rgba(244,63,94,0.07)'}
          />

          {/* Quadrant Divider Guides at E = 3.5 (62.5%) Hard Safety Gate & V = 60 */}
          <line
            x1={qX}
            y1={pad.top}
            x2={qX}
            y2={pad.top + plotH}
            stroke={isLight ? 'rgba(225,29,72,0.75)' : 'rgba(251,113,133,0.65)'}
            strokeWidth={1.6}
            strokeDasharray="6 3"
          />
          <line
            x1={pad.left}
            y1={qY}
            x2={pad.left + plotW}
            y2={qY}
            stroke={isLight ? 'rgba(217,119,6,0.55)' : 'rgba(245,158,11,0.35)'}
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />
          <text
            x={qX + 4}
            y={pad.top + plotH - 22}
            textAnchor="start"
            fill={isLight ? '#BE123C' : '#FDA4AF'}
            fontSize={9}
            fontWeight={600}
            className="font-mono"
          >
            硬门控线 E=3.5 (左侧禁入 A 级)
          </text>

          {/* Quadrant Watermark Labels (placed cleanly in top margin above V=100) */}
          <text
            x={pad.left + plotW - 4}
            y={pad.top - 10}
            textAnchor="end"
            fill={isLight ? '#047857' : '#10B981'}
            fontSize={9.5}
            fontWeight={isLight ? 600 : 400}
            opacity={isLight ? 0.9 : 0.75}
          >
            高证据 · 高价值 (A 优先全量复活)
          </text>
          <text
            x={pad.left + 4}
            y={pad.top - 10}
            textAnchor="start"
            fill={isLight ? '#B45309' : '#F59E0B'}
            fontSize={9.5}
            fontWeight={isLight ? 600 : 400}
            opacity={isLight ? 0.9 : 0.75}
          >
            待补证据 · 高价值 (B 补设计 / 硬门控拦截)
          </text>
          <text
            x={pad.left + 6}
            y={pad.top + plotH - 8}
            textAnchor="start"
            fill={isLight ? '#BE123C' : '#F43F5E'}
            fontSize={9.5}
            fontWeight={isLight ? 600 : 400}
            opacity={isLight ? 0.9 : 0.65}
          >
            低证据 · 高成本 (C 建议裁剪)
          </text>
          <text
            x={pad.left + plotW - 6}
            y={pad.top + plotH - 8}
            textAnchor="end"
            fill={isLight ? '#475569' : '#64748B'}
            fontSize={9.5}
            fontWeight={isLight ? 600 : 400}
            opacity={isLight ? 0.85 : 0.65}
          >
            高证据 · 低优观察区
          </text>

          {/* Axis Titles */}
          <text
            x={pad.left + plotW / 2}
            y={size.height - 5}
            textAnchor="middle"
            fill={isLight ? '#1E293B' : '#94A3B8'}
            fontSize={10.5}
            fontWeight={600}
          >
            {simpleMode ? '证据充分度 →' : '证据充分度 (Evidence Score) →'}
          </text>
          <text
            x={13}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fill={isLight ? '#1E293B' : '#94A3B8'}
            fontSize={10.5}
            fontWeight={600}
            transform={`rotate(-90, 13, ${pad.top + plotH / 2})`}
          >
            {simpleMode ? '业务价值 →' : '业务价值 (Business Value) →'}
          </text>

          {/* Bubbles */}
          {dataset.reconstructabilityMatrix.map((item) => {
            const cx = scaleX(item.evidenceScore);
            const cy = scaleY(item.businessValue);
            const r = scaleR(item.rebuildCost);
            const hex = GRADE_META[item.grade].hex;
            const matchesFilter = gradeFilter === 'ALL' || item.grade === gradeFilter;
            const isActive = activeItem?.id === item.id;
            const isLinkedToSelectedMod = item.moduleId === selectedModuleId;

            return (
              <g
                key={item.id}
                transform={`translate(${cx}, ${cy})`}
                onMouseEnter={() => setHoveredItem(item)}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => {
                  setFocusedItemId(item.id);
                  selectModule(item.moduleId);
                }}
                className="cursor-pointer transition-opacity duration-200"
                style={{ opacity: matchesFilter ? 1 : 0.22 }}
              >
                {(isActive || isLinkedToSelectedMod) && (
                  <circle
                    r={r + 4.5}
                    fill="none"
                    stroke={isLight ? '#0F172A' : '#F8FAFC'}
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                  />
                )}
                <circle
                  r={r}
                  fill={isLight ? `${hex}38` : `${hex}33`}
                  stroke={hex}
                  strokeWidth={isActive ? 2.5 : 1.7}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fill={isLight ? '#0F172A' : '#F8FAFC'}
                  fontSize={10}
                  fontWeight={700}
                  className="pointer-events-none font-mono"
                >
                  {item.grade}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Focused Evaluation Detail Footer */}
      {activeItem && (
        <div className="glass-card mt-2 rounded-xl p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${GRADE_META[activeItem.grade].badgeCls}`}
              >
                Grade {activeItem.grade}
              </span>
              <span className="truncate font-semibold text-slate-100">{activeItem.featureName}</span>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300">
                {STATUS_LABELS[activeItem.status]}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  jumpToViewWithEntity('city', {
                    moduleId: activeItem.moduleId,
                    apiId: activeItem.apiIds[0] ?? null,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                <Boxes className="h-3 w-3" />
                3D 城市
              </button>
              {activeItem.apiIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    jumpToViewWithEntity('contract', {
                      moduleId: activeItem.moduleId,
                      apiId: activeItem.apiIds[0],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  契约工坊
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{activeItem.rationale}</p>

          <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[10px] text-slate-400">
            <span>
              证据充分度 E: <strong className="text-emerald-300">{activeEval?.E ?? '-'} / 5 ({activeItem.evidenceScore})</strong>
            </span>
            <span>
              业务价值 V: <strong className="text-cyan-300">{activeEval?.V ?? '-'} / 5 ({activeItem.businessValue})</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3 w-3 text-amber-400" />
              重建成本 C: <strong className="text-amber-300">{activeEval?.C ?? '-'} / 5 ({activeItem.rebuildCost})</strong>
            </span>
            {activeEval && (
              <span>
                综合指数 S: <strong className="text-blue-400">{activeEval.S.toFixed(3)}</strong>
                {activeEval.safetyGateTriggered ? ' · ⚠ 硬门控拦截' : ''}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
