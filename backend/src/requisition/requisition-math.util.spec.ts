import {
  APPROVAL_SLA_HOURS,
  averageApprovalHours,
  buildPrNumber,
  canTransition,
  computeEstimatedTotal,
  computeItemTotal,
  isApprovalOverdue,
  parsePrSequence,
  round2,
  summarizeRequisitions,
} from './requisition-math.util';

describe('requisition-math.util', () => {
  describe('transitions', () => {
    it('allows the happy path draft -> submitted -> under_review -> approved -> converted', () => {
      expect(canTransition('draft', 'submitted')).toBe(true);
      expect(canTransition('submitted', 'under_review')).toBe(true);
      expect(canTransition('under_review', 'approved')).toBe(true);
      expect(canTransition('approved', 'converted')).toBe(true);
    });

    it('rejects illegal transitions', () => {
      expect(canTransition('draft', 'approved')).toBe(false);
      expect(canTransition('converted', 'draft')).toBe(false);
      expect(canTransition('rejected', 'approved')).toBe(false);
      expect(canTransition('cancelled', 'submitted')).toBe(false);
      expect(canTransition('approved', 'submitted')).toBe(false);
    });

    it('allows cancellation from non-terminal states only', () => {
      expect(canTransition('draft', 'cancelled')).toBe(true);
      expect(canTransition('approved', 'cancelled')).toBe(true);
      expect(canTransition('rejected', 'cancelled')).toBe(false);
    });
  });

  describe('approval SLA', () => {
    const now = new Date('2026-12-09T12:00:00Z');

    it('flags overdue approvals per priority', () => {
      const submitted = new Date('2026-12-01T00:00:00Z');
      expect(isApprovalOverdue('submitted', 'urgent', submitted, now)).toBe(true);
      expect(isApprovalOverdue('under_review', 'normal', submitted, now)).toBe(true);
      expect(isApprovalOverdue('submitted', 'low', new Date('2026-12-29T00:00:00Z'), now)).toBe(false);
    });

    it('does not flag terminal or unsubmitted states', () => {
      expect(isApprovalOverdue('approved', 'urgent', null, now)).toBe(false);
      expect(isApprovalOverdue('draft', 'urgent', null, now)).toBe(false);
    });

    it('exposes SLA hours per priority', () => {
      expect(APPROVAL_SLA_HOURS.urgent).toBeLessThan(APPROVAL_SLA_HOURS.normal);
      expect(APPROVAL_SLA_HOURS.low).toBeGreaterThan(APPROVAL_SLA_HOURS.high);
    });
  });

  describe('totals', () => {
    it('rounds money to 2 decimals', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(0.1 + 0.2)).toBe(0.3);
    });

    it('computes line and order totals', () => {
      expect(computeItemTotal(3, 19.99)).toBe(59.97);
      expect(
        computeEstimatedTotal([
          { quantity: 2, estimated_unit_price: 10.5 },
          { quantity: 1, estimated_unit_price: 0.25 },
        ]),
      ).toBe(21.25);
    });
  });

  describe('pr numbers', () => {
    it('builds and parses zero-padded numbers', () => {
      const n = buildPrNumber(new Date('2026-12-09T08:00:00Z'), 7);
      expect(n).toBe('PR-20261209-00007');
      expect(parsePrSequence(n)).toBe(7);
      expect(parsePrSequence('PR-20261209-00042')).toBe(42);
    });

    it('rejects malformed numbers', () => {
      expect(parsePrSequence('PO-1')).toBeNull();
      expect(parsePrSequence('PR-20261209-1')).toBeNull();
      expect(parsePrSequence('')).toBeNull();
    });
  });

  describe('summaries', () => {
    it('aggregates by status and priority with totals', () => {
      const s = summarizeRequisitions([
        { status: 'draft', priority: 'normal', estimated_total: 100.1 },
        { status: 'submitted', priority: 'urgent', estimated_total: '50.25' },
        { status: 'draft', priority: 'low', estimated_total: 10 },
      ]);
      expect(s.count).toBe(3);
      expect(s.by_status.draft).toBe(2);
      expect(s.by_priority.urgent).toBe(1);
      expect(s.total_estimated_value).toBe(160.35);
    });

    it('computes average approval hours', () => {
      const avg = averageApprovalHours([
        { submitted_at: '2026-12-01T00:00:00Z', reviewed_at: '2026-12-02T00:00:00Z' },
        { submitted_at: '2026-12-01T00:00:00Z', reviewed_at: '2026-12-01T12:00:00Z' },
        { submitted_at: null, reviewed_at: null },
      ]);
      expect(avg).toBe(18);
      expect(averageApprovalHours([])).toBeNull();
    });
  });
});
