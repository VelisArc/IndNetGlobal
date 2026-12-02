import {
  APPLICATION_TRANSITIONS,
  AWARD_TRANSITIONS,
  allowableExpenses,
  awardUtilization,
  budgetHeadroom,
  canTransition,
  complianceScore,
  complianceState,
  daysUntil,
  disbursementSchedule,
  matchingRatio,
  matchingRequirement,
  milestoneState,
  portfolioSummary,
  round2,
  validateTransition,
} from './grants-math.util';

describe('grants math', () => {
  describe('rounding and dates', () => {
    it('rounds to two decimals', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(-1.005)).toBe(-1);
    });

    it('guards non-finite values', () => {
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });

    it('counts UTC calendar days until a due date', () => {
      expect(daysUntil('2026-01-10T00:00:00Z', '2026-01-01T00:00:00Z')).toBe(9);
    });

    it('returns negative days for overdue work', () => {
      expect(daysUntil('2025-12-31T00:00:00Z', '2026-01-01T00:00:00Z')).toBe(-1);
    });

    it('returns zero for missing or invalid dates', () => {
      expect(daysUntil(null)).toBe(0);
      expect(daysUntil('not-a-date')).toBe(0);
    });
  });

  describe('state machines', () => {
    it('allows legal application transitions', () => {
      expect(canTransition(APPLICATION_TRANSITIONS, 'draft', 'submitted')).toBe(true);
      expect(canTransition(APPLICATION_TRANSITIONS, 'submitted', 'under_review')).toBe(true);
      expect(canTransition(APPLICATION_TRANSITIONS, 'under_review', 'awarded')).toBe(true);
    });

    it('blocks illegal and terminal application transitions', () => {
      expect(canTransition(APPLICATION_TRANSITIONS, 'draft', 'awarded')).toBe(false);
      expect(canTransition(APPLICATION_TRANSITIONS, 'awarded', 'submitted')).toBe(false);
      expect(canTransition(APPLICATION_TRANSITIONS, 'rejected', 'under_review')).toBe(false);
    });

    it('explains why an application transition is rejected', () => {
      expect(validateTransition(APPLICATION_TRANSITIONS, 'draft', 'awarded', 'application')).toContain(
        'Illegal application transition',
      );
      expect(validateTransition(APPLICATION_TRANSITIONS, 'draft', 'draft')).toContain('Already');
    });

    it('allows hold recovery but keeps terminal awards closed', () => {
      expect(canTransition(AWARD_TRANSITIONS, 'active', 'on_hold')).toBe(true);
      expect(canTransition(AWARD_TRANSITIONS, 'on_hold', 'active')).toBe(true);
      expect(canTransition(AWARD_TRANSITIONS, 'clawed_back', 'active')).toBe(false);
      expect(canTransition(AWARD_TRANSITIONS, 'completed', 'on_hold')).toBe(false);
    });

    it('derives milestone states from dates and stored status', () => {
      const asOf = '2026-01-01T00:00:00Z';
      expect(milestoneState('2025-12-31T00:00:00Z', asOf)).toBe('overdue');
      expect(milestoneState('2026-01-05T00:00:00Z', asOf, 14)).toBe('due_soon');
      expect(milestoneState('2026-06-01T00:00:00Z', asOf)).toBe('on_track');
      expect(milestoneState('2020-01-01T00:00:00Z', asOf, 14, 'submitted')).toBe('submitted');
      expect(milestoneState('2020-01-01T00:00:00Z', asOf, 14, 'accepted')).toBe('accepted');
    });

    it('respects explicit overdue and waived compliance states', () => {
      const asOf = '2026-01-01T00:00:00Z';
      expect(complianceState('2026-06-01T00:00:00Z', asOf, 7, 'overdue')).toBe('overdue');
      expect(complianceState('2020-01-01T00:00:00Z', asOf, 7, 'waived')).toBe('waived');
      expect(complianceState('2020-01-01T00:00:00Z', asOf, 7)).toBe('overdue');
    });
  });

  describe('budgets and utilization', () => {
    it('computes clamped award utilization', () => {
      expect(awardUtilization(50, 200)).toBe(25);
      expect(awardUtilization(300, 200)).toBe(100);
      expect(awardUtilization(10, 0)).toBe(0);
    });

    it('computes never-negative program headroom', () => {
      expect(budgetHeadroom(1000, [200, 300])).toBe(500);
      expect(budgetHeadroom(100, [200])).toBe(0);
      expect(budgetHeadroom(0, [])).toBe(0);
    });

    it('computes matching requirements and ratios', () => {
      expect(matchingRequirement(1000, 25)).toBe(250);
      expect(matchingRequirement(1000, -5)).toBe(0);
      expect(matchingRatio(1000, 250)).toBe(25);
      expect(matchingRatio(0, 250)).toBe(0);
    });
  });

  describe('milestone schedules', () => {
    it('accumulates milestone amounts and remaining budget', () => {
      const result = disbursementSchedule(
        [
          { title: 'Kickoff', amount: 100, due_date: '2026-02-01' },
          { title: 'Prototype', amount: 250, due_date: '2026-04-01' },
        ],
        500,
      );
      expect(result.total).toBe(350);
      expect(result.remaining).toBe(150);
      expect(result.rows[1].cumulative).toBe(350);
      expect(result.over_awarded).toBe(false);
    });

    it('clips amounts beyond the award and flags over-awarding', () => {
      const result = disbursementSchedule(
        [
          { title: 'A', amount: 400 },
          { title: 'B', amount: 400 },
        ],
        500,
      );
      expect(result.total).toBe(500);
      expect(result.rows[1].amount).toBe(100);
      expect(result.over_awarded).toBe(true);
    });

    it('handles an empty schedule', () => {
      const result = disbursementSchedule([], 1000);
      expect(result.rows).toEqual([]);
      expect(result.remaining).toBe(1000);
    });
  });

  describe('expenses and compliance', () => {
    it('separates allowable and disallowed expenses', () => {
      const result = allowableExpenses(
        [
          { amount: 100, allowable: true },
          { amount: 50, allowable: false },
          { amount: -20, allowable: true },
        ],
        80,
      );
      expect(result.allowable).toBe(100);
      expect(result.disallowed).toBe(50);
      expect(result.allowable_pct).toBe(66.67);
      expect(result.variance_to_disbursed).toBe(-20);
    });

    it('returns zero percentages for an empty expense set', () => {
      const result = allowableExpenses([]);
      expect(result.total).toBe(0);
      expect(result.allowable_pct).toBe(0);
    });

    it('excludes waived obligations from the compliance score', () => {
      expect(
        complianceScore([
          { status: 'accepted' },
          { status: 'accepted' },
          { status: 'pending' },
          { status: 'waived' },
        ]),
      ).toBe(66.67);
    });

    it('treats a fully waived obligation set as compliant', () => {
      expect(complianceScore([{ status: 'waived' }])).toBe(100);
    });
  });

  describe('portfolio summary', () => {
    it('aggregates programs, applications and awards', () => {
      const result = portfolioSummary(
        [{ status: 'open' }, { status: 'draft' }],
        [{ status: 'awarded' }, { status: 'under_review' }],
        [
          { status: 'active', amount: 1000, disbursed_amount: 250 },
          { status: 'completed', amount: 500, disbursed_amount: 500 },
        ],
      );
      expect(result.programs).toBe(2);
      expect(result.open_programs).toBe(1);
      expect(result.awarded).toBe(1);
      expect(result.under_review).toBe(1);
      expect(result.awarded_total).toBe(1500);
      expect(result.disbursed_total).toBe(750);
      expect(result.utilization_pct).toBe(50);
    });

    it('returns zeroes for an empty portfolio', () => {
      const result = portfolioSummary([], [], []);
      expect(result.awards).toBe(0);
      expect(result.utilization_pct).toBe(0);
    });
  });
});
