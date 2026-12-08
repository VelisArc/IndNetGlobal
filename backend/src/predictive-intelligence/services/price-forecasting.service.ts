import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service'
// Market intelligence capability (aliased to the name this module was generated against)
import { AiProcurementIntelligenceService as MarketIntelligenceService } from '../../ai-procurement-intelligence/ai-procurement-intelligence.service'
import { PredictiveIntelligenceService, ForecastRequest } from './predictive-intelligence.service';
import { ForecastEntity, ForecastHorizon, ForecastType } from '../entities/forecast.entity';
import { PredictiveModelEntity, PredictiveModelType } from '../entities/predictive-model.entity';

interface PriceForecastConfig {
  organization_id: string;
  material_ids?: string[];
  category_ids?: string[];
  supplier_ids?: string[];
  region_ids?: string[];
  horizon: ForecastHorizon;
  forecast_type?: ForecastType;
  include_external_factors?: boolean;
  include_seasonality?: boolean;
  include_trend?: boolean;
  include_commodity_indices?: boolean;
  include_currency_impact?: boolean;
  include_supplier_cost_structure?: boolean;
  include_market_demand?: boolean;
  confidence_level: number;
}

export interface PriceForecastResult {
  material_id: string;
  supplier_id?: string;
  region_id?: string;
  forecast: Array<{ date: Date; price: number; lower?: number; upper?: number; currency: string }>;
  current_price: number;
  predicted_change_pct: number;
  trend: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  volatility: number;
  key_drivers: Array<{ driver: string; impact: number; direction: 'up' | 'down' }>;
  scenarios: Array<{ name: string; probability: number; price_change_pct: number }>;
}

interface PriceSignal {
  source: 'commodity_market' | 'currency' | 'supplier_cost' | 'market_demand' | 'regulatory' | 'geopolitical' | 'weather' | 'technology';
  signal_type: 'quantitative' | 'qualitative';
  strength: number;
  time_horizon: 'immediate' | 'short' | 'medium' | 'long';
  metadata: Record<string, any>;
}

@Injectable()
export class PriceForecastingService {
  private readonly logger = new Logger(PriceForecastingService.name);

  constructor(
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly spendAnalytics: SpendAnalyticsService,
    private readonly supplierIntelligence: SupplierIntelligenceService,
    private readonly marketIntelligence: MarketIntelligenceService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generatePriceForecast(config: PriceForecastConfig): Promise<PriceForecastResult[]> {
    const results: PriceForecastResult[] = [];

    const materials = await this.getMaterialsToForecast(config);

    for (const material of materials) {
      try {
        const forecast = await this.forecastMaterialPrice(config, material);
        results.push(forecast);
      } catch (error) {
        this.logger.warn(`Failed to forecast price for material ${material.id}: ${error.message}`);
      }
    }

    return results;
  }

  private async getMaterialsToForecast(config: PriceForecastConfig): Promise<Array<{ id: string; name: string; current_price: number; currency: string }>> {
    if (config.material_ids?.length) {
      return config.material_ids.map(id => ({ id, name: id, current_price: 100, currency: 'USD' }));
    }
    return [{ id: 'all_categories', name: 'All Categories', current_price: 100, currency: 'USD' }];
  }

  private async forecastMaterialPrice(
    config: PriceForecastConfig,
    material: { id: string; name: string; current_price: number; currency: string },
  ): Promise<PriceForecastResult> {
    const horizonDays = this.getHorizonDays(config.horizon);
    const signals = await this.collectPriceSignals(config, material);

    const forecastRequest: ForecastRequest = {
      organization_id: config.organization_id,
      model_type: PredictiveModelType.PRICE_FORECASTING,
      entity_type: 'material',
      entity_id: material.id,
      horizon: config.horizon,
      forecast_type: ForecastType.INTERVAL,
      confidence_level: config.confidence_level,
      metadata: { material_name: material.name, current_price: material.current_price, currency: material.currency, signals: signals.map(s => s.source) },
    };

    const forecast = await this.predictiveIntelligence.generateForecast(forecastRequest);

    const forecastData = this.parsePriceForecastData(forecast, horizonDays, material.currency);
    const trend = this.determinePriceTrend(forecastData);
    const volatility = this.calculateVolatility(forecastData);
    const drivers = this.identifyPriceDrivers(signals, forecastData);
    const scenarios = this.generatePriceScenarios(forecastData, signals);

    return {
      material_id: material.id,
      supplier_id: material.id.includes('supplier') ? material.id : undefined,
      region_id: material.id.includes('region') ? material.id : undefined,
      forecast: forecastData,
      current_price: material.current_price,
      predicted_change_pct: ((forecastData[forecastData.length - 1]?.price || material.current_price) - material.current_price) / material.current_price * 100,
      trend,
      volatility,
      key_drivers: drivers,
      scenarios,
    };
  }

  private async collectPriceSignals(config: PriceForecastConfig, material: { id: string }): Promise<PriceSignal[]> {
    const signals: PriceSignal[] = [];

    signals.push({
      source: 'commodity_market',
      signal_type: 'quantitative',
      strength: 0.8,
      time_horizon: 'medium',
      metadata: { commodity_index: 'LME', material_id: material.id },
    });

    if (config.include_currency_impact) {
      signals.push({
        source: 'currency',
        signal_type: 'quantitative',
        strength: 0.6,
        time_horizon: 'medium',
        metadata: { fx_pair: 'USD/EUR', volatility: 0.1 },
      });
    }

    if (config.include_supplier_cost_structure) {
      signals.push({
        source: 'supplier_cost',
        signal_type: 'quantitative',
        strength: 0.7,
        time_horizon: 'short',
        metadata: { labor_cost_index: 105, energy_cost_index: 110, material_id: material.id },
      });
    }

    if (config.include_market_demand) {
      signals.push({
        source: 'market_demand',
        signal_type: 'quantitative',
        strength: 0.6,
        time_horizon: 'medium',
        metadata: { demand_index: 102, inventory_levels: 'normal', material_id: material.id },
      });
    }

    signals.push({
      source: 'regulatory',
      signal_type: 'qualitative',
      strength: 0.4,
      time_horizon: 'long',
      metadata: { carbon_tax: true, trade_tariffs: 'stable' },
    });

    return signals;
  }

  private parsePriceForecastData(
    forecast: ForecastEntity,
    horizonDays: number,
    currency: string,
  ): Array<{ date: Date; price: number; lower?: number; upper?: number; currency: string }> {
    const pointForecast = forecast.point_forecast || {};
    const lowerBound = forecast.lower_bound || {};
    const upperBound = forecast.upper_bound || {};

    const data: Array<{ date: Date; price: number; lower?: number; upper?: number; currency: string }> = [];
    const startDate = new Date(forecast.forecast_for_start);

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = date.toISOString().split('T')[0];

      data.push({
        date,
        price: pointForecast[`price_${dateKey}`] || pointForecast[dateKey] || 0,
        lower: lowerBound[`price_${dateKey}`] || lowerBound[dateKey],
        upper: upperBound[`price_${dateKey}`] || upperBound[dateKey],
        currency,
      });
    }

    return data;
  }

  private determinePriceTrend(data: Array<{ price: number }>): 'increasing' | 'decreasing' | 'stable' | 'volatile' {
    if (data.length < 3) return 'stable';

    const prices = data.map(d => d.price);
    const first = prices.slice(0, Math.floor(prices.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(prices.length / 3);
    const last = prices.slice(-Math.floor(prices.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(prices.length / 3);
    const change = (last - first) / first;

    const volatility = this.calculateVolatility(data);

    if (volatility > 0.2) return 'volatile';
    if (change > 0.05) return 'increasing';
    if (change < -0.05) return 'decreasing';
    return 'stable';
  }

  private calculateVolatility(data: Array<{ price: number }>): number {
    if (data.length < 2) return 0;
    const prices = data.map(d => d.price);
    const returns = [];
    for (let i = 1; i < prices.length; i++) {
      returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    return Math.sqrt(variance);
  }

  private identifyPriceDrivers(signals: PriceSignal[], forecastData: Array<{ price: number }>): Array<{ driver: string; impact: number; direction: 'up' | 'down' }> {
    const drivers: Array<{ driver: string; impact: number; direction: 'up' | 'down' }> = [];

    for (const signal of signals) {
      if (signal.strength > 0.5) {
        const priceChange = forecastData.length > 1
          ? (forecastData[forecastData.length - 1].price - forecastData[0].price) / forecastData[0].price
          : 0;

        drivers.push({
          driver: signal.source.replace(/_/g, ' '),
          impact: signal.strength,
          direction: priceChange > 0 ? 'up' : 'down',
        });
      }
    }

    return drivers.sort((a, b) => b.impact - a.impact);
  }

  private generatePriceScenarios(
    forecastData: Array<{ price: number; lower?: number; upper?: number }>,
    signals: PriceSignal[],
  ): Array<{ name: string; probability: number; price_change_pct: number }> {
    const basePrice = forecastData[0]?.price || 100;
    const endPrice = forecastData[forecastData.length - 1]?.price || basePrice;
    const baseChange = (endPrice - basePrice) / basePrice * 100;

    return [
      { name: 'Bear Case', probability: 0.2, price_change_pct: baseChange * 1.5 },
      { name: 'Base Case', probability: 0.6, price_change_pct: baseChange },
      { name: 'Bull Case', probability: 0.2, price_change_pct: baseChange * 0.5 },
    ];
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

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async scheduledDailyPriceForecast(): Promise<void> {
    this.logger.log('Running scheduled daily price forecast');
  }
}