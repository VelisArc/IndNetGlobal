import {
  abcClassify,
  cycleCountSample,
  putawayScore,
  round2,
  sequencePickPath,
  slottingScore,
  varianceStatus,
  waveFeasibility,
} from './wms-math.util';

const location = (overrides: Record<string, any> = {}) => ({
  id: 'loc-1',
  code: 'A-01-01-1',
  zone: 'A',
  aisle: '1',
  bay: '1',
  level: '1',
  max_weight_kg: 100,
  max_volume_m3: 10,
  current_units: 0,
  status: 'active',
  ...overrides,
});

const rule = {
  category: 'electronics',
  velocity_class: 'fast' as const,
  preferred_zone: 'A',
  max_weight_kg: 100,
  max_volume_m3: 10,
};

describe('wms-math.util', () => {
  describe('round2', () => {
    it('rounds halves consistently and rejects non-finite values', () => {
      expect(round2(1.005)).toBe(1.01);
      expect(round2(2.344)).toBe(2.34);
      expect(round2(Number.NaN)).toBe(0);
    });
  });

  describe('slottingScore', () => {
    it('rewards fast movers in the preferred zone close to the pack line', () => {
      const near = slottingScore(location(), rule, { weight_kg: 5, volume_m3: 1, category: 'electronics', daily_velocity: 20 });
      const far = slottingScore(
        location({ id: 'loc-2', code: 'B-09-09-1', zone: 'B', aisle: '9', bay: '9' }),
        rule,
        { weight_kg: 5, volume_m3: 1, category: 'electronics', daily_velocity: 20 },
      );
      expect(near.eligible).toBe(true);
      expect(near.score).toBeGreaterThan(far.score);
    });

    it('disqualifies blocked locations and overweight items', () => {
      expect(slottingScore(location({ status: 'blocked' }), rule, { weight_kg: 1, volume_m3: 1, category: 'electronics', daily_velocity: 1 }).eligible).toBe(false);
      const heavy = slottingScore(location(), rule, { weight_kg: 500, volume_m3: 1, category: 'electronics', daily_velocity: 1 });
      expect(heavy.eligible).toBe(false);
      expect(heavy.reasons.join(' ')).toContain('weight');
    });
  });

  describe('sequencePickPath', () => {
    it('alternates aisle direction while visiting every aisle exactly once', () => {
      const result = sequencePickPath([
        { id: 'a2b3', aisle: '2', bay: '3', level: '1' },
        { id: 'a1b3', aisle: '1', bay: '3', level: '1' },
        { id: 'a2b1', aisle: '2', bay: '1', level: '1' },
        { id: 'a1b1', aisle: '1', bay: '1', level: '1' },
      ]);
      expect(result.map((row) => row.id)).toEqual(['a1b1', 'a1b3', 'a2b3', 'a2b1']);
      expect(result.map((row) => row.direction)).toEqual(['forward', 'forward', 'reverse', 'reverse']);
      expect(result.map((row) => row.sequence)).toEqual([1, 2, 3, 4]);
    });
  });

  describe('abcClassify', () => {
    it('assigns A/B/C using cumulative 80/15/5 usage', () => {
      const result = abcClassify([
        { sku: 'LOW', annual_usage: 5 },
        { sku: 'HIGH', annual_usage: 80 },
        { sku: 'MID', annual_usage: 15 },
      ]);
      expect(result.HIGH).toBe('A');
      expect(result.MID).toBe('B');
      expect(result.LOW).toBe('C');
    });
  });

  describe('cycleCountSample', () => {
    it('samples all fast, half of medium and a capped slice of slow locations', () => {
      const rows = [
        { id: 'f1', velocity_class: 'fast' as const },
        { id: 'f2', velocity_class: 'fast' as const },
        { id: 'm1', velocity_class: 'medium' as const },
        { id: 'm2', velocity_class: 'medium' as const },
        { id: 's1', velocity_class: 'slow' as const },
        { id: 's2', velocity_class: 'slow' as const },
      ];
      expect(cycleCountSample(rows, { medium: 1, slow: 1 })).toEqual(['f1', 'f2', 'm1', 's1']);
    });
  });

  describe('waveFeasibility', () => {
    it('detects an over-capacity wave and counts distinct aisles', () => {
      const result = waveFeasibility(
        [
          { aisle: '1', status: 'pending' },
          { aisle: '1', status: 'assigned' },
          { aisle: '2', status: 'pending' },
          { aisle: '4', status: 'picked' },
        ],
        1,
        5,
      );
      expect(result.open_lines).toBe(3);
      expect(result.aisle_count).toBe(2);
      expect(result.feasible).toBe(false);
      expect(result.estimated_minutes).toBeGreaterThan(result.capacity_minutes);
    });

    it('accepts a wave with enough picker minutes', () => {
      const result = waveFeasibility([{ aisle: '1', status: 'pending' }], 2, 60);
      expect(result.feasible).toBe(true);
    });
  });

  describe('putawayScore and varianceStatus', () => {
    it('scores a feasible putaway destination', () => {
      const result = putawayScore(location(), { weight_kg: 2, volume_m3: 1, category: 'electronics', daily_velocity: 12 });
      expect(result.eligible).toBe(true);
      expect(result.score).toBeGreaterThan(0);
    });

    it('classifies exact, tolerant and critical count differences', () => {
      expect(varianceStatus(100, 100)).toBe('match');
      expect(varianceStatus(100, 101)).toBe('variance');
      expect(varianceStatus(100, 130)).toBe('critical');
    });
  });
});
