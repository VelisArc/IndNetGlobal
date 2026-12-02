import { buildBomCsv, compareRevisions, createsCycle, effectiveQuantity, explodeBom, num, revisionScaleGuard, rollupCost, whereUsed, BomLineNode, RevisionNode } from './plm-math.util';

function rev(id: string, sku = '', name = id): RevisionNode {
  return { id, sku, product_name: name };
}

function line(
  id: string,
  parent: string,
  overrides: Partial<BomLineNode> = {},
): BomLineNode {
  return {
    id,
    parent_revision_id: parent,
    child_revision_id: null,
    child_sku: `SKU-${id}`,
    component_name: `Part ${id}`,
    quantity: 2,
    unit: 'pcs',
    scrap_pct: 0,
    make_or_buy: 'buy',
    unit_cost: 10,
    status: 'active',
    position: 0,
    ...overrides,
  };
}

describe('PLM BOM maths', () => {
  const revisions = [
    rev('A', 'SKU-A', 'Top Assembly'),
    rev('B', 'SKU-B', 'Sub Assembly'),
    rev('C', 'SKU-C', 'Purchased Part'),
  ];

  it('normalises unsafe numeric inputs', () => {
    expect(num('12.5')).toBe(12.5);
    expect(num('nope')).toBe(0);
    expect(num(null)).toBe(0);
  });

  it('applies scrap to the effective quantity', () => {
    expect(effectiveQuantity(10, 5)).toBe(10.5);
    expect(effectiveQuantity(10, '10')).toBe(11);
    expect(effectiveQuantity(-2, 0)).toBe(0);
  });

  it('explodes a flat BOM with cumulative quantities', () => {
    const lines = [line('l1', 'A', { quantity: 2, unit_cost: 10 })];
    const out = explodeBom({
      rootRevisionId: 'A',
      rootQuantity: 5,
      revisions,
      lines,
    });
    expect(out).toHaveLength(1);
    expect(out[0].cumulative_quantity).toBe(10);
    expect(out[0].extended_cost).toBe(100);
    expect(out[0].level).toBe(0);
    expect(out[0].is_leaf).toBe(true);
  });

  it('multiplies quantities through sub-assembly levels', () => {
    const lines = [
      line('l1', 'A', {
        child_revision_id: 'B',
        component_name: 'Sub Assembly',
        quantity: 2,
        unit_cost: 0,
        make_or_buy: 'make',
      }),
      line('l2', 'B', { quantity: 3, unit_cost: 4 }),
    ];
    const out = explodeBom({ rootRevisionId: 'A', revisions, lines });
    expect(out).toHaveLength(2);
    expect(out[0].level).toBe(0);
    expect(out[0].is_leaf).toBe(false);
    expect(out[1].level).toBe(1);
    expect(out[1].cumulative_quantity).toBe(6);
    expect(out[1].extended_cost).toBe(24);
    expect(out[1].path).toContain('Sub Assembly');
  });

  it('uses the child revision cost only for unpriced leaf sub-assemblies', () => {
    const pricedChild = [
      ...revisions,
      { ...rev('B', 'SKU-B', 'Sub Assembly'), total_cost: 99 } as RevisionNode,
    ];
    const lines = [
      line('l1', 'A', {
        child_revision_id: 'B',
        quantity: 1,
        unit_cost: 0,
        make_or_buy: 'buy',
      }),
    ];
    const out = explodeBom({ rootRevisionId: 'A', revisions: pricedChild, lines });
    expect(out[0].unit_cost).toBe(99);
  });

  it('rejects BOM cycles during explosion', () => {
    const lines = [
      line('l1', 'A', { child_revision_id: 'B', make_or_buy: 'make' }),
      line('l2', 'B', { child_revision_id: 'A', make_or_buy: 'make' }),
    ];
    expect(() => explodeBom({ rootRevisionId: 'A', revisions, lines })).toThrow(
      /cycle/i,
    );
  });

  it('detects a proposed cycle before a line is added', () => {
    const lines = [
      line('l1', 'A', { child_revision_id: 'B', make_or_buy: 'make' }),
    ];
    expect(createsCycle(lines, 'B', 'A')).toBe(true);
    expect(createsCycle(lines, 'A', 'C')).toBe(false);
    expect(createsCycle(lines, 'A', 'A')).toBe(true);
  });

  it('ignores inactive lines when creating cycles and exploding', () => {
    const lines = [
      line('l1', 'A', {
        child_revision_id: 'B',
        make_or_buy: 'make',
        status: 'inactive',
      }),
    ];
    expect(createsCycle(lines, 'B', 'A')).toBe(false);
    expect(explodeBom({ rootRevisionId: 'A', revisions, lines })).toHaveLength(0);
  });

  it('enforces depth and node limits', () => {
    const lines = [
      line('l1', 'A', { child_revision_id: 'B', make_or_buy: 'make' }),
      line('l2', 'B', { child_revision_id: 'C', make_or_buy: 'make' }),
    ];
    expect(() =>
      explodeBom({
        rootRevisionId: 'A',
        revisions,
        lines,
        options: { maxDepth: 0 },
      }),
    ).toThrow(/limit/i);
    expect(() =>
      explodeBom({
        rootRevisionId: 'A',
        revisions,
        lines,
        options: { maxNodes: 1 },
      }),
    ).toThrow(/limit/i);
  });

  it('rolls up leaf costs only and adds labour and overhead', () => {
    const lines = [
      line('l1', 'A', {
        child_revision_id: 'B',
        quantity: 1,
        unit_cost: 500,
        make_or_buy: 'make',
      }),
      line('l2', 'B', { quantity: 2, unit_cost: 10 }),
    ];
    const exploded = explodeBom({ rootRevisionId: 'A', revisions, lines });
    const rollup = rollupCost({
      exploded,
      rootQuantity: 1,
      laborPerUnit: 25,
      overheadPct: 10,
    });
    expect(rollup.material_cost).toBe(20);
    expect(rollup.labor_cost).toBe(25);
    expect(rollup.overhead_cost).toBe(2);
    expect(rollup.total_cost).toBe(47);
    expect(rollup.priced_lines).toBe(1);
    expect(rollup.component_count).toBe(1);
  });

  it('reports unpriced leaves honestly', () => {
    const exploded = explodeBom({
      rootRevisionId: 'A',
      revisions,
      lines: [line('l1', 'A', { unit_cost: 0 })],
    });
    const rollup = rollupCost({ exploded });
    expect(rollup.priced_lines).toBe(0);
    expect(rollup.total_cost).toBe(0);
  });

  it('finds every parent assembly that consumes a part', () => {
    const lines = [
      line('l1', 'A', { child_revision_id: 'B', make_or_buy: 'make' }),
      line('l2', 'B', { child_sku: 'SKU-C', quantity: 4 }),
    ];
    const direct = whereUsed({
      targetSku: 'SKU-C',
      revisions,
      lines,
    });
    expect(direct.map((n) => n.revision_id)).toContain('B');
    expect(direct.map((n) => n.revision_id)).toContain('A');
    expect(direct.find((n) => n.revision_id === 'B')?.used_quantity).toBe(4);
  });

  it('does not loop forever on a where-used cycle', () => {
    const lines = [
      line('l1', 'A', { child_revision_id: 'B', make_or_buy: 'make' }),
      line('l2', 'B', { child_revision_id: 'A', make_or_buy: 'make' }),
    ];
    const out = whereUsed({ targetRevisionId: 'A', revisions, lines });
    expect(out.length).toBeLessThan(30);
  });

  it('compares two revisions by line key', () => {
    const before = [
      line('l1', 'A', { child_sku: 'X', quantity: 1, unit_cost: 10 }),
      line('l2', 'A', { child_sku: 'Y', quantity: 1, unit_cost: 5 }),
    ];
    const after = [
      line('l3', 'A', { child_sku: 'X', quantity: 3, unit_cost: 10 }),
      line('l4', 'A', { child_sku: 'Z', quantity: 1, unit_cost: 7 }),
    ];
    const diffs = compareRevisions(before, after);
    expect(diffs.find((d) => d.key === 'x')?.change).toBe('changed');
    expect(diffs.find((d) => d.key === 'x')?.quantity_delta).toBe(2);
    expect(diffs.find((d) => d.key === 'y')?.change).toBe('removed');
    expect(diffs.find((d) => d.key === 'z')?.change).toBe('added');
  });

  it('emits RFC-style CSV with escaped commas and quotes', () => {
    const exploded = explodeBom({
      rootRevisionId: 'A',
      revisions,
      lines: [line('l1', 'A', { component_name: 'Bolt, M8 "steel"' })],
    });
    const csv = buildBomCsv(exploded);
    expect(csv.split('\r\n')).toHaveLength(2);
    expect(csv).toContain('"Bolt, M8 ""steel"""');
  });

  it('exports a revision scale guard helper used by the service', () => {
    expect(typeof revisionScaleGuard).toBe('function');
    expect(revisionScaleGuard(0)).toBe(1);
    expect(revisionScaleGuard(5)).toBe(5);
  });
});
