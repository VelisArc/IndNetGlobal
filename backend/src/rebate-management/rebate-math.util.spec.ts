import {
  calculateRebate,
  chargebackAging,
  chargebackOutstanding,
  chargebackRecoveryRate,
  claimVariance,
  clipWindow,
  enumeratePeriods,
  nextTier,
  normaliseTiers,
  periodKey,
  periodState,
  periodWindow,
  resolveTier,
  round2,
  straightLineForecast,
  tierProgress,
  validateTiers,
} from './rebate-math.util';

const ladder = [
  { threshold_from: 0, threshold_to: 100_000, rate_percent: 1 },
  { threshold_from: 100_000, threshold_to: null, rate_percent: 2 },
];

describe('rebate maths', () => {
  it('rounds money to two decimals and tolerates non-finite values', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(Number.NaN)).toBe(0);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('normalises unordered tiers into a contiguous ladder', () => {
    const tiers = normaliseTiers([
      { threshold_from: 100, rate_percent: 5 },
      { threshold_from: 0, threshold_to: 100, rate_percent: 2 },
    ]);
    expect(tiers.map((tier) => tier.threshold_from)).toEqual([0, 100]);
    expect(tiers.map((tier) => tier.tier_order)).toEqual([1, 2]);
  });

  it('rejects gaps, missing bounds and out-of-range rates', () => {
    expect(validateTiers([])).toContain('At least one rebate tier is required');
    expect(validateTiers([{ threshold_from: 10, threshold_to: null, rate_percent: 1 }])).toContain(
      'The first tier must start at 0',
    );
    expect(
      validateTiers([
        { threshold_from: 0, threshold_to: 100, rate_percent: 1 },
        { threshold_from: 200, threshold_to: null, rate_percent: 2 },
      ]).join(' '),
    ).toContain('Tier 1 ends at 100 but tier 2 starts at 200');
    expect(
      validateTiers([{ threshold_from: 0, threshold_to: 100, rate_percent: 101 }]).join(' '),
    ).toContain('between 0 and 100');
    expect(validateTiers(ladder)).toEqual([]);
  });

  it('resolves the highest reached cumulative tier', () => {
    const tiers = normaliseTiers(ladder);
    expect(resolveTier(0, tiers)?.tier_order).toBe(1);
    expect(resolveTier(99_999, tiers)?.tier_order).toBe(1);
    expect(resolveTier(100_000, tiers)?.tier_order).toBe(2);
    expect(resolveTier(250_000, tiers)?.tier_order).toBe(2);
  });

  it('applies a cumulative rate to the whole spend', () => {
    const result = calculateRebate({
      eligibleSpend: 150_000,
      tiers: normaliseTiers(ladder),
      mode: 'cumulative',
    });
    expect(result.tier_id).not.toBeUndefined();
    expect(result.tier_order).toBe(2);
    expect(result.gross_amount).toBe(3000);
    expect(result.earned_amount).toBe(3000);
    expect(result.breakdown).toHaveLength(1);
    expect(result.breakdown[0].taxable_amount).toBe(150_000);
  });

  it('applies marginal rates per slice without double counting', () => {
    const result = calculateRebate({
      eligibleSpend: 150_000,
      tiers: normaliseTiers(ladder),
      mode: 'marginal',
    });
    expect(result.breakdown).toHaveLength(2);
    expect(result.breakdown[0].taxable_amount).toBe(100_000);
    expect(result.breakdown[0].rate_amount).toBe(1000);
    expect(result.breakdown[1].taxable_amount).toBe(50_000);
    expect(result.breakdown[1].rate_amount).toBe(1000);
    expect(result.earned_amount).toBe(2000);
  });

  it('pays the flat amount of the reached tier only', () => {
    const result = calculateRebate({
      eligibleSpend: 150_000,
      tiers: normaliseTiers([
        { threshold_from: 0, threshold_to: 100_000, flat_amount: 500, rate_percent: 1 },
        { threshold_from: 100_000, threshold_to: null, flat_amount: 2000, rate_percent: 2 },
      ]),
      mode: 'flat',
    });
    expect(result.earned_amount).toBe(2000);
    expect(result.gross_amount).toBe(2000);
    expect(result.tier_order).toBe(2);
  });

  it('applies growth baselines before tiering', () => {
    const result = calculateRebate({
      eligibleSpend: 150_000,
      baselineSpend: 100_000,
      tiers: normaliseTiers(ladder),
      mode: 'cumulative',
    });
    expect(result.basis_amount).toBe(50_000);
    expect(result.tier_order).toBe(1);
    expect(result.earned_amount).toBe(500);
  });

  it('enforces the minimum spend gate and the cap ceiling', () => {
    const belowMinimum = calculateRebate({
      eligibleSpend: 50_000,
      minimumSpend: 100_000,
      tiers: normaliseTiers(ladder),
      mode: 'cumulative',
    });
    expect(belowMinimum.minimum_met).toBe(false);
    expect(belowMinimum.earned_amount).toBe(0);

    const capped = calculateRebate({
      eligibleSpend: 150_000,
      capAmount: 1500,
      tiers: normaliseTiers(ladder),
      mode: 'cumulative',
    });
    expect(capped.cap_applied).toBe(true);
    expect(capped.gross_amount).toBe(3000);
    expect(capped.earned_amount).toBe(1500);
  });

  it('reports the next tier gap and progress', () => {
    const tiers = normaliseTiers(ladder);
    expect(nextTier(25_000, tiers)?.gap).toBe(75_000);
    expect(nextTier(150_000, tiers)).toBeNull();
    expect(tierProgress(50_000, tiers)).toEqual({
      current_tier: 1,
      next_tier: 2,
      gap: 50_000,
      progress_percent: 50,
    });
    expect(tierProgress(150_000, tiers).progress_percent).toBe(100);
  });

  it('builds monthly, quarterly and annual period keys and windows', () => {
    expect(periodKey('2026-02-14', 'monthly')).toBe('2026-02');
    expect(periodKey('2026-02-14', 'quarterly')).toBe('2026-Q1');
    expect(periodKey('2026-02-14', 'annual')).toBe('2026');
    expect(periodWindow('2024-02', 'monthly')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(periodWindow('2026-Q4', 'quarterly')).toEqual({ start: '2026-10-01', end: '2026-12-31' });
    expect(periodWindow('2026', 'annual')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(periodWindow('2026-13', 'monthly')).toBeNull();
    expect(periodWindow('2026-Q5', 'quarterly')).toBeNull();
  });

  it('enumerates inclusive periods and clips to programme bounds', () => {
    expect(enumeratePeriods('2026-01-15', '2026-04-10', 'monthly')).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ]);
    expect(enumeratePeriods('2026-02-01', '2026-11-30', 'quarterly')).toEqual([
      '2026-Q1',
      '2026-Q2',
      '2026-Q3',
      '2026-Q4',
    ]);
    expect(clipWindow({ start: '2026-01-01', end: '2026-01-31' }, '2026-01-15', '2026-01-31')).toEqual({
      start: '2026-01-15',
      end: '2026-01-31',
    });
    expect(clipWindow({ start: '2026-01-01', end: '2026-01-31' }, '2026-02-01', '2026-03-01')).toBeNull();
  });

  it('classifies a period relative to the current date', () => {
    const window = { start: '2026-01-01', end: '2026-03-31' };
    expect(periodState(window, '2026-04-01')).toBe('closed');
    expect(periodState(window, '2026-02-01')).toBe('current');
    expect(periodState(window, '2025-12-01')).toBe('open');
  });

  it('calculates straight-line run-rate with boundary safety', () => {
    expect(straightLineForecast(100, 30, 90)).toBe(300);
    expect(straightLineForecast(100, 0, 90)).toBe(100);
    expect(straightLineForecast(100, 90, 90)).toBe(100);
    expect(straightLineForecast(100, 100, 90)).toBe(100);
  });

  it('bounds claim approval and settlement to the claimed amount', () => {
    expect(claimVariance(1000, 800, 600)).toEqual({
      claimed_amount: 1000,
      approved_amount: 800,
      settled_amount: 600,
      write_off_amount: 200,
      review_variance: 200,
      settlement_variance: 200,
    });
    expect(claimVariance(1000, 1200, 2000).approved_amount).toBe(1000);
    expect(claimVariance(1000, 900, 1200).settled_amount).toBe(900);
  });

  it('tracks chargeback exposure, recovery rate and aging buckets', () => {
    expect(chargebackOutstanding(1000, 250)).toBe(750);
    expect(chargebackOutstanding(1000, 1200)).toBe(0);
    expect(chargebackRecoveryRate(1000, 250)).toBe(25);
    expect(chargebackRecoveryRate(0, 100)).toBe(0);
    expect(chargebackAging('2026-01-01', '2026-02-15')).toEqual({
      days_outstanding: 45,
      bucket: '31_60',
      overdue_days: 0,
    });
    expect(chargebackAging('2025-09-01', '2026-01-15', '2025-12-01')).toEqual({
      days_outstanding: 136,
      bucket: 'over_90',
      overdue_days: 45,
    });
  });
});
