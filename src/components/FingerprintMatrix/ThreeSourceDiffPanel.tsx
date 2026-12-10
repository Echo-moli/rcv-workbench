import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Database,
  FileText,
  Filter,
  GitCompareArrows,
  Minus,
  Radio,
  Search,
  Server,
  Workflow,
} from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { DiffStatus, ThreeSourceDiffItem } from '../../types/rcv';

const DIFF_META: Record<
  DiffStatus,
  {
    label: string;
    short: string;
    badgeCls: string;
  }
> = {
  consistent: {
    label: '三源一致',
    short: '一致',
    badgeCls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  code_only: {
    label: '代码多 · 未入文档',
    short: '代码多',
    badgeCls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  doc_only: {
    label: '文档多 · 无源码实现',
    short: '文档多',
    badgeCls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
};

export const ThreeSourceDiffPanel: React.FC = () => {
  const {
    dataset,
    simpleMode,
    selectedModuleId,
    selectedApiId,
    selectModule,
    selectApi,
    jumpToViewWithEntity,
  } = useWorkbench();

  const [statusFilter, setStatusFilter] = useState<DiffStatus | 'ALL'>('ALL');
  const [entityFilter, setEntityFilter] = useState<ThreeSourceDiffItem['entityType'] | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const res = { consistent: 0, code_only: 0, doc_only: 0 };
    dataset.threeSourceDiffs.forEach((d) => {
      res[d.status] = (res[d.status] ?? 0) + 1;
    });
    return res;
  }, [dataset.threeSourceDiffs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.threeSourceDiffs.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (entityFilter !== 'ALL' && item.entityType !== entityFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.detail} ${item.resolution}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dataset.threeSourceDiffs, statusFilter, entityFilter, query]);

  const handleRowClick = (item: ThreeSourceDiffItem) => {
    if (item.apiId) {
      selectApi(item.apiId);
    } else if (item.moduleId) {
      selectModule(item.moduleId);
    }
  };

  const renderEntityIcon = (type: ThreeSourceDiffItem['entityType']) => {
    switch (type) {
      case 'api':
        return <Server className="h-3.5 w-3.5 text-cyan-400" />;
      case 'storage':
        return <Database className="h-3.5 w-3.5 text-violet-400" />;
      case 'flow':
        return <Workflow className="h-3.5 w-3.5 text-rose-400" />;
      default:
        return <Code2 className="h-3.5 w-3.5 text-emerald-400" />;
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-4">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              {simpleMode ? '三源核对明细 · 源码 vs 论文 vs 端侧缓存' : '三源证据交叉比对表 (代码 AST vs 硕士论文 vs 端侧运行痕迹)'}
            </h2>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              {filtered.length} / {dataset.threeSourceDiffs.length} 条
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {simpleMode
              ? '打勾表示该来源里有记录 · 点击任意一行即可定位到对应代码或后端接口'
              : '识别遗留代码隐藏接口与论文幽灵特性，点击任意条目即可联动高亮模块与契约'}
          </p>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `全部 (${dataset.threeSourceDiffs.length})` },
              { id: 'consistent', label: `一致 (${counts.consistent})` },
              { id: 'code_only', label: `代码多 (${counts.code_only})` },
              { id: 'doc_only', label: `文档多 (${counts.doc_only})` },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-toolbar: Search + Entity Type */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={simpleMode ? '搜索接口、缓存或说明...' : '检索接口路径、Storage 键、差异裁决说明...'}
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-cyan-400/60"
          />
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <Filter className="h-3.5 w-3.5 text-slate-500" />
          {(['ALL', 'api', 'storage', 'flow'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setEntityFilter(t)}
              className={`rounded-lg border px-2 py-0.5 font-mono uppercase transition cursor-pointer ${
                entityFilter === t
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'ALL'
                ? '全部类型'
                : simpleMode
                  ? t === 'api'
                    ? '后端接口'
                    : t === 'storage'
                      ? '本地缓存'
                      : '业务流程'
                  : t}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800/90 text-[10px] uppercase tracking-wider text-slate-400">
              <th className="py-2 pl-3 pr-2 font-semibold">实体名称 / 类型</th>
              <th className="px-2 py-2 text-center font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Code2 className="h-3 w-3 text-cyan-400" /> 代码
                </span>
              </th>
              <th className="px-2 py-2 text-center font-semibold">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3 text-amber-400" /> 论文
                </span>
              </th>
              <th className="px-2 py-2 text-center font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Radio className="h-3 w-3 text-emerald-400" /> 痕迹
                </span>
              </th>
              <th className="px-2 py-2 font-semibold">比对状态</th>
              <th className="px-2 py-2 font-semibold">置信度</th>
              <th className="px-2 py-2 font-semibold">差异说明与工程裁决</th>
              <th className="py-2 pl-2 pr-3 text-right font-semibold">联动</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filtered.map((item) => {
              const meta = DIFF_META[item.status];
              const isLinked =
                (item.apiId && item.apiId === selectedApiId) ||
                (item.moduleId && item.moduleId === selectedModuleId);
              const confPct = Math.round(item.confidence * 100);

              return (
                <tr
                  key={item.id}
                  onClick={() => handleRowClick(item)}
                  className={`group cursor-pointer transition-colors ${
                    isLinked
                      ? 'bg-amber-500/10'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  {/* Entity Name */}
                  <td className="py-2.5 pl-3 pr-2">
                    <div className="flex items-center gap-2">
                      {renderEntityIcon(item.entityType)}
                      <div>
                        <div className="font-mono text-xs font-semibold text-slate-100">
                          {item.name}
                        </div>
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          {item.entityType} {item.moduleId ? `· ${item.moduleId}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Three Source Presence Checkmarks */}
                  {[item.inCode, item.inDoc, item.inTrace].map((present, idx) => (
                    <td key={idx} className="px-2 py-2.5 text-center">
                      {present ? (
                        <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-400" />
                      ) : (
                        <Minus className="mx-auto h-4 w-4 text-slate-600" />
                      )}
                    </td>
                  ))}

                  {/* Diff Status Badge */}
                  <td className="px-2 py-2.5">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeCls}`}
                    >
                      {meta.short}
                    </span>
                  </td>

                  {/* Confidence Bar */}
                  <td className="px-2 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            confPct >= 85
                              ? 'bg-emerald-400'
                              : confPct >= 65
                                ? 'bg-amber-400'
                                : 'bg-rose-400'
                          }`}
                          style={{ width: `${confPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-300">{confPct}%</span>
                    </div>
                  </td>

                  {/* Detail & Resolution */}
                  <td className="max-w-md px-2 py-2.5">
                    <div className="text-[11px] text-slate-200">{item.detail}</div>
                    <div className="mt-0.5 text-[10px] text-cyan-300/90">
                      裁决：{item.resolution}
                    </div>
                  </td>

                  {/* Quick Jump */}
                  <td className="py-2.5 pl-2 pr-3 text-right">
                    {item.apiId ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToViewWithEntity('contract', {
                            moduleId: item.moduleId ?? null,
                            apiId: item.apiId ?? null,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-200 transition hover:bg-amber-500/20 cursor-pointer"
                      >
                        契约
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    ) : item.moduleId ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToViewWithEntity('city', { moduleId: item.moduleId ?? null });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-medium text-cyan-200 transition hover:bg-cyan-500/20 cursor-pointer"
                      >
                        定位
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                  当前筛选条件下无匹配的三源差异记录。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
