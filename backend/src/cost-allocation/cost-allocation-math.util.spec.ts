import {
  allocateCost,
  allocationHash,
  computeVariance,
  hasParity,
  normalizeWeights,
  periodKey,
  resolveDriver,
  roundMoney,
  toCents,
} from './cost-allocation-math.util';

describe('cost-allocation math', () => {
  describe('money helpers', () => {
    it('rounds money without float drift', () => {
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
      expect(toCents(12.345)).toBe(1235);
      expect(roundMoney(-1.005)).toBe(-1);
    });

    it('treats non-finite values as zero', () => {
      expect(roundMoney(Number.NaN)).toBe(0);
      expect(toCents(Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe('driver resolution', () => {
    it('uses one for equal mode', () => {
      expect(resolveDriver({ id: 'a' }, 'equal')).toBe(1);
    });

    it('reads the selected driver field and rejects invalid values', () => {
      expect(resolveDriver({ id: 'a', quantity: 8 }, 'quantity')).toBe(8);
      expect(resolveDriver({ id: 'a', value: 12 }, 'value')).toBe(12);
      expect(resolveDriver({ id: 'a', usage: 3 }, 'usage')).toBe(3);
      expect(resolveDriver({ id: 'a', weight: 2 }, 'weight')).toBe(2);
      expect(resolveDriver({ id: 'a', quantity: -4 }, 'quantity')).toBe(0);
      expect(resolveDriver({ id: 'a', quantity: Number.NaN }, 'quantity')).toBe(0);
    });
  });

  describe('allocateCost', () => {
    it('splits equally when no drivers are supplied', () => {
      const r = allocateCost({ total: 10, targets: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], mode: 'equal' });
      expect(r.lines.map((l) => l.amount)).toEqual([3.34, 3.33, 3.33]);
      expect(r.parity).toBe(true);
      expect(r.allocated).toBe(10);
    });

    it('allocates proportionally to quantity', () => {
      const r = allocateCost({
        total: 100,
        targets: [{ id: 'a', quantity: 1 }, { id: 'b', quantity: 3 }],
        mode: 'quantity',
      });
      expect(r.lines[0].amount).toBe(25);
      expect(r.lines[1].amount).toBe(75);
      expect(r.lines[0].share_bps).toBe(2500);
    });

    it('assigns rounding residue to the largest fractional remainder', () => {
      const r = allocateCost({
        total: 0.01,
        targets: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        mode: 'equal',
      });
      expect(r.lines.filter((l) => l.amount_cents === 1)).toHaveLength(1);
      expect(r.lines[0].amount_cents).toBe(1);
      expect(r.parity).toBe(true);
    });

    it('is deterministic for equal fractions', () => {
      const input = {
        total: 0.02,
        targets: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        mode: 'equal' as const,
      };
      const first = allocateCost(input);
      const second = allocateCost(input);
      expect(first.lines.map((l) => l.amount_cents)).toEqual(second.lines.map((l) => l.amount_cents));
      expect(first.lines[0].amount_cents).toBe(1);
      expect(first.lines[1].amount_cents).toBe(1);
    });

    it('falls back to an equal split when all drivers are zero', () => {
      const r = allocateCost({
        total: 9,
        targets: [{ id: 'a', value: 0 }, { id: 'b', value: -2 }],
        mode: 'value',
      });
      expect(r.driver_total).toBe(2);
      expect(r.lines.map((l) => l.amount)).toEqual([4.5, 4.5]);
    });

    it('handles an empty target list without inventing allocations', () => {
      const r = allocateCost({ total: 100, targets: [], mode: 'usage' });
      expect(r.lines).toEqual([]);
      expect(r.allocated).toBe(0);
      expect(r.parity).toBe(false);
    });

    it('never allocates negative totals', () => {
      const r = allocateCost({ total: -50, targets: [{ id: 'a' }, { id: 'b' }], mode: 'equal' });
      expect(r.allocated).toBe(0);
      expect(r.parity).toBe(true);
    });
  });

  describe('parity and hashing', () => {
    it('verifies parity of a computed run', () => {
      const r = allocateCost({
        total: 123.45,
        targets: [{ id: 'a', usage: 2 }, { id: 'b', usage: 5 }, { id: 'c', usage: 7 }],
        mode: 'usage',
      });
      expect(hasParity(r.lines, 123.45)).toBe(true);
      expect(hasParity([{ ...r.lines[0], amount: r.lines[0].amount + 1 }, ...r.lines.slice(1)], 123.45)).toBe(false);
    });

    it('produces a stable hash independent of line order', () => {
      const r = allocateCost({ total: 10, targets: [{ id: 'a' }, { id: 'b' }], mode: 'equal' });
      expect(allocationHash(r.lines)).toBe(allocationHash([...r.lines].reverse()));
      expect(allocationHash(r.lines)).toMatch(/^[0-9a-f]{8}$/);
    });
  });

  describe('budget and period helpers', () => {
    it('bands budget variance conservatively', () => {
      expect(computeVariance(60, 100).band).toBe('under');
      expect(computeVariance(80, 100).band).toBe('on_track');
      expect(computeVariance(95, 100).band).toBe('watch');
      expect(computeVariance(110, 100).band).toBe('over_budget');
      expect(computeVariance(110, 100).variance).toBe(-10);
    });

    it('builds deterministic period keys', () => {
      const d = new Date('2026-11-30T12:00:00Z');
      expect(periodKey(d, 'monthly')).toBe('2026-11');
      expect(periodKey(d, 'quarterly')).toBe('2026-Q4');
      expect(periodKey(d, 'annually')).toBe('2026');
    });

    it('normalises weights and survives all-zero inputs', () => {
      const n = normalizeWeights([1, 3]);
      expect(n[0]).toBeCloseTo(0.25);
      expect(n[1]).toBeCloseTo(0.75);
      expect(normalizeWeights([0, 0])).toEqual([0.5, 0.5]);
      expect(normalizeWeights([])).toEqual([]);
    });
  });
});
