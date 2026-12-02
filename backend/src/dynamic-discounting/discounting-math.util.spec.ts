import {
  effectiveApr,
  pctForApr,
  recommendOffer,
  summarizeOffers,
  cashForecast,
} from './discounting-math.util';

describe('discounting-math.util', () => {
  it('computes annualised return and its inverse', () => {
    expect(effectiveApr(2, 20)).toBe(37.24);
    expect(pctForApr(37.24, 20)).toBe(2);
    expect(effectiveApr(0, 10)).toBe(0);
  });

  it('recommends a curve-compliant discount', () => {
    const curve = {
      min_discount_pct: 0.5,
      max_discount_pct: 5,
      min_annualized_return: 15,
      min_days_early: 1,
      max_days_early: 90,
    };
    const asOf = new Date('2026-11-01T00:00:00Z');
    const offer = recommendOffer(curve, '2026-11-21T00:00:00Z', asOf);
    expect(offer.days_early).toBe(20);
    expect(offer.discount_pct).toBeGreaterThanOrEqual(0.5);
    expect(offer.discount_pct).toBeLessThanOrEqual(5);
    // Out-of-window invoices must not receive an offer.
    // 120 days early is outside max_days_early (90) — no offer.
    expect(recommendOffer(curve, '2027-03-01T00:00:00Z', asOf).discount_pct).toBe(0);
  });

  const offers = [
    { status: 'offered', invoice_amount: 10000, discount_amount: 100, net_amount: 9900, effective_apr: 18, pay_by_date: '2026-11-10' },
    { status: 'accepted', invoice_amount: 5000, discount_amount: 100, net_amount: 4900, effective_apr: 30, pay_by_date: '2026-11-20' },
    { status: 'paid', invoice_amount: 2000, discount_amount: 40, net_amount: 1960, effective_apr: 24, pay_by_date: '2026-11-25' },
    { status: 'declined', invoice_amount: 9000, discount_amount: 300, net_amount: 8700, effective_apr: 40, pay_by_date: '2026-11-30' },
  ];

  it('summarises potential vs realised savings and acceptance', () => {
    const s = summarizeOffers(offers);
    expect(s.potential_savings).toBe(240);
    expect(s.realized_savings).toBe(40);
    expect(s.acceptance_rate_pct).toBe(66.67);
    expect(s.avg_effective_apr).toBe(24);
  });

  it('forecasts near-term cash outflow', () => {
    // "offered" is not a committed cash outflow; only accepted/paid count.
    expect(cashForecast(offers, 15, new Date('2026-11-01T00:00:00Z'))).toBe(0);
    expect(cashForecast(offers, 30, new Date('2026-11-01T00:00:00Z'))).toBe(6860);
  });
});
