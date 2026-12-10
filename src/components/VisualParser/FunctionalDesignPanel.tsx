import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Download, GitBranch, Layers, Search } from 'lucide-react';
import {
  exportFunctionalDesignMarkdown,
  type FrontendAnalysisResult,
  type FunctionalTreeNode,
  type ModuleFunctionalDesign,
  type SequenceStep,
} from '../../utils/multiFrontendAnalyzer';

interface FunctionalDesignPanelProps {
  result: FrontendAnalysisResult;
  themeMode: 'dark' | 'light';
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

// ---------------------------------------------------------------------------
// Interactive Left-to-Right Orthogonal Architecture Tree SVG
// ---------------------------------------------------------------------------
const SystemArchitectureTreeSvg: React.FC<{
  tree: FunctionalTreeNode;
  isLight: boolean;
  onSelectModule: (moduleId: string) => void;
}> = ({ tree, isLight, onSelectModule }) => {
  const [hoveredModId, setHoveredModId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const modules = tree.children ?? [];
    const leafH = 26;
    const leafGap = 8;
    const modGap = 16;
    const padY = 18;

    let cursorY = padY;
    const modLayouts: Array<{
      node: FunctionalTreeNode;
      x: number;
      y: number;
      w: number;
      h: number;
      cy: number;
      leaves: Array<{
        node: FunctionalTreeNode;
        x: number;
        y: number;
        w: number;
        h: number;
        cy: number;
      }>;
    }> = [];

    modules.forEach((mod) => {
      const children = mod.children && mod.children.length > 0 ? mod.children : [];
      const rowCount = Math.max(1, children.length);
      const groupH = rowCount * leafH + Math.max(0, rowCount - 1) * leafGap;
      const modH = 38;
      const modCy = cursorY + groupH / 2;

      const leaves = children.map((leaf, idx) => {
        const ly = cursorY + idx * (leafH + leafGap);
        return {
          node: leaf,
          x: 524,
          y: ly,
          w: 320,
          h: leafH,
          cy: ly + leafH / 2,
        };
      });

      modLayouts.push({
        node: mod,
        x: 244,
        y: modCy - modH / 2,
        w: 220,
        h: modH,
        cy: modCy,
        leaves,
      });

      cursorY += Math.max(groupH, modH) + modGap;
    });

    const totalH = Math.max(180, cursorY - modGap + padY);
    const rootH = 52;
    const rootCy = totalH / 2;

    return {
      totalH,
      root: {
        x: 12,
        y: rootCy - rootH / 2,
        w: 176,
        h: rootH,
        cy: rootCy,
      },
      modules: modLayouts,
    };
  }, [tree]);

  const edgeStroke = isLight ? '#CBD5E1' : '#334155';
  const cardBg = isLight ? '#FFFFFF' : '#0F172A';
  const cardBorder = isLight ? '#CBD5E1' : '#334155';
  const textPrimary = isLight ? '#0F172A' : '#F1F5F9';
  const textMuted = isLight ? '#64748B' : '#94A3B8';

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 860 ${layout.totalH}`}
        className="h-auto w-full min-w-[700px] select-none"
      >
        {/* Root -> Module Orthogonal Elbow Connectors */}
        {layout.modules.map((m) => {
          const isHov = hoveredModId === m.node.id;
          const x1 = layout.root.x + layout.root.w;
          const y1 = layout.root.cy;
          const x2 = m.x;
          const y2 = m.cy;
          const midX = (x1 + x2) / 2;
          return (
            <path
              key={`r-${m.node.id}`}
              d={`M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`}
              fill="none"
              stroke={isHov ? '#2563EB' : edgeStroke}
              strokeWidth={isHov ? 2 : 1.25}
            />
          );
        })}

        {/* Module -> Sub-Feature Orthogonal Elbow Connectors */}
        {layout.modules.map((m) => {
          const isHov = hoveredModId === m.node.id;
          return m.leaves.map((l) => {
            const x1 = m.x + m.w;
            const y1 = m.cy;
            const x2 = l.x;
            const y2 = l.cy;
            const midX = (x1 + x2) / 2;
            return (
              <path
                key={`m-${m.node.id}-${l.node.id}`}
                d={`M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`}
                fill="none"
                stroke={isHov ? '#2563EB' : edgeStroke}
                strokeWidth={isHov ? 1.75 : 1.15}
              />
            );
          });
        })}

        {/* Root Node */}
        <g transform={`translate(${layout.root.x}, ${layout.root.y})`}>
          <rect width={layout.root.w} height={layout.root.h} rx={10} fill="#2563EB" />
          <text
            x={layout.root.w / 2}
            y={22}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={12}
            fontWeight={700}
          >
            {truncateText(tree.label, 12)}
          </text>
          <text
            x={layout.root.w / 2}
            y={39}
            textAnchor="middle"
            fill="#DBEAFE"
            fontSize={10}
          >
            {tree.subLabel ?? `${layout.modules.length} 个核心模块`}
          </text>
          <title>{tree.label}</title>
        </g>

        {/* Module Nodes (Clickable) */}
        {layout.modules.map((m) => {
          const isHov = hoveredModId === m.node.id;
          return (
            <g
              key={m.node.id}
              transform={`translate(${m.x}, ${m.y})`}
              onMouseEnter={() => setHoveredModId(m.node.id)}
              onMouseLeave={() => setHoveredModId(null)}
              onClick={() => {
                if (m.node.moduleId) onSelectModule(m.node.moduleId);
              }}
              className="cursor-pointer"
            >
              <rect
                width={m.w}
                height={m.h}
                rx={8}
                fill={isHov ? (isLight ? '#EFF6FF' : '#1E3A5F') : cardBg}
                stroke={isHov ? '#2563EB' : cardBorder}
                strokeWidth={isHov ? 1.8 : 1.2}
              />
              <rect x={0} y={7} width={3.5} height={m.h - 14} rx={1.5} fill="#2563EB" />
              <text
                x={12}
                y={16}
                fill={textPrimary}
                fontSize={11}
                fontWeight={600}
              >
                {truncateText(m.node.label, 17)}
              </text>
              <text
                x={12}
                y={30}
                fill={textMuted}
                fontSize={9.5}
                className="font-mono"
              >
                {truncateText(m.node.subLabel ?? `${m.leaves.length} 项子功能`, 24)}
              </text>
              <title>{`${m.node.label}（点击查看模块详细设计）`}</title>
            </g>
          );
        })}

        {/* Sub-Feature Leaf Nodes */}
        {layout.modules.map((m) =>
          m.leaves.map((l) => {
            const isHov = hoveredModId === m.node.id;
            return (
              <g key={l.node.id} transform={`translate(${l.x}, ${l.y})`}>
                <rect
                  width={l.w}
                  height={l.h}
                  rx={6}
                  fill={cardBg}
                  stroke={isHov ? '#2563EB' : cardBorder}
                  strokeWidth={isHov ? 1.3 : 1}
                />
                <circle cx={11} cy={l.h / 2} r={2.8} fill="#2563EB" opacity={0.75} />
                <text
                  x={21}
                  y={16.5}
                  fill={textPrimary}
                  fontSize={10.5}
                >
                  {truncateText(l.node.label, 28)}
                </text>
                <title>{l.node.label}</title>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Clean 4-Lane Business Sequence Diagram SVG
// ---------------------------------------------------------------------------
const SwimlaneSequenceSvg: React.FC<{
  steps: SequenceStep[];
  isLight: boolean;
}> = ({ steps, isLight }) => {
  const lanes: Array<{ id: SequenceStep['from']; label: string; x: number }> = [
    { id: 'user', label: '用户', x: 105 },
    { id: 'frontend', label: '前端页面', x: 305 },
    { id: 'device', label: '端侧能力 / 缓存', x: 515 },
    { id: 'backend', label: '后端服务', x: 715 },
  ];

  const laneX = (id: SequenceStep['from']) => lanes.find((l) => l.id === id)?.x ?? 305;

  const stepH = 54;
  const startY = 74;
  const svgH = Math.max(190, startY + steps.length * stepH + 18);

  const headerBg = isLight ? '#F1F5F9' : '#1E293B';
  const headerBorder = isLight ? '#CBD5E1' : '#334155';
  const lifelineColor = isLight ? '#CBD5E1' : '#334155';
  const arrowColor = isLight ? '#2563EB' : '#60A5FA';
  const textPrimary = isLight ? '#0F172A' : '#F1F5F9';
  const textMuted = isLight ? '#64748B' : '#94A3B8';

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 820 ${svgH}`} className="h-auto w-full min-w-[660px] select-none">
        <defs>
          <marker
            id="fd-seq-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={arrowColor} />
          </marker>
        </defs>

        {/* Swimlane Headers & Dashed Lifelines */}
        {lanes.map((lane) => (
          <g key={lane.id}>
            <line
              x1={lane.x}
              y1={42}
              x2={lane.x}
              y2={svgH - 12}
              stroke={lifelineColor}
              strokeWidth={1.2}
              strokeDasharray="4 4"
            />
            <rect
              x={lane.x - 68}
              y={10}
              width={136}
              height={30}
              rx={8}
              fill={headerBg}
              stroke={headerBorder}
              strokeWidth={1}
            />
            <text
              x={lane.x}
              y={29}
              textAnchor="middle"
              fill={textPrimary}
              fontSize={11.5}
              fontWeight={600}
            >
              {lane.label}
            </text>
          </g>
        ))}

        {/* Numbered Sequence Steps */}
        {steps.map((step, idx) => {
          const y = startY + idx * stepH;
          const x1 = laneX(step.from);
          const x2 = laneX(step.to);
          const isSelf = step.from === step.to;

          if (isSelf) {
            return (
              <g key={step.id}>
                <path
                  d={`M ${x1} ${y} H ${x1 + 36} V ${y + 18} H ${x1 + 5}`}
                  fill="none"
                  stroke={arrowColor}
                  strokeWidth={1.6}
                  markerEnd="url(#fd-seq-arrow)"
                />
                <circle cx={x1 - 14} cy={y} r={8.5} fill="#2563EB" />
                <text x={x1 - 14} y={y + 3.5} textAnchor="middle" fill="#FFFFFF" fontSize={9.5} fontWeight={700}>
                  {idx + 1}
                </text>
                <text x={x1 + 44} y={y + 4} fill={textPrimary} fontSize={11} fontWeight={600}>
                  {truncateText(step.label, 30)}
                </text>
                {step.detail && (
                  <text x={x1 + 44} y={y + 18} fill={textMuted} fontSize={9.5} className="font-mono">
                    {truncateText(step.detail, 38)}
                  </text>
                )}
              </g>
            );
          }

          const dir = x2 > x1 ? 1 : -1;
          const midX = (x1 + x2) / 2;

          return (
            <g key={step.id}>
              <line
                x1={x1}
                y1={y}
                x2={x2 - dir * 5}
                y2={y}
                stroke={arrowColor}
                strokeWidth={1.6}
                markerEnd="url(#fd-seq-arrow)"
              />
              <circle cx={x1 + dir * 14} cy={y} r={8.5} fill="#2563EB" />
              <text
                x={x1 + dir * 14}
                y={y + 3.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={9.5}
                fontWeight={700}
              >
                {idx + 1}
              </text>
              <text
                x={midX}
                y={y - 8}
                textAnchor="middle"
                fill={textPrimary}
                fontSize={11}
                fontWeight={600}
              >
                {truncateText(step.label, 34)}
              </text>
              {step.detail && (
                <text
                  x={midX}
                  y={y + 14}
                  textAnchor="middle"
                  fill={textMuted}
                  fontSize={9.5}
                  className="font-mono"
                >
                  {truncateText(step.detail, 44)}
                </text>
              )}
              <title>{`${step.label}${step.detail ? ` — ${step.detail}` : ''}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main FunctionalDesignPanel
// ---------------------------------------------------------------------------
export const FunctionalDesignPanel: React.FC<FunctionalDesignPanelProps> = ({
  result,
  themeMode,
}) => {
  const isLight = themeMode === 'light';
  const fd = result.functionalDesign;
  const [selectedModId, setSelectedModId] = useState<string>('overview');
  const [sidebarQuery, setSidebarQuery] = useState<string>('');
  const [showSupportModules, setShowSupportModules] = useState<boolean>(false);

  // Reset back to overview when user switches to a different project
  useEffect(() => {
    setSelectedModId('overview');
    setSidebarQuery('');
    setShowSupportModules(false);
  }, [result.projectName]);

  // Split core business modules vs support/infra modules
  const coreModules = useMemo(
    () => fd.moduleDesigns.filter((m) => (m.moduleRole ?? 'feature') === 'feature'),
    [fd.moduleDesigns]
  );
  const supportModules = useMemo(
    () => fd.moduleDesigns.filter((m) => (m.moduleRole ?? 'feature') !== 'feature'),
    [fd.moduleDesigns]
  );

  // Filtered lists for sidebar search (shown when > 8 modules)
  const filteredCoreModules = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return coreModules;
    return coreModules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.route.toLowerCase().includes(q) ||
        m.positioning.toLowerCase().includes(q)
    );
  }, [coreModules, sidebarQuery]);

  const filteredSupportModules = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return supportModules;
    return supportModules.filter(
      (m) => m.name.toLowerCase().includes(q) || m.route.toLowerCase().includes(q)
    );
  }, [supportModules, sidebarQuery]);

  // Group coreModules by subApp when multiple sub-apps coexist (e.g. monorepo)
  const coreGroups = useMemo(() => {
    const map = new Map<string, ModuleFunctionalDesign[]>();
    filteredCoreModules.forEach((m) => {
      const key = m.subApp || '核心业务模块';
      const arr = map.get(key) ?? [];
      arr.push(m);
      map.set(key, arr);
    });
    const entries = Array.from(map.entries());
    if (entries.length <= 1) {
      return [{ label: '核心业务模块', items: filteredCoreModules }];
    }
    return entries.map(([label, items]) => ({ label, items }));
  }, [filteredCoreModules]);

  // Explicit theme tokens (zero Tailwind dark:*)
  const inkPrimary = isLight ? 'text-slate-900' : 'text-slate-100';
  const inkSecondary = isLight ? 'text-slate-600' : 'text-slate-300';
  const inkMuted = isLight ? 'text-slate-500' : 'text-slate-400';
  const inkAccent = isLight ? 'text-blue-600' : 'text-blue-400';
  const pillCls = isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200';
  const divideMajor = isLight ? 'divide-slate-200' : 'divide-slate-800';
  const divideMinor = isLight ? 'divide-slate-100' : 'divide-slate-800/80';
  const borderMajor = isLight ? 'border-slate-200' : 'border-slate-800';

  const activeModule: ModuleFunctionalDesign | null =
    selectedModId === 'overview'
      ? null
      : fd.moduleDesigns.find((m) => m.id === selectedModId) ?? null;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Outline & Module Switcher (w-60) */}
      <aside
        className={`flex w-60 shrink-0 flex-col border-r ${
          isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/40'
        }`}
      >
        <div className="flex-1 overflow-y-auto p-3.5">
          <button
            type="button"
            onClick={() => setSelectedModId('overview')}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${
              selectedModId === 'overview'
                ? isLight
                  ? 'bg-white text-blue-600 shadow-2xs ring-1 ring-slate-200'
                  : 'bg-slate-800 text-blue-400 ring-1 ring-slate-700'
                : isLight
                  ? 'text-slate-700 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-slate-800/60'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>系统功能架构总图</span>
          </button>

          {fd.moduleDesigns.length > 8 && (
            <div className="relative mt-3">
              <Search className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${inkMuted}`} />
              <input
                type="text"
                value={sidebarQuery}
                onChange={(e) => setSidebarQuery(e.target.value)}
                placeholder="筛选功能模块..."
                className={`w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs outline-none transition ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-500'
                    : 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-blue-400'
                }`}
              />
            </div>
          )}

          {/* Core Business Modules (grouped by subApp when monorepo) */}
          <div className={`mt-3.5 space-y-4 border-t pt-3.5 ${borderMajor}`}>
            {coreGroups.map((group) => (
              <div key={group.label}>
                <div className={`px-2 text-[10px] font-semibold uppercase tracking-wider ${inkMuted}`}>
                  {group.label} ({group.items.length})
                </div>
                <nav className="mt-1.5 space-y-0.5">
                  {group.items.map((mod) => {
                    const active = selectedModId === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setSelectedModId(mod.id)}
                        className={`block w-full rounded-lg px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? isLight
                              ? 'bg-white shadow-2xs ring-1 ring-slate-200'
                              : 'bg-slate-800 ring-1 ring-slate-700'
                            : isLight
                              ? 'hover:bg-slate-100'
                              : 'hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs ${
                              active ? `font-semibold ${inkAccent}` : `font-medium ${inkPrimary}`
                            }`}
                          >
                            {mod.name}
                          </span>
                          <span className={`shrink-0 font-mono text-[10px] ${inkMuted}`}>
                            {mod.subFeatures.length}
                          </span>
                        </div>
                        <div className={`mt-0.5 truncate font-mono text-[10px] ${inkMuted}`}>
                          {mod.route}
                        </div>
                      </button>
                    );
                  })}
                  {group.items.length === 0 && (
                    <p className={`px-2 py-2 text-[11px] ${inkMuted}`}>无匹配模块</p>
                  )}
                </nav>
              </div>
            ))}
          </div>

          {/* Collapsed-by-Default Support / Component / Infra Modules */}
          {filteredSupportModules.length > 0 && (
            <div className={`mt-3.5 border-t pt-3 ${borderMajor}`}>
              <button
                type="button"
                onClick={() => setShowSupportModules((v) => !v)}
                className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] font-medium transition cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                {showSupportModules ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>公共组件与基础层 ({filteredSupportModules.length})</span>
              </button>

              {showSupportModules && (
                <nav className="mt-1 space-y-0.5">
                  {filteredSupportModules.map((mod) => {
                    const active = selectedModId === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setSelectedModId(mod.id)}
                        className={`block w-full rounded-lg px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? isLight
                              ? 'bg-white shadow-2xs ring-1 ring-slate-200'
                              : 'bg-slate-800 ring-1 ring-slate-700'
                            : isLight
                              ? 'hover:bg-slate-100'
                              : 'hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs ${
                              active ? `font-semibold ${inkAccent}` : inkSecondary
                            }`}
                          >
                            {mod.name}
                          </span>
                          <span className={`shrink-0 font-mono text-[10px] ${inkMuted}`}>
                            {mod.subFeatures.length}
                          </span>
                        </div>
                        <div className={`mt-0.5 truncate font-mono text-[10px] ${inkMuted}`}>
                          {mod.route}
                        </div>
                      </button>
                    );
                  })}
                </nav>
              )}
            </div>
          )}
        </div>

        {/* Bottom Export Button */}
        <div className={`border-t p-3 ${borderMajor}`}>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `${result.projectName.replace(/\s+/g, '_')}-功能设计说明书.md`,
                exportFunctionalDesignMarkdown(result),
                'text/markdown;charset=utf-8'
              )
            }
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出功能设计 (.md)</span>
          </button>
        </div>
      </aside>

      {/* Right Scrollable Calm Paper Canvas */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        {!activeModule ? (
          /* ===================== OVERVIEW: SYSTEM ARCHITECTURE ===================== */
          <article className={`mx-auto max-w-4xl divide-y ${divideMajor}`}>
            <section className="pb-6">
              <div className={`flex flex-wrap items-center gap-2 text-xs ${inkMuted}`}>
                <span className={`rounded px-2 py-0.5 font-medium ${pillCls}`}>
                  {fd.overview.frameworkLabel}
                </span>
                <span>系统功能设计说明书</span>
              </div>
              <h1 className={`mt-2 text-xl font-bold tracking-tight ${inkPrimary}`}>
                《{fd.overview.projectName} · 系统功能设计说明书》
              </h1>
              <p className={`mt-2 text-xs leading-relaxed ${inkSecondary}`}>
                {fd.overview.architectureSummary}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className={`text-[11px] ${inkMuted}`}>核心业务模块</div>
                  <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                    {coreModules.length}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${inkMuted}`}>核心子功能点</div>
                  <div className={`mt-0.5 font-mono text-2xl font-bold ${inkAccent}`}>
                    {fd.overview.subFeatureCount}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${inkMuted}`}>页面流转边</div>
                  <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                    {fd.overview.navEdgeCount}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${inkMuted}`}>建议数据表</div>
                  <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                    {fd.overview.suggestedTableCount}
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive SVG System Functional Architecture Tree */}
            <section className="py-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-base font-bold ${inkPrimary}`}>系统功能结构图</h2>
                  <p className={`mt-0.5 text-xs ${inkMuted}`}>
                    点击中间任意功能模块卡片，即可进入该模块的详细设计（时序图、IPO 与后端映射）。
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <SystemArchitectureTreeSvg
                  tree={fd.systemTree}
                  isLight={isLight}
                  onSelectModule={(modId) => setSelectedModId(modId)}
                />
              </div>
            </section>

            {/* Frontend-to-Backend Mapping Summary Table (Core Business Modules) */}
            <section className="pt-6">
              <h2 className={`text-base font-bold ${inkPrimary}`}>前后端功能映射总表</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                      <th className="py-2 pr-3">核心业务模块与职责</th>
                      <th className="px-3 py-2">核心子功能</th>
                      <th className="px-3 py-2">配套后端服务与建议数据表</th>
                      <th className="py-2 pl-3 text-right">重构分级</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${divideMinor}`}>
                    {coreModules.map((mod) => (
                      <tr
                        key={mod.id}
                        onClick={() => setSelectedModId(mod.id)}
                        className={`cursor-pointer transition ${
                          isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="max-w-xs py-2.5 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`font-semibold ${inkAccent}`}>{mod.name}</span>
                            <span className={`font-mono text-[10px] ${inkMuted}`}>{mod.route}</span>
                          </div>
                          <p className={`mt-0.5 line-clamp-1 text-[11px] ${inkSecondary}`}>
                            {mod.positioning}
                          </p>
                        </td>
                        <td className={`px-3 py-2.5 ${inkSecondary}`}>
                          {mod.subFeatures.slice(0, 3).join(' · ') || '—'}
                        </td>
                        <td className={`px-3 py-2.5 font-mono text-[11px] ${inkMuted}`}>
                          {mod.backendDesign.suggestedTables.map((t) => t.tableName).join(', ') ||
                            mod.backendDesign.requiredServices[0] ||
                            '纯端侧逻辑'}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${pillCls}`}>
                            Grade {mod.backendDesign.grade}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </article>
        ) : (
          /* ===================== MODULE DETAILED DESIGN ===================== */
          <article className={`mx-auto max-w-4xl divide-y ${divideMajor}`}>
            {/* Module Header + UI Blocks + Upstream/Downstream Navigation */}
            <section className="pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedModId('overview')}
                  className={`transition hover:underline cursor-pointer ${inkAccent}`}
                >
                  ← 返回架构总图
                </button>
                <span className={inkMuted}>·</span>
                <span className={`rounded px-2 py-0.5 font-mono text-[11px] ${pillCls}`}>
                  {activeModule.route}
                </span>
                <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${pillCls}`}>
                  {activeModule.priority}
                </span>
                <span className={`font-mono text-[11px] ${inkMuted}`}>
                  Grade {activeModule.backendDesign.grade}
                </span>
              </div>

              <h1 className={`mt-2.5 text-lg font-bold ${inkPrimary}`}>{activeModule.name}</h1>
              <p className={`mt-1.5 text-xs leading-relaxed ${inkSecondary}`}>
                {activeModule.positioning}
              </p>

              {activeModule.uiBlocks.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className={inkMuted}>界面功能区块：</span>
                  {activeModule.uiBlocks.map((b) => (
                    <span key={b} className={`rounded px-2 py-0.5 ${pillCls}`}>
                      {b}
                    </span>
                  ))}
                </div>
              )}

              {/* Compact Upstream / Downstream Page Navigation Row */}
              <div className={`mt-4 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${borderMajor}`}>
                <GitBranch className={`h-3.5 w-3.5 shrink-0 ${inkAccent}`} />
                <span className={`text-[11px] font-medium ${inkMuted}`}>页面流转：</span>
                <span className={inkSecondary}>
                  {activeModule.navIn.length > 0
                    ? activeModule.navIn.map((n) => n.label).join(' / ')
                    : '无上游跳转入口'}
                </span>
                <ArrowRight className={`h-3 w-3 ${inkMuted}`} />
                <span className={`rounded px-2 py-0.5 font-semibold ${pillCls}`}>
                  {activeModule.name}
                </span>
                <ArrowRight className={`h-3 w-3 ${inkMuted}`} />
                <span className={inkSecondary}>
                  {activeModule.navOut.length > 0
                    ? activeModule.navOut
                        .map(
                          (n) =>
                            `${n.label}${n.params && n.params.length > 0 ? ` (${n.params.join(', ')})` : ''}`
                        )
                        .join(' / ')
                    : '无显式下游跳转'}
                </span>
              </div>
            </section>

            {/* 4-Lane Business Sequence Diagram */}
            <section className="py-5">
              <h2 className={`text-sm font-bold ${inkPrimary}`}>核心业务交互时序图</h2>
              <p className={`mt-0.5 text-xs ${inkMuted}`}>
                按真实调用顺序还原「用户 → 前端页面 → 端侧能力/缓存 → 后端服务」四泳道协同流程。
              </p>
              <div className="mt-3">
                {activeModule.sequenceSteps.length > 0 ? (
                  <SwimlaneSequenceSvg steps={activeModule.sequenceSteps} isLight={isLight} />
                ) : (
                  <p className={`text-xs ${inkMuted}`}>暂无可绘制的跨层时序步骤。</p>
                )}
              </div>
            </section>

            {/* IPO Functional Detailed Design Table */}
            <section className="py-5">
              <h2 className={`text-sm font-bold ${inkPrimary}`}>
                功能详细设计表（IPO：输入 → 处理 → 后端交互 → 输出反馈）
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                      <th className="py-2 pr-3">子功能</th>
                      <th className="px-3 py-2">输入触发 (Input)</th>
                      <th className="px-3 py-2">处理逻辑 (Process)</th>
                      <th className="px-3 py-2">后端/缓存交互</th>
                      <th className="px-3 py-2">输出反馈 (Output)</th>
                      <th className="py-2 pl-3 text-right">代码依据</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${divideMinor}`}>
                    {activeModule.ipoSpecs.map((ipo) => (
                      <tr key={ipo.id}>
                        <td className={`py-2.5 pr-3 font-semibold ${inkPrimary}`}>{ipo.featureName}</td>
                        <td className={`px-3 py-2.5 ${inkSecondary}`}>{ipo.inputTrigger}</td>
                        <td className={`px-3 py-2.5 ${inkSecondary}`}>{ipo.processLogic}</td>
                        <td className={`px-3 py-2.5 font-mono text-[11px] ${inkAccent}`}>
                          {ipo.backendAction}
                        </td>
                        <td className={`px-3 py-2.5 ${inkSecondary}`}>{ipo.outputFeedback}</td>
                        <td className={`py-2.5 pl-3 text-right font-mono text-[10px] ${inkMuted}`}>
                          {ipo.evidenceRef}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Backend Reconstruction Design Suggestions */}
            <section className="pt-5">
              <h2 className={`text-sm font-bold ${inkPrimary}`}>配套后端重构设计建议</h2>
              <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <div className={`text-xs font-semibold ${inkPrimary}`}>需重建的服务能力</div>
                  <ul className={`mt-2 space-y-1.5 text-xs ${inkSecondary}`}>
                    {activeModule.backendDesign.requiredServices.map((svc, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{svc}</span>
                      </li>
                    ))}
                  </ul>
                  <div className={`mt-4 text-xs font-semibold ${inkPrimary}`}>容灾与兜底设计</div>
                  <p className={`mt-1 text-xs leading-relaxed ${inkSecondary}`}>
                    {activeModule.backendDesign.resilienceStrategy}
                  </p>
                </div>

                <div>
                  <div className={`text-xs font-semibold ${inkPrimary}`}>建议数据表与核心字段</div>
                  {activeModule.backendDesign.suggestedTables.length > 0 ? (
                    <div className={`mt-2 divide-y ${divideMinor}`}>
                      {activeModule.backendDesign.suggestedTables.map((tb) => (
                        <div key={tb.tableName} className="py-2 first:pt-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className={`font-mono text-xs font-semibold ${inkAccent}`}>
                              {tb.tableName}
                            </span>
                            <span className={`text-[11px] ${inkMuted}`}>{tb.purpose}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {tb.keyFields.map((kf) => (
                              <span
                                key={kf}
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${pillCls}`}
                              >
                                {kf}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className={`mt-2 text-xs ${inkMuted}`}>该模块无需独立持久化业务表。</p>
                  )}
                </div>
              </div>
            </section>
          </article>
        )}
      </div>
    </div>
  );
};
