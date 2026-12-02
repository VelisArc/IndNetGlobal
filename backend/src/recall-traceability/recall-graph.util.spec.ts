import { blastRadius, buildGenealogyIndex, drillScore, recallRiskScore, round2, traceLots, GenealogyRecord } from './recall-graph.util';

const records: GenealogyRecord[] = [
  {
    lot_number: 'LOT-A',
    child_lots: ['LOT-B'],
    parent_lots: [],
    quantity: 100,
    source_reference: 'GRN-1',
  },
  {
    lot_number: 'LOT-B',
    child_lots: ['LOT-C'],
    parent_lots: ['LOT-A'],
    quantity: 50,
    source_reference: 'PROD-1',
  },
  {
    lot_number: 'LOT-C',
    child_lots: [],
    parent_lots: ['LOT-B'],
    quantity: 25,
    source_reference: 'PROD-2',
  },
  {
    lot_number: 'LOT-X',
    child_lots: ['LOT-B'],
    parent_lots: [],
    quantity: 7.126,
    source_reference: 'TRANSFER-1',
  },
];

describe('recall graph utilities', () => {
  it('builds a deterministic index that merges duplicate lot records', () => {
    const index = buildGenealogyIndex(records);
    expect(index.size).toBe(4);
    expect(index.get('LOT-B').parents).toEqual(['LOT-A']);
    expect(index.get('LOT-B').children).toEqual(['LOT-C']);
    expect(index.get('LOT-B').quantity).toBe(50);

    const merged = buildGenealogyIndex([
      { lot_number: 'LOT-D', child_lots: ['Z', 'A', 'Z'], quantity: 1 },
      { lot_number: 'LOT-D', parent_lots: ['B'], quantity: 2.005 },
    ]);
    expect(merged.get('LOT-D').children).toEqual(['A', 'Z']);
    expect(merged.get('LOT-D').parents).toEqual(['B']);
    expect(merged.get('LOT-D').quantity).toBe(3.01);
  });

  it('traces forward along the child chain', () => {
    const index = buildGenealogyIndex(records);
    const result = traceLots(['LOT-A'], index, 'forward');
    expect(result.lots).toEqual(['LOT-A', 'LOT-B', 'LOT-C']);
    expect(result.links).toEqual([
      { from: 'LOT-A', to: 'LOT-B', type: 'forward' },
      { from: 'LOT-B', to: 'LOT-C', type: 'forward' },
    ]);
    expect(result.depth).toBe(2);
    expect(result.cycles).toEqual([]);
  });

  it('traces backward along the parent chain', () => {
    const index = buildGenealogyIndex(records);
    const result = traceLots(['LOT-C'], index, 'backward');
    expect(result.lots).toEqual(['LOT-A', 'LOT-B', 'LOT-C']);
    expect(result.links).toEqual([
      { from: 'LOT-C', to: 'LOT-B', type: 'backward' },
      { from: 'LOT-B', to: 'LOT-A', type: 'backward' },
    ]);
    expect(result.depth).toBe(2);
  });

  it('detects cycles without hanging or duplicating links', () => {
    const index = buildGenealogyIndex([
      { lot_number: 'L1', child_lots: ['L2'], quantity: 1 },
      { lot_number: 'L2', child_lots: ['L3'], quantity: 1 },
      { lot_number: 'L3', child_lots: ['L1'], quantity: 1 },
    ]);
    const result = traceLots(['L1'], index, 'forward', 20);
    expect(result.lots).toEqual(['L1', 'L2', 'L3']);
    expect(result.links).toHaveLength(3);
    expect(result.cycles).toEqual(['L1->L2->L3->L1']);
  });

  it('caps traversal at maxDepth and keeps the visited lots', () => {
    const index = buildGenealogyIndex(records);
    const result = traceLots(['LOT-A'], index, 'forward', 1);
    expect(result.lots).toEqual(['LOT-A', 'LOT-B']);
    expect(result.links).toHaveLength(1);
    expect(result.depth).toBe(1);
  });

  it('deduplicates lots and rounds the blast radius quantity', () => {
    const index = buildGenealogyIndex(records);
    const result = traceLots(['LOT-A', 'LOT-B', 'LOT-X'], index, 'forward');
    const radius = blastRadius(result, index);
    expect(radius.lots).toEqual(['LOT-A', 'LOT-B', 'LOT-C', 'LOT-X']);
    expect(radius.lot_count).toBe(4);
    expect(radius.quantity).toBe(182.13);
  });

  it('returns an empty radius for unknown seeds', () => {
    const index = buildGenealogyIndex(records);
    const radius = blastRadius(traceLots(['MISSING'], index, 'forward'), index);
    expect(radius.lots).toEqual(['MISSING']);
    expect(radius.quantity).toBe(0);
  });

  it('scores risk in documented bands from 0 to 100', () => {
    const low = recallRiskScore({
      severity: 'low',
      affected_quantity: 1,
      exposure_days: 0,
      customer_count: 0,
      contained: true,
    });
    const critical = recallRiskScore({
      severity: 'critical',
      affected_quantity: 100000,
      exposure_days: 90,
      customer_count: 1000,
      contained: false,
    });
    expect(low.band).toBe('low');
    expect(low.score).toBeGreaterThan(0);
    expect(critical.score).toBe(100);
    expect(critical.band).toBe('critical');
    expect(critical.breakdown.severity).toBe(30);
    expect(critical.breakdown.containment).toBe(10);

    const contained = recallRiskScore({
      severity: 'critical',
      affected_quantity: 100000,
      exposure_days: 90,
      customer_count: 1000,
      contained: true,
    });
    expect(contained.score).toBe(90);
    expect(contained.band).toBe('critical');

    const moderate = recallRiskScore({
      severity: 'medium',
      affected_quantity: 100,
      exposure_days: 10,
      customer_count: 10,
      contained: false,
    });
    expect(moderate.score).toBeGreaterThanOrEqual(35);
    expect(['moderate', 'high']).toContain(moderate.band);
  });

  it('grades mock drills from A through D', () => {
    expect(drillScore(60, 45, 100, 0).grade).toBe('A');
    expect(drillScore(60, 60, 20, 1).grade).toBe('B');
    expect(drillScore(60, 75, 5, 3).grade).toBe('C');
    expect(drillScore(60, 600, 0, 10).grade).toBe('D');
    expect(drillScore(60, 45, 100, 0).score).toBe(100);
    expect(drillScore(60, 120, 0, 10).score).toBe(0);
  });

  it('rounds values to two decimals and tolerates junk', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2('2.345')).toBe(2.35);
    expect(round2('nope')).toBe(0);
  });
});
