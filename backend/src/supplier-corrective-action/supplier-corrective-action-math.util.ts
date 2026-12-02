/**
 * Pure arithmetic for supplier corrective action requests (SCAR / 8D) and the
 * surrounding supplier-quality bookkeeping: PPM defect rates, OTIF, containment
 * effectiveness, SCAR cycle times, SLA compliance, quality-agreement renewal
 * windows, scorecard grading and overdue flags.
 *
 * No Nest or TypeORM imports live here, so every rule is exhaustively testable
 * without a database or a request context.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** PPM at which the quality component of a scorecard falls to zero. */
export const PPM_ZERO_SCORE = 2_500;

/** Scorecard component weights; quality dominates because it is the cost driver. */
export const SCORECARD_WEIGHTS = {
  quality: 0.45,
  delivery: 0.25,
  responsiveness: 0.15,
  agreement: 0.15,
} as const;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Accepts ISO dates, date-only strings, timestamps and Date objects. */
function toTime(value: unknown): number {
  if (value === null || value === undefined || value === '') return Number.NaN;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value !== 'string') return Number.NaN;
  return new Date(value).getTime();
}

/** Defects per million received pieces. A zero receipt base reports 0, not NaN. */
export function ppm(defective: number, received: number): number {
  const bad = Math.max(0, Math.trunc(Number(defective) || 0));
  const good = Math.max(0, Number(received) || 0);
  if (good <= 0) return 0;
  return round2((bad / good) * 1_000_000);
}

/** On-time-in-full delivery percentage for a period. */
export function otifPct(onTimeInFullUnits: number, totalUnits: number): number {
  const onTime = Math.max(0, Number(onTimeInFullUnits) || 0);
  const total = Math.max(0, Number(totalUnits) || 0);
  if (total <= 0) return 0;
  return round2((onTime / total) * 100);
}

/**
 * Containment effectiveness: the share of the original defect population that
 * screening removed. Escapes to [0, 100] so a reused containment record with a
 * growing defect count cannot report a negative saving.
 */
export function containmentEffectiveness(
  defectiveAfter: number,
  defectiveBefore: number,
): number {
  const after = Math.max(0, Number(defectiveAfter) || 0);
  const before = Math.max(0, Number(defectiveBefore) || 0);
  if (before <= 0) return 0;
  return round2(Math.min(100, Math.max(0, ((before - after) / before) * 100)));
}

/** Share of the affected quantity physically screened by the containment. */
export function containmentCoveragePct(
  sortedQty: number,
  quantityAffected: number,
): number {
  const sorted = Math.max(0, Number(sortedQty) || 0);
  const affected = Math.max(0, Number(quantityAffected) || 0);
  if (affected <= 0) return 0;
  return round2(Math.min(100, (sorted / affected) * 100));
}

/** Calendar days from SCAR issue to closure; a reversed window reports 0. */
export function scarCycleTimeDays(
  issuedAt: string | Date | null | undefined,
  closedAt: string | Date | null | undefined,
): number {
  const start = toTime(issuedAt);
  const end = toTime(closedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

/** Hours from SCAR issue to the supplier response; a reversed window reports 0. */
export function responseTimeHours(
  issuedAt: string | Date | null | undefined,
  respondedAt: string | Date | null | undefined,
): number {
  const start = toTime(issuedAt);
  const end = toTime(respondedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return round2(Math.max(0, (end - start) / HOUR_MS));
}

/**
 * Percentage of a supplier's responses that landed inside the SLA window.
 * An empty sample set reports 0 (nothing has been measured) and a
 * non-positive SLA window is treated as unbounded, so every sample complies.
 */
export function slaCompliancePct(
  responseTimesHours: readonly number[],
  slaHours: number,
): number {
  const samples = Array.isArray(responseTimesHours) ? responseTimesHours : [];
  const usable = samples
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0);
  if (usable.length === 0) return 0;
  const sla = Number(slaHours);
  const limit = Number.isFinite(sla) && sla > 0 ? sla : Number.POSITIVE_INFINITY;
  const compliant = usable.filter((value) => value <= limit).length;
  return round2((compliant / usable.length) * 100);
}

/** Calendar days until a quality agreement expires; negative once it lapses. */
export function qualityAgreementExpiryDays(
  expiryDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): number {
  const expiry = toTime(expiryDate);
  const now = toTime(asOf);
  if (!Number.isFinite(expiry) || !Number.isFinite(now)) return 0;
  return Math.round((expiry - now) / DAY_MS);
}

export interface RenewalWindow {
  days_remaining: number;
  expired: boolean;
  expiring: boolean;
  renewal_reminder: boolean;
}

/**
 * Where an agreement sits relative to its renewal notice window. `expiring`
 * covers the notice window itself (day 0 = the last day it is still valid);
 * anything past expiry is `expired` and never also `expiring`.
 */
export function renewalWindow(
  expiryDate: string | Date | null | undefined,
  noticeDays: number,
  asOf: string | Date = new Date(),
): RenewalWindow {
  // An agreement without an expiry date has no renewal horizon, so it must not
  // be reported as expiring just because the day count is zero.
  if (!expiryDate) {
    return {
      days_remaining: 0,
      expired: false,
      expiring: false,
      renewal_reminder: false,
    };
  }
  const days = qualityAgreementExpiryDays(expiryDate, asOf);
  if (!Number.isFinite(days)) {
    return {
      days_remaining: 0,
      expired: false,
      expiring: false,
      renewal_reminder: false,
    };
  }
  const notice = Math.max(0, Math.trunc(Number(noticeDays) || 0));
  const expired = days < 0;
  const expiring = !expired && days <= notice;
  return {
    days_remaining: days,
    expired,
    expiring,
    renewal_reminder: expiring,
  };
}

/** Supplier response deadline implied by an issue date and the agreed SLA. */
export function responseDueDate(
  issuedAt: string | Date | null | undefined,
  responseDueDays: number,
): string {
  const start = toTime(issuedAt);
  if (!Number.isFinite(start)) return '';
  const days = Math.max(1, Math.trunc(Number(responseDueDays) || 1));
  return new Date(start + days * DAY_MS).toISOString().slice(0, 10);
}

export type ScorecardGrade = 'A' | 'B' | 'C' | 'D' | 'F';

/** Letter grade for a 0-100 composite; anything unmeasurable is an F. */
export function scorecardGrade(compositeScore: number): ScorecardGrade {
  const score = Number(compositeScore);
  if (!Number.isFinite(score)) return 'F';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/** 0-100 quality sub-score: 100 PPM scores full marks, 2500 PPM scores none. */
export function ppmScore(ppmValue: number): number {
  const value = Math.max(0, Number(ppmValue) || 0);
  return round2(Math.min(100, Math.max(0, 100 - value / (PPM_ZERO_SCORE / 100))));
}

export interface ScorecardInput {
  ppm: number;
  otif_pct: number;
  sla_compliance_pct: number;
  agreement_compliance_pct: number;
}

/**
 * Weighted composite of the four scorecard components. Quality carries the
 * largest weight, then delivery, then responsiveness and contractual
 * compliance. Every component is clamped to [0, 100] so a malformed input
 * cannot push the composite out of the grading range.
 */
export function scorecardComposite(input: ScorecardInput): number {
  const clamp = (value: number) =>
    Math.min(100, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0));
  const composite =
    ppmScore(input?.ppm ?? 0) * SCORECARD_WEIGHTS.quality +
    clamp(input?.otif_pct) * SCORECARD_WEIGHTS.delivery +
    clamp(input?.sla_compliance_pct) * SCORECARD_WEIGHTS.responsiveness +
    clamp(input?.agreement_compliance_pct) * SCORECARD_WEIGHTS.agreement;
  return round2(composite);
}

export type ScorecardTrend = 'improving' | 'stable' | 'declining';

/**
 * Direction of a supplier's composite between two scorecards. Movements inside
 * `tolerance` points are reported as stable so a single good month does not
 * read as a trend.
 */
export function scorecardTrend(
  previousScore: number,
  currentScore: number,
  tolerance = 2,
): ScorecardTrend {
  const previous = Number(previousScore);
  const current = Number(currentScore);
  if (!Number.isFinite(previous) || !Number.isFinite(current)) return 'stable';
  const delta = current - previous;
  const band = Math.max(0, Number(tolerance) || 0);
  if (delta > band) return 'improving';
  if (delta < -band) return 'declining';
  return 'stable';
}

/**
 * Whether work is still outstanding past its due date. A completion date on or
 * before the due date clears the flag; a completion after it does not.
 */
export function overdueFlag(
  dueDate: string | Date | null | undefined,
  asOf: string | Date = new Date(),
  completedDate?: string | Date | null,
): boolean {
  const due = toTime(dueDate);
  if (!Number.isFinite(due)) return false;
  const now = toTime(asOf);
  if (!Number.isFinite(now)) return false;
  const done = toTime(completedDate ?? null);
  if (Number.isFinite(done) && done <= due) return false;
  return due < now;
}

/** Nonconformance reports raised per 100 receipts inspected. */
export function ncrRatePerReceipt(
  ncrCount: number,
  receiptCount: number,
): number {
  const ncrs = Math.max(0, Math.trunc(Number(ncrCount) || 0));
  const receipts = Math.max(0, Number(receiptCount) || 0);
  if (receipts <= 0) return 0;
  return round2((ncrs / receipts) * 100);
}

/** Cost of poor quality as a percentage of the period's total quality spend. */
export function copqShare(copq: number, totalCost: number): number {
  const poor = Math.max(0, Number(copq) || 0);
  const total = Math.max(0, Number(totalCost) || 0);
  if (total <= 0) return 0;
  return round2((poor / total) * 100);
}