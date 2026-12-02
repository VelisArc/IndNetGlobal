/**
 * Commission arithmetic. Pure functions only.
 *
 * The commission model is a graduated ladder measured in *attainment percent*
 * rather than in currency: a tier from 0% to 100% pays `rate` on the whole
 * qualifying amount, and a tier from 100% to 200% pays its rate only on the
 * portion of attainment that falls inside that band. This keeps the maths
 * understandable for a salesperson reading their statement and makes the ladder
 * easy to unit-test.
 */

import { CommissionTier } from './entities/commission-tier.entity';
import type { CommissionBasis, StatementStatus } from './entities/commission.types';

/** Tier rows as the ladder engine needs them (already loaded from TypeORM). */
export type CommissionTierRow = CommissionTier;

/** Stage a deal must be in for its value to count as won business. */
export const CLOSED_WON = 'closed_won';

export interface AttainmentInput {
  /** Revenue that the tiers apply to. */
  qualifying_amount: number;
  /** Attainment denominator (quota). Zero disables attainment scaling. */
  quota_amount: number;
}

export interface AttainmentResult {
  attainment_percent: number;
  amount: number;
}

export interface TierSlice {
  tier_id: string | null;
  label: string;
  from_percent: number;
  to_percent: number | null;
  rate_percent: number;
  accelerator_percent: number;
  /** Attainment percentage points that fell inside this band. */
  attainment_share: number;
  /** Money earned from this band. */
  amount: number;
}

export interface CommissionBreakdown {
  qualifying_amount: number;
  gross_amount: number;
  attainment_percent: number;
  slices: TierSlice[];
}

const ZERO: AttainmentResult = { attainment_percent: 0, amount: 0 };

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Attainment as a percentage. A missing or zero quota means "no target", which
 * reports 100% attainment rather than dividing by zero.
 */
export function attainmentPercent(input: AttainmentInput): number {
  const quota = Number(input.quota_amount) || 0;
  if (quota <= 0) return 100;
  const amount = Number(input.qualifying_amount) || 0;
  return round((amount / quota) * 100, 2);
}

/**
 * Revenue that qualifies for commission under a plan's basis.
 *
 * - `gross_revenue`: total value of deals closed-won in the period.
 * - `weighted_revenue`: closed-won value adjusted by the recorded win
 *   probability, which lets a team that closes "possible" deals at a low
 *   probability see a smaller, honest number.
 * - `pipeline_value`: everything still open, for quota pacing without paying out
 *   on business that has not been won yet.
 */
export function qualifyingAmount(
  deals: readonly CommissionableDeal[],
  basis: CommissionBasis,
): number {
  let total = 0;
  for (const deal of deals) {
    const amount = Number(deal.amount) || 0;
    if (amount <= 0) continue;
    const probability = clamp(Number(deal.probability) || 0, 0, 100);
    if (basis === 'pipeline_value') {
      if (deal.stage !== CLOSED_WON) total += amount;
      continue;
    }
    if (deal.stage !== CLOSED_WON) continue;
    if (basis === 'weighted_revenue') {
      total += (amount * probability) / 100;
      continue;
    }
    total += amount;
  }
  return round(total, 2);
}

/** Deals the engine understands, expressed in terms of CRM deal columns only. */
export interface CommissionableDeal {
  amount: number | string | null | undefined;
  stage: string;
  probability?: number | string | null;
}

/** Sort tiers ascending by lower bound and drop rows that cannot be applied. */
export function normalizeTiers(tiers: readonly CommissionTierRow[]): CommissionTierRow[] {
  return tiers
    .filter((tier) => Number.isFinite(Number(tier.lower_bound)))
    .slice()
    .sort((left, right) => Number(left.lower_bound) - Number(right.lower_bound));
}

/**
 * Apply a graduated ladder to an attained amount.
 *
 * Every band is inclusive at its lower bound and exclusive at its upper bound,
 * except the uncapped top tier which absorbs the remainder. Bands with no
 * attainment inside them contribute nothing and are omitted from the breakdown.
 */
export function applyLadder(
  qualifyingAmountValue: number,
  attainment: number,
  tiers: readonly CommissionTierRow[],
): CommissionBreakdown {
  const amount = Math.max(Number(qualifyingAmountValue) || 0, 0);
  const attained = Math.max(Number(attainment) || 0, 0);
  const ordered = normalizeTiers(tiers);

  if (amount === 0 || attained <= 0 || ordered.length === 0) {
    return {
      qualifying_amount: amount,
      gross_amount: 0,
      attainment_percent: attained,
      slices: [],
    };
  }

  let previousLower = 0;
  const slices: TierSlice[] = [];
  let gross = 0;

  for (const tier of ordered) {
    const lower = clamp(Number(tier.lower_bound) || 0, previousLower, Number.MAX_SAFE_INTEGER);
    const upper =
      tier.upper_bound === null || tier.upper_bound === undefined
        ? null
        : Math.max(Number(tier.upper_bound), lower);
    const sliceUpper = upper === null ? attained : upper;

    // Attainment percentage points that fall inside this band. The uncapped
    // top tier absorbs everything above the last explicit bound.
    const share = clamp(attained, lower, sliceUpper) - lower;
    if (share > 0 && sliceUpper > lower) {
      const effectiveRate = Number(tier.rate_percent) || 0;
      const accelerator = Number(tier.accelerator_percent) || 0;
      // The qualifying pool is split across bands in proportion to how much of
      // the attainment sits inside each band.
      const bandPool = (amount * share) / attained;
      const earned = (bandPool * (effectiveRate + accelerator)) / 100;
      slices.push({
        tier_id: String(tier.id),
        label: tier.label || `${lower}%+`,
        from_percent: round(lower, 2),
        to_percent: upper === null ? null : round(upper, 2),
        rate_percent: effectiveRate,
        accelerator_percent: accelerator,
        attainment_share: round(share, 2),
        amount: round(earned, 2),
      });
      gross += earned;
    }

    previousLower = Math.max(previousLower, sliceUpper);
    if (previousLower >= attained) break;
  }

  return {
    qualifying_amount: amount,
    gross_amount: round(gross, 2),
    attainment_percent: round(attained, 2),
    slices,
  };
}

/** Net commission payable after adjustments and claw-backs, floored at zero. */
export function netCommission(
  gross: number,
  adjustments: number,
  clawbacks: number,
): { adjustment_amount: number; clawback_amount: number; net_amount: number } {
  const base = Math.max(Number(gross) || 0, 0);
  const creditDebit = round(Number(adjustments) || 0, 2);
  const recovered = Math.max(Number(clawbacks) || 0, 0);
  const net = round(base + creditDebit - recovered, 2);
  return {
    adjustment_amount: creditDebit,
    clawback_amount: round(recovered, 2),
    net_amount: Math.max(net, 0),
  };
}

/**
 * Rolling commission actually credited within a period once earlier periods
 * are paid out. Used by the attainment view to show "earned to date".
 */
export function cumulativeAmount(amounts: readonly number[]): number {
  return round(
    amounts.reduce((total, value) => total + (Number(value) || 0), 0),
    2,
  );
}

/** Which statements a status can move to next. */
export function canTransition(from: StatementStatus, to: StatementStatus): boolean {
  const allowed: Record<StatementStatus, StatementStatus[]> = {
    draft: ['approved', 'cancelled'],
    approved: ['paid', 'cancelled'],
    paid: [],
    cancelled: [],
  };
  return (allowed[from] ?? []).includes(to);
}

/** `YYYY-MM` for the given date, which is the statement period key. */
export function periodKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  return `${year}-${month}`;
}

/** Inclusive UTC window for a `YYYY-MM` period. */
export function periodWindow(period: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(\d{2})$/.exec(String(period || ''));
  if (!match) throw new Error('period must be formatted as YYYY-MM');
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error('period month must be 1-12');
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return { start, end };
}

/** True when `date` falls inside the inclusive/exclusive period window. */
export function isWithinPeriod(date: Date | string | null | undefined, period: string): boolean {
  if (!date) return false;
  const parsed = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(parsed.getTime())) return false;
  const { start, end } = periodWindow(period);
  return parsed.getTime() >= start.getTime() && parsed.getTime() < end.getTime();
}

export { ZERO as EMPTY_ATTAINMENT };