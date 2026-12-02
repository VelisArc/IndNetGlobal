/**
 * Pure continuity/resilience scoring maths. All functions are deterministic and
 * bounded so executive dashboards show comparable numbers across tenants.
 */

export const CRITICALITY_LEVELS = ['critical', 'high', 'medium', 'low'] as const;
export type Criticality = (typeof CRITICALITY_LEVELS)[number];

export const RISK_BANDS = ['low', 'moderate', 'elevated', 'high', 'critical'] as const;
export type RiskBand = (typeof RISK_BANDS)[number];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Inherent risk = likelihood x impact on a 25-point scale. */
export function inherentRisk(likelihood: number, impact: number): number {
  return clamp(likelihood, 1, 5) * clamp(impact, 1, 5);
}

/** Residual risk discounts inherent risk by the effectiveness of controls. */
export function residualRisk(
  likelihood: number,
  impact: number,
  controlEffectiveness: number,
): number {
  const inherent = inherentRisk(likelihood, impact);
  const effectiveness = clamp(controlEffectiveness, 0, 100) / 100;
  return round(inherent * (1 - effectiveness * 0.8));
}

/** Map a 25-point score onto a named band. */
export function riskBand(score: number): RiskBand {
  if (score >= 18) return 'critical';
  if (score >= 13) return 'high';
  if (score >= 8) return 'elevated';
  if (score >= 4) return 'moderate';
  return 'low';
}

export interface RiskForMatrix {
  likelihood: number;
  impact: number;
  control_effectiveness: number;
  status?: string;
}

export interface RiskMatrix {
  bands: Record<RiskBand, number>;
  open: number;
  average_residual: number;
  highest: RiskBand;
}

export function buildRiskMatrix(risks: RiskForMatrix[]): RiskMatrix {
  const bands: Record<RiskBand, number> = {
    low: 0,
    moderate: 0,
    elevated: 0,
    high: 0,
    critical: 0,
  };
  let total = 0;
  let open = 0;
  for (const risk of risks) {
    const score = residualRisk(risk.likelihood, risk.impact, risk.control_effectiveness);
    bands[riskBand(score)] += 1;
    total += score;
    if (risk.status !== 'closed') open += 1;
  }
  let highest: RiskBand = 'low';
  for (const band of RISK_BANDS) {
    if (bands[band] > 0) highest = band;
  }
  return {
    bands,
    open,
    average_residual: risks.length ? round(total / risks.length) : 0,
    highest,
  };
}

export const CRITICALITY_WEIGHTS: Record<Criticality, number> = {
  critical: 1,
  high: 0.75,
  medium: 0.5,
  low: 0.25,
};

/**
 * Gap between a process tolerance and a plan's targets, expressed as a
 * 0-100 conformance score. Lower is riskier.
 */
export function planGapScore(input: {
  criticality: Criticality;
  process_rto_hours: number;
  process_rpo_hours: number;
  plan_rto_hours: number;
  plan_rpo_hours: number;
}): number {
  const rtoRatio =
    input.process_rto_hours > 0
      ? input.plan_rto_hours / input.process_rto_hours
      : input.plan_rto_hours > 0
        ? 2
        : 1;
  const rpoRatio =
    input.process_rpo_hours > 0
      ? input.plan_rpo_hours / input.process_rpo_hours
      : input.plan_rpo_hours > 0
        ? 2
        : 1;
  const weighted = 0.6 * clamp(rtoRatio, 0, 2) + 0.4 * clamp(rpoRatio, 0, 2);
  // A plan that meets both objectives scores 100 regardless of criticality.
  // The same overage hurts a critical process more than a low-criticality one.
  const excess = Math.max(0, weighted - 1);
  const severityFactor = 0.5 + CRITICALITY_WEIGHTS[input.criticality] / 2;
  return round(clamp(1 - excess * severityFactor, 0, 1) * 100);
}

/**
 * A drill passes when both measured recovery objectives stay within the plan
 * targets. The score degrades linearly up to twice the target.
 */
export function drillConformance(
  actualRto: number,
  actualRpo: number,
  targetRto: number,
  targetRpo: number,
): { passed: boolean; score: number } {
  const rtoRatio = targetRto > 0 ? actualRto / targetRto : actualRto > 0 ? 2 : 0;
  const rpoRatio = targetRpo > 0 ? actualRpo / targetRpo : actualRpo > 0 ? 2 : 0;
  const score = round(clamp(1 - (0.6 * (rtoRatio - 1) + 0.4 * (rpoRatio - 1)), 0, 1) * 100);
  return { passed: rtoRatio <= 1 && rpoRatio <= 1, score };
}

/** Overall resilience posture from coverage, risk and drill evidence. */
export function resilienceScore(input: {
  processes: number;
  criticalProcessesWithActivePlans: number;
  criticalProcesses: number;
  riskMatrix: RiskMatrix;
  drillsPassed: number;
  drillsTotal: number;
}): number {
  const coverage =
    input.criticalProcesses > 0
      ? input.criticalProcessesWithActivePlans / input.criticalProcesses
      : input.processes > 0
        ? 0.5
        : 0;
  const riskHealth = input.riskMatrix.average_residual
    ? clamp(1 - input.riskMatrix.average_residual / 25, 0, 1)
    : 0.5;
  const drillHealth = input.drillsTotal > 0 ? input.drillsPassed / input.drillsTotal : 0.25;
  return round((0.45 * coverage + 0.3 * riskHealth + 0.25 * drillHealth) * 100, 1);
}

/** Days until the next review; negative values are overdue. */
export function daysUntilReview(nextReviewAt: string | Date | null): number | null {
  if (!nextReviewAt) return null;
  const date = nextReviewAt instanceof Date ? nextReviewAt : new Date(nextReviewAt);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}
