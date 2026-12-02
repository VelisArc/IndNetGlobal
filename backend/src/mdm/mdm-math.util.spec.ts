import {
  diceCoefficient,
  tokenize,
  recordSimilarity,
  computeCompleteness,
  rankSurvivorshipCandidates,
  pickSurvivingValue,
  buildMergeDiff,
} from './mdm-math.util';

describe('MDM math', () => {
  describe('diceCoefficient', () => {
    it('returns 100 for identical sets', () => {
      expect(diceCoefficient(['a', 'b'], ['a', 'b'])).toBe(100);
    });
    it('returns 0 for disjoint sets', () => {
      expect(diceCoefficient(['a', 'b'], ['c', 'd'])).toBe(0);
    });
    it('handles empty sets', () => {
      expect(diceCoefficient([], [])).toBe(100);
      expect(diceCoefficient([], ['a'])).toBe(0);
    });
    it('computes partial overlap correctly', () => {
      // 2*1/(2+2) = 0.5 -> 50
      expect(diceCoefficient(['a', 'b'], ['a', 'c'])).toBe(50);
    });
  });

  describe('tokenize', () => {
    it('lowercases and splits on non-alphanumeric', () => {
      expect(tokenize('Apple, Inc.')).toEqual(['apple', 'inc']);
    });
    it('returns empty for null/undefined', () => {
      expect(tokenize(null)).toEqual([]);
      expect(tokenize(undefined)).toEqual([]);
    });
  });

  describe('recordSimilarity', () => {
    it('scores identical records high', () => {
      const r = { name: 'Acme Corp', city: 'Mumbai' };
      const sim = recordSimilarity(r, r, ['name', 'city']);
      expect(sim.score).toBe(100);
      expect(sim.matchedAttributes).toContain('name');
    });
    it('scores disjoint records low', () => {
      const sim = recordSimilarity({ name: 'Acme' }, { name: 'Zylo' }, ['name']);
      expect(sim.score).toBeLessThan(70);
    });
  });

  describe('computeCompleteness', () => {
    it('returns 100 when all present', () => {
      const c = computeCompleteness({ name: 'a', city: 'b' }, ['name', 'city']);
      expect(c.score).toBe(100);
      expect(c.missing).toEqual([]);
    });
    it('penalizes missing attributes', () => {
      const c = computeCompleteness({ name: 'a' }, ['name', 'city', 'phone']);
      expect(c.score).toBe(33);
      expect(c.missing).toEqual(['city', 'phone']);
    });
  });

  describe('rankSurvivorshipCandidates', () => {
    it('ranks higher quality+completeness first', () => {
      const ranked = rankSurvivorshipCandidates([
        { id: 'a', quality_score: 50, completeness_score: 50, updated_at: new Date().toISOString() },
        { id: 'b', quality_score: 90, completeness_score: 90, updated_at: new Date().toISOString() },
      ]);
      expect(ranked[0].id).toBe('b');
      expect(ranked[0].rank).toBe(1);
      expect(ranked[1].rank).toBe(2);
    });
  });

  describe('pickSurvivingValue', () => {
    it('richest picks longest non-empty value', () => {
      const pick = pickSurvivingValue('richest', [
        { recordId: 'a', value: 'hi', updated_at: new Date().toISOString() },
        { recordId: 'b', value: 'hello world', updated_at: new Date().toISOString() },
      ]);
      expect(pick?.value).toBe('hello world');
    });
    it('newest picks latest updated_at', () => {
      const pick = pickSurvivingValue('newest', [
        { recordId: 'a', value: 'old', updated_at: new Date('2020-01-01').toISOString() },
        { recordId: 'b', value: 'new', updated_at: new Date('2024-01-01').toISOString() },
      ]);
      expect(pick?.value).toBe('new');
    });
    it('returns null for empty candidates', () => {
      expect(pickSurvivingValue('richest', [])).toBeNull();
    });
  });

  describe('buildMergeDiff', () => {
    it('marks changed attributes', () => {
      const diff = buildMergeDiff({ a: 1, b: 2 }, { a: 1, b: 3 });
      expect(diff.find((d) => d.attribute === 'b')?.changed).toBe(true);
      expect(diff.find((d) => d.attribute === 'a')?.changed).toBe(false);
    });
  });
});
