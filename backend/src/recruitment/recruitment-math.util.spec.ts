import {
  hiringFunnelConversion,
  timeToFillDays,
  offerAcceptanceRate,
  aggregateInterviewScores,
  salaryBandCheck,
} from './recruitment-math.util';

describe('recruitment math', () => {
  describe('hiringFunnelConversion', () => {
    it('computes stage conversion rates', () => {
      const r = hiringFunnelConversion({ applications: 100, screened: 60, shortlisted: 30, interviewing: 15, offered: 5, hired: 3 });
      expect(r.screen_rate).toBe(60);
      expect(r.shortlist_rate).toBe(50);
      expect(r.interview_rate).toBe(50);
      expect(r.offer_rate).toBe(33.33);
      expect(r.hire_rate).toBe(60);
      expect(r.overall_conversion).toBe(3);
    });
    it('returns zeros for empty funnel', () => {
      const r = hiringFunnelConversion({ applications: 0, screened: 0, shortlisted: 0, interviewing: 0, offered: 0, hired: 0 });
      expect(r.overall_conversion).toBe(0);
    });
  });

  describe('timeToFillDays', () => {
    it('computes days to fill when hired', () => {
      const r = timeToFillDays({ requisition_opened_at: '2026-01-01', candidate_hired_at: '2026-01-11' });
      expect(r.filled).toBe(true);
      expect(r.days_to_fill).toBe(10);
    });
    it('reports open days when not yet hired', () => {
      const r = timeToFillDays({ requisition_opened_at: '2026-01-01' });
      expect(r.filled).toBe(false);
      expect(r.days_to_fill).toBe(null);
      expect(r.days_open).toBeGreaterThanOrEqual(0);
    });
  });

  describe('offerAcceptanceRate', () => {
    it('computes acceptance rate', () => {
      const r = offerAcceptanceRate({ offersSent: 10, offersAccepted: 7, offersRejected: 2, offersWithdrawn: 1 });
      expect(r.acceptanceRate).toBe(70);
      expect(r.decisionRate).toBe(100);
    });
    it('handles zero offers', () => {
      const r = offerAcceptanceRate({ offersSent: 0, offersAccepted: 0, offersRejected: 0, offersWithdrawn: 0 });
      expect(r.acceptanceRate).toBe(0);
    });
  });

  describe('aggregateInterviewScores', () => {
    it('aggregates scores', () => {
      const r = aggregateInterviewScores({ scores: [70, 80, 90, 100] });
      expect(r.count).toBe(4);
      expect(r.average).toBe(85);
      expect(r.median).toBe(85);
      expect(r.strongHireShare).toBe(50);
    });
    it('handles empty', () => {
      const r = aggregateInterviewScores({ scores: [] });
      expect(r.count).toBe(0);
      expect(r.average).toBe(0);
    });
  });

  describe('salaryBandCheck', () => {
    it('detects in-band and out-of-band offers', () => {
      const inBand = salaryBandCheck({ salaryMin: 500000, salaryMax: 1000000, offeredCtc: 750000 });
      expect(inBand.withinBand).toBe(true);
      expect(inBand.penetrationPct).toBe(50);
      const outBand = salaryBandCheck({ salaryMin: 500000, salaryMax: 1000000, offeredCtc: 1200000 });
      expect(outBand.withinBand).toBe(false);
    });
  });
});
