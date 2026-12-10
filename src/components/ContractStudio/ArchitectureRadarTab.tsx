import React, { useMemo, useState } from 'react';
import { useWorkbench } from '../../store/WorkbenchContext';

const SHORT_LABELS: Record<string, string> = {
  'arch-01': '鉴权与上线速度',
  'arch-02': '契约测试可移植性',
  'arch-03': '音频流与离线分发',
  'arch-04': '答辩离线与容灾可控',
  'arch-05': '学生级低成本运行',
};

export const ArchitectureRadarTab: React.FC = () => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const metrics = dataset.architectureComparison;
  const count = metrics.length || 5;

  const cx = 250;
  const cy = 195;
  const maxR = 110;
  const rings = [20, 40, 60, 80, 100];

  const getPoint = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (value / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const cloudbasePolygon = useMemo(
    () =>
      metrics
        .map((m, i) => {
          const p = getPoint(i, m.cloudbaseScore);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' '),
    [metrics]
  );

  const selfHostedPolygon = useMemo(
    () =>
      metrics
        .map((m, i) => {
          const p = getPoint(i, m.selfHostedScore);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' '),
    [metrics]
  );

  const averages = useMemo(() => {
    if (metrics.length === 0) return { cb: 0, sh: 0 };
    const cb = metrics.reduce((s, m) => s + m.cloudbaseScore, 0) / metrics.length;
    const sh = metrics.reduce((s, m) => s + m.selfHostedScore, 0) / metrics.length;
    return { cb: Number(cb.toFixed(1)), sh: Number(sh.toFixed(1)) };
  }, [metrics]);

  return (
    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
      {/* Left: Crisp 5-Axis SVG Radar */}
      <div className="flex flex-col items-center lg:col-span-5">
        <svg viewBox="0 0 500 390" className="h-auto w-full max-w-[460px]">
          {rings.map((ring) => {
            const pts = metrics
              .map((_, i) => {
                const p = getPoint(i, ring);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polygon
                key={ring}
                points={pts}
                fill="none"
                stroke={
                  isLight
                    ? ring === 100
                      ? '#CBD5E1'
                      : '#E2E8F0'
                    : ring === 100
                      ? '#475569'
                      : '#334155'
                }
                strokeWidth={1}
              />
            );
          })}

          {metrics.map((m, i) => {
            const edge = getPoint(i, 100);
            const labelPos = getPoint(i, 122);
            const isHovered = hoveredId === m.id;
            const anchor =
              Math.abs(labelPos.x - cx) < 16 ? 'middle' : labelPos.x > cx ? 'start' : 'end';
            return (
              <g
                key={m.id}
                onMouseEnter={() => setHoveredId(m.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer"
              >
                <line
                  x1={cx}
                  y1={cy}
                  x2={edge.x}
                  y2={edge.y}
                  stroke={isHovered ? '#2563EB' : isLight ? '#E2E8F0' : '#334155'}
                  strokeWidth={isHovered ? 1.5 : 1}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor={anchor}
                  fill={isLight ? '#0F172A' : '#E2E8F0'}
                  fontSize="11"
                  fontWeight={isHovered ? 600 : 500}
                >
                  {SHORT_LABELS[m.id] ?? m.dimension.slice(0, 8)}
                </text>
                <text
                  x={labelPos.x}
                  y={labelPos.y + 13}
                  textAnchor={anchor}
                  fill={isLight ? '#64748B' : '#94A3B8'}
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  云 {m.cloudbaseScore} · 自建 {m.selfHostedScore}
                </text>
              </g>
            );
          })}

          <polygon
            points={cloudbasePolygon}
            fill="rgba(148, 163, 184, 0.18)"
            stroke="#94A3B8"
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <polygon
            points={selfHostedPolygon}
            fill="rgba(37, 99, 235, 0.16)"
            stroke="#2563EB"
            strokeWidth={2.2}
            strokeLinejoin="round"
          />

          {metrics.map((m, i) => {
            const cbPt = getPoint(i, m.cloudbaseScore);
            const shPt = getPoint(i, m.selfHostedScore);
            return (
              <g key={`pts-${m.id}`}>
                <circle
                  cx={cbPt.x}
                  cy={cbPt.y}
                  r={3.5}
                  fill="#94A3B8"
                  stroke={isLight ? '#FFFFFF' : '#0F172A'}
                  strokeWidth={1.5}
                />
                <circle
                  cx={shPt.x}
                  cy={shPt.y}
                  r={4}
                  fill="#2563EB"
                  stroke={isLight ? '#FFFFFF' : '#0F172A'}
                  strokeWidth={1.5}
                />
              </g>
            );
          })}
        </svg>

        <div className="mt-2 flex items-center gap-6 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            轻量自建（均分 {averages.sh}）
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            微信云开发（均分 {averages.cb}）
          </span>
        </div>
      </div>

      {/* Right: Clean Hairline Score List */}
      <div className="lg:col-span-7">
        <div className="mb-4">
          <h4 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            结论：推荐采用轻量自建容器方案（领先 +{(averages.sh - averages.cb).toFixed(1)} 分）
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            轻量自建可一键离线运行答辩、支持可控灾备演练，且不绑定单一云账号；配合兼容适配层，旧前端零改动直接接入。
          </p>
        </div>

        <div className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800'}`}>
          {metrics.map((m) => (
            <div
              key={m.id}
              onMouseEnter={() => setHoveredId(m.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="py-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={`font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                  {m.dimension}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  自建 <strong className="text-blue-600">{m.selfHostedScore}</strong> · 云开发{' '}
                  {m.cloudbaseScore}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{m.selfHostedDetail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
