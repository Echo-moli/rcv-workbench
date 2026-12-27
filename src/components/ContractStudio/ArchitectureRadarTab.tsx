import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { isWebDataset } from '../../utils/platformArtifacts';

const SHORT_LABELS: Record<string, string> = {
  'arch-01': '鉴权与免备案上线',
  'arch-02': '契约测试可移植性',
  'arch-03': '数据检索与媒体分发',
  'arch-04': '防删与容灾可控性',
  'arch-05': '2026 年度成本 (TCO)',
};

export const ArchitectureRadarTab: React.FC = () => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const isWeb = isWebDataset(dataset);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const metrics = dataset.architectureComparison;
  const count = metrics.length || 5;
  const hasCloudRun = metrics.some((m) => typeof m.cloudRunScore === 'number');

  const cx = 250;
  const cy = 195;
  const maxR = 108;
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
    () => metrics.map((m, i) => {
      const p = getPoint(i, m.cloudbaseScore);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' '),
    [metrics]
  );

  const cloudRunPolygon = useMemo(
    () => metrics.map((m, i) => {
      const p = getPoint(i, m.cloudRunScore ?? Math.round((m.cloudbaseScore + m.selfHostedScore) / 2));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' '),
    [metrics]
  );

  const selfHostedPolygon = useMemo(
    () => metrics.map((m, i) => {
      const p = getPoint(i, m.selfHostedScore);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' '),
    [metrics]
  );

  const averages = useMemo(() => {
    if (metrics.length === 0) return { cb: 0, cr: 0, sh: 0 };
    const cb = metrics.reduce((s, m) => s + m.cloudbaseScore, 0) / metrics.length;
    const cr =
      metrics.reduce(
        (s, m) => s + (m.cloudRunScore ?? Math.round((m.cloudbaseScore + m.selfHostedScore) / 2)),
        0
      ) / metrics.length;
    const sh = metrics.reduce((s, m) => s + m.selfHostedScore, 0) / metrics.length;
    return { cb: Number(cb.toFixed(1)), cr: Number(cr.toFixed(1)), sh: Number(sh.toFixed(1)) };
  }, [metrics]);

  return (
    <div className="space-y-6">
      {/* Platform-Adaptive Deployment Policy Callout */}
      <div
        className={`flex flex-wrap items-start gap-3 rounded-xl border p-3.5 text-xs ${
          isLight
            ? 'border-amber-200 bg-amber-50/70 text-amber-900'
            : 'border-amber-500/30 bg-amber-950/30 text-amber-200'
        }`}
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div className="leading-relaxed">
          {isWeb ? (
            <>
              <strong>Web 全栈复活部署策略（{dataset.metadata.targetPlatform}）：</strong>
              当前项目为通用 Web 前端（非小程序专属）。推荐采用
              <strong>「标准 Docker 容器 + PostgreSQL 16 + Prism 契约代理」</strong>作为自建主路径，或将静态前端托管于 Cloudflare Workers Static Assets 并将 API 挂接至容器/Edge 网关，避免厂商专有 BaaS 锁定并全面支持 3-2-1 跨云备份。
            </>
          ) : (
            <>
              <strong>2026 小程序云平台实测合规提醒：</strong>
              CloudBase 自 2026-10-30 起新建环境取消独立文档型数据库并全面转向 PostgreSQL 模式；个人版（¥19.9–39.9/月）不含内置回档且到期停服隔离 15 天未续费将永久清除数据。推荐采用
              <strong>「标准 Docker 容器 + PostgreSQL/PostGIS」双路可部署架构</strong>：主路径部署于轻量应用服务器（约 ¥38–99/年），若域名 ICP 备案受阻可灰度切至微信云托管 <code className="font-mono">wx.cloud.callContainer</code> 内网免备案通道兜底。
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left: Crisp 3-Way 5-Axis SVG Radar */}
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
                    {SHORT_LABELS[m.id] ?? m.dimension.slice(0, 9)}
                  </text>
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 13}
                    textAnchor={anchor}
                    fill={isLight ? '#64748B' : '#94A3B8'}
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    自建 {m.selfHostedScore} · 云托管 {m.cloudRunScore ?? '-'} · CB {m.cloudbaseScore}
                  </text>
                </g>
              );
            })}

            <polygon
              points={cloudbasePolygon}
              fill="rgba(148, 163, 184, 0.16)"
              stroke="#94A3B8"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              strokeLinejoin="round"
            />
            {hasCloudRun && (
              <polygon
                points={cloudRunPolygon}
                fill="rgba(16, 185, 129, 0.14)"
                stroke="#10B981"
                strokeWidth={1.9}
                strokeLinejoin="round"
              />
            )}
            <polygon
              points={selfHostedPolygon}
              fill="rgba(37, 99, 235, 0.16)"
              stroke="#2563EB"
              strokeWidth={2.2}
              strokeLinejoin="round"
            />

            {metrics.map((m, i) => {
              const cbPt = getPoint(i, m.cloudbaseScore);
              const crPt = getPoint(i, m.cloudRunScore ?? 80);
              const shPt = getPoint(i, m.selfHostedScore);
              return (
                <g key={`pts-${m.id}`}>
                  <circle cx={cbPt.x} cy={cbPt.y} r={3} fill="#94A3B8" stroke={isLight ? '#FFF' : '#0F172A'} strokeWidth={1.3} />
                  {hasCloudRun && (
                    <circle cx={crPt.x} cy={crPt.y} r={3.5} fill="#10B981" stroke={isLight ? '#FFF' : '#0F172A'} strokeWidth={1.3} />
                  )}
                  <circle cx={shPt.x} cy={shPt.y} r={4} fill="#2563EB" stroke={isLight ? '#FFF' : '#0F172A'} strokeWidth={1.5} />
                </g>
              );
            })}
          </svg>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              {isWeb ? `轻量容器 + PostgreSQL (${averages.sh})` : `轻量自建 + PostGIS (${averages.sh})`}
            </span>
            {hasCloudRun && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                {isWeb ? `Edge / 容器托管 (${averages.cr})` : `微信云托管 (${averages.cr})`}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              {isWeb ? `传统 BaaS / 云函数 (${averages.cb})` : `CloudBase 2026 PG (${averages.cb})`}
            </span>
          </div>
        </div>

        {/* Right: Detailed 3-Way Hairline Score List */}
        <div className="lg:col-span-7">
          <div className="mb-4">
            <h4 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
              结论：轻量自建容器主路径综合领先（+{Number((averages.sh - averages.cb).toFixed(1))} vs CloudBase）
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              同一份 Fastify + PostGIS Docker 镜像同时兼容轻量服务器（低成本 + 全量 DR 控制）与微信云托管（内网免 ICP 备案兜底）。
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={`font-medium ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    {m.dimension}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    自建 <strong className="text-blue-600">{m.selfHostedScore}</strong>
                    {typeof m.cloudRunScore === 'number' && (
                      <>
                        {' '}· 云托管 <strong className="text-emerald-600">{m.cloudRunScore}</strong>
                      </>
                    )}
                    {' '}· CloudBase {m.cloudbaseScore}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{m.selfHostedDetail}</p>
                {m.cloudRunDetail && (
                  <p className="mt-0.5 text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                    云托管兜底：{m.cloudRunDetail}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
