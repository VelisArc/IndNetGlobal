import { Injectable } from '@nestjs/common';

export interface StatisticalResult {
  mean: number;
  median: number;
  stdDev: number;
  variance: number;
  min: number;
  max: number;
  percentiles: Record<number, number>;
  skewness: number;
  kurtosis: number;
  count: number;
}

export interface CorrelationResult {
  variable1: string;
  variable2: string;
  pearson: number;
  spearman: number;
  kendall: number;
  pValue: number;
  significant: boolean;
  n: number;
}

export interface RegressionResult {
  coefficients: Record<string, number>;
  intercept: number;
  rSquared: number;
  adjustedRSquared: number;
  standardError: number;
  fStatistic: number;
  pValue: number;
  residuals: number[];
  predictions: number[];
  confidenceIntervals: Record<string, [number, number]>;
}

export interface MonteCarloResult {
  mean: number;
  stdDev: number;
  percentiles: Record<number, number>;
  probabilityPositive: number;
  probabilityNegative: number;
  var95: number;
  var99: number;
  cvar95: number;
  cvar99: number;
  histogram: Array<{ bin: number; count: number; probability: number }>;
  convergence: boolean;
}

export interface SensitivityResult {
  variable: string;
  baseValue: number;
  sensitivity: number;
  elasticity: number;
  tornadoData: Array<{ scenario: string; value: number; impact: number }>;
}

export interface OptimizationResult {
  optimal: boolean;
  objectiveValue: number;
  variables: Record<string, number>;
  dualValues: Record<string, number>;
  reducedCosts: Record<string, number>;
  iterations: number;
  solveTimeMs: number;
  status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'time_limit' | 'iteration_limit';
}

export interface ParetoFrontierPoint {
  objectives: Record<string, number>;
  variables: Record<string, number>;
  dominated: boolean;
  rank: number;
}

@Injectable()
export class DecisionMathUtil {
  /**
   * Calculate comprehensive statistics for a dataset
   */
  calculateStatistics(values: number[]): StatisticalResult {
    if (!values || values.length === 0) {
      throw new Error('Cannot calculate statistics for empty array');
    }

    const sorted = [...values].sort((a, b) => a - b);
    const n = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);
    const mean = sum / n;

    // Median
    const median = n % 2 === 0
      ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2
      : sorted[Math.floor(n / 2)];

    // Variance and stdDev
    const variance = sorted.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (n - 1 || 1);
    const stdDev = Math.sqrt(variance);

    // Percentiles
    const percentiles: Record<number, number> = {};
    [1, 5, 10, 25, 50, 75, 90, 95, 99].forEach(p => {
      const idx = Math.ceil(p / 100 * n) - 1;
      percentiles[p] = sorted[Math.max(0, idx)];
    });

    // Skewness
    const skewness = n > 2
      ? (n / ((n - 1) * (n - 2))) * sorted.reduce((acc, val) => acc + Math.pow((val - mean) / stdDev, 3), 0)
      : 0;

    // Kurtosis
    const kurtosis = n > 3
      ? ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) *
        sorted.reduce((acc, val) => acc + Math.pow((val - mean) / stdDev, 4), 0) -
        (3 * Math.pow(n - 1, 2)) / ((n - 2) * (n - 3))
      : 0;

    return {
      mean,
      median,
      stdDev,
      variance,
      min: sorted[0],
      max: sorted[n - 1],
      percentiles,
      skewness,
      kurtosis,
      count: n,
    };
  }

  /**
   * Calculate correlation between two variables
   */
  calculateCorrelation(x: number[], y: number[]): CorrelationResult {
    if (x.length !== y.length || x.length < 3) {
      throw new Error('Arrays must have equal length >= 3');
    }

    const n = x.length;
    const xMean = x.reduce((a, b) => a + b, 0) / n;
    const yMean = y.reduce((a, b) => a + b, 0) / n;

    let numerator = 0;
    let xDenom = 0;
    let yDenom = 0;

    for (let i = 0; i < n; i++) {
      const xDiff = x[i] - xMean;
      const yDiff = y[i] - yMean;
      numerator += xDiff * yDiff;
      xDenom += xDiff * xDiff;
      yDenom += yDiff * yDiff;
    }

    const pearson = numerator / Math.sqrt(xDenom * yDenom);

    // Spearman (rank correlation)
    const xRanks = this.rankArray(x);
    const yRanks = this.rankArray(y);
    const spearman = this.pearsonFromRanks(xRanks, yRanks);

    // Kendall's tau
    let concordant = 0;
    let discordant = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const xDiff = x[i] - x[j];
        const yDiff = y[i] - y[j];
        if (xDiff * yDiff > 0) concordant++;
        else if (xDiff * yDiff < 0) discordant++;
      }
    }
    const kendall = (concordant - discordant) / (concordant + discordant || 1);

    // P-value approximation for Pearson
    const tStat = pearson * Math.sqrt((n - 2) / (1 - pearson * pearson));
    const pValue = 2 * (1 - this.studentTCDF(Math.abs(tStat), n - 2));

    return {
      variable1: 'x',
      variable2: 'y',
      pearson: this.clamp(pearson, -1, 1),
      spearman: this.clamp(spearman, -1, 1),
      kendall: this.clamp(kendall, -1, 1),
      pValue,
      significant: pValue < 0.05,
      n,
    };
  }

  /**
   * Simple linear regression
   */
  linearRegression(x: number[], y: number[]): RegressionResult {
    if (x.length !== y.length || x.length < 2) {
      throw new Error('Arrays must have equal length >= 2');
    }

    const n = x.length;
    const xMean = x.reduce((a, b) => a + b, 0) / n;
    const yMean = y.reduce((a, b) => a + b, 0) / n;

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
      numerator += (x[i] - xMean) * (y[i] - yMean);
      denominator += (x[i] - xMean) ** 2;
    }

    const slope = denominator !== 0 ? numerator / denominator : 0;
    const intercept = yMean - slope * xMean;

    const predictions = x.map(xi => slope * xi + intercept);
    const residuals = y.map((yi, i) => yi - predictions[i]);

    const ssRes = residuals.reduce((a, b) => a + b * b, 0);
    const ssTot = y.reduce((a, b) => a + (b - yMean) ** 2, 0);
    const rSquared = ssTot !== 0 ? 1 - ssRes / ssTot : 0;
    const adjustedRSquared = 1 - (1 - rSquared) * (n - 1) / (n - 2);

    const standardError = Math.sqrt(ssRes / (n - 2));
    const fStatistic = (rSquared / (1 - rSquared)) * (n - 2);

    return {
      coefficients: { x: slope },
      intercept,
      rSquared: Math.max(0, Math.min(1, rSquared)),
      adjustedRSquared: Math.max(0, Math.min(1, adjustedRSquared)),
      standardError,
      fStatistic,
      pValue: this.fDistributionCDF(fStatistic, 1, n - 2),
      residuals,
      predictions,
      confidenceIntervals: {
        slope: [
          slope - 1.96 * standardError / Math.sqrt(denominator),
          slope + 1.96 * standardError / Math.sqrt(denominator),
        ],
        intercept: [
          intercept - 1.96 * standardError * Math.sqrt(1 / n + xMean * xMean / denominator),
          intercept + 1.96 * standardError * Math.sqrt(1 / n + xMean * xMean / denominator),
        ],
      },
    };
  }

  /**
   * Monte Carlo simulation
   */
  monteCarloSimulation(
    generator: () => number,
    iterations: number = 10000,
    confidenceLevel: number = 0.95
  ): MonteCarloResult {
    const results: number[] = [];
    for (let i = 0; i < iterations; i++) {
      results.push(generator());
    }

    const stats = this.calculateStatistics(results);
    const sorted = [...results].sort((a, b) => a - b);

    const var95 = sorted[Math.floor(0.05 * iterations)];
    const var99 = sorted[Math.floor(0.01 * iterations)];
    const cvar95 = sorted.slice(0, Math.floor(0.05 * iterations)).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(0.05 * iterations));
    const cvar99 = sorted.slice(0, Math.floor(0.01 * iterations)).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(0.01 * iterations));

    // Histogram
    const bins = 50;
    const min = sorted[0];
    const max = sorted[iterations - 1];
    const binWidth = (max - min) / bins || 1;
    const histogram: Array<{ bin: number; count: number; probability: number }> = [];

    for (let i = 0; i < bins; i++) {
      const binStart = min + i * binWidth;
      const binEnd = binStart + binWidth;
      const count = sorted.filter(v => v >= binStart && v < binEnd).length;
      histogram.push({ bin: (binStart + binEnd) / 2, count, probability: count / iterations });
    }

    // Convergence check (Gelman-Rubin simplified)
    const halfPoint = Math.floor(iterations / 2);
    const firstHalf = this.calculateStatistics(results.slice(0, halfPoint));
    const secondHalf = this.calculateStatistics(results.slice(halfPoint));
    const converged = Math.abs(firstHalf.mean - secondHalf.mean) / stats.stdDev < 0.01;

    return {
      mean: stats.mean,
      stdDev: stats.stdDev,
      percentiles: stats.percentiles,
      probabilityPositive: results.filter(v => v > 0).length / iterations,
      probabilityNegative: results.filter(v => v < 0).length / iterations,
      var95,
      var99,
      cvar95,
      cvar99,
      histogram,
      convergence: converged,
    };
  }

  /**
   * Sensitivity analysis
   */
  sensitivityAnalysis(
    baseParams: Record<string, number>,
    evaluateFn: (params: Record<string, number>) => number,
    perturbations: Record<string, number> = {}
  ): SensitivityResult[] {
    const baseValue = evaluateFn(baseParams);
    const results: SensitivityResult[] = [];

    for (const [param, baseVal] of Object.entries(baseParams)) {
      const perturbation = perturbations[param] || Math.abs(baseVal) * 0.1 || 0.1;
      const upParams = { ...baseParams, [param]: baseVal + perturbation };
      const downParams = { ...baseParams, [param]: baseVal - perturbation };

      const upValue = evaluateFn(upParams);
      const downValue = evaluateFn(downParams);

      const sensitivity = (upValue - downValue) / (2 * perturbation);
      const elasticity = baseVal !== 0 ? (sensitivity * baseVal) / baseValue : 0;

      results.push({
        variable: param,
        baseValue: baseVal,
        sensitivity,
        elasticity,
        tornadoData: [
          { scenario: 'base', value: baseVal, impact: 0 },
          { scenario: 'up', value: baseVal + perturbation, impact: upValue - baseValue },
          { scenario: 'down', value: baseVal - perturbation, impact: downValue - baseValue },
        ],
      });
    }

    return results.sort((a, b) => Math.abs(b.sensitivity) - Math.abs(a.sensitivity));
  }

  /**
   * Multi-objective optimization - find Pareto frontier
   */
  findParetoFrontier(solutions: Array<{ objectives: Record<string, number>; variables: Record<string, number> }>): ParetoFrontierPoint[] {
    const points: ParetoFrontierPoint[] = solutions.map((s) => ({
      objectives: s.objectives,
      variables: s.variables,
      dominated: false,
      rank: 0,
    }));

    // Flag globally dominated points (any point that dominates them)
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < points.length; j++) {
        if (i === j) continue;
        if (this.dominates(points[j].objectives, points[i].objectives)) {
          points[i].dominated = true;
          break;
        }
      }
    }

    // Non-dominated sorting (all objectives are minimized)
    let currentRank = 1;
    let remainingIdx = points.map((_, i) => i);

    while (remainingIdx.length > 0) {
      // Find non-dominated points within the remaining set
      const nonDominated: number[] = [];
      for (const i of remainingIdx) {
        let isDominated = false;
        for (const j of remainingIdx) {
          if (i === j) continue;
          if (this.dominates(points[j].objectives, points[i].objectives)) {
            isDominated = true;
            break;
          }
        }
        if (!isDominated) nonDominated.push(i);
      }

      if (nonDominated.length === 0) {
        // Fallback: assign all remaining to the current rank
        for (const i of remainingIdx) points[i].rank = currentRank;
        break;
      }

      for (const i of nonDominated) {
        points[i].rank = currentRank;
      }

      remainingIdx = remainingIdx.filter(i => !nonDominated.includes(i));
      currentRank++;
    }

    return points.sort((a, b) => a.rank - b.rank);
  }

  /**
   * Check if obj1 dominates obj2 (for minimization)
   */
  private dominates(obj1: Record<string, number>, obj2: Record<string, number>): boolean {
    let betterInAtLeastOne = false;
    let strictlyBetter = false;
    for (const key of Object.keys(obj1)) {
      if (obj1[key] > obj2[key]) return false;
      if (obj1[key] < obj2[key]) {
        betterInAtLeastOne = true;
        strictlyBetter = true;
      }
    }
    return betterInAtLeastOne && strictlyBetter;
  }

  /**
   * Rank array for Spearman correlation
   */
  private rankArray(arr: number[]): number[] {
    const indexed = arr.map((v, i) => ({ value: v, index: i }));
    indexed.sort((a, b) => a.value - b.value);

    const ranks = new Array(arr.length);
    let rank = 1;
    for (let i = 0; i < indexed.length; i++) {
      if (i > 0 && indexed[i].value === indexed[i - 1].value) {
        ranks[indexed[i].index] = ranks[indexed[i - 1].index];
      } else {
        ranks[indexed[i].index] = rank;
      }
      rank++;
    }
    return ranks;
  }

  private pearsonFromRanks(xRanks: number[], yRanks: number[]): number {
    const n = xRanks.length;
    const xMean = (n + 1) / 2;
    const yMean = (n + 1) / 2;

    let numerator = 0;
    let xDenom = 0;
    let yDenom = 0;

    for (let i = 0; i < n; i++) {
      const xDiff = xRanks[i] - xMean;
      const yDiff = yRanks[i] - yMean;
      numerator += xDiff * yDiff;
      xDenom += xDiff * xDiff;
      yDenom += yDiff * yDiff;
    }

    return numerator / Math.sqrt(xDenom * yDenom);
  }

  /**
   * Student's t CDF approximation
   */
  private studentTCDF(t: number, df: number): number {
    if (df === 1) return 0.5 + Math.atan(t) / Math.PI;
    if (df === 2) return 0.5 + t / (2 * Math.sqrt(2 + t * t));
    
    const x = df / (df + t * t);
    const a = df / 2;
    const b = 0.5;
    return 1 - 0.5 * this.incompleteBeta(x, a, b);
  }

  /**
   * F-distribution CDF approximation
   */
  private fDistributionCDF(f: number, d1: number, d2: number): number {
    const x = d1 * f / (d1 * f + d2);
    return this.incompleteBeta(x, d1 / 2, d2 / 2);
  }

  /**
   * Incomplete beta function approximation
   */
  private incompleteBeta(x: number, a: number, b: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    
    const bt = Math.exp(this.logGamma(a + b) - this.logGamma(a) - this.logGamma(b) 
      + a * Math.log(x) + b * Math.log(1 - x));
    
    if (x < (a + 1) / (a + b + 2)) {
      return bt * this.betaContinuedFraction(x, a, b) / a;
    } else {
      return 1 - bt * this.betaContinuedFraction(1 - x, b, a) / b;
    }
  }

  private betaContinuedFraction(x: number, a: number, b: number): number {
    const MAX_ITER = 100;
    const EPS = 3.0e-7;
    const FPMIN = 1.0e-30;
    
    let m2 = 0;
    let aa = 0;
    let c = 1;
    let d = 1 - (a + b) * x / (a + 1);
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;

    for (let m = 1; m <= MAX_ITER; m++) {
      m2 = 2 * m;
      aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  private logGamma(x: number): number {
    const cof = [
      76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5
    ];
    let y = x;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j <= 5; j++) ser += cof[j] / ++y;
    return Math.log(2.5066282746310005 * ser / x) - tmp;
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Calculate weighted score from multiple criteria
   */
  calculateWeightedScore(scores: Record<string, number>, weights: Record<string, number>): number {
    let totalWeight = 0;
    let weightedSum = 0;
    for (const [key, score] of Object.entries(scores)) {
      const weight = weights[key] || 0;
      weightedSum += score * weight;
      totalWeight += weight;
    }
    return totalWeight > 0 ? weightedSum / totalWeight : 0;
  }

  /**
   * Normalize values to 0-1 range
   */
  normalize(values: number[], min?: number, max?: number): number[] {
    const actualMin = min ?? Math.min(...values);
    const actualMax = max ?? Math.max(...values);
    const range = actualMax - actualMin;
    if (range === 0) return values.map(() => 0.5);
    return values.map(v => (v - actualMin) / range);
  }

  /**
   * Z-score normalization
   */
  zScore(values: number[]): number[] {
    const stats = this.calculateStatistics(values);
    if (stats.stdDev === 0) return values.map(() => 0);
    return values.map(v => (v - stats.mean) / stats.stdDev);
  }

  /**
   * Exponential smoothing
   */
  exponentialSmoothing(values: number[], alpha: number): number[] {
    if (values.length === 0) return [];
    const result = [values[0]];
    for (let i = 1; i < values.length; i++) {
      result.push(alpha * values[i] + (1 - alpha) * result[i - 1]);
    }
    return result;
  }

  /**
   * Moving average
   */
  movingAverage(values: number[], window: number): number[] {
    const result: number[] = [];
    for (let i = 0; i < values.length; i++) {
      const start = Math.max(0, i - window + 1);
      const slice = values.slice(start, i + 1);
      result.push(slice.reduce((a, b) => a + b, 0) / slice.length);
    }
    return result;
  }

  /**
   * Calculate growth rate
   */
  growthRate(current: number, previous: number): number {
    if (previous === 0) return current > 0 ? 1 : 0;
    return (current - previous) / Math.abs(previous);
  }

  /**
   * Compound annual growth rate
   */
  cagr(startValue: number, endValue: number, years: number): number {
    if (startValue <= 0 || years <= 0) return 0;
    return Math.pow(endValue / startValue, 1 / years) - 1;
  }

  /**
   * Net present value
   */
  npv(cashFlows: number[], discountRate: number): number {
    return cashFlows.reduce((npv, cf, t) => npv + cf / Math.pow(1 + discountRate, t), 0);
  }

  /**
   * Internal rate of return (approximation)
   */
  irr(cashFlows: number[], guess: number = 0.1): number {
    let rate = guess;
    for (let i = 0; i < 100; i++) {
      const npv = this.npv(cashFlows, rate);
      const derivative = cashFlows.reduce((sum, cf, t) => sum - t * cf / Math.pow(1 + rate, t + 1), 0);
      if (Math.abs(derivative) < 1e-10) break;
      const newRate = rate - npv / derivative;
      if (Math.abs(newRate - rate) < 1e-6) return newRate;
      rate = newRate;
    }
    return rate;
  }
}