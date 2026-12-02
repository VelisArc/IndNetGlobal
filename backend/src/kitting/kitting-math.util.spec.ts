import { explodeKit, kitPricing, requirementPerUnit } from './kitting-math.util';

const components = [
  { component_sku: 'A', quantity: 2, wastage_pct: 10, unit_cost: 100 },
  { component_sku: 'B', quantity: 1, unit_cost: 50 },
];

describe('kitting-math.util', () => {
  it('applies wastage to the per-unit requirement', () => {
    expect(requirementPerUnit(2, 10)).toBe(2.2);
    expect(requirementPerUnit(2, 0)).toBe(2);
    expect(requirementPerUnit(2, 200)).toBe(2);
  });

  it('explodes component demand and flags shortfalls', () => {
    const result = explodeKit(components, 10, { A: 22, B: 8 });
    expect(result.lines[0].required_qty).toBe(22);
    expect(result.lines[1].shortfall_qty).toBe(2);
    expect(result.shortfall_count).toBe(1);
    expect(result.can_build).toBe(false);
    expect(result.component_cost).toBe(2700);
  });

  it('computes the tightest feasible build quantity from mandatory lines', () => {
    const result = explodeKit(components, 5, { A: 22, B: 100 });
    expect(result.feasible_qty).toBe(10);
    expect(result.can_build).toBe(true);
  });

  it('does not let optional components block a build', () => {
    const result = explodeKit(
      [{ component_sku: 'X', quantity: 1, optional: true }],
      4,
      {},
    );
    expect(result.shortfall_count).toBe(0);
    expect(result.can_build).toBe(true);
    expect(result.lines[0].shortfall_qty).toBe(4);
  });

  it('prices fixed, summed and discounted bundles deterministically', () => {
    expect(kitPricing({ mode: 'fixed', component_cost: 300, fixed_price: 450 }).margin).toBe(150);
    expect(kitPricing({ mode: 'sum_components', component_cost: 300 }).selling_price).toBe(300);
    const discounted = kitPricing({
      mode: 'discount_pct',
      component_cost: 300,
      discount_pct: 20,
    });
    expect(discounted.selling_price).toBe(240);
    expect(discounted.customer_saving).toBe(60);
    expect(discounted.margin_pct).toBe(-25);
  });
});
