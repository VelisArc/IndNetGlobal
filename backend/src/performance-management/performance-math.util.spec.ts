import {
  weightedScore,
  goalAttainment,
  nineBox,
  ratingDistribution,
  competencyGap,
} from './performance-math.util';

describe('performance math', () => {
  describe('weightedScore', () => {
    it('computes weighted overall score', () => {
      const r = weightedScore({ goalScore: 4, competencyScore: 3, valuesScore: 5 });
      expect(r.normalizedScore).toBeCloseTo(4, 0);
    });
    it('normalizes weights to 100', () => {
      const r = weightedScore({ goalScore: 5, competencyScore: 0, valuesScore: 0, goalWeightPct: 100 });
      expect(r.normalizedScore).toBe(5);
    });
  });

  describe('goalAttainment', () => {
    it('computes attainment pct', () => {
      const r = goalAttainment({ targetValue: 100, currentValue: 75 });
      expect(r.attainmentPct).toBe(75);
      expect(r.achieved).toBe(false);
    });
    it('caps at 100', () => {
      const r = goalAttainment({ targetValue: 100, currentValue: 150 });
      expect(r.attainmentPct).toBe(100);
      expect(r.achieved).toBe(true);
    });
  });

  describe('nineBox', () => {
    it('places star performers', () => {
      const r = nineBox({ performanceScore: 4.5, potentialScore: 4.5 });
      expect(r.quadrant).toBe('high_high');
      expect(r.box).toBe('Star');
    });
    it('places watch list', () => {
      const r = nineBox({ performanceScore: 2, potentialScore: 2 });
      expect(r.quadrant).toBe('low_low');
    });
  });

  describe('ratingDistribution', () => {
    it('distributes ratings', () => {
      const r = ratingDistribution({ ratings: [3, 3, 4, 5] });
      expect(r.count).toBe(4);
      expect(r.distribution['3 - Meets Expectations']).toBe(50);
    });
  });

  describe('competencyGap', () => {
    it('computes gap', () => {
      const r = competencyGap({ requiredRating: 4, currentRating: 3 });
      expect(r.gap).toBe(1);
      expect(r.needsDevelopment).toBe(true);
    });
  });
});
