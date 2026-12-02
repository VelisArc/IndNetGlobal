import { REBATE_PERIOD_TYPES, REBATE_TIER_MODES, RebateCalculation, RebateTierBreakdown, RebateTierMode, RebatePeriodType } from './entities/rebate.entity';

/**
 * Pure rebate and chargeback arithmetic. No database, clock or HTTP access is
 * used here so every rule can be exhaustively unit tested.
 */

export interface TierLike {
  id?: string | null;
  tier_order?: number;
  threshold_from: number;
  threshold_to?: number | null;
  rate_percent: number;
  flat_amount?: number | null;
  description?: string;
}

export interface TierRule {
  id: string | null;
  tier_order: number;
  threshold_from: number;
  threshold_to: number | null;
  rate_percent: number;
  flat_amount: number;
  description: string;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Normalise user input without trusting ordering or numeric strings. */
export function normaliseTiers(input: unknown): TierRule[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((entry: TierLike, index) => ({
      id: entry?.id ? String(entry.id) : null,
      tier_order: Number.isFinite(Number(entry?.tier_order))
        ? Math.trunc(Number(entry.tier_order))
        : index + 1,
      threshold_from: round2(Number(entry?.threshold_from) || 0),
      threshold_to:
        entry?.threshold_to === null ||
        entry?.threshold_to === undefined ||
        (entry?.threshold_to as unknown) === ''
          ? null
          : round2(Number(entry.threshold_to)),
      rate_percent: round4(Number(entry?.rate_percent) || 0),
      flat_amount: round2(Number(entry?.flat_amount) || 0),
      description:
        typeof entry?.description === 'string' ? entry.description.trim().slice(0, 200) : '',
    }))
    .sort((a, b) => a.threshold_from - b.threshold_from || a.tier_order - b.tier_order)
    .map((tier, index) => ({ ...tier, tier_order: index + 1 }));
}

/**
 * Returns a list of human-readable validation failures. An empty array means
 * the ladder is contiguous, ordered and open-ended.
 */
export function validateTiers(input: unknown): string[] {
  const tiers = normaliseTiers(input);
  const errors: string[] = [];
  if (tiers.length === 0) {
    errors.push('At least one rebate tier is required');
    return errors;
  }
  if (tiers[0].threshold_from !== 0) {
    errors.push('The first tier must start at 0');
  }
  for (let index = 0; index < tiers.length; index += 1) {
    const tier = tiers[index];
    if (tier.rate_percent < 0 || tier.rate_percent > 100) {
      errors.push(`Tier ${index + 1} rate must be between 0 and 100`);
    }
    if (tier.flat_amount < 0) {
      errors.push(`Tier ${index + 1} flat amount cannot be negative`);
    }
    if (index < tiers.length - 1) {
      if (tier.threshold_to === null) {
        errors.push(`Tier ${index + 1} must have an upper threshold`);
        continue;
      }
      if (tier.threshold_to <= tier.threshold_from) {
        errors.push(`Tier ${index + 1} upper threshold must exceed its lower threshold`);
      }
      const next = tiers[index + 1];
      if (next.threshold_from !== tier.threshold_to) {
        errors.push(
          `Tier ${index + 1} ends at ${tier.threshold_to} but tier ${index + 2} starts at ${next.threshold_from}`,
        );
      }
    } else if (tier.threshold_to !== null) {
      errors.push('The final tier must be open-ended');
    }
  }
  return errors;
}

function sorted(tiers: TierRule[]): TierRule[] {
  return [...tiers].sort(
    (a, b) => a.threshold_from - b.threshold_from || a.tier_order - b.tier_order,
  );
}

/** Highest tier whose lower threshold has been reached. */
export function resolveTier(basisAmount: number, tiers: TierRule[]): TierRule | null {
  const ladder = sorted(tiers);
  let match: TierRule | null = null;
  for (const tier of ladder) {
    if (basisAmount >= tier.threshold_from) match = tier;
    else break;
  }
  return match;
}

/** First tier the buyer has not reached yet, used for gap coaching. */
export function nextTier(
  basisAmount: number,
  tiers: TierRule[],
): { tier: TierRule; gap: number } | null {
  for (const tier of sorted(tiers)) {
    if (tier.threshold_from > basisAmount) {
      return { tier, gap: round2(tier.threshold_from - basisAmount) };
    }
  }
  return null;
}

/**
 * Calculate the earned rebate for a period.
 *
 * `baseline_spend` supports growth programmes: only spending above the agreed
 * baseline is tiered. `minimum_spend` is a gate on the tiered basis, not on the
 * raw spend. `cap_amount` caps the earned rebate after the ladder is applied.
 */
export function calculateRebate(params: {
  eligible_spend?: number;
  eligibleSpend?: number;
  tiers: TierRule[];
  mode: RebateTierMode;
  minimum_spend?: number;
  minimumSpend?: number;
  cap_amount?: number | null;
  capAmount?: number | null;
  baseline_spend?: number;
  baselineSpend?: number;
}): RebateCalculation {
  const eligibleSpend = round2(Math.max(0, Number(params.eligible_spend ?? params.eligibleSpend) || 0));
  const baselineSpend = round2(Math.max(0, Number(params.baseline_spend ?? params.baselineSpend) || 0));
  const minimumSpend = round2(Math.max(0, Number(params.minimum_spend ?? params.minimumSpend) || 0));
  const rawCap = params.cap_amount !== undefined ? params.cap_amount : params.capAmount;
  const capAmount =
    rawCap === null || rawCap === undefined || !Number.isFinite(Number(rawCap))
      ? null
      : round2(Math.max(0, Number(rawCap)));
  const mode = REBATE_TIER_MODES.includes(params.mode) ? params.mode : 'cumulative';
  const tiers = normaliseTiers(params.tiers).map((tier) => ({
    ...tier,
    id: tier.id,
    rate_percent: clamp(tier.rate_percent, 0, 100),
    flat_amount: Math.max(0, tier.flat_amount),
  }));
  const basisAmount = round2(Math.max(0, eligibleSpend - baselineSpend));
  const minimumMet = minimumSpend === 0 || basisAmount >= minimumSpend;

  const base: RebateCalculation = {
    mode,
    basis_amount: basisAmount,
    eligible_spend: eligibleSpend,
    baseline_spend: baselineSpend,
    minimum_spend: minimumSpend,
    cap_amount: capAmount,
    tier_id: null,
    tier_rate: 0,
    tier_order: null,
    breakdown: [],
    gross_amount: 0,
    cap_applied: false,
    minimum_met: minimumMet,
    earned_amount: 0,
  };

  if (!minimumMet || basisAmount <= 0 || tiers.length === 0) return base;

  if (mode === 'cumulative' || mode === 'flat') {
    const tier = resolveTier(basisAmount, tiers);
    if (!tier) return base;
    const rateAmount = mode === 'cumulative' ? round2((basisAmount * tier.rate_percent) / 100) : 0;
    const flatAmount = round2(tier.flat_amount);
    const gross = mode === 'flat' ? flatAmount : round2(rateAmount + flatAmount);
    const breakdown: RebateTierBreakdown[] = [
      {
        tier_id: tier.id,
        tier_order: tier.tier_order,
        threshold_from: tier.threshold_from,
        threshold_to: tier.threshold_to,
        rate_percent: tier.rate_percent,
        taxable_amount: basisAmount,
        rate_amount: rateAmount,
        flat_amount: flatAmount,
        earned_amount: gross,
      },
    ];
    const capped = capAmount !== null && gross > capAmount;
    return {
      ...base,
      tier_id: tier.id,
      tier_rate: tier.rate_percent,
      tier_order: tier.tier_order,
      breakdown,
      gross_amount: gross,
      cap_applied: capped,
      earned_amount: capped ? capAmount : gross,
    };
  }

  // Marginal ladder: each slice of spending earns its own tier rate. A tier's
  // flat amount is earned once the slice reaches its lower threshold.
  const breakdown: RebateTierBreakdown[] = [];
  let gross = 0;
  let matched: TierRule | null = null;
  for (const tier of sorted(tiers)) {
    if (basisAmount <= tier.threshold_from) break;
    matched = tier;
    const upper = tier.threshold_to === null ? basisAmount : Math.min(basisAmount, tier.threshold_to);
    const taxable = round2(Math.max(0, upper - tier.threshold_from));
    if (taxable <= 0) continue;
    const rateAmount = round2((taxable * tier.rate_percent) / 100);
    const flatAmount = round2(tier.flat_amount);
    const earned = round2(rateAmount + flatAmount);
    gross = round2(gross + earned);
    breakdown.push({
      tier_id: tier.id,
      tier_order: tier.tier_order,
      threshold_from: tier.threshold_from,
      threshold_to: tier.threshold_to,
      rate_percent: tier.rate_percent,
      taxable_amount: taxable,
      rate_amount: rateAmount,
      flat_amount: flatAmount,
      earned_amount: earned,
    });
  }
  const capped = capAmount !== null && gross > capAmount;
  return {
    ...base,
    tier_id: matched?.id ?? null,
    tier_rate: matched?.rate_percent ?? 0,
    tier_order: matched?.tier_order ?? null,
    breakdown,
    gross_amount: gross,
    cap_applied: capped,
    earned_amount: capped ? capAmount : gross,
  };
}

/** Straight-line run-rate forecast, bounded to [0, multiplier * actual]. */
export function straightLineForecast(actual: number, elapsedDays: number, totalDays: number): number {
  const value = Number(actual) || 0;
  const elapsed = Number(elapsedDays) || 0;
  const total = Number(totalDays) || 0;
  if (total <= 0 || elapsed <= 0) return round2(value);
  const ratio = clamp(elapsed / total, 0.0001, 1);
  return round2(value / ratio);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function dateOnly(value: Date | string): string {
  if (value instanceof Date) {
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  return String(value).slice(0, 10);
}

export function isoDate(value: Date): string {
  return dateOnly(value);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function periodKey(date: string | Date, periodType: RebatePeriodType): string {
  const iso = typeof date === 'string' ? date.slice(0, 10) : isoDate(date);
  const year = iso.slice(0, 4);
  const month = Number(iso.slice(5, 7));
  if (periodType === 'monthly') return `${year}-${pad(month)}`;
  if (periodType === 'quarterly') return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
  return year;
}

export function periodWindow(
  periodKeyValue: string,
  periodType: RebatePeriodType,
): { start: string; end: string } | null {
  if (periodType === 'monthly') {
    const match = /^(\d{4})-(\d{2})$/.exec(periodKeyValue);
    if (!match) return null;
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    const start = `${match[1]}-${pad(month)}-01`;
    const endDate = new Date(Date.UTC(Number(match[1]), month, 0));
    return { start, end: isoDate(endDate) };
  }
  if (periodType === 'quarterly') {
    const match = /^(\d{4})-Q([1-4])$/.exec(periodKeyValue);
    if (!match) return null;
    const quarter = Number(match[2]);
    const startMonth = (quarter - 1) * 3 + 1;
    const start = `${match[1]}-${pad(startMonth)}-01`;
    const endDate = new Date(Date.UTC(Number(match[1]), startMonth + 2, 0));
    return { start, end: isoDate(endDate) };
  }
  if (periodType === 'annual') {
    const match = /^(\d{4})$/.exec(periodKeyValue);
    if (!match) return null;
    return { start: `${match[1]}-01-01`, end: `${match[1]}-12-31` };
  }
  return null;
}

/** Inclusive key enumeration clipped to a programme window. */
export function enumeratePeriods(
  startDate: string,
  endDate: string,
  periodType: RebatePeriodType,
): string[] {
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || startDate > endDate) return [];
  const keys: string[] = [];
  const firstWindow = periodWindow(periodKey(startDate, periodType), periodType);
  if (!firstWindow) return [];
  const cursor = new Date(`${firstWindow.start}T00:00:00Z`);
  const last = new Date(`${endDate}T00:00:00Z`);
  let guard = 0;
  while (cursor.getTime() <= last.getTime() && guard < 240) {
    guard += 1;
    const key = periodKey(cursor, periodType);
    const window = periodWindow(key, periodType);
    if (window && window.end >= startDate) keys.push(key);
    if (periodType === 'monthly') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else if (periodType === 'quarterly') cursor.setUTCMonth(cursor.getUTCMonth() + 3);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
  }
  return Array.from(new Set(keys));
}

export function clipWindow(
  window: { start: string; end: string },
  programStart: string,
  programEnd: string,
): { start: string; end: string } | null {
  const start = window.start < programStart ? programStart : window.start;
  const end = window.end > programEnd ? programEnd : window.end;
  if (start > end) return null;
  return { start, end };
}

export type PeriodState = 'open' | 'current' | 'closed';

export function periodState(
  window: { start: string; end: string },
  asOf: string,
): PeriodState {
  if (window.end < asOf) return 'closed';
  if (window.start > asOf) return 'open';
  return 'current';
}

/** Approved amount cannot exceed the claim; settlement cannot exceed approval. */
export function claimVariance(claimed: number, approved: number, settled: number) {
  const claimedAmount = round2(Math.max(0, Number(claimed) || 0));
  const approvedAmount = round2(clamp(Number(approved) || 0, 0, claimedAmount));
  const settledAmount = round2(clamp(Number(settled) || 0, 0, approvedAmount));
  return {
    claimed_amount: claimedAmount,
    approved_amount: approvedAmount,
    settled_amount: settledAmount,
    write_off_amount: round2(approvedAmount - settledAmount),
    review_variance: round2(claimedAmount - approvedAmount),
    settlement_variance: round2(approvedAmount - settledAmount),
  };
}

export function chargebackOutstanding(amount: number, recovered: number): number {
  return round2(Math.max(0, (Number(amount) || 0) - (Number(recovered) || 0)));
}

export function chargebackRecoveryRate(amount: number, recovered: number): number {
  const total = Number(amount) || 0;
  if (total <= 0) return 0;
  return round2(clamp(((Number(recovered) || 0) / total) * 100, 0, 100));
}

export type AgingBucket = 'current' | '1_30' | '31_60' | '61_90' | 'over_90';

export function chargebackAging(
  createdAt: string | Date,
  asOf: string | Date = new Date(),
  dueDate?: string | null,
): { days_outstanding: number; bucket: AgingBucket; overdue_days: number } {
  const created = new Date(`${dateOnly(createdAt)}T00:00:00Z`);
  const today = new Date(`${dateOnly(asOf)}T00:00:00Z`);
  const days = Math.max(0, Math.floor((today.getTime() - created.getTime()) / 86_400_000));
  const bucket: AgingBucket =
    days <= 30 ? '1_30' : days <= 60 ? '31_60' : days <= 90 ? '61_90' : 'over_90';
  let overdueDays = 0;
  if (dueDate && isIsoDate(dueDate)) {
    const due = new Date(`${dueDate}T00:00:00Z`);
    overdueDays = Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86_400_000));
  }
  return { days_outstanding: days, bucket, overdue_days: overdueDays };
}

/** Weighted average days to settle, from an array of day counts. */
export function averageDays(values: number[]): number {
  if (!values.length) return 0;
  return round2(values.reduce((acc, value) => acc + (Number(value) || 0), 0) / values.length);
}

export function growthRate(current: number, previous: number): number {
  if (!previous) return 0;
  return round2(((current - previous) / Math.abs(previous)) * 100);
}

export function tierProgress(basisAmount: number, tiers: TierRule[]) {
  const ladder = sorted(tiers);
  if (!ladder.length) return { current_tier: null, next_tier: null, gap: 0, progress_percent: 0 };
  const current = resolveTier(basisAmount, ladder);
  const next = nextTier(basisAmount, ladder);
  const lower = current?.threshold_from ?? 0;
  const upper = next?.tier.threshold_from ?? current?.threshold_to ?? basisAmount;
  const span = upper - lower;
  return {
    current_tier: current?.tier_order ?? null,
    next_tier: next?.tier.tier_order ?? null,
    gap: next?.gap ?? 0,
    progress_percent: span > 0 ? round2(clamp(((basisAmount - lower) / span) * 100, 0, 100)) : 100,
  };
}

export function isValidPeriodType(value: unknown): value is RebatePeriodType {
  return REBATE_PERIOD_TYPES.includes(value as RebatePeriodType);
}

export function formatPeriodLabel(periodKeyValue: string): string {
  return periodKeyValue.replace('-', ' ');
}
