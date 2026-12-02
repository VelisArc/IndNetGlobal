import { DecisionMathUtil } from './decision-math.util';

describe('DecisionMathUtil', () => {
  let math: DecisionMathUtil;

  beforeEach(() => {
    math = new DecisionMathUtil();
  });

  describe('calculateStatistics', () => {
    it('should calculate basic statistics for a dataset', () => {
      const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const stats = math.calculateStatistics(values);

      expect(stats.count).toBe(10);
      expect(stats.mean).toBeCloseTo(5.5, 5);
      expect(stats.median).toBeCloseTo(5.5, 5);
      expect(stats.min).toBe(1);
      expect(stats.max).toBe(10);
    });

    it('should throw for empty arrays', () => {
      expect(() => math.calculateStatistics([])).toThrow();
    });

    it('should calculate percentiles', () => {
      const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const stats = math.calculateStatistics(values);
      expect(stats.percentiles[50]).toBeGreaterThanOrEqual(5);
      expect(stats.percentiles[50]).toBeLessThanOrEqual(6);
    });
  });

  describe('calculateCorrelation', () => {
    it('should calculate perfect positive correlation', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [2, 4, 6, 8, 10];
      const result = math.calculateCorrelation(x, y);

      expect(result.pearson).toBeCloseTo(1, 4);
      expect(result.significant).toBe(true);
      expect(result.n).toBe(5);
    });

    it('should calculate perfect negative correlation', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [10, 8, 6, 4, 2];
      const result = math.calculateCorrelation(x, y);

      expect(result.pearson).toBeCloseTo(-1, 4);
    });

    it('should return low correlation for unrelated data', () => {
      const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const y = [5, 3, 8, 2, 9, 1, 4, 7, 3, 6];
      const result = math.calculateCorrelation(x, y);

      expect(Math.abs(result.pearson)).toBeLessThan(0.5);
    });

    it('should throw for unequal length arrays', () => {
      expect(() => math.calculateCorrelation([1, 2, 3], [1, 2])).toThrow();
    });
  });

  describe('linearRegression', () => {
    it('should calculate regression for linear data', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [2, 4, 6, 8, 10];
      const result = math.linearRegression(x, y);

      expect(result.coefficients.x).toBeCloseTo(2, 3);
      expect(result.intercept).toBeCloseTo(0, 3);
      expect(result.rSquared).toBeCloseTo(1, 3);
    });

    it('should handle y = ax + b with non-zero intercept', () => {
      const x = [0, 1, 2, 3, 4];
      const y = [3, 5, 7, 9, 11];
      const result = math.linearRegression(x, y);

      expect(result.coefficients.x).toBeCloseTo(2, 3);
      expect(result.intercept).toBeCloseTo(3, 3);
      expect(result.rSquared).toBeCloseTo(1, 3);
    });
  });

  describe('monteCarloSimulation', () => {
    it('should simulate and return statistics', () => {
      const result = math.monteCarloSimulation(
        () => Math.random() * 100,
        1000
      );

      expect(result.mean).toBeGreaterThan(40);
      expect(result.mean).toBeLessThan(60);
      expect(result.stdDev).toBeGreaterThan(0);
      expect(result.histogram).toHaveLength(50);
    });

    it('should calculate value at risk', () => {
      const result = math.monteCarloSimulation(
        () => Math.random() * 200 - 100,
        10000
      );

      expect(result.var95).toBeGreaterThanOrEqual(-100);
      expect(result.var99).toBeGreaterThanOrEqual(-100);
      expect(result.var95).toBeLessThanOrEqual(result.mean);
      expect(result.var99).toBeLessThanOrEqual(result.var95);
    });
  });

  describe('sensitivityAnalysis', () => {
    it('should rank variables by impact', () => {
      const params = { x: 10, y: 5, z: 1 };
      const evaluateFn = (p: Record<string, number>) => p.x * 100 + p.y * 10 + p.z;

      const results = math.sensitivityAnalysis(params, evaluateFn);

      expect(results[0].variable).toBe('x'); // x has highest impact
      expect(results[0].sensitivity).toBeCloseTo(100, 0);
      expect(results[1].variable).toBe('y');
      expect(results[2].variable).toBe('z');
    });
  });

  describe('findParetoFrontier', () => {
    it('should identify non-dominated solutions', () => {
      const solutions = [
        { objectives: { cost: 1, quality: 1 }, variables: { a: 1 } },
        { objectives: { cost: 2, quality: 2 }, variables: { a: 2 } },
        { objectives: { cost: 3, quality: 1 }, variables: { a: 3 } },
      ];

      const frontier = math.findParetoFrontier(solutions);

      // Solution 1 dominates all others in this minimization problem
      const first = frontier.find(p => p.objectives.cost === 1)!;
      const second = frontier.find(p => p.objectives.cost === 2)!;
      const third = frontier.find(p => p.objectives.cost === 3)!;

      expect(first.dominated).toBe(false);
      expect(second.dominated).toBe(true);  // dominated by {1,1}
      expect(third.dominated).toBe(true);   // dominated by {1,1}
      expect(first.rank).toBe(1);
    });

    it('should keep a trade-off frontier where no point dominates another', () => {
      const solutions = [
        { objectives: { cost: 1, quality: 9 }, variables: { a: 1 } }, // cheap, high quality
        { objectives: { cost: 9, quality: 1 }, variables: { a: 2 } }, // expensive, low quality
        { objectives: { cost: 5, quality: 5 }, variables: { a: 3 } }, // dominated by both above
      ];

      const frontier = math.findParetoFrontier(solutions);

      const cheap = frontier.find(p => p.objectives.cost === 1)!;
      const expensive = frontier.find(p => p.objectives.cost === 9)!;
      const middling = frontier.find(p => p.objectives.cost === 5)!;

      expect(cheap.dominated).toBe(false);
      expect(expensive.dominated).toBe(false);
      expect(middling.dominated).toBe(false); // trade-off point, nothing dominates it
      expect(cheap.rank).toBe(1);
      expect(expensive.rank).toBe(1);
      expect(middling.rank).toBe(1);
    });
  });

  describe('calculateWeightedScore', () => {
    it('should calculate weighted average', () => {
      const scores = { price: 80, quality: 90, delivery: 70 };
      const weights = { price: 0.4, quality: 0.3, delivery: 0.3 };

      const result = math.calculateWeightedScore(scores, weights);
      expect(result).toBeCloseTo(80, 5); // 0.4*80 + 0.3*90 + 0.3*70 = 32+27+21 = 80
    });

    it('should return 0 for zero weights', () => {
      const result = math.calculateWeightedScore({ a: 10 }, {});
      expect(result).toBe(0);
    });
  });

  describe('normalize', () => {
    it('should normalize to 0-1 range', () => {
      const values = [10, 20, 30, 40, 50];
      const normalized = math.normalize(values);

      expect(normalized[0]).toBe(0);
      expect(normalized[4]).toBe(1);
      expect(normalized[2]).toBeCloseTo(0.5, 5);
    });
  });

  describe('zScore', () => {
    it('should calculate z-scores', () => {
      const values = [1, 2, 3, 4, 5];
      const zScores = math.zScore(values);

      expect(zScores[2]).toBe(0); // median
      expect(zScores[4]).toBeGreaterThan(0);
      expect(zScores[0]).toBeLessThan(0);
    });
  });

  describe('exponentialSmoothing', () => {
    it('should smooth values', () => {
      const values = [1, 2, 3, 4, 5];
      const smoothed = math.exponentialSmoothing(values, 0.5);

      expect(smoothed[0]).toBe(1);
      expect(smoothed.length).toBe(5);
      expect(smoothed[4]).toBeLessThan(5); // lags behind
    });
  });

  describe('movingAverage', () => {
    it('should calculate moving averages', () => {
      const values = [1, 2, 3, 4, 5];
      const ma = math.movingAverage(values, 3);

      expect(ma[0]).toBe(1);
      expect(ma[1]).toBeCloseTo(1.5, 5);
      expect(ma[2]).toBeCloseTo(2, 5);
      expect(ma[4]).toBeCloseTo(4, 5);
    });
  });

  describe('growthRate', () => {
    it('should calculate growth rate', () => {
      expect(math.growthRate(110, 100)).toBeCloseTo(0.1, 5);
      expect(math.growthRate(90, 100)).toBeCloseTo(-0.1, 5);
      expect(math.growthRate(100, 0)).toBe(1);
    });
  });

  describe('cagr', () => {
    it('should calculate compound annual growth rate', () => {
      const result = math.cagr(100, 200, 5);
      expect(result).toBeCloseTo(0.1487, 3);
    });
  });

  describe('npv', () => {
    it('should calculate net present value', () => {
      const cashFlows = [-100, 50, 50, 50];
      const result = math.npv(cashFlows, 0.1);
      // NPV = -100 + 50/1.1 + 50/1.21 + 50/1.331 ≈ 24.34
      expect(result).toBeCloseTo(24.34, 1);
    });
  });

  describe('irr', () => {
    it('should calculate internal rate of return', () => {
      const cashFlows = [-100, 110];
      const result = math.irr(cashFlows);
      // IRR should be around 0.10 for these cash flows
      expect(result).toBeGreaterThan(0.05);
      expect(result).toBeLessThan(0.15);
    });
  });
});