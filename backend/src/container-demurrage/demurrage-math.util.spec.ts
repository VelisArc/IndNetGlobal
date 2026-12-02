import {
  accrue,
  accrualAmount,
  billableDays,
  demurrageRisk,
  freeTimeRemaining,
  portfolioExposure,
  round2,
  tieredAccrual,
} from './demurrage-math.util';

describe('demurrage-math', () => {
  it('rounds to two decimals and guards non-finite input', () => {
    expect(round2(3.335)).toBe(3.34);
    expect(round2(Number.NaN)).toBe(0);
  });

  it('counts free time remaining without going negative', () => {
    const asOf = new Date('2026-01-10T00:00:00.000Z');
    expect(freeTimeRemaining('2026-01-15T00:00:00.000Z', asOf)).toBe(5);
    expect(freeTimeRemaining('2026-01-05T00:00:00.000Z', asOf)).toBe(0);
    expect(freeTimeRemaining(null, asOf)).toBe(0);
  });

  it('counts billable days after the last free day', () => {
    const asOf = new Date('2026-01-10T00:00:00.000Z');
    expect(billableDays('2026-01-05T00:00:00.000Z', asOf)).toBe(5);
    expect(billableDays('2026-01-15T00:00:00.000Z', asOf)).toBe(0);
  });

  it('computes a flat per-day accrual', () => {
    expect(accrualAmount(5, 100)).toBe(500);
    expect(accrualAmount(0, 100)).toBe(0);
  });

  it('computes a progressive tiered accrual without re-rating prior days', () => {
    const tiers = [
      { from_day: 1, to_day: 5, rate: 100 },
      { from_day: 6, to_day: 10, rate: 200 },
      { from_day: 11, to_day: 99999, rate: 300 },
    ];
    // 7 days: 5*100 + 2*200 = 900
    expect(tieredAccrual(7, tiers)).toBe(900);
    // 12 days: 5*100 + 5*200 + 2*300 = 2100
    expect(tieredAccrual(12, tiers)).toBe(2100);
    expect(tieredAccrual(0, tiers)).toBe(0);
  });

  it('accrues using tiers when supplied, else flat rate', () => {
    const base = { charge_type: 'demurrage' as const, last_free_day: '2026-01-01T00:00:00.000Z', as_of: '2026-01-08T00:00:00.000Z' };
    expect(accrue({ ...base, rate_per_day: 50 })).toEqual({
      charge_type: 'demurrage',
      billable_days: 7,
      amount: 350,
    });
    expect(
      accrue({
        ...base,
        tiers: [
          { from_day: 1, to_day: 5, rate: 100 },
          { from_day: 6, to_day: 99999, rate: 200 },
        ],
      }),
    ).toEqual({ charge_type: 'demurrage', billable_days: 7, amount: 900 });
  });

  it('classifies demurrage risk into bands', () => {
    const asOf = new Date('2026-01-20T00:00:00.000Z');
    expect(demurrageRisk({ last_free_day: '2026-01-25T00:00:00.000Z', rate_per_day: 100, as_of: asOf }).band).toBe('none');
    expect(demurrageRisk({ last_free_day: '2026-01-19T00:00:00.000Z', rate_per_day: 100, as_of: asOf }).band).toBe('low');
    expect(demurrageRisk({ last_free_day: '2026-01-15T00:00:00.000Z', rate_per_day: 100, as_of: asOf }).band).toBe('medium');
    expect(demurrageRisk({ last_free_day: '2026-01-10T00:00:00.000Z', rate_per_day: 100, as_of: asOf }).band).toBe('high');
    expect(demurrageRisk({ last_free_day: '2026-01-01T00:00:00.000Z', rate_per_day: 100, as_of: asOf }).band).toBe('critical');
  });

  it('projects cost for an at-risk container', () => {
    const risk = demurrageRisk({
      last_free_day: '2026-01-15T00:00:00.000Z',
      rate_per_day: 150,
      as_of: new Date('2026-01-20T00:00:00.000Z'),
    });
    expect(risk.billable_days).toBe(5);
    expect(risk.projected_cost).toBe(750);
  });

  it('aggregates portfolio exposure by type and currency', () => {
    const result = portfolioExposure([
      { charge_type: 'demurrage', amount: 300, currency: 'USD' },
      { charge_type: 'detention', amount: 200, currency: 'USD' },
      { charge_type: 'demurrage', amount: 100, currency: 'EUR' },
    ]);
    expect(result.total).toBe(600);
    expect(result.by_type.demurrage).toBe(400);
    expect(result.by_type.detention).toBe(200);
    expect(result.by_currency.USD).toBe(500);
    expect(result.by_currency.EUR).toBe(100);
  });
});