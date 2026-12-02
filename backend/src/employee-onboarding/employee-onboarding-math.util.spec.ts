import {
  taskCompletion,
  timeToProductivity,
  clearanceRate,
  onboardingVelocity,
} from './employee-onboarding-math.util';

describe('employee onboarding math', () => {
  describe('taskCompletion', () => {
    it('computes completion pct', () => {
      const r = taskCompletion({ totalTasks: 10, completedTasks: 7 });
      expect(r.completionPct).toBe(70);
      expect(r.pending).toBe(3);
    });
    it('handles zero total', () => {
      const r = taskCompletion({ totalTasks: 0, completedTasks: 0 });
      expect(r.completionPct).toBe(0);
    });
  });

  describe('timeToProductivity', () => {
    it('computes days to productivity', () => {
      const r = timeToProductivity({ startDate: '2026-01-01', productiveDate: '2026-01-11' });
      expect(r.daysToProductivity).toBe(10);
      expect(r.productive).toBe(true);
    });
  });

  describe('clearanceRate', () => {
    it('computes clearance pct', () => {
      const r = clearanceRate({ totalClearanceItems: 8, clearedItems: 6, waivedItems: 1 });
      expect(r.clearancePct).toBe(87.5);
      expect(r.remaining).toBe(1);
    });
  });

  describe('onboardingVelocity', () => {
    it('computes completion rate', () => {
      const r = onboardingVelocity({ instancesStarted: 20, instancesCompleted: 15, avgDaysToComplete: 22 });
      expect(r.completionRate).toBe(75);
      expect(r.avgDaysToComplete).toBe(22);
    });
  });
});
