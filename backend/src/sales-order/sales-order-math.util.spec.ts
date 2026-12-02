import {
  AR_BUCKETS,
  arBucket,
  buildRmaNumber,
  buildSoNumber,
  canSoTransition,
  computeDueDate,
  computeLineTotal,
  computeOrderTotals,
  fillRate,
  lineDiscount,
  lineGross,
  lineTax,
  parseSequence,
  paymentTermsDays,
  returnableQuantity,
  round2,
} from './sales-order-math.util';

describe('sales-order-math.util', () => {
  describe('status transitions', () => {
    it('allows the order-to-cash path', () => {
      expect(canSoTransition('draft', 'confirmed')).toBe(true);
      expect(canSoTransition('confirmed', 'partially_shipped')).toBe(true);
      expect(canSoTransition('partially_shipped', 'shipped')).toBe(true);
      expect(canSoTransition('shipped', 'delivered')).toBe(true);
      expect(canSoTransition('delivered', 'invoiced')).toBe(true);
      expect(canSoTransition('invoiced', 'closed')).toBe(true);
    });

    it('rejects illegal jumps and terminal states', () => {
      expect(canSoTransition('draft', 'shipped')).toBe(false);
      expect(canSoTransition('cancelled', 'confirmed')).toBe(false);
      expect(canSoTransition('closed', 'invoiced')).toBe(false);
      expect(canSoTransition('shipped', 'cancelled')).toBe(true);
    });
  });

  describe('totals', () => {
    it('computes gross, discount, tax and line total', () => {
      const line = { quantity: 10, unit_price: 100, discount_percent: 10, tax_percent: 18 };
      expect(lineGross(line)).toBe(1000);
      expect(lineDiscount(line)).toBe(100);
      expect(lineTax(line)).toBe(162);
      expect(computeLineTotal(line)).toBe(1062);
    });

    it('computes order totals with shipping', () => {
      const totals = computeOrderTotals(
        [
          { quantity: 2, unit_price: 50, discount_percent: 0, tax_percent: 10 },
          { quantity: 1, unit_price: 30, tax_percent: 0 },
        ],
        20,
      );
      expect(totals.subtotal).toBe(130);
      expect(totals.tax_amount).toBe(10);
      expect(totals.shipping_amount).toBe(20);
      expect(totals.total_amount).toBe(160);
      expect(round2(0.1 + 0.2)).toBe(0.3);
    });
  });

  describe('numbering', () => {
    it('builds and parses SO/RMA numbers', () => {
      const date = new Date('2026-12-09T10:00:00Z');
      const so = buildSoNumber(date, 12);
      const rma = buildRmaNumber(date, 3);
      expect(so).toBe('SO-20261209-00012');
      expect(rma).toBe('RMA-20261209-00003');
      expect(parseSequence(so, 'SO')).toBe(12);
      expect(parseSequence(rma, 'RMA')).toBe(3);
      expect(parseSequence(so, 'RMA')).toBeNull();
    });
  });

  describe('payment terms and AR aging', () => {
    it('parses payment terms to days', () => {
      expect(paymentTermsDays('net_45')).toBe(45);
      expect(paymentTermsDays('NET 30')).toBe(30);
      expect(paymentTermsDays('cod')).toBe(0);
      expect(paymentTermsDays('advance')).toBe(0);
      expect(paymentTermsDays(undefined)).toBe(30);
    });

    it('computes a due date', () => {
      const base = new Date('2026-12-01T00:00:00Z');
      expect(computeDueDate(base, 'net_15').toISOString()).toBe('2026-12-16T00:00:00.000Z');
    });

    it('buckets overdue receivables', () => {
      const now = new Date('2026-12-31T00:00:00Z');
      expect(arBucket('2027-01-15T00:00:00Z', now)).toBe('current');
      expect(arBucket('2026-12-20T00:00:00Z', now)).toBe('1_30');
      expect(arBucket('2026-11-20T00:00:00Z', now)).toBe('31_60');
      expect(arBucket('2026-10-20T00:00:00Z', now)).toBe('61_90');
      expect(arBucket('2026-08-01T00:00:00Z', now)).toBe('90_plus');
      expect(arBucket(null, now)).toBe('current');
      expect(AR_BUCKETS).toHaveLength(5);
    });
  });

  describe('fulfilment metrics', () => {
    it('computes fill rate', () => {
      expect(
        fillRate([
          { quantity: 10, quantity_shipped: 10 },
          { quantity: 10, quantity_shipped: 5 },
        ]),
      ).toBe(75);
      expect(fillRate([])).toBe(0);
    });

    it('computes returnable quantities safely', () => {
      expect(returnableQuantity({ quantity_shipped: 10, quantity_returned: 3 })).toBe(7);
      expect(returnableQuantity({ quantity_shipped: 10, quantity_returned: 12 })).toBe(0);
    });
  });
});
