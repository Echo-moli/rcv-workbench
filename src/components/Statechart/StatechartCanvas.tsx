import React, { useMemo } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { StatechartNode, StatechartTransition } from '../../types/rcv';
import { useWorkbench } from '../../store/WorkbenchContext';

interface StatechartCanvasProps {
  nodes: StatechartNode[];
  transitions: StatechartTransition[];
  selectedStateId: string | null;
  simStateId: string;
  lastTransitionId: string | null;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onSelectNode: (stateId: string) => void;
  onFireTransition: (transition: StatechartTransition) => void;
  floatingBar?: React.ReactNode;
}

const NODE_W = 144;
const NODE_H = 56;
const HALF_W = NODE_W / 2;
const HALF_H = NODE_H / 2;

const sx = (x: number) => 32 + x * 1.26;
const sy = (y: number) => 38 + y * 1.22;

/** Concise SVG pill labels so pills stay compact and never clip; full event stays in SVG <title> */
const CONCISE_EVENT_LABELS: Record<string, string> = {
  'TAP_MARKER / FENCE_ENTER': 'TAP_MARKER / FENCE',
  'BUNDLE_VERIFIED + NET_LOST': 'BUNDLE_OK + NET_LOST',
};

/** Custom per-transition curve offsets & label t-positions to prevent any overlap */
const EDGE_ROUTING_OVERRIDES: Record<
  string,
  { perpOffset?: number; labelT?: number; labelDy?: number; labelDx?: number }
> = {
  'tr-01': { perpOffset: 0, labelT: 0.5, labelDy: -16 },
  'tr-02': { perpOffset: 0, labelT: 0.5, labelDy: -16 },
  'tr-03': { perpOffset: -22, labelT: 0.5, labelDy: -12 },
  'tr-04': { perpOffset: 26, labelT: 0.44, labelDx: 16, labelDy: -8 },
  'tr-05': { perpOffset: 0, labelT: 0.34, labelDy: -4 },
  'tr-06': { perpOffset: -18, labelT: 0.5, labelDy: -10 },
  'tr-07': { perpOffset: -46, labelT: 0.5, labelDy: -10 },
  'tr-08': { perpOffset: -46, labelT: 0.5, labelDy: 12 },
  'tr-09': { perpOffset: 20, labelT: 0.48, labelDx: -12, labelDy: 2 },
  'tr-10': { perpOffset: 0, labelT: 0.46, labelDy: 0 },
  'tr-11': { perpOffset: 0, labelT: 0.5, labelDy: -18 },
  'tr-12': { perpOffset: 255, labelT: 0.5, labelDx: -12, labelDy: -4 },
  'tr-13': { perpOffset: 0, labelT: 0.5, labelDy: -18 },
  'tr-14': { perpOffset: -46, labelT: 0.66, labelDx: 18, labelDy: -8 },
};

const GROUP_STYLES: Record<
  StatechartNode['group'],
  { border: string; bg: string; badge: string; dot: string }
> = {
  discovery: {
    border: '#06B6D4',
    bg: 'rgba(6, 182, 212, 0.10)',
    badge: '#22D3EE',
    dot: '#06B6D4',
  },
  navigation: {
    border: '#10B981',
    bg: 'rgba(16, 185, 129, 0.10)',
    badge: '#34D399',
    dot: '#10B981',
  },
  audio: {
    border: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.10)',
    badge: '#FBBF24',
    dot: '#F59E0B',
  },
  offline: {
    border: '#F43F5E',
    bg: 'rgba(244, 63, 94, 0.10)',
    badge: '#FB7185',
    dot: '#F43F5E',
  },
  user: {
    border: '#8B5CF6',
    bg: 'rgba(139, 92, 246, 0.10)',
    badge: '#A78BFA',
    dot: '#8B5CF6',
  },
};

const REGIONS = [
  {
    id: 'lane-discovery',
    label: '01 · 导航主干与冷启动 (Discovery)',
    x: 34,
    y: 84,
    w: 444,
    h: 164,
    stroke: 'rgba(6, 182, 212, 0.25)',
    fill: 'rgba(6, 182, 212, 0.03)',
    text: '#22D3EE',
  },
  {
    id: 'lane-navigation',
    label: '02 · 路线与定位引擎 (Map & Route)',
    x: 506,
    y: 84,
    w: 554,
    h: 164,
    stroke: 'rgba(16, 185, 129, 0.25)',
    fill: 'rgba(16, 185, 129, 0.03)',
    text: '#34D399',
  },
  {
    id: 'lane-audio',
    label: '03 · 语音导览引擎 (POI & Audio Engine)',
    x: 506,
    y: 282,
    w: 774,
    h: 164,
    stroke: 'rgba(245, 158, 11, 0.25)',
    fill: 'rgba(245, 158, 11, 0.03)',
    text: '#FBBF24',
  },
  {
    id: 'lane-offline',
    label: '04 · 离线容灾与足迹兜底 (Offline DR & Sync)',
    x: 266,
    y: 478,
    w: 1014,
    h: 158,
    stroke: 'rgba(244, 63, 94, 0.24)',
    fill: 'rgba(244, 63, 94, 0.03)',
    text: '#FB7185',
  },
];

/** Clip line segment from center (cx,cy) toward (tx,ty) onto rectangle edge */
function clipToNodeBorder(cx: number, cy: number, tx: number, ty: number) {
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const padW = HALF_W + 4;
  const padH = HALF_H + 4;
  const scaleX = dx !== 0 ? Math.abs(padW / dx) : Infinity;
  const scaleY = dy !== 0 ? Math.abs(padH / dy) : Infinity;
  const t = Math.min(scaleX, scaleY);
  return { x: cx + dx * t, y: cy + dy * t };
}

/** Point on quadratic Bezier B(t) */
function quadPoint(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  t: number
) {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
  };
}

export const StatechartCanvas: React.FC<StatechartCanvasProps> = ({
  nodes,
  transitions,
  selectedStateId,
  simStateId,
  lastTransitionId,
  zoom,
  onZoomChange,
  onSelectNode,
  onFireTransition,
  floatingBar,
}) => {
  const { themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  const isSandboxLayout = useMemo(
    () => nodes.some((n) => n.id === 'st-init'),
    [nodes]
  );

  const nodeMap = useMemo(() => {
    const m = new Map<string, StatechartNode & { cx: number; cy: number }>();
    const placed: Array<{ cx: number; cy: number }> = [];

    nodes.forEach((n, idx) => {
      let cx = Number.isFinite(n.x) ? sx(n.x) : 145 + (idx % 4) * 280;
      let cy = Number.isFinite(n.y) ? sy(n.y) : 165 + Math.floor(idx / 4) * 185;

      // Clamp cleanly inside SVG viewBox (1310 x 658)
      cx = Math.max(HALF_W + 44, Math.min(1310 - HALF_W - 24, cx));
      cy = Math.max(HALF_H + 54, Math.min(658 - HALF_H - 24, cy));

      // Guard against accidental node overlap on custom synthesized graphs
      if (!isSandboxLayout) {
        let attempts = 0;
        while (
          attempts < 8 &&
          placed.some((p) => Math.abs(p.cx - cx) < NODE_W + 24 && Math.abs(p.cy - cy) < NODE_H + 20)
        ) {
          cx += 180;
          if (cx > 1310 - HALF_W - 24) {
            cx = 160;
            cy = Math.min(658 - HALF_H - 24, cy + 120);
          }
          attempts++;
        }
      }

      placed.push({ cx, cy });
      m.set(n.id, { ...n, cx, cy });
    });
    return m;
  }, [nodes, isSandboxLayout]);

  const initialEntryNode = useMemo(
    () =>
      nodeMap.get('st-init') ??
      Array.from(nodeMap.values()).find((n) => n.type === 'initial') ??
      Array.from(nodeMap.values())[0] ??
      null,
    [nodeMap]
  );

  const computedEdges = useMemo(() => {
    const edgeSet = new Set(transitions.map((t) => `${t.from}->${t.to}`));

    return transitions
      .map((tr) => {
        const from = nodeMap.get(tr.from);
        const to = nodeMap.get(tr.to);
        if (!from || !to) return null;

        const override = EDGE_ROUTING_OVERRIDES[tr.id];
        const hasReverse = edgeSet.has(`${tr.to}->${tr.from}`);
        const dx = to.cx - from.cx;
        const dy = to.cy - from.cy;
        const isMostlyHorizontal = Math.abs(dy) < 40;

        const perpOffset = override?.perpOffset ?? (hasReverse ? -38 : 0);
        const labelDy = override?.labelDy ?? (isMostlyHorizontal ? -16 : 0);
        const labelDx = override?.labelDx ?? 0;

        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;

        const ctrl = {
          x: (from.cx + to.cx) / 2 + nx * perpOffset,
          y: (from.cy + to.cy) / 2 + ny * perpOffset,
        };

        const start = clipToNodeBorder(from.cx, from.cy, ctrl.x, ctrl.y);
        const end = clipToNodeBorder(to.cx, to.cy, ctrl.x, ctrl.y);

        const pathD = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrl.x.toFixed(
          1
        )} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;

        const labelPos = quadPoint(start, ctrl, end, override?.labelT ?? 0.5);
        const lx = labelPos.x + labelDx;
        const ly = labelPos.y + labelDy;

        return { tr, pathD, lx, ly };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [transitions, nodeMap]);

  return (
    <div className="glass-panel relative flex h-full flex-col overflow-hidden rounded-2xl">
      {/* Compact Zoom Controls Floating Top-Right */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-slate-800/80 bg-slate-900/90 p-1 shadow-sm">
        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.75, +(zoom - 0.1).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          title="缩小"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="w-10 text-center font-mono text-[11px] text-slate-300">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(1.3, +(zoom + 0.1).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          title="放大"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(1)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          title="重置缩放"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Full-Height SVG Stage */}
      <div
        className={`relative flex-1 overflow-auto p-3 pb-16 transition-colors ${
          isLight ? 'bg-slate-50/70' : 'bg-[#0B1120]'
        }`}
      >
        <svg
          viewBox="0 0 1310 658"
          style={{ width: `${Math.round(zoom * 100)}%`, minWidth: '880px' }}
          className="mx-auto block h-auto select-none"
        >
          <defs>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={isLight ? '#64748B' : '#475569'} />
            </marker>
            <marker
              id="arrow-available"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={isLight ? '#0891B2' : '#22D3EE'} />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7.5"
              markerHeight="7.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={isLight ? '#D97706' : '#F59E0B'} />
            </marker>
            <marker
              id="arrow-offline"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={isLight ? '#E11D48' : '#FB7185'} />
            </marker>
            <filter id="glow-amber-svg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Visual Swimlane Regions (West Lake sandbox lanes vs clean custom project frame) */}
          {isSandboxLayout ? (
            REGIONS.map((region) => {
              const lightRegionText =
                region.id === 'lane-discovery'
                  ? '#0E7490'
                  : region.id === 'lane-navigation'
                    ? '#047857'
                    : region.id === 'lane-audio'
                      ? '#B45309'
                      : '#BE123C';
              const lightRegionFill =
                region.id === 'lane-discovery'
                  ? 'rgba(6, 182, 212, 0.055)'
                  : region.id === 'lane-navigation'
                    ? 'rgba(16, 185, 129, 0.055)'
                    : region.id === 'lane-audio'
                      ? 'rgba(245, 158, 11, 0.065)'
                      : 'rgba(244, 63, 94, 0.055)';
              const lightRegionStroke =
                region.id === 'lane-discovery'
                  ? 'rgba(8, 145, 178, 0.35)'
                  : region.id === 'lane-navigation'
                    ? 'rgba(5, 150, 105, 0.35)'
                    : region.id === 'lane-audio'
                      ? 'rgba(217, 119, 6, 0.38)'
                      : 'rgba(225, 29, 72, 0.35)';

              return (
                <g key={region.id}>
                  <rect
                    x={region.x}
                    y={region.y}
                    width={region.w}
                    height={region.h}
                    rx={16}
                    fill={isLight ? lightRegionFill : region.fill}
                    stroke={isLight ? lightRegionStroke : region.stroke}
                    strokeWidth={1.25}
                    strokeDasharray="6 4"
                  />
                  <text
                    x={region.x + 14}
                    y={region.y + 18}
                    fill={isLight ? lightRegionText : region.text}
                    fontSize={10.5}
                    fontWeight={600}
                    opacity={isLight ? 0.95 : 0.85}
                  >
                    {region.label}
                  </text>
                </g>
              );
            })
          ) : (
            <g>
              <rect
                x={28}
                y={34}
                width={1254}
                height={594}
                rx={18}
                fill={isLight ? 'rgba(6, 182, 212, 0.035)' : 'rgba(6, 182, 212, 0.025)'}
                stroke={isLight ? 'rgba(8, 145, 178, 0.28)' : 'rgba(6, 182, 212, 0.22)'}
                strokeWidth={1.25}
                strokeDasharray="6 4"
              />
              <text
                x={46}
                y={56}
                fill={isLight ? '#0E7490' : '#22D3EE'}
                fontSize={11}
                fontWeight={600}
              >
                自动推导交互状态拓扑（基于上传前端工程动态生成）
              </text>
            </g>
          )}

          {/* Initial State Entry Dot */}
          {initialEntryNode && (
            <g>
              <circle
                cx={initialEntryNode.cx - HALF_W - 22}
                cy={initialEntryNode.cy}
                r={5}
                fill={isLight ? '#0891B2' : '#06B6D4'}
              />
              <line
                x1={initialEntryNode.cx - HALF_W - 17}
                y1={initialEntryNode.cy}
                x2={initialEntryNode.cx - HALF_W - 4}
                y2={initialEntryNode.cy}
                stroke={isLight ? '#0891B2' : '#06B6D4'}
                strokeWidth={1.6}
                markerEnd="url(#arrow-available)"
              />
            </g>
          )}

          {/* Layer 2: Curved Transition Paths & Pulse Particles */}
          {computedEdges.map(({ tr, pathD }) => {
            const isLastFired = tr.id === lastTransitionId;
            const isAvailable = tr.from === simStateId;
            const isOffline = Boolean(tr.isOfflineFallback);

            const strokeColor = isLastFired
              ? isLight
                ? '#D97706'
                : '#F59E0B'
              : isAvailable
                ? isOffline
                  ? isLight
                    ? '#E11D48'
                    : '#FB7185'
                  : isLight
                    ? '#0891B2'
                    : '#22D3EE'
                : isOffline
                  ? isLight
                    ? 'rgba(225, 29, 72, 0.45)'
                    : 'rgba(251, 113, 133, 0.42)'
                  : isLight
                    ? 'rgba(100, 116, 139, 0.55)'
                    : 'rgba(100, 116, 139, 0.48)';

            const marker = isLastFired
              ? 'url(#arrow-active)'
              : isAvailable
                ? isOffline
                  ? 'url(#arrow-offline)'
                  : 'url(#arrow-available)'
                : isOffline
                  ? 'url(#arrow-offline)'
                  : 'url(#arrow-default)';

            return (
              <g key={`path-${tr.id}`}>
                <path
                  id={`edge-path-${tr.id}`}
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isLastFired ? 2.6 : isAvailable ? 2 : 1.4}
                  strokeDasharray={isOffline ? '5 4' : undefined}
                  markerEnd={marker}
                  className="transition-all duration-300"
                />

                {/* Animated pulse particle on last fired transition */}
                {isLastFired && (
                  <circle r="4.5" fill="#F59E0B" filter="url(#glow-amber-svg)">
                    <animateMotion dur="1.35s" repeatCount="indefinite" path={pathD} />
                  </circle>
                )}
              </g>
            );
          })}

          {/* Layer 3: State Nodes */}
          {nodes.map((node) => {
            const pos = nodeMap.get(node.id);
            const cx = pos?.cx ?? sx(node.x);
            const cy = pos?.cy ?? sy(node.y);
            const isSimCurrent = node.id === simStateId;
            const isSelected = node.id === selectedStateId;
            const style = GROUP_STYLES[node.group] ?? GROUP_STYLES.navigation;

            return (
              <g
                key={node.id}
                transform={`translate(${cx - HALF_W}, ${cy - HALF_H})`}
                onClick={() => onSelectNode(node.id)}
                className="cursor-pointer"
              >
                {/* Pulsing outer ring for active simulator state */}
                {isSimCurrent && (
                  <rect
                    x={-5}
                    y={-5}
                    width={NODE_W + 10}
                    height={NODE_H + 10}
                    rx={16}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    opacity={0.75}
                    filter="url(#glow-amber-svg)"
                  >
                    <animate
                      attributeName="opacity"
                      values="0.35;0.9;0.35"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                  </rect>
                )}

                {/* Node Card */}
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={12}
                  fill={
                    isLight
                      ? isSimCurrent
                        ? '#FFFBEB'
                        : '#FFFFFF'
                      : isSimCurrent
                        ? '#1A160D'
                        : '#0D1526'
                  }
                  stroke={
                    isSimCurrent
                      ? '#D97706'
                      : isSelected
                        ? isLight
                          ? '#0891B2'
                          : '#22D3EE'
                        : style.border
                  }
                  strokeWidth={isSimCurrent ? 2.2 : isSelected ? 2 : 1.3}
                  strokeOpacity={isSimCurrent || isSelected ? 1 : isLight ? 0.8 : 0.65}
                />

                {/* Top accent bar */}
                <rect
                  x={1}
                  y={1}
                  width={NODE_W - 2}
                  height={5}
                  rx={3}
                  fill={isSimCurrent ? '#F59E0B' : style.border}
                  opacity={isSimCurrent ? 0.95 : isLight ? 0.65 : 0.45}
                />

                {/* Composite state double-border hint */}
                {node.type === 'composite' && (
                  <rect
                    x={4}
                    y={9}
                    width={NODE_W - 8}
                    height={NODE_H - 13}
                    rx={8}
                    fill="none"
                    stroke={style.border}
                    strokeWidth={0.7}
                    strokeDasharray="3 2"
                    opacity={0.5}
                  />
                )}

                {/* Status dot + Chinese label */}
                <circle cx={14} cy={23} r={3.5} fill={isSimCurrent ? '#D97706' : style.dot} />
                <text
                  x={24}
                  y={26.5}
                  fill={
                    isLight
                      ? isSimCurrent
                        ? '#92400E'
                        : '#0F172A'
                      : isSimCurrent
                        ? '#FEF3C7'
                        : '#F1F5F9'
                  }
                  fontSize={11.5}
                  fontWeight={600}
                >
                  {node.label}
                </text>

                {/* English subtitle */}
                <text
                  x={14}
                  y={42}
                  fill={isLight ? '#475569' : '#94A3B8'}
                  fontSize={8.5}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.enLabel.length > 21 ? `${node.enLabel.slice(0, 20)}…` : node.enLabel}
                </text>

                {/* Live indicator pill */}
                {isSimCurrent && (
                  <g transform={`translate(${NODE_W - 38}, -8)`}>
                    <rect width={36} height={15} rx={7.5} fill="#F59E0B" />
                    <text
                      x={18}
                      y={10.5}
                      textAnchor="middle"
                      fontSize={8}
                      fontWeight={700}
                      fill="#070B14"
                    >
                      LIVE
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Layer 4: Event Trigger Pills (always rendered above state boxes) */}
          {computedEdges.map(({ tr, lx, ly }) => {
            const isLastFired = tr.id === lastTransitionId;
            const isAvailable = tr.from === simStateId;
            const isOffline = Boolean(tr.isOfflineFallback);

            const rawLabel = CONCISE_EVENT_LABELS[tr.event] ?? tr.event;
            const pillText = rawLabel.length > 20 ? `${rawLabel.slice(0, 19)}…` : rawLabel;
            const pillW = Math.max(66, pillText.length * 6.0 + (isAvailable ? 22 : 14));

            return (
              <g
                key={`pill-${tr.id}`}
                transform={`translate(${lx}, ${ly})`}
                onClick={() => {
                  if (isAvailable) onFireTransition(tr);
                }}
                className={isAvailable ? 'cursor-pointer' : 'cursor-default'}
              >
                <title>{`${tr.event}${tr.guard ? ` [${tr.guard}]` : ''}`}</title>
                <rect
                  x={-pillW / 2}
                  y={-10}
                  width={pillW}
                  height={20}
                  rx={10}
                  fill={
                    isLight
                      ? isLastFired
                        ? '#FEF3C7'
                        : isAvailable
                          ? isOffline
                            ? '#FFF1F2'
                            : '#ECFEFF'
                          : '#FFFFFF'
                      : isLastFired
                        ? '#2A1C07'
                        : isAvailable
                          ? '#0A2233'
                          : '#0B1220'
                  }
                  stroke={
                    isLastFired
                      ? '#D97706'
                      : isAvailable
                        ? isOffline
                          ? isLight
                            ? '#E11D48'
                            : '#FB7185'
                          : isLight
                            ? '#0891B2'
                            : '#22D3EE'
                        : isLight
                          ? '#CBD5E1'
                          : 'rgba(100, 116, 139, 0.42)'
                  }
                  strokeWidth={isLastFired || isAvailable ? 1.35 : 1}
                />
                <text
                  x={isAvailable ? 4 : 0}
                  y={3.2}
                  textAnchor="middle"
                  fontSize={8.8}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={isLastFired || isAvailable ? 600 : 500}
                  fill={
                    isLight
                      ? isLastFired
                        ? '#92400E'
                        : isAvailable
                          ? isOffline
                            ? '#BE123C'
                            : '#0E7490'
                          : '#334155'
                      : isLastFired
                        ? '#FDE68A'
                        : isAvailable
                          ? isOffline
                            ? '#FECDD3'
                            : '#A5F3FC'
                          : '#94A3B8'
                  }
                >
                  {pillText}
                </text>
                {isAvailable && (
                  <circle
                    cx={-pillW / 2 + 8}
                    cy={0}
                    r={2.8}
                    fill={
                      isOffline
                        ? isLight
                          ? '#E11D48'
                          : '#FB7185'
                        : isLight
                          ? '#0891B2'
                          : '#22D3EE'
                    }
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Floating Minimal Simulator Pill Bar at Bottom-Left */}
      {floatingBar && (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
          <div className="pointer-events-auto">{floatingBar}</div>
        </div>
      )}
    </div>
  );
};
