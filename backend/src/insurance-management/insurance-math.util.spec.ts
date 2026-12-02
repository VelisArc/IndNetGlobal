import {
  canTransition,
  calculateClaim,
  claimReserve,
  daysBetween,
  lossRatio,
  policyNumber,
  proratePremium,
  validateCoverage,
} from './insurance-math.util';

const COVERAGE = {
  code: 'CARGO',
  sum_insured: 1_000_000,
  deductible: 10_000,
  copay_pct: 0.1,
  aggregate_limit: 500_000,
};

describe('insurance math', () => {
  describe('date and premium helpers', () => {
    it('counts whole UTC days and rejects invalid dates', () => {
      expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10);
      expect(() => daysBetween('bad', '2026-01-01')).toThrow();
    });

    it('pro-rates a yearly premium and reports the unearned portion', () => {
      const r = proratePremium({
        premium: 12000,
        start: '2026-01-01',
        end: '2026-12-31',
        as_of: '2026-06-30',
      });
      expect(r.days).toBe(364);
      expect(r.earned_premium + r.unearned_premium).toBe(12000);
      expect(r.earned_premium).toBeGreaterThan(0);
    });

    it('clamps the as-of date to the policy window', () => {
      const before = proratePremium({ premium: 1000, start: '2026-01-01', end: '2026-12-31', as_of: '2025-01-01' });
      const after = proratePremium({ premium: 1000, start: '2026-01-01', end: '2026-12-31', as_of: '2030-01-01' });
      expect(before.earned_premium).toBe(0);
      expect(after.unearned_premium).toBe(0);
    });
  });

  describe('claim calculation', () => {
    it('applies deductible and copay', () => {
      const r = calculateClaim({ coverage: COVERAGE, reported_loss: 110_000 });
      expect(r.deductible).toBe(10_000);
      expect(r.copay).toBe(10_000);
      expect(r.payable).toBe(90_000);
    });

    it('caps the payable amount at the remaining aggregate limit', () => {
      const r = calculateClaim({
        coverage: { ...COVERAGE, aggregate_limit: 50_000 },
        reported_loss: 200_000,
      });
      expect(r.payable).toBe(50_000);
      expect(r.over_limit).toBe(true);
      expect(r.remaining_limit).toBe(0);
    });

    it('reduces the remaining limit by prior payments', () => {
      const r = calculateClaim({ coverage: COVERAGE, reported_loss: 200_000, prior_payments: 400_000 });
      expect(r.payable).toBe(100_000);
      expect(r.remaining_limit).toBe(0);
    });

    it('honours an approved loss lower than the reported loss', () => {
      const r = calculateClaim({ coverage: COVERAGE, reported_loss: 500_000, approved_loss: 50_000 });
      expect(r.loss).toBe(50_000);
      expect(r.payable).toBe(36_000);
    });

    it('never pays a negative amount', () => {
      const r = calculateClaim({
        coverage: { ...COVERAGE, deductible: 100, copay_pct: 1 },
        reported_loss: 10,
      });
      expect(r.payable).toBe(0);
    });
  });

  describe('coverage, ratios and reserves', () => {
    it('reports every invalid coverage dimension', () => {
      const issues = validateCoverage({
        code: 'BAD CODE!', sum_insured: 0, deductible: -1, copay_pct: 1.5, aggregate_limit: -5,
      });
      expect(issues.length).toBeGreaterThanOrEqual(5);
      expect(validateCoverage(COVERAGE)).toEqual([]);
    });

    it('computes a capped loss ratio', () => {
      expect(lossRatio(50, 100)).toBe(50);
      expect(lossRatio(50, 0)).toBe(0);
    });

    it('reserves conservatively by status and zeroes terminal claims', () => {
      expect(claimReserve(1000, 'intake')).toBe(500);
      expect(claimReserve(1000, 'assessing')).toBe(800);
      expect(claimReserve(1000, 'approved')).toBe(1000);
      expect(claimReserve(1000, 'settled')).toBe(0);
      expect(claimReserve(1000, 'withdrawn')).toBe(0);
    });

    it('enforces the claim state machine', () => {
      expect(canTransition('intake', 'validating')).toBe(true);
      expect(canTransition('approved', 'settled')).toBe(true);
      expect(canTransition('settled', 'approved')).toBe(false);
      expect(canTransition('rejected', 'assessing')).toBe(false);
    });

    it('builds a deterministic policy number', () => {
      expect(policyNumber('2026-11-30T00:00:00Z', 'ab-12')).toBe('INS-20261130-AB12');
    });
  });
});
