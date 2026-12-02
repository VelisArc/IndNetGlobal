import {
  addMonthsIso,
  buildSchedule,
  classifyLease,
  initialRouAsset,
  leaseSummary,
  monthlyRate,
  monthsBetween,
  periodOf,
  presentValue,
  round2,
  terminationGainLoss,
} from './lease-math.util';

describe('lease math', () => {
  it('counts inclusive whole months', () => {
    expect(monthsBetween('2026-01-15', '2026-12-15')).toBe(12);
    expect(monthsBetween('2026-12-15', '2026-01-15')).toBe(0);
  });

  it('clamps add-months to the last valid day', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2026-01-15', 12)).toBe('2027-01-15');
  });

  it('derives the monthly effective rate', () => {
    expect(monthlyRate(12)).toBeCloseTo(0.00948879, 7);
    expect(monthlyRate(0)).toBe(0);
  });

  it('computes present value of an annuity', () => {
    expect(presentValue(1000, 0, 12)).toBe(12000);
    const discounted = presentValue(1000, monthlyRate(12), 12);
    expect(discounted).toBeGreaterThan(11000);
    expect(discounted).toBeLessThan(12000);
  });

  it('builds the right-of-use asset from measurement components', () => {
    expect(initialRouAsset(10000, 500, 300, 200)).toBe(11000);
    expect(initialRouAsset(-100, 500)).toBe(500);
  });

  it('classifies finance, short-term and low-value leases', () => {
    expect(
      classifyLease({
        present_value: 9500,
        fair_value: 10000,
        term_months: 60,
        useful_life_months: 72,
      }),
    ).toBe('finance');
    expect(
      classifyLease({
        present_value: 1000,
        fair_value: 10000,
        term_months: 12,
        useful_life_months: 60,
      }),
    ).toBe('short_term');
    expect(
      classifyLease({
        present_value: 1000,
        fair_value: 10000,
        term_months: 36,
        useful_life_months: 60,
        low_value: true,
      }),
    ).toBe('low_value');
    expect(
      classifyLease({
        present_value: 4000,
        fair_value: 10000,
        term_months: 36,
        useful_life_months: 60,
      }),
    ).toBe('operating');
  });

  it('amortises the liability to zero by the final period', () => {
    const rows = buildSchedule({
      start_date: '2026-01-31',
      months: 12,
      payment: 1000,
      annual_rate_pct: 12,
      rou_asset: 12000,
    });
    expect(rows).toHaveLength(12);
    expect(rows[0].period).toBe('2026-01');
    expect(rows[0].interest).toBeGreaterThan(0);
    expect(rows[11].closing_liability).toBe(0);
    expect(rows[11].rou_closing).toBe(0);
    expect(summaryRows(rows).outstanding_liability).toBe(0);
  });

  it('keeps a residual ROU when the useful life exceeds the term', () => {
    const rows = buildSchedule({
      start_date: '2026-01-15',
      months: 12,
      payment: 1000,
      annual_rate_pct: 0,
      rou_asset: 12000,
      depreciation_life_months: 60,
    });
    expect(rows[11].rou_closing).toBe(9600);
  });

  it('handles a zero-interest lease deterministically', () => {
    const rows = buildSchedule({
      start_date: '2026-01-15',
      months: 6,
      payment: 500,
      annual_rate_pct: 0,
      rou_asset: 3000,
    });
    expect(rows.every((row) => row.interest === 0)).toBe(true);
    expect(rows.every((row) => row.principal === 500)).toBe(true);
    expect(rows[5].closing_liability).toBe(0);
  });

  it('recognises gain or loss on termination', () => {
    expect(terminationGainLoss(9000, 10000)).toBe(1000);
    expect(terminationGainLoss(10000, 9000)).toBe(-1000);
  });

  it('summarises a schedule', () => {
    const rows = buildSchedule({
      start_date: '2026-01-15',
      months: 3,
      payment: 100,
      annual_rate_pct: 0,
      rou_asset: 300,
    });
    const summary = leaseSummary(rows);
    expect(summary.periods).toBe(3);
    expect(summary.total_interest).toBe(0);
    expect(summary.total_principal).toBe(300);
    expect(summary.total_depreciation).toBe(300);
    expect(summary.rou_net).toBe(0);
  });

  it('formats a period from a date', () => {
    expect(periodOf('2026-11-30T10:00:00Z')).toBe('2026-11');
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});

function summaryRows(rows: ReturnType<typeof buildSchedule>) {
  return leaseSummary(rows);
}
