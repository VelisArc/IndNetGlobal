import { RiskRadarMathUtil } from './risk-radar-math.util';
import { RiskSeverityBand, RiskTrendDirection } from './entities/risk.entity';
import { IndicatorDirection } from './entities/risk-indicator.entity';

describe('RiskRadarMathUtil', () => {
  let math: RiskRadarMathUtil;

  beforeEach(() => {
    math = new RiskRadarMathUtil();
  });

  describe('normaliseReading', () => {
    it('scales higher-is-worse indicators between best and worst', () => {
      expect(math.normaliseReading(10, IndicatorDirection.HIGHER_IS_WORSE, { best: 10, worst: 20, weight: 1 })).toBe(0);
      expect(math.normaliseReading(15, IndicatorDirection.HIGHER_IS_WORSE, { best: 10, worst: 20, weight: 1 })).toBe(50);
      expect(math.normaliseReading(20, IndicatorDirection.HIGHER_IS_WORSE, { best: 10, worst: 20, weight: 1 })).toBe(100);
    });

    it('inverts lower-is-worse indicators', () => {
      expect(math.normaliseReading(0.9, IndicatorDirection.LOWER_IS_WORSE, { best: 0.9, worst: 0.5, weight: 1 })).toBe(0);
      expect(math.normaliseReading(0.7, IndicatorDirection.LOWER_IS_WORSE, { best: 0.9, worst: 0.5, weight: 1 })).toBe(50);
      expect(math.normaliseReading(0.5, IndicatorDirection.LOWER_IS_WORSE, { best: 0.9, worst: 0.5, weight: 1 })).toBe(100);
    });

    it('scores in-band values as zero for target ranges', () => {
      expect(math.normaliseReading(50, IndicatorDirection.TARGET_RANGE, { targetLow: 40, targetHigh: 60, weight: 1 })).toBe(0);
      expect(math.normaliseReading(35, IndicatorDirection.TARGET_RANGE, { targetLow: 40, targetHigh: 60, weight: 1 })).toBeGreaterThan(0);
      expect(math.normaliseReading(75, IndicatorDirection.TARGET_RANGE, { targetLow: 40, targetHigh: 60, weight: 1 })).toBeGreaterThan(0);
    });

    it('clamps out-of-range readings to the 0-100 envelope', () => {
      expect(math.normaliseReading(-50, IndicatorDirection.HIGHER_IS_WORSE, { best: 0, worst: 10, weight: 1 })).toBe(0);
      expect(math.normaliseReading(999, IndicatorDirection.HIGHER_IS_WORSE, { best: 0, worst: 10, weight: 1 })).toBe(100);
    });

    it('passes through values when no thresholds are defined', () => {
      expect(math.normaliseReading(42, IndicatorDirection.HIGHER_IS_WORSE, { weight: 1 })).toBe(42);
      expect(math.normaliseReading(42, IndicatorDirection.LOWER_IS_WORSE, { weight: 1 })).toBe(58);
    });
  });

  describe('computeComposite', () => {
    const mk = (code: string, score: number, weight = 1, breaching = false) => ({
      code,
      label: code,
      weight,
      score,
      contribution: score * weight,
      breaching,
    });

    it('returns the neutral score with no indicators', () => {
      const result = math.computeComposite([]);
      expect(result.composite).toBe(50);
      expect(result.topDriver).toBe('none');
    });

    it('computes a weighted mean', () => {
      const result = math.computeComposite([
        mk('a', 20, 1),
        mk('b', 60, 1),
      ]);
      expect(result.composite).toBe(40);
    });

    it('weights the aggregate by indicator weights', () => {
      const result = math.computeComposite([
        mk('a', 20, 3),
        mk('b', 60, 1),
      ]);
      // (20*3 + 60*1) / 4 = 30
      expect(result.composite).toBe(30);
    });

    it('blends toward neutral when only some indicators are breaching', () => {
      const result = math.computeComposite([
        mk('a', 90, 1, true),
        mk('b', 10, 1, false),
      ]);
      // breaching weight 1 of total 2 → 0.5*90 + 0.5*50 = 70
      expect(result.composite).toBe(70);
      expect(result.indicatorsBreaching).toEqual(['a']);
    });

    it('identifies the top driver by contribution', () => {
      const result = math.computeComposite([
        mk('small', 10, 1),
        mk('big', 80, 2),
      ]);
      expect(result.topDriver).toBe('big');
    });
  });

  describe('bandFor', () => {
    it('maps composites onto default bands', () => {
      expect(math.bandFor(90)).toBe(RiskSeverityBand.SEVERE);
      expect(math.bandFor(60)).toBe(RiskSeverityBand.HIGH);
      expect(math.bandFor(30)).toBe(RiskSeverityBand.ELEVATED);
      expect(math.bandFor(10)).toBe(RiskSeverityBand.LOW);
    });

    it('honours custom tolerances', () => {
      expect(math.bandFor(60, { acceptable: 10, escalation: 20, critical: 30 })).toBe(RiskSeverityBand.SEVERE);
    });
  });

  describe('earlyWarning', () => {
    it('classifies critical thresholds', () => {
      const w = math.earlyWarning(80, ['a'], 70);
      expect(w.level).toBe('critical');
    });

    it('classifies warnings below critical', () => {
      const w = math.earlyWarning(55, [], 70);
      expect(w.level).toBe('warning');
    });

    it('flags advisory for any breaching indicator', () => {
      const w = math.earlyWarning(20, ['a'], 70);
      expect(w.level).toBe('advisory');
    });

    it('reports watch when nothing breaches', () => {
      const w = math.earlyWarning(10, [], 70);
      expect(w.level).toBe('watch');
    });
  });

  describe('computeTrend', () => {
    const series = (days: number[]) =>
      days.map((v, i) => ({ value: v, recordedAt: new Date(Date.UTC(2026, 0, 1 + i)) }));

    it('reports stable for flat series', () => {
      const t = math.computeTrend(series([50, 50, 50, 50]));
      expect(t.direction).toBe(RiskTrendDirection.STABLE);
    });

    it('detects worsening trends', () => {
      const t = math.computeTrend(series([10, 25, 40, 55, 70]));
      expect(t.direction).toBe(RiskTrendDirection.WORSENING);
      expect(t.slope).toBeGreaterThan(0);
    });

    it('detects improving trends', () => {
      const t = math.computeTrend(series([70, 55, 40, 25, 10]));
      expect(t.direction).toBe(RiskTrendDirection.IMPROVING);
      expect(t.slope).toBeLessThan(0);
    });

    it('flags volatile series instead of a linear trend', () => {
      const t = math.computeTrend(series([10, 90, 10, 90, 10]));
      expect(t.direction).toBe(RiskTrendDirection.VOLATILE);
    });

    it('returns stable for fewer than three readings', () => {
      const t = math.computeTrend(series([10, 20]));
      expect(t.direction).toBe(RiskTrendDirection.STABLE);
    });
  });

  describe('readingStatistics', () => {
    it('computes descriptive statistics', () => {
      const stats = math.readingStatistics([
        { value: 10, normalised: 10, recordedAt: new Date() },
        { value: 20, normalised: 20, recordedAt: new Date() },
        { value: 30, normalised: 30, recordedAt: new Date() },
        { value: 40, normalised: 40, recordedAt: new Date() },
      ]);
      expect(stats.count).toBe(4);
      expect(stats.mean).toBe(25);
      expect(stats.min).toBe(10);
      expect(stats.max).toBe(40);
      expect(stats.p50).toBeGreaterThanOrEqual(20);
    });

    it('handles an empty history', () => {
      const stats = math.readingStatistics([]);
      expect(stats.count).toBe(0);
      expect(stats.mean).toBe(0);
    });
  });

  describe('expectedLoss', () => {
    it('multiplies probability by impact', () => {
      expect(math.expectedLoss(0.5, 1000, 1)).toBe(500);
    });

    it('damps by confidence', () => {
      expect(math.expectedLoss(0.5, 1000, 0.5)).toBe(250);
    });

    it('never returns negative losses', () => {
      expect(math.expectedLoss(0.5, -100, 1)).toBe(0);
    });
  });

  describe('portfolioExpectedLoss', () => {
    it('aggregates independent risks as sigma', () => {
      const el = math.portfolioExpectedLoss(
        [
          { expectedLoss: 0, probability: 0.5, impact: 100 },
          { expectedLoss: 0, probability: 0.5, impact: 100 },
        ],
        0,
      );
      expect(el).toBeGreaterThan(0);
    });

    it('grows with correlation', () => {
      const items = [
        { expectedLoss: 0, probability: 0.5, impact: 100 },
        { expectedLoss: 0, probability: 0.5, impact: 100 },
      ];
      const independent = math.portfolioExpectedLoss(items, 0);
      const correlated = math.portfolioExpectedLoss(items, 0.5);
      expect(correlated).toBeGreaterThanOrEqual(independent);
    });
  });

  describe('nextReviewDate', () => {
    it('reviews severe risks weekly', () => {
      const d = math.nextReviewDate(RiskSeverityBand.SEVERE, RiskTrendDirection.STABLE, new Date('2026-01-01'));
      expect(Math.round((d.getTime() - new Date('2026-01-01').getTime()) / 86_400_000)).toBe(7);
    });

    it('halves cadence for volatile high risks', () => {
      const stable = math.nextReviewDate(RiskSeverityBand.HIGH, RiskTrendDirection.STABLE, new Date('2026-01-01'));
      const volatile = math.nextReviewDate(RiskSeverityBand.HIGH, RiskTrendDirection.VOLATILE, new Date('2026-01-01'));
      expect(volatile.getTime()).toBeLessThan(stable.getTime());
    });

    it('uses 90 days for negligible risks', () => {
      const d = math.nextReviewDate(RiskSeverityBand.NEGLIGIBLE, RiskTrendDirection.STABLE, new Date('2026-01-01'));
      expect(Math.round((d.getTime() - new Date('2026-01-01').getTime()) / 86_400_000)).toBe(90);
    });
  });
});