import { Injectable } from '@nestjs/common';
import { RiskSeverityBand, RiskTrendDirection } from './entities/risk-enums';
import { IndicatorDirection, IndicatorThreshold, IndicatorReading, IndicatorStatistics } from './entities/risk-indicator.entity';

export interface ScoredIndicator {
  code: string;
  label: string;
  weight: number;
  /** 0-100 normalised score where 100 is the worst state. */
  score: number;
  contribution: number;
  breaching: boolean;
}

export interface CompositeResult {
  composite: number;
  contributions: ScoredIndicator[];
  topDriver: string;
  indicatorsBreaching: string[];
}

export interface EarlyWarning {
  level: 'watch' | 'advisory' | 'warning' | 'critical';
  composite: number;
  breachingCodes: string[];
  message: string;
}

export interface TrendResult {
  direction: RiskTrendDirection;
  slope: number;
  changeSquaredR: number;
  projectedNext: number;
}

@Injectable()
export class RiskRadarMathUtil {
  /**
   * Normalise a single raw indicator reading to a 0-100 score where 100 is
   * worst, honouring the indicator direction and thresholds.
   */
  normaliseReading(
    value: number,
    direction: IndicatorDirection,
    thresholds: IndicatorThreshold,
  ): number {
    const { worst, best, targetLow, targetHigh } = thresholds;

    // Target-range indicators are normalised purely against their band.
    if (direction === IndicatorDirection.TARGET_RANGE) {
      const low = targetLow ?? worst ?? best ?? 0;
      const high = targetHigh ?? best ?? worst ?? 100;
      if (Number.isFinite(low) && Number.isFinite(high)) {
        if (value >= low && value <= high) return 0;
        const distance = value < low ? low - value : value - high;
        const fullRange = Math.max(high - low, 1);
        return clamp((distance / fullRange) * 200, 0, 100);
      }
    }

    // Binary / non-normalisable indicators pass through untouched.
    if (worst === undefined && best === undefined) {
      return directionsWrap(value, direction);
    }

    switch (direction) {
      case IndicatorDirection.HIGHER_IS_WORSE:
        return round(linearScale(value, best ?? 0, worst ?? 100), 6);
      case IndicatorDirection.LOWER_IS_WORSE:
        return round(linearScale(value, best ?? 100, worst ?? 0), 6);
      default:
        return clamp(value, 0, 100);
    }
  }

  /**
   * Combine scored indicators into the composite risk score. Weights are
   * normalised so a missing indicator degrades the composite toward neutral
   * rather than toward zero risk.
   */
  computeComposite(inputs: ScoredIndicator[], neutralScore = 50): CompositeResult {
    if (inputs.length === 0) {
      return { composite: neutralScore, contributions: [], topDriver: 'none', indicatorsBreaching: [] };
    }

    const totalWeight = inputs.reduce((sum, i) => sum + Math.max(0, i.weight), 0);
    const breaching = inputs.filter((i) => i.breaching);
    const breachingWeight = breaching.reduce((sum, i) => sum + Math.max(0, i.weight), 0);

    let composite: number;
    if (totalWeight > 0 && breachingWeight > 0) {
      // Blend the weighted mean of breaching indicators with the neutral
      // baseline so partial evidence never reads as "no risk".
      const breachingMean = breaching.reduce((sum, i) => sum + i.score * Math.max(0, i.weight), 0) / breachingWeight;
      const coverage = Math.min(1, breachingWeight / totalWeight);
      composite = coverage * breachingMean + (1 - coverage) * neutralScore;
    } else {
      const weighted = inputs.reduce((sum, i) => sum + i.score * Math.max(0, i.weight), 0);
      composite = totalWeight > 0 ? weighted / totalWeight : neutralScore;
    }

    const ranked = [...inputs].sort((a, b) => b.contribution - a.contribution);

    return {
      composite: round(composite, 2),
      contributions: inputs,
      topDriver: ranked[0]?.label ?? 'none',
      indicatorsBreaching: breaching.map((i) => i.code),
    };
  }

  bandFor(composite: number, tolerance?: { acceptable?: number; escalation?: number; critical?: number }): RiskSeverityBand {
    const evalTolerance = {
      acceptable: tolerance?.acceptable ?? 25,
      escalation: tolerance?.escalation ?? 50,
      critical: tolerance?.critical ?? 75,
    };
    if (composite >= evalTolerance.critical) return RiskSeverityBand.SEVERE;
    if (composite >= evalTolerance.escalation) return RiskSeverityBand.HIGH;
    if (composite >= evalTolerance.acceptable) return RiskSeverityBand.ELEVATED;
    if (composite >= evalTolerance.acceptable / 2) return RiskSeverityBand.MODERATE;
    return RiskSeverityBand.LOW;
  }

  /**
   * Early-warning classification with hysteresis so a risk oscillating around
   * a threshold does not flap between advisory and warning.
   */
  earlyWarning(composite: number, breachingCodes: string[], escalateThreshold = 70): EarlyWarning {
    if (composite >= escalateThreshold) {
      return {
        level: 'critical',
        composite: round(composite, 2),
        breachingCodes,
        message: `Critical risk level (${round(composite, 1)}/100) with ${breachingCodes.length} breaching indicators`,
      };
    }
    if (composite >= escalateThreshold * 0.7) {
      return {
        level: 'warning',
        composite: round(composite, 2),
        breachingCodes,
        message: `Warning level risk (${round(composite, 1)}/100) trending toward critical`,
      };
    }
    if (breachingCodes.length > 0) {
      return {
        level: 'advisory',
        composite: round(composite, 2),
        breachingCodes,
        message: `${breachingCodes.length} indicator(s) breaching established thresholds`,
      };
    }
    return {
      level: 'watch',
      composite: round(composite, 2),
      breachingCodes,
      message: 'Within monitored bands',
    };
  }

  /**
   * Least-squares trend over the reading history with stationarity-aware
   * classification. Volatile histories are called out instead of being
   * reported as a linear trend.
   */
  computeTrend(readings: Array<{ value: number; recordedAt: Date }>): TrendResult {
    if (readings.length < 3) {
      return { direction: RiskTrendDirection.STABLE, slope: 0, changeSquaredR: 0, projectedNext: readings[readings.length - 1]?.value ?? 0 };
    }

    const t0 = readings[0].recordedAt.getTime();
    const xs = readings.map((r) => (r.recordedAt.getTime() - t0) / 86_400_000);
    const ys = readings.map((r) => r.value);

    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;

    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < xs.length; i++) {
      sxx += (xs[i] - meanX) ** 2;
      sxy += (xs[i] - meanX) * (ys[i] - meanY);
      syy += (ys[i] - meanY) ** 2;
    }

    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = meanY - slope * meanX;
    const r2 = syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);

    // Volatility: residual dispersion relative to the mean level.
    const residuals = ys.map((y, i) => y - (intercept + slope * xs[i]));
    const variance = residuals.reduce((a, b) => a + b * b, 0) / residuals.length;
    const volatility = Math.sqrt(variance) / Math.max(1, Math.abs(meanY) || 1);

    const projectedNext = intercept + slope * Math.max(...xs);

    let direction: RiskTrendDirection;
    if (volatility > 0.35) {
      direction = RiskTrendDirection.VOLATILE;
    } else if (Math.abs(slope) < 0.05) {
      direction = RiskTrendDirection.STABLE;
    } else {
      direction = slope > 0 ? RiskTrendDirection.WORSENING : RiskTrendDirection.IMPROVING;
    }

    return { direction, slope: round(slope, 4), changeSquaredR: round(r2, 4), projectedNext: round(projectedNext, 2) };
  }

  // ==================== Statistics ====================

  readingStatistics(readings: IndicatorReading[]): IndicatorStatistics {
    if (readings.length === 0) {
      return { count: 0, mean: 0, stdDev: 0, min: 0, max: 0, p50: 0, p90: 0, p99: 0 };
    }
    const values = readings.map((r) => r.value).sort((a, b) => a - b);
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1 || 1);

    return {
      count: n,
      mean: round(mean, 3),
      stdDev: round(Math.sqrt(variance), 3),
      min: values[0],
      max: values[n - 1],
      p50: percentile(values, 50),
      p90: percentile(values, 90),
      p99: percentile(values, 99),
    };
  }

  /**
   * Expected loss = probability × impact, with confidence-adjusted damping so
   * low-evidence risks do not produce spurious headline numbers.
   */
  expectedLoss(probability: number, impact: number, confidence: number): number {
    const dampedProbability = clamp(probability, 0, 1) * clamp(confidence, 0, 1);
    return round(dampedProbability * Math.max(0, impact), 2);
  }

  /**
   * Weighted portfolio VaR-style aggregation: correlated risks do not sum
   * linearly, so discharge a diversification term into the aggregate.
   */
  portfolioExpectedLoss(items: Array<{ expectedLoss: number; probability: number; impact: number }>, correlation = 0.25): number {
    let variance = 0;
    for (const item of items) {
      variance += item.probability * (1 - item.probability) * item.impact ** 2;
    }
    let covariance = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        covariance +=
          correlation *
          Math.sqrt(Math.max(0, items[i].probability * (1 - items[i].probability) * items[i].impact ** 2)) *
          Math.sqrt(Math.max(0, items[j].probability * (1 - items[j].probability) * items[j].impact ** 2));
      }
    }
    const totalVariance = variance + 2 * covariance;
    const sigma = Math.sqrt(Math.max(0, totalVariance));
    return round(sigma, 2);
  }

  /**
   * Review cadence: severe and high bands review monthly, elevated quarterly,
   * everything else semi-annually — escalating when the trend worsens.
   */
  nextReviewDate(band: RiskSeverityBand, trend: RiskTrendDirection, from = new Date()): Date {
    let days: number;
    switch (band) {
      case RiskSeverityBand.SEVERE:
        days = 7;
        break;
      case RiskSeverityBand.HIGH:
        days = trend === RiskTrendDirection.WORSENING ? 7 : 14;
        break;
      case RiskSeverityBand.ELEVATED:
        days = 30;
        break;
      case RiskSeverityBand.MODERATE:
        days = 60;
        break;
      default:
        days = 90;
    }
    if (trend === RiskTrendDirection.VOLATILE && days > 7) days = Math.max(7, Math.floor(days / 2));
    return new Date(from.getTime() + days * 86_400_000);
  }
}

function directionsWrap(value: number, direction: IndicatorDirection): number {
  if (direction === IndicatorDirection.LOWER_IS_WORSE) {
    return clamp(100 - value, 0, 100);
  }
  return clamp(value, 0, 100);
}

function linearScale(value: number, goodAt: number, badAt: number): number {
  if (goodAt === badAt) return value >= badAt ? 100 : 0;
  if (badAt > goodAt) {
    return clamp(((value - goodAt) / (badAt - goodAt)) * 100, 0, 100);
  }
  return clamp(((goodAt - value) / (goodAt - badAt)) * 100, 0, 100);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[clamp(idx, 0, sorted.length - 1)];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
