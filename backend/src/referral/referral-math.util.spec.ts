import {
  attributionDeadline,
  canQualify,
  computeReward,
  isSelfReferral,
  isWithinAttribution,
  leaderboard,
  referralCode,
  referralStats,
  round2,
} from './referral-math.util';

describe('referral-math', () => {
  it('rounds to two decimals and guards non-finite input', () => {
    expect(round2(2.345)).toBe(2.35);
    expect(round2(Number.NaN)).toBe(0);
  });

  it('computes a fixed reward', () => {
    expect(computeReward('cash', 25, 500)).toEqual({ reward: 25, basis: 'fixed' });
    expect(computeReward('credit', 10, 0)).toEqual({ reward: 10, basis: 'fixed' });
  });

  it('computes a percentage reward against the qualifying amount', () => {
    expect(computeReward('percentage', 5, 400)).toEqual({ reward: 20, basis: 'percentage' });
    expect(computeReward('percentage', 5, 0)).toEqual({ reward: 0, basis: 'percentage' });
  });

  it('never returns a negative reward', () => {
    expect(computeReward('cash', -10, 100).reward).toBe(0);
    expect(computeReward('percentage', -5, 100).reward).toBe(0);
  });

  it('gates qualification on the minimum order value', () => {
    expect(canQualify(100, 50)).toBe(true);
    expect(canQualify(50, 50)).toBe(true);
    expect(canQualify(49.99, 50)).toBe(false);
    expect(canQualify(0, 0)).toBe(false);
  });

  it('detects self-referral case-insensitively', () => {
    expect(isSelfReferral('User-1', 'user-1')).toBe(true);
    expect(isSelfReferral('user-1', 'user-2')).toBe(false);
    expect(isSelfReferral('', 'user-2')).toBe(false);
  });

  it('respects the attribution window', () => {
    const asOf = new Date('2026-01-10T00:00:00.000Z');
    expect(isWithinAttribution(null, asOf)).toBe(true);
    expect(isWithinAttribution('2026-02-10T00:00:00.000Z', asOf)).toBe(true);
    expect(isWithinAttribution('2026-01-01T00:00:00.000Z', asOf)).toBe(false);
  });

  it('computes an attribution deadline', () => {
    const deadline = attributionDeadline('2026-01-01T00:00:00.000Z', 30);
    expect(deadline?.toISOString()).toBe('2026-01-31T00:00:00.000Z');
    expect(attributionDeadline('2026-01-01T00:00:00.000Z', 0)).toBeNull();
  });

  it('aggregates funnel statistics', () => {
    const stats = referralStats([
      { status: 'rewarded', reward_amount: 25, referrer_ref: 'A' },
      { status: 'rewarded', reward_amount: 25, referrer_ref: 'B' },
      { status: 'qualified', reward_amount: 25, referrer_ref: 'A' },
      { status: 'pending', reward_amount: 0, referrer_ref: 'C' },
      { status: 'rejected', reward_amount: 0, referrer_ref: 'C' },
    ]);
    expect(stats.total).toBe(5);
    expect(stats.rewarded).toBe(2);
    expect(stats.conversion_pct).toBe(40);
    expect(stats.reward_pct).toBe(66.67);
    expect(stats.total_reward_value).toBe(50);
  });

  it('ranks a leaderboard by rewarded count then value', () => {
    const board = leaderboard(
      [
        { status: 'rewarded', reward_amount: 25, referrer_ref: 'A' },
        { status: 'rewarded', reward_amount: 25, referrer_ref: 'A' },
        { status: 'rewarded', reward_amount: 50, referrer_ref: 'B' },
      ],
      10,
    );
    expect(board[0].referrer_ref).toBe('A');
    expect(board[0].rewarded).toBe(2);
    expect(board[0].reward_value).toBe(50);
  });

  it('formats a stable referral code', () => {
    expect(referralCode('REF', 42, '2026-12-01T00:00:00.000Z')).toBe('REF-20261201-000042');
  });
});