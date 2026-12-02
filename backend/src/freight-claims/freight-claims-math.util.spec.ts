import {
  CLAIM_AGING_BUCKETS,
  claimAging,
  claimAgingSummary,
  claimPriority,
  damageRatio,
  daysBetween,
  daysPastFilingDeadline,
  daysToDeadline,
  evidenceStrength,
  filingDeadline,
  isLateFiling,
  lateFilingRisk,
  liabilityScore,
  netExposure,
  recoveryRate,
  reserveAdequacy,
  round2,
  settlementRatio,
} from './freight-claims-math.util';

const asOf = new Date('2026-12-18T00:00:00.000Z');
const daysAgo = (days: number) =>
  new Date(asOf.getTime() - days * 86_400_000).toISOString().slice(0, 10);

describe('freight-claims-math.util', () => {
  describe('round2', () => {
    it('rounds money to two decimals and neutralises NaN', () => {
      expect(round2(2.345)).toBe(2.35);
      expect(round2(0.1 + 0.2)).toBe(0.3);
      expect(round2(-3)).toBe(-3);
      expect(round2(Number.NaN)).toBe(0);
      expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('filingDeadline', () => {
    it('is nine months after the incident date', () => {
      expect(filingDeadline('2026-01-15')).toBe('2026-10-15');
      expect(filingDeadline('2026-03-31')).toBe('2026-12-31');
    });

    it('clamps to the last day of a shorter target month', () => {
      expect(filingDeadline('2026-05-31')).toBe('2027-02-28');
      expect(filingDeadline('2024-05-31')).toBe('2025-02-28');
    });

    it('honours a custom window and rejects unusable dates', () => {
      expect(filingDeadline('2026-01-15', 3)).toBe('2026-04-15');
      expect(filingDeadline('not-a-date')).toBe('');
    });
  });

  describe('daysToDeadline / daysPastFilingDeadline', () => {
    it('counts the days left in the filing window', () => {
      expect(daysToDeadline('2026-01-15', asOf)).toBe(daysBetween('2026-12-18', '2026-10-15'));
      expect(daysToDeadline('2026-12-01', asOf)).toBe(257);
    });

    it('returns a negative count once the deadline has passed', () => {
      expect(daysToDeadline('2025-01-10', asOf)).toBeLessThan(0);
      expect(daysPastFilingDeadline('2025-01-10', '2025-11-10')).toBe(31);
      expect(daysPastFilingDeadline('2025-01-10', '2025-10-10')).toBe(0);
      expect(daysPastFilingDeadline('2026-05-10', '2026-08-10')).toBe(0);
    });
  });

  describe('isLateFiling', () => {
    it('accepts a filing on the deadline day but not the day after', () => {
      expect(isLateFiling('2026-01-15', '2026-10-15')).toBe(false);
      expect(isLateFiling('2026-01-15', '2026-10-16')).toBe(true);
    });

    it('treats an unfiled claim as late once today passes the deadline', () => {
      expect(isLateFiling('2026-01-15', null, asOf)).toBe(true);
      expect(isLateFiling('2026-10-15', null, asOf)).toBe(false);
      expect(isLateFiling('not-a-date')).toBe(false);
    });
  });

  describe('lateFilingRisk', () => {
    it('grades urgency from the days remaining', () => {
      expect(lateFilingRisk(200)).toBe('low');
      expect(lateFilingRisk(30)).toBe('medium');
      expect(lateFilingRisk(7)).toBe('high');
      expect(lateFilingRisk(0)).toBe('critical');
      expect(lateFilingRisk(-5)).toBe('critical');
      expect(lateFilingRisk(Number.NaN)).toBe('critical');
    });
  });

  describe('damageRatio', () => {
    it('expresses recoverable value as a share of the claim', () => {
      expect(damageRatio(10000, 2500)).toBe(25);
      expect(damageRatio(10000, 20000)).toBe(100);
      expect(damageRatio(0, 0)).toBe(0);
      expect(damageRatio(0, 900)).toBe(100);
    });
  });

  describe('liabilityScore', () => {
    it('pushes liability onto the carrier with an OSD notation and fault documents', () => {
      const result = liabilityScore({
        osd_notation: true,
        carrier_fault_evidence: true,
      });
      expect(result.carrier_pct).toBe(75);
      expect(result.shipper_pct).toBe(25);
      expect(result.score).toBe(75);
      expect(result.factors).toEqual(['osd_notation', 'carrier_fault_evidence']);
    });

    it('returns everything to the shipper for a packaging defect', () => {
      const result = liabilityScore({ packaging_defect: true });
      expect(result.carrier_pct).toBe(0);
      expect(result.shipper_pct).toBe(100);
      expect(result.score).toBe(35);
    });

    it('shifts back to the shipper when the seal stayed intact', () => {
      const result = liabilityScore({ seal_intact: true, osd_notation: true });
      expect(result.carrier_pct).toBe(10);
      expect(result.shipper_pct).toBe(90);
    });

    it('clamps a fully self-offsetting assessment and defaults to shipper', () => {
      expect(liabilityScore({ osd_notation: true, packaging_defect: true }).carrier_pct).toBe(0);
      expect(liabilityScore({}).carrier_pct).toBe(0);
      expect(liabilityScore().shipper_pct).toBe(100);
    });
  });

  describe('reserveAdequacy', () => {
    it('compares the reserve with the claimed exposure', () => {
      expect(reserveAdequacy(7500, 10000)).toBe(75);
      expect(reserveAdequacy(12000, 10000)).toBe(120);
      expect(reserveAdequacy(0, 10000)).toBe(0);
      expect(reserveAdequacy(0, 0)).toBe(0);
      expect(reserveAdequacy(500, 0)).toBe(100);
    });
  });

  describe('recoveryRate / settlementRatio', () => {
    it('measures cash against settlements and settlements against claims', () => {
      expect(recoveryRate(8000, 10000)).toBe(80);
      expect(recoveryRate(500, 0)).toBe(100);
      expect(recoveryRate(0, 0)).toBe(0);
      expect(settlementRatio(8000, 10000)).toBe(80);
      expect(settlementRatio(20000, 10000)).toBe(100);
      expect(settlementRatio(1000, 0)).toBe(100);
    });
  });

  describe('claimAging / claimAgingSummary', () => {
    it('maps every day boundary into the four buckets', () => {
      expect(CLAIM_AGING_BUCKETS).toHaveLength(4);
      expect(claimAging(0)).toBe('0_30');
      expect(claimAging(30)).toBe('0_30');
      expect(claimAging(31)).toBe('31_60');
      expect(claimAging(60)).toBe('31_60');
      expect(claimAging(61)).toBe('61_90');
      expect(claimAging(90)).toBe('61_90');
      expect(claimAging(91)).toBe('over_90');
      expect(claimAging(-10)).toBe('0_30');
      expect(claimAging(Number.NaN)).toBe('0_30');
    });

    it('buckets open claims from the incident date', () => {
      const result = claimAgingSummary(
        [
          { claimed_amount: 10000, incident_date: daysAgo(10), recovered_amount: 2500 },
          { claimed_amount: 4000, incident_date: daysAgo(45) },
          { claimed_amount: 6000, incident_date: daysAgo(75), recovered_amount: 1000 },
          { claimed_amount: 8000, incident_date: daysAgo(200) },
          { claimed_amount: 0, incident_date: daysAgo(5) },
        ],
        asOf,
      );
      expect(result.total_claims).toBe(4);
      expect(result.total_claimed).toBe(28000);
      expect(result.total_unrecovered).toBe(24500);
      expect(result.buckets.find((b) => b.bucket === '0_30')?.claimed_amount).toBe(10000);
      expect(result.buckets.find((b) => b.bucket === '31_60')?.count).toBe(1);
      expect(result.buckets.find((b) => b.bucket === '61_90')?.unrecovered_amount).toBe(5000);
      expect(result.buckets.find((b) => b.bucket === 'over_90')?.claimed_amount).toBe(8000);
    });

    it('keeps every bucket present on an empty book', () => {
      const result = claimAgingSummary([], asOf);
      expect(result.buckets).toHaveLength(4);
      expect(result.total_claims).toBe(0);
      expect(result.buckets.every((row) => row.claimed_amount === 0)).toBe(true);
    });
  });

  describe('evidenceStrength', () => {
    it('weights verified documents and ignores unverified ones', () => {
      expect(
        evidenceStrength([
          { verified: true, evidence_type: 'osd_report' },
          { verified: false, evidence_type: 'invoice' },
        ]),
      ).toBe(60);
      expect(evidenceStrength([{ verified: true }, { weight: 4 }])).toBe(0);
      expect(evidenceStrength([])).toBe(0);
      expect(
        evidenceStrength([
          { verified: true, evidence_type: 'osd_report' },
          { verified: true, evidence_type: 'temperature_log' },
        ]),
      ).toBe(100);
    });
  });

  describe('claimPriority', () => {
    it('rises with value, age, evidence and carrier liability', () => {
      const low = claimPriority({
        claimed_amount: 800,
        age_days: 5,
        evidence_strength: 10,
        liability_pct: 10,
      });
      const high = claimPriority({
        claimed_amount: 500000,
        age_days: 200,
        evidence_strength: 100,
        liability_pct: 100,
      });
      expect(low.priority).toBe('low');
      expect(high.priority).toBe('critical');
      expect(high.score).toBeGreaterThan(low.score);
      expect(high.score).toBeLessThanOrEqual(100);
    });

    it('discounts a late filing', () => {
      const base = { claimed_amount: 50000, age_days: 100, evidence_strength: 80 };
      expect(claimPriority({ ...base, late_filing: true }).score).toBeLessThan(
        claimPriority(base).score,
      );
    });

    it('clamps hostile input', () => {
      const result = claimPriority({
        claimed_amount: -50,
        age_days: 4000,
        evidence_strength: 500,
        liability_pct: 500,
      });
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.score).toBeGreaterThanOrEqual(0);
    });
  });

  describe('netExposure / daysBetween', () => {
    it('reports the value still at risk and day counts', () => {
      expect(netExposure(10000, 2500)).toBe(7500);
      expect(netExposure(1000, 4000)).toBe(0);
      expect(netExposure(-5, 0)).toBe(0);
      expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
      expect(daysBetween('2026-01-31', '2026-01-01')).toBe(-30);
      expect(daysBetween('bogus', '2026-01-01')).toBe(0);
    });
  });
});