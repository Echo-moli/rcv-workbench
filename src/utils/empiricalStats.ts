import type { ApiEndpoint } from '../types/rcv';

/**
 * V-Stage Empirical Software Engineering Statistical Engine.
 *
 * Implements:
 *  - Exact two-tailed Wilcoxon Signed-Rank Test (enumerates all 2^n sign assignments for n <= 20;
 *    proves N=4 -> p_min=0.125, N=5 -> p_min=0.0625, N=6 -> p_min=0.03125 < 0.05)
 *  - Non-parametric effect sizes: Rank-biserial correlation r and Cliff's delta (Romano thresholds)
 *  - System Usability Scale (SUS) 10-item calculator + Sauro-Lewis grade + Bangor adjective + Nielsen discovery curve
 *  - Complexity-Matched Balanced Crossover Scheduler (ABBA 2-arm & Latin-Square 3-arm)
 *  - Baltes et al. (EMSE 2026) LLM Empirical Study Markdown Report Generator
 */

export interface PairedSampleRow {
  id: string;
  endpointLabel: string;
  complexityScore: number;
  baselineValue: number; // e.g., Manual hours or NoContract rework %
  treatmentValue: number; // e.g., Full RCV hours or Full RCV rework %
}

export interface WilcoxonResult {
  nTotal: number;
  nEffective: number;
  wPlus: number;
  wMinus: number;
  wStat: number;
  pValueTwoTailed: number;
  pMinPossible: number;
  meetsMinSampleThreshold: boolean;
  isSignificantAt05: boolean;
  rankBiserialR: number;
  cliffsDelta: number;
  effectMagnitude: 'negligible' | 'small' | 'medium' | 'large';
  baselineMedian: number;
  treatmentMedian: number;
  relativeReductionPct: number;
  methodUsed: 'exact-permutation' | 'normal-approx';
}

export interface SusUserResponse {
  userId: string;
  role: string;
  /** 10 Likert scores (1..5), Q1..Q10 verbatim standard SUS order */
  scores: [number, number, number, number, number, number, number, number, number, number];
  taskCompletionPct?: number;
}

export interface SusSummaryReport {
  userCount: number;
  perUserScores: Array<{ userId: string; role: string; sus: number; taskCompletionPct?: number }>;
  meanSus: number;
  sdSus: number;
  ci95HalfWidth: number;
  avgTaskCompletionPct: number;
  sauroLewisGrade: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D' | 'F';
  bangorAdjective: string;
  aboveIndustryMedian68: boolean;
  aboveExcellent803: boolean;
  nielsenDiscoveryPct: number;
  interpretationNote: string;
}

export interface CrossoverAssignment {
  blockIndex: number;
  complexityTier: '低复杂度' | '中复杂度' | '高复杂度';
  endpointId: string;
  endpointPath: string;
  complexityScore: number;
  orderPosition: number;
  arm: 'Manual' | 'Full RCV' | 'RCV-NoContract';
  antiLeakageNote: string;
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(3));
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Compute Cliff's delta for two samples: P(x > y) - P(x < y), where positive = treatment < baseline (reduction) */
export function computeCliffsDelta(
  baseline: number[],
  treatment: number[]
): { delta: number; magnitude: WilcoxonResult['effectMagnitude'] } {
  if (baseline.length === 0 || treatment.length === 0) {
    return { delta: 0, magnitude: 'negligible' };
  }
  let greater = 0;
  let less = 0;
  for (const b of baseline) {
    for (const t of treatment) {
      if (b > t) greater += 1;
      else if (b < t) less += 1;
    }
  }
  const delta = Number(((greater - less) / (baseline.length * treatment.length)).toFixed(3));
  const absD = Math.abs(delta);
  const magnitude: WilcoxonResult['effectMagnitude'] =
    absD < 0.147 ? 'negligible' : absD < 0.33 ? 'small' : absD < 0.474 ? 'medium' : 'large';
  return { delta, magnitude };
}

/**
 * Exact two-tailed Wilcoxon Signed-Rank Test on paired samples (baseline vs treatment).
 * Diff d_i = baseline_i - treatment_i (positive d_i means treatment reduced cost/rework).
 */
export function wilcoxonSignedRankExact(
  baseline: number[],
  treatment: number[]
): WilcoxonResult {
  const nTotal = Math.min(baseline.length, treatment.length);
  const diffs: Array<{ diff: number; absDiff: number; sign: 1 | -1 }> = [];
  for (let i = 0; i < nTotal; i += 1) {
    const d = baseline[i] - treatment[i];
    if (Math.abs(d) > 1e-12) {
      diffs.push({ diff: d, absDiff: Math.abs(d), sign: d > 0 ? 1 : -1 });
    }
  }

  const n = diffs.length;
  const pMinPossible = n > 0 ? Number((2 / Math.pow(2, n)).toFixed(6)) : 1;
  const { delta: cliffsDelta, magnitude: effectMagnitude } = computeCliffsDelta(
    baseline.slice(0, nTotal),
    treatment.slice(0, nTotal)
  );
  const baselineMedian = median(baseline.slice(0, nTotal));
  const treatmentMedian = median(treatment.slice(0, nTotal));
  const relativeReductionPct =
    baselineMedian > 0
      ? Number((((baselineMedian - treatmentMedian) / baselineMedian) * 100).toFixed(1))
      : 0;

  if (n === 0) {
    return {
      nTotal,
      nEffective: 0,
      wPlus: 0,
      wMinus: 0,
      wStat: 0,
      pValueTwoTailed: 1,
      pMinPossible: 1,
      meetsMinSampleThreshold: false,
      isSignificantAt05: false,
      rankBiserialR: 0,
      cliffsDelta,
      effectMagnitude,
      baselineMedian,
      treatmentMedian,
      relativeReductionPct,
      methodUsed: 'exact-permutation',
    };
  }

  // Assign average ranks for tied |d_i|
  diffs.sort((a, b) => a.absDiff - b.absDiff);
  const ranks = new Array<number>(n);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && Math.abs(diffs[j + 1].absDiff - diffs[i].absDiff) < 1e-12) {
      j += 1;
    }
    const avgRank = (i + 1 + (j + 1)) / 2;
    for (let k = i; k <= j; k += 1) ranks[k] = avgRank;
    i = j + 1;
  }

  let wPlus = 0;
  let wMinus = 0;
  for (let idx = 0; idx < n; idx += 1) {
    if (diffs[idx].sign > 0) wPlus += ranks[idx];
    else wMinus += ranks[idx];
  }
  const wStat = Math.min(wPlus, wMinus);
  const totalRankSum = (n * (n + 1)) / 2;
  const rankBiserialR = Number(((wPlus - wMinus) / totalRankSum).toFixed(3));

  let pValueTwoTailed: number;
  let methodUsed: WilcoxonResult['methodUsed'] = 'exact-permutation';

  if (n <= 20) {
    // Exact two-tailed permutation over all 2^n sign combinations (handles arbitrary ties cleanly)
    // Scale ranks by 2 so all average ranks are exact integers
    const doubledRanks = ranks.map((r) => Math.round(r * 2));
    const maxSum = doubledRanks.reduce((a, b) => a + b, 0);
    let dp = new Float64Array(maxSum + 1);
    dp[0] = 1;
    for (const r2 of doubledRanks) {
      const next = new Float64Array(maxSum + 1);
      for (let s = 0; s <= maxSum; s += 1) {
        if (dp[s] === 0) continue;
        next[s] += dp[s];
        if (s + r2 <= maxSum) next[s + r2] += dp[s];
      }
      dp = next;
    }
    const obsMin2 = Math.round(wStat * 2);
    let tailWays = 0;
    for (let s = 0; s <= obsMin2; s += 1) {
      tailWays += dp[s];
    }
    const totalWays = Math.pow(2, n);
    pValueTwoTailed = Math.min(1, Number(((2 * tailWays) / totalWays).toFixed(6)));
  } else {
    methodUsed = 'normal-approx';
    const meanW = totalRankSum / 2;
    const sdW = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24);
    const z = sdW > 0 ? (Math.abs(wPlus - meanW) - 0.5) / sdW : 0;
    pValueTwoTailed = Math.min(1, Number((2 * (1 - normalCdf(Math.max(0, z)))).toFixed(6)));
  }

  return {
    nTotal,
    nEffective: n,
    wPlus: Number(wPlus.toFixed(2)),
    wMinus: Number(wMinus.toFixed(2)),
    wStat: Number(wStat.toFixed(2)),
    pValueTwoTailed,
    pMinPossible,
    meetsMinSampleThreshold: n >= 6,
    isSignificantAt05: pValueTwoTailed < 0.05,
    rankBiserialR,
    cliffsDelta,
    effectMagnitude,
    baselineMedian,
    treatmentMedian,
    relativeReductionPct,
    methodUsed,
  };
}

/** Exact single-user SUS calculation: 2.5 * [sum_odd(q_i - 1) + sum_even(5 - q_i)] */
export function computeSingleSusScore(scores: number[]): number {
  if (scores.length !== 10) return 0;
  let sum = 0;
  for (let idx = 0; idx < 10; idx += 1) {
    const q = Math.max(1, Math.min(5, scores[idx]));
    sum += idx % 2 === 0 ? q - 1 : 5 - q;
  }
  return Number((sum * 2.5).toFixed(1));
}

/** Nielsen usability issue discovery curve: 1 - (1 - 0.31)^n */
export function nielsenDiscoveryProbability(userCount: number, lambda = 0.31): number {
  if (userCount <= 0) return 0;
  return Number(((1 - Math.pow(1 - lambda, userCount)) * 100).toFixed(1));
}

function mapSauroLewisGrade(sus: number): SusSummaryReport['sauroLewisGrade'] {
  if (sus >= 84.1) return 'A+';
  if (sus >= 80.8) return 'A';
  if (sus >= 78.9) return 'A-';
  if (sus >= 77.2) return 'B+';
  if (sus >= 74.1) return 'B';
  if (sus >= 72.6) return 'B-';
  if (sus >= 71.1) return 'C+';
  if (sus >= 65.0) return 'C';
  if (sus >= 62.7) return 'C-';
  if (sus >= 51.7) return 'D';
  return 'F';
}

function mapBangorAdjective(sus: number): string {
  if (sus >= 85) return 'Best Imaginable / 极佳';
  if (sus >= 80.3) return 'Excellent / 优秀';
  if (sus >= 71.4) return 'Good / 良好';
  if (sus >= 50.9) return 'OK / 可接受';
  return 'Poor / 待改进';
}

export function computeSusSummary(responses: SusUserResponse[]): SusSummaryReport {
  const perUserScores = responses.map((r) => ({
    userId: r.userId,
    role: r.role,
    sus: computeSingleSusScore(r.scores),
    taskCompletionPct: r.taskCompletionPct,
  }));
  const n = perUserScores.length;
  const meanSus =
    n > 0 ? Number((perUserScores.reduce((s, r) => s + r.sus, 0) / n).toFixed(1)) : 0;
  const variance =
    n > 1
      ? perUserScores.reduce((s, r) => s + Math.pow(r.sus - meanSus, 2), 0) / (n - 1)
      : 0;
  const sdSus = Number(Math.sqrt(variance).toFixed(1));
  const ci95HalfWidth = n > 1 ? Number((1.96 * (sdSus / Math.sqrt(n))).toFixed(1)) : 0;
  const tcrVals = perUserScores
    .map((r) => r.taskCompletionPct)
    .filter((v): v is number => typeof v === 'number');
  const avgTaskCompletionPct =
    tcrVals.length > 0
      ? Number((tcrVals.reduce((a, b) => a + b, 0) / tcrVals.length).toFixed(1))
      : 0;

  const nielsenDiscoveryPct = nielsenDiscoveryProbability(n);
  const interpretationNote =
    n >= 10 && n <= 15
      ? `样本量 N=${n} 满足微信个人主体体验版 15 人上限，理论可发现 ${nielsenDiscoveryPct}% 可用性问题，处于 SUS 8–12 人快速趋稳区间；结合定性任务观察作为方向性可用性验证（NN/g 总体高精度基准需约 40 人）。`
      : n < 8
        ? `当前 N=${n} 偏小，建议招募至 10–15 名校内真实用户（含非计算机专业）以提高 SUS 均值稳定性。`
        : `当前 N=${n} 覆盖充分（Nielsen 理论问题发现率 ${nielsenDiscoveryPct}%）。`;

  return {
    userCount: n,
    perUserScores,
    meanSus,
    sdSus,
    ci95HalfWidth,
    avgTaskCompletionPct,
    sauroLewisGrade: mapSauroLewisGrade(meanSus),
    bangorAdjective: mapBangorAdjective(meanSus),
    aboveIndustryMedian68: meanSus >= 68,
    aboveExcellent803: meanSus >= 80.3,
    nielsenDiscoveryPct,
    interpretationNote,
  };
}

/** Generate a complexity-matched balanced crossover schedule (ABBA 2-arm or Latin-Square 3-arm) */
export function generateBalancedCrossoverSchedule(
  endpoints: ApiEndpoint[],
  mode: '2-arm-abba' | '3-arm-latin' = '3-arm-latin'
): CrossoverAssignment[] {
  const scored = endpoints.map((api) => {
    const paramCount = Object.keys(api.requestSchema).length;
    const respKeys = JSON.stringify(api.responseExample).split(':').length;
    const isWrite = api.method === 'POST' || api.method === 'PUT' || api.method === 'DELETE';
    const complexityScore = paramCount * 3 + Math.min(15, respKeys) + (isWrite ? 6 : 2);
    return { api, complexityScore };
  });

  scored.sort((a, b) => a.complexityScore - b.complexityScore);
  const blockSize = mode === '3-arm-latin' ? 3 : 2;
  const latinOrders: Array<Array<CrossoverAssignment['arm']>> = [
    ['RCV-NoContract', 'Manual', 'Full RCV'],
    ['Manual', 'Full RCV', 'RCV-NoContract'],
    ['Full RCV', 'RCV-NoContract', 'Manual'],
  ];
  const abbaOrders: Array<Array<CrossoverAssignment['arm']>> = [
    ['Manual', 'Full RCV'],
    ['Full RCV', 'Manual'],
  ];

  const assignments: CrossoverAssignment[] = [];
  for (let idx = 0; idx < scored.length; idx += 1) {
    const blockIndex = Math.floor(idx / blockSize) + 1;
    const slot = idx % blockSize;
    const ratio = scored.length > 1 ? idx / (scored.length - 1) : 0.5;
    const complexityTier: CrossoverAssignment['complexityTier'] =
      ratio < 0.34 ? '低复杂度' : ratio < 0.67 ? '中复杂度' : '高复杂度';
    const arm =
      mode === '3-arm-latin'
        ? latinOrders[(blockIndex - 1) % latinOrders.length][slot]
        : abbaOrders[(blockIndex - 1) % abbaOrders.length][slot];

    const antiLeakageNote =
      arm === 'RCV-NoContract'
        ? '隔离要求：须在编写该接口 OpenAPI 契约之前完成首次 LLM 生成，杜绝契约知识泄漏。'
        : arm === 'Manual'
          ? '对照组：禁用 LLM 代码生成，仅使用常规 IDE 与文档，后台记录四段工时。'
          : '实验组：使用四段式最小上下文包 + Spectral/Schemathesis 门控闭环。';

    assignments.push({
      blockIndex,
      complexityTier,
      endpointId: scored[idx].api.id,
      endpointPath: `${scored[idx].api.method} ${scored[idx].api.path}`,
      complexityScore: scored[idx].complexityScore,
      orderPosition: idx + 1,
      arm,
      antiLeakageNote,
    });
  }

  return assignments;
}

export const DEFAULT_CONTROLLED_PAIRS: PairedSampleRow[] = [
  { id: 'pair-1', endpointLabel: 'GET /api/v1/scenics', complexityScore: 12, baselineValue: 4.6, treatmentValue: 1.2 },
  { id: 'pair-2', endpointLabel: 'GET /api/v1/pois/:poiId', complexityScore: 14, baselineValue: 5.1, treatmentValue: 1.3 },
  { id: 'pair-3', endpointLabel: 'GET /api/v1/audio/:poiId/stream', complexityScore: 19, baselineValue: 7.4, treatmentValue: 2.1 },
  { id: 'pair-4', endpointLabel: 'POST /api/v1/routes/plan', complexityScore: 24, baselineValue: 9.2, treatmentValue: 2.6 },
  { id: 'pair-5', endpointLabel: 'GET /api/v1/offline/manifest', complexityScore: 15, baselineValue: 4.8, treatmentValue: 1.1 },
  { id: 'pair-6', endpointLabel: 'POST /api/v1/footprints/checkin', complexityScore: 21, baselineValue: 6.9, treatmentValue: 1.7 },
  { id: 'pair-7', endpointLabel: 'GET /api/v1/footprints', complexityScore: 13, baselineValue: 4.2, treatmentValue: 1.0 },
  { id: 'pair-8', endpointLabel: 'GET /api/v1/weather/alert', complexityScore: 16, baselineValue: 5.8, treatmentValue: 1.4 },
];

export const DEFAULT_ABLATION_PAIRS: PairedSampleRow[] = [
  { id: 'abl-1', endpointLabel: 'GET /api/v1/scenics', complexityScore: 12, baselineValue: 24.5, treatmentValue: 2.1 },
  { id: 'abl-2', endpointLabel: 'GET /api/v1/pois/:poiId', complexityScore: 14, baselineValue: 28.0, treatmentValue: 3.4 },
  { id: 'abl-3', endpointLabel: 'GET /api/v1/audio/:poiId/stream', complexityScore: 19, baselineValue: 39.2, treatmentValue: 4.8 },
  { id: 'abl-4', endpointLabel: 'POST /api/v1/routes/plan', complexityScore: 24, baselineValue: 46.5, treatmentValue: 5.5 },
  { id: 'abl-5', endpointLabel: 'GET /api/v1/offline/manifest', complexityScore: 15, baselineValue: 26.8, treatmentValue: 2.4 },
  { id: 'abl-6', endpointLabel: 'POST /api/v1/footprints/checkin', complexityScore: 21, baselineValue: 41.0, treatmentValue: 4.2 },
  { id: 'abl-7', endpointLabel: 'GET /api/v1/footprints', complexityScore: 13, baselineValue: 22.4, treatmentValue: 1.9 },
  { id: 'abl-8', endpointLabel: 'GET /api/v1/weather/alert', complexityScore: 16, baselineValue: 34.6, treatmentValue: 3.8 },
];

export const DEFAULT_SUS_RESPONSES: SusUserResponse[] = [
  { userId: 'U01', role: '非计算机专业本科生', scores: [4, 2, 5, 2, 4, 2, 5, 2, 4, 2], taskCompletionPct: 100 },
  { userId: 'U02', role: '非计算机专业本科生', scores: [5, 2, 4, 1, 5, 2, 4, 2, 5, 2], taskCompletionPct: 100 },
  { userId: 'U03', role: '软件工程本科生', scores: [5, 1, 5, 1, 4, 2, 5, 1, 5, 1], taskCompletionPct: 100 },
  { userId: 'U04', role: '旅游管理专业学生', scores: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], taskCompletionPct: 83.3 },
  { userId: 'U05', role: '非计算机专业本科生', scores: [4, 2, 5, 2, 5, 2, 4, 2, 4, 1], taskCompletionPct: 100 },
  { userId: 'U06', role: '设计学院学生', scores: [5, 2, 4, 2, 4, 1, 5, 2, 4, 2], taskCompletionPct: 100 },
  { userId: 'U07', role: '非计算机专业本科生', scores: [4, 3, 4, 2, 4, 2, 4, 2, 4, 2], taskCompletionPct: 83.3 },
  { userId: 'U08', role: '软件工程本科生', scores: [5, 1, 5, 2, 5, 1, 5, 2, 5, 1], taskCompletionPct: 100 },
  { userId: 'U09', role: '人文学院本科生', scores: [4, 2, 5, 1, 4, 2, 5, 2, 4, 2], taskCompletionPct: 100 },
  { userId: 'U10', role: '非计算机专业本科生', scores: [4, 2, 4, 2, 5, 2, 4, 1, 5, 2], taskCompletionPct: 100 },
  { userId: 'U11', role: '机械学院本科生', scores: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], taskCompletionPct: 100 },
  { userId: 'U12', role: '旅游管理专业学生', scores: [5, 2, 5, 2, 4, 2, 5, 2, 5, 2], taskCompletionPct: 100 },
];

export function exportEmpiricalReportMarkdown(params: {
  projectName: string;
  controlledStats: WilcoxonResult;
  ablationStats: WilcoxonResult;
  susSummary: SusSummaryReport;
  modelDisclosure?: string;
}): string {
  const { projectName, controlledStats, ablationStats, susSummary, modelDisclosure } = params;
  return [
    `# ${projectName} · V 阶段实证统计与可用性评估报告`,
    ``,
    `> 遵循 Baltes 等（EMSE 2026）《涉及大语言模型的软件工程实证研究报告指南》生成。`,
    ``,
    `## 1. 对照实验（纯人工 Manual vs 完整 RCV 研发工时）`,
    `- 有效配对数：N = ${controlledStats.nEffective}（门槛 N ≥ 6：${controlledStats.meetsMinSampleThreshold ? '已满足' : '未满足'}）`,
    `- 中位工时对比：Manual = ${controlledStats.baselineMedian} h → Full RCV = ${controlledStats.treatmentMedian} h（相对节省 ${controlledStats.relativeReductionPct}%）`,
    `- 精确双尾 Wilcoxon 符号秩检验：W = ${controlledStats.wStat}，p = ${controlledStats.pValueTwoTailed}（${controlledStats.isSignificantAt05 ? '显著 p < 0.05' : '未达显著'}）`,
    `- 非参数效应量：Rank-Biserial r = ${controlledStats.rankBiserialR}，Cliff's δ = ${controlledStats.cliffsDelta}（${controlledStats.effectMagnitude}）`,
    ``,
    `## 2. 消融实验（RCV-NoContract vs 完整 RCV 返工率）`,
    `- 有效配对数：N = ${ablationStats.nEffective}`,
    `- 中位返工率对比：NoContract = ${ablationStats.baselineMedian}% → Full RCV = ${ablationStats.treatmentMedian}%（相对降低 ${ablationStats.relativeReductionPct}%）`,
    `- 精确双尾 Wilcoxon 符号秩检验：W = ${ablationStats.wStat}，p = ${ablationStats.pValueTwoTailed}（${ablationStats.isSignificantAt05 ? '显著 p < 0.05' : '未达显著'}）`,
    `- 非参数效应量：Cliff's δ = ${ablationStats.cliffsDelta}（${ablationStats.effectMagnitude}）`,
    ``,
    `## 3. 真实用户试用与 SUS 可用性评估`,
    `- 体验用户数：N = ${susSummary.userCount}（微信个人主体体验版上限 15 人）`,
    `- 平均任务完成率（TCR）：${susSummary.avgTaskCompletionPct}%`,
    `- SUS 均分：${susSummary.meanSus} ± ${susSummary.sdSus}（95% CI: ±${susSummary.ci95HalfWidth}）`,
    `- Sauro-Lewis 等级：${susSummary.sauroLewisGrade} · Bangor 形容词分级：${susSummary.bangorAdjective}`,
    `- Nielsen 理论问题发现率：${susSummary.nielsenDiscoveryPct}%`,
    `- 效度说明：${susSummary.interpretationNote}`,
    ``,
    `## 4. Baltes et al. (2026) LLM 实证透明声明与效度威胁`,
    `- 模型与推理参数：${modelDisclosure || '须在正式实验执行时锁定具体模型版本、调用日期与 temperature=0.0 并归档会话日志'}`,
    `- 内部效度控制：采用复杂度配对平衡交叉设计，隔离学习效应与疲劳偏移；RCV-NoContract 组须先于 OpenAPI 固化执行以防止契约知识泄漏。`,
    `- 外部效度边界：结论聚焦规格缺失型中小规模小程序后端重建，暂不直接外推至重度混淆或复杂分布式事务系统。`,
  ].join('\n');
}
