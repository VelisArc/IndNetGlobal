/**
 * Pure telemetry maths for the IoT edge module. Deterministic, dependency free
 * and safe to run on ingested batches before anything is persisted.
 */

export const TELEMETRY_OPERATORS = [
  'gt',
  'gte',
  'lt',
  'lte',
  'eq',
  'neq',
  'between',
  'outside',
] as const;
export type TelemetryOperator = (typeof TELEMETRY_OPERATORS)[number];

export interface NumericReading {
  value: number;
  recorded_at?: string | Date;
}

export function round(value: number, digits = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Population standard deviation; zero for a single sample. */
export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const average = mean(values);
  const variance =
    values.reduce((sum, v) => sum + (v - average) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function zScore(value: number, values: number[]): number {
  const deviation = stdDev(values);
  if (deviation === 0) return 0;
  return (value - mean(values)) / deviation;
}

/** Exponentially weighted moving average, oldest sample first. */
export function ewma(values: number[], alpha = 0.3): number[] {
  if (values.length === 0) return [];
  const factor = Math.min(Math.max(alpha, 0.01), 1);
  const output: number[] = [values[0]];
  for (let i = 1; i < values.length; i += 1) {
    output.push(factor * values[i] + (1 - factor) * output[i - 1]);
  }
  return output.map((value) => round(value));
}

/** Last N samples of a series. */
export function rollingWindow(values: number[], size: number): number[] {
  if (!Number.isInteger(size) || size < 1) return values;
  return values.slice(Math.max(0, values.length - size));
}

/** Evaluate a rule against a numeric reading; `between` uses inclusive bounds. */
export function evaluateRule(
  value: number,
  operator: TelemetryOperator,
  threshold: number,
  upperThreshold?: number,
): boolean {
  switch (operator) {
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'eq':
      return value === threshold;
    case 'neq':
      return value !== threshold;
    case 'between':
      return value >= threshold && value <= (upperThreshold ?? threshold);
    case 'outside':
      return value < threshold || value > (upperThreshold ?? threshold);
    default:
      return false;
  }
}

export interface RuleEvaluation {
  triggered: boolean;
  operator: TelemetryOperator;
  threshold: number;
  upper_threshold: number | null;
  observed: number;
}

export function evaluateRuleSet(
  value: number,
  rules: Array<{
    operator: TelemetryOperator;
    threshold: number;
    upper_threshold?: number | null;
  }>,
): RuleEvaluation[] {
  return rules.map((rule) => ({
    triggered: evaluateRule(
      value,
      rule.operator,
      rule.threshold,
      rule.upper_threshold ?? undefined,
    ),
    operator: rule.operator,
    threshold: rule.threshold,
    upper_threshold: rule.upper_threshold ?? null,
    observed: value,
  }));
}

export interface TelemetryStats {
  count: number;
  min: number;
  max: number;
  average: number;
  p50: number;
  p95: number;
  std_dev: number;
  first: number | null;
  last: number | null;
  trend: number;
}

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1));
  return sorted[index];
}

export function telemetryStats(values: number[]): TelemetryStats {
  if (values.length === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      average: 0,
      p50: 0,
      p95: 0,
      std_dev: 0,
      first: null,
      last: null,
      trend: 0,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const firstHalf = values.slice(0, Math.max(1, Math.floor(values.length / 2)));
  const secondHalf = values.slice(Math.floor(values.length / 2));
  return {
    count: values.length,
    min: round(sorted[0]),
    max: round(sorted[sorted.length - 1]),
    average: round(mean(values)),
    p50: round(percentile(sorted, 0.5)),
    p95: round(percentile(sorted, 0.95)),
    std_dev: round(stdDev(values)),
    first: round(values[0]),
    last: round(values[values.length - 1]),
    trend: round(mean(secondHalf) - mean(firstHalf)),
  };
}

export interface Anomaly {
  index: number;
  value: number;
  z_score: number;
  severity: 'low' | 'medium' | 'high';
}

/**
 * Flag statistical outliers relative to the rest of the series. The score is
 * recomputed with the candidate excluded so a single extreme value cannot
 * inflate the baseline and hide itself.
 */
export function detectAnomalies(values: number[], sensitivity = 2.5): Anomaly[] {
  const threshold = Math.min(Math.max(sensitivity, 1), 6);
  const anomalies: Anomaly[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const baseline = values.filter((_, index) => index !== i);
    if (baseline.length < 3) continue;
    const score = Math.abs(zScore(values[i], baseline));
    if (score < threshold) continue;
    anomalies.push({
      index: i,
      value: values[i],
      z_score: round(score, 3),
      severity: score >= threshold * 2 ? 'high' : score >= threshold * 1.4 ? 'medium' : 'low',
    });
  }
  return anomalies;
}

/**
 * Device health in 0-100. Staleness, error rate, low battery and anomalies each
 * contribute a bounded penalty so a healthy device stays near 100.
 */
export function deviceHealth(input: {
  minutes_since_last_seen: number;
  error_rate: number;
  battery_percent: number | null;
  anomaly_rate: number;
}): number {
  const stalePenalty = Math.min(40, Math.max(0, (input.minutes_since_last_seen - 15) / 3));
  const errorPenalty = Math.min(30, Math.max(0, input.error_rate) * 100 * 0.6);
  const batteryPenalty =
    input.battery_percent === null
      ? 0
      : Math.min(15, Math.max(0, (25 - input.battery_percent) * 0.6));
  const anomalyPenalty = Math.min(20, Math.max(0, input.anomaly_rate) * 100 * 0.4);
  return round(
    Math.max(0, Math.min(100, 100 - stalePenalty - errorPenalty - batteryPenalty - anomalyPenalty)),
    1,
  );
}

/** Convert between the common temperature and length units used by sensors. */
export function convertUnit(value: number, from: string, to: string): number {
  const source = from.toLowerCase();
  const target = to.toLowerCase();
  if (source === target) return round(value);
  if (source === 'c' || source === 'celsius') {
    if (target === 'f' || target === 'fahrenheit') return round(value * 1.8 + 32);
    if (target === 'k' || target === 'kelvin') return round(value + 273.15);
  }
  if (source === 'f' || source === 'fahrenheit') {
    if (target === 'c' || target === 'celsius') return round((value - 32) / 1.8);
  }
  if (source === 'k' || source === 'kelvin') {
    if (target === 'c' || target === 'celsius') return round(value - 273.15);
  }
  const length: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000 };
  if (length[source] !== undefined && length[target] !== undefined) {
    return round((value * length[source]) / length[target]);
  }
  return round(value);
}

/** Aggregate readings into per-hour buckets keyed by ISO hour. */
export function aggregateByHour(
  readings: Array<{ value: number; recorded_at: string | Date }>,
): Record<string, { count: number; average: number; min: number; max: number }> {
  const buckets = new Map<string, number[]>();
  for (const reading of readings) {
    const date = reading.recorded_at instanceof Date ? reading.recorded_at : new Date(reading.recorded_at);
    const key = `${date.toISOString().slice(0, 13)}:00:00.000Z`;
    const values = buckets.get(key) ?? [];
    values.push(reading.value);
    buckets.set(key, values);
  }
  const result: Record<string, { count: number; average: number; min: number; max: number }> = {};
  for (const [key, values] of [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    result[key] = {
      count: values.length,
      average: round(mean(values)),
      min: round(Math.min(...values)),
      max: round(Math.max(...values)),
    };
  }
  return result;
}
