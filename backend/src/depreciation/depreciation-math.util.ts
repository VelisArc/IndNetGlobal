/**
 * Depreciation arithmetic. Pure functions only.
 *
 * Every method returns the charge for a *single period*, the service aggregates
 * the charges and maintains the register. Keeping the maths period-local means
 * a partial final period, a mid-life disposal and a reversal all compose without
 * special-casing.
 */

import type { DepreciationMethod } from './entities/depreciation.types';

export interface ScheduleInput {
  /** Capitalised cost. */
  cost: number;
  /** Residual value; the depreciable base is `cost - salvage`. */
  salvage_value: number;
  /** Asset life in months (0 only valid for `none`). */
  useful_life_months: number;
  /** Declining-balance percentage, e.g. 20 for 20%. */
  rate_percent: number;
  method: DepreciationMethod;
  /** Total expected production units (units-of-production method). */
  total_quantity?: number;
  /** Units produced in the current period. */
  produced_quantity?: number;
}

export interface PeriodCharge {
  amount: number;
  /** Fraction of the depreciable base consumed by this charge (0-1). */
  life_fraction: number;
  /** Remaining depreciable base after this charge. */
  remaining_base: number;
  /** True when the depreciable base is fully consumed. */
  fully_depreciated: boolean;
}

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

/** The amount that is actually subject to depreciation. */
export function depreciableBase(input: ScheduleInput): number {
  const base = Math.max((Number(input.cost) || 0) - (Number(input.salvage_value) || 0), 0);
  return round(base, 2);
}

/**
 * Straight-line: an equal slice of the depreciable base per month.
 *
 * A life of zero is treated as "not depreciable" rather than an error so a
 * freshly capitalised asset can be recorded before its service date is decided.
 */
export function straightLineMonthly(input: ScheduleInput): number {
  const base = depreciableBase(input);
  const months = Math.max(Number(input.useful_life_months) || 0, 0);
  if (months <= 0 || base <= 0) return 0;
  return round(base / months, 2);
}

/**
 * Declining balance: a percentage of the *remaining book value* per month.
 *
 * The base never reaches zero, so the charge stops once the book value is at or
 * below the salvage value.
 */
export function decliningBalanceMonthly(input: ScheduleInput): number {
  const book = clamp(Number(input.cost) || 0, 0, Number.MAX_SAFE_INTEGER);
  const salvage = Math.max(Number(input.salvage_value) || 0, 0);
  const rate = clamp(Number(input.rate_percent) || 0, 0, 100);
  if (book <= salvage || rate <= 0) return 0;
  const nominal = (book * rate) / 100;
  // Never depreciate below the residual value.
  return round(Math.max(Math.min(nominal, book - salvage), 0), 2);
}

/**
 * Units of production: cost per unit times the units produced this period.
 * Returns 0 when no production is expected or recorded.
 */
export function unitsOfProductionMonthly(
  input: ScheduleInput,
  producedInPeriod: number,
): number {
  const total = Math.max(Number(input.total_quantity) || 0, 0);
  const produced = Math.max(Number(producedInPeriod) || 0, 0);
  if (total <= 0 || produced <= 0) return 0;
  const base = depreciableBase(input);
  if (base <= 0) return 0;
  const perUnit = base / total;
  // Cap the charge so the base cannot be over-consumed by late production.
  return round(clamp(perUnit * produced, 0, base), 2);
}

/**
 * The charge for one period given the register's current state.
 *
 * `accumulated_depreciation` bounds every method: a period charge can never push
 * accumulated depreciation above the depreciable base, which is what guarantees
 * a straight-line asset lands exactly on its salvage value and not a cent past
 * it.
 */
export function periodCharge(
  input: ScheduleInput,
  accumulated: number,
  producedInPeriod = 0,
): PeriodCharge {
  const base = depreciableBase(input);
  const accumulatedSoFar = clamp(Number(accumulated) || 0, 0, base);
  const remaining = round(base - accumulatedSoFar, 2);

  let nominal = 0;
  if (input.method === 'straight_line') nominal = straightLineMonthly(input);
  if (input.method === 'declining_balance') {
    // The DB method works from book value, so it needs cost rather than base.
    const book = Math.max((Number(input.cost) || 0) - accumulatedSoFar, 0);
    nominal = decliningBalanceMonthly({ ...input, cost: book });
  }
  if (input.method === 'units_of_production') {
    nominal = unitsOfProductionMonthly(input, producedInPeriod);
  }

  const amount = round(clamp(nominal, 0, remaining), 2);
  const lifeFraction = base <= 0 ? 1 : clamp((accumulatedSoFar + amount) / base, 0, 1);
  return {
    amount,
    life_fraction: round(lifeFraction, 4),
    remaining_base: round(Math.max(remaining - amount, 0), 2),
    fully_depreciated: remaining - amount <= 0.005,
  };
}

/**
 * Disposal book value resolution.
 *
 * A disposal recognises the remaining book value as a loss (or a gain if a
 * salvage above book value is realised), which is why the caller passes the
 * gross proceeds and this function returns the net accounting impact.
 */
export function disposalImpact(
  cost: number,
  accumulated: number,
  proceeds: number,
): {
  book_value: number;
  gain: number;
  loss: number;
  net_impact: number;
} {
  const book = round(Math.max((Number(cost) || 0) - (Number(accumulated) || 0), 0), 2);
  const sale = Math.max(Number(proceeds) || 0, 0);
  const loss = round(Math.max(book - sale, 0), 2);
  const gain = round(Math.max(sale - book, 0), 2);
  return {
    book_value: book,
    gain,
    loss,
    net_impact: round(gain - loss, 2),
  };
}

/** Impairment is a forced reduction of the book value to a recoverable amount. */
export function impairmentCharge(bookValue: number, recoverableAmount: number): number {
  return round(clamp((Number(bookValue) || 0) - Math.max(Number(recoverableAmount) || 0, 0), 0, Number.MAX_SAFE_INTEGER), 2);
}

/** NBV depreciation rate for a straight-line asset (percent per year). */
export function straightLineAnnualRate(usefulLifeMonths: number): number {
  const months = Math.max(Number(usefulLifeMonths) || 0, 0);
  if (months <= 0) return 0;
  return round((12 / months) * 100, 2);
}