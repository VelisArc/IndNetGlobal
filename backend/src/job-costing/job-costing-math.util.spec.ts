import {
  absorbOverhead,
  earnedValue,
  jobVariance,
  rollupJobs,
  round2,
  summarizeCosts,
  wipValuation,
} from './job-costing-math.util';

describe('job costing math', () => {
  it('rolls costs up by category and total', () => {
    const summary = summarizeCosts([
      { type: 'material', amount: 1000 },
      { type: 'labour', amount: 2000 },
      { type: 'material', amount: 500 },
      { type: 'overhead', amount: 300 },
    ]);
    expect(summary.material).toBe(1500);
    expect(summary.labour).toBe(2000);
    expect(summary.overhead).toBe(300);
    expect(summary.total).toBe(3800);
  });

  it('computes cost variance and margin', () => {
    const v = jobVariance({ budget: 10000, actualCost: 8000, revenue: 15000 });
    expect(v.costVariance).toBe(2000);
    expect(v.costVariancePct).toBe(20);
    expect(v.grossProfit).toBe(7000);
    expect(v.grossMarginPct).toBeCloseTo(46.6667, 3);
    expect(v.percentComplete).toBe(80);
    expect(v.projectedCost).toBe(10000);
    expect(v.projectedProfit).toBe(5000);
  });

  it('flags an overrun as negative variance', () => {
    const v = jobVariance({ budget: 10000, actualCost: 12000, revenue: 15000 });
    expect(v.costVariance).toBe(-2000);
    expect(v.grossProfit).toBe(3000);
  });

  it('guards against zero denominators', () => {
    const v = jobVariance({ budget: 0, actualCost: 0, revenue: 0 });
    expect(v.costVariancePct).toBe(0);
    expect(v.grossMarginPct).toBe(0);
    expect(v.percentComplete).toBe(0);
  });

  it('computes earned value indices safely', () => {
    const ev = earnedValue({
      budgetAtCompletion: 100000,
      actualCost: 60000,
      plannedValue: 50000,
      earnedValue: 50000,
    });
    expect(ev.costPerformanceIndex).toBeCloseTo(0.8333, 3);
    expect(ev.schedulePerformanceIndex).toBe(1);
    expect(ev.estimateAtCompletion).toBe(120000);
    expect(ev.estimateToComplete).toBe(60000);
    expect(ev.varianceAtCompletion).toBe(-20000);
  });

  it('absorbs overhead on a base cost', () => {
    expect(absorbOverhead(10000, 15)).toEqual({ overhead: 1500, total: 11500 });
    expect(absorbOverhead(10000, 0)).toEqual({ overhead: 0, total: 10000 });
  });

  it('values work in progress', () => {
    const wip = wipValuation({
      costsIncurred: 6000,
      percentComplete: 50,
      estimatedTotalCost: 10000,
    });
    expect(wip.expectedCost).toBe(5000);
    expect(wip.overUnder).toBe(1000);
  });

  it('rolls a portfolio up worst-overrun first', () => {
    const result = rollupJobs([
      {
        jobId: 'j1',
        code: 'J-1',
        name: 'Job 1',
        costs: [{ type: 'material', amount: 4000 }],
        budget: 10000,
        revenue: 12000,
        status: 'in_progress',
      },
      {
        jobId: 'j2',
        code: 'J-2',
        name: 'Job 2',
        costs: [{ type: 'labour', amount: 12000 }],
        budget: 10000,
        revenue: 12000,
        status: 'in_progress',
      },
    ]);
    expect(result.jobs[0].code).toBe('J-2');
    expect(result.jobs[0].variance).toBe(-2000);
    expect(result.totals.cost).toBe(16000);
    expect(result.totals.budget).toBe(20000);
  });

  it('rounds money', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});