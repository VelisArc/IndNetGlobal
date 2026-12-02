import {
  aggregateByHour,
  convertUnit,
  detectAnomalies,
  deviceHealth,
  evaluateRule,
  ewma,
  rollingWindow,
  stdDev,
  telemetryStats,
  zScore,
} from './iot-math.util';

describe('iot telemetry math', () => {
  it('computes rolling statistics without mutating input', () => {
    const values = [10, 12, 11, 13, 12, 40];
    const stats = telemetryStats(values);
    expect(stats.count).toBe(6);
    expect(stats.min).toBe(10);
    expect(stats.max).toBe(40);
    expect(stats.first).toBe(10);
    expect(stats.last).toBe(40);
    expect(stats.p95).toBe(40);
    expect(values).toEqual([10, 12, 11, 13, 12, 40]);
  });

  it('handles empty series safely', () => {
    const stats = telemetryStats([]);
    expect(stats.count).toBe(0);
    expect(stats.last).toBeNull();
    expect(stdDev([])).toBe(0);
  });

  it('evaluates every supported operator', () => {
    expect(evaluateRule(11, 'gt', 10)).toBe(true);
    expect(evaluateRule(10, 'gte', 10)).toBe(true);
    expect(evaluateRule(9, 'lt', 10)).toBe(true);
    expect(evaluateRule(10, 'lte', 10)).toBe(true);
    expect(evaluateRule(10, 'eq', 10)).toBe(true);
    expect(evaluateRule(11, 'neq', 10)).toBe(true);
    expect(evaluateRule(10, 'between', 5, 15)).toBe(true);
    expect(evaluateRule(20, 'outside', 5, 15)).toBe(true);
    expect(evaluateRule(20, 'between', 5, 15)).toBe(false);
  });

  it('detects outliers without letting them inflate the baseline', () => {
    const anomalies = detectAnomalies([10, 11, 10, 12, 11, 80, 10, 12, 11], 2.5);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0].index).toBe(5);
    expect(anomalies[0].severity).toBe('high');
  });

  it('computes z-scores and exponentially weighted averages', () => {
    expect(zScore(15, [10, 10, 10, 10])).toBe(0);
    expect(zScore(15, [10, 12, 11, 13])).toBeGreaterThan(0);
    expect(ewma([10, 20, 30], 0.5)).toEqual([10, 15, 22.5]);
    expect(rollingWindow([1, 2, 3, 4], 2)).toEqual([3, 4]);
  });

  it('maps device signals onto a bounded health score', () => {
    expect(
      deviceHealth({
        minutes_since_last_seen: 5,
        error_rate: 0,
        battery_percent: 90,
        anomaly_rate: 0,
      }),
    ).toBe(100);
    const degraded = deviceHealth({
      minutes_since_last_seen: 200,
      error_rate: 0.5,
      battery_percent: 5,
      anomaly_rate: 0.5,
    });
    expect(degraded).toBeGreaterThanOrEqual(0);
    expect(degraded).toBeLessThan(40);
  });

  it('converts common sensor units', () => {
    expect(convertUnit(100, 'c', 'f')).toBe(212);
    expect(convertUnit(212, 'f', 'c')).toBe(100);
    expect(convertUnit(1, 'km', 'm')).toBe(1000);
    expect(convertUnit(7, 'unknown', 'c')).toBe(7);
  });

  it('aggregates readings into hourly buckets', () => {
    const buckets = aggregateByHour([
      { value: 10, recorded_at: '2026-11-30T10:05:00.000Z' },
      { value: 20, recorded_at: '2026-11-30T10:35:00.000Z' },
      { value: 30, recorded_at: '2026-11-30T11:05:00.000Z' },
    ]);
    expect(buckets['2026-11-30T10:00:00.000Z']).toEqual({
      count: 2,
      average: 15,
      min: 10,
      max: 20,
    });
    expect(buckets['2026-11-30T11:00:00.000Z'].count).toBe(1);
  });
});
