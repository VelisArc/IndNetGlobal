/**
 * Pure credit-control math for the credit-management module.
 * No I/O, no decorators — every function is unit-testable in isolation.
 */

export type RiskRating = 'low' | 'medium' | 'high' | 'critical';

export function round2(value: number): number {
  const rounded = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  return value < 0 ? -rounded : rounded;
}

/** Utilization as a percentage of the limit. A zero limit with debt is 100%. */
export function utilizationPct(exposure: number, limit: number): number {
  if (limit <= 0) return exposure > 0 ? 100 : 0;
  return round2((exposure / limit) * 100);
}

/** Spendable headroom; never negative. */
export function availableCredit(limit: number, exposure: number): number {
  return round2(Math.max(0, limit - exposure));
}

/**
 * Auto-hold trigger: utilization has reached the policy threshold.
 * A threshold <= 0 disables auto-hold (explicit opt-out).
 */
export function shouldAutoHold(
  exposure: number,
  limit: number,
  thresholdPct: number,
): boolean {
  if (thresholdPct <= 0) return false;
  return utilizationPct(exposure, limit) >= thresholdPct;
}

/** Whether a limit review is mandatory at this utilization. */
export function reviewRequired(
  exposure: number,
  limit: number,
  reviewOverPct: number,
): boolean {
  if (reviewOverPct <= 0) return false;
  return utilizationPct(exposure, limit) >= reviewOverPct;
}

export interface RiskInput {
  daysPastDue: number;
  utilizationPct: number;
  activeHoldCount: number;
  breachedPromises: number;
}

/**
 * Composite risk rating from payment behaviour and current utilization.
 * Scored 0..100: past-due weight 40, utilization weight 40, holds 10,
 * breached promises 10.
 */
export function riskRating(input: RiskInput): RiskRating {
  const pastDueScore = Math.min(40, (input.daysPastDue / 90) * 40);
  const utilScore = Math.min(40, (input.utilizationPct / 100) * 40);
  const holdScore = Math.min(10, input.activeHoldCount * 5);
  const breachScore = Math.min(10, input.breachedPromises * 5);
  const score = pastDueScore + utilScore + holdScore + breachScore;
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

export const RISK_LIMIT_MULTIPLIER: Record<RiskRating, number> = {
  low: 1.25,
  medium: 1.0,
  high: 0.75,
  critical: 0.5,
};

/**
 * Suggested credit limit from average monthly billings, payment terms and
 * risk: limit ≈ avgMonthly × (terms/30) × riskMultiplier, rounded to 2dp.
 */
export function suggestedLimit(
  avgMonthlyBillings: number,
  termsDays: number,
  risk: RiskRating,
): number {
  if (avgMonthlyBillings <= 0 || termsDays <= 0) return 0;
  return round2(
    avgMonthlyBillings * (termsDays / 30) * RISK_LIMIT_MULTIPLIER[risk],
  );
}

export interface AgingBuckets {
  current: number;
  '1_30': number;
  '31_60': number;
  '61_90': number;
  over_90: number;
}

export const AGING_WEIGHTS: Record<keyof AgingBuckets, number> = {
  current: 1,
  '1_30': 1.1,
  '31_60': 1.25,
  '61_90': 1.5,
  over_90: 2,
};

/** Risk-weighted exposure: older buckets count progressively more. */
export function agingWeightedExposure(buckets: AgingBuckets): number {
  return round2(
    buckets.current * AGING_WEIGHTS.current +
      buckets['1_30'] * AGING_WEIGHTS['1_30'] +
      buckets['31_60'] * AGING_WEIGHTS['31_60'] +
      buckets['61_90'] * AGING_WEIGHTS['61_90'] +
      buckets.over_90 * AGING_WEIGHTS.over_90,
  );
}

export interface CreditDecision {
  approved: boolean;
  reason: string;
  limit: number;
  exposure_before: number;
  amount: number;
  exposure_after: number;
  available_before: number;
  available_after: number;
  utilization_before_pct: number;
  utilization_after_pct: number;
  auto_hold_triggered: boolean;
  hold_state: string;
}

/**
 * Decide whether a new charge of `amount` may proceed against an account.
 * A held or non-active account blocks new charges; otherwise the charge is
 * approved only when it fits inside the limit (unless the limit is 0 and
 * the policy allows unlimited — here limit 0 means "no credit").
 */
export function checkCharge(opts: {
  status: string;
  holdState: string;
  limit: number;
  exposure: number;
  amount: number;
  autoHoldThresholdPct: number;
}): CreditDecision {
  const {
    status,
    holdState,
    limit,
    exposure,
    amount,
    autoHoldThresholdPct,
  } = opts;
  const exposureAfter = round2(Math.max(0, exposure + amount));
  const utilAfter = utilizationPct(exposureAfter, limit);
  const autoHold = shouldAutoHold(exposureAfter, limit, autoHoldThresholdPct);

  let approved = true;
  let reason = 'approved';
  if (status !== 'active') {
    approved = false;
    reason = `account is ${status}`;
  } else if (holdState !== 'none') {
    approved = false;
    reason = `account is on ${holdState}`;
  } else if (limit <= 0) {
    approved = false;
    reason = 'no credit limit configured';
  } else if (exposureAfter > limit) {
    approved = false;
    reason = 'charge would exceed the credit limit';
  }

  return {
    approved,
    reason,
    limit,
    exposure_before: round2(exposure),
    amount: round2(amount),
    exposure_after: exposureAfter,
    available_before: availableCredit(limit, exposure),
    available_after: availableCredit(limit, exposureAfter),
    utilization_before_pct: utilizationPct(exposure, limit),
    utilization_after_pct: utilAfter,
    auto_hold_triggered: autoHold,
    hold_state: holdState,
  };
}

/**
 * After a payment, decide whether an auto hold can be released: utilization
 * must have dropped below the threshold (with a 5pp hysteresis band so the
 * hold does not flap on every small payment).
 */
export function shouldAutoRelease(
  exposure: number,
  limit: number,
  thresholdPct: number,
): boolean {
  if (thresholdPct <= 0) return false;
  const releaseAt = thresholdPct - 5;
  return utilizationPct(exposure, limit) < Math.max(0, releaseAt);
}
