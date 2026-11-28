import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, MoreThan } from 'typeorm';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Quote } from '../../procurement/entities/quote.entity';
import { QuoteRequest } from '../../procurement/entities/quote-request.entity';
import { InventoryItem, Warehouse } from '../../inventory/entities';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Category } from '../../catalog/entities/category.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface DemandForecastRequest {
  product_id: string;
  horizon_days: number;
  include_seasonality: boolean;
  confidence_level?: number;
}

export interface DemandForecastResult {
  product_id: string;
  product_name: string;
  forecast_period: { start: Date; end: Date };
  predictions: DemandPrediction[];
  model_info: ModelInfo;
  seasonality: SeasonalityInfo;
  recommendations: string[];
}

export interface DemandPrediction {
  date: Date;
  predicted_demand: number;
  lower_bound: number;
  upper_bound: number;
  confidence: number;
}

export interface ModelInfo {
  model_type: string;
  training_data_points: number;
  accuracy_metrics: { mape: number; rmse: number; mae: number };
  last_trained: Date;
  features_used: string[];
}

export interface SeasonalityInfo {
  has_seasonality: boolean;
  seasonal_periods: number[];
  seasonal_strength: number;
  peak_months: number[];
  trough_months: number[];
}

export interface PriceForecastRequest {
  product_id?: string;
  category_id?: string;
  component_name?: string;
  horizon_days: number;
  include_supplier_analysis: boolean;
}

export interface PriceForecastResult {
  predictions: PricePrediction[];
  trend_analysis: TrendAnalysis;
  supplier_price_analysis: SupplierPriceAnalysis[];
  market_factors: MarketFactor[];
  recommendations: string[];
}

export interface PricePrediction {
  date: Date;
  predicted_price: number;
  lower_bound: number;
  upper_bound: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  confidence: number;
}

export interface TrendAnalysis {
  overall_trend: 'bullish' | 'bearish' | 'sideways';
  trend_strength: number;
  support_level: number;
  resistance_level: number;
  key_drivers: string[];
}

export interface SupplierPriceAnalysis {
  supplier_id: string;
  supplier_name: string;
  current_price: number;
  predicted_price: number;
  price_trajectory: 'increasing' | 'decreasing' | 'stable';
  competitiveness: 'competitive' | 'average' | 'expensive';
}

export interface MarketFactor {
  factor: string;
  impact: 'positive' | 'negative' | 'neutral';
  magnitude: number;
  description: string;
}

export interface SupplierRiskForecastRequest {
  supplier_id: string;
  horizon_days: number;
}

export interface SupplierRiskForecastResult {
  supplier_id: string;
  supplier_name: string;
  current_risk_score: number;
  predicted_risk_score: number;
  risk_trajectory: 'improving' | 'stable' | 'deteriorating';
  risk_factors: PredictedRiskFactor[];
  early_warnings: EarlyWarning[];
  recommended_actions: string[];
}

export interface PredictedRiskFactor {
  factor: string;
  current_impact: number;
  predicted_impact: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  timeline_days: number;
}

export interface EarlyWarning {
  indicator: string;
  threshold: number;
  current_value: number;
  predicted_breach_date: Date | null;
  severity: 'low' | 'medium' | 'high';
}

export interface InventoryOptimizationRequest {
  warehouse_ids?: string[];
  product_ids?: string[];
  service_level_target?: number;
}

export interface InventoryOptimizationResult {
  recommendations: InventoryRecommendation[];
  summary: OptimizationSummary;
  total_potential_savings: number;
}

export interface InventoryRecommendation {
  product_id: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  current_stock: number;
  recommended_stock: number;
  reorder_point: number;
  reorder_quantity: number;
  safety_stock: number;
  service_level: number;
  carrying_cost: number;
  stockout_risk: 'low' | 'medium' | 'high';
  action: 'increase' | 'decrease' | 'maintain' | 'urgent_reorder';
  reasoning: string;
}

export interface OptimizationSummary {
  total_skus_analyzed: number;
  skus_needing_action: number;
  potential_stockout_prevention: number;
  potential_carrying_cost_reduction: number;
  avg_service_level_improvement: number;
}

export interface LeadTimePredictionRequest {
  supplier_id: string;
  product_id?: string;
  order_quantity?: number;
  destination_country?: string;
}

export interface LeadTimePredictionResult {
  supplier_id: string;
  supplier_name: string;
  predicted_lead_time_days: number;
  confidence_interval: { lower: number; upper: number };
  factors: LeadTimeFactor[];
  risk_assessment: LeadTimeRisk;
  recommendations: string[];
}

export interface LeadTimeFactor {
  factor: string;
  impact_days: number;
  description: string;
}

export interface LeadTimeRisk {
  delay_probability: number;
  max_likely_delay: number;
  risk_level: 'low' | 'medium' | 'high';
  mitigation: string[];
}

@Injectable()
export class PredictiveAnalyticsService {
  private readonly logger = new Logger(PredictiveAnalyticsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteRequest)
    private readonly rfqRepo: Repository<QuoteRequest>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async forecastDemand(request: DemandForecastRequest): Promise<DemandForecastResult> {
    const product = await this.productRepo.findOne({ where: { id: request.product_id } });
    if (!product) throw new Error('Product not found');

    // Get historical consumption data from POs and inventory movements
    const historicalData = await this.getHistoricalDemand(request.product_id, request.horizon_days * 3);

    if (historicalData.length < 10) {
      // Insufficient data - use simple moving average
      return this.simpleMovingAverageForecast(product, historicalData, request);
    }

    // Use statistical forecasting (simplified implementation)
    return this.statisticalForecast(product, historicalData, request);
  }

  private async getHistoricalDemand(productId: string, lookbackDays: number): Promise<number[]> {
    const since = new Date(Date.now() - lookbackDays * 86400000);

    // Get received quantities from POs
    const poData = await this.ds
      .createQueryBuilder()
      .select('DATE(po.created_at)', 'date')
      .addSelect('SUM(oi.quantity_received)', 'qty')
      .from('purchase_orders', 'po')
      .innerJoin('order_items', 'oi', 'oi.purchase_order_id = po.id')
      .where('oi.product_id = :productId', { productId })
      .andWhere('po.status IN (:...statuses)', { statuses: ['received', 'completed'] })
      .andWhere('po.created_at >= :since', { since })
      .groupBy('DATE(po.created_at)')
      .orderBy('date', 'ASC')
      .getRawMany();

    // Convert to daily series
    const dailyDemand: Record<string, number> = {};
    for (const row of poData) {
      dailyDemand[row.date] = Number(row.qty);
    }

    // Fill missing days with 0
    const result: number[] = [];
    const startDate = new Date(since);
    const endDate = new Date();

    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().split('T')[0];
      result.push(dailyDemand[key] || 0);
    }

    return result;
  }

  private simpleMovingAverageForecast(
    product: Product,
    historicalData: number[],
    request: DemandForecastRequest,
  ): DemandForecastResult {
    const window = Math.min(7, historicalData.length);
    const recentData = historicalData.slice(-window);
    const avgDemand = recentData.reduce((a, b) => a + b, 0) / recentData.length;
    const stdDev = Math.sqrt(
      recentData.reduce((sum, val) => sum + Math.pow(val - avgDemand, 2), 0) / recentData.length,
    );

    const predictions: DemandPrediction[] = [];
    const startDate = new Date();

    for (let i = 0; i < request.horizon_days; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);

      const zScore = request.confidence_level ? this.getZScore(request.confidence_level) : 1.96; // 95%
      const margin = zScore * stdDev;

      predictions.push({
        date,
        predicted_demand: Math.max(0, Math.round(avgDemand)),
        lower_bound: Math.max(0, Math.round(avgDemand - margin)),
        upper_bound: Math.round(avgDemand + margin),
        confidence: request.confidence_level || 0.95,
      });
    }

    return {
      product_id: product.id,
      product_name: product.name,
      forecast_period: { start: startDate, end: predictions[predictions.length - 1].date },
      predictions,
      model_info: {
        model_type: 'Simple Moving Average',
        training_data_points: historicalData.length,
        accuracy_metrics: { mape: 0, rmse: 0, mae: 0 },
        last_trained: new Date(),
        features_used: ['historical_demand'],
      },
      seasonality: { has_seasonality: false, seasonal_periods: [], seasonal_strength: 0, peak_months: [], trough_months: [] },
      recommendations: [
        'Limited historical data - forecast based on simple average',
        'Collect more consumption data for improved accuracy',
        'Consider manual adjustment for known events (promotions, seasonality)',
      ],
    };
  }

  private statisticalForecast(
    product: Product,
    historicalData: number[],
    request: DemandForecastRequest,
  ): DemandForecastResult {
    // Simplified ARIMA-like forecast
    // In production, would use proper statistical library or ML model

    // Decompose trend and seasonality
    const { trend, seasonal, residual } = this.decomposeTimeSeries(historicalData);

    // Forecast trend (linear extrapolation)
    const trendForecast = this.forecastTrend(trend, request.horizon_days);

    // Forecast seasonality (repeat pattern)
    const seasonalForecast = this.forecastSeasonal(seasonal, request.horizon_days);

    // Combine
    const predictions: DemandPrediction[] = [];
    const startDate = new Date();

    // Calculate residual statistics for confidence intervals
    const residualStd = Math.sqrt(
      residual.reduce((sum, val) => sum + val * val, 0) / residual.length,
    );
    const zScore = request.confidence_level ? this.getZScore(request.confidence_level) : 1.96;

    for (let i = 0; i < request.horizon_days; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);

      const trendVal = trendForecast[i] || trendForecast[trendForecast.length - 1];
      const seasonalVal = seasonalForecast[i] || 0;
      const predicted = Math.max(0, trendVal + seasonalVal);
      const margin = zScore * residualStd;

      predictions.push({
        date,
        predicted_demand: Math.round(predicted),
        lower_bound: Math.max(0, Math.round(predicted - margin)),
        upper_bound: Math.round(predicted + margin),
        confidence: request.confidence_level || 0.95,
      });
    }

    // Detect seasonality
    const seasonalityInfo = this.detectSeasonality(historicalData);

    return {
      product_id: product.id,
      product_name: product.name,
      forecast_period: { start: startDate, end: predictions[predictions.length - 1].date },
      predictions,
      model_info: {
        model_type: 'Trend-Seasonal Decomposition',
        training_data_points: historicalData.length,
        accuracy_metrics: { mape: this.calculateMAPE(historicalData, predictions.slice(0, historicalData.length)), rmse: 0, mae: 0 },
        last_trained: new Date(),
        features_used: ['historical_demand', 'trend', 'seasonality'],
      },
      seasonality: seasonalityInfo,
      recommendations: this.generateDemandRecommendations(predictions, seasonalityInfo, product),
    };
  }

  private decomposeTimeSeries(data: number[]): { trend: number[]; seasonal: number[]; residual: number[] } {
    // Simplified STL decomposition
    const period = 7; // Weekly seasonality assumption
    const n = data.length;

    // Moving average for trend
    const trend: number[] = [];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, i - period); j <= Math.min(n - 1, i + period); j++) {
        sum += data[j];
        count++;
      }
      trend.push(sum / count);
    }

    // Detrend
    const detrended = data.map((val, i) => val - trend[i]);

    // Seasonal component (average for each period position)
    const seasonal: number[] = new Array(n).fill(0);
    const seasonalAverages: number[] = new Array(period).fill(0);
    const seasonalCounts: number[] = new Array(period).fill(0);

    for (let i = 0; i < n; i++) {
      const pos = i % period;
      seasonalAverages[pos] += detrended[i];
      seasonalCounts[pos]++;
    }

    for (let i = 0; i < period; i++) {
      if (seasonalCounts[i] > 0) seasonalAverages[i] /= seasonalCounts[i];
    }

    for (let i = 0; i < n; i++) {
      seasonal[i] = seasonalAverages[i % period];
    }

    // Residual
    const residual = data.map((val, i) => val - trend[i] - seasonal[i]);

    return { trend, seasonal, residual };
  }

  private forecastTrend(trend: number[], horizon: number): number[] {
    // Simple linear regression on last portion of trend
    const recentTrend = trend.slice(-Math.min(30, trend.length));
    const n = recentTrend.length;

    if (n < 2) return new Array(horizon).fill(trend[trend.length - 1] || 0);

    // Linear regression
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += recentTrend[i];
      sumXY += i * recentTrend[i];
      sumX2 += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const forecast: number[] = [];
    for (let i = 0; i < horizon; i++) {
      forecast.push(intercept + slope * (n + i));
    }

    return forecast;
  }

  private forecastSeasonal(seasonal: number[], horizon: number): number[] {
    // Repeat the seasonal pattern
    const period = 7; // Weekly
    const forecast: number[] = [];

    for (let i = 0; i < horizon; i++) {
      const patternIndex = (seasonal.length + i) % period;
      forecast.push(seasonal[patternIndex] || 0);
    }

    return forecast;
  }

  private detectSeasonality(data: number[]): SeasonalityInfo {
    // Simple autocorrelation-based seasonality detection
    const maxLag = Math.min(30, Math.floor(data.length / 2));
    let bestPeriod = 0;
    let bestCorrelation = 0;

    for (let lag = 1; lag <= maxLag; lag++) {
      const correlation = this.autocorrelation(data, lag);
      if (correlation > bestCorrelation) {
        bestCorrelation = correlation;
        bestPeriod = lag;
      }
    }

    const hasSeasonality = bestCorrelation > 0.3 && bestPeriod > 1;

    return {
      has_seasonality: hasSeasonality,
      seasonal_periods: hasSeasonality ? [bestPeriod] : [],
      seasonal_strength: bestCorrelation,
      peak_months: [],
      trough_months: [],
    };
  }

  private autocorrelation(data: number[], lag: number): number {
    if (lag >= data.length) return 0;

    const n = data.length - lag;
    let sumXY = 0, sumX = 0, sumY = 0, sumX2 = 0, sumY2 = 0;

    for (let i = 0; i < n; i++) {
      const x = data[i];
      const y = data[i + lag];
      sumXY += x * y;
      sumX += x;
      sumY += y;
      sumX2 += x * x;
      sumY2 += y * y;
    }

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator === 0 ? 0 : numerator / denominator;
  }

  private calculateMAPE(actual: number[], predicted: DemandPrediction[]): number {
    if (actual.length === 0) return 0;

    let sum = 0;
    let count = 0;

    for (let i = 0; i < Math.min(actual.length, predicted.length); i++) {
      if (actual[i] > 0) {
        sum += Math.abs((actual[i] - predicted[i].predicted_demand) / actual[i]);
        count++;
      }
    }

    return count > 0 ? (sum / count) * 100 : 0;
  }

  private getZScore(confidence: number): number {
    // Common z-scores
    if (confidence >= 0.99) return 2.576;
    if (confidence >= 0.95) return 1.96;
    if (confidence >= 0.9) return 1.645;
    if (confidence >= 0.8) return 1.282;
    return 1.96;
  }

  private generateDemandRecommendations(
    predictions: DemandPrediction[],
    seasonality: SeasonalityInfo,
    product: Product,
  ): string[] {
    const recommendations: string[] = [];

    const avgDemand = predictions.reduce((sum, p) => sum + p.predicted_demand, 0) / predictions.length;
    const maxDemand = Math.max(...predictions.map((p) => p.predicted_demand));
    const minDemand = Math.min(...predictions.map((p) => p.predicted_demand));

    if (maxDemand / Math.max(avgDemand, 1) > 2) {
      recommendations.push(`Demand variability is high (peak ${maxDemand}x average). Consider safety stock buffer.`);
    }

    if (seasonality.has_seasonality) {
      recommendations.push(`Seasonal pattern detected (period: ${seasonality.seasonal_periods[0]} days). Plan inventory ahead of peak periods.`);
    }

    const totalPredicted = predictions.reduce((sum, p) => sum + p.predicted_demand, 0);
    recommendations.push(`Total predicted demand over ${predictions.length} days: ${totalPredicted} units. Plan procurement accordingly.`);

    return recommendations;
  }

  async forecastPrice(request: PriceForecastRequest): Promise<PriceForecastResult> {
    // Get historical pricing data
    let query = this.quoteRepo
      .createQueryBuilder('q')
      .innerJoin('q.line_items', 'li')
      .where('q.status IN (:...statuses)', { statuses: ['accepted', 'converted'] })
      .andWhere('q.created_at >= :since', { since: new Date(Date.now() - 365 * 86400000) }); // 1 year

    if (request.product_id) {
      query = query.andWhere('li.product_id = :productId', { productId: request.product_id });
    } else if (request.category_id) {
      query = query.andWhere('li.category_id = :categoryId', { categoryId: request.category_id });
    } else if (request.component_name) {
      query = query.andWhere('li.component_name ILIKE :name', { name: `%${request.component_name}%` });
    }

    const quotes = await query
      .orderBy('q.created_at', 'ASC')
      .getMany();

    if (quotes.length < 5) {
      return this.insufficientPriceData(request);
    }

    // Extract price time series
    const priceData = this.extractPriceTimeSeries(quotes);

    // Simple trend forecast
    const predictions = this.forecastPriceTrend(priceData, request.horizon_days);

    // Supplier analysis
    const supplierAnalysis = await this.analyzeSupplierPricing(request, quotes);

    // Market factors
    const marketFactors = this.identifyMarketFactors(priceData, quotes);

    // Trend analysis
    const trendAnalysis = this.analyzePriceTrend(priceData);

    return {
      predictions,
      trend_analysis: trendAnalysis,
      supplier_price_analysis: supplierAnalysis,
      market_factors: marketFactors,
      recommendations: this.generatePriceRecommendations(predictions, trendAnalysis, supplierAnalysis),
    };
  }

  private extractPriceTimeSeries(quotes: Quote[]): Array<{ date: Date; price: number; supplier_id: string }> {
    const points: Array<{ date: Date; price: number; supplier_id: string }> = [];

    for (const quote of quotes) {
      for (const item of quote.line_items || []) {
        if (item.unit_price && item.quantity) {
          points.push({
            date: quote.created_at,
            price: Number(item.unit_price),
            supplier_id: quote.supplier_profile_id,
          });
        }
      }
    }

    return points.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private forecastPriceTrend(
    priceData: Array<{ date: Date; price: number; supplier_id: string }>,
    horizon: number,
  ): PricePrediction[] {
    if (priceData.length < 3) {
      return [];
    }

    // Simple linear trend
    const n = priceData.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += priceData[i].price;
      sumXY += i * priceData[i].price;
      sumX2 += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Calculate residuals for confidence interval
    const residuals = priceData.map((p, i) => p.price - (intercept + slope * i));
    const residualStd = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length);

    const predictions: PricePrediction[] = [];
    const lastDate = priceData[priceData.length - 1].date;

    for (let i = 1; i <= horizon; i++) {
      const date = new Date(lastDate);
      date.setDate(date.getDate() + i);

      const predicted = intercept + slope * (n + i);
      const margin = 1.96 * residualStd;

      predictions.push({
        date,
        predicted_price: Math.max(0, Math.round(predicted * 100) / 100),
        lower_bound: Math.max(0, Math.round((predicted - margin) * 100) / 100),
        upper_bound: Math.round((predicted + margin) * 100) / 100,
        trend: slope > 0.01 ? 'increasing' : slope < -0.01 ? 'decreasing' : 'stable',
        confidence: 0.8,
      });
    }

    return predictions;
  }

  private async analyzeSupplierPricing(
    request: PriceForecastRequest,
    quotes: Quote[],
  ): Promise<SupplierPriceAnalysis[]> {
    const supplierMap: Record<string, { prices: number[]; supplier: SupplierProfile }> = {};

    for (const quote of quotes) {
      if (!supplierMap[quote.supplier_profile_id]) {
        const supplier = await this.supplierRepo.findOne({ where: { id: quote.supplier_profile_id } });
        if (supplier) {
          supplierMap[quote.supplier_profile_id] = { prices: [], supplier };
        }
      }
      if (supplierMap[quote.supplier_profile_id]) {
        for (const item of quote.line_items || []) {
          if (item.unit_price) {
            supplierMap[quote.supplier_profile_id].prices.push(Number(item.unit_price));
          }
        }
      }
    }

    return Object.entries(supplierMap).map(([supplierId, data]) => {
      const avgPrice = data.prices.reduce((a, b) => a + b, 0) / data.prices.length;
      const recentPrice = data.prices[data.prices.length - 1] || avgPrice;
      const trajectory = data.prices.length > 1 && data.prices[data.prices.length - 1] > data.prices[0] ? 'increasing' : 'stable';

      return {
        supplier_id: supplierId,
        supplier_name: data.supplier.company_name,
        current_price: Math.round(recentPrice * 100) / 100,
        predicted_price: Math.round(avgPrice * 100) / 100,
        price_trajectory: trajectory,
        competitiveness: 'average', // Would compare with market
      };
    });
  }

  private identifyMarketFactors(
    priceData: Array<{ date: Date; price: number }>,
    quotes: Quote[],
  ): MarketFactor[] {
    const factors: MarketFactor[] = [];

    // Calculate overall trend
    if (priceData.length > 10) {
      const recent = priceData.slice(-10);
      const older = priceData.slice(-20, -10);
      const recentAvg = recent.reduce((a, b) => a + b.price, 0) / recent.length;
      const olderAvg = older.length > 0 ? older.reduce((a, b) => a + b.price, 0) / older.length : recentAvg;

      const change = (recentAvg - olderAvg) / olderAvg;

      if (Math.abs(change) > 0.05) {
        factors.push({
          factor: 'Price Trend',
          impact: change > 0 ? 'negative' : 'positive',
          magnitude: Math.abs(change),
          description: `Prices have ${change > 0 ? 'increased' : 'decreased'} by ${Math.abs(change * 100).toFixed(1)}% recently`,
        });
      }
    }

    // Supplier count factor
    const uniqueSuppliers = new Set(quotes.map((q) => q.supplier_profile_id)).size;
    if (uniqueSuppliers < 3) {
      factors.push({
        factor: 'Supplier Concentration',
        impact: 'negative',
        magnitude: 0.3,
        description: `Only ${uniqueSuppliers} suppliers in market - limited competition`,
      });
    }

    return factors;
  }

  private analyzePriceTrend(
    priceData: Array<{ date: Date; price: number }>,
  ): TrendAnalysis {
    if (priceData.length < 2) {
      return { overall_trend: 'sideways', trend_strength: 0, support_level: 0, resistance_level: 0, key_drivers: [] };
    }

    // Linear regression
    const n = priceData.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += priceData[i].price;
      sumXY += i * priceData[i].price;
      sumX2 += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const trendStrength = Math.min(1, Math.abs(slope) * 100 / (sumY / n));

    let overallTrend: 'bullish' | 'bearish' | 'sideways' = 'sideways';
    if (slope > 0.01) overallTrend = 'bullish';
    else if (slope < -0.01) overallTrend = 'bearish';

    const prices = priceData.map((p) => p.price);
    const supportLevel = Math.min(...prices);
    const resistanceLevel = Math.max(...prices);

    return {
      overall_trend: overallTrend,
      trend_strength: trendStrength,
      support_level: supportLevel,
      resistance_level: resistanceLevel,
      key_drivers: ['Raw material costs', 'Demand-supply balance', 'Currency fluctuations'],
    };
  }

  private generatePriceRecommendations(
    predictions: PricePrediction[],
    trend: TrendAnalysis,
    suppliers: SupplierPriceAnalysis[],
  ): string[] {
    const recommendations: string[] = [];

    if (trend.overall_trend === 'bullish') {
      recommendations.push(`📈 Prices trending upward (${(trend.trend_strength * 100).toFixed(1)}% strength). Consider forward buying or long-term contracts to lock in prices.`);
    } else if (trend.overall_trend === 'bearish') {
      recommendations.push(`📉 Prices trending downward. Delay non-urgent purchases to benefit from lower prices.`);
    }

    if (predictions.length > 0) {
      const nextMonth = predictions[Math.min(30, predictions.length - 1)];
      const change = (nextMonth.predicted_price - predictions[0].predicted_price) / predictions[0].predicted_price;
      if (Math.abs(change) > 0.05) {
        recommendations.push(`Price forecast: ${change > 0 ? 'increase' : 'decrease'} of ${Math.abs(change * 100).toFixed(1)}% expected over forecast period.`);
      }
    }

    const competitiveSuppliers = suppliers.filter((s) => s.competitiveness === 'competitive');
    if (competitiveSuppliers.length > 0) {
      recommendations.push(`${competitiveSuppliers.length} suppliers offering competitive pricing - negotiate volume discounts.`);
    }

    return recommendations;
  }

  private insufficientPriceData(request: PriceForecastRequest): PriceForecastResult {
    return {
      predictions: [],
      trend_analysis: { overall_trend: 'sideways', trend_strength: 0, support_level: 0, resistance_level: 0, key_drivers: [] },
      supplier_price_analysis: [],
      market_factors: [],
      recommendations: ['Insufficient historical pricing data for forecasting. Need at least 5 accepted quotes.'],
    };
  }

  async forecastSupplierRisk(request: SupplierRiskForecastRequest): Promise<SupplierRiskForecastResult> {
    const supplier = await this.supplierRepo.findOne({ where: { id: request.supplier_id } });
    if (!supplier) throw new Error('Supplier not found');

    // Get historical risk indicators
    const currentRisk = this.calculateCurrentRiskScore(supplier);
    const riskHistory = await this.getSupplierRiskHistory(supplier.id, request.horizon_days);

    // Predict future risk
    const predictedRisk = this.predictRiskTrajectory(currentRisk, riskHistory, request.horizon_days);

    // Identify risk factors and early warnings
    const riskFactors = this.identifyRiskFactors(supplier, riskHistory);
    const earlyWarnings = this.generateEarlyWarnings(supplier, riskHistory);

    return {
      supplier_id: supplier.id,
      supplier_name: supplier.company_name,
      current_risk_score: currentRisk,
      predicted_risk_score: predictedRisk,
      risk_trajectory: predictedRisk > currentRisk + 10 ? 'deteriorating' : predictedRisk < currentRisk - 10 ? 'improving' : 'stable',
      risk_factors: riskFactors,
      early_warnings: earlyWarnings,
      recommended_actions: this.generateRiskRecommendations(supplier, currentRisk, predictedRisk, riskFactors),
    };
  }

  private calculateCurrentRiskScore(supplier: SupplierProfile): number {
    let score = 0;

    // Reliability (0-100, inverted)
    score += (100 - Number(supplier.reliability_score || 50)) * 0.3;

    // Delivery performance
    score += (100 - Number(supplier.on_time_delivery_rate || 50)) * 0.2;

    // Quality
    score += (100 - Number(supplier.quality_score || 50)) * 0.2;

    // Financial health
    score += (100 - Number(supplier.financial_health_score || 50)) * 0.15;

    // Verification status
    if (supplier.verification_status !== 'verified') score += 15;

    // Certifications
    if (!supplier.certifications?.length) score += 10;

    return Math.min(100, Math.max(0, Math.round(score)));
  }

  private async getSupplierRiskHistory(supplierId: string, horizonDays: number): Promise<number[]> {
    // Get historical risk scores from past analyses
    // Simplified - would query actual history table
    return [];
  }

  private predictRiskTrajectory(current: number, history: number[], horizon: number): number {
    if (history.length < 3) return current;

    // Simple trend projection
    const recent = history.slice(-3);
    const trend = (recent[2] - recent[0]) / 2; // Daily change

    return Math.min(100, Math.max(0, current + trend * (horizon / 30))); // Monthly projection
  }

  private identifyRiskFactors(
    supplier: SupplierProfile,
    history: number[],
  ): PredictedRiskFactor[] {
    const factors: PredictedRiskFactor[] = [];

    const reliability = Number(supplier.reliability_score || 50);
    if (reliability < 70) {
      factors.push({
        factor: 'Delivery Reliability',
        current_impact: 100 - reliability,
        predicted_impact: Math.min(100, (100 - reliability) * 1.2),
        trend: 'increasing',
        timeline_days: 90,
      });
    }

    const financial = Number(supplier.financial_health_score || 50);
    if (financial < 60) {
      factors.push({
        factor: 'Financial Health',
        current_impact: 100 - financial,
        predicted_impact: Math.min(100, (100 - financial) * 1.5),
        trend: 'increasing',
        timeline_days: 180,
      });
    }

    return factors;
  }

  private generateEarlyWarnings(
    supplier: SupplierProfile,
    history: number[],
  ): EarlyWarning[] {
    const warnings: EarlyWarning[] = [];

    if (Number(supplier.reliability_score || 50) < 60) {
      warnings.push({
        indicator: 'Reliability Score',
        threshold: 60,
        current_value: Number(supplier.reliability_score || 50),
        predicted_breach_date: null,
        severity: 'high',
      });
    }

    if (Number(supplier.on_time_delivery_rate || 50) < 50) {
      warnings.push({
        indicator: 'Delivery Rating',
        threshold: 50,
        current_value: Number(supplier.on_time_delivery_rate || 50),
        predicted_breach_date: null,
        severity: 'high',
      });
    }

    return warnings;
  }

  private generateRiskRecommendations(
    supplier: SupplierProfile,
    current: number,
    predicted: number,
    factors: PredictedRiskFactor[],
  ): string[] {
    const recommendations: string[] = [];

    if (current > 70 || predicted > 70) {
      recommendations.push('🚨 HIGH RISK: Activate backup supplier immediately. Reduce dependency.');
    } else if (current > 50 || predicted > 50) {
      recommendations.push('⚠️ ELEVATED RISK: Qualify alternative suppliers. Increase monitoring frequency.');
    } else {
      recommendations.push('✅ ACCEPTABLE RISK: Continue standard monitoring.');
    }

    for (const factor of factors) {
      if (factor.trend === 'increasing') {
        recommendations.push(`Address ${factor.factor}: projected to worsen by ${Math.round(factor.predicted_impact - factor.current_impact)} points in ${factor.timeline_days} days.`);
      }
    }

    return recommendations;
  }

  async optimizeInventory(request: InventoryOptimizationRequest): Promise<InventoryOptimizationResult> {
    // Get inventory items to analyze
    let query = this.inventoryRepo
      .createQueryBuilder('it')
      .innerJoin('it.warehouse', 'w')
      .where('it.status IN (:...statuses)', { statuses: ['in_stock', 'low_stock', 'out_of_stock'] });

    if (request.warehouse_ids?.length) {
      query = query.andWhere('w.id IN (:...ids)', { ids: request.warehouse_ids });
    }

    if (request.product_ids?.length) {
      query = query.andWhere('it.product_id IN (:...ids)', { ids: request.product_ids });
    }

    const items = await query.getMany();

    const recommendations: InventoryRecommendation[] = [];
    let totalSavings = 0;

    for (const item of items) {
      const rec = await this.calculateOptimalInventory(item, request.service_level_target || 0.95);
      if (rec.action !== 'maintain') {
        recommendations.push(rec);
        if (rec.action === 'decrease') {
          totalSavings += rec.carrying_cost * 0.2; // Estimated savings from reduction
        }
      }
    }

    const summary: OptimizationSummary = {
      total_skus_analyzed: items.length,
      skus_needing_action: recommendations.length,
      potential_stockout_prevention: recommendations.filter((r) => r.action === 'urgent_reorder').length,
      potential_carrying_cost_reduction: Math.round(totalSavings),
      avg_service_level_improvement: 5, // Estimated
    };

    return { recommendations, summary, total_potential_savings: Math.round(totalSavings) };
  }

  private async calculateOptimalInventory(
    item: InventoryItem,
    serviceLevel: number,
  ): Promise<InventoryRecommendation> {
    // Get consumption history
    const consumption = await this.getProductConsumption(item.product_id, item.warehouse_id, 90);

    const avgDailyDemand = consumption.length > 0
      ? consumption.reduce((a, b) => a + b, 0) / consumption.length
      : 0;

    const demandStdDev = consumption.length > 1
      ? Math.sqrt(consumption.reduce((sum, val) => sum + Math.pow(val - avgDailyDemand, 2), 0) / consumption.length)
      : avgDailyDemand * 0.3;

    // Lead time
    const leadTimeDays = 14; // Would fetch from supplier

    // Safety stock calculation
    const zScore = this.getServiceLevelZScore(serviceLevel);
    const safetyStock = Math.ceil(zScore * demandStdDev * Math.sqrt(leadTimeDays));

    // Reorder point
    const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays + safetyStock);

    // Reorder quantity (EOQ simplified)
    const annualDemand = avgDailyDemand * 365;
    const holdingCostRate = 0.25; // 25% per year
    const unitCost = Number(item.unit_cost || 100);
    const orderCost = 500; // Fixed cost per order

    const eoq = annualDemand > 0
      ? Math.ceil(Math.sqrt((2 * annualDemand * orderCost) / (unitCost * holdingCostRate)))
      : 100;

    const recommendedStock = reorderPoint + eoq;
    const currentStock = Number(item.quantity_available || 0);

    let action: InventoryRecommendation['action'] = 'maintain';
    if (currentStock <= 0) action = 'urgent_reorder';
    else if (currentStock < reorderPoint) action = 'increase';
    else if (currentStock > recommendedStock * 1.5) action = 'decrease';

    const carryingCost = currentStock * unitCost * holdingCostRate / 365 * 30; // Monthly

    return {
      product_id: item.product_id,
      product_name: item.product?.name || 'Unknown',
      warehouse_id: item.warehouse_id,
      warehouse_name: item.warehouse?.name || 'Unknown',
      current_stock: currentStock,
      recommended_stock: recommendedStock,
      reorder_point: reorderPoint,
      reorder_quantity: eoq,
      safety_stock: safetyStock,
      service_level: serviceLevel,
      carrying_cost: Math.round(carryingCost * 100) / 100,
      stockout_risk: currentStock < reorderPoint ? 'high' : currentStock < reorderPoint * 1.5 ? 'medium' : 'low',
      action,
      reasoning: this.generateInventoryReasoning(action, currentStock, reorderPoint, recommendedStock, avgDailyDemand),
    };
  }

  private async getProductConsumption(
    productId: string,
    warehouseId: string,
    days: number,
  ): Promise<number[]> {
    // Get daily consumption from inventory movements
    const movements = await this.ds
      .createQueryBuilder()
      .select('DATE(im.created_at)', 'date')
      .addSelect('SUM(im.quantity)', 'qty')
      .from('inventory_movements', 'im')
      .where('im.product_id = :productId', { productId })
      .andWhere('im.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('im.movement_type = :type', { type: 'out' })
      .andWhere('im.created_at >= :since', { since: new Date(Date.now() - days * 86400000) })
      .groupBy('DATE(im.created_at)')
      .orderBy('date', 'ASC')
      .getRawMany();

    const daily: Record<string, number> = {};
    for (const m of movements) {
      daily[m.date] = Number(m.qty);
    }

    const result: number[] = [];
    const start = new Date(Date.now() - days * 86400000);
    for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().split('T')[0];
      result.push(daily[key] || 0);
    }

    return result;
  }

  private getServiceLevelZScore(serviceLevel: number): number {
    if (serviceLevel >= 0.99) return 2.33;
    if (serviceLevel >= 0.95) return 1.65;
    if (serviceLevel >= 0.9) return 1.28;
    if (serviceLevel >= 0.85) return 1.04;
    return 1.65;
  }

  private generateInventoryReasoning(
    action: string,
    current: number,
    reorderPoint: number,
    recommended: number,
    avgDemand: number,
  ): string {
    switch (action) {
      case 'urgent_reorder':
        return `CRITICAL: Stock is zero. Immediate reorder required. Daily demand: ${avgDemand.toFixed(1)} units.`;
      case 'increase':
        return `Stock (${current}) below reorder point (${reorderPoint}). Reorder ${recommended - current} units. Daily demand: ${avgDemand.toFixed(1)}.`;
      case 'decrease':
        return `Stock (${current}) exceeds recommended level (${recommended}). Consider reducing next order. Daily demand: ${avgDemand.toFixed(1)}.`;
      default:
        return `Stock (${current}) within optimal range (${reorderPoint}-${recommended}). Daily demand: ${avgDemand.toFixed(1)}.`;
    }
  }

  async predictLeadTime(request: LeadTimePredictionRequest): Promise<LeadTimePredictionResult> {
    const supplier = await this.supplierRepo.findOne({ where: { id: request.supplier_id } });
    if (!supplier) throw new Error('Supplier not found');

    // Get historical lead times from shipments
    const purchaseOrders = await this.poRepo.find({
      where: { supplier_id: request.supplier_id, organization_id: supplier.org_id },
      select: ['id'],
    });
    const shipments = purchaseOrders.length
      ? await this.shipmentRepo.find({
          where: { po_id: In(purchaseOrders.map((order) => order.id)) },
          order: { created_at: 'DESC' },
          take: 50,
        })
      : [];

    const deliveredShipments = shipments.filter((s) => s.actual_delivery && s.estimated_delivery);

    if (deliveredShipments.length < 5) {
      // Use supplier's stated lead time
      const statedLeadTime = Number(supplier.average_lead_time_days || 30);
      return {
        supplier_id: supplier.id,
        supplier_name: supplier.company_name,
        predicted_lead_time_days: statedLeadTime,
        confidence_interval: { lower: statedLeadTime * 0.7, upper: statedLeadTime * 1.5 },
        factors: [{ factor: 'Supplier stated lead time', impact_days: 0, description: 'Based on supplier profile' }],
        risk_assessment: { delay_probability: 0.3, max_likely_delay: statedLeadTime * 0.5, risk_level: 'medium', mitigation: ['Monitor closely', 'Build buffer'] },
        recommendations: ['Limited shipment history - rely on supplier estimates'],
      };
    }

    // Calculate actual lead times
    const leadTimes = deliveredShipments.map((s) => {
      const expected = new Date(s.estimated_delivery!).getTime();
      const actual = new Date(s.actual_delivery!).getTime();
      return (actual - expected) / 86400000;
    });

    const avgLeadTime = leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length;
    const stdDev = Math.sqrt(leadTimes.reduce((sum, val) => sum + Math.pow(val - avgLeadTime, 2), 0) / leadTimes.length);

    // Factors affecting lead time
    const factors: LeadTimeFactor[] = [
      { factor: 'Historical average', impact_days: Math.round(avgLeadTime), description: `Based on ${deliveredShipments.length} completed shipments` },
      { factor: 'Variability', impact_days: Math.round(stdDev * 1.96), description: '95% confidence interval' },
    ];

    // Add destination factor
    if (request.destination_country && request.destination_country !== 'India') {
      factors.push({ factor: 'International shipping', impact_days: 7, description: 'Customs clearance and international transit' });
    }

    // Add quantity factor
    const monthlyCapacity = Number(supplier.factory_info?.monthly_capacity || 0);
    if (request.order_quantity && monthlyCapacity > 0) {
      const utilization = request.order_quantity / monthlyCapacity;
      if (utilization > 0.5) {
        factors.push({ factor: 'High order volume', impact_days: Math.round(utilization * 10), description: 'Large order relative to supplier capacity' });
      }
    }

    const predictedLeadTime = Math.round(avgLeadTime + factors.slice(1).reduce((sum, f) => sum + f.impact_days, 0));
    const delayProbability = leadTimes.filter((lt) => lt > 0).length / leadTimes.length;

    return {
      supplier_id: supplier.id,
      supplier_name: supplier.company_name,
      predicted_lead_time_days: predictedLeadTime,
      confidence_interval: {
        lower: Math.max(1, Math.round(avgLeadTime - 1.96 * stdDev)),
        upper: Math.round(avgLeadTime + 1.96 * stdDev),
      },
      factors,
      risk_assessment: {
        delay_probability: delayProbability,
        max_likely_delay: Math.round(avgLeadTime + 2 * stdDev),
        risk_level: delayProbability > 0.5 ? 'high' : delayProbability > 0.2 ? 'medium' : 'low',
        mitigation: [
          'Add 20% buffer to supplier lead time in planning',
          'Monitor supplier performance weekly',
          'Identify backup supplier for critical items',
        ],
      },
      recommendations: [
        `Use ${predictedLeadTime} days for planning (includes ${Math.round(delayProbability * 100)}% delay probability)`,
        delayProbability > 0.3 ? 'Consider safety stock for critical items' : 'Standard monitoring sufficient',
      ],
    };
  }
}
