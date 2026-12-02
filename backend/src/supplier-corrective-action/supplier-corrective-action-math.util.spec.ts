import {
  containmentCoveragePct,
  containmentEffectiveness,
  copqShare,
  ncrRatePerReceipt,
  otifPct,
  overdueFlag,
  ppm,
  ppmScore,
  renewalWindow,
  responseDueDate,
  responseTimeHours,
  round2,
  scarCycleTimeDays,
  scorecardComposite,
  scorecardGrade,
  scorecardTrend,
  slaCompliancePct,
} from './supplier-corrective-action-math.util';

const asOf = new Date('2026-12-18T00:00:00.000Z');
const inDays = (days: number) =>
  new Date(asOf.getTime() + days * 86_400_000).toISOString().slice(0, 10);

describe('supplier-corrective-action-math.util', () => {
  describe('round2', () => {
    it('rounds to two decimals and neutralises non-finite input', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(12.3456)).toBe(12.35);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('ppm', () => {
    it('converts defective and received counts into parts per million', () => {
      expect(ppm(25, 50_000)).toBe(500);
      expect(ppm(1, 1_000_000)).toBe(1);
      expect(ppm(0, 0)).toBe(0);
    });

    it('clamps hostile input instead of returning NaN or infinity', () => {
      expect(ppm(-5, 1000)).toBe(0);
      expect(ppm(10, 0)).toBe(0);
      expect(ppm(Number.NaN, 1000)).toBe(0);
    });
  });

  describe('otifPct', () => {
    it('reports the on-time-in-full percentage', () => {
      expect(otifPct(950, 1000)).toBe(95);
      expect(otifPct(0, 40)).toBe(0);
      expect(otifPct(10, 10)).toBe(100);
    });

    it('returns zero when nothing was delivered to measure', () => {
      expect(otifPct(5, 0)).toBe(0);
      expect(otifPct(Number.NaN, Number.NaN)).toBe(0);
    });
  });

  describe('containmentEffectiveness', () => {
    it('reports the share of defects the sorting removed', () => {
      expect(containmentEffectiveness(4, 40)).toBe(90);
      expect(containmentEffectiveness(40, 40)).toBe(0);
      expect(containmentEffectiveness(0, 12)).toBe(100);
    });

    it('never reports a negative saving when the defect count grows', () => {
      expect(containmentEffectiveness(80, 40)).toBe(0);
      expect(containmentEffectiveness(10, 0)).toBe(0);
    });
  });

  describe('containmentCoveragePct', () => {
    it('reports how much of the affected quantity was screened', () => {
      expect(containmentCoveragePct(750, 1000)).toBe(75);
      expect(containmentCoveragePct(1200, 1000)).toBe(100);
      expect(containmentCoveragePct(500, 0)).toBe(0);
    });
  });

  describe('scarCycleTimeDays', () => {
    it('measures whole calendar days between issue and closure', () => {
      expect(scarCycleTimeDays('2026-10-01', '2026-10-16')).toBe(15);
      expect(scarCycleTimeDays(new Date('2026-10-01T00:00:00Z'), '2026-10-21T06:00:00Z')).toBe(
        20,
      );
    });

    it('clamps a reversed window and unparsable dates to zero', () => {
      expect(scarCycleTimeDays('2026-10-20', '2026-10-01')).toBe(0);
      expect(scarCycleTimeDays('not-a-date', '2026-10-01')).toBe(0);
      expect(scarCycleTimeDays(null, null)).toBe(0);
    });
  });

  describe('responseTimeHours', () => {
    it('measures supplier response latency in hours', () => {
      expect(responseTimeHours('2026-12-01T00:00:00Z', '2026-12-01T12:30:00Z')).toBe(12.5);
      expect(responseTimeHours('2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')).toBe(0);
    });

    it('reports zero when the response predates the request or is missing', () => {
      expect(responseTimeHours('2026-12-01T12:00:00Z', '2026-12-01T06:00:00Z')).toBe(0);
      expect(responseTimeHours('2026-12-01T00:00:00Z', undefined)).toBe(0);
    });
  });

  describe('slaCompliancePct', () => {
    it('reports the share of responses inside the SLA window', () => {
      expect(slaCompliancePct([8, 20, 40, 72], 24)).toBe(50);
      expect(slaCompliancePct([8, 20, 40, 72], 72)).toBe(100);
      expect(slaCompliancePct([1, 2, 3], 24)).toBe(100);
      expect(slaCompliancePct([100], 24)).toBe(0);
    });

    it('treats a non-positive SLA as unbounded and an empty sample as unmeasured', () => {
      expect(slaCompliancePct([48, 96], 0)).toBe(100);
      expect(slaCompliancePct([], 24)).toBe(0);
      expect(slaCompliancePct([Number.NaN, 12], 24)).toBe(100);
    });
  });

  describe('renewalWindow', () => {
    it('flags an agreement expiring inside its notice window', () => {
      const window = renewalWindow(inDays(20), 60, asOf);
      expect(window.days_remaining).toBe(20);
      expect(window.expiring).toBe(true);
      expect(window.expired).toBe(false);
      expect(window.renewal_reminder).toBe(true);
    });

    it('stops reporting expiring once the notice window has not been reached', () => {
      const window = renewalWindow(inDays(120), 60, asOf);
      expect(window.expiring).toBe(false);
      expect(window.renewal_reminder).toBe(false);
    });

    it('separates expired from expiring and handles a missing expiry', () => {
      expect(renewalWindow(inDays(-3), 60, asOf).expired).toBe(true);
      expect(renewalWindow(inDays(-3), 60, asOf).expiring).toBe(false);
      expect(renewalWindow(null, 60, asOf)).toEqual({
        days_remaining: 0,
        expired: false,
        expiring: false,
        renewal_reminder: false,
      });
    });
  });

  describe('responseDueDate', () => {
    it('adds the agreed response window to the issue date', () => {
      expect(responseDueDate('2026-12-01', 10)).toBe('2026-12-11');
      expect(responseDueDate('2026-12-01', 0)).toBe('2026-12-02');
    });

    it('returns an empty string when the issue date is missing', () => {
      expect(responseDueDate(null, 10)).toBe('');
      expect(responseDueDate(undefined, 10)).toBe('');
    });
  });

  describe('scorecardGrade', () => {
    it('maps each composite band to its letter grade', () => {
      expect(scorecardGrade(100)).toBe('A');
      expect(scorecardGrade(90)).toBe('A');
      expect(scorecardGrade(89.99)).toBe('B');
      expect(scorecardGrade(80)).toBe('B');
      expect(scorecardGrade(79.99)).toBe('C');
      expect(scorecardGrade(70)).toBe('C');
      expect(scorecardGrade(69.99)).toBe('D');
      expect(scorecardGrade(60)).toBe('D');
      expect(scorecardGrade(59.99)).toBe('F');
      expect(scorecardGrade(0)).toBe('F');
    });

    it('grades unmeasurable input as an F', () => {
      expect(scorecardGrade(Number.NaN)).toBe('F');
    });
  });

  describe('ppmScore', () => {
    it('decreases linearly from 100 PPM to the zero-score threshold', () => {
      expect(ppmScore(0)).toBe(100);
      expect(ppmScore(1250)).toBe(50);
      expect(ppmScore(2500)).toBe(0);
      expect(ppmScore(9000)).toBe(0);
    });
  });

  describe('scorecardComposite', () => {
    it('weights quality highest and delivery second', () => {
      const strong = scorecardComposite({
        ppm: 0,
        otif_pct: 100,
        sla_compliance_pct: 100,
        agreement_compliance_pct: 100,
      });
      const weakQuality = scorecardComposite({
        ppm: 2500,
        otif_pct: 100,
        sla_compliance_pct: 100,
        agreement_compliance_pct: 100,
      });
      expect(strong).toBe(100);
      expect(weakQuality).toBe(55);
    });

    it('clamps out-of-range components so the composite stays gradable', () => {
      expect(
        scorecardComposite({
          ppm: 0,
          otif_pct: 140,
          sla_compliance_pct: -20,
          agreement_compliance_pct: 100,
        }),
      ).toBe(85);
    });

    it('tolerates a missing input object', () => {
      expect(scorecardComposite(undefined as never)).toBe(45);
    });
  });

  describe('scorecardTrend', () => {
    it('reports improving, declining and stable bands around the tolerance', () => {
      expect(scorecardTrend(70, 75, 2)).toBe('improving');
      expect(scorecardTrend(75, 70, 2)).toBe('declining');
      expect(scorecardTrend(70, 71, 2)).toBe('stable');
      expect(scorecardTrend(70, 72, 2)).toBe('stable');
    });

    it('stays stable when either score is unmeasurable', () => {
      expect(scorecardTrend(Number.NaN, 90)).toBe('stable');
    });
  });

  describe('overdueFlag', () => {
    it('flags a due date in the past and clears it once completed on time', () => {
      expect(overdueFlag('2026-12-10', asOf)).toBe(true);
      expect(overdueFlag('2026-12-10', asOf, '2026-12-12')).toBe(true);
      expect(overdueFlag('2026-12-10', asOf, '2026-12-10')).toBe(false);
      expect(overdueFlag('2026-12-10', asOf, '2026-12-08')).toBe(false);
    });

    it('does not flag a future or missing due date', () => {
      expect(overdueFlag(inDays(1), asOf)).toBe(false);
      expect(overdueFlag(null, asOf)).toBe(false);
      expect(overdueFlag('2026-12-10', null)).toBe(false);
    });
  });

  describe('ncrRatePerReceipt', () => {
    it('reports NCRs raised per 100 receipts inspected', () => {
      expect(ncrRatePerReceipt(3, 12)).toBe(25);
      expect(ncrRatePerReceipt(0, 40)).toBe(0);
      expect(ncrRatePerReceipt(5, 0)).toBe(0);
    });

    it('ignores a fractional NCR count rather than inflating the rate', () => {
      expect(ncrRatePerReceipt(2.7, 10)).toBe(20);
    });
  });

  describe('copqShare', () => {
    it('reports cost of poor quality as a share of total spend', () => {
      expect(copqShare(2500, 100_000)).toBe(2.5);
      expect(copqShare(0, 50_000)).toBe(0);
    });

    it('returns zero when the denominator is missing', () => {
      expect(copqShare(500, 0)).toBe(0);
      expect(copqShare(Number.NaN, 1000)).toBe(0);
    });
  });
});