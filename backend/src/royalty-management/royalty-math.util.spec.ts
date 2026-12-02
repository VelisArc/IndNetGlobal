import {
  advanceRecoupment,
  minimumGuaranteeShortfall,
  netSales,
  periodOf,
  round2,
  royaltyForStatement,
  summarizeStatement,
  tieredRoyalty,
} from './royalty-math.util';

describe('royalty math', () => {
  it('derives net sales after returns and allowances', () => {
    expect(netSales(10000, 500, 300)).toBe(9200);
    expect(netSales(1000, 2000)).toBe(0);
    expect(netSales(-50)).toBe(0);
  });

  it('applies a flat rate to net sales', () => {
    expect(royaltyForStatement({ basis: 'net_sales', rate_pct: 10, gross_sales: 10000, returns: 1000 })).toBe(900);
  });

  it('applies a flat rate to gross sales', () => {
    expect(royaltyForStatement({ basis: 'gross_sales', rate_pct: 5, gross_sales: 20000, returns: 5000 })).toBe(1000);
  });

  it('applies a per-unit rate', () => {
    expect(royaltyForStatement({ basis: 'units', rate_pct: 2.5, units: 400 })).toBe(10);
  });

  it('applies a fixed fee per period', () => {
    expect(royaltyForStatement({ basis: 'fixed', fixed_fee: 5000, gross_sales: 999999 })).toBe(5000);
  });

  it('computes progressive tiered royalties across bands', () => {
    const tiers = [
      { from_units: 0, to_units: 1000, rate_pct: 5 },
      { from_units: 1000, to_units: 5000, rate_pct: 3 },
      { from_units: 5000, to_units: null, rate_pct: 1 },
    ];
    // 2000 units: 1000*5% + 1000*3% = 50 + 30 = 80
    const result = tieredRoyalty(2000, tiers);
    expect(result.total).toBe(80);
    expect(result.breakdown[0].units_in_tier).toBe(1000);
    expect(result.breakdown[1].units_in_tier).toBe(1000);
    expect(result.breakdown[2].units_in_tier).toBe(0);
  });

  it('extends the top tier without an upper bound', () => {
    const tiers = [
      { from_units: 0, to_units: 1000, rate_pct: 5 },
      { from_units: 1000, to_units: null, rate_pct: 2 },
    ];
    // 3000 units: 1000*5% + 2000*2% = 50 + 40 = 90
    expect(tieredRoyalty(3000, tiers).total).toBe(90);
  });

  it('reports the minimum guarantee shortfall only when short', () => {
    expect(minimumGuaranteeShortfall(2000, 5000)).toBe(3000);
    expect(minimumGuaranteeShortfall(6000, 5000)).toBe(0);
  });

  it('recoups an advance before paying cash', () => {
    expect(advanceRecoupment(3000, 5000)).toEqual({
      payable: 2000,
      recouped: 3000,
      carried_forward: 0,
    });
    expect(advanceRecoupment(8000, 5000)).toEqual({
      payable: 0,
      recouped: 5000,
      carried_forward: 3000,
    });
  });

  it('never lets the carried advance balance go negative', () => {
    expect(advanceRecoupment(0, 4000).carried_forward).toBe(0);
  });

  it('summarises a statement with shortfall and recoupment', () => {
    const summary = summarizeStatement({
      royalty_earned: 2000,
      minimum_guarantee: 5000,
      advance_balance: 1000,
    });
    // due = 2000 + 3000 shortfall = 5000; recoup 1000 -> payable 4000
    expect(summary.royalty_earned).toBe(2000);
    expect(summary.minimum_shortfall).toBe(3000);
    expect(summary.recouped).toBe(1000);
    expect(summary.net_payable).toBe(4000);
  });

  it('formats a period from a date', () => {
    expect(periodOf('2026-11-30T10:00:00Z')).toBe('2026-11');
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});