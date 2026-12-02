import {
  cardNumber,
  denominationBreakdown,
  expiryState,
  issuanceFeasibility,
  isRedeemable,
  programStats,
  redeemBalance,
  round2,
} from './gift-card-math.util';

describe('gift-card-math', () => {
  it('rounds to two decimals and guards non-finite input', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(Number.NaN)).toBe(0);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('applies a full redemption when the balance covers it', () => {
    const result = redeemBalance({ balance: 100, requested: 100, allow_partial: false });
    expect(result.outcome).toBe('applied');
    expect(result.applied).toBe(100);
    expect(result.remaining).toBe(0);
  });

  it('applies a partial redemption when allowed', () => {
    const result = redeemBalance({ balance: 100, requested: 40, allow_partial: true });
    expect(result.outcome).toBe('partial');
    expect(result.applied).toBe(40);
    expect(result.remaining).toBe(60);
  });

  it('rejects an over-redemption when partial is disabled', () => {
    const result = redeemBalance({ balance: 30, requested: 50, allow_partial: false });
    expect(result.outcome).toBe('rejected');
    expect(result.applied).toBe(0);
    expect(result.remaining).toBe(30);
    expect(result.overage).toBe(20);
  });

  it('drains the balance on a partial over-redemption when allowed', () => {
    const result = redeemBalance({ balance: 30, requested: 50, allow_partial: true });
    expect(result.outcome).toBe('partial');
    expect(result.applied).toBe(30);
    expect(result.remaining).toBe(0);
    expect(result.overage).toBe(20);
  });

  it('never drives a balance negative', () => {
    const result = redeemBalance({ balance: 0, requested: 10, allow_partial: true });
    expect(result.applied).toBe(0);
    expect(result.remaining).toBe(0);
  });

  it('rejects a non-positive request', () => {
    const result = redeemBalance({ balance: 50, requested: 0, allow_partial: true });
    expect(result.outcome).toBe('rejected');
    expect(result.remaining).toBe(50);
  });

  it('computes UTC expiry states', () => {
    const asOf = new Date('2026-01-01T00:00:00.000Z');
    expect(expiryState(null, asOf)).toBe('valid');
    expect(expiryState('2026-01-20T00:00:00.000Z', asOf, 30)).toBe('expiring');
    expect(expiryState('2025-12-01T00:00:00.000Z', asOf, 30)).toBe('expired');
    expect(expiryState('2027-01-01T00:00:00.000Z', asOf, 30)).toBe('valid');
  });

  it('gates redeemability on status and expiry', () => {
    const asOf = new Date('2026-01-01T00:00:00.000Z');
    expect(isRedeemable('active', null, asOf)).toBe(true);
    expect(isRedeemable('issued', null, asOf)).toBe(false);
    expect(isRedeemable('frozen', null, asOf)).toBe(false);
    expect(isRedeemable('active', '2025-01-01T00:00:00.000Z', asOf)).toBe(false);
  });

  it('aggregates programme statistics without double counting value', () => {
    const stats = programStats([
      { status: 'active', balance: 60, denomination: 100, currency: 'USD' },
      { status: 'redeemed', balance: 0, denomination: 100, currency: 'USD' },
      { status: 'issued', balance: 50, denomination: 50, currency: 'EUR' },
    ]);
    expect(stats.total).toBe(3);
    expect(stats.active).toBe(1);
    expect(stats.redeemed).toBe(1);
    expect(stats.outstanding_balance).toBe(110);
    expect(stats.issued_value).toBe(250);
    expect(stats.redeemed_value).toBe(100);
    expect(stats.by_currency.USD).toBe(60);
    expect(stats.by_currency.EUR).toBe(50);
  });

  it('formats a stable card number', () => {
    expect(cardNumber('GC', 7, '2026-12-01T00:00:00.000Z')).toBe('GC-20261201-000007');
  });

  it('breaks cards down by denomination', () => {
    const rows = denominationBreakdown([
      { status: 'active', balance: 100, denomination: 100, currency: 'USD' },
      { status: 'active', balance: 100, denomination: 100, currency: 'USD' },
      { status: 'active', balance: 50, denomination: 50, currency: 'USD' },
    ]);
    expect(rows[0].denomination).toBe(100);
    expect(rows[0].count).toBe(2);
    expect(rows[0].value).toBe(200);
  });

  it('checks bulk issuance feasibility against a budget', () => {
    const result = issuanceFeasibility(250, 100, 5);
    expect(result.affordable).toBe(2);
    expect(result.accepted).toBe(2);
    expect(result.rejected).toBe(3);
    expect(result.feasible).toBe(false);
    expect(result.required_budget).toBe(500);
  });
});