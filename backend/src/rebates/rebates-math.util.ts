/**
 * Pure arithmetic for supplier rebate agreements.
 *
 * Rebates are earned against eligible spend in a settlement period. Tiers may
 * be progressive (each bracket's rate applies only to that bracket) or a
 * single rate applied to all eligible spend once a threshold is crossed.
 * All functions are side-effect free so they can be unit tested and reused by
 * the scheduler, the quote engine and the rebate claim workflow.
 */

export type RebateBasis = 'purchase' | 'invoice' | 'payment';
export type TierMode = 'progressive' | 'flat';

export interface RebateTier {
  /** Lower bound of eligible spend for this tier (inclusive). */
  from: number;
  /** Upper bound (exclusive). Omit or Infinity for the last tier. */
  to?: number | null;
  /** Fractional rate, e.g. 0.02 for 2%. Must be >= 0. */
  rate: number;
}

export interface RebateCalculationInput {
  tiers: RebateTier[];
  eligibleSpend: number;
  /** Maximum liability cap. Infinity when omitted. */
  cap?: number | null;
  tierMode?: TierMode;
  /** Already accrued in the same period (reduces remaining entitlement). */
  alreadyAccrued?: number;
}

export interface RebateCalculationResult {
  earned: number;
  effectiveRate: number;
  tierBreakdown: Array<{ from: number; to: number; rate: number; amount: number }>;
  capped: boolean;
  remaining: number;
}

const EPSILON = 1e-9;

function normaliseTiers(tiers: RebateTier[]): RebateTier[] {
  return tiers
    .filter((t) => Number.isFinite(t.rate) && t.rate >= 0 && Number.isFinite(t.from) && t.from >= 0)
    .sort((a, b) => a.from - b.from);
}

/**
 * Compute rebate earned for eligible spend using progressive or flat tiers.
 * Progressive tiers only apply their rate to spend inside their bracket;
 * flat tiers apply the highest reached tier's rate to all eligible spend.
 */
export function calculateRebate(input: RebateCalculationInput): RebateCalculationResult {
  const tiers = normaliseTiers(input.tiers || []);
  const spend = Math.max(0, Number.isFinite(input.eligibleSpend) ? input.eligibleSpend : 0);
  const mode = input.tierMode || 'progressive';

  const breakdown: Array<{ from: number; to: number; rate: number; amount: number }> = [];
  let gross = 0;

  if (mode === 'flat') {
    let reachedRate = 0;
    for (const tier of tiers) {
      if (spend + EPSILON >= tier.from) reachedRate = tier.rate;
    }
    gross = spend * reachedRate;
    breakdown.push({ from: 0, to: spend, rate: reachedRate, amount: gross });
  } else {
    for (const tier of tiers) {
      const upper = tier.to == null ? Infinity : tier.to;
      if (spend <= tier.from + EPSILON) break;
      const bracketAmount = Math.max(0, Math.min(spend, upper) - tier.from);
      if (bracketAmount <= EPSILON) continue;
      const amount = bracketAmount * tier.rate;
      gross += amount;
      breakdown.push({ from: tier.from, to: Math.min(spend, upper), rate: tier.rate, amount });
    }
  }

  const cap = input.cap == null ? Infinity : Math.max(0, input.cap);
  const alreadyAccrued = Math.max(0, input.alreadyAccrued || 0);
  const remainingBeforeCap = Math.max(0, gross - alreadyAccrued);
  const earned = Math.min(remainingBeforeCap, cap);
  const capped = remainingBeforeCap > cap + EPSILON;

  return {
    earned: roundMoney(earned),
    effectiveRate: spend > EPSILON ? roundRate(earned / spend) : 0,
    tierBreakdown: breakdown.map((b) => ({ ...b, amount: roundMoney(b.amount) })),
    capped,
    remaining: roundMoney(Math.max(0, remainingBeforeCap - earned)),
  };
}

/** True when spend crosses at least one tier threshold. */
export function isTierQualified(tiers: RebateTier[], spend: number): boolean {
  return normaliseTiers(tiers).some((t) => spend + EPSILON >= t.from);
}

/** Highest tier rate reached by the spend. */
export function highestReachedRate(tiers: RebateTier[], spend: number): number {
  let rate = 0;
  for (const tier of normaliseTiers(tiers)) {
    if (spend + EPSILON >= tier.from) rate = tier.rate;
  }
  return rate;
}

/** prorated accrual for a period partially elapsed (0..1 progress). */
export function prorateAccrual(earned: number, progress: number): number {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return roundMoney(Math.max(0, earned) * p);
}

/** Split an earned rebate across multiple suppliers by their eligible spend share. */
export function allocateRebate(
  earned: number,
  contributions: Array<{ supplierId: string; spend: number }>,
): Array<{ supplierId: string; amount: number }> {
  const total = contributions.reduce((sum, c) => sum + Math.max(0, c.spend), 0);
  if (total <= EPSILON) return [];
  const result = contributions.map((c) => ({
    supplierId: c.supplierId,
    amount: roundMoney((Math.max(0, c.spend) / total) * earned),
  }));
  // Give any rounding residue to the largest contributor so the sum is exact.
  const allocated = result.reduce((sum, r) => sum + r.amount, 0);
  const residue = roundMoney(earned - allocated);
  if (Math.abs(residue) > EPSILON && result.length) {
    const largest = result.reduce((best, r) => (r.amount > best.amount ? r : best), result[0]);
    largest.amount = roundMoney(largest.amount + residue);
  }
  return result;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundRate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
