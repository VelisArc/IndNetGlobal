import { applyLadder, attainmentPercent, canTransition, cumulativeAmount, isWithinPeriod, netCommission, normalizeTiers, periodKey, periodWindow, qualifyingAmount, round, CommissionTierRow } from './commission-math.util';

const tier = (
  id: string,
  lower: number,
  upper: number | null,
  rate: number,
  accelerator = 0,
  label = '',
): CommissionTierRow =>
  ({
    id,
    lower_bound: lower,
    upper_bound: upper,
    rate_percent: rate,
    accelerator_percent: accelerator,
    label,
  }) as unknown as CommissionTierRow;

describe('commission math', () => {
  describe('round', () => {
    it('is deterministic', () => {
      expect(round(0.1 + 0.2, 2)).toBe(0.3);
      expect(round(1234.5678, 2)).toBe(1234.57);
    });
  });

  describe('attainmentPercent', () => {
    it('computes attained / quota', () => {
      expect(attainmentPercent({ qualifying_amount: 750_000, quota_amount: 1_000_000 })).toBe(75);
    });

    it('reports 100% when no quota is set rather than dividing by zero', () => {
      expect(attainmentPercent({ qualifying_amount: 0, quota_amount: 0 })).toBe(100);
    });

    it('allows attainment above 100', () => {
      expect(attainmentPercent({ qualifying_amount: 1_500_000, quota_amount: 1_000_000 })).toBe(150);
    });
  });

  describe('qualifyingAmount', () => {
    const deals = [
      { amount: 1000, stage: 'closed_won', probability: 100 },
      { amount: 2000, stage: 'closed_won', probability: 60 },
      { amount: 3000, stage: 'negotiation', probability: 70 },
      { amount: 0, stage: 'closed_won', probability: 100 },
    ];

    it('counts closed-won value for gross_revenue', () => {
      expect(qualifyingAmount(deals, 'gross_revenue')).toBe(3000);
    });

    it('discounts by probability for weighted_revenue', () => {
      expect(qualifyingAmount(deals, 'weighted_revenue')).toBe(2200);
    });

    it('counts open pipeline for pipeline_value', () => {
      expect(qualifyingAmount(deals, 'pipeline_value')).toBe(3000);
    });

    it('ignores unknown or negative amounts', () => {
      expect(qualifyingAmount([{ amount: -5, stage: 'closed_won' }], 'gross_revenue')).toBe(0);
      expect(qualifyingAmount([{ amount: Number.NaN, stage: 'closed_won' }], 'gross_revenue')).toBe(0);
    });
  });

  describe('normalizeTiers', () => {
    it('sorts ascending by lower bound', () => {
      const ordered = normalizeTiers([tier('b', 100, null, 10), tier('a', 0, 100, 5)]);
      expect(ordered.map((entry) => entry.id)).toEqual(['a', 'b']);
    });
  });

  describe('applyLadder', () => {
    it('pays a single rate below the first accelerator', () => {
      const result = applyLadder(1_000_000, 80, [tier('a', 0, 100, 5)]);
      expect(result.gross_amount).toBe(50_000);
      expect(result.slices).toHaveLength(1);
    });

    it('splits the pool between graduated bands', () => {
      // 150% attainment: 100 percentage points at 5% and 50 at an accelerated 8%.
      const result = applyLadder(1_000_000, 150, [
        tier('a', 0, 100, 5),
        tier('b', 100, null, 6, 2),
      ]);
      // (1,000,000 * 100/150) * 5%  = 33,333.33
      // (1,000,000 *  50/150) * 8%  = 26,666.67
      expect(result.gross_amount).toBeCloseTo(60_000, 1);
      expect(result.slices).toHaveLength(2);
    });

    it('earns nothing with zero attainment', () => {
      expect(applyLadder(1_000_000, 0, [tier('a', 0, null, 10)]).gross_amount).toBe(0);
    });

    it('earns nothing with no tiers', () => {
      expect(applyLadder(1_000_000, 150, []).gross_amount).toBe(0);
    });

    it('earns nothing with no revenue', () => {
      expect(applyLadder(0, 150, [tier('a', 0, null, 10)]).gross_amount).toBe(0);
    });

    it('splits the pool across every band the attainment passes through', () => {
      const result = applyLadder(600_000, 120, [
        tier('a', 0, 80, 5),
        tier('b', 80, 100, 6),
        tier('c', 100, null, 8, 2),
      ]);
      // The qualifying pool is split in proportion to the attainment inside
      // each band: 80/120 at 5%, 20/120 at 6% and 20/120 at 10%.
      expect(result.gross_amount).toBeCloseTo(36_000, 1);
      expect(result.slices.map((slice) => slice.tier_id)).toEqual(['a', 'b', 'c']);
      expect(result.slices[2].attainment_share).toBe(20);
    });

    it('reports the attainment share of every band', () => {
      const result = applyLadder(100_000, 130, [tier('a', 0, 100, 5), tier('b', 100, null, 10)]);
      expect(result.slices[0].attainment_share).toBe(100);
      expect(result.slices[1].attainment_share).toBe(30);
    });
  });

  describe('netCommission', () => {
    it('applies credits and debits then floors at zero', () => {
      expect(netCommission(1000, 250, 100)).toEqual({
        adjustment_amount: 250,
        clawback_amount: 100,
        net_amount: 1150,
      });
    });

    it('never pays a negative amount', () => {
      expect(netCommission(1000, -500, 900).net_amount).toBe(0);
    });
  });

  describe('cumulativeAmount', () => {
    it('sums a series safely', () => {
      expect(cumulativeAmount([100, 200.25, 0.01])).toBe(300.26);
    });
  });

  describe('canTransition', () => {
    it('allows forward moves only', () => {
      expect(canTransition('draft', 'approved')).toBe(true);
      expect(canTransition('approved', 'paid')).toBe(true);
      expect(canTransition('draft', 'paid')).toBe(false);
      expect(canTransition('paid', 'cancelled')).toBe(false);
    });
  });

  describe('period helpers', () => {
    it('formats a YYYY-MM key', () => {
      expect(periodKey(new Date(Date.UTC(2026, 10, 29)))).toBe('2026-11');
    });

    it('builds an inclusive/exclusive window', () => {
      const { start, end } = periodWindow('2026-02');
      expect(start.toISOString().slice(0, 10)).toBe('2026-02-01');
      expect(end.toISOString().slice(0, 10)).toBe('2026-03-01');
    });

    it('rejects a malformed period', () => {
      expect(() => periodWindow('2026-13')).toThrow();
      expect(() => periodWindow('nope')).toThrow();
    });

    it('tests membership including the final day', () => {
      expect(isWithinPeriod(new Date(Date.UTC(2026, 1, 28, 23, 59)), '2026-02')).toBe(true);
      expect(isWithinPeriod(new Date(Date.UTC(2026, 2, 1)), '2026-02')).toBe(false);
      expect(isWithinPeriod(null, '2026-02')).toBe(false);
    });
  });
});