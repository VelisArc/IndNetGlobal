import {
  compaRatio,
  allocateBonusPool,
  benefitsCost,
  salaryRangeAudit,
  meritIncrease,
} from './compensation-math.util';

describe('compensation math', () => {
  describe('compaRatio', () => {
    it('computes compa-ratio and penetration', () => {
      const r = compaRatio({ salary: 800000, min: 500000, mid: 750000, max: 1000000 });
      expect(r.compaRatio).toBeCloseTo(1.0667, 2);
      expect(r.bandPenetrationPct).toBe(60);
      expect(r.withinBand).toBe(true);
    });
    it('detects out-of-band', () => {
      const r = compaRatio({ salary: 200000, min: 500000, mid: 750000, max: 1000000 });
      expect(r.withinBand).toBe(false);
    });
  });

  describe('allocateBonusPool', () => {
    it('distributes pool proportionally', () => {
      const r = allocateBonusPool({ poolAmount: 100000, allocations: [{ employeeId: 'a', weight: 2 }, { employeeId: 'b', weight: 3 }] });
      expect(r.allocations[0].amount).toBe(40000);
      expect(r.allocations[1].amount).toBe(60000);
    });
  });

  describe('benefitsCost', () => {
    it('aggregates cost', () => {
      const r = benefitsCost({ enrollments: [{ employerContribution: 1000, employeeContribution: 200 }, { employerContribution: 500, employeeContribution: 100 }] });
      expect(r.totalEmployerCost).toBe(1500);
      expect(r.totalCost).toBe(1800);
      expect(r.count).toBe(2);
    });
  });

  describe('salaryRangeAudit', () => {
    it('audits salaries against band', () => {
      const r = salaryRangeAudit({ min: 500000, max: 1000000, salaries: [400000, 700000, 1100000] });
      expect(r.belowMin).toBe(1);
      expect(r.withinRange).toBe(1);
      expect(r.aboveMax).toBe(1);
      expect(r.pctWithinRange).toBe(33.33);
    });
  });

  describe('meritIncrease', () => {
    it('computes merit increase', () => {
      const r = meritIncrease({ rating: 4, baseIncreasePct: 5, performanceMultiplier: 1.5 });
      expect(r.increasePct).toBe(7.5);
    });
  });
});
