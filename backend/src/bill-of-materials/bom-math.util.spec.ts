import {
  assemblyYield,
  explodeBom,
  kitFeasibility,
  recommendedReplenishment,
  round4,
  whereUsed,
} from './bom-math.util';

const definitions = [
  {
    sku: 'BIKE',
    yield_pct: 100,
    lines: [
      { component_sku: 'FRAME', quantity: 1, wastage_pct: 2, unit_cost: 5000 },
      { component_sku: 'WHEEL', quantity: 2, wastage_pct: 0, unit_cost: 1500 },
    ],
  },
  {
    sku: 'WHEEL',
    yield_pct: 100,
    lines: [
      { component_sku: 'TYRE', quantity: 1, unit_cost: 800 },
      { component_sku: 'RIM', quantity: 1, unit_cost: 500 },
    ],
  },
  {
    sku: 'LOOP_A',
    lines: [{ component_sku: 'LOOP_B', quantity: 1 }],
  },
  {
    sku: 'LOOP_B',
    lines: [{ component_sku: 'LOOP_A', quantity: 1 }],
  },
];

describe('BOM math', () => {
  it('explodes multiple levels with wastage and accumulated cost', () => {
    const result = explodeBom('BIKE', 10, definitions);
    expect(result.cycles).toEqual([]);
    expect(result.max_depth).toBe(2);
    const frame = result.lines.find((line) => line.sku === 'FRAME');
    expect(frame?.quantity).toBe(10.2);
    const tyre = result.lines.find((line) => line.sku === 'TYRE');
    expect(tyre?.level).toBe(2);
    expect(tyre?.quantity).toBe(20);
    expect(result.total_cost).toBeGreaterThan(0);
  });

  it('detects and reports assembly cycles without recursing forever', () => {
    const result = explodeBom('LOOP_A', 1, definitions);
    expect(result.cycles.length).toBeGreaterThan(0);
    expect(result.lines.length).toBeLessThan(5);
  });

  it('applies yield to required input quantities', () => {
    const result = explodeBom('YIELD_ROOT', 100, [
      {
        sku: 'YIELD_ROOT',
        yield_pct: 80,
        lines: [{ component_sku: 'PART', quantity: 1 }],
      },
    ]);
    expect(result.lines[0].quantity).toBe(125);
  });

  it('finds parents that consume a component', () => {
    expect(whereUsed('TYRE', definitions)).toEqual([
      { parent_sku: 'WHEEL', quantity: 1, wastage_pct: 0 },
    ]);
  });

  it('blocks a kit when free stock is short', () => {
    const result = kitFeasibility(
      [
        { sku: 'TYRE', required: 4 },
        { sku: 'TYRE', required: 2 },
        { sku: 'RIM', required: 3 },
      ],
      { TYRE: 5, RIM: 3 },
      { TYRE: 1 },
    );
    expect(result.feasible).toBe(false);
    expect(result.missing_count).toBe(1);
    expect(result.lines.find((line) => line.sku === 'TYRE')?.shortfall).toBe(2);
  });

  it('grades assembly yield against the expected target', () => {
    const result = assemblyYield({ produced: 95, scrapped: 5, planned: 100, expected_yield_pct: 95 });
    expect(result).toMatchObject({ actual_yield_pct: 95, scrap_pct: 5, deviation_pct: 0, grade: 'meets' });
    expect(assemblyYield({ produced: 70, scrapped: 30, planned: 100 }).grade).toBe('critical');
  });

  it('recommends replenishment with lead-time and safety demand', () => {
    const result = recommendedReplenishment({
      requirements: [{ sku: 'TYRE', required: 100 }],
      stock: { TYRE: 20 },
      lead_time_days: 5,
      safety_days: 2,
      daily_usage: { TYRE: 4 },
    });
    expect(result[0]).toMatchObject({
      lead_time_demand: 20,
      safety_stock: 8,
      suggested_qty: 108,
    });
    expect(round4(result[0].suggested_qty)).toBe(108);
  });
});
