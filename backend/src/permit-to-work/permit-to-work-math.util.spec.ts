import {
  approvalCompleteness,
  confinementEntryDelayMinutes,
  gasTestAgeMinutes,
  gasTestFresh,
  hotWorkFireWatchMinutes,
  isolationCompleteness,
  jsaExposure,
  permitValidity,
  ptwComplianceScore,
  requiredApproverRoles,
  residualRisk,
  riskBand,
  riskRating,
  round2,
} from './permit-to-work-math.util';

const now = new Date('2026-12-18T12:00:00.000Z');
const minutes = (count: number) =>
  new Date(now.getTime() + count * 60_000).toISOString();
const minutesAgo = (count: number) =>
  new Date(now.getTime() - count * 60_000).toISOString();

describe('permit-to-work-math.util', () => {
  describe('riskRating', () => {
    it('multiplies severity by likelihood', () => {
      expect(riskRating(3, 4)).toBe(12);
      expect(riskRating(5, 5)).toBe(25);
      expect(riskRating(1, 1)).toBe(1);
    });

    it('clamps scores outside the 1..5 scale instead of returning zero', () => {
      expect(riskRating(0, 4)).toBe(4);
      expect(riskRating(9, 2)).toBe(10);
      expect(riskRating(3, Number.NaN)).toBe(3);
    });
  });

  describe('riskBand', () => {
    it('maps every band boundary', () => {
      expect(riskBand(1)).toBe('low');
      expect(riskBand(4)).toBe('low');
      expect(riskBand(5)).toBe('medium');
      expect(riskBand(9)).toBe('medium');
      expect(riskBand(10)).toBe('high');
      expect(riskBand(15)).toBe('high');
      expect(riskBand(16)).toBe('extreme');
      expect(riskBand(25)).toBe('extreme');
    });

    it('treats a missing rating as the lowest band', () => {
      expect(riskBand(0)).toBe('low');
    });
  });

  describe('residualRisk', () => {
    it('reports inherent and residual risk with their bands', () => {
      const result = residualRisk({
        severity: 5,
        likelihood: 4,
        residual_severity: 2,
        residual_likelihood: 2,
      });
      expect(result.score).toBe(20);
      expect(result.band).toBe('extreme');
      expect(result.residual_score).toBe(4);
      expect(result.residual_band).toBe('low');
    });

    it('defaults the residual score to the inherent score', () => {
      const result = residualRisk({ severity: 3, likelihood: 3 });
      expect(result.residual_score).toBe(9);
      expect(result.residual_band).toBe('medium');
    });
  });

  describe('permitValidity', () => {
    const validFrom = minutes(-60);
    const validTo = minutes(60);

    it('reports a window that has not opened yet', () => {
      const result = permitValidity(minutes(30), minutes(90), now);
      expect(result.status).toBe('not_started');
      expect(result.expired).toBe(false);
      expect(result.minutes_remaining).toBe(90);
    });

    it('reports the minutes remaining inside a live window', () => {
      const result = permitValidity(validFrom, validTo, now);
      expect(result.status).toBe('valid');
      expect(result.minutes_remaining).toBe(60);
      expect(result.minutes_overdue).toBe(0);
    });

    it('expires from valid_to and reports how late the permit is', () => {
      const result = permitValidity(minutes(-120), minutes(-30), now);
      expect(result.status).toBe('expired');
      expect(result.expired).toBe(true);
      expect(result.minutes_remaining).toBe(0);
      expect(result.minutes_overdue).toBe(30);
    });

    it('rejects a missing or unparseable window as invalid', () => {
      expect(permitValidity(null, validTo, now).status).toBe('invalid');
      expect(permitValidity(validFrom, 'not-a-date', now).status).toBe('invalid');
    });
  });

  describe('gasTestFresh', () => {
    it('accepts a reading taken less than 30 minutes ago', () => {
      expect(gasTestFresh(minutesAgo(5), 30, now)).toBe(true);
      expect(gasTestFresh(minutesAgo(29), 30, now)).toBe(true);
    });

    it('rejects readings at or beyond the 30 minute limit', () => {
      expect(gasTestFresh(minutesAgo(30), 30, now)).toBe(true);
      expect(gasTestFresh(minutesAgo(31), 30, now)).toBe(false);
      expect(gasTestFresh(minutesAgo(200), 30, now)).toBe(false);
    });

    it('treats a future-dated reading as fresh and rejects missing readings', () => {
      expect(gasTestAgeMinutes(minutes(10), now)).toBe(0);
      expect(gasTestFresh(minutes(10), 30, now)).toBe(true);
      expect(gasTestFresh(null, 30, now)).toBe(false);
      expect(gasTestFresh('nonsense', 30, now)).toBe(false);
      expect(Number.isNaN(gasTestAgeMinutes('nonsense', now))).toBe(true);
    });

    it('measures the age of a reading in whole minutes', () => {
      expect(gasTestAgeMinutes(minutesAgo(42), now)).toBe(42);
      expect(gasTestAgeMinutes(minutesAgo(1), now)).toBe(1);
    });
  });

  describe('isolationCompleteness', () => {
    it('is complete only once every isolation is verified', () => {
      const partial = isolationCompleteness([
        { status: 'verified' },
        { status: 'applied' },
        { status: 'pending' },
      ]);
      expect(partial.required).toBe(3);
      expect(partial.verified).toBe(1);
      expect(partial.pending).toBe(1);
      expect(partial.complete).toBe(false);
      expect(partial.verified_ratio).toBe(33.33);

      const full = isolationCompleteness([
        { status: 'verified' },
        { status: 'verified' },
      ]);
      expect(full.complete).toBe(true);
      expect(full.verified_ratio).toBe(100);
    });

    it('counts removed isolations and never calls an empty set complete', () => {
      const cleared = isolationCompleteness([
        { status: 'removed' },
        { status: 'verified' },
      ]);
      expect(cleared.removed).toBe(1);
      expect(cleared.complete).toBe(false);
      expect(isolationCompleteness([]).complete).toBe(false);
    });
  });

  describe('approvalCompleteness', () => {
    it('requires the safety officer for medium risk', () => {
      const missing = approvalCompleteness(requiredApproverRoles('medium'), []);
      expect(missing.required_roles).toEqual(['safety_officer']);
      expect(missing.complete).toBe(false);
      const decided = approvalCompleteness(requiredApproverRoles('medium'), [
        { approver_role: 'safety_officer', decision: 'approved' },
      ]);
      expect(decided.complete).toBe(true);
      expect(decided.missing_roles).toEqual([]);
    });

    it('requires the area owner and the safety officer for high and extreme risk', () => {
      expect(requiredApproverRoles('high')).toEqual([
        'area_owner',
        'safety_officer',
      ]);
      const partial = approvalCompleteness(requiredApproverRoles('extreme'), [
        { approver_role: 'safety_officer', decision: 'approved' },
      ]);
      expect(partial.missing_roles).toEqual(['area_owner']);
      expect(partial.complete).toBe(false);
      expect(partial.approved_count).toBe(1);
    });

    it('reports a rejection and never completes on it', () => {
      const result = approvalCompleteness(requiredApproverRoles('medium'), [
        { approver_role: 'safety_officer', decision: 'rejected' },
      ]);
      expect(result.rejected_roles).toEqual(['safety_officer']);
      expect(result.complete).toBe(false);
    });

    it('needs no approvals for low risk', () => {
      const result = approvalCompleteness(requiredApproverRoles('low'), []);
      expect(result.required_roles).toEqual([]);
      expect(result.complete).toBe(true);
    });
  });

  describe('ptwComplianceScore', () => {
    it('blends in-window closure with isolation completeness', () => {
      const result = ptwComplianceScore([
        {
          status: 'closed',
          valid_to: minutes(0),
          closed_at: minutes(-10),
          isolation_required_count: 2,
          isolation_verified_count: 2,
        },
        {
          status: 'closed',
          valid_to: minutes(-60),
          closed_at: minutes(-10),
          isolation_required_count: 2,
          isolation_verified_count: 1,
        },
        {
          status: 'active',
          valid_to: minutes(30),
          closed_at: null,
          isolation_required_count: 1,
          isolation_verified_count: 1,
        },
      ]);
      expect(result.permits_evaluated).toBe(3);
      expect(result.closed_permits).toBe(2);
      expect(result.closed_within_window_pct).toBe(50);
      expect(result.permits_with_isolations).toBe(3);
      expect(result.complete_isolation_count).toBe(2);
      expect(result.complete_isolation_pct).toBe(66.67);
      expect(result.score).toBe(56.67);
    });

    it('scores an empty programme as fully compliant', () => {
      const result = ptwComplianceScore([]);
      expect(result.score).toBe(100);
      expect(result.closed_within_window_pct).toBe(100);
      expect(result.complete_isolation_pct).toBe(100);
    });
  });

  describe('hotWorkFireWatchMinutes', () => {
    it('adds the post-work watch to the worked duration', () => {
      expect(
        hotWorkFireWatchMinutes({
          work_started_at: minutesAgo(90),
          work_completed_at: minutesAgo(30),
          post_watch_minutes: 30,
        }),
      ).toBe(90);
    });

    it('runs the watch up to the as-of time while work is still in progress', () => {
      expect(
        hotWorkFireWatchMinutes({
          work_started_at: minutesAgo(20),
          work_completed_at: null,
          post_watch_minutes: 0,
          as_of: now,
        }),
      ).toBe(20);
    });

    it('returns zero for a missing start time', () => {
      expect(
        hotWorkFireWatchMinutes({
          work_started_at: null,
          work_completed_at: minutesAgo(10),
        }),
      ).toBe(0);
    });
  });

  describe('confinementEntryDelayMinutes', () => {
    it('measures the delay between activation and first entry', () => {
      expect(
        confinementEntryDelayMinutes({
          permit_activated_at: minutesAgo(45),
          entry_at: minutesAgo(30),
        }),
      ).toBe(15);
    });

    it('clamps an entry logged before activation and ignores missing data', () => {
      expect(
        confinementEntryDelayMinutes({
          permit_activated_at: minutesAgo(10),
          entry_at: minutesAgo(40),
        }),
      ).toBe(0);
      expect(
        confinementEntryDelayMinutes({
          permit_activated_at: minutesAgo(10),
          entry_at: null,
        }),
      ).toBe(0);
    });
  });

  describe('jsaExposure', () => {
    const steps = [
      { severity: 5, likelihood: 4, residual_severity: 3, residual_likelihood: 3 },
      { severity: 3, likelihood: 3, residual_severity: 2, residual_likelihood: 2 },
      { severity: 2, likelihood: 2, residual_severity: 1, residual_likelihood: 1 },
    ];

    it('counts hazards per residual band and reports the worst rating', () => {
      const result = jsaExposure(steps);
      expect(result.step_count).toBe(3);
      expect(result.by_band).toEqual({ low: 2, medium: 1, high: 0, extreme: 0 });
      expect(result.max_inherent_rating).toBe(20);
      expect(result.max_residual_rating).toBe(9);
      expect(result.average_residual_rating).toBe(4.67);
    });

    it('honours stored ratings instead of recomputing them', () => {
      const result = jsaExposure([
        { risk_rating: 18, residual_rating: 16, severity: 1, likelihood: 1 },
      ]);
      expect(result.max_inherent_rating).toBe(18);
      expect(result.by_band.extreme).toBe(1);
    });

    it('returns an empty exposure for an empty analysis', () => {
      const result = jsaExposure([]);
      expect(result.step_count).toBe(0);
      expect(result.max_residual_rating).toBe(0);
      expect(result.average_residual_rating).toBe(0);
    });
  });

  describe('round2', () => {
    it('rounds to two decimals and guards against non-numbers', () => {
      expect(round2(10.126)).toBe(10.13);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });
});