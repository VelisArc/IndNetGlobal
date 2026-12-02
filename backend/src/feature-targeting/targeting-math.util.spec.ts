import {
  clampRollout,
  matchCondition,
  matchRule,
  rolloutBucket,
} from './targeting-math.util';

describe('targeting-math.util', () => {
  describe('rolloutBucket', () => {
    it('returns a value in [0, 100)', () => {
      for (let i = 0; i < 100; i++) {
        const b = rolloutBucket(`user-${i}`, 'flag-x');
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(100);
      }
    });

    it('is deterministic and sticky per user+flag', () => {
      const a = rolloutBucket('user-1', 'flag-a');
      expect(rolloutBucket('user-1', 'flag-a')).toBe(a);
      expect(rolloutBucket('user-2', 'flag-a')).not.toBe(a);
      expect(rolloutBucket('user-1', 'flag-b')).not.toBe(a);
    });
  });

  describe('clampRollout', () => {
    it('clamps to [0, 100]', () => {
      expect(clampRollout(-5)).toBe(0);
      expect(clampRollout(0)).toBe(0);
      expect(clampRollout(50)).toBe(50);
      expect(clampRollout(100)).toBe(100);
      expect(clampRollout(150)).toBe(100);
    });
  });

  describe('matchCondition', () => {
    const ctx = { role: 'admin', tier: 3, region: 'IN', tags: ['a', 'b'], score: 85 };

    it('eq', () => {
      expect(matchCondition({ attribute: 'role', operator: 'eq', value: 'admin' }, ctx)).toBe(true);
      expect(matchCondition({ attribute: 'role', operator: 'eq', value: 'user' }, ctx)).toBe(false);
    });

    it('in', () => {
      expect(matchCondition({ attribute: 'region', operator: 'in', value: ['IN', 'US'] }, ctx)).toBe(true);
      expect(matchCondition({ attribute: 'region', operator: 'in', value: ['UK'] }, ctx)).toBe(false);
    });

    it('contains', () => {
      expect(matchCondition({ attribute: 'tags', operator: 'contains', value: 'a' }, ctx)).toBe(true);
      expect(matchCondition({ attribute: 'tags', operator: 'contains', value: 'z' }, ctx)).toBe(false);
      expect(matchCondition({ attribute: 'region', operator: 'contains', value: 'N' }, ctx)).toBe(true);
    });

    it('gt / lt / gte / lte', () => {
      expect(matchCondition({ attribute: 'tier', operator: 'gt', value: 2 }, ctx)).toBe(true);
      expect(matchCondition({ attribute: 'tier', operator: 'lt', value: 3 }, ctx)).toBe(false);
      expect(matchCondition({ attribute: 'tier', operator: 'gte', value: 3 }, ctx)).toBe(true);
      expect(matchCondition({ attribute: 'tier', operator: 'lte', value: 2 }, ctx)).toBe(false);
    });
  });

  describe('matchRule', () => {
    it('requires all conditions to match', () => {
      const ctx = { role: 'admin', tier: 3 };
      expect(matchRule([{ attribute: 'role', operator: 'eq', value: 'admin' }, { attribute: 'tier', operator: 'gte', value: 3 }], ctx)).toBe(true);
      expect(matchRule([{ attribute: 'role', operator: 'eq', value: 'admin' }, { attribute: 'tier', operator: 'lt', value: 3 }], ctx)).toBe(false);
    });

    it('empty condition list matches everything', () => {
      expect(matchRule([], {})).toBe(true);
    });
  });
});
