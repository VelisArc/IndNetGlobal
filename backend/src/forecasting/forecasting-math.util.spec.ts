import {
  backtest,
  buildReorderPlan,
  economicOrderQuantity,
  forecastGrade,
  holtLinearForecast,
  safetyStock,
  seasonalFactorsByMonth,
  serviceLevelZScore,
  shiftPeriodKey,
  weightedMovingAverage,
} from './forecasting-math.util';

describe('forecasting math', () => {
  describe('serviceLevelZScore', () => {
    it('returns 0 for a 50% service level', () => {
      expect(serviceLevelZScore(0.5)).toBeCloseTo(0, 6);
    });

    it('approximates well-known normal quantiles', () => {
      // One-sided z-scores for the classic cycle service levels.
      expect(serviceLevelZScore(0.9)).toBeCloseTo(1.2816, 3);
      expect(serviceLevelZScore(0.95)).toBeCloseTo(1.6449, 3);
      expect(serviceLevelZScore(0.99)).toBeCloseTo(2.3263, 3);
    });

    it('clamps out-of-range service levels instead of returning NaN', () => {
      expect(Number.isNaN(serviceLevelZScore(0))).toBe(false);
      expect(serviceLevelZScore(0.2)).toBeCloseTo(serviceLevelZScore(0.5), 6);
      expect(serviceLevelZScore(1)).toBeCloseTo(serviceLevelZScore(0.999), 6);
    });
  });

  describe('weightedMovingAverage', () => {
    it('weights the newest observation most heavily', () => {
      // linear weights 1,2,3 over the last three observations 10,10,20
      // -> (10*1 + 10*2 + 20*3) / 6 = 15
      expect(weightedMovingAverage([10, 10, 20], 3)).toBeCloseTo(15, 6);
    });

    it('returns the last observation when the window collapses to one', () => {
      expect(weightedMovingAverage([4, 9, 11], 1)).toBe(11);
    });

    it('returns zero for empty history', () => {
      expect(weightedMovingAverage([], 3)).toBe(0);
    });
  });

  describe('holtLinearForecast', () => {
    it('extrapolates a linear demand ramp upward', () => {
      const history = Array.from({ length: 12 }, (_, i) => 10 + i * 2);
      const result = holtLinearForecast(history, 3);
      expect(result.points[0]).toBeGreaterThan(history[history.length - 1]);
      expect(result.trend).toBeGreaterThan(0);
      const step = result.points[1] - result.points[0];
      expect(step).toBeCloseTo(result.trend, 0);
    });

    it('never forecasts negative demand', () => {
      const result = holtLinearForecast([40, 30, 20, 10], 2);
      expect(result.points.every((point) => point >= 0)).toBe(true);
    });

    it('flattens a constant history', () => {
      const result = holtLinearForecast(Array(10).fill(25), 4);
      expect(result.points.every((point) => point === 25)).toBe(true);
      expect(result.trend).toBeCloseTo(0, 6);
    });

    it('returns zeros for empty history', () => {
      const result = holtLinearForecast([], 3);
      expect(result.points).toEqual([0, 0, 0]);
    });
  });

  describe('seasonalFactorsByMonth', () => {
    it('blends strong monthly signals toward 1.0', () => {
      const keys = [
        '2024-01', '2024-02', '2024-03', '2024-01', '2024-02', '2024-03',
      ];
      const values = [10, 10, 10, 30, 10, 10];
      const factors = seasonalFactorsByMonth(values, keys);
      // January averages 20 against an overall 15 → raw 1.33, halved toward
      // neutral by the two-observation prior, landing near 1.17.
      expect(factors.byMonth[0]).toBeGreaterThan(1);
      expect(factors.byMonth[0]).toBeLessThan(1.3);
      expect(factors.byMonth[1]).toBeLessThan(1);
      expect(factors.byMonth[2]).toBeLessThan(1);
      expect(factors.samples).toBe(6);
    });

    it('heavily damps a single observation per month', () => {
      const keys = ['2025-01', '2025-02', '2025-03'];
      const factors = seasonalFactorsByMonth([50, 5, 5], keys);
      // Raw factor 2.5 keeps only 1/3 of its signal → 1.5, not 2.5.
      expect(factors.byMonth[0]).toBeCloseTo(1.5, 2);
      expect(factors.confidence).toBeLessThan(0.2);
    });

    it('returns neutral factors for mismatched keys', () => {
      const factors = seasonalFactorsByMonth([1, 2, 3], ['2025-01']);
      expect(factors.byMonth.every((factor) => factor === 1)).toBe(true);
    });
  });

  describe('shiftPeriodKey', () => {
    it('moves forward and backward across year boundaries', () => {
      expect(shiftPeriodKey('2025-11', 2)).toBe('2026-01');
      expect(shiftPeriodKey('2026-01', -2)).toBe('2025-11');
    });
  });

  describe('safetyStock', () => {
    it('scales with the service level z-score', () => {
      const base = {
        dailyDemand: 10,
        sigmaDemand: 4,
        leadTime: 2,
        serviceLevel: 0.95,
      };
      const confident = safetyStock({ ...base, serviceLevel: 0.99 });
      expect(confident).toBeGreaterThan(safetyStock(base));
    });

    it('includes lead-time variance when supplied', () => {
      const withVariance = safetyStock({
        dailyDemand: 10,
        sigmaDemand: 4,
        leadTime: 2,
        sigmaLeadTime: 3,
        serviceLevel: 0.95,
      });
      const without = safetyStock({
        dailyDemand: 10,
        sigmaDemand: 4,
        leadTime: 2,
        serviceLevel: 0.95,
      });
      expect(withVariance).toBeGreaterThan(without);
    });
  });

  describe('economicOrderQuantity', () => {
    it('follows the classic sqrt(2DS/H) law', () => {
      const eoq = economicOrderQuantity({
        demand: 1200,
        orderingCost: 100,
        holdingRate: 0.2,
        unitCost: 50,
      });
      // sqrt(2 * 1200 * 100 / (0.2 * 50)) = sqrt(24000) ≈ 155
      expect(eoq).toBe(155);
    });

    it('returns zero when demand or costs are zero', () => {
      expect(
        economicOrderQuantity({
          demand: 0,
          orderingCost: 100,
          holdingRate: 0.2,
          unitCost: 50,
        }),
      ).toBe(0);
    });
  });

  describe('buildReorderPlan', () => {
    const base = {
      demand: 30,
      sigmaDemand: 6,
      leadTime: 1,
      serviceLevel: 0.95,
      onHand: 5,
      onOrder: 0,
      orderingCost: 500,
      holdingRate: 0.25,
      unitCost: 100,
    };

    it('recommends a reorder when stock is below the reorder point', () => {
      const plan = buildReorderPlan(base);
      expect(plan.shouldReorder).toBe(true);
      expect(plan.safetyStock).toBeGreaterThan(0);
      expect(plan.suggestedQuantity).toBeGreaterThan(0);
      expect(plan.reorderPoint).toBeGreaterThan(plan.safetyStock);
    });

    it('raises the quantity to the supplier MOQ and records the adjustment', () => {
      const plan = buildReorderPlan({ ...base, moq: 500 });
      expect(plan.suggestedQuantity).toBe(500);
      expect(plan.adjustments.join(' ')).toContain('minimum order quantity');
    });

    it('rounds up to the pack size', () => {
      const plan = buildReorderPlan({ ...base, packSize: 24 });
      expect(plan.suggestedQuantity % 24).toBe(0);
      expect(plan.adjustments.join(' ')).toContain('pack size');
    });

    it('clamps the suggestion to the remaining budget', () => {
      const plan = buildReorderPlan({ ...base, budgetCeiling: 500 });
      expect(plan.suggestedQuantity).toBeLessThanOrEqual(5);
      expect(plan.adjustments.join(' ')).toContain('budget');
    });

    it('does not reorder when stock comfortably covers demand', () => {
      const plan = buildReorderPlan({ ...base, onHand: 5000 });
      expect(plan.shouldReorder).toBe(false);
    });

    it('orders only the shortfall under the default exact lot sizing', () => {
      const plan = buildReorderPlan(base);
      // on-hand (5) sits below safety stock, so the inventory position is
      // zero: shortfall = reorder point (~69.87) + cycle stock (30) = ~99.87
      expect(plan.suggestedQuantity).toBeCloseTo(99.87, 1);
      expect(plan.suggestedQuantity).toBeLessThan(plan.economicOrderQuantity);
    });

    it('tops the order up to a full EOQ under eoq lot sizing', () => {
      const plan = buildReorderPlan({ ...base, lotSizing: 'eoq' });
      expect(plan.suggestedQuantity).toBe(plan.economicOrderQuantity);
    });
  });

  describe('backtest', () => {
    it('reports low MAPE for a near-linear series', () => {
      const values = Array.from({ length: 14 }, (_, i) => 10 + i);
      const keys = values.map((_, i) => `2024-${String((i % 12) + 1).padStart(2, '0')}`);
      const summary = backtest(values, keys, 'holt', 3);
      expect(summary.periods).toBe(3);
      expect(summary.mape).toBeLessThan(30);
      expect(summary.hitRate).toBeGreaterThan(0);
    });

    it('declines to score when there is not enough history', () => {
      expect(backtest([1, 2], ['2024-01', '2024-02'], 'holt', 3).periods).toBe(0);
    });
  });

  describe('forecastGrade', () => {
    it('grades by history depth and error', () => {
      expect(forecastGrade(3, 0)).toBe('insufficient_data');
      expect(forecastGrade(12, 20)).toBe('reliable');
      expect(forecastGrade(12, 45)).toBe('provisional');
    });
  });
});