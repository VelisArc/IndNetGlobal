export class StatisticalUtils {
  static mean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  static median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  static stdDev(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = this.mean(values);
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (values.length - 1);
    return Math.sqrt(variance);
  }

  static variance(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = this.mean(values);
    return values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (values.length - 1);
  }

  static zScore(value: number, mean: number, stdDev: number): number {
    return stdDev > 0 ? (value - mean) / stdDev : 0;
  }

  static percentile(values: number[], p: number): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil(p / 100 * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  static iqr(values: number[]): { q1: number; q3: number; iqr: number } {
    if (values.length < 4) return { q1: 0, q3: 0, iqr: 0 };
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = this.percentile(sorted, 25);
    const q3 = this.percentile(sorted, 75);
    return { q1, q3, iqr: q3 - q1 };
  }

  static outlierBounds(values: number[], multiplier = 1.5): { lower: number; upper: number } {
    const { q1, q3, iqr } = this.iqr(values);
    return {
      lower: q1 - multiplier * iqr,
      upper: q3 + multiplier * iqr,
    };
  }

  static correlation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;

    const sumX = x.slice(0, n).reduce((a, b) => a + b, 0);
    const sumY = y.slice(0, n).reduce((a, b) => a + b, 0);
    const sumXY = x.slice(0, n).reduce((a, b, i) => a + b * y[i], 0);
    const sumX2 = x.slice(0, n).reduce((a, b) => a + b * b, 0);
    const sumY2 = y.slice(0, n).reduce((a, b) => a + b * b, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator !== 0 ? numerator / denominator : 0;
  }

  static covariance(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;

    const meanX = this.mean(x.slice(0, n));
    const meanY = this.mean(y.slice(0, n));

    return x.slice(0, n).reduce((a, b, i) => a + (b - meanX) * (y[i] - meanY), 0) / (n - 1);
  }

  static linearRegression(x: number[], y: number[]): { slope: number; intercept: number; r2: number } {
    const n = Math.min(x.length, y.length);
    if (n < 2) return { slope: 0, intercept: 0, r2: 0 };

    const sumX = x.slice(0, n).reduce((a, b) => a + b, 0);
    const sumY = y.slice(0, n).reduce((a, b) => a + b, 0);
    const sumXY = x.slice(0, n).reduce((a, b, i) => a + b * y[i], 0);
    const sumX2 = x.slice(0, n).reduce((a, b) => a + b * b, 0);
    const sumY2 = y.slice(0, n).reduce((a, b) => a + b * b, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const r = this.correlation(x, y);
    const r2 = r * r;

    return { slope, intercept, r2 };
  }

  static exponentialSmoothing(values: number[], alpha: number): number[] {
    if (values.length === 0) return [];
    const result = [values[0]];
    for (let i = 1; i < values.length; i++) {
      result.push(alpha * values[i] + (1 - alpha) * result[i - 1]);
    }
    return result;
  }

  static movingAverage(values: number[], window: number): number[] {
    const result: number[] = [];
    for (let i = 0; i < values.length; i++) {
      const start = Math.max(0, i - window + 1);
      const slice = values.slice(start, i + 1);
      result.push(this.mean(slice));
    }
    return result;
  }

  static detectTrend(values: number[]): { direction: 'up' | 'down' | 'stable'; magnitude: number; confidence: number } {
    if (values.length < 3) return { direction: 'stable', magnitude: 0, confidence: 0 };

    const { slope, r2 } = this.linearRegression(
      values.map((_, i) => i),
      values,
    );

    const direction = slope > 0.01 ? 'up' : slope < -0.01 ? 'down' : 'stable';
    const magnitude = Math.abs(slope);
    const confidence = Math.min(r2 * 100, 100);

    return { direction, magnitude, confidence };
  }

  static seasonalDecompose(values: number[], period: number): { trend: number[]; seasonal: number[]; residual: number[] } {
    if (values.length < period * 2) {
      return { trend: values, seasonal: new Array(values.length).fill(0), residual: new Array(values.length).fill(0) };
    }

    const trend = this.movingAverage(values, period);
    const detrended = values.map((v, i) => v - trend[i]);

    const seasonalIndices: number[] = new Array(period).fill(0);
    const seasonalCounts: number[] = new Array(period).fill(0);

    for (let i = 0; i < detrended.length; i++) {
      const idx = i % period;
      seasonalIndices[idx] += detrended[i];
      seasonalCounts[idx]++;
    }

    for (let i = 0; i < period; i++) {
      seasonalIndices[i] = seasonalCounts[i] > 0 ? seasonalIndices[i] / seasonalCounts[i] : 0;
    }

    const seasonal = detrended.map((_, i) => seasonalIndices[i % period]);
    const residual = detrended.map((v, i) => v - seasonal[i]);

    return { trend, seasonal, residual };
  }

  static grangerCausality(x: number[], y: number[], maxLag: number): { lag: number; fStatistic: number; pValue: number }[] {
    const results: { lag: number; fStatistic: number; pValue: number }[] = [];

    for (let lag = 1; lag <= maxLag; lag++) {
      if (x.length <= lag + 2) break;

      const yLagged = y.slice(lag);
      const xLagged = x.slice(0, -lag);
      const yCurrent = y.slice(lag);

      const { slope: slopeRestricted } = this.linearRegression(
        yLagged.map((_, i) => i),
        yLagged,
      );

      const { slope: slopeUnrestricted } = this.linearRegression(
        xLagged,
        yCurrent,
      );

      const rssRestricted = yLagged.reduce((sum, v, i) => sum + Math.pow(v - (slopeRestricted * i), 2), 0);
      const rssUnrestricted = yCurrent.reduce((sum, v, i) => sum + Math.pow(v - (slopeUnrestricted * xLagged[i]), 2), 0);

      const fStat = ((rssRestricted - rssUnrestricted) / 1) / (rssUnrestricted / (yCurrent.length - 2));
      const pValue = 1 - this.gammaCDF(fStat / 2, yCurrent.length / 2);

      results.push({ lag, fStatistic: fStat, pValue: Math.max(0, pValue) });
    }

    return results;
  }

  private static gammaCDF(x: number, k: number): number {
    if (x <= 0) return 0;
    let sum = 0;
    let term = 1;
    for (let i = 1; i <= 100; i++) {
      term *= x / i;
      sum += term;
      if (term < 1e-10) break;
    }
    return 1 - Math.exp(-x) * sum;
  }

  static monteCarloSimulation(
    model: (params: Record<string, number>) => number,
    paramDistributions: Record<string, { type: 'normal' | 'uniform' | 'triangular'; params: number[] }>,
    iterations: number,
  ): number[] {
    const results: number[] = [];

    for (let i = 0; i < iterations; i++) {
      const params: Record<string, number> = {};
      for (const [name, dist] of Object.entries(paramDistributions)) {
        params[name] = this.sampleDistribution(dist.type, dist.params);
      }
      results.push(model(params));
    }

    return results;
  }

  private static sampleDistribution(type: string, params: number[]): number {
    const random = Math.random;

    switch (type) {
      case 'normal': {
        const [mean = 0, std = 1] = params;
        const u1 = random();
        const u2 = random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        return mean + z * std;
      }
      case 'uniform': {
        const [min = 0, max = 1] = params;
        return min + random() * (max - min);
      }
      case 'triangular': {
        const [min = 0, max = 1, mode = (min + max) / 2] = params;
        const u = random();
        const c = (mode - min) / (max - min);
        if (u < c) {
          return min + Math.sqrt(u * (max - min) * (mode - min));
        } else {
          return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
        }
      }
      default:
        return 0;
    }
  }
}