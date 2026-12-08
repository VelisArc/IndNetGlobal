import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { ControlTowerService as SupplyChainControlTowerService } from '../../supply-chain-control-tower/services/control-tower.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { InventoryOptimizationService } from '../../inventory-optimization/inventory-optimization.service'
import { PredictiveIntelligenceService, ForecastRequest } from './predictive-intelligence.service';
import { ForecastEntity, ForecastHorizon, ForecastType } from '../entities/forecast.entity';
import { PredictiveModelEntity, PredictiveModelType } from '../entities/predictive-model.entity';

interface SupplyForecastConfig {
  organization_id: string;
  supplier_ids?: string[];
  category_ids?: string[];
  material_ids?: string[];
  horizon: ForecastHorizon;
  include_lead_time_variability: boolean;
  include_supplier_risk: boolean;
  include_market_conditions: boolean;
  confidence_level: number;
}

export interface SupplyForecastResult {
  supplier_id: string;
  material_id: string;
  forecast: Array<{ date: Date; available_quantity: number; lead_time_days: number; reliability: number }>;
  total_supply: number;
  lead_time_trend: 'improving' | 'stable' | 'degrading';
  risk_score: number;
  capacity_utilization: number;
  bottlenecks: string[];
}

interface SupplierCapacitySignal {
  supplier_id: string;
  material_id: string;
  current_capacity: number;
  max_capacity: number;
  utilization: number;
  lead_time_avg: number;
  lead_time_std: number;
  on_time_delivery_rate: number;
  quality_score: number;
  financial_health: number;
  risk_factors: string[];
}

@Injectable()
export class SupplyForecastingService {
  private readonly logger = new Logger(SupplyForecastingService.name);

  constructor(
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly controlTower: SupplyChainControlTowerService,
    private readonly supplierIntelligence: SupplierIntelligenceService,
    private readonly inventoryOptimization: InventoryOptimizationService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateSupplyForecast(config: SupplyForecastConfig): Promise<SupplyForecastResult[]> {
    const results: SupplyForecastResult[] = [];

    const suppliers = await this.getSuppliersToForecast(config);

    for (const supplier of suppliers) {
      try {
        const forecast = await this.forecastSupplierSupply(config, supplier);
        results.push(forecast);
      } catch (error) {
        this.logger.warn(`Failed to forecast supply for supplier ${supplier.supplier_id}: ${error.message}`);
      }
    }

    return results;
  }

  private async getSuppliersToForecast(config: SupplyForecastConfig): Promise<SupplierCapacitySignal[]> {
    if (config.supplier_ids?.length) {
      return config.supplier_ids.map(id => ({
        supplier_id: id,
        material_id: 'default',
        current_capacity: 1000,
        max_capacity: 2000,
        utilization: 0.5,
        lead_time_avg: 14,
        lead_time_std: 3,
        on_time_delivery_rate: 0.9,
        quality_score: 0.95,
        financial_health: 0.8,
        risk_factors: [],
      }));
    }

    return [{
      supplier_id: 'aggregate',
      material_id: 'all',
      current_capacity: 10000,
      max_capacity: 20000,
      utilization: 0.5,
      lead_time_avg: 14,
      lead_time_std: 3,
      on_time_delivery_rate: 0.9,
      quality_score: 0.95,
      financial_health: 0.8,
      risk_factors: [],
    }];
  }

  private async forecastSupplierSupply(
    config: SupplyForecastConfig,
    supplier: SupplierCapacitySignal,
  ): Promise<SupplyForecastResult> {
    const horizonDays = this.getHorizonDays(config.horizon);

    const forecastRequest: ForecastRequest = {
      organization_id: config.organization_id,
      model_type: PredictiveModelType.SUPPLY_FORECASTING,
      entity_type: 'supplier',
      entity_id: supplier.supplier_id,
      horizon: config.horizon,
      forecast_type: ForecastType.INTERVAL,
      confidence_level: config.confidence_level,
      metadata: { supplier, include_lead_time_variability: config.include_lead_time_variability },
    };

    const forecast = await this.predictiveIntelligence.generateForecast(forecastRequest);

    const forecastData = this.parseSupplyForecastData(forecast, horizonDays, supplier);

    return {
      supplier_id: supplier.supplier_id,
      material_id: supplier.material_id,
      forecast: forecastData,
      total_supply: forecastData.reduce((sum, d) => sum + d.available_quantity, 0),
      lead_time_trend: this.determineLeadTimeTrend(supplier),
      risk_score: this.calculateSupplyRisk(supplier),
      capacity_utilization: supplier.utilization,
      bottlenecks: this.identifyBottlenecks(supplier),
    };
  }

  private parseSupplyForecastData(
    forecast: ForecastEntity,
    horizonDays: number,
    supplier: SupplierCapacitySignal,
  ): Array<{ date: Date; available_quantity: number; lead_time_days: number; reliability: number }> {
    const pointForecast = forecast.point_forecast || {};
    const lowerBound = forecast.lower_bound || {};
    const upperBound = forecast.upper_bound || {};

    const data: Array<{ date: Date; available_quantity: number; lead_time_days: number; reliability: number }> = [];
    const startDate = new Date(forecast.forecast_for_start);

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = date.toISOString().split('T')[0];

      const quantity = pointForecast[`quantity_${dateKey}`] || supplier.current_capacity * supplier.utilization;
      const leadTime = pointForecast[`lead_time_${dateKey}`] || supplier.lead_time_avg;
      const reliability = pointForecast[`reliability_${dateKey}`] || supplier.on_time_delivery_rate;

      data.push({
        date,
        available_quantity: quantity,
        lead_time_days: leadTime,
        reliability,
      });
    }

    return data;
  }

  private determineLeadTimeTrend(supplier: SupplierCapacitySignal): 'improving' | 'stable' | 'degrading' {
    if (supplier.lead_time_std / supplier.lead_time_avg > 0.3) return 'degrading';
    return 'stable';
  }

  private calculateSupplyRisk(supplier: SupplierCapacitySignal): number {
    let risk = 0;
    risk += (1 - supplier.on_time_delivery_rate) * 30;
    risk += (1 - supplier.quality_score) * 20;
    risk += (1 - supplier.financial_health) * 25;
    risk += supplier.utilization > 0.9 ? 15 : supplier.utilization > 0.8 ? 10 : 0;
    risk += supplier.lead_time_std / supplier.lead_time_avg > 0.3 ? 10 : 0;
    return Math.min(100, Math.round(risk));
  }

  private identifyBottlenecks(supplier: SupplierCapacitySignal): string[] {
    const bottlenecks: string[] = [];
    if (supplier.utilization > 0.9) bottlenecks.push('Capacity near maximum');
    if (supplier.on_time_delivery_rate < 0.85) bottlenecks.push('Poor on-time delivery');
    if (supplier.quality_score < 0.9) bottlenecks.push('Quality concerns');
    if (supplier.financial_health < 0.7) bottlenecks.push('Supplier financial risk');
    if (supplier.lead_time_std / supplier.lead_time_avg > 0.3) bottlenecks.push('Unpredictable lead times');
    return bottlenecks;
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

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async scheduledDailySupplyForecast(): Promise<void> {
    this.logger.log('Running scheduled daily supply forecast');
  }
}