import {
  adjustmentTotal,
  computeCommission,
  computeLine,
  payable,
  payoutBatchTotal,
  reconcile,
  round2,
  summarize,
} from './settlement-math.util';

describe('settlement math', () => {
  it('computes commission and rounds once', () => {
    expect(computeCommission(1000, 12.5)).toBe(125);
    expect(computeCommission(333.33, 10)).toBe(33.33);
    expect(computeCommission(-100, 10)).toBe(0);
  });

  it('clamps the commission rate to 0..100', () => {
    expect(computeCommission(1000, 150)).toBe(1000);
    expect(computeCommission(1000, -5)).toBe(0);
  });

  it('computes a line net from gross and commission', () => {
    const line = computeLine({ order_ref: 'ORD-1', gross_amount: 1000, commission_rate_pct: 15 });
    expect(line.commission_amount).toBe(150);
    expect(line.net_amount).toBe(850);
  });

  it('sums signed adjustments by type', () => {
    const total = adjustmentTotal([
      { type: 'refund', amount: 100 },
      { type: 'chargeback', amount: 50 },
      { type: 'bonus', amount: 200 },
      { type: 'penalty', amount: 25 },
      { type: 'correction', amount: -10 },
    ]);
    expect(total).toBe(15);
  });

  it('summarises lines and adjustments into a payable', () => {
    const lines = [
      computeLine({ order_ref: 'A', gross_amount: 1000, commission_rate_pct: 10 }),
      computeLine({ order_ref: 'B', gross_amount: 500, commission_rate_pct: 10 }),
    ];
    const summary = summarize(lines, [{ type: 'refund', amount: 50 }]);
    expect(summary.gross).toBe(1500);
    expect(summary.commission).toBe(150);
    expect(summary.adjustments).toBe(-50);
    expect(summary.net).toBe(1300);
  });

  it('reconciles control totals within a one-cent tolerance', () => {
    const ok = reconcile({
      expected_gross: 1500,
      line_gross: 1500,
      expected_commission: 150,
      line_commission: 150,
    });
    expect(ok.balanced).toBe(true);
    const off = reconcile({
      expected_gross: 1500,
      line_gross: 1499.5,
      expected_commission: 150,
      line_commission: 150,
    });
    expect(off.balanced).toBe(false);
    expect(off.gross_delta).toBe(0.5);
  });

  it('totals a payout batch', () => {
    const batch = payoutBatchTotal([100.5, 200, 50]);
    expect(batch.count).toBe(3);
    expect(batch.amount).toBe(350.5);
  });

  it('floors a negative payable at zero', () => {
    expect(payable(-100)).toBe(0);
    expect(payable(250.75)).toBe(250.75);
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
  });
});