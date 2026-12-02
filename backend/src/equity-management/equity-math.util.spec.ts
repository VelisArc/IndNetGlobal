import {
  allocateDividend,
  dividendTotals,
  largestRemainderCents,
  ownershipPct,
  roundedTotals,
  totalShares,
} from './equity-math.util';

describe('equity math', () => {
  it('distributes cents by largest remainder with an exact sum', () => {
    expect(largestRemainderCents([1, 1, 1], 100)).toEqual([34, 33, 33]);
    expect(largestRemainderCents([1, 1, 1], 100).reduce((a, b) => a + b, 0)).toBe(100);
    expect(largestRemainderCents([0, 0], 5)).toEqual([3, 2]);
    expect(largestRemainderCents([], 100)).toEqual([]);
  });

  it('allocates a dividend proportionally in cents', () => {
    const rows = allocateDividend([100, 200, 300], 10, 10);
    expect(rows.map((r) => r.gross)).toEqual([1000, 2000, 3000]);
    expect(rows.map((r) => r.withholding)).toEqual([100, 200, 300]);
    expect(rows.map((r) => r.net)).toEqual([900, 1800, 2700]);
  });

  it('reconciles allocation totals exactly', () => {
    const rows = allocateDividend([1, 1, 1], 3.33, 12.5);
    const totals = roundedTotals(rows);
    const grossSum = Math.round(3.33 * 3 * 100) / 100;
    expect(totals.gross).toBe(grossSum);
    expect(totals.net).toBe(Math.round((totals.gross - totals.withholding) * 100) / 100);
    const rawSum = rows.reduce((sum, r) => sum + Math.round(r.net * 100), 0);
    expect(rawSum).toBe(Math.round(totals.net * 100));
  });

  it('handles a zero withholding rate', () => {
    const rows = allocateDividend([50, 50], 100, 0);
    expect(rows.every((r) => r.withholding === 0)).toBe(true);
    expect(rows[0].net).toBe(5000);
  });

  it('computes total shares and ownership percentage', () => {
    expect(totalShares([100, 200, 300])).toBe(600);
    expect(ownershipPct(150, 600)).toBe(25);
    expect(ownershipPct(100, 0)).toBe(0);
  });

  it('sums raw dividend totals', () => {
    const rows = allocateDividend([100, 300], 10, 10);
    const totals = dividendTotals(rows);
    expect(totals.gross).toBe(4000);
    expect(totals.withholding).toBe(400);
    expect(totals.net).toBe(3600);
  });
});