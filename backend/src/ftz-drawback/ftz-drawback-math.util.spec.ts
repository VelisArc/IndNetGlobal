import {
  claimAging,
  drawbackAmount,
  filingDeadline,
  ftzSavingsVsDirectImport,
  invertedTariffBenefit,
  isLateFiling,
  lineTotal,
  netRecoveryAfterFees,
  round2,
  substitutionEligibility,
  utilizationPct,
  weightedAverageCost,
} from './ftz-drawback-math.util';

const asOf = new Date('2030-06-15T00:00:00.000Z');

describe('ftz-drawback-math.util', () => {
  describe('round2', () => {
    it('rounds half up to cents and swallows non-finite input', () => {
      expect(round2(10.005)).toBe(10.01);
      expect(round2(2.675)).toBe(2.68);
      expect(round2(NaN)).toBe(0);
      expect(round2(Infinity)).toBe(0);
    });
  });

  describe('drawbackAmount', () => {
    it('charges the rate against the export value only', () => {
      expect(drawbackAmount(10000, 3)).toBe(300);
      expect(drawbackAmount(1234.56, 2.5)).toBe(30.86);
    });

    it('returns zero for negative values or rates', () => {
      expect(drawbackAmount(-100, 5)).toBe(0);
      expect(drawbackAmount(100, -5)).toBe(0);
      expect(drawbackAmount(100, 0)).toBe(0);
    });
  });

  describe('lineTotal', () => {
    it('aggregates line drawback amounts and ignores null entries', () => {
      expect(
        lineTotal([
          { export_value: 1000, drawback_amount: 25.5 },
          { export_value: 500, drawback_amount: 12.25 },
          {},
        ]),
      ).toBe(37.75);
    });

    it('returns zero for an empty claim', () => {
      expect(lineTotal([])).toBe(0);
    });
  });

  describe('filingDeadline', () => {
    it('adds exactly five years to the importation date', () => {
      expect(filingDeadline('2021-04-01')).toBe('2026-04-01');
      expect(filingDeadline('2020-12-31')).toBe('2025-12-31');
    });

    it('honours a custom claim window', () => {
      expect(filingDeadline('2024-06-15', 3)).toBe('2027-06-15');
    });

    it('clamps a leap-day import to the last day of February', () => {
      expect(filingDeadline('2028-02-29')).toBe('2033-02-28');
    });

    it('falls back to the epoch for unparseable dates', () => {
      expect(filingDeadline('not-a-date')).toBe('1975-01-01');
    });
  });

  describe('isLateFiling', () => {
    it('flags a claim filed after the five-year deadline', () => {
      expect(isLateFiling('2019-03-15', '2024-04-01')).toBe(true);
    });

    it('accepts a claim filed exactly on the deadline', () => {
      expect(isLateFiling('2019-03-15', '2024-03-15')).toBe(false);
    });

    it('accepts an early filing', () => {
      expect(isLateFiling('2022-01-10', '2023-06-01')).toBe(false);
    });

    it('evaluates against today when no filing date is supplied', () => {
      expect(isLateFiling('2010-01-01', null, 5, asOf)).toBe(true);
      expect(isLateFiling('2028-01-01', null, 5, asOf)).toBe(false);
    });
  });

  describe('invertedTariffBenefit', () => {
    it('captures the rate gap on the finished value', () => {
      expect(invertedTariffBenefit(6, 2.5, 10000)).toBe(350);
      expect(invertedTariffBenefit(1, 4, 10000)).toBe(0);
    });

    it('discounts the finished value by processing waste', () => {
      // Components: 10000 × 4% = 400. Finished: 9000 (10% waste) × 3% = 270.
      expect(invertedTariffBenefit(4, 3, 10000, 10)).toBe(130);
    });

    it('returns zero when there is no rate advantage', () => {
      expect(invertedTariffBenefit(3.5, 3.5, 50000)).toBe(0);
    });
  });

  describe('weightedAverageCost', () => {
    it('blends an incoming admission into the running balance', () => {
      expect(
        weightedAverageCost({
          existing_quantity: 100,
          existing_value: 1000,
          incoming_quantity: 300,
          incoming_value: 1800,
        }),
      ).toBe(7);
    });

    it('uses the incoming unit cost when the slot was empty', () => {
      expect(
        weightedAverageCost({
          existing_quantity: 0,
          existing_value: 0,
          incoming_quantity: 25,
          incoming_value: 500,
        }),
      ).toBe(20);
    });

    it('returns zero when there is no quantity on either side', () => {
      expect(
        weightedAverageCost({
          existing_quantity: 0,
          existing_value: 0,
          incoming_quantity: 0,
          incoming_value: 0,
        }),
      ).toBe(0);
    });

    it('ignores negative balances', () => {
      expect(
        weightedAverageCost({
          existing_quantity: -50,
          existing_value: -100,
          incoming_quantity: 50,
          incoming_value: 200,
        }),
      ).toBe(4);
    });
  });

  describe('ftzSavingsVsDirectImport', () => {
    it('only taxes the removed portion at the removal rate', () => {
      const result = ftzSavingsVsDirectImport({
        admitted_value: 100000,
        removed_value: 40000,
        import_duty_rate: 5,
        removal_duty_rate: 5,
      });
      expect(result.direct_duty).toBe(5000);
      expect(result.ftz_duty).toBe(2000);
      expect(result.savings).toBe(3000);
      expect(result.savings_pct).toBe(60);
      expect(result.total_savings).toBe(3000);
    });

    it('adds the inverted-tariff gap to the savings', () => {
      const result = ftzSavingsVsDirectImport({
        admitted_value: 200000,
        removed_value: 200000,
        import_duty_rate: 8,
        removal_duty_rate: 2,
      });
      expect(result.direct_duty).toBe(16000);
      expect(result.ftz_duty).toBe(4000);
      expect(result.savings).toBe(12000);
      expect(result.inverted_benefit).toBe(12000);
    });

    it('credits duty never paid on duty-free exports and scrap', () => {
      const result = ftzSavingsVsDirectImport({
        admitted_value: 90000,
        removed_value: 30000,
        import_duty_rate: 4,
        removal_duty_rate: 4,
        duty_free_exit_value: 60000,
      });
      expect(result.duty_free_exit_savings).toBe(2400);
      // 3600 direct − 1200 FTZ + 2400 duty-free exit = 4800 total.
      expect(result.total_savings).toBe(4800);
    });

    it('never reports negative savings and clamps removed value to admitted value', () => {
      const result = ftzSavingsVsDirectImport({
        admitted_value: 50000,
        removed_value: 80000,
        import_duty_rate: 1,
        removal_duty_rate: 5,
      });
      expect(result.ftz_duty).toBe(2500);
      expect(result.savings).toBe(0);
    });

    it('reports the removed value at which FTZ duty equals direct duty', () => {
      const result = ftzSavingsVsDirectImport({
        admitted_value: 100000,
        removed_value: 60000,
        import_duty_rate: 10,
        removal_duty_rate: 5,
      });
      expect(result.savings).toBe(7000);
      expect(result.break_even_value).toBe(60000);
    });
  });

  describe('claimAging', () => {
    it('measures whole days since filing', () => {
      const row = claimAging({ filed_date: '2030-06-05', status: 'paid' }, asOf);
      expect(row.aging_days).toBe(10);
      expect(row.bucket).toBe('within_180d');
    });

    it('buckets long-running recoveries', () => {
      expect(claimAging({ filed_date: '2028-01-01', status: 'paid' }, asOf).bucket).toBe(
        'over_1_yr',
      );
      expect(claimAging({ filed_date: '2029-12-01', status: 'paid' }, asOf).bucket).toBe(
        '181_365d',
      );
    });

    it('separates unfiled and disputed claims', () => {
      expect(claimAging({ filed_date: null, status: 'draft' }, asOf).bucket).toBe('unfiled');
      expect(claimAging({ filed_date: null, status: 'denied' }, asOf).bucket).toBe(
        'disputed',
      );
    });
  });

  describe('netRecoveryAfterFees', () => {
    it('subtracts the broker percentage from the recovery', () => {
      expect(netRecoveryAfterFees(10000, 2.5)).toBe(9750);
      expect(netRecoveryAfterFees(10000, 0)).toBe(10000);
    });

    it('never returns a negative net recovery', () => {
      expect(netRecoveryAfterFees(0, 5)).toBe(0);
      expect(netRecoveryAfterFees(500, 150)).toBe(0);
    });
  });

  describe('utilizationPct', () => {
    it('reports throughput against the plan', () => {
      expect(utilizationPct(750, 1000)).toBe(75);
      expect(utilizationPct(1200, 1000)).toBe(120);
    });

    it('returns zero without a plan instead of dividing by zero', () => {
      expect(utilizationPct(500, 0)).toBe(0);
    });
  });

  describe('substitutionEligibility', () => {
    it('measures quantity and value coverage of the export', () => {
      const result = substitutionEligibility(500, 600, 10000, 12000);
      expect(result.quantity_coverage).toBe(120);
      expect(result.value_coverage).toBe(120);
      expect(result.eligible).toBe(true);
    });

    it('rejects an export with no covered value', () => {
      expect(substitutionEligibility(500, 0, 10000, 0).eligible).toBe(false);
      expect(substitutionEligibility(0, 100, 0, 1000).eligible).toBe(false);
    });
  });
});