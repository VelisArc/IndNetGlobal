/**
 * Pure equity and dividend arithmetic. Deterministic and free of Nest or
 * database dependencies so allocation, withholding and ownership rules can be
 * tested exhaustively. All money is reconciled in integer cents.
 */

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Distribute an integer number of cents across buckets in proportion to their
 * weights using the largest-remainder method, so the parts always sum exactly
 * to the total. Non-positive weights receive nothing; a zero total weight is
 * split as evenly as possible.
 */
export function largestRemainderCents(weights: number[], totalCents: number): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const total = Math.round(Number(totalCents) || 0);
  const safe = weights.map((weight) => Math.max(0, Number(weight) || 0));
  const weightSum = safe.reduce((sum, value) => sum + value, 0);
  if (weightSum <= 0) {
    const base = Math.floor(total / count);
    const result = new Array(count).fill(base);
    let remainder = total - base * count;
    for (let index = 0; remainder > 0; index += 1, remainder -= 1) {
      result[index % count] += 1;
    }
    return result;
  }
  const exact = safe.map((weight) => (weight / weightSum) * total);
  const floors = exact.map((value) => Math.floor(value));
  const allocated = floors.reduce((sum, value) => sum + value, 0);
  const remainder = total - allocated;
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const result = floors.slice();
  for (let step = 0; step < remainder; step += 1) {
    result[order[step % count].index] += 1;
  }
  return result;
}

export interface DividendAllocation {
  shares: number;
  gross: number;
  withholding: number;
  net: number;
}

/**
 * Allocate a dividend across shareholders by share count. Gross, withholding and
 * net are each reconciled in cents so the allocations sum exactly to the totals.
 */
export function allocateDividend(
  shares: number[],
  amountPerShare: number,
  withholdingPct: number,
): DividendAllocation[] {
  const rate = Math.min(100, Math.max(0, Number(withholdingPct) || 0));
  const perShare = Number(amountPerShare) || 0;
  const safeShares = shares.map((value) => Math.max(0, Math.trunc(Number(value) || 0)));
  const totalShares = safeShares.reduce((sum, value) => sum + value, 0);
  const totalGrossCents = Math.round(totalShares * perShare * 100);
  const grossCents = largestRemainderCents(safeShares, totalGrossCents);
  const totalWithholdingCents = Math.round((totalGrossCents * rate) / 100);
  const withholdingCents = largestRemainderCents(grossCents, totalWithholdingCents);
  return safeShares.map((value, index) => ({
    shares: value,
    gross: grossCents[index] / 100,
    withholding: withholdingCents[index] / 100,
    net: (grossCents[index] - withholdingCents[index]) / 100,
  }));
}

export function totalShares(shares: number[]): number {
  return (shares || []).reduce(
    (sum, value) => sum + Math.max(0, Math.trunc(Number(value) || 0)),
    0,
  );
}

export function ownershipPct(shares: number, total: number): number {
  const base = Number(total) || 0;
  if (base <= 0) return 0;
  return round4((Math.max(0, Number(shares) || 0) / base) * 100);
}

export function dividendTotals(allocations: DividendAllocation[]) {
  return (allocations || []).reduce(
    (acc, row) => ({
      gross: acc.gross + (Number(row.gross) || 0),
      withholding: acc.withholding + (Number(row.withholding) || 0),
      net: acc.net + (Number(row.net) || 0),
    }),
    { gross: 0, withholding: 0, net: 0 },
  );
}

export function roundedTotals(allocations: DividendAllocation[]) {
  const totals = dividendTotals(allocations);
  return {
    gross: round2(totals.gross),
    withholding: round2(totals.withholding),
    net: round2(totals.net),
  };
}