import {
  applicationScore,
  daysBetween,
  funnelMetrics,
  hiringStats,
  isTerminalStage,
  offerAcceptance,
  requisitionHealth,
  salaryBandCheck,
  stageRank,
} from './recruiting-math.util';

describe('recruiting math', () => {
  it('computes a weighted interview score', () => {
    expect(applicationScore([{ score: 80, weight: 2 }, { score: 60, weight: 1 }])).toBe(73.33);
  });

  it('defaults missing weights to one and handles empty input', () => {
    expect(applicationScore([{ score: 90 }, { score: 70 }])).toBe(80);
    expect(applicationScore([])).toBe(0);
  });

  it('ranks stages monotonically and treats hired/rejected/withdrawn as terminal', () => {
    expect(stageRank('applied')).toBe(0);
    expect(stageRank('offer')).toBe(4);
    expect(stageRank('hired')).toBe(5);
    expect(isTerminalStage('hired')).toBe(true);
    expect(isTerminalStage('screen')).toBe(false);
  });

  it('computes requisition health with aging bands and breaches', () => {
    const created = new Date(Date.UTC(2026, 0, 1)).toISOString();
    const target = new Date(Date.UTC(2026, 2, 15)).toISOString();
    const health = requisitionHealth(
      { openings: 3, filled: 1, created_at: created, target_date: target, status: 'open', applications: 12 },
      new Date(Date.UTC(2026, 1, 20)).toISOString(),
    );
    expect(health.fill_pct).toBe(33.33);
    expect(health.remaining).toBe(2);
    expect(health.aging_band).toBe('aging');
    expect(health.breached).toBe(false);
    expect(health.days_to_target).toBeGreaterThan(0);
  });

  it('flags a requisition past its target date as breached', () => {
    const created = new Date(Date.UTC(2026, 0, 1)).toISOString();
    const target = new Date(Date.UTC(2026, 0, 10)).toISOString();
    const health = requisitionHealth(
      { openings: 1, filled: 0, created_at: created, target_date: target, status: 'open', applications: 0 },
      new Date(Date.UTC(2026, 0, 20)).toISOString(),
    );
    expect(health.breached).toBe(true);
    expect(health.aging_band).toBe('normal');
  });

  it('builds a funnel with monotonic counts', () => {
    const rows = [
      { stage: 'applied' },
      { stage: 'applied' },
      { stage: 'screen' },
      { stage: 'interview' },
      { stage: 'hired' },
    ];
    const funnel = funnelMetrics(rows);
    expect(funnel.map((r) => r.count)).toEqual([5, 3, 2, 2, 1, 1]);
    expect(funnel[0].conversion_pct).toBe(100);
  });

  it('computes offer acceptance rate against decided offers only', () => {
    const summary = offerAcceptance([
      { status: 'sent' },
      { status: 'accepted' },
      { status: 'accepted' },
      { status: 'declined' },
    ]);
    expect(summary.total).toBe(4);
    expect(summary.accepted).toBe(2);
    expect(summary.open).toBe(1);
    expect(summary.acceptance_pct).toBe(66.67);
  });

  it('classifies salary against a budget band', () => {
    expect(salaryBandCheck(60000, 50000, 80000)).toBe('within');
    expect(salaryBandCheck(40000, 50000, 80000)).toBe('below');
    expect(salaryBandCheck(100000, 50000, 80000)).toBe('above');
    expect(salaryBandCheck(60000, null, null)).toBe('within');
  });

  it('aggregates hiring statistics', () => {
    const stats = hiringStats([
      { stage: 'applied', rating: 80 },
      { stage: 'screen', rating: 70 },
      { stage: 'hired', rating: 90 },
      { stage: 'rejected', rating: 50 },
      { stage: 'withdrawn' },
    ]);
    expect(stats.total).toBe(5);
    expect(stats.hired).toBe(1);
    expect(stats.active).toBe(2);
    expect(stats.average_rating).toBe(72.5);
    expect(stats.hire_pct).toBe(20);
  });

  it('counts calendar days between dates', () => {
    expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10);
    expect(daysBetween('2026-01-11', '2026-01-01')).toBe(-10);
  });
});
