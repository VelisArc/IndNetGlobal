import { A2_CONSTANTS, D3_CONSTANTS, D4_CONSTANTS, computeCapability, computeControlLimits, computeGaugeRR, describeStats, detectRuleViolations, iMrLimits, mean, normalCdf, percentTolerance, pooledWithinSigma, rangeOf, round, sampleStdDev, toSubgroups, xbarRLimits } from './spc-math.util';

describe('SPC math utilities', () => {
  describe('descriptive statistics', () => {
    it('computes an arithmetic mean', () => {
      expect(mean([1, 2, 3, 4])).toBe(2.5);
    });

    it('returns undefined for an empty sample rather than NaN', () => {
      expect(mean([])).toBeUndefined();
      expect(sampleStdDev([])).toBeUndefined();
      expect(describeStats([])).toBeUndefined();
      expect(rangeOf([])).toBeUndefined();
    });

    it('uses the Bessel-corrected sample standard deviation', () => {
      // Sample of 2,4,4,4,5,5,7,9: mean 5, sum of squared deviations 32,
      // n-1 = 7, so sigma = sqrt(32/7) = 2.13809...
      expect(sampleStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138089, 5);
    });

    it('reports zero dispersion for a single observation', () => {
      expect(sampleStdDev([42])).toBe(0);
    });

    it('summarises min, max and range', () => {
      const stats = describeStats([3, 9, 5]);
      expect(stats).toEqual({
        count: 3,
        mean: 17 / 3,
        stdDev: expect.any(Number),
        min: 3,
        max: 9,
        range: 6,
      });
    });
  });

  describe('subgrouping', () => {
    it('splits observations into fixed-size subgroups', () => {
      const { subgroups, discardedObservations } = toSubgroups(
        [1, 2, 3, 4, 5, 6],
        2,
      );
      expect(subgroups).toEqual([
        [1, 2],
        [3, 4],
        [5, 6],
      ]);
      expect(discardedObservations).toBe(0);
    });

    it('discards an incomplete trailing subgroup', () => {
      const { subgroups, discardedObservations } = toSubgroups([1, 2, 3], 2);
      expect(subgroups).toEqual([[1, 2]]);
      expect(discardedObservations).toBe(1);
    });

    it('rejects a non-positive subgroup size', () => {
      const { subgroups, discardedObservations } = toSubgroups([1, 2, 3], 0);
      expect(subgroups).toEqual([]);
      expect(discardedObservations).toBe(3);
    });
  });

  describe('X-bar / R control limits', () => {
    it('applies the AIAG A2 constant to the average range', () => {
      // Two subgroups of 5, each with range 2 -> R-bar = 2.
      const subgroups = [
        [10, 11, 12, 10, 11],
        [14, 15, 13, 14, 15],
      ];
      const limits = xbarRLimits(subgroups);
      expect(limits).toBeDefined();
      // Grand mean = (10.8 + 14.2) / 2 = 12.5
      expect(limits!.centerLine).toBeCloseTo(12.5, 6);
      // UCL = 12.5 + A2(5) * 2 = 12.5 + 0.577 * 2
      expect(limits!.ucl).toBeCloseTo(12.5 + 0.577 * 2, 6);
      expect(limits!.lcl).toBeCloseTo(12.5 - 0.577 * 2, 6);
      // sigma = R-bar / d2
      expect(limits!.sigma).toBeCloseTo(2 / 1.128, 6);
    });

    it('requires at least two subgroups', () => {
      expect(xbarRLimits([[1, 2, 3]])).toBeUndefined();
    });

    it('requires uniform subgroup sizes', () => {
      expect(
        xbarRLimits([
          [1, 2, 3],
          [1, 2],
        ]),
      ).toBeUndefined();
    });

    it('refuses subgroup sizes outside the AIAG constant table', () => {
      expect(
        xbarRLimits([
          Array(26).fill(1),
          Array(26).fill(2),
        ]),
      ).toBeUndefined();
    });
  });

  describe('I-MR control limits', () => {
    it('derives sigma from the average moving range', () => {
      const limits = iMrLimits([10, 12, 11, 13]);
      expect(limits).toBeDefined();
      // Moving ranges: 2, 1, 2 -> MR-bar = 5/3
      expect(limits!.sigma).toBeCloseTo(5 / 3 / 1.128, 6);
      expect(limits!.centerLine).toBeCloseTo(11.5, 6);
    });

    it('returns undefined for a single observation', () => {
      expect(iMrLimits([5])).toBeUndefined();
    });
  });

  describe('attribute chart limits', () => {
    it('computes c chart limits from the average defect count', () => {
      const limits = computeControlLimits('c', [2, 4, 6, 8]);
      expect(limits).toBeDefined();
      expect(limits!.centerLine).toBeCloseTo(5, 6);
      expect(limits!.ucl).toBeCloseTo(5 + 3 * Math.sqrt(5), 6);
      // The lower control limit of a c chart cannot be negative.
      expect(limits!.lcl).toBeCloseTo(0, 6);
    });

    it('computes p chart limits for a constant sample size', () => {
      const limits = computeControlLimits(
        'p',
        [2, 4, 6],
        { unitsInspected: [100, 100, 100] },
      );
      expect(limits).toBeDefined();
      expect(limits!.centerLine).toBeCloseTo(0.04, 6);
      expect(limits!.ucl).toBeGreaterThan(limits!.centerLine);
    });

    it('rejects mismatched units for p charts', () => {
      expect(
        computeControlLimits('p', [2, 4], { unitsInspected: [100] }),
      ).toBeUndefined();
    });

    it('requires a positive sample size for u charts', () => {
      expect(
        computeControlLimits('u', [2, 4], { unitsInspected: [100, 0] }),
      ).toBeUndefined();
    });
  });

  describe('Western Electric rule detection', () => {
    const limits = {
      centerLine: 10,
      ucl: 13,
      lcl: 7,
      sigma: 1,
      sampleSize: 20,
    };

    it('detects a single point beyond 3 sigma', () => {
      const violations = detectRuleViolations([10, 10, 10, 15], limits);
      expect(violations.some((v) => v.rule === 'rule_1')).toBe(true);
    });

    it('detects nine consecutive points on one side of the centre line', () => {
      const violations = detectRuleViolations([11, 11, 11, 11, 11, 11, 11, 11, 11], limits);
      expect(violations.some((v) => v.rule === 'rule_2')).toBe(true);
    });

    it('detects six consecutive trending points', () => {
      const violations = detectRuleViolations([5, 6, 7, 8, 9, 10], limits);
      expect(violations.some((v) => v.rule === 'rule_3')).toBe(true);
    });

    it('detects fifteen points within 1 sigma', () => {
      const violations = detectRuleViolations(Array(15).fill(10.5), limits);
      expect(violations.some((v) => v.rule === 'rule_7')).toBe(true);
    });

    it('reports no violation for a stable in-control series', () => {
      const violations = detectRuleViolations(
        [10, 10.2, 9.8, 10.1, 9.9, 10.05],
        limits,
      );
      expect(violations).toHaveLength(0);
    });

    it('returns nothing when the process variation is zero', () => {
      const violations = detectRuleViolations([10, 10, 10], {
        ...limits,
        sigma: 0,
      });
      expect(violations).toHaveLength(0);
    });

    it('detects two of three points beyond 2 sigma', () => {
      const violations = detectRuleViolations([10, 12.5, 10, 12.5], limits);
      expect(violations.some((v) => v.rule === 'rule_5')).toBe(true);
    });

    it('collapses overlapping windows of the same rule into one run', () => {
      // Fifteen points below the centre line produce many overlapping
      // rule 2 windows; they must be reported as a single sustained run.
      const violations = detectRuleViolations(Array(15).fill(8), limits);
      const ruleTwo = violations.filter((v) => v.rule === 'rule_2');
      expect(ruleTwo).toHaveLength(1);
      expect(ruleTwo[0].startIndex).toBe(0);
      expect(ruleTwo[0].endIndex).toBe(14);
      expect(ruleTwo[0].pointCount).toBe(15);
    });

    it('does not merge violations of different rules', () => {
      const violations = detectRuleViolations(
        Array(15).fill(8).concat([20]),
        limits,
      );
      const rules = new Set(violations.map((v) => v.rule));
      expect(rules.size).toBeGreaterThan(1);
    });
  });

  describe('normal distribution', () => {
    it('returns 0.5 at the mean', () => {
      expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    });

    it('matches known quantiles', () => {
      expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
      expect(normalCdf(-1.96)).toBeCloseTo(0.025, 4);
      expect(normalCdf(3)).toBeCloseTo(0.99865, 4);
    });
  });

  describe('process capability', () => {
    const centered = Array.from({ length: 100 }, (_, index) =>
      10 + Math.sin(index) * 0.5,
    );

    it('computes Cp, Cpk, Pp and Ppk', () => {
      const result = computeCapability(centered, {
        lowerSpecLimit: 8,
        upperSpecLimit: 12,
        target: 10,
      });
      expect(result.cp).toBeGreaterThan(1);
      expect(result.cpk).toBeGreaterThan(1);
      expect(result.pp).toBeGreaterThan(1);
      expect(result.ppk).toBeGreaterThan(1);
      expect(result.ppmOutOfSpec).toBeGreaterThan(0);
    });

    it('classifies a capable process', () => {
      const result = computeCapability(centered, {
        lowerSpecLimit: 8,
        upperSpecLimit: 12,
      });
      expect(result.verdict).toBe('capable');
    });

    it('classifies an incapable process', () => {
      const wide = Array.from({ length: 100 }, (_, i) => (i % 2 === 0 ? 0 : 20));
      const result = computeCapability(wide, {
        lowerSpecLimit: 9,
        upperSpecLimit: 11,
      });
      expect(result.verdict).toBe('incapable');
    });

    it('requires both specification limits to compute Cp', () => {
      const result = computeCapability(centered, { lowerSpecLimit: 8 });
      expect(result.cp).toBeUndefined();
      expect(result.cpk).toBeDefined();
    });

    it('rejects inverted specification limits', () => {
      const result = computeCapability(centered, {
        lowerSpecLimit: 12,
        upperSpecLimit: 8,
      });
      expect(result.verdict).toBe('undefined');
      expect(result.rationale).toContain('greater than');
    });

    it('refuses a study with too few observations', () => {
      const result = computeCapability([1, 2, 3], {
        lowerSpecLimit: 0,
        upperSpecLimit: 10,
      });
      expect(result.verdict).toBe('undefined');
      expect(result.rationale).toContain('at least');
    });

    it('reports zero process variation as undefined', () => {
      const result = computeCapability(Array(100).fill(10), {
        lowerSpecLimit: 8,
        upperSpecLimit: 12,
      });
      expect(result.verdict).toBe('undefined');
      expect(result.rationale).toContain('variation is zero');
    });
  });

  describe('pooled within-subgroup sigma', () => {
    it('averages the subgroup variances', () => {
      const sigma = pooledWithinSigma([
        [1, 2, 3],
        [5, 6, 7],
      ]);
      expect(sigma).toBeCloseTo(1, 6);
    });

    it('ignores subgroups with a single observation', () => {
      expect(pooledWithinSigma([[1], [2]])).toBeUndefined();
    });
  });

  describe('Gauge R&R', () => {
    it('separates repeatability from reproducibility', () => {
      // 3 parts, 2 operators, no measurement error of consequence: each part
      // is measured identically, so repeatability dominates and %GRR is low.
      const parts = ['P1', 'P2', 'P3'];
      const operators = ['OP1', 'OP2'];
      const measurements = [10, 10, 20, 20, 30, 30];
      const result = computeGaugeRR(parts, operators, measurements);
      expect(result.verdict).toBe('acceptable');
      expect(result.ndc).toBeGreaterThanOrEqual(5);
      expect(result.percentStudyVariation).toBeLessThan(10);
    });

    it('flags an unacceptably noisy measurement system', () => {
      const parts = ['P1', 'P2', 'P3'];
      const operators = ['OP1', 'OP2'];
      const measurements = [10, 40, 20, 35, 30, 5];
      const result = computeGaugeRR(parts, operators, measurements);
      expect(result.verdict).toBe('unacceptable');
    });

    it('rejects a study without enough parts or operators', () => {
      expect(computeGaugeRR(['P1'], ['OP1'], [1])).toMatchObject({
        verdict: 'undefined',
      });
      expect(computeGaugeRR(['P1', 'P2'], ['OP1'], [1, 2])).toMatchObject({
        verdict: 'undefined',
      });
    });

    it('rejects a measurement matrix of the wrong size', () => {
      expect(
        computeGaugeRR(['P1', 'P2'], ['OP1', 'OP2'], [1, 2, 3]),
      ).toMatchObject({ verdict: 'undefined' });
    });

    it('computes the percent of tolerance consumed by the gauge', () => {
      expect(percentTolerance(0.1, 2)).toBeCloseTo(30, 6);
      expect(percentTolerance(undefined, 2)).toBeUndefined();
      expect(percentTolerance(0.1, null)).toBeUndefined();
      expect(percentTolerance(0.1, 0)).toBeUndefined();
    });
  });

  describe('rounding', () => {
    it('rounds without floating point drift', () => {
      expect(round(1.005, 2)).toBe(1.01);
      expect(round(2.675, 2)).toBe(2.68);
    });
  });

  describe('constant tables', () => {
    it('exposes the AIAG constants for the supported subgroup sizes', () => {
      expect(A2_CONSTANTS[2]).toBe(1.88);
      expect(A2_CONSTANTS[5]).toBe(0.577);
      expect(D3_CONSTANTS[6]).toBe(0);
      expect(D3_CONSTANTS[7]).toBe(0.23);
      expect(D4_CONSTANTS[2]).toBe(3.267);
    });
  });
});
