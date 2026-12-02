import {
  evaluateQC,
  instrumentCalibrationDue,
  limitCheck,
  limsStats,
  sampleHealth,
  testRank,
} from './lims-math.util';

describe('lims math', () => {
  it('classifies a measured value against limits', () => {
    expect(limitCheck(50, 40, 60)).toBe('within');
    expect(limitCheck(30, 40, 60)).toBe('below');
    expect(limitCheck(70, 40, 60)).toBe('above');
    expect(limitCheck(null, 40, 60)).toBe('within');
  });

  it('evaluates simple QC with z-score bands', () => {
    const onTarget = evaluateQC({ measured: 100, target: 100, lower: 90, upper: 110 });
    expect(onTarget.result).toBe('pass');
    const warning = evaluateQC({ measured: 112.5, target: 100, lower: 90, upper: 110 });
    expect(warning.result).toBe('warning');
    const fail = evaluateQC({ measured: 140, target: 100, lower: 90, upper: 110 });
    expect(fail.result).toBe('fail');
  });

  it('computes sample health with aging and overdue', () => {
    const received = new Date(Date.UTC(2026, 0, 1)).toISOString();
    const due = new Date(Date.UTC(2026, 0, 10)).toISOString();
    const health = sampleHealth(
      {
        status: 'in_progress',
        received_at: received,
        due_date: due,
        tests: [{ status: 'passed' }, { status: 'failed' }, { status: 'pending' }],
      },
      new Date(Date.UTC(2026, 0, 5)).toISOString(),
    );
    expect(health.days_received).toBe(4);
    expect(health.aging_band).toBe('normal');
    expect(health.passed).toBe(1);
    expect(health.failed).toBe(1);
    expect(health.overdue).toBe(false);
  });

  it('flags overdue samples past due date', () => {
    const received = new Date(Date.UTC(2026, 0, 1)).toISOString();
    const due = new Date(Date.UTC(2026, 0, 5)).toISOString();
    const health = sampleHealth(
      { status: 'in_progress', received_at: received, due_date: due, tests: [] },
      new Date(Date.UTC(2026, 0, 10)).toISOString(),
    );
    expect(health.overdue).toBe(true);
    expect(health.aging_band).toBe('aging');
  });

  it('computes instrument calibration due status', () => {
    const due = instrumentCalibrationDue('2026-01-01', 30, new Date(Date.UTC(2026, 1, 10)).toISOString());
    expect(due.days_since).toBe(40);
    expect(due.days_until_due).toBe(-10);
    expect(due.overdue).toBe(true);
    const notDue = instrumentCalibrationDue('2026-02-01', 30, new Date(Date.UTC(2026, 1, 10)).toISOString());
    expect(notDue.overdue).toBe(false);
    expect(instrumentCalibrationDue(null, 30).days_since).toBeNull();
  });

  it('ranks test statuses', () => {
    expect(testRank('pending')).toBe(0);
    expect(testRank('passed')).toBe(2);
    expect(testRank('cancelled')).toBe(5);
    expect(testRank('unknown')).toBe(-1);
  });

  it('aggregates lims stats', () => {
    const stats = limsStats([
      { status: 'completed' },
      { status: 'completed' },
      { status: 'received' },
      { status: 'rejected' },
    ]);
    expect(stats.total).toBe(4);
    expect(stats.completed).toBe(2);
    expect(stats.completion_pct).toBe(50);
  });
});
