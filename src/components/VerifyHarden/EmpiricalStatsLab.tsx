import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  Plus,
  Trash2,
  Users,
  Shuffle,
} from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import {
  DEFAULT_ABLATION_PAIRS,
  DEFAULT_CONTROLLED_PAIRS,
  DEFAULT_SUS_RESPONSES,
  computeSusSummary,
  exportEmpiricalReportMarkdown,
  generateBalancedCrossoverSchedule,
  wilcoxonSignedRankExact,
  type PairedSampleRow,
} from '../../utils/empiricalStats';

type LabSection = 'wilcoxon' | 'sus' | 'crossover';

export const EmpiricalStatsLab: React.FC = () => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  const [section, setSection] = useState<LabSection>('wilcoxon');
  const [controlledRows, setControlledRows] = useState<PairedSampleRow[]>(DEFAULT_CONTROLLED_PAIRS);
  const [ablationRows, setAblationRows] = useState<PairedSampleRow[]>(DEFAULT_ABLATION_PAIRS);
  const [crossoverMode, setCrossoverMode] = useState<'3-arm-latin' | '2-arm-abba'>('3-arm-latin');
  const [susUserCount, setSusUserCount] = useState<number>(DEFAULT_SUS_RESPONSES.length);

  const controlledStats = useMemo(
    () =>
      wilcoxonSignedRankExact(
        controlledRows.map((r) => r.baselineValue),
        controlledRows.map((r) => r.treatmentValue)
      ),
    [controlledRows]
  );

  const ablationStats = useMemo(
    () =>
      wilcoxonSignedRankExact(
        ablationRows.map((r) => r.baselineValue),
        ablationRows.map((r) => r.treatmentValue)
      ),
    [ablationRows]
  );

  const activeSusResponses = useMemo(
    () => DEFAULT_SUS_RESPONSES.slice(0, Math.max(1, Math.min(15, susUserCount))),
    [susUserCount]
  );
  const susSummary = useMemo(() => computeSusSummary(activeSusResponses), [activeSusResponses]);

  const crossoverSchedule = useMemo(
    () => generateBalancedCrossoverSchedule(dataset.apiEndpoints, crossoverMode),
    [dataset.apiEndpoints, crossoverMode]
  );

  const handleExportReport = () => {
    const md = exportEmpiricalReportMarkdown({
      projectName: dataset.metadata.miniProgramName || dataset.metadata.projectName,
      controlledStats,
      ablationStats,
      susSummary,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rcv-empirical-report-baltes2026.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateRowValue = (
    setter: React.Dispatch<React.SetStateAction<PairedSampleRow[]>>,
    id: string,
    field: 'baselineValue' | 'treatmentValue',
    raw: string
  ) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    setter((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: val } : r)));
  };

  return (
    <div
      className={`flex h-[calc(100vh-145px)] flex-col overflow-hidden rounded-2xl border ${
        isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
      }`}
    >
      {/* Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        <div
          className={`inline-flex items-center gap-1 rounded-lg p-1 ${
            isLight ? 'bg-slate-100' : 'bg-slate-800'
          }`}
        >
          {(
            [
              { id: 'wilcoxon', label: '精确 Wilcoxon & Cliff δ', icon: FlaskConical },
              { id: 'sus', label: 'SUS 可用性与 Nielsen', icon: Users },
              { id: 'crossover', label: '平衡交叉排程器', icon: Shuffle },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'keep-white bg-slate-700 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleExportReport}
          className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
        >
          <Download className="h-3.5 w-3.5" />
          导出 Baltes 2026 实证报告 (.md)
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-6">
        {section === 'wilcoxon' && (
          <div className="space-y-6">
            {/* Stat Cards Row */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Controlled Experiment Summary */}
              <div
                className={`rounded-xl border p-4 ${
                  isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    对照实验：Manual vs Full RCV（单接口工时 / 小时）
                  </h4>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                      controlledStats.isSignificantAt05
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    p = {controlledStats.pValueTwoTailed}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 font-mono text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">有效对 N</div>
                    <div className="font-bold">{controlledStats.nEffective}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">中位降幅</div>
                    <div className="font-bold text-blue-600">-{controlledStats.relativeReductionPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Cliff&apos;s δ</div>
                    <div className="font-bold text-emerald-600">
                      {controlledStats.cliffsDelta} ({controlledStats.effectMagnitude})
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">最小可能 p</div>
                    <div className="font-bold text-slate-600 dark:text-slate-300">
                      {controlledStats.pMinPossible}
                    </div>
                  </div>
                </div>
                {!controlledStats.meetsMinSampleThreshold && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      统计门槛预警：当前 N={controlledStats.nEffective} &lt; 6，最小可能双尾 p={controlledStats.pMinPossible} ≥ 0.05，数学上无法达到显著！
                    </span>
                  </div>
                )}
              </div>

              {/* Ablation Experiment Summary */}
              <div
                className={`rounded-xl border p-4 ${
                  isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    消融实验：RCV-NoContract vs Full RCV（返工率 / %）
                  </h4>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                      ablationStats.isSignificantAt05
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    p = {ablationStats.pValueTwoTailed}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 font-mono text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">有效对 N</div>
                    <div className="font-bold">{ablationStats.nEffective}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">返工降低</div>
                    <div className="font-bold text-blue-600">-{ablationStats.relativeReductionPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Cliff&apos;s δ</div>
                    <div className="font-bold text-emerald-600">
                      {ablationStats.cliffsDelta} ({ablationStats.effectMagnitude})
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Rank-Biserial r</div>
                    <div className="font-bold text-slate-600 dark:text-slate-300">
                      {ablationStats.rankBiserialR}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Editable Paired Data Tables */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {[
                {
                  title: '对照实验配对工时数据（可实时编辑或删减行验证 N=6 悬崖）',
                  rows: controlledRows,
                  setter: setControlledRows,
                  baseLabel: 'Manual (h)',
                  treatLabel: 'Full RCV (h)',
                },
                {
                  title: '消融实验配对返工率数据（可实时录入实测值）',
                  rows: ablationRows,
                  setter: setAblationRows,
                  baseLabel: 'NoContract (%)',
                  treatLabel: 'Full RCV (%)',
                },
              ].map((tbl) => (
                <div
                  key={tbl.title}
                  className={`rounded-xl border ${
                    isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{tbl.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        tbl.setter((prev) => [
                          ...prev,
                          {
                            id: `row-${Date.now()}`,
                            endpointLabel: `POST /api/v1/extra-${prev.length + 1}`,
                            complexityScore: 15,
                            baselineValue: 6.0,
                            treatmentValue: 1.5,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      <Plus className="h-3 w-3" /> 添加样本对
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className={isLight ? 'bg-slate-50 text-slate-500' : 'bg-slate-950 text-slate-400'}>
                        <tr>
                          <th className="px-3 py-1.5 font-medium">接口</th>
                          <th className="px-2 py-1.5 font-medium">{tbl.baseLabel}</th>
                          <th className="px-2 py-1.5 font-medium">{tbl.treatLabel}</th>
                          <th className="px-2 py-1.5" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tbl.rows.map((r) => (
                          <tr key={r.id}>
                            <td className="px-3 py-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                              {r.endpointLabel}
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.1"
                                value={r.baselineValue}
                                onChange={(e) =>
                                  updateRowValue(tbl.setter, r.id, 'baselineValue', e.target.value)
                                }
                                className={`w-20 rounded border px-2 py-0.5 font-mono text-xs ${
                                  isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-slate-950'
                                }`}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.1"
                                value={r.treatmentValue}
                                onChange={(e) =>
                                  updateRowValue(tbl.setter, r.id, 'treatmentValue', e.target.value)
                                }
                                className={`w-20 rounded border px-2 py-0.5 font-mono text-xs ${
                                  isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-slate-950'
                                }`}
                              />
                            </td>
                            <td className="px-2 py-1 text-right">
                              <button
                                type="button"
                                aria-label="删除此样本对"
                                onClick={() =>
                                  tbl.setter((prev) =>
                                    prev.length > 1 ? prev.filter((x) => x.id !== r.id) : prev
                                  )
                                }
                                className="text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'sus' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  体验版真实用户 SUS 可用性评估与 Nielsen 缺陷发现率模型
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  公式：SUS = 2.5 × [Σ奇数题(q−1) + Σ偶数题(5−q)] · 行业中位数 68 · 优秀门槛 80.3 · 微信个人主体上限 15 人
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">体验样本数 N：</span>
                <input
                  type="range"
                  min={3}
                  max={12}
                  value={susUserCount}
                  onChange={(e) => setSusUserCount(Number(e.target.value))}
                  className="accent-blue-600"
                />
                <strong className="font-mono text-blue-600">{susSummary.userCount} 人</strong>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className={`rounded-xl border p-4 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
                <div className="text-xs text-slate-500">SUS 均分 (±SD)</div>
                <div className="mt-1 font-mono text-2xl font-bold text-blue-600">
                  {susSummary.meanSus} <span className="text-xs text-slate-400">±{susSummary.sdSus}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">95% CI: ±{susSummary.ci95HalfWidth}</div>
              </div>
              <div className={`rounded-xl border p-4 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
                <div className="text-xs text-slate-500">Sauro-Lewis 等级</div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-600">
                  {susSummary.sauroLewisGrade}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{susSummary.bangorAdjective}</div>
              </div>
              <div className={`rounded-xl border p-4 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
                <div className="text-xs text-slate-500">平均任务完成率 (TCR)</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {susSummary.avgTaskCompletionPct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-500">覆盖 5–6 条核心导览任务</div>
              </div>
              <div className={`rounded-xl border p-4 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
                <div className="text-xs text-slate-500">Nielsen 缺陷发现率</div>
                <div className="mt-1 font-mono text-2xl font-bold text-amber-600">
                  {susSummary.nielsenDiscoveryPct}%
                </div>
                <div className="mt-1 text-[11px] text-slate-500">1 − (1 − 0.31)^{susSummary.userCount}</div>
              </div>
            </div>

            <div
              className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
                isLight ? 'border-blue-200 bg-blue-50/50 text-slate-700' : 'border-blue-500/30 bg-blue-950/20 text-slate-300'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{susSummary.interpretationNote}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {susSummary.perUserScores.map((u) => (
                <div
                  key={u.userId}
                  className={`rounded-lg border p-2.5 text-xs ${
                    isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/50'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold">{u.userId}</span>
                    <span className="font-bold text-blue-600">{u.sus} 分</span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500">{u.role}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'crossover' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  复杂度配对平衡交叉实验排程表（隔离学习效应 + 防止契约知识泄漏）
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  基于当前已加载项目的 {dataset.apiEndpoints.length} 个接口自动按复杂度分层并分配均衡执行顺序
                </p>
              </div>
              <div
                className={`inline-flex rounded-lg border p-0.5 text-xs ${
                  isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-700 bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setCrossoverMode('3-arm-latin')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    crossoverMode === '3-arm-latin'
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'keep-white bg-slate-700 text-white'
                      : 'text-slate-500'
                  }`}
                >
                  三处理拉丁方 (同步对照+消融)
                </button>
                <button
                  type="button"
                  onClick={() => setCrossoverMode('2-arm-abba')}
                  className={`rounded-md px-3 py-1 font-medium ${
                    crossoverMode === '2-arm-abba'
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'keep-white bg-slate-700 text-white'
                      : 'text-slate-500'
                  }`}
                >
                  ABBA 双臂交替
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className={isLight ? 'bg-slate-50 text-slate-500' : 'bg-slate-950 text-slate-400'}>
                  <tr>
                    <th className="px-3 py-2 font-medium">区组 / 序号</th>
                    <th className="px-3 py-2 font-medium">接口操作</th>
                    <th className="px-2 py-2 font-medium">复杂度分层</th>
                    <th className="px-2 py-2 font-medium">分配实验臂</th>
                    <th className="px-3 py-2 font-medium">防污染与执行纪律</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {crossoverSchedule.map((row) => (
                    <tr key={row.endpointId}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500">
                        B{row.blockIndex} · #{row.orderPosition}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-slate-800 dark:text-slate-200">
                        {row.endpointPath}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-[11px] text-slate-500">
                        {row.complexityTier} ({row.complexityScore})
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        <span
                          className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            row.arm === 'Full RCV'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              : row.arm === 'Manual'
                                ? 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {row.arm}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">{row.antiLeakageNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
