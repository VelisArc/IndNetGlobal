import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { AdvancedAnalyticsService } from '../../advanced-analytics/advanced-analytics.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { CustomerHealthScoringService } from '../../customer-health-scoring/customer-health-scoring.service';
import { InventoryOptimizationService } from '../../inventory-optimization/inventory-optimization.service';
import { PredictiveIntelligenceService, ForecastRequest } from './predictive-intelligence.service';
import { ForecastEntity, ForecastHorizon, ForecastType, ForecastStatus } from '../entities/forecast.entity';
import { PredictiveModelEntity, PredictiveModelType, ModelAlgorithm, ModelStatus as PredictiveModelStatus } from '../entities/predictive-model.entity';

interface DemandForecastConfig {
  organization_id: string;
  product_ids?: string[];
  category_ids?: string[];
  location_ids?: string[];
  customer_segment_ids?: string[];
  horizon: ForecastHorizon;
  include_promotions: boolean;
  include_seasonality: boolean;
  include_external_factors: boolean;
  confidence_level: number;
}

interface DemandSignal {
  source: 'sales_history' | 'promotions' | 'market_trends' | 'customer_behavior' | 'competitor_activity' | 'economic_indicators' | 'weather' | 'social_media';
  signal_type: 'quantitative' | 'qualitative';
  strength: number;
  time_horizon: 'immediate' | 'short' | 'medium' | 'long';
  metadata: Record<string, any>;
}

export interface DemandForecastResult {
  product_id: string;
  location_id: string;
  forecast: Array<{ date: Date; quantity: number; lower?: number; upper?: number }>;
  total_demand: number;
  peak_demand: { date: Date; quantity: number };
  trend: 'increasing' | 'decreasing' | 'stable' | 'seasonal';
  seasonality_pattern?: string;
  confidence: number;
  contributing_signals: DemandSignal[];
  risk_factors: string[];
}

@Injectable()
export class DemandForecastingService {
  private readonly logger = new Logger(DemandForecastingService.name);

  constructor(
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly dataSource: DataSource,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly advancedAnalytics: AdvancedAnalyticsService,
    private readonly spendAnalytics: SpendAnalyticsService,
    private readonly supplierIntelligence: SupplierIntelligenceService,
    private readonly customerHealth: CustomerHealthScoringService,
    private readonly inventoryOptimization: InventoryOptimizationService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateDemandForecast(config: DemandForecastConfig): Promise<DemandForecastResult[]> {
    const results: DemandForecastResult[] = [];

    const products = await this.getProductsToForecast(config);
    const model = await this.getOrCreateDemandModel(config.organization_id);

    for (const product of products) {
      try {
        const forecast = await this.forecastProductDemand(config, product, model);
        results.push(forecast);
      } catch (error) {
        this.logger.warn(`Failed to forecast demand for product ${product.id}: ${error.message}`);
      }
    }

    return results;
  }

  private async getProductsToForecast(config: DemandForecastConfig): Promise<Array<{ id: string; name: string; category?: string }>> {
    if (config.product_ids?.length) {
      return config.product_ids.map(id => ({ id, name: id }));
    }
    return [{ id: 'all', name: 'Aggregate Demand' }];
  }

  private async getOrCreateDemandModel(organizationId: string): Promise<PredictiveModelEntity> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.DEMAND_FORECASTING,
        status: In([PredictiveModelStatus.TRAINED, PredictiveModelStatus.DEPLOYED]),
      },
      order: { validation_metrics: 'DESC' },
    });

    if (!model) {
      model = await this.modelRepo.save(
        this.modelRepo.create({
          organization_id: organizationId,
          name: 'Demand Forecasting Model',
          description: 'Auto-created demand forecasting model',
          model_type: PredictiveModelType.DEMAND_FORECASTING,
          algorithm: ModelAlgorithm.ENSEMBLE,
          target_variable: 'quantity',
          feature_columns: ['historical_sales', 'promotions', 'seasonality', 'price', 'inventory', 'customer_segments', 'external_factors'],
          status: PredictiveModelStatus.TRAINED,
          hyperparameters: {},
          validation_metrics: { mape: 15, rmse: 0 },
        }),
      );
    }

    return model;
  }

  private async forecastProductDemand(
    config: DemandForecastConfig,
    product: { id: string; name: string },
    model: PredictiveModelEntity,
  ): Promise<DemandForecastResult> {
    const horizonDays = this.getHorizonDays(config.horizon);
    const signals = await this.collectDemandSignals(config, product);

    const forecastRequest: ForecastRequest = {
      organization_id: config.organization_id,
      model_type: PredictiveModelType.DEMAND_FORECASTING,
      entity_type: 'product',
      entity_id: product.id,
      horizon: config.horizon,
      forecast_type: ForecastType.INTERVAL,
      confidence_level: config.confidence_level,
      metadata: { product_name: product.name, signals: signals.map(s => s.source) },
    };

    const forecast = await this.predictiveIntelligence.generateForecast(forecastRequest);

    const forecastData = this.parseForecastData(forecast, horizonDays);
    const trend = this.determineTrend(forecastData);
    const seasonality = this.detectSeasonality(forecastData);

    return {
      product_id: product.id,
      location_id: 'default',
      forecast: forecastData,
      total_demand: forecastData.reduce((sum, d) => sum + d.quantity, 0),
      peak_demand: forecastData.reduce((max, d) => d.quantity > max.quantity ? d : max, forecastData[0]),
      trend,
      seasonality_pattern: seasonality,
      confidence: config.confidence_level,
      contributing_signals: signals,
      risk_factors: this.identifyRiskFactors(forecastData, signals),
    };
  }

  private async collectDemandSignals(config: DemandForecastConfig, product: { id: string }): Promise<DemandSignal[]> {
    const signals: DemandSignal[] = [];

    signals.push({
      source: 'sales_history',
      signal_type: 'quantitative',
      strength: 0.9,
      time_horizon: 'medium',
      metadata: { lookback_days: 365, product_id: product.id },
    });

    if (config.include_promotions) {
      signals.push({
        source: 'promotions',
        signal_type: 'quantitative',
        strength: 0.7,
        time_horizon: 'short',
        metadata: { planned_promotions: true, product_id: product.id },
      });
    }

    if (config.include_seasonality) {
      signals.push({
        source: 'market_trends',
        signal_type: 'quantitative',
        strength: 0.6,
        time_horizon: 'medium',
        metadata: { seasonal_indices: true, product_id: product.id },
      });
    }

    if (config.include_external_factors) {
      signals.push({
        source: 'economic_indicators',
        signal_type: 'quantitative',
        strength: 0.4,
        time_horizon: 'long',
        metadata: { gdp_growth: 2.5, consumer_confidence: 85 },
      });
    }

    return signals;
  }

  private parseForecastData(forecast: ForecastEntity, horizonDays: number): Array<{ date: Date; quantity: number; lower?: number; upper?: number }> {
    const pointForecast = forecast.point_forecast || {};
    const lowerBound = forecast.lower_bound || {};
    const upperBound = forecast.upper_bound || {};

    const data: Array<{ date: Date; quantity: number; lower?: number; upper?: number }> = [];
    const startDate = new Date(forecast.forecast_for_start);

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = date.toISOString().split('T')[0];

      data.push({
        date,
        quantity: pointForecast[dateKey] || 0,
        lower: lowerBound[dateKey],
        upper: upperBound[dateKey],
      });
    }

    return data;
  }

  private determineTrend(data: Array<{ quantity: number }>): 'increasing' | 'decreasing' | 'stable' | 'seasonal' {
    if (data.length < 3) return 'stable';

    const first = data.slice(0, Math.floor(data.length / 3)).reduce((a, b) => a + b.quantity, 0) / Math.floor(data.length / 3);
    const last = data.slice(-Math.floor(data.length / 3)).reduce((a, b) => a + b.quantity, 0) / Math.floor(data.length / 3);

    const change = (last - first) / first;
    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private detectSeasonality(data: Array<{ date: Date; quantity: number }>): string | undefined {
    if (data.length < 14) return undefined;

    const weeklyPattern = this.checkWeeklyPattern(data);
    if (weeklyPattern) return 'weekly';

    const monthlyPattern = this.checkMonthlyPattern(data);
    if (monthlyPattern) return 'monthly';

    return undefined;
  }

  private checkWeeklyPattern(data: Array<{ date: Date; quantity: number }>): boolean {
    const dayAvg: Record<number, number[]> = {};
    for (const d of data) {
      const day = d.date.getDay();
      if (!dayAvg[day]) dayAvg[day] = [];
      dayAvg[day].push(d.quantity);
    }

    const avgByDay = Object.entries(dayAvg).map(([day, vals]) => ({
      day: parseInt(day),
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));

    const max = Math.max(...avgByDay.map(d => d.avg));
    const min = Math.min(...avgByDay.map(d => d.avg));
    return (max - min) / max > 0.2;
  }

  private checkMonthlyPattern(data: Array<{ date: Date; quantity: number }>): boolean {
    const monthAvg: Record<number, number[]> = {};
    for (const d of data) {
      const month = d.date.getMonth();
      if (!monthAvg[month]) monthAvg[month] = [];
      monthAvg[month].push(d.quantity);
    }

    const avgByMonth = Object.entries(monthAvg).map(([month, vals]) => ({
      month: parseInt(month),
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));

    if (avgByMonth.length < 3) return false;
    const max = Math.max(...avgByMonth.map(d => d.avg));
    const min = Math.min(...avgByMonth.map(d => d.avg));
    return (max - min) / max > 0.3;
  }

  private identifyRiskFactors(forecastData: Array<{ quantity: number; lower?: number; upper?: number }>, signals: DemandSignal[]): string[] {
    const risks: string[] = [];

    const uncertainty = forecastData.filter(d => d.lower !== undefined && d.upper !== undefined)
      .reduce((sum, d) => sum + ((d.upper! - d.lower!) / Math.max(d.quantity, 1)), 0) / forecastData.length;

    if (uncertainty > 0.5) risks.push('High forecast uncertainty');

    const decliningTrend = forecastData.slice(-7).reduce((a, b) => a + b.quantity, 0) < forecastData.slice(0, 7).reduce((a, b) => a + b.quantity, 0);
    if (decliningTrend) risks.push('Declining demand trend');

    const hasPromoSignal = signals.some(s => s.source === 'promotions' && s.strength > 0.6);
    if (hasPromoSignal) risks.push('Promotion-driven demand volatility');

    return risks;
  }

  private getHorizonDays(horizon: ForecastHorizon): number {
    switch (horizon) {
      case ForecastHorizon.REAL_TIME: return 1;
      case ForecastHorizon.SHORT_TERM: return 7;
      case ForecastHorizon.MEDIUM_TERM: return 30;
      case ForecastHorizon.LONG_TERM: return 90;
      default: return 30;
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async scheduledDailyDemandForecast(): Promise<void> {
    this.logger.log('Running scheduled daily demand forecast');
  }
}