/**
 * Pure royalty & licensing arithmetic. Deterministic, with no Nest or database
 * dependencies, so that tiering, minimum-guarantee and advance-recoupment rules
 * can be tested exhaustively.
 *
 * Royalty basis:
 *   - 'net_sales'  -> rate applied to net sales value
 *   - 'gross_sales'-> rate applied to gross sales value
 *   - 'units'      -> rate applied per unit sold
 *   - 'fixed'      -> a flat fee per statement period
 */

export type RoyaltyBasis = 'net_sales' | 'gross_sales' | 'units' | 'fixed';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Net sales = gross sales less returns and allowances, floored at zero. */
export function netSales(
  grossSales: number,
  returns = 0,
  allowances = 0,
): number {
  const gross = Math.max(0, Number(grossSales) || 0);
  const deductions =
    Math.max(0, Number(returns) || 0) + Math.max(0, Number(allowances) || 0);
  return round2(Math.max(0, gross - deductions));
}

export interface RoyaltyTier {
  from_units: number;
  /** Exclusive upper bound; null means unbounded (top tier). */
  to_units: number | null;
  /** Rate in percent applied to the slice of units within this tier. */
  rate_pct: number;
}

/**
 * Progressive (marginal) tiered royalty over unit volume. Each tier's rate
 * applies only to the units that fall inside that tier's band, and the bands
 * must be contiguous and ascending. Returns the total royalty plus a per-tier
 * breakdown for statement transparency.
 */
export function tieredRoyalty(units: number, tiers: RoyaltyTier[]) {
  const volume = Math.max(0, Number(units) || 0);
  const ordered = [...(tiers || [])].sort(
    (a, b) => Number(a.from_units) - Number(b.from_units),
  );
  let remaining = volume;
  let previousUpper = 0;
  let total = 0;
  const breakdown: {
    from_units: number;
    to_units: number | null;
    units_in_tier: number;
    rate_pct: number;
    royalty: number;
  }[] = [];

  for (const tier of ordered) {
    const lower = Math.max(previousUpper, Number(tier.from_units) || 0);
    const upper = tier.to_units === null ? Infinity : Number(tier.to_units);
    const bandWidth = Math.max(0, upper - lower);
    const unitsInTier = Math.min(remaining, bandWidth);
    const rate = Math.max(0, Number(tier.rate_pct) || 0);
    const royalty = round2((unitsInTier * rate) / 100);
    total += royalty;
    breakdown.push({
      from_units: lower,
      to_units: tier.to_units,
      units_in_tier: unitsInTier,
      rate_pct: rate,
      royalty,
    });
    remaining -= unitsInTier;
    previousUpper = upper;
  }

  return { total: round2(total), breakdown };
}

export interface StatementInput {
  basis: RoyaltyBasis;
  rate_pct?: number;
  fixed_fee?: number;
  gross_sales?: number;
  returns?: number;
  allowances?: number;
  units?: number;
  tiers?: RoyaltyTier[];
}

/** Compute the earned royalty for a single statement period. */
export function royaltyForStatement(input: StatementInput): number {
  const basis = input.basis;
  if (basis === 'fixed') {
    return round2(Math.max(0, Number(input.fixed_fee) || 0));
  }
  if (basis === 'units') {
    const units = Math.max(0, Number(input.units) || 0);
    const rate = Math.max(0, Number(input.rate_pct) || 0);
    return round2((units * rate) / 100);
  }
  if (basis === 'gross_sales') {
    const gross = Math.max(0, Number(input.gross_sales) || 0);
    const rate = Math.max(0, Number(input.rate_pct) || 0);
    return round2((gross * rate) / 100);
  }
  // net_sales (default)
  if (input.tiers && input.tiers.length > 0) {
    return tieredRoyalty(Number(input.units) || 0, input.tiers).total;
  }
  const net = netSales(
    Number(input.gross_sales) || 0,
    Number(input.returns) || 0,
    Number(input.allowances) || 0,
  );
  const rate = Math.max(0, Number(input.rate_pct) || 0);
  return round2((net * rate) / 100);
}

/**
 * Minimum annual guarantee shortfall: the amount still owed when earned royalty
 * for the period is below the guaranteed minimum. Never negative.
 */
export function minimumGuaranteeShortfall(
  earnedRoyalty: number,
  minimumGuarantee: number,
): number {
  const earned = Math.max(0, Number(earnedRoyalty) || 0);
  const minimum = Math.max(0, Number(minimumGuarantee) || 0);
  return round2(Math.max(0, minimum - earned));
}

export interface RecoupmentResult {
  /** Royalty actually payable in cash this period. */
  payable: number;
  /** Portion of the royalty consumed to recover the unrecouped advance. */
  recouped: number;
  /** Advance balance carried forward to the next period. */
  carried_forward: number;
}

/**
 * Recoup an unearned advance against the royalty due. The advance is recovered
 * first; only the excess is paid in cash. The carried balance never goes below
 * zero.
 */
export function advanceRecoupment(
  advanceBalance: number,
  royaltyDue: number,
): RecoupmentResult {
  const balance = Math.max(0, Number(advanceBalance) || 0);
  const due = Math.max(0, Number(royaltyDue) || 0);
  const recouped = round2(Math.min(balance, due));
  const payable = round2(Math.max(0, due - recouped));
  const carried = round2(Math.max(0, balance - recouped));
  return { payable, recouped, carried_forward: carried };
}

/** Format a YYYY-MM period from any parseable date. */
export function periodOf(date: string | Date): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 7) : '';
}

export interface StatementSummary {
  royalty_earned: number;
  minimum_shortfall: number;
  recouped: number;
  net_payable: number;
}

export function summarizeStatement(input: {
  royalty_earned: number;
  minimum_guarantee?: number;
  advance_balance?: number;
}): StatementSummary {
  const earned = round2(Math.max(0, Number(input.royalty_earned) || 0));
  const shortfall = minimumGuaranteeShortfall(
    earned,
    Number(input.minimum_guarantee) || 0,
  );
  const due = round2(earned + shortfall);
  const recoup = advanceRecoupment(Number(input.advance_balance) || 0, due);
  return {
    royalty_earned: earned,
    minimum_shortfall: shortfall,
    recouped: recoup.recouped,
    net_payable: recoup.payable,
  };
}