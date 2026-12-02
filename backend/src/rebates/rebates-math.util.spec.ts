import {
  calculateRebate,
  isTierQualified,
  highestReachedRate,
  prorateAccrual,
  allocateRebate,
  roundMoney,
  RebateTier,
} from './rebates-math.util';

const TIERS: RebateTier[] = [
  { from: 0, to: 100000, rate: 0.01 },
  { from: 100000, to: 500000, rate: 0.02 },
  { from: 500000, rate: 0.03 },
];

describe('rebates-math', () => {
  describe('calculateRebate', () => {
    it('returns zero for no eligible spend', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 0 });
      expect(r.earned).toBe(0);
      expect(r.effectiveRate).toBe(0);
      expect(r.capped).toBe(false);
    });

    it('applies only the first progressive bracket', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 50000 });
      expect(r.earned).toBe(500); // 50,000 * 1%
      expect(r.tierBreakdown).toHaveLength(1);
    });

    it('splits spend across progressive brackets', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 200000 });
      // 100,000 * 1% + 100,000 * 2% = 1,000 + 2,000 = 3,000
      expect(r.earned).toBe(3000);
      expect(r.tierBreakdown).toHaveLength(2);
    });

    it('handles the open-ended top tier', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 1000000 });
      // 100,000*1% + 400,000*2% + 500,000*3% = 1,000 + 8,000 + 15,000 = 24,000
      expect(r.earned).toBe(24000);
      expect(r.tierBreakdown).toHaveLength(3);
    });

    it('flat mode applies the highest reached rate to all spend', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 200000, tierMode: 'flat' });
      expect(r.earned).toBe(4000); // 200,000 * 2%
    });

    it('enforces the cap and reports remaining', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 200000, cap: 1500 });
      expect(r.earned).toBe(1500);
      expect(r.capped).toBe(true);
      expect(r.remaining).toBe(1500);
    });

    it('subtracts already accrued amount', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 200000, alreadyAccrued: 1000 });
      expect(r.earned).toBe(2000);
    });

    it('never earns a negative amount', () => {
      const r = calculateRebate({ tiers: TIERS, eligibleSpend: 1000, alreadyAccrued: 5000 });
      expect(r.earned).toBe(0);
    });

    it('ignores malformed tiers', () => {
      const r = calculateRebate({
        tiers: [{ from: -10, rate: 0.5 }, { from: 0, rate: 0.01 }],
        eligibleSpend: 1000,
      });
      expect(r.earned).toBe(10);
    });
  });

  describe('tier helpers', () => {
    it('detects tier qualification', () => {
      expect(isTierQualified(TIERS, 0)).toBe(true); // first tier starts at 0
      expect(isTierQualified(TIERS, 500000)).toBe(true);
    });

    it('returns the highest reached rate', () => {
      expect(highestReachedRate(TIERS, 50000)).toBe(0.01);
      expect(highestReachedRate(TIERS, 200000)).toBe(0.02);
      expect(highestReachedRate(TIERS, 900000)).toBe(0.03);
    });
  });

  describe('prorateAccrual', () => {
    it('prorates linearly and clamps progress', () => {
      expect(prorateAccrual(1000, 0.5)).toBe(500);
      expect(prorateAccrual(1000, 2)).toBe(1000);
      expect(prorateAccrual(1000, -1)).toBe(0);
    });
  });

  describe('allocateRebate', () => {
    it('splits by spend share with an exact total', () => {
      const parts = allocateRebate(100, [
        { supplierId: 'a', spend: 300 },
        { supplierId: 'b', spend: 100 },
      ]);
      expect(parts[0].amount).toBe(75);
      expect(parts[1].amount).toBe(25);
      expect(parts.reduce((s, p) => s + p.amount, 0)).toBe(100);
    });

    it('returns an empty list for zero contributions', () => {
      expect(allocateRebate(100, [{ supplierId: 'a', spend: 0 }])).toEqual([]);
    });
  });

  describe('roundMoney', () => {
    it('rounds to two decimals', () => {
      expect(roundMoney(1.005)).toBe(1.01);
      expect(roundMoney(10)).toBe(10);
    });
  });
});
