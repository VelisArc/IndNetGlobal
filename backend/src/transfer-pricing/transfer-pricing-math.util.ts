/**
 * Pure transfer-pricing and tax-provision arithmetic. Deterministic and free of
 * Nest or database dependencies so arm's-length ranges, deferred tax and rate
 * reconciliation can be tested exhaustively.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/** Linear-interpolation percentile over an ascending-sorted numeric array. */
export function percentile(sortedValues: number[], p: number): number {
  const values = (sortedValues || [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  const count = values.length;
  if (count === 0) return 0;
  if (count === 1) return values[0];
  const rank = Math.min(1, Math.max(0, Number(p) || 0)) * (count - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  if (lower === upper) return values[lower];
  const weight = rank - lower;
  return values[lower] + (values[upper] - values[lower]) * weight;
}

export interface ArmLengthRange {
  low: number;
  median: number;
  high: number;
}

/** Interquartile arm's-length range (P25, P50, P75). */
export function armLengthRange(values: number[]): ArmLengthRange {
  return {
    low: round2(percentile(values, 0.25)),
    median: round2(percentile(values, 0.5)),
    high: round2(percentile(values, 0.75)),
  };
}

/** Absolute adjustment needed to bring a tested value inside the range. */
export function armLengthAdjustment(value: number, low: number, high: number): number {
  const tested = Number(value) || 0;
  const lower = Math.min(Number(low) || 0, Number(high) || 0);
  const upper = Math.max(Number(low) || 0, Number(high) || 0);
  if (tested < lower) return round2(lower - tested);
  if (tested > upper) return round2(tested - upper);
  return 0;
}

export function withinArmLength(value: number, low: number, high: number): boolean {
  return armLengthAdjustment(value, low, high) === 0;
}

/** Deferred tax on a temporary timing difference at the enacted rate. */
export function deferredTax(timingDifference: number, ratePct: number): number {
  const difference = Number(timingDifference) || 0;
  const rate = Number(ratePct) || 0;
  return round2(difference * (rate / 100));
}

/** Total tax provision is current tax plus deferred tax. */
export function totalTaxProvision(currentTax: number, deferredTaxValue: number): number {
  return round2((Number(currentTax) || 0) + (Number(deferredTaxValue) || 0));
}

/** Effective tax rate as a percentage; 0 when there is no positive pre-tax income. */
export function effectiveRatePct(pretaxIncome: number, totalTax: number): number {
  const income = Number(pretaxIncome) || 0;
  if (income <= 0) return 0;
  return round2(((Number(totalTax) || 0) / income) * 100);
}

export interface ReconciliationItem {
  amount: number;
}

/**
 * Reconcile a statutory rate to an effective rate. Each item is a tax-dollar
 * adjustment (favourable or adverse) applied to the statutory tax charge.
 */
export function reconcileEffectiveRate(
  pretaxIncome: number,
  statutoryRatePct: number,
  items: ReconciliationItem[],
): { statutory_tax: number; adjustments: number; total_tax: number; effective_rate_pct: number } {
  const income = Number(pretaxIncome) || 0;
  const statutoryTax = round2(income * ((Number(statutoryRatePct) || 0) / 100));
  const adjustments = round2(
    (items || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
  );
  const totalTax = round2(statutoryTax + adjustments);
  return {
    statutory_tax: statutoryTax,
    adjustments,
    total_tax: totalTax,
    effective_rate_pct: effectiveRatePct(income, totalTax),
  };
}

export function marginPct(revenue: number, profit: number): number {
  const base = Number(revenue) || 0;
  if (base <= 0) return 0;
  return round4(((Number(profit) || 0) / base) * 100);
}