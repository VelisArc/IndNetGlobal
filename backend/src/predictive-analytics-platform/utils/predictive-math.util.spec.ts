import { PredictiveMathUtil } from './predictive-math.util';

describe('PredictiveMathUtil', () => {
  describe('holtWintersForecast', () => {
    it('should generate forecasts with seasonal data', () => {
      const data = Array.from({ length: 48 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100 + 20 * Math.sin((2 * Math.PI * i) / 12) + Math.random() * 10,
      }));

      const result = PredictiveMathUtil.holtWintersForecast(data, {
        method: 'holt_winters',
        seasonality: 'multiplicative',
        seasonLength: 12,
        horizon: 6,
        confidenceLevel: 0.95,
      });

      expect(result.predictions).toHaveLength(6);
      expect(result.lowerBounds).toHaveLength(6);
      expect(result.upperBounds).toHaveLength(6);
      expect(result.mape).toBeDefined();
      expect(result.bias).toBeDefined();
      expect(result.modelInfo.method).toBe('holt_winters');
    });

    it('should throw error for insufficient data', () => {
      const data = Array.from({ length: 10 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100,
      }));

      expect(() =>
        PredictiveMathUtil.holtWintersForecast(data, {
          method: 'holt_winters',
          seasonality: 'multiplicative',
          seasonLength: 12,
          horizon: 6,
          confidenceLevel: 0.95,
        }),
      ).toThrow('Insufficient data');
    });
  });

  describe('movingAverageForecast', () => {
    it('should generate moving average forecasts', () => {
      const data = Array.from({ length: 20 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100 + Math.random() * 10,
      }));

      const result = PredictiveMathUtil.movingAverageForecast(data, 5, 5);

      expect(result.predictions).toHaveLength(5);
      expect(result.lowerBounds).toHaveLength(5);
      expect(result.upperBounds).toHaveLength(5);
      expect(result.modelInfo.method).toBe('moving_average');
    });

    it('should throw error for insufficient data', () => {
      const data = Array.from({ length: 3 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100,
      }));

      expect(() => PredictiveMathUtil.movingAverageForecast(data, 5, 3)).toThrow(
        'Insufficient data',
      );
    });
  });

  describe('exponentialSmoothingForecast', () => {
    it('should generate exponential smoothing forecasts', () => {
      const data = Array.from({ length: 20 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100 + Math.random() * 10,
      }));

      const result = PredictiveMathUtil.exponentialSmoothingForecast(data, 0.3, 5);

      expect(result.predictions).toHaveLength(5);
      expect(result.lowerBounds).toHaveLength(5);
      expect(result.upperBounds).toHaveLength(5);
      expect(result.modelInfo.method).toBe('exponential_smoothing');
    });
  });

  describe('detectAnomaliesZScore', () => {
    it('should detect anomalies using Z-score', () => {
      const data = Array.from({ length: 30 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: i === 15 ? 500 : 100 + Math.random() * 10,
      }));

      const results = PredictiveMathUtil.detectAnomaliesZScore(data, {
        method: 'zscore',
        threshold: 2.5,
        windowSize: 10,
        minPeriods: 5,
      });

      const anomaly = results.find((r) => r.index === 15);
      expect(anomaly?.isAnomaly).toBe(true);
      expect(anomaly?.score).toBeGreaterThan(2.5);
    });

    it('should not flag normal points as anomalies', () => {
      const data = Array.from({ length: 30 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 100 + Math.random() * 5,
      }));

      const results = PredictiveMathUtil.detectAnomaliesZScore(data, {
        method: 'zscore',
        threshold: 3,
        windowSize: 10,
        minPeriods: 5,
      });

      const anomalies = results.filter((r) => r.isAnomaly);
      expect(anomalies.length).toBeLessThanOrEqual(2);
    });
  });

  describe('detectAnomaliesIQR', () => {
    it('should detect anomalies using IQR method', () => {
      const data = Array.from({ length: 30 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: i === 15 ? 500 : 100 + Math.random() * 10,
      }));

      const results = PredictiveMathUtil.detectAnomaliesIQR(data, {
        method: 'iqr',
        threshold: 1.5,
        windowSize: 10,
        minPeriods: 5,
      });

      const anomaly = results.find((r) => r.index === 15);
      expect(anomaly?.isAnomaly).toBe(true);
    });
  });

  describe('calculatePriceElasticity', () => {
    it('should calculate price elasticity from history', () => {
      const priceHistory = [
        { price: 100, quantity: 1000, timestamp: new Date('2024-01-01') },
        { price: 110, quantity: 900, timestamp: new Date('2024-02-01') },
        { price: 95, quantity: 1050, timestamp: new Date('2024-03-01') },
        { price: 105, quantity: 950, timestamp: new Date('2024-04-01') },
        { price: 90, quantity: 1100, timestamp: new Date('2024-05-01') },
      ];

      const result = PredictiveMathUtil.calculatePriceElasticity(priceHistory);

      expect(result.elasticity).toBeLessThan(0);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
      expect(result.optimalPrice).toBeGreaterThan(0);
      expect(result.currentPrice).toBe(90);
    });

    it('should throw error for insufficient data', () => {
      const priceHistory = [
        { price: 100, quantity: 1000, timestamp: new Date('2024-01-01') },
        { price: 110, quantity: 900, timestamp: new Date('2024-02-01') },
      ];

      expect(() => PredictiveMathUtil.calculatePriceElasticity(priceHistory)).toThrow(
        'Need at least 3 data points',
      );
    });
  });

  describe('calculateSupplierRiskScore', () => {
    it('should calculate weighted risk score', () => {
      const components = {
        deliveryRisk: 70,
        qualityRisk: 30,
        financialRisk: 20,
        complianceRisk: 10,
        operationalRisk: 15,
        reputationalRisk: 5,
        concentrationRisk: 25,
        weights: {
          deliveryRisk: 0.25,
          qualityRisk: 0.2,
          financialRisk: 0.15,
          complianceRisk: 0.15,
          operationalRisk: 0.1,
          reputationalRisk: 0.1,
          concentrationRisk: 0.05,
        },
      };

      const result = PredictiveMathUtil.calculateSupplierRiskScore(components);

      expect(result.totalScore).toBeGreaterThan(0);
      expect(result.totalScore).toBeLessThanOrEqual(100);
      expect(['low', 'medium', 'high', 'critical']).toContain(result.riskLevel);
      expect(result.breakdown.deliveryRisk).toBe(70);
    });

    it('should classify critical risk correctly', () => {
      const components = {
        deliveryRisk: 90,
        qualityRisk: 85,
        financialRisk: 80,
        complianceRisk: 75,
        operationalRisk: 70,
        reputationalRisk: 65,
        concentrationRisk: 60,
        weights: {
          deliveryRisk: 0.25,
          qualityRisk: 0.2,
          financialRisk: 0.15,
          complianceRisk: 0.15,
          operationalRisk: 0.1,
          reputationalRisk: 0.1,
          concentrationRisk: 0.05,
        },
      };

      const result = PredictiveMathUtil.calculateSupplierRiskScore(components);
      expect(result.riskLevel).toBe('critical');
    });
  });

  describe('calculateSafetyStock', () => {
    it('should calculate safety stock and reorder point', () => {
      const demandHistory = Array.from({ length: 60 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 50 + Math.random() * 20,
      }));

      const result = PredictiveMathUtil.calculateSafetyStock(
        demandHistory,
        7,
        2,
        0.95,
        0,
      );

      expect(result.safetyStock).toBeGreaterThan(0);
      expect(result.reorderPoint).toBeGreaterThan(result.safetyStock);
      expect(result.avgDailyDemand).toBeGreaterThan(0);
    });

    it('should increase safety stock with higher service level', () => {
      const demandHistory = Array.from({ length: 60 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 50 + Math.random() * 20,
      }));

      const result90 = PredictiveMathUtil.calculateSafetyStock(
        demandHistory,
        7,
        2,
        0.9,
        0,
      );
      const result99 = PredictiveMathUtil.calculateSafetyStock(
        demandHistory,
        7,
        2,
        0.99,
        0,
      );

      expect(result99.safetyStock).toBeGreaterThan(result90.safetyStock);
    });
  });

  describe('calculateEOQ', () => {
    it('should calculate EOQ correctly', () => {
      const result = PredictiveMathUtil.calculateEOQ(10000, 50, 2);

      expect(result.eoq).toBeGreaterThan(0);
      expect(result.totalCost).toBeGreaterThan(0);
      expect(result.orderFrequency).toBeGreaterThan(0);
    });

    it('should throw error for invalid parameters', () => {
      expect(() => PredictiveMathUtil.calculateEOQ(0, 50, 2)).toThrow(
        'All parameters must be positive',
      );
      expect(() => PredictiveMathUtil.calculateEOQ(10000, -50, 2)).toThrow(
        'All parameters must be positive',
      );
      expect(() => PredictiveMathUtil.calculateEOQ(10000, 50, 0)).toThrow(
        'All parameters must be positive',
      );
    });
  });

  describe('simulateInventoryPolicy', () => {
    it('should simulate inventory policy and return metrics', () => {
      const demandHistory = Array.from({ length: 60 }, (_, i) => ({
        timestamp: new Date(2024, 0, i + 1),
        value: 50 + Math.random() * 10,
      }));

      const result = PredictiveMathUtil.simulateInventoryPolicy(
        demandHistory,
        7,
        200,
        500,
        1000,
        365,
        0.1,
        10,
        50,
      );

      expect(result.totalCost).toBeGreaterThan(0);
      expect(result.serviceLevel).toBeGreaterThanOrEqual(0);
      expect(result.serviceLevel).toBeLessThanOrEqual(100);
      expect(result.avgInventory).toBeGreaterThan(0);
      expect(result.stockoutDays).toBeGreaterThanOrEqual(0);
      expect(result.orderCount).toBeGreaterThan(0);
    });
  });

  describe('runWhatIfScenario', () => {
    it('should run what-if scenario analysis', () => {
      const baseParams = { price: 100, volume: 1000, cost: 60 };
      const scenarioParams = { price: 110 };

      const simulationFn = (params: Record<string, number>) =>
        (params.price - params.cost) * params.volume;

      const result = PredictiveMathUtil.runWhatIfScenario(
        baseParams,
        scenarioParams,
        simulationFn,
      );

      expect(result.baseResult).toBe(40000);
      expect(result.scenarioResult).toBe(50000);
      expect(result.difference).toBe(10000);
      expect(result.percentChange).toBe(25);
      expect(result.sensitivity.price).toBeCloseTo(0.25, 1);
    });
  });
});