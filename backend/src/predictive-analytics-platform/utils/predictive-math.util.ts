import { Logger } from '@nestjs/common';

export interface TimeSeriesPoint {
  timestamp: Date;
  value: number;
}

export interface ForecastResult {
  predictions: number[];
  lowerBounds: number[];
  upperBounds: number[];
  mape?: number;
  bias?: number;
  modelInfo: Record<string, any>;
}

export interface HoltWintersParams {
  alpha: number;
  beta: number;
  gamma: number;
  seasonLength: number;
}

export interface DemandForecastConfig {
  method: 'holt_winters' | 'arima' | 'prophet' | 'ml';
  seasonality: 'none' | 'additive' | 'multiplicative';
  seasonLength: number;
  horizon: number;
  confidenceLevel: number;
}

export interface AnomalyDetectionConfig {
  method: 'zscore' | 'iqr' | 'isolation_forest' | 'statistical';
  threshold: number;
  windowSize: number;
  minPeriods: number;
}

export interface PriceElasticityResult {
  elasticity: number;
  confidence: number;
  optimalPrice: number;
  currentPrice: number;
  expectedVolumeChange: number;
  expectedRevenueChange: number;
}

export interface RiskScoreComponents {
  deliveryRisk: number;
  qualityRisk: number;
  financialRisk: number;
  complianceRisk: number;
  operationalRisk: number;
  reputationalRisk: number;
  concentrationRisk: number;
  weights?: Record<string, number>;
}

export class PredictiveMathUtil {
  private static readonly logger = new Logger(PredictiveMathUtil.name);

  static holtWintersForecast(
    data: TimeSeriesPoint[],
    config: DemandForecastConfig,
  ): ForecastResult {
    if (data.length < config.seasonLength * 2) {
      throw new Error(
        `Insufficient data: need at least ${config.seasonLength * 2} points for Holt-Winters`,
      );
    }

    const values = data.map((d) => d.value);
    const { alpha, beta, gamma, seasonLength } = this.initializeHoltWintersParams(
      values,
      config.seasonLength,
    );

    const level = new Array(values.length);
    const trend = new Array(values.length);
    const seasonal = new Array(values.length);
    const fitted = new Array(values.length);

    level[0] = values[0];
    trend[0] = this.calculateInitialTrend(values, seasonLength);

    for (let i = 0; i < seasonLength; i++) {
      seasonal[i] = values[i] / level[0];
    }

    for (let i = 1; i < values.length; i++) {
      const sIdx = i % seasonLength;
      level[i] = alpha * (values[i] / seasonal[sIdx]) + (1 - alpha) * (level[i - 1] + trend[i - 1]);
      trend[i] = beta * (level[i] - level[i - 1]) + (1 - beta) * trend[i - 1];
      seasonal[i] = gamma * (values[i] / level[i]) + (1 - gamma) * seasonal[sIdx];
      fitted[i] = (level[i - 1] + trend[i - 1]) * seasonal[sIdx];
    }

    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];

    const lastLevel = level[level.length - 1];
    const lastTrend = trend[trend.length - 1];

    for (let h = 1; h <= config.horizon; h++) {
      const sIdx = (values.length + h - 1) % seasonLength;
      const forecast = (lastLevel + h * lastTrend) * seasonal[sIdx];
      predictions.push(Math.max(0, forecast));

      const residualStd = this.calculateResidualStd(values, fitted);
      const margin = 1.96 * residualStd * Math.sqrt(1 + h * 0.1);
      lowerBounds.push(Math.max(0, forecast - margin));
      upperBounds.push(forecast + margin);
    }

    const mape = this.calculateMAPE(values.slice(1), fitted.slice(1));
    const bias = this.calculateBias(values.slice(1), fitted.slice(1));

    return {
      predictions,
      lowerBounds,
      upperBounds,
      mape,
      bias,
      modelInfo: { alpha, beta, gamma, seasonLength, method: 'holt_winters' },
    };
  }

  static movingAverageForecast(
    data: TimeSeriesPoint[],
    window: number,
    horizon: number,
  ): ForecastResult {
    const values = data.map((d) => d.value);
    if (values.length < window) {
      throw new Error(`Insufficient data: need at least ${window} points`);
    }

    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];

    let currentWindow = [...values.slice(-window)];

    for (let h = 0; h < horizon; h++) {
      const forecast = currentWindow.reduce((a, b) => a + b, 0) / window;
      predictions.push(Math.max(0, forecast));

      const std = this.calculateStd(currentWindow);
      const margin = 1.96 * std;
      lowerBounds.push(Math.max(0, forecast - margin));
      upperBounds.push(forecast + margin);

      currentWindow.push(forecast);
      currentWindow.shift();
    }

    const fitted = values.slice(window).map((_, i) => {
      const windowStart = i;
      const windowEnd = i + window;
      return values.slice(windowStart, windowEnd).reduce((a, b) => a + b, 0) / window;
    });

    const mape = this.calculateMAPE(values.slice(window), fitted);
    const bias = this.calculateBias(values.slice(window), fitted);

    return {
      predictions,
      lowerBounds,
      upperBounds,
      mape,
      bias,
      modelInfo: { window, method: 'moving_average' },
    };
  }

  static exponentialSmoothingForecast(
    data: TimeSeriesPoint[],
    alpha: number,
    horizon: number,
  ): ForecastResult {
    const values = data.map((d) => d.value);
    if (values.length === 0) {
      throw new Error('No data provided');
    }

    const level = new Array(values.length);
    level[0] = values[0];

    for (let i = 1; i < values.length; i++) {
      level[i] = alpha * values[i] + (1 - alpha) * level[i - 1];
    }

    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];

    const lastLevel = level[level.length - 1];
    const residualStd = this.calculateResidualStd(
      values.slice(1),
      level.slice(0, -1),
    );

    for (let h = 1; h <= horizon; h++) {
      predictions.push(Math.max(0, lastLevel));
      const margin = 1.96 * residualStd * Math.sqrt(1 + h * 0.1);
      lowerBounds.push(Math.max(0, lastLevel - margin));
      upperBounds.push(lastLevel + margin);
    }

    const mape = this.calculateMAPE(values.slice(1), level.slice(0, -1));
    const bias = this.calculateBias(values.slice(1), level.slice(0, -1));

    return {
      predictions,
      lowerBounds,
      upperBounds,
      mape,
      bias,
      modelInfo: { alpha, method: 'exponential_smoothing' },
    };
  }

  static detectAnomaliesZScore(
    data: TimeSeriesPoint[],
    config: AnomalyDetectionConfig,
  ): Array<{ index: number; timestamp: Date; value: number; score: number; isAnomaly: boolean }> {
    const values = data.map((d) => d.value);
    const results = [];

    for (let i = config.minPeriods; i < values.length; i++) {
      const window = values.slice(Math.max(0, i - config.windowSize), i);
      if (window.length < config.minPeriods) {
        results.push({
          index: i,
          timestamp: data[i].timestamp,
          value: values[i],
          score: 0,
          isAnomaly: false,
        });
        continue;
      }

      const mean = window.reduce((a, b) => a + b, 0) / window.length;
      const std = this.calculateStd(window);

      if (std === 0) {
        results.push({
          index: i,
          timestamp: data[i].timestamp,
          value: values[i],
          score: 0,
          isAnomaly: false,
        });
        continue;
      }

      const zScore = Math.abs((values[i] - mean) / std);
      results.push({
        index: i,
        timestamp: data[i].timestamp,
        value: values[i],
        score: zScore,
        isAnomaly: zScore > config.threshold,
      });
    }

    return results;
  }

  static detectAnomaliesIQR(
    data: TimeSeriesPoint[],
    config: AnomalyDetectionConfig,
  ): Array<{ index: number; timestamp: Date; value: number; score: number; isAnomaly: boolean }> {
    const values = data.map((d) => d.value);
    const results = [];

    for (let i = config.minPeriods; i < values.length; i++) {
      const window = values.slice(Math.max(0, i - config.windowSize), i);
      if (window.length < config.minPeriods) {
        results.push({
          index: i,
          timestamp: data[i].timestamp,
          value: values[i],
          score: 0,
          isAnomaly: false,
        });
        continue;
      }

      const sorted = [...window].sort((a, b) => a - b);
      const q1 = sorted[Math.floor(sorted.length * 0.25)];
      const q3 = sorted[Math.floor(sorted.length * 0.75)];
      const iqr = q3 - q1;
      const lowerBound = q1 - 1.5 * iqr;
      const upperBound = q3 + 1.5 * iqr;

      const isAnomaly = values[i] < lowerBound || values[i] > upperBound;
      const score = isAnomaly
        ? Math.max(
            (lowerBound - values[i]) / Math.max(1, Math.abs(lowerBound)),
            (values[i] - upperBound) / Math.max(1, Math.abs(upperBound)),
          )
        : 0;

      results.push({
        index: i,
        timestamp: data[i].timestamp,
        value: values[i],
        score,
        isAnomaly,
      });
    }

    return results;
  }

  static calculatePriceElasticity(
    priceHistory: Array<{ price: number; quantity: number; timestamp: Date }>,
  ): PriceElasticityResult {
    if (priceHistory.length < 3) {
      throw new Error('Need at least 3 data points for elasticity calculation');
    }

    const sorted = [...priceHistory].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const prices = sorted.map((p) => Math.log(p.price));
    const quantities = sorted.map((p) => Math.log(p.quantity));

    const n = prices.length;
    const sumX = prices.reduce((a, b) => a + b, 0);
    const sumY = quantities.reduce((a, b) => a + b, 0);
    const sumXY = prices.reduce((sum, x, i) => sum + x * quantities[i], 0);
    const sumX2 = prices.reduce((sum, x) => sum + x * x, 0);

    const elasticity = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

    const meanX = sumX / n;
    const meanY = sumY / n;
    const ssRes = quantities.reduce(
      (sum, y, i) => sum + Math.pow(y - (elasticity * prices[i] + meanY - elasticity * meanX), 2),
      0,
    );
    const ssTot = quantities.reduce((sum, y) => sum + Math.pow(y - meanY, 2), 0);
    const rSquared = 1 - ssRes / ssTot;

    const currentPrice = sorted[sorted.length - 1].price;
    const currentQuantity = sorted[sorted.length - 1].quantity;

    const optimalPrice = this.findOptimalPrice(elasticity, currentPrice, currentQuantity);
    const expectedVolumeChange = Math.pow(optimalPrice / currentPrice, elasticity) - 1;
    const expectedRevenueChange =
      (1 + expectedVolumeChange) * (optimalPrice / currentPrice) - 1;

    return {
      elasticity,
      confidence: Math.max(0, Math.min(1, rSquared)),
      optimalPrice,
      currentPrice,
      expectedVolumeChange: expectedVolumeChange * 100,
      expectedRevenueChange: expectedRevenueChange * 100,
    };
  }

  static calculateSupplierRiskScore(components: RiskScoreComponents): {
    totalScore: number;
    riskLevel: string;
    breakdown: Record<string, number>;
  } {
    const weights = {
      deliveryRisk: components.weights.deliveryRisk ?? 0.25,
      qualityRisk: components.weights.qualityRisk ?? 0.2,
      financialRisk: components.weights.financialRisk ?? 0.15,
      complianceRisk: components.weights.complianceRisk ?? 0.15,
      operationalRisk: components.weights.operationalRisk ?? 0.1,
      reputationalRisk: components.weights.reputationalRisk ?? 0.1,
      concentrationRisk: components.weights.concentrationRisk ?? 0.05,
    };

    const totalScore = Math.round(
      components.deliveryRisk * weights.deliveryRisk +
        components.qualityRisk * weights.qualityRisk +
        components.financialRisk * weights.financialRisk +
        components.complianceRisk * weights.complianceRisk +
        components.operationalRisk * weights.operationalRisk +
        components.reputationalRisk * weights.reputationalRisk +
        components.concentrationRisk * weights.concentrationRisk,
    );

    let riskLevel = 'low';
    if (totalScore >= 80) riskLevel = 'critical';
    else if (totalScore >= 60) riskLevel = 'high';
    else if (totalScore >= 40) riskLevel = 'medium';
    else if (totalScore >= 20) riskLevel = 'low';

    return {
      totalScore: Math.min(100, Math.max(0, totalScore)),
      riskLevel,
      breakdown: {
        deliveryRisk: components.deliveryRisk,
        qualityRisk: components.qualityRisk,
        financialRisk: components.financialRisk,
        complianceRisk: components.complianceRisk,
        operationalRisk: components.operationalRisk,
        reputationalRisk: components.reputationalRisk,
        concentrationRisk: components.concentrationRisk,
      },
    };
  }

  static calculateSafetyStock(
    demandHistory: TimeSeriesPoint[],
    leadTimeDays: number,
    leadTimeStdDev: number,
    serviceLevel: number,
    reviewPeriodDays: number = 0,
  ): { safetyStock: number; reorderPoint: number; avgDailyDemand: number } {
    const values = demandHistory.map((d) => d.value);
    const avgDailyDemand = values.reduce((a, b) => a + b, 0) / values.length;
    const demandStdDev = this.calculateStd(values);

    const zScore = this.getZScoreForServiceLevel(serviceLevel);

    const combinedVariance =
      leadTimeDays * demandStdDev * demandStdDev +
      avgDailyDemand * avgDailyDemand * leadTimeStdDev * leadTimeStdDev;

    const safetyStock = zScore * Math.sqrt(combinedVariance);

    const reviewPeriod = reviewPeriodDays > 0 ? reviewPeriodDays : leadTimeDays;
    const reorderPoint = avgDailyDemand * reviewPeriod + safetyStock;

    return {
      safetyStock: Math.max(0, Math.round(safetyStock)),
      reorderPoint: Math.max(0, Math.round(reorderPoint)),
      avgDailyDemand: Math.round(avgDailyDemand * 100) / 100,
    };
  }

  static calculateEOQ(
    annualDemand: number,
    orderingCost: number,
    holdingCostPerUnit: number,
  ): { eoq: number; totalCost: number; orderFrequency: number } {
    if (annualDemand <= 0 || orderingCost <= 0 || holdingCostPerUnit <= 0) {
      throw new Error('All parameters must be positive');
    }

    const eoq = Math.sqrt((2 * annualDemand * orderingCost) / holdingCostPerUnit);
    const orderFrequency = annualDemand / eoq;
    const totalCost = (annualDemand / eoq) * orderingCost + (eoq / 2) * holdingCostPerUnit;

    return {
      eoq: Math.round(eoq),
      totalCost: Math.round(totalCost * 100) / 100,
      orderFrequency: Math.round(orderFrequency * 100) / 100,
    };
  }

  static simulateInventoryPolicy(
    demandHistory: TimeSeriesPoint[],
    leadTimeDays: number,
    reorderPoint: number,
    orderQuantity: number,
    initialStock: number,
    simulationDays: number,
    holdingCostPerUnitPerDay: number,
    stockoutCostPerUnit: number,
    orderingCost: number,
  ): {
    totalCost: number;
    serviceLevel: number;
    avgInventory: number;
    stockoutDays: number;
    orderCount: number;
  } {
    const values = demandHistory.map((d) => d.value);
    const avgDemand = values.reduce((a, b) => a + b, 0) / values.length;
    const demandStd = this.calculateStd(values);

    let stock = initialStock;
    let onOrder = 0;
    let orderArrivalDay = -1;
    let totalHoldingCost = 0;
    let totalStockoutCost = 0;
    let totalOrderingCost = 0;
    let stockoutDays = 0;
    let orderCount = 0;
    let daysWithStock = 0;

    for (let day = 0; day < simulationDays; day++) {
      const dailyDemand = Math.max(0, this.sampleFromDistribution(avgDemand, demandStd));
      stock -= dailyDemand;

      if (stock < 0) {
        totalStockoutCost += Math.abs(stock) * stockoutCostPerUnit;
        stockoutDays++;
        stock = 0;
      } else {
        daysWithStock++;
      }

      totalHoldingCost += stock * holdingCostPerUnitPerDay;

      if (day === orderArrivalDay && onOrder > 0) {
        stock += onOrder;
        onOrder = 0;
        orderArrivalDay = -1;
      }

      if (stock <= reorderPoint && onOrder === 0) {
        onOrder = orderQuantity;
        orderArrivalDay = day + leadTimeDays;
        totalOrderingCost += orderingCost;
        orderCount++;
      }
    }

    const serviceLevel = daysWithStock / simulationDays;
    const avgInventory = initialStock / 2 + orderQuantity / 2;

    return {
      totalCost: Math.round((totalHoldingCost + totalStockoutCost + totalOrderingCost) * 100) / 100,
      serviceLevel: Math.round(serviceLevel * 10000) / 100,
      avgInventory: Math.round(avgInventory * 100) / 100,
      stockoutDays,
      orderCount,
    };
  }

  static runWhatIfScenario(
    baseParams: Record<string, number>,
    scenarioParams: Record<string, number>,
    simulationFn: (params: Record<string, number>) => number,
  ): {
    baseResult: number;
    scenarioResult: number;
    difference: number;
    percentChange: number;
    sensitivity: Record<string, number>;
  } {
    const baseResult = simulationFn(baseParams);
    const scenarioResult = simulationFn({ ...baseParams, ...scenarioParams });

    const sensitivity: Record<string, number> = {};
    for (const key of Object.keys(scenarioParams)) {
      const testParams = { ...baseParams };
      testParams[key] = scenarioParams[key];
      const testResult = simulationFn(testParams);
      sensitivity[key] = baseResult !== 0 ? (testResult - baseResult) / baseResult : 0;
    }

    return {
      baseResult,
      scenarioResult,
      difference: scenarioResult - baseResult,
      percentChange: baseResult !== 0 ? ((scenarioResult - baseResult) / baseResult) * 100 : 0,
      sensitivity,
    };
  }

  private static initializeHoltWintersParams(
    values: number[],
    seasonLength: number,
  ): HoltWintersParams {
    let alpha = 0.3;
    let beta = 0.1;
    let gamma = 0.1;

    let bestMAPE = Infinity;

    for (const a of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      for (const b of [0.05, 0.1, 0.15, 0.2]) {
        for (const g of [0.05, 0.1, 0.15, 0.2]) {
          try {
            const result = this.testHoltWinters(values, seasonLength, a, b, g);
            if (result.mape && result.mape < bestMAPE) {
              bestMAPE = result.mape;
              alpha = a;
              beta = b;
              gamma = g;
            }
          } catch {
            continue;
          }
        }
      }
    }

    return { alpha, beta, gamma, seasonLength };
  }

  private static testHoltWinters(
    values: number[],
    seasonLength: number,
    alpha: number,
    beta: number,
    gamma: number,
  ): ForecastResult {
    const level = new Array(values.length);
    const trend = new Array(values.length);
    const seasonal = new Array(values.length);
    const fitted = new Array(values.length);

    level[0] = values[0];
    trend[0] = this.calculateInitialTrend(values, seasonLength);

    for (let i = 0; i < seasonLength; i++) {
      seasonal[i] = values[i] / level[0];
    }

    for (let i = 1; i < values.length; i++) {
      const sIdx = i % seasonLength;
      level[i] = alpha * (values[i] / seasonal[sIdx]) + (1 - alpha) * (level[i - 1] + trend[i - 1]);
      trend[i] = beta * (level[i] - level[i - 1]) + (1 - beta) * trend[i - 1];
      seasonal[i] = gamma * (values[i] / level[i]) + (1 - gamma) * seasonal[sIdx];
      fitted[i] = (level[i - 1] + trend[i - 1]) * seasonal[sIdx];
    }

    const mape = this.calculateMAPE(values.slice(1), fitted.slice(1));
    return { predictions: [], lowerBounds: [], upperBounds: [], mape, bias: 0, modelInfo: {} };
  }

  private static calculateInitialTrend(values: number[], seasonLength: number): number {
    let sum = 0;
    for (let i = 0; i < seasonLength && i + seasonLength < values.length; i++) {
      sum += (values[i + seasonLength] - values[i]) / seasonLength;
    }
    return sum / Math.min(seasonLength, values.length - seasonLength);
  }

  private static calculateResidualStd(actual: number[], predicted: number[]): number {
    const residuals = actual.map((a, i) => a - (predicted[i] ?? 0));
    return this.calculateStd(residuals);
  }

  private static calculateStd(values: number[]): number {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  private static calculateMAPE(actual: number[], predicted: number[]): number {
    if (actual.length !== predicted.length || actual.length === 0) return 0;
    const validPairs = actual
      .map((a, i) => ({ a, p: predicted[i] }))
      .filter(({ a }) => a !== 0);
    if (validPairs.length === 0) return 0;
    return (
      (validPairs.reduce((sum, { a, p }) => sum + Math.abs((a - p) / a), 0) / validPairs.length) *
      100
    );
  }

  private static calculateBias(actual: number[], predicted: number[]): number {
    if (actual.length !== predicted.length || actual.length === 0) return 0;
    return (
      (actual.reduce((sum, a, i) => sum + (a - (predicted[i] ?? 0)), 0) / actual.length) * 100
    );
  }

  private static findOptimalPrice(
    elasticity: number,
    currentPrice: number,
    currentQuantity: number,
  ): number {
    if (elasticity >= -1) {
      return currentPrice * 1.1;
    }

    const optimalPrice = (currentPrice * elasticity) / (1 + elasticity);
    return Math.max(currentPrice * 0.5, Math.min(currentPrice * 2, optimalPrice));
  }

  private static getZScoreForServiceLevel(serviceLevel: number): number {
    const zScores: Record<number, number> = {
      0.5: 0,
      0.6: 0.253,
      0.7: 0.524,
      0.75: 0.674,
      0.8: 0.842,
      0.85: 1.036,
      0.9: 1.282,
      0.95: 1.645,
      0.975: 1.96,
      0.99: 2.326,
      0.995: 2.576,
      0.999: 3.09,
    };

    const levels = Object.keys(zScores).map(Number).sort((a, b) => a - b);
    for (let i = 0; i < levels.length - 1; i++) {
      if (serviceLevel >= levels[i] && serviceLevel <= levels[i + 1]) {
        const t = (serviceLevel - levels[i]) / (levels[i + 1] - levels[i]);
        return zScores[levels[i]] + t * (zScores[levels[i + 1]] - zScores[levels[i]]);
      }
    }
    return serviceLevel >= 0.999 ? 3.09 : 0;
  }

  private static sampleFromDistribution(mean: number, std: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * std;
  }
}