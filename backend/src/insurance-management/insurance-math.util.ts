/**
 * Pure actuarial and settlement mathematics for the insurance module.
 * Deterministic, timezone-safe and side-effect free so that reserves and
 * settlements can be recomputed and compared during an audit.
 */

export type PolicyStatus = 'draft' | 'active' | 'suspended' | 'expired' | 'cancelled';
export type ClaimStatus =
  | 'intake' | 'validating' | 'assessing' | 'approved' | 'rejected'
  | 'settled' | 'withdrawn';

export interface Coverage {
  code: string;
  sum_insured: number;
  deductible: number;
  copay_pct: number;
  aggregate_limit?: number;
}

export interface ProrationInput {
  premium: number;
  start: Date | string;
  end: Date | string;
  as_of: Date | string;
}

export interface ProrationResult {
  days: number;
  elapsed_days: number;
  earned_premium: number;
  unearned_premium: number;
  factor: number;
}

export interface ClaimCalculationInput {
  coverage: Coverage;
  reported_loss: number;
  approved_loss?: number;
  prior_payments?: number;
}

export interface ClaimCalculation {
  loss: number;
  deductible: number;
  copay: number;
  payable: number;
  remaining_limit: number;
  over_limit: boolean;
}

const DAY_MS = 86_400_000;

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysBetween(start: Date | string, end: Date | string): number {
  const a = start instanceof Date ? start : new Date(start);
  const b = end instanceof Date ? end : new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) throw new Error('Invalid coverage date');
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / DAY_MS));
}

/**
 * Pro-rate a premium on an actual/actual day-count basis. The as-of date is
 * clamped to the policy window, so no premium is earned outside coverage.
 */
export function proratePremium(input: ProrationInput): ProrationResult {
  const start = input.start instanceof Date ? input.start : new Date(input.start);
  const end = input.end instanceof Date ? input.end : new Date(input.end);
  const asOf = input.as_of instanceof Date ? input.as_of : new Date(input.as_of);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || Number.isNaN(asOf.getTime())) {
    throw new Error('Invalid premium date');
  }
  if (end < start) throw new Error('Policy end must follow start');
  const days = Math.max(1, daysBetween(start, end));
  const clamped = new Date(Math.min(end.getTime(), Math.max(start.getTime(), asOf.getTime())));
  const elapsed = daysBetween(start, clamped);
  const factor = elapsed / days;
  const premium = Math.max(0, roundMoney(input.premium));
  const earned = roundMoney(premium * factor);
  return {
    days,
    elapsed_days: elapsed,
    earned_premium: earned,
    unearned_premium: roundMoney(premium - earned),
    factor: Math.round(factor * 100000) / 100000,
  };
}

/**
 * Compute the net payable amount for a claim: loss minus deductible, less
 * copay, capped by the per-claim sum insured and remaining aggregate limit.
 * Prior payments reduce the remaining limit so repeated claims cannot exceed
 * the policy aggregate.
 */
export function calculateClaim(input: ClaimCalculationInput): ClaimCalculation {
  const coverage = input.coverage;
  const loss = Math.max(0, roundMoney(input.approved_loss ?? input.reported_loss));
  const deductible = Math.min(loss, Math.max(0, roundMoney(coverage.deductible)));
  const afterDeductible = roundMoney(loss - deductible);
  const copayRate = Math.min(1, Math.max(0, coverage.copay_pct));
  const copay = roundMoney(afterDeductible * copayRate);
  const gross = roundMoney(afterDeductible - copay);
  const aggregateCap = coverage.aggregate_limit === undefined
    ? Number.POSITIVE_INFINITY
    : Math.max(0, roundMoney(coverage.aggregate_limit));
  const prior = Math.max(0, roundMoney(input.prior_payments ?? 0));
  const aggregateRemaining = aggregateCap === Number.POSITIVE_INFINITY
    ? Number.POSITIVE_INFINITY
    : roundMoney(Math.max(0, aggregateCap - prior));
  const remainingBefore = Math.min(
    Math.max(0, roundMoney(coverage.sum_insured)),
    aggregateRemaining,
  );
  const payable = roundMoney(Math.min(gross, remainingBefore));
  const remainingLimit = aggregateRemaining === Number.POSITIVE_INFINITY
    ? Math.max(0, roundMoney(coverage.sum_insured - payable))
    : roundMoney(Math.max(0, aggregateRemaining - payable));
  return {
    loss,
    deductible,
    copay,
    payable,
    remaining_limit: remainingLimit,
    over_limit: gross > remainingBefore,
  };
}

/** Loss ratio: incurred losses / earned premium, with a safe zero denominator. */
export function lossRatio(incurred: number, earnedPremium: number): number {
  if (earnedPremium <= 0) return 0;
  return Math.round((incurred / earnedPremium) * 100000) / 1000;
}

/** Conservative claim reserve by status. Settled/withdrawn claims need none. */
export function claimReserve(estimate: number, status: ClaimStatus): number {
  if (status === 'settled' || status === 'withdrawn' || status === 'rejected') return 0;
  const factors: Partial<Record<ClaimStatus, number>> = {
    intake: 0.5,
    validating: 0.6,
    assessing: 0.8,
    approved: 1,
  };
  return roundMoney(Math.max(0, estimate) * (factors[status] ?? 0.5));
}

/** Validate that a coverage definition cannot produce negative or nonsense money. */
export function validateCoverage(coverage: Coverage): string[] {
  const issues: string[] = [];
  if (!coverage.code || !/^[A-Za-z0-9_-]{1,40}$/.test(coverage.code)) issues.push('invalid coverage code');
  if (!Number.isFinite(coverage.sum_insured) || coverage.sum_insured <= 0) issues.push('sum_insured must be positive');
  if (!Number.isFinite(coverage.deductible) || coverage.deductible < 0) issues.push('deductible must be non-negative');
  if (!Number.isFinite(coverage.copay_pct) || coverage.copay_pct < 0 || coverage.copay_pct > 1) {
    issues.push('copay_pct must be between 0 and 1');
  }
  if (coverage.aggregate_limit !== undefined &&
      (!Number.isFinite(coverage.aggregate_limit) || coverage.aggregate_limit < 0)) {
    issues.push('aggregate_limit must be non-negative');
  }
  if (coverage.deductible > coverage.sum_insured) issues.push('deductible cannot exceed sum_insured');
  return issues;
}

/** Strict lifecycle transition map. Terminal states cannot be reopened. */
export const CLAIM_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  intake: ['validating', 'withdrawn'],
  validating: ['assessing', 'rejected', 'withdrawn'],
  assessing: ['approved', 'rejected', 'withdrawn'],
  approved: ['settled', 'withdrawn'],
  rejected: [],
  settled: [],
  withdrawn: [],
};

export function canTransition(from: ClaimStatus, to: ClaimStatus): boolean {
  return CLAIM_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Deterministic policy number: INS-YYYYMMDD-<upper random suffix>. */
export function policyNumber(date: Date | string, suffix: string): string {
  const d = date instanceof Date ? date : new Date(date);
  const stamp = d.toISOString().slice(0, 10).replace(/-/g, '');
  const clean = suffix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
  return `INS-${stamp}-${clean || '0000'}`;
}
