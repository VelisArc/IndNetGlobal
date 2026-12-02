import {
  agingWeightedExposure,
  availableCredit,
  checkCharge,
  reviewRequired,
  riskRating,
  round2,
  shouldAutoHold,
  shouldAutoRelease,
  suggestedLimit,
  utilizationPct,
} from './credit-math.util';

describe('credit-math.util', () => {
  it('round2 rounds half away from floating point noise', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(-1.005)).toBe(-1.01);
  });

  it('utilizationPct guards zero limit', () => {
    expect(utilizationPct(0, 1000)).toBe(0);
    expect(utilizationPct(500, 1000)).toBe(50);
    expect(utilizationPct(100, 0)).toBe(100);
    expect(utilizationPct(0, 0)).toBe(0);
  });

  it('availableCredit never goes negative', () => {
    expect(availableCredit(1000, 400)).toBe(600);
    expect(availableCredit(1000, 1200)).toBe(0);
  });

  it('shouldAutoHold triggers at or above threshold and respects opt-out', () => {
    expect(shouldAutoHold(950, 1000, 90)).toBe(true);
    expect(shouldAutoHold(899, 1000, 90)).toBe(false);
    expect(shouldAutoHold(2000, 1000, 0)).toBe(false);
  });

  it('reviewRequired uses the review threshold', () => {
    expect(reviewRequired(1000, 1000, 100)).toBe(true);
    expect(reviewRequired(999, 1000, 100)).toBe(false);
  });

  it('riskRating bands from composite score', () => {
    expect(
      riskRating({ daysPastDue: 0, utilizationPct: 0, activeHoldCount: 0, breachedPromises: 0 }),
    ).toBe('low');
    expect(
      riskRating({ daysPastDue: 45, utilizationPct: 50, activeHoldCount: 0, breachedPromises: 0 }),
    ).toBe('medium');
    expect(
      riskRating({ daysPastDue: 90, utilizationPct: 90, activeHoldCount: 1, breachedPromises: 1 }),
    ).toBe('critical');
  });

  it('suggestedLimit scales with terms and risk multiplier', () => {
    expect(suggestedLimit(90000, 30, 'low')).toBe(112500);
    expect(suggestedLimit(90000, 30, 'medium')).toBe(90000);
    expect(suggestedLimit(90000, 60, 'high')).toBe(135000);
    expect(suggestedLimit(0, 30, 'low')).toBe(0);
    expect(suggestedLimit(90000, 0, 'low')).toBe(0);
  });

  it('agingWeightedExposure weights older buckets higher', () => {
    expect(
      agingWeightedExposure({ current: 100, '1_30': 0, '31_60': 0, '61_90': 0, over_90: 0 }),
    ).toBe(100);
    expect(
      agingWeightedExposure({ current: 0, '1_30': 0, '31_60': 0, '61_90': 0, over_90: 100 }),
    ).toBe(200);
    expect(
      agingWeightedExposure({ current: 100, '1_30': 100, '31_60': 100, '61_90': 100, over_90: 100 }),
    ).toBe(685);
  });

  it('checkCharge approves within limit and reports post-charge state', () => {
    const d = checkCharge({
      status: 'active',
      holdState: 'none',
      limit: 1000,
      exposure: 800,
      amount: 100,
      autoHoldThresholdPct: 90,
    });
    expect(d.approved).toBe(true);
    expect(d.exposure_after).toBe(900);
    expect(d.utilization_after_pct).toBe(90);
    expect(d.auto_hold_triggered).toBe(true);
    expect(d.available_after).toBe(100);
  });

  it('checkCharge blocks over-limit, held and non-active accounts', () => {
    expect(
      checkCharge({ status: 'active', holdState: 'none', limit: 1000, exposure: 800, amount: 300, autoHoldThresholdPct: 90 }).approved,
    ).toBe(false);
    expect(
      checkCharge({ status: 'active', holdState: 'auto_hold', limit: 1000, exposure: 100, amount: 10, autoHoldThresholdPct: 90 }).approved,
    ).toBe(false);
    expect(
      checkCharge({ status: 'suspended', holdState: 'none', limit: 1000, exposure: 0, amount: 10, autoHoldThresholdPct: 90 }).approved,
    ).toBe(false);
    expect(
      checkCharge({ status: 'active', holdState: 'none', limit: 0, exposure: 0, amount: 10, autoHoldThresholdPct: 90 }).reason,
    ).toBe('no credit limit configured');
  });

  it('shouldAutoRelease applies hysteresis below the threshold', () => {
    expect(shouldAutoRelease(840, 1000, 90)).toBe(true); // 84% < 85%
    expect(shouldAutoRelease(860, 1000, 90)).toBe(false); // 86% >= 85%
    expect(shouldAutoRelease(100, 1000, 0)).toBe(false);
  });
});
