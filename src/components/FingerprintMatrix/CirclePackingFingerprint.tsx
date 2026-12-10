import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Fingerprint, GitCommitHorizontal, Palette } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { MiniProgramModule, ModuleCategory } from '../../types/rcv';
import { CATEGORY_COLORS } from '../SoftwareCity/cityLayout';

type PackColorMode = 'category' | 'confidence';

interface PackDatum {
  name: string;
  category?: ModuleCategory;
  module?: MiniProgramModule;
  value?: number;
  children?: PackDatum[];
}

function getConfidenceHex(conf: number): string {
  if (conf >= 0.9) return '#10B981';
  if (conf >= 0.78) return '#06B6D4';
  if (conf >= 0.6) return '#F59E0B';
  return '#F43F5E';
}

function shortModuleName(name: string): string {
  const parts = name.split('/');
  if (parts.length >= 2) {
    const file = parts[parts.length - 1].replace(/\.js$/, '');
    const parent = parts[parts.length - 2];
    return file === 'index' ? parent : file;
  }
  return name.replace(/\.js$/, '');
}

export const CirclePackingFingerprint: React.FC = () => {
  const { dataset, simpleMode, themeMode, selectedModuleId, selectModule } = useWorkbench();
  const isLight = themeMode === 'light';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 720, height: 500 });
  const [colorMode, setColorMode] = useState<PackColorMode>('category');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(320, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { groups, leaves, leafMap } = useMemo(() => {
    const grouped = new Map<ModuleCategory, MiniProgramModule[]>();
    dataset.modules.forEach((m) => {
      const arr = grouped.get(m.category) ?? [];
      arr.push(m);
      grouped.set(m.category, arr);
    });

    const rootData: PackDatum = {
      name: 'miniprogram',
      children: Array.from(grouped.entries()).map(([cat, mods]) => ({
        name: CATEGORY_COLORS[cat]?.label ?? cat,
        category: cat,
        children: mods.map((mod) => ({
          name: mod.name,
          category: mod.category,
          module: mod,
          value: Math.max(60, mod.loc),
        })),
      })),
    };

    const hierarchy = d3
      .hierarchy<PackDatum>(rootData)
      .sum((d) => d.value ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

    const diameter = Math.min(size.width, size.height) - 16;
    const packLayout = d3.pack<PackDatum>().size([diameter, diameter]).padding(10);
    const packedRoot = packLayout(hierarchy);

    const offsetX = (size.width - diameter) / 2;
    const offsetY = (size.height - diameter) / 2;

    const groupNodes = packedRoot
      .descendants()
      .filter((d) => d.depth === 1)
      .map((d) => ({
        ...d,
        cx: d.x + offsetX,
        cy: d.y + offsetY,
      }));

    const leafNodes = packedRoot
      .leaves()
      .filter((d) => Boolean(d.data.module))
      .map((d) => ({
        ...d,
        cx: d.x + offsetX,
        cy: d.y + offsetY,
        module: d.data.module as MiniProgramModule,
      }));

    const map = new Map<string, (typeof leafNodes)[number]>();
    leafNodes.forEach((n) => map.set(n.module.id, n));

    return { groups: groupNodes, leaves: leafNodes, leafMap: map };
  }, [dataset.modules, size.width, size.height]);

  // Active focus node for zero-hairball dynamic curved dependency arcs
  const focusId = hoveredId ?? selectedModuleId;
  const focusLeaf = focusId ? leafMap.get(focusId) ?? null : null;

  const activeArcs = useMemo(() => {
    if (!focusLeaf) return [];
    const arcs: Array<{
      id: string;
      direction: 'out' | 'in';
      path: string;
      targetName: string;
    }> = [];

    const buildCurve = (x1: number, y1: number, x2: number, y2: number, bend: number) => {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const curveOffset = Math.min(72, dist * 0.24) * bend;
      const cx = mx + nx * curveOffset;
      const cy = my + ny * curveOffset;
      return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
    };

    // Outgoing dependencies (focus -> dep)
    focusLeaf.module.dependencies.forEach((depId) => {
      const target = leafMap.get(depId);
      if (!target || target.module.id === focusLeaf.module.id) return;
      arcs.push({
        id: `out-${focusLeaf.module.id}-${depId}`,
        direction: 'out',
        path: buildCurve(focusLeaf.cx, focusLeaf.cy, target.cx, target.cy, 1),
        targetName: target.module.name,
      });
    });

    // Incoming dependents (other -> focus)
    leaves.forEach((other) => {
      if (other.module.id === focusLeaf.module.id) return;
      if (other.module.dependencies.includes(focusLeaf.module.id)) {
        arcs.push({
          id: `in-${other.module.id}-${focusLeaf.module.id}`,
          direction: 'in',
          path: buildCurve(other.cx, other.cy, focusLeaf.cx, focusLeaf.cy, -1),
          targetName: other.module.name,
        });
      }
    });

    return arcs;
  }, [focusLeaf, leafMap, leaves]);

  const connectedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!focusLeaf) return ids;
    ids.add(focusLeaf.module.id);
    focusLeaf.module.dependencies.forEach((d) => ids.add(d));
    leaves.forEach((l) => {
      if (l.module.dependencies.includes(focusLeaf.module.id)) {
        ids.add(l.module.id);
      }
    });
    return ids;
  }, [focusLeaf, leaves]);

  return (
    <div className="glass-panel flex h-full flex-col rounded-2xl p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              {simpleMode ? '项目全景气泡图 · 文件规模与依赖关系' : 'D3 Circle Packing · 代码指纹与按需依赖弧线'}
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {simpleMode
              ? '青色实线 = 它依赖的文件 · 琥珀虚线 = 依赖它的文件 · 点击气泡可在全工作台联动'
              : '气泡面积 = 代码行数 (LOC) · 悬停或选中节点仅点亮其直接依赖，彻底消除毛球视觉噪音'}
          </p>
        </div>

        {!simpleMode && (
          <div className="glass-card flex items-center gap-1 rounded-xl p-1 text-[11px]">
            <Palette className="ml-1 h-3 w-3 text-slate-400" />
            <button
              type="button"
              onClick={() => setColorMode('category')}
              className={`rounded-lg px-2 py-0.5 font-medium transition cursor-pointer ${
                colorMode === 'category'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              目录分区
            </button>
            <button
              type="button"
              onClick={() => setColorMode('confidence')}
              className={`rounded-lg px-2 py-0.5 font-medium transition cursor-pointer ${
                colorMode === 'confidence'
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              证据置信度
            </button>
          </div>
        )}
      </div>

      {/* Responsive SVG Canvas */}
      <div ref={containerRef} className="relative mt-2 min-h-[480px] flex-1">
        <svg width={size.width} height={size.height} className="block overflow-visible select-none">
          <defs>
            <filter id="fp-glow-cyan" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <marker
              id="arrow-out-cyan"
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={isLight ? '#0284C7' : '#22D3EE'} />
            </marker>
            <marker
              id="arrow-in-amber"
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={isLight ? '#D97706' : '#FBBF24'} />
            </marker>
          </defs>

          {/* Category Group Outer Enclosures */}
          {groups.map((g) => {
            const cat = g.data.category ?? 'pages';
            const hex = CATEGORY_COLORS[cat]?.hex ?? '#06B6D4';
            return (
              <g key={g.data.name}>
                <circle
                  cx={g.cx}
                  cy={g.cy}
                  r={g.r}
                  fill={isLight ? `${hex}12` : `${hex}0C`}
                  stroke={isLight ? `${hex}88` : `${hex}48`}
                  strokeWidth={1.35}
                  strokeDasharray="4 4"
                />
                <text
                  x={g.cx}
                  y={g.cy - g.r + 13}
                  textAnchor="middle"
                  fill={isLight ? '#0F172A' : hex}
                  fontSize={10}
                  fontWeight={700}
                  className="pointer-events-none font-mono opacity-85"
                >
                  {simpleMode ? (CATEGORY_COLORS[cat]?.label.split(' ')[1] ?? cat.toUpperCase()) : cat.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Module Leaf Bubbles */}
          {leaves.map((leaf) => {
            const mod = leaf.module;
            const isSelected = mod.id === selectedModuleId;
            const isHovered = mod.id === hoveredId;
            const isConnected = !focusLeaf || connectedIds.has(mod.id);
            const hex =
              simpleMode || colorMode === 'category'
                ? (CATEGORY_COLORS[mod.category]?.hex ?? '#06B6D4')
                : getConfidenceHex(mod.confidence);

            const label = shortModuleName(mod.name);
            const showLabel = leaf.r >= 18;
            const showLoc = leaf.r >= 26;

            return (
              <g
                key={mod.id}
                transform={`translate(${leaf.cx}, ${leaf.cy})`}
                onClick={() => selectModule(mod.id)}
                onMouseEnter={() => setHoveredId(mod.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer transition-opacity duration-200"
                style={{ opacity: isConnected ? 1 : isLight ? 0.34 : 0.28 }}
              >
                {isSelected && (
                  <circle
                    r={leaf.r + 4.5}
                    fill="none"
                    stroke={isLight ? '#D97706' : '#F59E0B'}
                    strokeWidth={2.2}
                    strokeDasharray="5 3"
                    filter={isLight ? undefined : 'url(#fp-glow-cyan)'}
                  />
                )}
                <circle
                  r={leaf.r}
                  fill={
                    isLight
                      ? isSelected
                        ? `${hex}42`
                        : isHovered
                          ? `${hex}36`
                          : `${hex}22`
                      : isSelected
                        ? `${hex}44`
                        : isHovered
                          ? `${hex}38`
                          : `${hex}22`
                  }
                  stroke={
                    isSelected
                      ? isLight
                        ? '#D97706'
                        : '#F59E0B'
                      : isHovered
                        ? isLight
                          ? '#0F172A'
                          : '#F8FAFC'
                        : hex
                  }
                  strokeWidth={isSelected ? 2.2 : isHovered ? 1.8 : 1.35}
                />
                {showLabel && (
                  <text
                    y={showLoc ? -3 : 3}
                    textAnchor="middle"
                    fill={isLight ? '#0F172A' : '#F1F5F9'}
                    fontSize={leaf.r >= 32 ? 10.5 : 9}
                    fontWeight={600}
                    className="pointer-events-none font-mono"
                  >
                    {label.length > 10 ? `${label.slice(0, 9)}…` : label}
                  </text>
                )}
                {showLoc && (
                  <text
                    y={11}
                    textAnchor="middle"
                    fill={isLight ? '#334155' : '#94A3B8'}
                    fontSize={8.5}
                    className="pointer-events-none font-mono"
                  >
                    {simpleMode ? `${mod.loc}行` : `${mod.loc}L`}
                  </text>
                )}
              </g>
            );
          })}

          {/* Dynamic Curved Glowing Dependency Arcs (Active Node Only) */}
          <g className="pointer-events-none">
            {activeArcs.map((arc) => (
              <path
                key={arc.id}
                d={arc.path}
                fill="none"
                stroke={
                  arc.direction === 'out'
                    ? isLight
                      ? '#0284C7'
                      : '#22D3EE'
                    : isLight
                      ? '#D97706'
                      : '#FBBF24'
                }
                strokeWidth={2.1}
                strokeOpacity={isLight ? 0.92 : 0.85}
                strokeDasharray={arc.direction === 'in' ? '5 3' : undefined}
                markerEnd={arc.direction === 'out' ? 'url(#arrow-out-cyan)' : 'url(#arrow-in-amber)'}
                filter={isLight ? undefined : 'url(#fp-glow-cyan)'}
              />
            ))}
          </g>
        </svg>

        {/* Active Node Telemetry Pill */}
        {focusLeaf && (
          <div className="glass-card pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="truncate font-mono font-semibold text-slate-100">{focusLeaf.module.name}</span>
              <span className="font-mono text-[10px] text-slate-400">
                {simpleMode ? `${focusLeaf.module.loc} 行代码` : `${focusLeaf.module.loc} LOC`} · 可信度{' '}
                {Math.round(focusLeaf.module.confidence * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px]">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <span className="h-0.5 w-3.5 bg-cyan-400" />
                依赖出边 ({activeArcs.filter((a) => a.direction === 'out').length})
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <span className="h-0.5 w-3.5 border-t border-dashed border-amber-400" />
                被依赖入边 ({activeArcs.filter((a) => a.direction === 'in').length})
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
