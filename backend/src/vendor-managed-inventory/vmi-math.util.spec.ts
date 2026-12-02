import {
  agingBucket,
  agingSummary,
  consumptionVelocity,
  replenishmentSuggestion,
  round2,
  settlementTotals,
  stockHealthBand,
} from './vmi-math.util';

describe('VMI arithmetic', () => {
  const asOf = new Date('2026-11-30T00:00:00Z');

  it('rounds money without float drift', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(10.144)).toBe(10.14);
  });

  it('computes velocity only from consumption inside the window', () => {
    const result = consumptionVelocity(
      [
        { quantity: 10, consumed_on: '2026-11-29' },
        { quantity: 20, consumed_on: '2026-11-25' },
        { quantity: 500, consumed_on: '2026-09-01' },
        { quantity: 0, consumed_on: '2026-11-28' },
      ],
      10,
      asOf,
    );
    expect(result.sample_count).toBe(2);
    expect(result.per_day).toBe(3);
  });

  it('restores a below-minimum pool to the contracted maximum', () => {
    const result = replenishmentSuggestion({
      on_hand_qty: 4,
      reserved_qty: 1,
      min_qty: 10,
      max_qty: 100,
      lead_time_days: 7,
      velocity_per_day: 1,
    });
    expect(result.available_qty).toBe(3);
    expect(result.reason).toBe('below_min');
    expect(result.suggested_qty).toBe(97);
  });

  it('detects a projected lead-time shortage without a false zero-velocity signal', () => {
    const short = replenishmentSuggestion({
      on_hand_qty: 20,
      reserved_qty: 0,
      min_qty: 10,
      max_qty: 100,
      lead_time_days: 10,
      velocity_per_day: 3,
      safety_days: 2,
    });
    expect(short.reason).toBe('projected_shortage');
    expect(short.suggested_qty).toBe(86);
    expect(short.days_of_cover).toBe(6.67);

    const idle = replenishmentSuggestion({
      on_hand_qty: 11,
      reserved_qty: 0,
      min_qty: 10,
      max_qty: 100,
      lead_time_days: 30,
      velocity_per_day: 0,
    });
    expect(idle.reason).toBe('none');
    expect(idle.suggested_qty).toBe(0);
  });

  it('never suggests a negative quantity when reservations exceed stock', () => {
    const result = replenishmentSuggestion({
      on_hand_qty: 1,
      reserved_qty: 9,
      min_qty: 0,
      max_qty: 50,
      lead_time_days: 0,
      velocity_per_day: 0,
    });
    expect(result.available_qty).toBe(0);
    expect(result.suggested_qty).toBe(50);
  });

  it('classifies stock health bands', () => {
    expect(stockHealthBand(2, 10, 100, 1)).toBe('critical');
    expect(stockHealthBand(20, 10, 100, 5)).toBe('low');
    expect(stockHealthBand(50, 10, 100, 15)).toBe('healthy');
    expect(stockHealthBand(140, 10, 100, null)).toBe('overstock');
  });

  it('settles only in-window, positive, unsettled consumption with tax', () => {
    const totals = settlementTotals(
      [
        { quantity: 2, unit_cost: 10.125, consumed_on: '2026-11-05' },
        { quantity: 3, unit_cost: 5, consumed_on: '2026-11-30' },
        { quantity: 99, unit_cost: 1, consumed_on: '2026-12-01' },
        { quantity: -4, unit_cost: 1, consumed_on: '2026-11-10' },
      ],
      '2026-11-01',
      '2026-11-30',
      18,
    );
    expect(totals.line_count).toBe(2);
    expect(totals.excluded_count).toBe(2);
    expect(totals.consumed_qty).toBe(5);
    expect(totals.gross_amount).toBe(35.25);
    expect(totals.tax_amount).toBe(6.35);
    expect(totals.total_amount).toBe(41.6);
  });

  it('rejects inverted settlement periods', () => {
    expect(() =>
      settlementTotals([], '2026-11-30', '2026-11-01', 0),
    ).toThrow('periodEnd must not precede periodStart');
  });

  it('groups consumption into aging buckets with value', () => {
    expect(agingBucket('2026-10-15', asOf)).toBe('31_60');
    expect(agingBucket('2026-08-31', asOf)).toBe('90_plus');
    const summary = agingSummary(
      [
        { quantity: 2, unit_cost: 10, consumed_on: '2026-11-29' },
        { quantity: 1, unit_cost: 20, consumed_on: '2026-08-31' },
      ],
      asOf,
    );
    expect(summary['0_30'].quantity).toBe(2);
    expect(summary['0_30'].value).toBe(20);
    expect(summary['90_plus'].value).toBe(20);
  });
});
