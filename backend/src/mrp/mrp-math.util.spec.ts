import {
  daysUntil,
  economicOrderQty,
  explodeBom,
  lateWarning,
  lotSize,
  netRequirement,
  offsetDate,
  round4,
  weekOf,
  type BomLine,
} from './mrp-math.util';

const bom = (lines: Array<[string, string, number, number?]>): Map<string, BomLine[]> => {
  const map = new Map<string, BomLine[]>();
  for (const [parent, component, qty, scrap] of lines) {
    const list = map.get(parent) || [];
    list.push({ parent, component, qty_per: qty, scrap_pct: scrap || 0 });
    map.set(parent, list);
  }
  return map;
};

describe('mrp math', () => {
  it('explodes a multi-level BOM with scrap inflation', () => {
    const map = bom([
      ['A', 'B', 2],
      ['A', 'C', 1, 10],
      ['B', 'D', 3],
    ]);
    const result = explodeBom(map, [{ item: 'A', qty: 10, due_date: '2027-01-15', ref: 'SO-1' }]);
    expect(result.totals['A']).toBe(10);
    expect(result.totals['B']).toBe(20);
    expect(result.totals['C']).toBeCloseTo(11, 6); // 10 * 1 * 1.10
    expect(result.totals['D']).toBeCloseTo(60, 6); // 20 * 3
    expect(result.dueDates['D']).toBe('2027-01-15');
    expect(result.pegs['D']).toEqual(['SO-1']);
    expect(result.cycles).toHaveLength(0);
  });

  it('detects circular BOMs instead of looping forever', () => {
    const map = bom([
      ['A', 'B', 1],
      ['B', 'A', 1],
    ]);
    const result = explodeBom(map, [{ item: 'A', qty: 1, due_date: '2027-01-01' }]);
    expect(result.cycles.length).toBeGreaterThan(0);
  });

  it('nets gross demand against on-hand, receipts and safety stock', () => {
    const n = netRequirement(100, 30, 20, 10);
    expect(n.available).toBe(50);
    expect(n.net).toBe(60);
    expect(netRequirement(40, 100, 0, 0).net).toBe(0);
    expect(netRequirement(0, 0, 0, 5).net).toBe(5);
  });

  it('applies lot-sizing rules', () => {
    expect(lotSize('l4l', 37)).toBe(37);
    expect(lotSize('foq', 37, 25)).toBe(50);
    expect(lotSize('foq', 50, 25)).toBe(50);
    expect(lotSize('eoq', 37, 0, 20)).toBe(40);
    expect(lotSize('l4l', 10, 0, 0, 25)).toBe(25); // MOQ floor
    expect(lotSize('foq', 0, 25)).toBe(0);
  });

  it('computes the economic order quantity', () => {
    // sqrt(2*1200*50/20) = sqrt(6000) ~ 77.46
    expect(economicOrderQty(1200, 50, 20)).toBeCloseTo(77.46, 2);
    expect(economicOrderQty(0, 50, 20)).toBe(0);
    expect(economicOrderQty(1200, 0, 20)).toBe(0);
  });

  it('offsets order dates by lead time', () => {
    expect(offsetDate('2027-03-15', 10)).toBe('2027-03-05');
    expect(offsetDate('2027-01-05', 10)).toBe('2026-12-26');
    expect(offsetDate('2027-03-15', 0)).toBe('2027-03-15');
  });

  it('computes ISO week labels', () => {
    expect(weekOf('2027-01-04')).toBe('2027-W01'); // Monday of ISO week 1
    expect(weekOf('2027-01-01')).toBe('2026-W53');
    expect(weekOf('2026-12-31')).toBe('2026-W53');
  });

  it('computes days until and late warnings', () => {
    expect(daysUntil('2027-01-10', '2027-01-01')).toBe(9);
    expect(daysUntil('2026-12-31', '2027-01-01')).toBe(-1);
    expect(lateWarning('2026-12-31', '2027-01-01')).toContain('late 1d');
    expect(lateWarning('2027-06-01', '2027-01-01')).toBeNull();
  });

  it('rounds to 4 decimals without float noise', () => {
    expect(round4(0.1 + 0.2)).toBe(0.3);
  });
});
