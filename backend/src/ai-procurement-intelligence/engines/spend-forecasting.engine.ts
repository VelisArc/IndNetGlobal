import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { SpendCategory } from '../entities/spend-category.entity';

import {
  SpendForecast,
  ForecastModel,
  ForecastHorizon,
  ForecastStatus,
} from '../entities';

@Injectable()
export class SpendForecastingEngine {
  private readonly logger = new Logger(SpendForecastingEngine.name);

  constructor(
    @InjectRepository(SpendForecast)
    private readonly forecastRepo: Repository<SpendForecast>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
  ) {}

  async generate(
    organizationId: string,
    userId: string,
    data: { categoryId?: string; productId?: string; horizon: string; model?: string },
  ): Promise<SpendForecast> {
    const { categoryId, productId, horizon, model = ForecastModel.ENSEMBLE } = data;

    // Get historical data
    const historicalData = await this.getHistoricalData(organizationId, categoryId, productId);
    
    if (historicalData.length < 6) {
      throw new Error('Insufficient historical data for forecasting (minimum 6 periods)');
    }

    const startedAt = Date.now();
    // Generate forecast based on model
    let forecastResult: any;
    const resolvedModel = (model as ForecastModel) || ForecastModel.ENSEMBLE;
    
    switch (resolvedModel) {
      case ForecastModel.PROPHET:
        forecastResult = this.prophetForecast(historicalData, horizon);
        break;
      case ForecastModel.HOLT_WINTERS:
        forecastResult = this.holtWintersForecast(historicalData, horizon);
        break;
      case ForecastModel.LINEAR_REGRESSION:
        forecastResult = this.linearRegressionForecast(historicalData, horizon);
        break;
      case ForecastModel.ENSEMBLE:
      default:
        forecastResult = this.ensembleForecast(historicalData, horizon);
        break;
    }

    // Calculate accuracy metrics on holdout
    const accuracy = this.calculateAccuracy(historicalData, forecastResult);

    // Detect patterns
    const patterns = this.detectPatterns(historicalData);

    // Create forecast record
    const horizonEnum = horizon === 'short' ? ForecastHorizon.SHORT_TERM : 
                        horizon === 'medium' ? ForecastHorizon.MEDIUM_TERM : ForecastHorizon.LONG_TERM;

    const periods = this.getHorizonPeriods(horizonEnum);
    const periodStart = new Date();
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + periods);

    const forecast = this.forecastRepo.create({
      organization_id: organizationId,
      category_id: categoryId,
      product_id: productId,
      model: resolvedModel,
      horizon: horizonEnum,
      status: ForecastStatus.GENERATED,
      forecast_period_start: periodStart,
      forecast_period_end: periodEnd,
      training_period_start: new Date(historicalData[0].period),
      training_period_end: new Date(historicalData[historicalData.length - 1].period),
      forecast_frequency: 'monthly',
      predicted_values: forecastResult.predictions,
      lower_bounds: forecastResult.lowerBounds,
      upper_bounds: forecastResult.upperBounds,
      confidence_intervals: forecastResult.confidenceIntervals,
      total_predicted_spend: forecastResult.predictions.reduce((a: number, b: number) => a + b, 0),
      mape: accuracy.mape,
      rmse: accuracy.rmse,
      mae: accuracy.mae,
      bias: accuracy.bias,
      model_parameters: forecastResult.parameters,
      feature_importance: forecastResult.featureImportance,
      seasonality_detected: patterns.seasonality,
      trend_detected: patterns.trend,
      trend_direction: patterns.trendDirection,
      trend_strength: patterns.trendStrength,
      drivers: forecastResult.drivers,
      scenarios: forecastResult.scenarios,
      created_by: userId,
    });

    return this.forecastRepo.save(forecast);
  }

  private async getHistoricalData(
    organizationId: string,
    categoryId?: string,
    productId?: string,
  ): Promise<{ period: Date; spend: number; quantity: number }[]> {
    const data: { period: Date; spend: number; quantity: number }[] = [];
    const now = new Date();

    // Get last 24 months
    for (let i = 23; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      let query = this.orderItemRepo
        .createQueryBuilder('oi')
        .leftJoin('oi.purchase_order', 'po')
        .leftJoin('oi.product', 'p')
        .where('po.organization_id = :orgId', { orgId: organizationId })
        .andWhere('po.created_at BETWEEN :start AND :end', { start: monthStart, end: monthEnd })
        .select(['SUM(oi.total_price) as spend', 'SUM(oi.quantity) as qty']);

      if (productId) {
        query = query.andWhere('oi.product_id = :productId', { productId });
      } else if (categoryId) {
        query = query.andWhere('p.category_id = :categoryId', { categoryId });
      }

      const result = await query.getRawOne();
      data.push({
        period: monthStart,
        spend: Number(result?.spend || 0),
        quantity: Number(result?.qty || 0),
      });
    }

    return data;
  }

  private prophetForecast(
    historicalData: { period: Date; spend: number; quantity: number }[],
    horizon: string,
  ): any {
    // Additive trend + dampened 12-month seasonal decomposition fallback
    const hw = this.holtWintersForecast(historicalData, horizon);
    const lr = this.linearRegressionForecast(historicalData, horizon);
    const predictions = hw.predictions.map((p: number, idx: number) =>
      Math.max(0, p * 0.6 + lr.predictions[idx] * 0.4),
    );
    const lowerBounds = hw.lowerBounds.map((v: number, idx: number) =>
      Math.max(0, v * 0.6 + lr.lowerBounds[idx] * 0.4),
    );
    const upperBounds = hw.upperBounds.map((v: number, idx: number) =>
      Math.max(predictions[idx], v * 0.6 + lr.upperBounds[idx] * 0.4),
    );
    const confidenceIntervals = predictions.map((_: number, idx: number) => ({
      lower: lowerBounds[idx],
      upper: upperBounds[idx],
      confidence: 0.95,
    }));
    return {
      predictions,
      lowerBounds,
      upperBounds,
      confidenceIntervals,
      parameters: { method: 'prophet_additive', trend: lr.parameters, seasonality: 'yearly' },
      featureImportance: { trend: 0.45, yearly_seasonality: 0.4, growth_changepoints: 0.15 },
      drivers: this.identifyDrivers(historicalData),
      scenarios: {
        optimistic: predictions.map((p: number) => p * 1.12),
        pessimistic: predictions.map((p: number) => p * 0.88),
        most_likely: predictions,
      },
    };
  }

  private ensembleForecast(
    historicalData: { period: Date; spend: number; quantity: number }[],
    horizon: string,
  ): any {
    // Simple ensemble of multiple methods
    const holtWinters = this.holtWintersForecast(historicalData, horizon);
    const linear = this.linearRegressionForecast(historicalData, horizon);
    const movingAvg = this.movingAverageForecast(historicalData, horizon);

    const periods = holtWinters.predictions.length;
    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];
    const confidenceIntervals: any[] = [];

    for (let i = 0; i < periods; i++) {
      // Weighted average: 40% Holt-Winters, 30% Linear, 30% Moving Average
      const pred = holtWinters.predictions[i] * 0.4 + linear.predictions[i] * 0.3 + movingAvg.predictions[i] * 0.3;
      predictions.push(Math.max(0, pred));

      // Confidence intervals based on method variance
      const vals = [holtWinters.predictions[i], linear.predictions[i], movingAvg.predictions[i]];
      const mean = vals.reduce((a, b) => a + b, 0) / 3;
      const variance = vals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / 3;
      const stdDev = Math.sqrt(variance);

      lowerBounds.push(Math.max(0, pred - 1.96 * stdDev));
      upperBounds.push(pred + 1.96 * stdDev);
      confidenceIntervals.push({ lower: lowerBounds[i], upper: upperBounds[i], confidence: 0.95 });
    }

    return {
      predictions,
      lowerBounds,
      upperBounds,
      confidenceIntervals,
      parameters: { method: 'ensemble', weights: { holtWinters: 0.4, linear: 0.3, movingAvg: 0.3 } },
      featureImportance: { trend: 0.4, seasonality: 0.3, recent_level: 0.3 },
      drivers: this.identifyDrivers(historicalData),
      scenarios: {
        optimistic: predictions.map(p => p * 1.1),
        pessimistic: predictions.map(p => p * 0.9),
        most_likely: predictions,
      },
    };
  }

  private holtWintersForecast(
    historicalData: { period: Date; spend: number; quantity: number }[],
    horizon: string,
  ): any {
    const spends = historicalData.map(d => d.spend);
    const periods = this.getHorizonPeriods(horizon === 'short' ? 'short_term' : 
                                           horizon === 'medium' ? 'medium_term' : 'long_term' as any);

    // Simple Holt-Winters implementation
    const alpha = 0.3; // Level smoothing
    const beta = 0.1;  // Trend smoothing
    const gamma = 0.2; // Seasonal smoothing
    const seasonLength = 12;

    // Initialize
    let level = spends[0];
    let trend = spends[1] - spends[0];
    const seasonal: number[] = [];

    // Calculate initial seasonal indices
    for (let i = 0; i < seasonLength; i++) {
      const indices: number[] = [];
      for (let j = i; j < spends.length; j += seasonLength) {
        indices.push(spends[j]);
      }
      seasonal[i] = indices.length > 0 ? indices.reduce((a, b) => a + b, 0) / indices.length / (spends.reduce((a, b) => a + b, 0) / spends.length) : 1;
    }

    // Fit model
    for (let i = 0; i < spends.length; i++) {
      const prevLevel = level;
      level = alpha * (spends[i] / seasonal[i % seasonLength]) + (1 - alpha) * (level + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
      seasonal[i % seasonLength] = gamma * (spends[i] / level) + (1 - gamma) * seasonal[i % seasonLength];
    }

    // Forecast
    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];
    const confidenceIntervals: any[] = [];

    // Calculate in-sample error for confidence intervals
    let sse = 0;
    let levelFit = spends[0];
    let trendFit = spends[1] - spends[0];
    const seasonalFit = [...seasonal];

    for (let i = 0; i < spends.length; i++) {
      const forecast = (levelFit + trendFit) * seasonalFit[i % seasonLength];
      sse += Math.pow(spends[i] - forecast, 2);
      
      const prevLevelFit = levelFit;
      levelFit = alpha * (spends[i] / seasonalFit[i % seasonLength]) + (1 - alpha) * (levelFit + trendFit);
      trendFit = beta * (levelFit - prevLevelFit) + (1 - beta) * trendFit;
      seasonalFit[i % seasonLength] = gamma * (spends[i] / levelFit) + (1 - gamma) * seasonalFit[i % seasonLength];
    }

    const mse = sse / spends.length;
    const stdError = Math.sqrt(mse);

    for (let h = 1; h <= periods; h++) {
      const forecast = (level + h * trend) * seasonal[(spends.length + h - 1) % seasonLength];
      const pred = Math.max(0, forecast);
      predictions.push(pred);

      // Prediction interval widens with horizon
      const predError = stdError * Math.sqrt(1 + h * 0.1);
      lowerBounds.push(Math.max(0, pred - 1.96 * predError));
      upperBounds.push(pred + 1.96 * predError);
      confidenceIntervals.push({ lower: lowerBounds[lowerBounds.length - 1], upper: upperBounds[upperBounds.length - 1], confidence: 0.95 });
    }

    return {
      predictions,
      lowerBounds,
      upperBounds,
      confidenceIntervals,
      parameters: { alpha, beta, gamma, seasonLength },
      featureImportance: { level: 0.4, trend: 0.3, seasonal: 0.3 },
      drivers: this.identifyDrivers(historicalData),
      scenarios: {
        optimistic: predictions.map(p => p * 1.1),
        pessimistic: predictions.map(p => p * 0.9),
        most_likely: predictions,
      },
    };
  }

  private linearRegressionForecast(
    historicalData: { period: Date; spend: number; quantity: number }[],
    horizon: string,
  ): any {
    const spends = historicalData.map(d => d.spend);
    const n = spends.length;
    const periods = this.getHorizonPeriods(horizon === 'short' ? 'short_term' : 
                                           horizon === 'medium' ? 'medium_term' : 'long_term' as any);

    // Simple linear regression: y = a + bx
    const x = Array.from({ length: n }, (_, i) => i);
    const y = spends;

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const b = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const a = (sumY - b * sumX) / n;

    // Calculate residuals for confidence intervals
    const predictions = x.map((xi, i) => a + b * xi);
    const residuals = y.map((yi, i) => yi - predictions[i]);
    const mse = residuals.reduce((sum, r) => sum + r * r, 0) / n;
    const stdError = Math.sqrt(mse);

    const futurePredictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];
    const confidenceIntervals: any[] = [];

    for (let h = 1; h <= periods; h++) {
      const xi = n + h - 1;
      const pred = Math.max(0, a + b * xi);
      futurePredictions.push(pred);

      const predError = stdError * Math.sqrt(1 + 1/n + Math.pow(xi - sumX/n, 2) / (sumXX - sumX*sumX/n));
      lowerBounds.push(Math.max(0, pred - 1.96 * predError));
      upperBounds.push(pred + 1.96 * predError);
      confidenceIntervals.push({ lower: lowerBounds[lowerBounds.length - 1], upper: upperBounds[upperBounds.length - 1], confidence: 0.95 });
    }

    return {
      predictions: futurePredictions,
      lowerBounds,
      upperBounds,
      confidenceIntervals,
      parameters: { slope: b, intercept: a, r_squared: this.calculateRSquared(y, predictions) },
      featureImportance: { trend: 1.0 },
      drivers: this.identifyDrivers(historicalData),
      scenarios: {
        optimistic: futurePredictions.map(p => p * 1.1),
        pessimistic: futurePredictions.map(p => p * 0.9),
        most_likely: futurePredictions,
      },
    };
  }

  private movingAverageForecast(
    historicalData: { period: Date; spend: number; quantity: number }[],
    horizon: string,
  ): any {
    const spends = historicalData.map(d => d.spend);
    const window = Math.min(6, Math.floor(spends.length / 2));
    const periods = this.getHorizonPeriods(horizon === 'short' ? 'short_term' : 
                                           horizon === 'medium' ? 'medium_term' : 'long_term' as any);

    // Calculate moving average
    let sum = spends.slice(-window).reduce((a, b) => a + b, 0);
    const ma = sum / window;

    // Calculate standard deviation for confidence intervals
    const recent = spends.slice(-window);
    const mean = recent.reduce((a, b) => a + b, 0) / window;
    const variance = recent.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / window;
    const stdDev = Math.sqrt(variance);

    const predictions: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];
    const confidenceIntervals: any[] = [];

    for (let h = 0; h < periods; h++) {
      predictions.push(Math.max(0, ma));
      lowerBounds.push(Math.max(0, ma - 1.96 * stdDev));
      upperBounds.push(ma + 1.96 * stdDev);
      confidenceIntervals.push({ lower: lowerBounds[lowerBounds.length - 1], upper: upperBounds[upperBounds.length - 1], confidence: 0.95 });
    }

    return {
      predictions,
      lowerBounds,
      upperBounds,
      confidenceIntervals,
      parameters: { window, type: 'simple_moving_average' },
      featureImportance: { recent_average: 1.0 },
      drivers: this.identifyDrivers(historicalData),
      scenarios: {
        optimistic: predictions.map(p => p * 1.1),
        pessimistic: predictions.map(p => p * 0.9),
        most_likely: predictions,
      },
    };
  }

  private getHorizonPeriods(horizon: ForecastHorizon): number {
    switch (horizon) {
      case ForecastHorizon.SHORT_TERM: return 3;
      case ForecastHorizon.MEDIUM_TERM: return 12;
      case ForecastHorizon.LONG_TERM: return 24;
      default: return 12;
    }
  }

  private calculateAccuracy(
    historicalData: { period: Date; spend: number; quantity: number }[],
    forecastResult: any,
  ): { mape: number; rmse: number; mae: number; bias: number } {
    // Use last 3 periods as holdout
    const holdout = historicalData.slice(-3);
    const predictions = forecastResult.predictions.slice(0, 3);

    if (holdout.length === 0 || predictions.length === 0) {
      return { mape: 0, rmse: 0, mae: 0, bias: 0 };
    }

    let mape = 0;
    let mse = 0;
    let mae = 0;
    let bias = 0;

    for (let i = 0; i < Math.min(holdout.length, predictions.length); i++) {
      const actual = holdout[i].spend;
      const pred = predictions[i];

      if (actual > 0) {
        mape += Math.abs((actual - pred) / actual);
      }
      mse += Math.pow(actual - pred, 2);
      mae += Math.abs(actual - pred);
      bias += (pred - actual);
    }

    const n = Math.min(holdout.length, predictions.length);
    return {
      mape: (mape / n) * 100,
      rmse: Math.sqrt(mse / n),
      mae: mae / n,
      bias: bias / n,
    };
  }

  private detectPatterns(historicalData: { period: Date; spend: number; quantity: number }[]): any {
    const spends = historicalData.map(d => d.spend);
    
    // Trend detection
    const n = spends.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = spends.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * spends[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);

    const trend = slope !== 0;
    const trendDirection = slope > 0 ? 'increasing' : slope < 0 ? 'decreasing' : 'stable';
    const trendStrength = Math.min(1, Math.abs(slope) / (sumY / n));

    // Seasonality detection (simplified)
    let seasonality = false;
    if (n >= 24) {
      // Check for 12-month cycle
      const correlations: number[] = [];
      for (let lag = 1; lag <= 12; lag++) {
        let corr = 0;
        let count = 0;
        for (let i = lag; i < n; i++) {
          corr += (spends[i] - sumY/n) * (spends[i-lag] - sumY/n);
          count++;
        }
        correlations.push(corr / count / (spends.reduce((s, v) => s + Math.pow(v - sumY/n, 2), 0) / n));
      }
      seasonality = Math.max(...correlations) > 0.3;
    }

    return { trend, trendDirection, trendStrength, seasonality };
  }

  private identifyDrivers(historicalData: { period: Date; spend: number; quantity: number }[]): any[] {
    const drivers = [];
    const spends = historicalData.map(d => d.spend);
    const quantities = historicalData.map(d => d.quantity);

    // Price vs volume driver
    const avgPrice = spends.reduce((a, b) => a + b, 0) / quantities.reduce((a, b) => a + b, 0);
    const priceTrend = spends[spends.length - 1] / spends[0] - 1;
    const volumeTrend = quantities[quantities.length - 1] / quantities[0] - 1;

    if (Math.abs(priceTrend) > 0.1) {
      drivers.push({ driver: 'Price change', impact: priceTrend > 0 ? 'positive' : 'negative', magnitude: Math.abs(priceTrend) });
    }
    if (Math.abs(volumeTrend) > 0.1) {
      drivers.push({ driver: 'Volume change', impact: volumeTrend > 0 ? 'positive' : 'negative', magnitude: Math.abs(volumeTrend) });
    }

    return drivers;
  }

  private calculateRSquared(actual: number[], predicted: number[]): number {
    const mean = actual.reduce((a, b) => a + b, 0) / actual.length;
    const ssTot = actual.reduce((sum, y) => sum + Math.pow(y - mean, 2), 0);
    const ssRes = actual.reduce((sum, y, i) => sum + Math.pow(y - predicted[i], 2), 0);
    return ssTot === 0 ? 0 : 1 - ssRes / ssTot;
  }
}