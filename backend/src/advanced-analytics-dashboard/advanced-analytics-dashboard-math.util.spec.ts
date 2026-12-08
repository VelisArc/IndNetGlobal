import {
  calculateStatistics,
  analyzeTrend,
  detectAnomalies,
  seasonalDecompose,
  calculateCorrelation,
  exponentialSmoothingForecast,
  holtWintersForecast,
  calculateDataQuality,
  calculatePercentiles,
  calculateRateOfChange,
  calculateMovingStats,
  detectChangePoints,
} from './advanced-analytics-dashboard-math.util';

describe('AdvancedAnalyticsDashboardMathUtil', () => {
  describe('calculateStatistics', () => {
    it('should calculate basic statistics', () => {
      const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const stats = calculateStatistics(values);

      expect(stats.count).toBe(10);
      expect(stats.mean).toBe(5.5);
      expect(stats.median).toBe(5.5);
      expect(stats.min).toBe(1);
      expect(stats.max).toBe(10);
      expect(stats.range).toBe(9);
      expect(stats.stdDev).toBeGreaterThan(0);
    });

    it('should calculate mode correctly', () => {
      const values = [1, 2, 2, 3, 3, 3, 4, 5];
      const stats = calculateStatistics(values);
      expect(stats.mode).toContain(3);
    });

    it('should handle single value', () => {
      const values = [5];
      const stats = calculateStatistics(values);
      expect(stats.mean).toBe(5);
      expect(stats.median).toBe(5);
      expect(stats.stdDev).toBe(0);
    });

    it('should throw for empty array', () => {
      expect(() => calculateStatistics([])).toThrow('Cannot calculate statistics for empty array');
    });
  });

  describe('analyzeTrend', () => {
    it('should detect increasing trend', () => {
      const data = [
        { timestamp: 1000, value: 10 },
        { timestamp: 2000, value: 20 },
        { timestamp: 3000, value: 30 },
        { timestamp: 4000, value: 40 },
        { timestamp: 5000, value: 50 },
      ];

      const trend = analyzeTrend(data, 5);
      expect(trend.direction).toBe('increasing');
      expect(trend.slope).toBeGreaterThan(0);
      expect(trend.rSquared).toBeCloseTo(1, 1);
      expect(trend.forecast.length).toBe(5);
    });

    it('should detect decreasing trend', () => {
      const data = [
        { timestamp: 1000, value: 50 },
        { timestamp: 2000, value: 40 },
        { timestamp: 3000, value: 30 },
        { timestamp: 4000, value: 20 },
        { timestamp: 5000, value: 10 },
      ];

      const trend = analyzeTrend(data, 5);
      expect(trend.direction).toBe('decreasing');
      expect(trend.slope).toBeLessThan(0);
    });

    it('should detect stable trend', () => {
      const data = [
        { timestamp: 1000, value: 30 },
        { timestamp: 2000, value: 31 },
        { timestamp: 3000, value: 29 },
        { timestamp: 4000, value: 30 },
        { timestamp: 5000, value: 31 },
      ];

      const trend = analyzeTrend(data, 5);
      expect(trend.direction).toBe('stable');
    });

    it('should throw for insufficient data', () => {
      const data = [{ timestamp: 1000, value: 10 }];
      expect(() => analyzeTrend(data)).toThrow('Need at least 2 data points');
    });
  });

  describe('detectAnomalies', () => {
    it('should detect anomalies using zscore', () => {
      const data = [
        { timestamp: 1000, value: 10 },
        { timestamp: 2000, value: 11 },
        { timestamp: 3000, value: 10 },
        { timestamp: 4000, value: 100 }, // Anomaly
        { timestamp: 5000, value: 11 },
      ];

      const anomalies = detectAnomalies(data, ['zscore']);
      expect(anomalies.length).toBe(5);
      expect(anomalies[3].isAnomaly).toBe(true);
      expect(anomalies[3].anomalyScore).toBeGreaterThan(0.5);
    });

    it('should detect anomalies using IQR', () => {
      const data = [
        { timestamp: 1000, value: 10 },
        { timestamp: 2000, value: 11 },
        { timestamp: 3000, value: 10 },
        { timestamp: 4000, value: 50 }, // Anomaly
        { timestamp: 5000, value: 11 },
      ];

      const anomalies = detectAnomalies(data, ['iqr']);
      expect(anomalies[3].isAnomaly).toBe(true);
    });

    it('should use ensemble method', () => {
      const data = Array.from({ length: 20 }, (_, i) => ({
        timestamp: i * 1000,
        value: 10 + Math.random() * 2,
      }));
      // Add anomaly
      data[10].value = 100;

      const anomalies = detectAnomalies(data, ['zscore', 'iqr', 'modified_zscore']);
      expect(anomalies[10].isAnomaly).toBe(true);
      expect(anomalies[10].method).toBe('ensemble');
    });
  });

  describe('seasonalDecompose', () => {
    it('should decompose seasonal data', () => {
      // Create data with clear seasonality
      const data: Array<{ timestamp: number; value: number }> = [];
      for (let i = 0; i < 48; i++) {
        data.push({
          timestamp: i * 3600000,
          value: 100 + 10 * Math.sin(2 * Math.PI * i / 12) + Math.random() * 2,
        });
      }

      const result = seasonalDecompose(data, 12);
      expect(result.trend.length).toBe(48);
      expect(result.seasonal.length).toBe(48);
      expect(result.residual.length).toBe(48);
      expect(result.period).toBe(12);
    });

    it('should throw for insufficient data', () => {
      const data = Array.from({ length: 10 }, (_, i) => ({
        timestamp: i * 1000,
        value: 10,
      }));
      expect(() => seasonalDecompose(data, 12)).toThrow('Need at least 24 data points');
    });
  });

  describe('calculateCorrelation', () => {
    it('should calculate Pearson correlation', () => {
      const series1 = [
        { timestamp: 1000, value: 1 },
        { timestamp: 2000, value: 2 },
        { timestamp: 3000, value: 3 },
        { timestamp: 4000, value: 4 },
        { timestamp: 5000, value: 5 },
      ];

      const series2 = [
        { timestamp: 1000, value: 2 },
        { timestamp: 2000, value: 4 },
        { timestamp: 3000, value: 6 },
        { timestamp: 4000, value: 8 },
        { timestamp: 5000, value: 10 },
      ];

      const result = calculateCorrelation(series1, series2, 'pearson');
      expect(result.coefficient).toBeCloseTo(1, 5);
      expect(result.pValue).toBeLessThan(0.05);
    });

    it('should calculate Spearman correlation', () => {
      const series1 = [
        { timestamp: 1000, value: 5 },
        { timestamp: 2000, value: 3 },
        { timestamp: 3000, value: 1 },
        { timestamp: 4000, value: 4 },
        { timestamp: 5000, value: 2 },
      ];

      const series2 = [
        { timestamp: 1000, value: 10 },
        { timestamp: 2000, value: 6 },
        { timestamp: 3000, value: 2 },
        { timestamp: 4000, value: 8 },
        { timestamp: 5000, value: 4 },
      ];

      const result = calculateCorrelation(series1, series2, 'spearman');
      expect(result.coefficient).toBeGreaterThan(0);
    });

    it('should throw for different length series', () => {
      const series1 = [{ timestamp: 1000, value: 1 }];
      const series2 = [
        { timestamp: 1000, value: 1 },
        { timestamp: 2000, value: 2 },
      ];
      expect(() => calculateCorrelation(series1, series2)).toThrow('Series must have same length');
    });
  });

  describe('exponentialSmoothingForecast', () => {
    it('should generate forecast', () => {
      const data = Array.from({ length: 20 }, (_, i) => ({
        timestamp: i * 3600000,
        value: 100 + Math.random() * 10,
      }));

      const result = exponentialSmoothingForecast(data, 0.3, 5);
      expect(result.predictions.length).toBe(5);
      expect(result.model).toBe('exponential_smoothing');
      expect(result.accuracy.mae).toBeGreaterThanOrEqual(0);
    });
  });

  describe('holtWintersForecast', () => {
    it('should generate forecast with seasonality', () => {
      // Create seasonal data
      const data = Array.from({ length: 36 }, (_, i) => ({
        timestamp: i * 3600000,
        value: 100 + 20 * Math.sin(2 * Math.PI * i / 12) + Math.random() * 2,
      }));

      const result = holtWintersForecast(data, 0.3, 0.1, 0.1, 12, 6);
      expect(result.predictions.length).toBe(6);
      expect(result.model).toBe('holt_winters');
      expect(result.parameters.period).toBe(12);
    });

    it('should throw for insufficient data', () => {
      const data = Array.from({ length: 10 }, (_, i) => ({
        timestamp: i * 3600000,
        value: 100,
      }));
      expect(() => holtWintersForecast(data, 0.3, 0.1, 0.1, 12)).toThrow('Need at least 24 data points');
    });
  });

  describe('calculateDataQuality', () => {
    it('should calculate quality metrics', () => {
      const data = Array.from({ length: 100 }, (_, i) => ({
        timestamp: i * 3600000,
        value: 100 + Math.random() * 10,
      }));

      const quality = calculateDataQuality(data, 3600000);
      expect(quality.completeness).toBeCloseTo(1, 1);
      expect(quality.timeliness).toBeLessThanOrEqual(1);
      expect(quality.consistency).toBeGreaterThan(0.8);
      expect(quality.validity).toBe(1);
      expect(quality.overall).toBeGreaterThan(0.8);
    });

    it('should detect missing data', () => {
      const data = [
        { timestamp: 0, value: 100 },
        { timestamp: 7200000, value: 100 }, // 2 hour gap
      ];

      const quality = calculateDataQuality(data, 3600000); // Expect 1 hour
      expect(quality.completeness).toBeLessThan(1);
      expect(quality.issues.some(i => i.type === 'missing_data')).toBe(true);
    });

    it('should detect invalid values', () => {
      const data = [
        { timestamp: 0, value: 100 },
        { timestamp: 3600000, value: NaN },
        { timestamp: 7200000, value: null as any },
      ];

      const quality = calculateDataQuality(data, 3600000);
      expect(quality.validity).toBeLessThan(1);
      expect(quality.issues.some(i => i.type === 'invalid_values')).toBe(true);
    });
  });

  describe('calculatePercentiles', () => {
    it('should calculate percentiles', () => {
      const values = Array.from({ length: 100 }, (_, i) => i + 1);
      const percentiles = calculatePercentiles(values, [50, 75, 90, 95, 99]);

      expect(percentiles[50]).toBeCloseTo(50.5, 1);
      expect(percentiles[75]).toBeCloseTo(75.5, 1);
      expect(percentiles[90]).toBeCloseTo(90.5, 1);
      expect(percentiles[95]).toBeCloseTo(95.5, 1);
      expect(percentiles[99]).toBeCloseTo(99.5, 1);
    });
  });

  describe('calculateRateOfChange', () => {
    it('should calculate rate of change', () => {
      const result = calculateRateOfChange(120, 100, 60000); // 1 minute

      expect(result.absolute).toBe(20);
      expect(result.relative).toBe(0.2);
      expect(result.perMinute).toBe(20);
      expect(result.perHour).toBe(1200);
    });

    it('should handle zero previous value', () => {
      const result = calculateRateOfChange(100, 0, 60000);
      expect(result.relative).toBe(0);
    });
  });

  describe('calculateMovingStats', () => {
    it('should calculate moving statistics', () => {
      const window = [1, 2, 3, 4, 5];
      const stats = calculateMovingStats(window, 6, 5);

      expect(stats.mean).toBe(4); // (2+3+4+5+6)/5
      expect(stats.min).toBe(2);
      expect(stats.max).toBe(6);
      expect(stats.sum).toBe(20);
    });
  });

  describe('detectChangePoints', () => {
    it('should detect mean shifts', () => {
      const data = [
        ...Array.from({ length: 20 }, (_, i) => ({ timestamp: i * 1000, value: 10 + Math.random() })),
        ...Array.from({ length: 20 }, (_, i) => ({ timestamp: (i + 20) * 1000, value: 50 + Math.random() })),
        ...Array.from({ length: 20 }, (_, i) => ({ timestamp: (i + 40) * 1000, value: 10 + Math.random() })),
      ];

      const changes = detectChangePoints(data, 2);
      expect(changes.length).toBeGreaterThanOrEqual(1);
      expect(changes[0].type).toBe('mean');
    });
  });
});