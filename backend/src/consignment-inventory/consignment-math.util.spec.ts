import {
  computeAgeing,
  computeReorderSignals,
  computeSettlement,
  computeValuation,
  ConsignmentStockStatus,
  roundCurrency,
  roundQty,
} from './consignment-math.util';

describe('consignment-math', () => {
  describe('roundCurrency / roundQty', () => {
    it('rounds currency to 2 decimals', () => {
      expect(roundCurrency(1.006)).toBe(1.01);
      expect(roundCurrency(2.5)).toBe(2.5);
      expect(roundCurrency(1.004)).toBe(1);
    });

    it('rounds quantity to 3 decimals', () => {
      expect(roundQty(1.2345)).toBe(1.235);
      expect(roundQty(2)).toBe(2);
    });
  });

  describe('computeValuation', () => {
    it('values only on-hand stock', () => {
      const result = computeValuation([
        { location: 'WH-A', quantity: 10, unit_cost: 100, status: 'on_hand' },
        { location: 'WH-A', quantity: 5, unit_cost: 100, status: 'consumed' },
        { location: 'WH-B', quantity: 20, unit_cost: 50, status: 'on_hand' },
      ]);
      expect(result.totalQuantity).toBe(30);
      expect(result.totalValue).toBe(2000);
      expect(result.averageUnitCost).toBeCloseTo(66.67, 1);
      expect(result.byLocation).toHaveLength(2);
      expect(result.byLocation.find((b) => b.location === 'WH-A')?.quantity).toBe(10);
    });

    it('returns null average cost for empty stock', () => {
      const result = computeValuation([]);
      expect(result.totalQuantity).toBe(0);
      expect(result.averageUnitCost).toBeNull();
    });
  });

  describe('computeSettlement', () => {
    it('computes gross, tax and net', () => {
      const result = computeSettlement('2026-01-01', '2026-01-31', [
        { sku: 'SKU-1', quantity: 10, unit_price: 100, tax_rate: 18 },
        { sku: 'SKU-2', quantity: 5, unit_price: 200 },
      ], 18);
      expect(result.consumedQuantity).toBe(15);
      expect(result.grossAmount).toBe(2000);
      expect(result.taxAmount).toBe(360);
      expect(result.netAmount).toBe(2360);
      expect(result.lineCount).toBe(2);
    });

    it('rejects inverted period', () => {
      expect(() => computeSettlement('2026-02-01', '2026-01-01', [], 18)).toThrow();
    });
  });

  describe('computeReorderSignals', () => {
    it('flags below-min stock sorted by urgency', () => {
      const signals = computeReorderSignals([
        { sku: 'A', location: 'WH-A', quantity: 0, min_quantity: 10, reorder_quantity: 50 },
        { sku: 'B', location: 'WH-A', quantity: 6, min_quantity: 10, reorder_quantity: 40 },
        { sku: 'C', location: 'WH-A', quantity: 9, min_quantity: 10, reorder_quantity: 30 },
        { sku: 'D', location: 'WH-A', quantity: 100, min_quantity: 10, reorder_quantity: 20 },
      ]);
      expect(signals.map((s) => s.sku)).toEqual(['A', 'B', 'C']);
      expect(signals[0].urgency).toBe('critical');
    });
  });

  describe('computeAgeing', () => {
    it('buckets stock by days since receipt', () => {
      const asOf = '2026-02-01T00:00:00Z';
      const result = computeAgeing(
        [
          { sku: 'A', location: 'WH-A', quantity: 10, received_at: '2026-01-01T00:00:00Z' },
          { sku: 'B', location: 'WH-A', quantity: 5, received_at: '2026-01-25T00:00:00Z' },
        ],
        asOf,
      );
      expect(result[0].bucket).toBe('31-60');
      expect(result[1].bucket).toBe('0-30');
    });
  });
});
