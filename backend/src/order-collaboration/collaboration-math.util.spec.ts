import {
  chargeableWeight,
  checkAsn,
  deliveryWindowScore,
  reconcileAcknowledgement,
} from './collaboration-math.util';

describe('Order collaboration arithmetic', () => {
  it('reconciles confirmed quantities and grades risk', () => {
    const result = reconcileAcknowledgement(
      [
        { product_sku: 'A', ordered_qty: 100, confirmed_qty: 100, status: 'confirmed', confirmed_date: '2026-12-05' },
        { product_sku: 'B', ordered_qty: 50, confirmed_qty: 20, status: 'backordered', confirmed_date: '2026-12-20' },
      ],
      '2026-12-01',
    );
    expect(result.ordered_qty).toBe(150);
    expect(result.confirmed_qty).toBe(120);
    expect(result.shortfall_qty).toBe(30);
    expect(result.backordered_lines).toEqual(['B']);
    expect(result.risk).toBe('medium');
    expect(result.max_date_variance_days).toBe(19);
  });

  it('escalates high risk on a severe shortfall', () => {
    const result = reconcileAcknowledgement([
      { product_sku: 'A', ordered_qty: 100, confirmed_qty: 20, status: 'backordered' },
      { product_sku: 'B', ordered_qty: 100, confirmed_qty: 10, status: 'backordered' },
    ]);
    expect(result.shortfall_qty).toBe(170);
    expect(result.risk).toBe('high');
  });

  it('flags over-confirmation and zero-quantity confirmations', () => {
    const result = reconcileAcknowledgement([
      { product_sku: 'A', ordered_qty: 10, confirmed_qty: 12, status: 'confirmed' },
      { product_sku: 'B', ordered_qty: 5, confirmed_qty: 0, status: 'confirmed' },
    ]);
    expect(result.excess_qty).toBe(0);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        'A confirmed above ordered quantity',
        'B confirmed with zero quantity',
      ]),
    );
  });

  it('checks package totals, duplicates and volumetric weight', () => {
    const result = checkAsn(
      [
        { package_number: 'P1', quantity: 4, weight_kg: 10, length_cm: 100, width_cm: 100, height_cm: 100 },
        { package_number: 'P1', quantity: 2, weight_kg: 5 },
      ],
      6,
    );
    expect(result.package_count).toBe(2);
    expect(result.total_quantity).toBe(6);
    expect(result.total_weight_kg).toBe(15);
    expect(chargeableWeight(10, 100, 100, 100)).toBe(200);
    expect(result.chargeable_weight_kg).toBe(205);
    expect(result.issues).toEqual(expect.arrayContaining(['Duplicate package_number P1']));
    expect(result.ready).toBe(false);
  });

  it('scores delivery punctuality inside and outside the window', () => {
    const inside = deliveryWindowScore(
      '2026-12-10T09:00:00Z',
      '2026-12-10T11:00:00Z',
      '2026-12-10T10:00:00Z',
    );
    expect(inside.within_window).toBe(true);
    expect(inside.score).toBe(100);

    const late = deliveryWindowScore(
      '2026-12-10T09:00:00Z',
      '2026-12-10T11:00:00Z',
      '2026-12-11T11:00:00Z',
    );
    expect(late.minutes_late).toBe(1440);
    expect(late.score).toBe(0);

    expect(() =>
      deliveryWindowScore('2026-12-11T09:00:00Z', '2026-12-10T09:00:00Z', '2026-12-10T09:00:00Z'),
    ).toThrow('Invalid delivery window');
  });
});
