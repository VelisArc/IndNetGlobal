import {
  armLengthAdjustment,
  armLengthRange,
  deferredTax,
  effectiveRatePct,
  marginPct,
  percentile,
  reconcileEffectiveRate,
  totalTaxProvision,
  withinArmLength,
} from './transfer-pricing-math.util';

describe('transfer pricing math', () => {
  it('computes interpolated percentiles', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 0.25)).toBeCloseTo(3.25, 5);
    expect(percentile(values, 0.5)).toBeCloseTo(5.5, 5);
    expect(percentile(values, 0.75)).toBeCloseTo(7.75, 5);
    expect(percentile([], 0.5)).toBe(0);
    expect(percentile([42], 0.9)).toBe(42);
  });

  it('builds an interquartile arm-length range', () => {
    const range = armLengthRange([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(range.low).toBe(3.25);
    expect(range.median).toBe(5.5);
    expect(range.high).toBe(7.75);
  });

  it('measures the adjustment to bring a value inside the range', () => {
    expect(armLengthAdjustment(5, 3, 8)).toBe(0);
    expect(armLengthAdjustment(2, 3, 8)).toBe(1);
    expect(armLengthAdjustment(10, 3, 8)).toBe(2);
    expect(withinArmLength(5, 3, 8)).toBe(true);
    expect(withinArmLength(9, 3, 8)).toBe(false);
  });

  it('computes deferred tax on a timing difference', () => {
    expect(deferredTax(1000, 25)).toBe(250);
    expect(deferredTax(-500, 30)).toBe(-150);
  });

  it('sums current and deferred tax into a total provision', () => {
    expect(totalTaxProvision(300, 50)).toBe(350);
  });

  it('computes an effective tax rate and guards non-positive income', () => {
    expect(effectiveRatePct(1000, 250)).toBe(25);
    expect(effectiveRatePct(0, 250)).toBe(0);
    expect(effectiveRatePct(-100, 250)).toBe(0);
  });

  it('reconciles a statutory rate to an effective rate', () => {
    const result = reconcileEffectiveRate(1000, 25, [
      { amount: -50 },
      { amount: 20 },
    ]);
    expect(result.statutory_tax).toBe(250);
    expect(result.adjustments).toBe(-30);
    expect(result.total_tax).toBe(220);
    expect(result.effective_rate_pct).toBe(22);
  });

  it('computes an operating margin', () => {
    expect(marginPct(1000, 120)).toBe(12);
    expect(marginPct(0, 120)).toBe(0);
  });
});