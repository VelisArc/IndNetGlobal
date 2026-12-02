import {
  agingBucket,
  agingSummary,
  collectableRatio,
  collectionPriority,
  dunningCadence,
  ptpHealth,
  shouldEscalate,
} from './collections-math.util';

const asOf = new Date('2026-12-18T00:00:00.000Z');
const daysAgo = (days: number) =>
  new Date(asOf.getTime() - days * 86_400_000).toISOString().slice(0, 10);

describe('collections-math.util', () => {
  describe('agingBucket', () => {
    it('maps each day boundary into the canonical bucket', () => {
      expect(agingBucket(0)).toBe('current');
      expect(agingBucket(1)).toBe('1_30');
      expect(agingBucket(30)).toBe('1_30');
      expect(agingBucket(31)).toBe('31_60');
      expect(agingBucket(60)).toBe('31_60');
      expect(agingBucket(61)).toBe('61_90');
      expect(agingBucket(90)).toBe('61_90');
      expect(agingBucket(91)).toBe('over_90');
    });

    it('clamps negative and non-numeric input', () => {
      expect(agingBucket(-10)).toBe('current');
      expect(agingBucket(NaN)).toBe('current');
    });
  });

  describe('agingSummary', () => {
    it('buckets outstanding invoices and excludes fully paid ones', () => {
      const result = agingSummary(
        [
          { amount: 1000, due_date: daysAgo(10) },
          { amount: 2000, due_date: daysAgo(45), paid_amount: 500 },
          { amount: 3000, due_date: daysAgo(120), disputed: true },
          { amount: 4000, due_date: daysAgo(5), paid_amount: 4000 },
        ],
        asOf,
      );
      expect(result.invoice_count).toBe(3);
      expect(result.buckets.find((b) => b.bucket === '1_30')?.amount).toBe(1000);
      expect(result.buckets.find((b) => b.bucket === '31_60')?.amount).toBe(1500);
      expect(result.buckets.find((b) => b.bucket === 'over_90')?.amount).toBe(3000);
      expect(result.total_outstanding).toBe(5500);
      expect(result.total_overdue).toBe(5500);
      expect(result.disputed_count).toBe(1);
      expect(result.disputed_amount).toBe(3000);
    });

    it('keeps all buckets present and returns zero totals on an empty ledger', () => {
      const result = agingSummary([], asOf);
      expect(result.buckets).toHaveLength(5);
      expect(result.total_outstanding).toBe(0);
      expect(result.weighted_days_past_due).toBe(0);
      expect(collectableRatio(result)).toBe(100);
    });

    it('weights the average days past due by outstanding value', () => {
      const result = agingSummary(
        [
          { amount: 100, due_date: daysAgo(10) },
          { amount: 900, due_date: daysAgo(100) },
        ],
        asOf,
      );
      expect(result.weighted_days_past_due).toBe(91);
    });
  });

  describe('collectionPriority', () => {
    it('rises with age, exposure and disputes', () => {
      const low = collectionPriority({
        days_past_due: 5,
        outstanding_amount: 500,
        active_ptp: true,
      });
      const high = collectionPriority({
        days_past_due: 120,
        outstanding_amount: 500000,
        disputed: true,
        customer_tier: 'strategic',
      });
      expect(low.priority).toBe('low');
      expect(high.priority).toBe('critical');
      expect(high.score).toBeGreaterThan(low.score);
      expect(high.score).toBeLessThanOrEqual(100);
    });

    it('reduces urgency when a payment is promised', () => {
      const withoutPtp = collectionPriority({
        days_past_due: 45,
        outstanding_amount: 10000,
      });
      const withPtp = collectionPriority({
        days_past_due: 45,
        outstanding_amount: 10000,
        active_ptp: true,
      });
      expect(withPtp.score).toBeLessThan(withoutPtp.score);
    });
  });

  describe('dunningCadence', () => {
    it('escalates the interval and caps the notice level', () => {
      const first = dunningCadence(
        { notice_interval_days: 7, max_notices: 3, channel: 'email' },
        1,
        asOf,
      );
      const third = dunningCadence(
        { notice_interval_days: 7, max_notices: 3, channel: 'email' },
        9,
        asOf,
      );
      expect(first.interval_days).toBe(7);
      expect(third.notice_level).toBe(3);
      expect(third.interval_days).toBeGreaterThan(first.interval_days);
      expect(third.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('shouldEscalate', () => {
    const base = {
      days_past_due: 100,
      notice_count: 3,
      outstanding_amount: 5000,
      auto_escalate: true,
      escalate_after_days: 60,
      max_notices: 3,
      escalation_amount: 100000,
    };
    it('escalates after the cadence is exhausted', () => {
      expect(shouldEscalate(base)).toBe(true);
    });
    it('respects the auto-escalate switch', () => {
      expect(shouldEscalate({ ...base, auto_escalate: false })).toBe(false);
    });
    it('does not escalate early just because a notice was sent', () => {
      expect(shouldEscalate({ ...base, days_past_due: 10, notice_count: 1 })).toBe(false);
    });
    it('escalates a severe aged high-value exposure', () => {
      expect(
        shouldEscalate({ ...base, notice_count: 0, outstanding_amount: 200000 }),
      ).toBe(true);
    });
  });

  describe('ptpHealth', () => {
    it('classifies on-track, at-risk and breached promises', () => {
      expect(ptpHealth('2026-12-30', asOf).status).toBe('on_track');
      expect(ptpHealth('2026-12-20', asOf).status).toBe('at_risk');
      expect(ptpHealth('2026-12-01', asOf).status).toBe('breached');
      expect(ptpHealth('not-a-date', asOf).status).toBe('breached');
    });
  });
});
