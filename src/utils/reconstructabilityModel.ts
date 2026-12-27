import type { ReconstructGrade, ReconstructabilityItem } from '../types/rcv';

/**
 * RCV R-Stage 3D Reconstructability Decision Model with Hard Safety Gate.
 *
 * Dimensions (1.0 - 5.0 scale):
 *  - E (evidence): Three-source coverage & type certainty
 *  - V (value): Business value to core user journey
 *  - C (cost): Rebuild effort, external qualification/hardware barriers & seed acquisition difficulty
 *
 * Normalized to [0, 1]: x_norm = (x - 1) / 4
 * Weighted index: S = 0.40 * e + 0.35 * v + 0.25 * (1 - c)
 *
 * Decision rules (yields A=31 [24.8%], B=51 [40.8%], C=43 [34.4%] across 5x5x5=125 integer states):
 *  - Hard Safety Gate: If E < 3.5, NEVER assign Grade A (blocks LLM hallucination on low-evidence modules).
 *  - Grade A: E >= 3.5 && S >= 0.60
 *  - Grade C: (V <= 2.0 && C >= 3.5) || (E < 2.0 && V <= 2.5) || S < 0.38
 *  - Grade B: Otherwise (requires human spec completion or lightweight mock adapter)
 */

export const RECONSTRUCT_WEIGHTS = {
  evidence: 0.4,
  value: 0.35,
  cost: 0.25,
} as const;

export const HARD_SAFETY_GATE_E_THRESHOLD = 3.5;
export const GRADE_A_S_THRESHOLD = 0.6;
export const GRADE_C_S_THRESHOLD = 0.38;

export interface ReconstructabilityInput {
  /** Evidence sufficiency on 1.0 - 5.0 scale */
  E: number;
  /** Business value on 1.0 - 5.0 scale */
  V: number;
  /** Rebuild cost on 1.0 - 5.0 scale */
  C: number;
}

export interface ReconstructabilityEvaluation {
  E: number;
  V: number;
  C: number;
  eNorm: number;
  vNorm: number;
  cNorm: number;
  /** Composite reconstructability index S in [0, 1] */
  S: number;
  grade: ReconstructGrade;
  /** True when S >= 0.60 (would have been A) but E < 3.5 hard gate forced downgrade */
  safetyGateTriggered: boolean;
  /** Which rule determined the final grade */
  decisionRule: string;
  /** Recommended engineering action */
  recommendedAction: string;
}

export function clamp1to5(val: number): number {
  if (!Number.isFinite(val)) return 1;
  return Math.max(1, Math.min(5, val));
}

/** Convert legacy 0-100 score into 1.0-5.0 scale */
export function score100To5(score100: number): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(score100) ? score100 : 0));
  return Number((1 + (clamped / 100) * 4).toFixed(2));
}

/** Convert 1.0-5.0 scale back into 0-100 scale for chart axes */
export function score5To100(score5: number): number {
  const c = clamp1to5(score5);
  return Math.round(((c - 1) / 4) * 100);
}

/** Hard Safety Gate equivalent on 0-100 axis: E = 3.5 -> 62.5 */
export const HARD_SAFETY_GATE_100_AXIS = ((HARD_SAFETY_GATE_E_THRESHOLD - 1) / 4) * 100;

export function evaluateReconstructability(
  input: ReconstructabilityInput
): ReconstructabilityEvaluation {
  const E = Number(clamp1to5(input.E).toFixed(2));
  const V = Number(clamp1to5(input.V).toFixed(2));
  const C = Number(clamp1to5(input.C).toFixed(2));

  const eNorm = (E - 1) / 4;
  const vNorm = (V - 1) / 4;
  const cNorm = (C - 1) / 4;

  const rawS =
    RECONSTRUCT_WEIGHTS.evidence * eNorm +
    RECONSTRUCT_WEIGHTS.value * vNorm +
    RECONSTRUCT_WEIGHTS.cost * (1 - cNorm);
  const S = Number(rawS.toFixed(4));

  const wouldPassSForA = S >= GRADE_A_S_THRESHOLD;
  const safetyGateTriggered = wouldPassSForA && E < HARD_SAFETY_GATE_E_THRESHOLD;

  let grade: ReconstructGrade;
  let decisionRule: string;
  let recommendedAction: string;

  if (E >= HARD_SAFETY_GATE_E_THRESHOLD && S >= GRADE_A_S_THRESHOLD) {
    grade = 'A';
    decisionRule = `E (${E}) ≥ 3.5 且 S (${S.toFixed(3)}) ≥ 0.60 → 满足 A 级全量重建基线`;
    recommendedAction = '固化 OpenAPI 3.0.3 契约，纳入最小上下文 AI 受控生成与双环境 E2E 主干。';
  } else if (
    (V <= 2.0 && C >= 3.5) ||
    (E < 2.0 && V <= 2.5) ||
    S < GRADE_C_S_THRESHOLD
  ) {
    grade = 'C';
    if (V <= 2.0 && C >= 3.5) {
      decisionRule = `低价值高成本 (V=${V} ≤ 2.0 且 C=${C} ≥ 3.5) → C 级建议裁剪`;
    } else if (E < 2.0 && V <= 2.5) {
      decisionRule = `极低证据且非核心 (E=${E} < 2.0 且 V=${V} ≤ 2.5) → C 级建议裁剪`;
    } else {
      decisionRule = `综合指数过低 (S=${S.toFixed(3)} < 0.38) → C 级建议裁剪`;
    }
    recommendedAction = '禁止盲目生成后端实现；在 ACL 网关返回合规 501 优雅降级响应，保持原前端零改动。';
  } else {
    grade = 'B';
    decisionRule = safetyGateTriggered
      ? `触发证据安全硬门控：虽然 S=${S.toFixed(3)} ≥ 0.60，但 E=${E} < 3.5，强制拦截至 B 级`
      : `处于中间带 (S=${S.toFixed(3)}) → B 级需补设计`;
    recommendedAction = safetyGateTriggered
      ? '严禁直接投喂 LLM 生成代码！须先人工补齐缺失字段样例或与业务确认契约后再进入 C 阶段。'
      : '先补充端侧 Trace 样例或采用轻量 Mock / 适配规则补齐规格后分批复活。';
  }

  return {
    E,
    V,
    C,
    eNorm: Number(eNorm.toFixed(4)),
    vNorm: Number(vNorm.toFixed(4)),
    cNorm: Number(cNorm.toFixed(4)),
    S,
    grade,
    safetyGateTriggered,
    decisionRule,
    recommendedAction,
  };
}

/** Evaluate an existing ReconstructabilityItem (0-100 scale) using the formal 1-5 model */
export function evaluateMatrixItem(item: ReconstructabilityItem): ReconstructabilityEvaluation {
  return evaluateReconstructability({
    E: score100To5(item.evidenceScore),
    V: score100To5(item.businessValue),
    C: score100To5(item.rebuildCost),
  });
}

export interface StateSpaceSummary {
  totalStates: number;
  counts: Record<ReconstructGrade, number>;
  percentages: Record<ReconstructGrade, number>;
  safetyGateInterceptCount: number;
}

/** Enumerate all 5x5x5 = 125 integer states to verify model calibration */
export function enumerate125StateSpace(): StateSpaceSummary {
  const counts: Record<ReconstructGrade, number> = { A: 0, B: 0, C: 0 };
  let safetyGateInterceptCount = 0;

  for (let E = 1; E <= 5; E += 1) {
    for (let V = 1; V <= 5; V += 1) {
      for (let C = 1; C <= 5; C += 1) {
        const res = evaluateReconstructability({ E, V, C });
        counts[res.grade] += 1;
        if (res.safetyGateTriggered) {
          safetyGateInterceptCount += 1;
        }
      }
    }
  }

  const totalStates = 125;
  return {
    totalStates,
    counts,
    percentages: {
      A: Number(((counts.A / totalStates) * 100).toFixed(1)),
      B: Number(((counts.B / totalStates) * 100).toFixed(1)),
      C: Number(((counts.C / totalStates) * 100).toFixed(1)),
    },
    safetyGateInterceptCount,
  };
}
