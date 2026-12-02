import {
  adjustedScore,
  bandAtLeast,
  coveragePercent,
  isOverdue,
  riskBand,
  riskCounts,
  weightedScore,
} from './ethical-sourcing-math.util';

describe('ethical sourcing maths', () => {
  describe('weightedScore', () => {
    it('returns zero for an empty or invalid assessment', () => {
      expect(weightedScore([])).toBe(0);
      expect(weightedScore([] as never)).toBe(0);
    });

    it('normalises weights that do not sum to one', () => {
      expect(
        weightedScore([
          { category: 'labor', score: 100, weight: 3 },
          { category: 'environment', score: 0, weight: 1 },
        ]),
      ).toBe(75);
    });

    it('clamps out-of-range scores without mutating the input', () => {
      const dimensions = [
        { category: 'labor' as const, score: 140, weight: 1 },
        { category: 'other' as const, score: -20, weight: 1 },
      ];
      expect(weightedScore(dimensions)).toBe(50);
      expect(dimensions[0].score).toBe(140);
    });

    it('ignores zero and negative weights', () => {
      expect(
        weightedScore([
          { category: 'labor', score: 100, weight: 0 },
          { category: 'other', score: 40, weight: 2 },
        ]),
      ).toBe(40);
    });
  });

  describe('riskBand', () => {
    it('maps every boundary to the conservative band', () => {
      expect(riskBand(100)).toBe('low');
      expect(riskBand(80)).toBe('low');
      expect(riskBand(79.99)).toBe('moderate');
      expect(riskBand(65)).toBe('moderate');
      expect(riskBand(50)).toBe('elevated');
      expect(riskBand(35)).toBe('high');
      expect(riskBand(34.99)).toBe('critical');
      expect(riskBand(Number.NaN)).toBe('critical');
    });

    it('compares severity with bandAtLeast', () => {
      expect(bandAtLeast('critical', 'moderate')).toBe(true);
      expect(bandAtLeast('low', 'moderate')).toBe(false);
      expect(bandAtLeast('high', 'high')).toBe(true);
    });

    it('counts every band including zeros', () => {
      expect(riskCounts(['low', 'low', 'high'])).toEqual({
        low: 2,
        moderate: 0,
        elevated: 0,
        high: 1,
        critical: 0,
      });
    });
  });

  describe('adjustedScore', () => {
    it('deducts penalties only for still-open findings', () => {
      const findings = [
        { severity: 'critical' as const, status: 'open' },
        { severity: 'major' as const, status: 'corrective_action' },
        { severity: 'critical' as const, status: 'closed' },
        { severity: 'major' as const, status: 'waived' },
      ];
      expect(adjustedScore(90, findings)).toBe(55);
    });

    it('never returns a negative score', () => {
      expect(
        adjustedScore(10, [
          { severity: 'critical', status: 'open' },
          { severity: 'critical', status: 'open' },
        ]),
      ).toBe(0);
    });
  });

  describe('isOverdue', () => {
    const now = new Date('2026-11-30T10:00:00.000Z');

    it('treats a due date as overdue only after its UTC day ends', () => {
      expect(isOverdue('2026-11-29', now)).toBe(true);
      expect(isOverdue('2026-11-30', now)).toBe(false);
    });

    it('ignores missing and malformed dates', () => {
      expect(isOverdue(null, now)).toBe(false);
      expect(isOverdue('not-a-date', now)).toBe(false);
    });
  });

  describe('coveragePercent', () => {
    it('returns zero with no suppliers and clamps to 100', () => {
      expect(coveragePercent(5, 0)).toBe(0);
      expect(coveragePercent(12, 10)).toBe(100);
      expect(coveragePercent(1, 4)).toBe(25);
    });
  });
});
