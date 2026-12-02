/**
 * Pure arithmetic for container demurrage and detention exposure.
 * No Nest, TypeORM or database imports live here.
 */

export type ChargeType = 'demurrage' | 'detention';
export type RiskBand = 'none' | 'low' | 'medium' | 'high' | 'critical';

export interface RateTier {
  /** Inclusive lower bound of the billable day bracket (1-based). */
  from_day: number;
  /** Inclusive upper bound; use a large number for the final open tier. */
  to_day: number;
  rate: number;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function daysBetween(asOf: string | Date, target: string | Date): number {
  const start = new Date(asOf).getTime();
  const end = new Date(target).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.ceil((end - start) / 86400000);
}

/** Whole calendar days of free time remaining; never negative. */
export function freeTimeRemaining(
  lastFreeDay: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): number {
  if (!lastFreeDay) return 0;
  return Math.max(0, daysBetween(asOf, lastFreeDay));
}

/** Billable days accrued after the last free day; never negative. */
export function billableDays(
  lastFreeDay: string | Date | null | undefined,
  asOf: string | Date = new Date(),
): number {
  if (!lastFreeDay) return 0;
  return Math.max(0, daysBetween(lastFreeDay, asOf));
}

/** Flat per-day accrual. */
export function accrualAmount(billable: number, ratePerDay: number): number {
  const days = Math.max(0, Math.trunc(Number(billable) || 0));
  const rate = Math.max(0, round2(Number(ratePerDay) || 0));
  return round2(days * rate);
}

/**
 * Tiered (progressive) accrual. Each tier's rate applies only to the days that
 * fall inside its bracket, so a 7th day is charged at the 6-10 tier rate rather
 * than re-rating every prior day. Tiers are applied in ascending from_day order.
 */
export function tieredAccrual(billable: number, tiers: RateTier[]): number {
  const days = Math.max(0, Math.trunc(Number(billable) || 0));
  if (days === 0) return 0;
  const ordered = [...(tiers || [])].sort((a, b) => a.from_day - b.from_day);
  let total = 0;
  for (const tier of ordered) {
    const from = Math.max(1, Math.trunc(Number(tier.from_day) || 1));
    const to = Math.max(from, Math.trunc(Number(tier.to_day) || from));
    if (days < from) continue;
    const inTier = Math.min(days, to) - from + 1;
    if (inTier <= 0) continue;
    total += inTier * Math.max(0, round2(Number(tier.rate) || 0));
  }
  return round2(total);
}

export interface ExposureInput {
  charge_type: ChargeType;
  last_free_day: string | Date | null | undefined;
  rate_per_day?: number;
  tiers?: RateTier[];
  as_of?: string | Date;
}

export interface ExposureResult {
  charge_type: ChargeType;
  billable_days: number;
  amount: number;
}

/** Accrue a single charge line, preferring tiered rates when supplied. */
export function accrue(input: ExposureInput): ExposureResult {
  const asOf = input.as_of || new Date();
  const billable = billableDays(input.last_free_day, asOf);
  const amount =
    Array.isArray(input.tiers) && input.tiers.length > 0
      ? tieredAccrual(billable, input.tiers)
      : accrualAmount(billable, input.rate_per_day || 0);
  return { charge_type: input.charge_type, billable_days: billable, amount };
}

export interface RiskInput {
  last_free_day: string | Date | null | undefined;
  rate_per_day: number;
  as_of?: string | Date;
}

export interface RiskResult {
  free_days_left: number;
  billable_days: number;
  projected_cost: number;
  band: RiskBand;
}

/** Project demurrage/detention risk and classify it into a band. */
export function demurrageRisk(input: RiskInput): RiskResult {
  const asOf = input.as_of || new Date();
  const freeLeft = freeTimeRemaining(input.last_free_day, asOf);
  const billable = billableDays(input.last_free_day, asOf);
  const projected = accrualAmount(billable, input.rate_per_day);
  let band: RiskBand = 'none';
  if (billable > 0) {
    if (billable <= 3) band = 'low';
    else if (billable <= 7) band = 'medium';
    else if (billable <= 14) band = 'high';
    else band = 'critical';
  } else if (freeLeft > 0 && freeLeft <= 2) {
    band = 'low';
  }
  return {
    free_days_left: freeLeft,
    billable_days: billable,
    projected_cost: projected,
    band,
  };
}

export interface PortfolioLine {
  charge_type: ChargeType;
  amount: number;
  currency: string;
}

export interface PortfolioExposure {
  total: number;
  by_type: Record<string, number>;
  by_currency: Record<string, number>;
}

/** Aggregate exposure across containers into totals by type and currency. */
export function portfolioExposure(lines: PortfolioLine[]): PortfolioExposure {
  const result: PortfolioExposure = { total: 0, by_type: {}, by_currency: {} };
  for (const line of lines || []) {
    const amount = Math.max(0, round2(Number(line.amount) || 0));
    result.total = round2(result.total + amount);
    result.by_type[line.charge_type] = round2(
      (result.by_type[line.charge_type] || 0) + amount,
    );
    const currency = String(line.currency || 'USD').toUpperCase();
    result.by_currency[currency] = round2(
      (result.by_currency[currency] || 0) + amount,
    );
  }
  return result;
}