import {
  clamp,
  decliningBalanceMonthly,
  depreciableBase,
  impairmentCharge,
  disposalImpact,
  periodCharge,
  round,
  straightLineAnnualRate,
  straightLineMonthly,
  unitsOfProductionMonthly,
} from './depreciation-math.util';

const SL = {
  cost: 1_000_000,
  salvage_value: 100_000,
  useful_life_months: 60,
  rate_percent: 20,
  method: 'straight_line' as const,
};

const DB = { ...SL, method: 'declining_balance' as const };
const UOP = {
  ...SL,
  method: 'units_of_production' as const,
  total_quantity: 50_000,
};

describe('depreciation math', () => {
  describe('round and clamp', () => {
    it('rounds to two decimals deterministically', () => {
      expect(round(0.1 + 0.2, 2)).toBe(0.3);
      expect(round(1234.5678, 2)).toBe(1234.57);
    });

    it('clamps into range', () => {
      expect(clamp(5, 0, 3)).toBe(3);
      expect(clamp(-5, 0, 3)).toBe(0);
      expect(clamp(Number.NaN, 1, 3)).toBe(1);
    });
  });

  describe('depreciableBase', () => {
    it('subtracts salvage from cost', () => {
      expect(depreciableBase(SL)).toBe(900_000);
    });

    it('never goes negative', () => {
      expect(
        depreciableBase({ ...SL, cost: 100_000, salvage_value: 150_000 }),
      ).toBe(0);
    });
  });

  describe('straightLineMonthly', () => {
    it('splits the depreciable base evenly', () => {
      expect(straightLineMonthly(SL)).toBe(15_000);
    });

    it('is zero for a non-depreciable asset', () => {
      expect(straightLineMonthly({ ...SL, useful_life_months: 0 })).toBe(0);
      expect(straightLineMonthly({ ...SL, cost: 0 })).toBe(0);
    });
  });

  describe('decliningBalanceMonthly', () => {
    it('charges a percentage of the remaining book value', () => {
      expect(decliningBalanceMonthly(DB)).toBe(200_000);
    });

    it('stops at the salvage value', () => {
      expect(
        decliningBalanceMonthly({ ...DB, cost: 110_000 }),
      ).toBe(10_000);
    });

    it('is zero once book value has reached salvage', () => {
      expect(decliningBalanceMonthly({ ...DB, cost: 100_000 })).toBe(0);
    });
  });

  describe('unitsOfProductionMonthly', () => {
    it('charges per unit produced', () => {
      expect(unitsOfProductionMonthly(UOP, 5_000)).toBe(90_000);
    });

    it('never exceeds the depreciable base', () => {
      expect(unitsOfProductionMonthly(UOP, 500_000)).toBe(900_000);
    });

    it('is zero with no production and no capacity', () => {
      expect(unitsOfProductionMonthly(UOP, 0)).toBe(0);
      expect(unitsOfProductionMonthly({ ...UOP, total_quantity: 0 }, 100)).toBe(0);
    });
  });

  describe('periodCharge', () => {
    it('charges the full straight-line slice at the start', () => {
      const first = periodCharge(SL, 0);
      expect(first.amount).toBe(15_000);
      expect(first.remaining_base).toBe(885_000);
      expect(first.fully_depreciated).toBe(false);
    });

    it('never lets accumulated depreciation pass the depreciable base', () => {
      // 59 charges of 15,000 = 885,000, leaving 15,000 of base.
      const last = periodCharge(SL, 885_000);
      expect(last.amount).toBe(15_000);
      expect(last.remaining_base).toBe(0);
      expect(last.fully_depreciated).toBe(true);
    });

    it('caps the final sliver instead of overshooting', () => {
      const capped = periodCharge(SL, 898_000);
      expect(capped.amount).toBe(2_000);
      expect(capped.fully_depreciated).toBe(true);
    });

    it('reports the life fraction including the charge just taken', () => {
      // 450,000 accumulated + a 15,000 charge = 465,000 of a 900,000 base.
      expect(periodCharge(SL, 450_000).life_fraction).toBeCloseTo(0.5167, 4);
      expect(periodCharge(SL, 900_000).life_fraction).toBe(1);
    });

    it('declining balance shrinks each period', () => {
      const month1 = periodCharge(DB, 0);
      const month2 = periodCharge(DB, month1.amount);
      expect(month2.amount).toBeLessThan(month1.amount);
    });

    it('charges nothing for a method of none', () => {
      expect(periodCharge({ ...SL, method: 'none' }, 0).amount).toBe(0);
    });
  });

  describe('disposalImpact', () => {
    it('recognises a loss when proceeds are below book value', () => {
      const result = disposalImpact(1_000_000, 400_000, 150_000);
      expect(result.book_value).toBe(600_000);
      expect(result.loss).toBe(450_000);
      expect(result.gain).toBe(0);
    });

    it('recognises a gain when proceeds exceed book value', () => {
      const result = disposalImpact(1_000_000, 900_000, 700_000);
      expect(result.book_value).toBe(100_000);
      expect(result.gain).toBe(600_000);
      expect(result.loss).toBe(0);
    });

    it('never reports a negative book value for over-accumulated assets', () => {
      expect(disposalImpact(500_000, 900_000, 0).book_value).toBe(0);
    });
  });

  describe('impairmentCharge', () => {
    it('reduces book value to the recoverable amount', () => {
      expect(impairmentCharge(800_000, 450_000)).toBe(350_000);
    });

    it('charges nothing when the asset is already recoverable', () => {
      expect(impairmentCharge(300_000, 400_000)).toBe(0);
    });
  });

  describe('straightLineAnnualRate', () => {
    it('converts a monthly life to an annual rate', () => {
      expect(straightLineAnnualRate(60)).toBe(20);
      expect(straightLineAnnualRate(0)).toBe(0);
    });
  });
});