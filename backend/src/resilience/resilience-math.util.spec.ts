import {
  buildRiskMatrix,
  daysUntilReview,
  drillConformance,
  inherentRisk,
  planGapScore,
  residualRisk,
  resilienceScore,
  riskBand,
} from './resilience-math.util';

describe('resilience math', () => {
  it('scores inherent and residual risk within a 25-point scale', () => {
    expect(inherentRisk(5, 5)).toBe(25);
    expect(inherentRisk(9, 5)).toBe(25);
    expect(inherentRisk(0, 5)).toBe(5);
    expect(residualRisk(5, 5, 0)).toBe(25);
    expect(residualRisk(5, 5, 100)).toBe(5);
    expect(residualRisk(5, 5, 50)).toBe(15);
  });

  it('maps scores to the correct bands', () => {
    expect(riskBand(25)).toBe('critical');
    expect(riskBand(18)).toBe('critical');
    expect(riskBand(13)).toBe('high');
    expect(riskBand(8)).toBe('elevated');
    expect(riskBand(4)).toBe('moderate');
    expect(riskBand(1)).toBe('low');
  });

  it('builds a risk matrix with open counts and a highest band', () => {
    const matrix = buildRiskMatrix([
      { likelihood: 5, impact: 5, control_effectiveness: 0, status: 'open' },
      { likelihood: 2, impact: 2, control_effectiveness: 100, status: 'closed' },
      { likelihood: 4, impact: 4, control_effectiveness: 20, status: 'monitored' },
    ]);
    expect(matrix.bands.critical).toBe(1);
    expect(matrix.open).toBe(2);
    expect(matrix.highest).toBe('critical');
    expect(matrix.average_residual).toBeGreaterThan(0);
  });

  it('evaluates plan gap conformance with criticality weighting', () => {
    const inputs = {
      criticality: 'critical' as const,
      process_rto_hours: 4,
      process_rpo_hours: 1,
      plan_rto_hours: 4,
      plan_rpo_hours: 1,
    };
    expect(planGapScore(inputs)).toBe(100);
    expect(
      planGapScore({ ...inputs, plan_rto_hours: 8 }),
    ).toBeLessThan(planGapScore({ ...inputs, criticality: 'low', plan_rto_hours: 8 }));
    expect(planGapScore({ ...inputs, plan_rto_hours: 100, plan_rpo_hours: 100 })).toBe(0);
  });

  it('passes a drill only when both recovery objectives are met', () => {
    expect(drillConformance(4, 1, 4, 1)).toEqual({ passed: true, score: 100 });
    expect(drillConformance(6, 1, 4, 1).passed).toBe(false);
    expect(drillConformance(4, 3, 4, 1).score).toBeLessThan(100);
    expect(drillConformance(100, 100, 4, 1).score).toBe(0);
  });

  it('combines coverage, risk and drills into an overall posture score', () => {
    const matrix = buildRiskMatrix([
      { likelihood: 2, impact: 2, control_effectiveness: 80, status: 'monitored' },
    ]);
    const score = resilienceScore({
      processes: 4,
      criticalProcessesWithActivePlans: 4,
      criticalProcesses: 4,
      riskMatrix: matrix,
      drillsPassed: 2,
      drillsTotal: 2,
    });
    expect(score).toBeGreaterThan(70);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('reports overdue reviews as negative day counts', () => {
    expect(daysUntilReview(null)).toBeNull();
    expect(daysUntilReview('not-a-date')).toBeNull();
    const past = new Date(Date.now() - 3 * 86_400_000);
    expect(daysUntilReview(past)).toBeLessThan(0);
  });
});
