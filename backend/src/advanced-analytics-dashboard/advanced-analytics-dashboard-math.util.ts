/**
 * Advanced Analytics Dashboard Mathematical Utilities
 * Statistical analysis, forecasting, anomaly detection, and data transformation functions
 */

export interface TimeSeriesPoint {
  timestamp: number;
  value: number;
  metadata?: Record<string, any>;
}

export interface StatisticalSummary {
  count: number;
  mean: number;
  median: number;
  mode: number[];
  stdDev: number;
  variance: number;
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  kurtosis: number;
  percentiles: Record<number, number>;
}

export interface TrendAnalysis {
  direction: 'increasing' | 'decreasing' | 'stable';
  slope: number;
  intercept: number;
  rSquared: number;
  pValue: number;
  confidenceInterval: [number, number];
  forecast: Array<{ timestamp: number; value: number; lower: number; upper: number }>;
}

export interface AnomalyResult {
  index: number;
  timestamp: number;
  value: number;
  expectedValue: number;
  anomalyScore: number;
  isAnomaly: boolean;
  method: string;
}

export interface SeasonalDecomposition {
  trend: number[];
  seasonal: number[];
  residual: number[];
  period: number;
}

export interface CorrelationResult {
  coefficient: number;
  pValue: number;
  confidenceInterval: [number, number];
  method: 'pearson' | 'spearman' | 'kendall';
}

export interface ForecastResult {
  predictions: Array<{ timestamp: number; value: number; lower: number; upper: number }>;
  model: string;
  accuracy: { mae: number; mse: number; rmse: number; mape: number };
  parameters: Record<string, any>;
}

/**
 * Calculate comprehensive statistical summary
 */
export function calculateStatistics(values: number[]): StatisticalSummary {
  if (values.length === 0) {
    throw new Error('Cannot calculate statistics for empty array');
  }

  const sorted = [...values].sort((a, b) => a - b);
  const count = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / count;

  // Median
  const median = count % 2 === 0
    ? (sorted[count / 2 - 1] + sorted[count / 2]) / 2
    : sorted[Math.floor(count / 2)];

  // Mode
  const frequency = new Map<number, number>();
  for (const v of values) {
    frequency.set(v, (frequency.get(v) || 0) + 1);
  }
  const maxFreq = Math.max(...frequency.values());
  const mode = Array.from(frequency.entries())
    .filter(([, freq]) => freq === maxFreq)
    .map(([val]) => val);

  // Variance and Standard Deviation
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / count;
  const stdDev = Math.sqrt(variance);

  // Min/Max/Range
  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;

  // Quartiles
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;

  // Skewness
  const skewness = values.reduce((sum, v) => sum + Math.pow((v - mean) / stdDev, 3), 0) / count;

  // Kurtosis
  const kurtosis = values.reduce((sum, v) => sum + Math.pow((v - mean) / stdDev, 4), 0) / count - 3;

  // Percentiles
  const percentiles: Record<number, number> = {};
  for (const p of [1, 5, 10, 25, 50, 75, 90, 95, 99]) {
    percentiles[p] = percentile(sorted, p);
  }

  return {
    count,
    mean,
    median,
    mode,
    stdDev,
    variance,
    min,
    max,
    range,
    q1,
    q3,
    iqr,
    skewness,
    kurtosis,
    percentiles,
  };
}

function percentile(sorted: number[], p: number): number {
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Linear regression trend analysis
 */
export function analyzeTrend(
  data: TimeSeriesPoint[],
  forecastPeriods: number = 10,
  confidenceLevel: number = 0.95,
): TrendAnalysis {
  if (data.length < 2) {
    throw new Error('Need at least 2 data points for trend analysis');
  }

  const n = data.length;
  const x = data.map((_, i) => i);
  const y = data.map(d => d.value);

  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
  const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  // R-squared
  const yMean = sumY / n;
  const ssTotal = y.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
  const ssResidual = y.reduce((sum, yi, i) => {
    const predicted = slope * x[i] + intercept;
    return sum + Math.pow(yi - predicted, 2);
  }, 0);
  const rSquared = 1 - (ssResidual / ssTotal);

  // Standard error
  const stdError = Math.sqrt(ssResidual / (n - 2));

  // Confidence interval for slope
  const tValue = getTValue(n - 2, confidenceLevel);
  const slopeStdError = stdError / Math.sqrt(sumX2 - sumX * sumX / n);
  const ciLower = slope - tValue * slopeStdError;
  const ciUpper = slope + tValue * slopeStdError;

  // p-value (simplified)
  const tStat = slope / slopeStdError;
  const pValue = 2 * (1 - tCDF(Math.abs(tStat), n - 2));

  // Forecast
  const lastTimestamp = data[data.length - 1].timestamp;
  const interval = data.length > 1 ? data[1].timestamp - data[0].timestamp : 3600000;
  const forecast = [];

  for (let i = 1; i <= forecastPeriods; i++) {
    const futureX = n - 1 + i;
    const predicted = slope * futureX + intercept;
    const forecastStdError = stdError * Math.sqrt(1 + 1/n + Math.pow(futureX - sumX/n, 2) / (sumX2 - sumX*sumX/n));
    const margin = tValue * forecastStdError;

    forecast.push({
      timestamp: lastTimestamp + i * interval,
      value: predicted,
      lower: predicted - margin,
      upper: predicted + margin,
    });
  }

  return {
    direction: slope > 0.001 ? 'increasing' : slope < -0.001 ? 'decreasing' : 'stable',
    slope,
    intercept,
    rSquared,
    pValue,
    confidenceInterval: [ciLower, ciUpper],
    forecast,
  };
}

function getTValue(df: number, confidence: number): number {
  // Approximation for t-distribution critical values
  const alpha = 1 - confidence;
  if (df >= 30) {
    return alpha === 0.05 ? 1.96 : alpha === 0.01 ? 2.58 : 1.645;
  }
  // Simplified lookup for common values
  const tTable: Record<number, Record<number, number>> = {
    0.05: { 1: 12.71, 2: 4.30, 3: 3.18, 4: 2.78, 5: 2.57, 10: 2.23, 20: 2.09 },
    0.01: { 1: 63.66, 2: 9.92, 3: 5.84, 4: 4.60, 5: 4.03, 10: 3.17, 20: 2.85 },
  };
  return tTable[alpha]?.[df] || 2;
}

function tCDF(t: number, df: number): number {
  // Simplified t-distribution CDF approximation
  if (df > 30) return normalCDF(t);
  return 0.5 + 0.5 * Math.sign(t) * (1 - Math.exp(-2 * t * t / df));
}

function normalCDF(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - prob : prob;
}

/**
 * Detect anomalies using multiple methods
 */
export function detectAnomalies(
  data: TimeSeriesPoint[],
  methods: ('zscore' | 'iqr' | 'modified_zscore' | 'isolation_forest')[]
): AnomalyResult[] {
  const values = data.map(d => d.value);
  const stats = calculateStatistics(values);
  const results: AnomalyResult[] = [];

  for (let i = 0; i < data.length; i++) {
    const point = data[i];
    const anomalies: AnomalyResult[] = [];

    for (const method of methods) {
      let anomalyScore = 0;
      let isAnomaly = false;
      let expectedValue = stats.mean;

      switch (method) {
        case 'zscore': {
          const zscore = stats.stdDev > 0 ? Math.abs((point.value - stats.mean) / stats.stdDev) : 0;
          anomalyScore = Math.min(zscore / 3, 1);
          isAnomaly = zscore > 3;
          break;
        }
        case 'modified_zscore': {
          const median = stats.median;
          const mad = calculateMAD(values);
          const modifiedZ = mad > 0 ? 0.6745 * (point.value - median) / mad : 0;
          anomalyScore = Math.min(Math.abs(modifiedZ) / 3.5, 1);
          isAnomaly = Math.abs(modifiedZ) > 3.5;
          expectedValue = median;
          break;
        }
        case 'iqr': {
          const lowerBound = stats.q1 - 1.5 * stats.iqr;
          const upperBound = stats.q3 + 1.5 * stats.iqr;
          isAnomaly = point.value < lowerBound || point.value > upperBound;
          anomalyScore = isAnomaly
            ? Math.min(Math.abs(point.value - stats.median) / (stats.iqr || 1), 1)
            : 0;
          break;
        }
        case 'isolation_forest': {
          // Simplified isolation forest score
          const depth = calculateIsolationDepth(point.value, values);
          const avgDepth = calculateAverageIsolationDepth(values);
          anomalyScore = Math.min(2 ** (-depth / avgDepth), 1);
          isAnomaly = anomalyScore > 0.6;
          break;
        }
      }

      anomalies.push({
        index: i,
        timestamp: point.timestamp,
        value: point.value,
        expectedValue,
        anomalyScore,
        isAnomaly,
        method,
      });
    }

    // Combine results (ensemble)
    const combinedScore = anomalies.reduce((sum, a) => sum + a.anomalyScore, 0) / anomalies.length;
    const isAnomaly = anomalies.some(a => a.isAnomaly);

    results.push({
      index: i,
      timestamp: point.timestamp,
      value: point.value,
      expectedValue: stats.mean,
      anomalyScore: combinedScore,
      isAnomaly,
      method: 'ensemble',
    });
  }

  return results;
}

function calculateMAD(values: number[]): number {
  const median = calculateStatistics(values).median;
  const deviations = values.map(v => Math.abs(v - median));
  return calculateStatistics(deviations).median;
}

function calculateIsolationDepth(value: number, data: number[]): number {
  // Simplified isolation depth calculation
  let depth = 0;
  let subset = data;
  while (subset.length > 1 && depth < 10) {
    const split = (Math.min(...subset) + Math.max(...subset)) / 2;
    subset = value < split
      ? subset.filter(v => v < split)
      : subset.filter(v => v >= split);
    depth++;
  }
  return depth;
}

function calculateAverageIsolationDepth(data: number[]): number {
  let totalDepth = 0;
  for (const v of data) {
    totalDepth += calculateIsolationDepth(v, data);
  }
  return totalDepth / data.length;
}

/**
 * Seasonal decomposition using STL-like approach
 */
export function seasonalDecompose(
  data: TimeSeriesPoint[],
  period: number,
): SeasonalDecomposition {
  const values = data.map(d => d.value);
  const n = values.length;

  if (n < 2 * period) {
    throw new Error(`Need at least ${2 * period} data points for period ${period}`);
  }

  // Calculate trend using moving average
  const trend = movingAverage(values, period);

  // Detrend
  const detrended = values.map((v, i) => v - (trend[i] || 0));

  // Calculate seasonal component
  const seasonal = new Array(n).fill(0);
  for (let i = 0; i < period; i++) {
    const seasonalValues = [];
    for (let j = i; j < n; j += period) {
      seasonalValues.push(detrended[j]);
    }
    const seasonalAvg = seasonalValues.reduce((a, b) => a + b, 0) / seasonalValues.length;
    for (let j = i; j < n; j += period) {
      seasonal[j] = seasonalAvg;
    }
  }

  // Calculate residual
  const residual = values.map((v, i) => v - (trend[i] || 0) - seasonal[i]);

  return { trend, seasonal, residual, period };
}

function movingAverage(values: number[], window: number): number[] {
  const result = new Array(values.length).fill(0);
  const halfWindow = Math.floor(window / 2);

  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - halfWindow); j <= Math.min(values.length - 1, i + halfWindow); j++) {
      sum += values[j];
      count++;
    }
    result[i] = sum / count;
  }
  return result;
}

/**
 * Calculate correlation between two time series
 */
export function calculateCorrelation(
  series1: TimeSeriesPoint[],
  series2: TimeSeriesPoint[],
  method: 'pearson' | 'spearman' | 'kendall' = 'pearson',
): CorrelationResult {
  if (series1.length !== series2.length) {
    throw new Error('Series must have same length');
  }

  const n = series1.length;
  const x = series1.map(d => d.value);
  const y = series2.map(d => d.value);

  let coefficient: number;

  switch (method) {
    case 'pearson': {
      const sumX = x.reduce((a, b) => a + b, 0);
      const sumY = y.reduce((a, b) => a + b, 0);
      const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
      const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
      const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

      coefficient = (n * sumXY - sumX * sumY) /
        Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
      break;
    }
    case 'spearman': {
      const rx = rankValues(x);
      const ry = rankValues(y);
      const sumD2 = rx.reduce((sum, rxi, i) => sum + Math.pow(rxi - ry[i], 2), 0);
      coefficient = 1 - (6 * sumD2) / (n * (n * n - 1));
      break;
    }
    case 'kendall': {
      let concordant = 0;
      let discordant = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = x[i] - x[j];
          const dy = y[i] - y[j];
          if (dx * dy > 0) concordant++;
          else if (dx * dy < 0) discordant++;
        }
      }
      coefficient = (concordant - discordant) / (concordant + discordant);
      break;
    }
  }

  // Calculate p-value (simplified)
  const tStat = coefficient * Math.sqrt((n - 2) / (1 - coefficient * coefficient));
  const pValue = 2 * (1 - tCDF(Math.abs(tStat), n - 2));

  // Confidence interval using Fisher transformation
  const z = 0.5 * Math.log((1 + coefficient) / (1 - coefficient));
  const se = 1 / Math.sqrt(n - 3);
  const zLower = z - 1.96 * se;
  const zUpper = z + 1.96 * se;
  const ciLower = (Math.exp(2 * zLower) - 1) / (Math.exp(2 * zLower) + 1);
  const ciUpper = (Math.exp(2 * zUpper) - 1) / (Math.exp(2 * zUpper) + 1);

  return {
    coefficient,
    pValue,
    confidenceInterval: [ciLower, ciUpper],
    method,
  };
}

function rankValues(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ value: v, index: i }));
  indexed.sort((a, b) => a.value - b.value);

  const ranks = new Array(values.length);
  for (let i = 0; i < indexed.length; i++) {
    ranks[indexed[i].index] = i + 1;
  }
  return ranks;
}

/**
 * Simple exponential smoothing forecast
 */
export function exponentialSmoothingForecast(
  data: TimeSeriesPoint[],
  alpha: number = 0.3,
  forecastPeriods: number = 10,
): ForecastResult {
  const values = data.map(d => d.value);
  const n = values.length;

  if (n === 0) throw new Error('No data provided');

  // Initialize
  let level = values[0];
  const fitted = [level];

  // Fit model
  for (let i = 1; i < n; i++) {
    level = alpha * values[i] + (1 - alpha) * level;
    fitted.push(level);
  }

  // Calculate accuracy
  const errors = values.slice(1).map((v, i) => v - fitted[i]);
  const mae = errors.reduce((sum, e) => sum + Math.abs(e), 0) / errors.length;
  const mse = errors.reduce((sum, e) => sum + e * e, 0) / errors.length;
  const rmse = Math.sqrt(mse);
  const mape = errors.reduce((sum, e, i) => sum + Math.abs(e / values[i + 1]), 0) / errors.length * 100;

  // Forecast
  const lastTimestamp = data[n - 1].timestamp;
  const interval = n > 1 ? data[1].timestamp - data[0].timestamp : 3600000;
  const predictions = [];

  for (let i = 1; i <= forecastPeriods; i++) {
    predictions.push({
      timestamp: lastTimestamp + i * interval,
      value: level,
      lower: level - 1.96 * rmse,
      upper: level + 1.96 * rmse,
    });
  }

  return {
    predictions,
    model: 'exponential_smoothing',
    accuracy: { mae, mse, rmse, mape },
    parameters: { alpha },
  };
}

/**
 * Holt-Winters triple exponential smoothing
 */
export function holtWintersForecast(
  data: TimeSeriesPoint[],
  alpha: number = 0.3,
  beta: number = 0.1,
  gamma: number = 0.1,
  period: number = 12,
  forecastPeriods: number = 10,
): ForecastResult {
  const values = data.map(d => d.value);
  const n = values.length;

  if (n < 2 * period) {
    throw new Error(`Need at least ${2 * period} data points for Holt-Winters with period ${period}`);
  }

  // Initialize
  let level = values[0];
  let trend = (values[1] - values[0]) / 1;
  const seasonal = new Array(period).fill(0);

  // Initial seasonal indices
  for (let i = 0; i < period; i++) {
    let sum = 0;
    let count = 0;
    for (let j = i; j < n; j += period) {
      sum += values[j];
      count++;
    }
    seasonal[i] = sum / count / (values.slice(0, period).reduce((a, b) => a + b, 0) / period);
  }

  const fitted = [level + seasonal[0]];

  // Fit model
  for (let i = 1; i < n; i++) {
    const prevLevel = level;
    level = alpha * (values[i] / seasonal[i % period]) + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    seasonal[i % period] = gamma * (values[i] / level) + (1 - gamma) * seasonal[i % period];
    fitted.push(level + trend + seasonal[i % period]);
  }

  // Calculate accuracy
  const errors = values.slice(1).map((v, i) => v - fitted[i]);
  const mae = errors.reduce((sum, e) => sum + Math.abs(e), 0) / errors.length;
  const mse = errors.reduce((sum, e) => sum + e * e, 0) / errors.length;
  const rmse = Math.sqrt(mse);
  const mape = errors.reduce((sum, e, i) => sum + Math.abs(e / values[i + 1]), 0) / errors.length * 100;

  // Forecast
  const lastTimestamp = data[n - 1].timestamp;
  const interval = n > 1 ? data[1].timestamp - data[0].timestamp : 3600000;
  const predictions = [];

  for (let i = 1; i <= forecastPeriods; i++) {
    const forecast = (level + i * trend) * seasonal[(n + i - 1) % period];
    predictions.push({
      timestamp: lastTimestamp + i * interval,
      value: forecast,
      lower: forecast - 1.96 * rmse,
      upper: forecast + 1.96 * rmse,
    });
  }

  return {
    predictions,
    model: 'holt_winters',
    accuracy: { mae, mse, rmse, mape },
    parameters: { alpha, beta, gamma, period },
  };
}

/**
 * Calculate data quality metrics
 */
export function calculateDataQuality(
  data: TimeSeriesPoint[],
  expectedFrequency?: number,
): {
  completeness: number;
  timeliness: number;
  consistency: number;
  validity: number;
  overall: number;
  issues: Array<{ type: string; severity: string; description: string; count: number }>;
} {
  const issues: Array<{ type: string; severity: string; description: string; count: number }> = [];
  const n = data.length;

  if (n === 0) {
    return { completeness: 0, timeliness: 0, consistency: 0, validity: 0, overall: 0, issues: [] };
  }

  // Completeness - check for missing timestamps
  let missingCount = 0;
  if (expectedFrequency && n > 1) {
    const expectedInterval = expectedFrequency;
    for (let i = 1; i < n; i++) {
      const actualInterval = data[i].timestamp - data[i - 1].timestamp;
      if (actualInterval > expectedInterval * 1.5) {
        missingCount += Math.round(actualInterval / expectedInterval) - 1;
      }
    }
  }

  const completeness = Math.max(0, 1 - missingCount / (n + missingCount));
  if (missingCount > 0) {
    issues.push({ type: 'missing_data', severity: 'warning', description: `${missingCount} missing data points detected`, count: missingCount });
  }

  // Timeliness - check for stale data
  const now = Date.now();
  const latestTimestamp = data[n - 1].timestamp;
  const staleness = (now - latestTimestamp) / (expectedFrequency || 3600000);
  const timeliness = Math.max(0, 1 - staleness / 10);
  if (staleness > 2) {
    issues.push({ type: 'stale_data', severity: 'warning', description: `Data is ${staleness.toFixed(1)} intervals old`, count: 1 });
  }

  // Consistency - check for outliers and sudden changes
  const values = data.map(d => d.value);
  const stats = calculateStatistics(values);
  const outliers = values.filter(v => Math.abs(v - stats.mean) > 3 * stats.stdDev).length;
  const consistency = Math.max(0, 1 - outliers / n);
  if (outliers > 0) {
    issues.push({ type: 'outliers', severity: 'info', description: `${outliers} statistical outliers detected`, count: outliers });
  }

  // Validity - check for null/undefined/NaN values
  const invalidCount = values.filter(v => v === null || v === undefined || isNaN(v)).length;
  const validity = Math.max(0, 1 - invalidCount / n);
  if (invalidCount > 0) {
    issues.push({ type: 'invalid_values', severity: 'critical', description: `${invalidCount} invalid values (null/NaN)`, count: invalidCount });
  }

  // Overall score (weighted average)
  const overall = (completeness * 0.3 + timeliness * 0.2 + consistency * 0.25 + validity * 0.25);

  return { completeness, timeliness, consistency, validity, overall, issues };
}

/**
 * Calculate percentile aggregation for dashboard widgets
 */
export function calculatePercentiles(
  values: number[],
  percentiles: number[] = [50, 75, 90, 95, 99],
): Record<number, number> {
  const sorted = [...values].sort((a, b) => a - b);
  const result: Record<number, number> = {};

  for (const p of percentiles) {
    result[p] = percentile(sorted, p);
  }

  return result;
}

/**
 * Calculate rate of change
 */
export function calculateRateOfChange(
  current: number,
  previous: number,
  periodMs: number,
): { absolute: number; relative: number; perSecond: number; perMinute: number; perHour: number } {
  const absolute = current - previous;
  const relative = previous !== 0 ? absolute / previous : 0;

  return {
    absolute,
    relative,
    perSecond: absolute / (periodMs / 1000),
    perMinute: absolute / (periodMs / 60000),
    perHour: absolute / (periodMs / 3600000),
  };
}

/**
 * Calculate moving statistics for streaming data
 */
export function calculateMovingStats(
  window: number[],
  newValue: number,
  windowSize: number,
): { mean: number; stdDev: number; min: number; max: number; sum: number } {
  const updatedWindow = [...window, newValue].slice(-windowSize);
  const sum = updatedWindow.reduce((a, b) => a + b, 0);
  const mean = sum / updatedWindow.length;
  const variance = updatedWindow.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / updatedWindow.length;
  const stdDev = Math.sqrt(variance);
  const min = Math.min(...updatedWindow);
  const max = Math.max(...updatedWindow);

  return { mean, stdDev, min, max, sum };
}

/**
 * Detect change points in time series
 */
export function detectChangePoints(
  data: TimeSeriesPoint[],
  threshold: number = 2,
): Array<{ index: number; timestamp: number; type: 'mean' | 'variance' | 'both'; magnitude: number }> {
  const values = data.map(d => d.value);
  const changes: Array<{ index: number; timestamp: number; type: 'mean' | 'variance' | 'both'; magnitude: number }> = [];

  // CUSUM-like change detection
  let mean = values[0];
  let variance = 0;
  let cusumPos = 0;
  let cusumNeg = 0;

  for (let i = 1; i < values.length; i++) {
    const diff = values[i] - mean;
    cusumPos = Math.max(0, cusumPos + diff);
    cusumNeg = Math.min(0, cusumNeg + diff);

    if (Math.abs(cusumPos) > threshold * Math.sqrt(variance || 1) ||
        Math.abs(cusumNeg) > threshold * Math.sqrt(variance || 1)) {
      changes.push({
        index: i,
        timestamp: data[i].timestamp,
        type: 'mean',
        magnitude: Math.abs(diff),
      });
      // Reset
      cusumPos = 0;
      cusumNeg = 0;
      mean = values[i];
    }

    // Update running statistics
    const n = i + 1;
    mean = mean + (values[i] - mean) / n;
    variance = variance + (values[i] - mean) * (values[i] - mean);
  }

  return changes;
}