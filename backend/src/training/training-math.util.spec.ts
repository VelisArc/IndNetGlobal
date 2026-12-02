import {
  assignmentPriority,
  certificateNumber,
  competencyCoverage,
  complianceMatrix,
  daysBetween,
  expiryState,
  isPassing,
  recertificationDue,
  seatAvailability,
  skillGap,
  trainingStats,
  weightedScore,
} from './training-math.util';

describe('training math', () => {
  it('computes a weighted assessment score', () => {
    expect(
      weightedScore([
        { score: 80, weight: 2 },
        { score: 60, weight: 1 },
      ]),
    ).toBe(73.33);
  });

  it('defaults missing weights to one and handles empty input', () => {
    expect(weightedScore([{ score: 90 }, { score: 70 }])).toBe(80);
    expect(weightedScore([])).toBe(0);
  });

  it('compares scores against the passing threshold', () => {
    expect(isPassing(70, 70)).toBe(true);
    expect(isPassing(69.99, 70)).toBe(false);
  });

  it('classifies expiry with a warning window', () => {
    const asOf = '2026-11-30';
    expect(expiryState('2026-12-20', asOf, 30)).toBe('expiring');
    expect(expiryState('2027-03-01', asOf, 30)).toBe('valid');
    expect(expiryState('2026-11-01', asOf, 30)).toBe('expired');
    expect(expiryState(null, asOf, 30)).toBe('valid');
  });

  it('counts calendar days between two dates', () => {
    expect(daysBetween('2026-11-30', '2026-12-10')).toBe(10);
    expect(daysBetween('2026-12-10', '2026-11-30')).toBe(-10);
  });

  it('escalates overdue mandatory assignments', () => {
    const asOf = '2026-11-30';
    expect(assignmentPriority('2026-11-20', true, asOf)).toBe('critical');
    expect(assignmentPriority('2026-11-20', false, asOf)).toBe('high');
    expect(assignmentPriority('2026-12-03', true, asOf)).toBe('high');
    expect(assignmentPriority(null, false, asOf)).toBe('low');
  });

  it('builds a compliance matrix from roster and assignments', () => {
    const rows = complianceMatrix(
      [
        {
          id: 'r1',
          course_id: 'c1',
          role: 'operator',
          department: 'plant',
          mandatory: true,
        },
      ],
      [
        { ref: 'u1', role: 'operator', department: 'plant' },
        { ref: 'u2', role: 'operator', department: 'plant' },
        { ref: 'u3', role: 'auditor', department: 'quality' },
      ],
      [
        {
          course_id: 'c1',
          assignee_ref: 'u1',
          status: 'completed',
        },
      ],
      '2026-11-30',
    );
    expect(rows[0].required).toBe(2);
    expect(rows[0].completed).toBe(1);
    expect(rows[0].missing).toBe(1);
    expect(rows[0].compliance_pct).toBe(50);
  });

  it('does not count an expired certificate as compliant', () => {
    const rows = complianceMatrix(
      [{ id: 'r1', course_id: 'c1', role: 'operator' }],
      [{ ref: 'u1', role: 'operator' }],
      [
        {
          course_id: 'c1',
          assignee_ref: 'u1',
          status: 'completed',
          expires_at: '2026-10-01',
        },
      ],
      '2026-11-30',
    );
    expect(rows[0].expired).toBe(1);
    expect(rows[0].completed).toBe(0);
    expect(rows[0].compliance_pct).toBe(0);
  });

  it('lists recertifications due and sorts by urgency', () => {
    const rows = recertificationDue(
      [
        { status: 'valid', expires_at: '2027-06-01', holder_ref: 'u1' },
        { status: 'valid', expires_at: '2026-12-10', holder_ref: 'u2' },
        { status: 'valid', expires_at: '2026-11-01', holder_ref: 'u3' },
        { status: 'revoked', expires_at: '2026-12-01', holder_ref: 'u4' },
      ],
      '2026-11-30',
      30,
    );
    expect(rows.map((row) => row.holder_ref)).toEqual(['u3', 'u2']);
    expect(rows[0].expired).toBe(true);
  });

  it('scores competency gaps and coverage', () => {
    const skills = [
      { holder_ref: 'u1', skill_code: 'WELD', required_level: 5, current_level: 2 },
      { holder_ref: 'u1', skill_code: 'SAFE', required_level: 3, current_level: 3 },
      { holder_ref: 'u2', skill_code: 'ELEC', required_level: 4, current_level: 1 },
    ];
    const gaps = skillGap(skills);
    expect(gaps[0].gap).toBe(3);
    expect(gaps[0].severity).toBe('critical');
    expect(gaps[1].gap).toBe(0);
    expect(competencyCoverage(skills)).toBe(33.33);
  });

  it('aggregates training statistics', () => {
    const stats = trainingStats([
      { status: 'completed', score: 80 },
      { status: 'completed', score: 90 },
      { status: 'failed', score: 40 },
      { status: 'in_progress', score: 0 },
    ]);
    expect(stats.total).toBe(4);
    expect(stats.completion_pct).toBe(50);
    expect(stats.pass_pct).toBe(66.67);
    expect(stats.average_score).toBe(70);
  });

  it('builds a deterministic certificate number', () => {
    expect(certificateNumber('TRN', 7, '2026-11-30T10:00:00Z')).toBe('TRN-20261130-00007');
  });

  it('checks seat availability without overbooking', () => {
    expect(seatAvailability(10, 8, 3)).toEqual({
      seats_left: 2,
      accepted: 2,
      rejected: 1,
      feasible: false,
    });
    expect(seatAvailability(10, 8, 2).feasible).toBe(true);
    expect(seatAvailability(0, 0, 1).accepted).toBe(0);
  });
});
