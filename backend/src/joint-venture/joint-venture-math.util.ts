/**
 * Pure joint-venture arithmetic: ownership validation, profit/loss allocation by
 * ownership share, equity-method income, and distribution capacity. Deterministic
 * with no Nest or database dependency so the allocation rules can be tested
 * exhaustively.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface OwnershipCheck {
  total_pct: number;
  balanced: boolean;
  difference_pct: number;
  count: number;
}

/**
 * Ownership percentages must sum to 100 within a small tolerance. Negative or
 * non-finite entries are ignored for the balance check but reported via count.
 */
export function validateOwnership(ownershipPcts: number[], tolerance = 0.01): OwnershipCheck {
  const clean = (ownershipPcts || [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  const total = clean.reduce((sum, value) => sum + value, 0);
  const difference = round2(100 - total);
  return {
    total_pct: round2(total),
    balanced: Math.abs(difference) <= tolerance,
    difference_pct: difference,
    count: clean.length,
  };
}

/**
 * Allocate an amount to partners in proportion to ownership. The final partner
 * absorbs the rounding residual so allocations sum exactly to the amount.
 */
export function allocateByOwnership(amount: number, ownershipPcts: number[]): number[] {
  const ownership = (ownershipPcts || []).map((value) => Math.max(0, Number(value) || 0));
  const total = ownership.reduce((sum, value) => sum + value, 0);
  const value = Number(amount) || 0;
  if (ownership.length === 0) return [];
  if (total <= 0) {
    const even = round2(value / ownership.length);
    const result = ownership.map(() => even);
    const diff = round2(value - even * ownership.length);
    result[0] = round2(result[0] + diff);
    return result;
  }
  const result = ownership.map((pct) => round2((pct / total) * value));
  const allocated = round2(result.reduce((sum, part) => sum + part, 0));
  result[result.length - 1] = round2(result[result.length - 1] + (value - allocated));
  return result;
}

/** Equity-method income: the investor's ownership share of venture net income. */
export function equityMethodShare(ventureNetIncome: number, ownershipPct: number): number {
  const pct = Math.max(0, Number(ownershipPct) || 0);
  return round2((pct / 100) * (Number(ventureNetIncome) || 0));
}

/** Goodwill-free equity-method carrying amount roll-forward. */
export function equityCarryingAmount(
  openingCarrying: number,
  shareOfProfit: number,
  dividendsReceived: number,
  impairments = 0,
): number {
  return round2(
    Math.max(0, Number(openingCarrying) || 0) +
      (Number(shareOfProfit) || 0) -
      Math.max(0, Number(dividendsReceived) || 0) -
      Math.max(0, Number(impairments) || 0),
  );
}

/** Maximum distributable to a partner given retained earnings and ownership. */
export function distributionCapacity(
  retainedEarnings: number,
  ownershipPct: number,
): number {
  const pct = Math.max(0, Number(ownershipPct) || 0);
  return round2((pct / 100) * Math.max(0, Number(retainedEarnings) || 0));
}

export interface DistributionAllocation {
  partner_index: number;
  ownership_pct: number;
  amount: number;
}

/** Per-partner distribution schedule for a declared total. */
export function buildDistributionSchedule(
  totalAmount: number,
  ownershipPcts: number[],
): DistributionAllocation[] {
  const amounts = allocateByOwnership(totalAmount, ownershipPcts);
  return amounts.map((amount, index) => ({
    partner_index: index,
    ownership_pct: round2(Number(ownershipPcts[index]) || 0),
    amount,
  }));
}

export interface JointVentureSummary {
  partners: number;
  ownership_total_pct: number;
  ownership_balanced: boolean;
  contributed_capital: number;
  committed_capital: number;
  funding_gap: number;
  distributable: number;
}

export function summariseVenture(input: {
  ownershipPcts: number[];
  contributedCapital: number;
  committedCapital: number;
  retainedEarnings: number;
}): JointVentureSummary {
  const ownership = validateOwnership(input.ownershipPcts);
  const contributed = round2(input.contributedCapital || 0);
  const committed = round2(input.committedCapital || 0);
  return {
    partners: ownership.count,
    ownership_total_pct: ownership.total_pct,
    ownership_balanced: ownership.balanced,
    contributed_capital: contributed,
    committed_capital: committed,
    funding_gap: round2(Math.max(0, committed - contributed)),
    distributable: round2(Math.max(0, input.retainedEarnings || 0)),
  };
}