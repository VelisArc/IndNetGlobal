import {
  actionDueState,
  addDays,
  addMonths,
  assessRisk,
  daysBetween,
  daysSinceLatest,
  evaluateGasTest,
  inspectionScore,
  isRecordable,
  lastMonthKeys,
  normaliseChecklist,
  permitConflictReason,
  permitOverlaps,
  permitRemainingHours,
  permitTimeState,
  reviewState,
  riskLevel,
  riskScore,
  safetyRates,
  trendSeries,
} from './ehs-math.util';

describe('EHS maths', () => {
  it('scores and bands the 5x5 risk matrix', () => {
    expect(riskScore(3, 4)).toBe(12);
    expect(riskScore(0, 9)).toBe(5);
    expect(riskScore(9, 9)).toBe(25);
    expect(riskLevel(4)).toBe('low');
    expect(riskLevel(5)).toBe('medium');
    expect(riskLevel(9)).toBe('medium');
    expect(riskLevel(10)).toBe('high');
    expect(riskLevel(15)).toBe('high');
    expect(riskLevel(16)).toBe('critical');
    expect(riskLevel(25)).toBe('critical');
  });

  it('assesses initial and residual risk with a reduction percentage', () => {
    const result = assessRisk({
      likelihood: 4,
      severity: 5,
      residualLikelihood: 2,
      residualSeverity: 2,
    });
    expect(result).toEqual({
      risk_score: 20,
      risk_level: 'critical',
      residual_score: 4,
      residual_level: 'low',
      reduction_percent: 80,
    });
    expect(assessRisk({ likelihood: 2, severity: 2 }).residual_score).toBeNull();
    expect(assessRisk({ likelihood: 2, severity: 2 }).reduction_percent).toBeNull();
  });

  it('computes review windows against a supplied date', () => {
    expect(reviewState('2026-01-10', '2026-01-15')).toEqual({
      due: true,
      overdue: true,
      days_until: -5,
    });
    expect(reviewState('2026-01-20', '2026-01-15')).toEqual({
      due: true,
      overdue: false,
      days_until: 5,
    });
    expect(reviewState('2026-03-01', '2026-01-15').due).toBe(false);
    expect(reviewState(null, '2026-01-15')).toEqual({
      due: false,
      overdue: false,
      days_until: null,
    });
  });

  it('classifies recordable and lost-time incidents', () => {
    expect(
      isRecordable({
        incident_type: 'injury',
        severity: 'moderate',
        medical_treatment: true,
      }),
    ).toBe(true);
    expect(
      isRecordable({
        incident_type: 'injury',
        severity: 'minor',
        lost_time_days: 2,
      }),
    ).toBe(true);
    expect(
      isRecordable({
        incident_type: 'near_miss',
        severity: 'critical',
      }),
    ).toBe(false);
    expect(
      isRecordable({
        incident_type: 'property_damage',
        severity: 'minor',
      }),
    ).toBe(false);
  });

  it('calculates standard safety rates and refuses to fake them', () => {
    const rates = safetyRates({
      hoursWorked: 500_000,
      lostTimeIncidents: 2,
      recordableIncidents: 5,
      lostDays: 12,
      dartCases: 3,
    });
    expect(rates.ltifr).toBe(0.8);
    expect(rates.trir).toBe(2);
    expect(rates.dart_rate).toBe(1.2);
    expect(rates.severity_rate).toBe(4.8);
    expect(rates.factor).toBe(200_000);

    const noHours = safetyRates({
      hoursWorked: 0,
      lostTimeIncidents: 1,
      recordableIncidents: 1,
      lostDays: 1,
    });
    expect(noHours.ltifr).toBeNull();
    expect(noHours.trir).toBeNull();
  });

  it('scores inspections by weight and counts critical failures', () => {
    const result = inspectionScore([
      { label: 'Guards', weight: 3, compliant: true },
      { label: 'Emergency exit', weight: 2, compliant: false, critical: true },
      { label: 'Signage', weight: 1, compliant: false },
    ]);
    expect(result.score).toBe(50);
    expect(result.findings_count).toBe(2);
    expect(result.critical_findings).toBe(1);
    expect(result.failed_labels).toEqual(['Emergency exit', 'Signage']);
    expect(inspectionScore([]).score).toBe(0);
  });

  it('normalises checklist input without trusting weights or labels', () => {
    const checklist = normaliseChecklist([
      { label: '  Guard rails ', weight: -4, compliant: true },
      { label: '', compliant: false },
      { label: 'PPE', weight: 2, compliant: false, critical: true, notes: 42 },
    ]);
    expect(checklist).toHaveLength(2);
    expect(checklist[0]).toMatchObject({ label: 'Guard rails', weight: 0.01, compliant: true });
    expect(checklist[1]).toMatchObject({ label: 'PPE', weight: 2, critical: true, notes: '' });
  });

  it('classifies permit windows and remaining hours', () => {
    expect(permitTimeState('2026-01-01T08:00:00Z', '2026-01-01T16:00:00Z', '2026-01-01T12:00:00Z')).toBe(
      'active',
    );
    expect(permitTimeState('2026-01-01T08:00:00Z', '2026-01-01T16:00:00Z', '2026-01-01T07:00:00Z')).toBe(
      'not_started',
    );
    expect(permitTimeState('2026-01-01T08:00:00Z', '2026-01-01T16:00:00Z', '2026-01-01T17:00:00Z')).toBe(
      'expired',
    );
    expect(permitRemainingHours('2026-01-01T16:00:00Z', '2026-01-01T12:00:00Z')).toBe(4);
    expect(permitRemainingHours('2026-01-01T10:00:00Z', '2026-01-01T12:00:00Z')).toBe(0);
  });

  it('detects overlapping permits and coordination conflicts', () => {
    expect(
      permitOverlaps(
        { valid_from: '2026-01-01T08:00:00Z', valid_to: '2026-01-01T16:00:00Z' },
        { valid_from: '2026-01-01T15:00:00Z', valid_to: '2026-01-01T20:00:00Z' },
      ),
    ).toBe(true);
    expect(
      permitOverlaps(
        { valid_from: '2026-01-01T08:00:00Z', valid_to: '2026-01-01T16:00:00Z' },
        { valid_from: '2026-01-01T16:00:00Z', valid_to: '2026-01-01T20:00:00Z' },
      ),
    ).toBe(false);
    expect(permitConflictReason('hot_work', 'hot_work')).toContain('Duplicate');
    expect(permitConflictReason('hot_work', 'chemical_handling')).toContain('coordination review');
    expect(permitConflictReason('electrical', 'chemical_handling')).toContain('coordination review');
    expect(permitConflictReason('general', 'work_at_height')).toBeNull();
  });

  it('validates gas test readings and their age', () => {
    const pass = evaluateGasTest(
      {
        oxygen_percent: 20.9,
        lel_percent: 0,
        h2s_ppm: 0,
        co_ppm: 2,
        tested_at: '2026-01-01T08:00:00Z',
      },
      '2026-01-01T12:00:00Z',
    );
    expect(pass.passed).toBe(true);
    expect(pass.age_hours).toBe(4);

    const fail = evaluateGasTest(
      {
        oxygen_percent: 18,
        lel_percent: 12,
        h2s_ppm: 15,
        co_ppm: 60,
        tested_at: '2026-01-01T00:00:00Z',
      },
      '2026-01-01T12:00:00Z',
    );
    expect(fail.passed).toBe(false);
    expect(fail.failures.join(' ')).toContain('Oxygen');
    expect(fail.failures.join(' ')).toContain('LEL');
    expect(fail.failures.join(' ')).toContain('H2S');
    expect(fail.failures.join(' ')).toContain('CO');
    expect(fail.failures.join(' ')).toContain('older than 8 hours');

    expect(evaluateGasTest(null).passed).toBe(false);
  });

  it('ages corrective actions against their due date', () => {
    expect(actionDueState('open', '2026-01-01', '2026-01-10')).toEqual({
      state: 'overdue',
      days_overdue: 9,
      days_until_due: -9,
    });
    expect(actionDueState('in_progress', '2026-01-15', '2026-01-10').state).toBe('due_soon');
    expect(actionDueState('open', '2026-03-01', '2026-01-10').state).toBe('scheduled');
    expect(actionDueState('verified', '2026-01-01', '2026-01-10').state).toBe('closed');
  });

  it('adds months without overflowing short months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-01-15', -2)).toBe('2025-11-15');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
  });

  it('builds trailing month keys and fills trend gaps', () => {
    expect(lastMonthKeys(3, '2026-02-14')).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(
      trendSeries(['2025-12-03', '2026-02-01', '2026-02-20', '2024-01-01'], 3, '2026-02-14'),
    ).toEqual([
      { period: '2025-12', count: 1 },
      { period: '2026-01', count: 0 },
      { period: '2026-02', count: 2 },
    ]);
    expect(daysSinceLatest(['2026-01-01', '2026-01-10'], '2026-01-15')).toBe(5);
    expect(daysSinceLatest([], '2026-01-15')).toBeNull();
  });
});
