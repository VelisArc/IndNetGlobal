import {
  computeSavingsProgress,
  computeSavingsPipeline,
  computeShouldCost,
  computeSavingsRate,
  computeVerificationRate,
  computeAnnualizedSavings,
  validateInitiative,
} from './procurement-savings-math.util';

describe('procurement-savings math', () => {
  it('computes savings progress', () => {
    const r = computeSavingsProgress({ baseline: 1000, target: 200, realized: 100, verified: 50 });
    expect(r.progressPct).toBe(50);
    expect(r.verifiedPct).toBe(50);
    expect(r.remainingToTarget).toBe(100);
    expect(r.onTrack).toBe(true);
    expect(r.overAchieved).toBe(false);
  });

  it('marks over-achieved', () => {
    const r = computeSavingsProgress({ baseline: 1000, target: 200, realized: 250, verified: 200 });
    expect(r.overAchieved).toBe(true);
    expect(r.progressPct).toBe(125);
  });

  it('pipeline aggregates', () => {
    const p = computeSavingsPipeline([
      { status: 'verified', category: 'cost_reduction', savings_type: 'hard', target_amount: 100, realized_amount: 100, verified_amount: 100, baseline_amount: 500 },
      { status: 'in_progress', category: 'cost_avoidance', savings_type: 'soft', target_amount: 50, realized_amount: 25, verified_amount: 0, baseline_amount: 200 },
    ]);
    expect(p.count).toBe(2);
    expect(p.target).toBe(150);
    expect(p.realized).toBe(125);
    expect(p.verified).toBe(100);
    expect(p.byStatus['verified'].count).toBe(1);
  });

  it('should-cost verdict', () => {
    const r = computeShouldCost({ shouldCost: 10, actualCost: 8 });
    expect(r.variance).toBe(2);
    expect(r.verdict).toBe('favorable');
    const r2 = computeShouldCost({ shouldCost: 10, actualCost: 12 });
    expect(r2.verdict).toBe('unfavorable');
    const r3 = computeShouldCost({ shouldCost: 10, actualCost: 10 });
    expect(r3.verdict).toBe('on_target');
  });

  it('savings rate', () => {
    expect(computeSavingsRate(200, 1000)).toBe(20);
    expect(computeSavingsRate(0, 0)).toBe(0);
  });

  it('verification rate', () => {
    expect(computeVerificationRate(100, 50)).toBe(50);
  });

  it('annualized savings', () => {
    expect(computeAnnualizedSavings(100, 3)).toBe(400);
  });

  it('validates initiative', () => {
    const errs = validateInitiative({ title: 'ab', target_amount: -5 });
    expect(errs.length).toBeGreaterThan(0);
    const ok = validateInitiative({ title: 'Valid initiative', target_amount: 100 });
    expect(ok).toHaveLength(0);
  });
});
