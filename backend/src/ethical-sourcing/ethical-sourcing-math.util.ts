import { ETHICS_FINDING_SEVERITIES, ETHICS_RISK_BANDS, EthicsFindingSeverity, EthicsRiskBand, EthicsScoreDimension } from './entities';

/** Deterministic, side-effect-free scoring maths for ethical sourcing. */

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const finite = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Weighted average of the supplied dimensions. Weights do not have to sum to
 * 1: they are normalised, so a partial assessment still produces a comparable
 * 0..100 score. Missing/invalid dimensions are ignored rather than guessed.
 */
export function weightedScore(dimensions: EthicsScoreDimension[]): number {
  if (!Array.isArray(dimensions) || dimensions.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const dimension of dimensions) {
    if (!dimension || typeof dimension !== 'object') continue;
    const weight = finite(dimension.weight, 0);
    if (weight <= 0) continue;
    const score = clamp(finite(dimension.score, 0), 0, 100);
    weightedSum += score * weight;
    totalWeight += weight;
  }
  if (totalWeight <= 0) return 0;
  return round2(clamp(weightedSum / totalWeight, 0, 100));
}

/** Risk bands are deliberately conservative: an unscored supplier is critical. */
export function riskBand(score: number): EthicsRiskBand {
  const s = finite(score, 0);
  if (s >= 80) return 'low';
  if (s >= 65) return 'moderate';
  if (s >= 50) return 'elevated';
  if (s >= 35) return 'high';
  return 'critical';
}

export const RISK_BAND_ORDER: Record<EthicsRiskBand, number> = {
  low: 0,
  moderate: 1,
  elevated: 2,
  high: 3,
  critical: 4,
};

/** True when `band` is at least as severe as `floor`. */
export function bandAtLeast(band: EthicsRiskBand, floor: EthicsRiskBand): boolean {
  return RISK_BAND_ORDER[band] >= RISK_BAND_ORDER[floor];
}

export const SEVERITY_PENALTY: Record<EthicsFindingSeverity, number> = {
  observation: 0,
  minor: 3,
  major: 10,
  critical: 25,
};

export function severityRank(severity: EthicsFindingSeverity): number {
  const index = ETHICS_FINDING_SEVERITIES.indexOf(severity);
  return index < 0 ? 0 : index;
}

/** Open findings reduce the score; waived and closed findings do not. */
export function adjustedScore(
  baseScore: number,
  findings: Array<{ severity: EthicsFindingSeverity; status: string }>,
): number {
  const open = findings.filter(
    (finding) =>
      finding &&
      finding.status !== 'closed' &&
      finding.status !== 'verified' &&
      finding.status !== 'waived',
  );
  const penalty = open.reduce(
    (total, finding) => total + (SEVERITY_PENALTY[finding.severity] ?? 0),
    0,
  );
  return round2(clamp(finite(baseScore, 0) - penalty, 0, 100));
}

/** Date-only comparison in UTC so a due date is never early by a timezone. */
export function isOverdue(dueDate: string | null | undefined, now = new Date()): boolean {
  if (!dueDate) return false;
  const due = new Date(`${String(dueDate).slice(0, 10)}T23:59:59.999Z`);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

export function coveragePercent(acknowledged: number, suppliers: number): number {
  const total = finite(suppliers, 0);
  if (total <= 0) return 0;
  return round2(clamp((finite(acknowledged, 0) / total) * 100, 0, 100));
}

export function riskCounts(
  bands: EthicsRiskBand[],
): Record<EthicsRiskBand, number> {
  const counts = { low: 0, moderate: 0, elevated: 0, high: 0, critical: 0 };
  for (const band of ETHICS_RISK_BANDS) {
    counts[band] = bands.filter((candidate) => candidate === band).length;
  }
  return counts;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
