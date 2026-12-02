import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  PredictiveModel,
  PredictiveModelType,
  ModelFramework,
  ModelStatus,
  TrainingStatus,
  ModelTrainingRun,
  ModelPrediction,
  DemandForecast,
  SpendPrediction,
  SupplierRiskPrediction,
  AnomalyDetection,
  PriceOptimizationRecommendation,
  LeadTimePrediction,
  InventoryOptimizationRecommendation,
  ModelPerformanceTracking,
  WhatIfScenario,
  PredictiveAlert,
} from '../entities/predictive-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PredictiveMathUtil, TimeSeriesPoint } from '../utils/predictive-math.util';

export interface CreateModelDto {
  name: string;
  description?: string;
  model_type: PredictiveModelType;
  framework: ModelFramework;
  framework_version?: string;
  hyperparameters?: Record<string, any>;
  feature_config?: Record<string, any>;
  training_data_config?: Record<string, any>;
}

export interface TrainModelDto {
  training_config?: Record<string, any>;
}

export interface GenerateForecastDto {
  product_id: string;
  warehouse_id?: string;
  horizon_days?: number;
  granularity?: string;
  model_id?: string;
}

export interface GenerateSpendPredictionDto {
  category_id?: string;
  prediction_period: Date;
  model_id?: string;
}

export interface DetectAnomaliesDto {
  entity_type: string;
  entity_id: string;
  time_series_data: TimeSeriesPoint[];
  config?: {
    method?: 'zscore' | 'iqr' | 'isolation_forest' | 'statistical';
    threshold?: number;
    windowSize?: number;
    minPeriods?: number;
  };
}

export interface OptimizePriceDto {
  product_id: string;
  price_history: Array<{ price: number; quantity: number; timestamp: Date }>;
  model_id?: string;
}

export interface CalculateSupplierRiskDto {
  supplier_id: string;
  risk_components: {
    deliveryRisk: number;
    qualityRisk: number;
    financialRisk: number;
    complianceRisk: number;
    operationalRisk: number;
    reputationalRisk: number;
    concentrationRisk: number;
    weights?: Record<string, number>;
  };
  model_id?: string;
}

export interface CalculateSafetyStockDto {
  product_id: string;
  warehouse_id: string;
  demand_history: TimeSeriesPoint[];
  lead_time_days: number;
  lead_time_std_dev: number;
  service_level: number;
  review_period_days?: number;
}

export interface RunWhatIfScenarioDto {
  name: string;
  description?: string;
  scenario_type: string;
  base_parameters: Record<string, number>;
  scenario_parameters: Record<string, number>;
  simulation_function: string;
}

@Injectable()
export class PredictiveAnalyticsService {
  private readonly logger = new Logger(PredictiveAnalyticsService.name);

  constructor(
    @InjectRepository(PredictiveModel)
    private readonly modelRepo: Repository<PredictiveModel>,
    @InjectRepository(ModelTrainingRun)
    private readonly trainingRunRepo: Repository<ModelTrainingRun>,
    @InjectRepository(ModelPrediction)
    private readonly predictionRepo: Repository<ModelPrediction>,
    @InjectRepository(DemandForecast)
    private readonly demandForecastRepo: Repository<DemandForecast>,
    @InjectRepository(SpendPrediction)
    private readonly spendPredictionRepo: Repository<SpendPrediction>,
    @InjectRepository(SupplierRiskPrediction)
    private readonly supplierRiskRepo: Repository<SupplierRiskPrediction>,
    @InjectRepository(AnomalyDetection)
    private readonly anomalyRepo: Repository<AnomalyDetection>,
    @InjectRepository(PriceOptimizationRecommendation)
    private readonly priceOptimizationRepo: Repository<PriceOptimizationRecommendation>,
    @InjectRepository(LeadTimePrediction)
    private readonly leadTimeRepo: Repository<LeadTimePrediction>,
    @InjectRepository(InventoryOptimizationRecommendation)
    private readonly inventoryOptimizationRepo: Repository<InventoryOptimizationRecommendation>,
    @InjectRepository(ModelPerformanceTracking)
    private readonly performanceTrackingRepo: Repository<ModelPerformanceTracking>,
    @InjectRepository(WhatIfScenario)
    private readonly whatIfScenarioRepo: Repository<WhatIfScenario>,
    @InjectRepository(PredictiveAlert)
    private readonly alertRepo: Repository<PredictiveAlert>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectQueue('predictive-analytics')
    private readonly analyticsQueue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createModel(
    organizationId: string,
    userId: string,
    dto: CreateModelDto,
  ): Promise<PredictiveModel> {
    const organization = await this.orgRepo.findOneBy({ id: organizationId });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      model_type: dto.model_type,
      framework: dto.framework,
      framework_version: dto.framework_version,
      hyperparameters: dto.hyperparameters,
      feature_config: dto.feature_config,
      training_data_config: dto.training_data_config,
      status: ModelStatus.DRAFT,
      created_by: userId,
    });

    return this.modelRepo.save(model);
  }

  async getModels(organizationId: string, filters?: {
    model_type?: PredictiveModelType;
    status?: ModelStatus;
    limit?: number;
    offset?: number;
  }): Promise<{ data: PredictiveModel[]; total: number }> {
    const qb = this.modelRepo
      .createQueryBuilder('model')
      .where('model.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('model.createdBy', 'createdBy')
      .leftJoinAndSelect('model.deployedBy', 'deployedBy')
      .orderBy('model.created_at', 'DESC');

    if (filters?.model_type) {
      qb.andWhere('model.model_type = :model_type', { model_type: filters.model_type });
    }
    if (filters?.status) {
      qb.andWhere('model.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    if (filters?.limit) {
      qb.take(filters.limit);
    }
    if (filters?.offset) {
      qb.skip(filters.offset);
    }

    const data = await qb.getMany();
    return { data, total };
  }

  async getModelById(organizationId: string, modelId: string): Promise<PredictiveModel> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organization_id: organizationId },
      relations: ['createdBy', 'deployedBy', 'training_runs', 'predictions'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    return model;
  }

  async trainModel(
    organizationId: string,
    userId: string,
    modelId: string,
    dto: TrainModelDto,
  ): Promise<ModelTrainingRun> {
    const model = await this.getModelById(organizationId, modelId);

    if (model.status === ModelStatus.TRAINING) {
      throw new BadRequestException('Model is already training');
    }

    const trainingRun = this.trainingRunRepo.create({
      organization_id: organizationId,
      model_id: modelId,
      status: TrainingStatus.PENDING,
      training_config: dto.training_config,
      triggered_by: userId,
    });

    await this.trainingRunRepo.save(trainingRun);

    model.status = ModelStatus.TRAINING;
    await this.modelRepo.save(model);

    await this.analyticsQueue.add('train-model', {
      trainingRunId: trainingRun.id,
      modelId: model.id,
      organizationId,
      config: dto.training_config,
    });

    return trainingRun;
  }

  async generateDemandForecast(
    organizationId: string,
    userId: string,
    dto: GenerateForecastDto,
  ): Promise<DemandForecast[]> {
    const product = await this.productRepo.findOneBy({ id: dto.product_id });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const historicalData = await this.fetchDemandHistory(
      organizationId,
      dto.product_id,
      dto.warehouse_id,
    );

    if (historicalData.length < 12) {
      throw new BadRequestException('Insufficient historical data for forecasting');
    }

    let model: PredictiveModel | null = null;
    if (dto.model_id) {
      model = await this.modelRepo.findOneBy({ id: dto.model_id, organization_id: organizationId });
    } else {
      model = await this.getOrCreateDemandForecastModel(organizationId);
    }

    const forecastResult = PredictiveMathUtil.holtWintersForecast(historicalData, {
      method: 'holt_winters',
      seasonality: 'multiplicative',
      seasonLength: 12,
      horizon: dto.horizon_days || 30,
      confidenceLevel: 0.95,
    });

    const forecasts: DemandForecast[] = [];
    const baseDate = new Date();

    for (let i = 0; i < forecastResult.predictions.length; i++) {
      const forecastDate = new Date(baseDate);
      forecastDate.setDate(baseDate.getDate() + i + 1);

      const forecast = this.demandForecastRepo.create({
        organization_id: organizationId,
        product_id: dto.product_id,
        warehouse_id: dto.warehouse_id,
        forecast_date: forecastDate,
        predicted_demand: forecastResult.predictions[i],
        lower_bound: forecastResult.lowerBounds[i],
        upper_bound: forecastResult.upperBounds[i],
        mape: forecastResult.mape,
        bias: forecastResult.bias,
        model_features: forecastResult.modelInfo,
        model_id: model.id,
        granularity: dto.granularity || 'daily',
        horizon_days: dto.horizon_days || 30,
        generated_by: userId,
      });

      forecasts.push(forecast);
    }

    await this.demandForecastRepo.save(forecasts);

    await this.createPredictionRecords(organizationId, model.id, forecasts.map(f => ({
      entity_type: 'demand_forecast',
      entity_id: f.id,
      prediction_type: 'demand_forecast',
      input_features: { product_id: dto.product_id, warehouse_id: dto.warehouse_id },
      prediction_result: {
        predicted_demand: f.predicted_demand,
        lower_bound: f.lower_bound,
        upper_bound: f.upper_bound,
      },
      confidence_score: forecastResult.mape ? 100 - forecastResult.mape : null,
    })));

    this.eventEmitter.emit('demand.forecast.generated', {
      organizationId,
      productId: dto.product_id,
      forecasts: forecasts.length,
    });

    return forecasts;
  }

  async generateSpendPrediction(
    organizationId: string,
    userId: string,
    dto: GenerateSpendPredictionDto,
  ): Promise<SpendPrediction> {
    const historicalSpend = await this.fetchSpendHistory(
      organizationId,
      dto.category_id,
      dto.prediction_period,
    );

    if (historicalSpend.length < 6) {
      throw new BadRequestException('Insufficient historical spend data');
    }

    let model: PredictiveModel | null = null;
    if (dto.model_id) {
      model = await this.modelRepo.findOneBy({ id: dto.model_id, organization_id: organizationId });
    } else {
      model = await this.getOrCreateSpendPredictionModel(organizationId);
    }

    const forecastResult = PredictiveMathUtil.movingAverageForecast(
      historicalSpend,
      Math.min(6, historicalSpend.length),
      1,
    );

    const prediction = this.spendPredictionRepo.create({
      organization_id: organizationId,
      category_id: dto.category_id,
      prediction_period: dto.prediction_period,
      predicted_spend: forecastResult.predictions[0],
      lower_bound: forecastResult.lowerBounds[0],
      upper_bound: forecastResult.upperBounds[0],
      mape: forecastResult.mape,
      breakdown: await this.calculateSpendBreakdown(organizationId, dto.prediction_period),
      model_id: model?.id,
    });

    await this.spendPredictionRepo.save(prediction);

    this.eventEmitter.emit('spend.prediction.generated', {
      organizationId,
      categoryId: dto.category_id,
      predictedSpend: prediction.predicted_spend,
    });

    return prediction;
  }

  async detectAnomalies(
    organizationId: string,
    userId: string,
    dto: DetectAnomaliesDto,
  ): Promise<AnomalyDetection[]> {
    const config = {
      method: dto.config?.method || 'zscore',
      threshold: dto.config?.threshold || 3,
      windowSize: dto.config?.windowSize || 20,
      minPeriods: dto.config?.minPeriods || 5,
    };

    let anomalies: Array<{ index: number; timestamp: Date; value: number; score: number; isAnomaly: boolean }>;

    if (config.method === 'zscore') {
      anomalies = PredictiveMathUtil.detectAnomaliesZScore(dto.time_series_data, config);
    } else if (config.method === 'iqr') {
      anomalies = PredictiveMathUtil.detectAnomaliesIQR(dto.time_series_data, config);
    } else {
      anomalies = PredictiveMathUtil.detectAnomaliesZScore(dto.time_series_data, config);
    }

    const anomalyEntities: AnomalyDetection[] = [];

    for (const anomaly of anomalies.filter(a => a.isAnomaly)) {
      const model = await this.getOrCreateAnomalyDetectionModel(organizationId);

      const entity = this.anomalyRepo.create({
        organization_id: organizationId,
        entity_type: dto.entity_type,
        entity_id: dto.entity_id,
        anomaly_type: dto.config?.method || 'statistical',
        severity: anomaly.score > config.threshold * 2 ? 'high' : 'medium',
        anomaly_score: anomaly.score,
        threshold: config.threshold,
        expected_pattern: { method: config.method, window: config.windowSize },
        actual_pattern: { value: anomaly.value, timestamp: anomaly.timestamp },
        contributing_features: { index: anomaly.index },
        status: 'open',
        model_id: model.id,
      });

      anomalyEntities.push(entity);
    }

    if (anomalyEntities.length > 0) {
      await this.anomalyRepo.save(anomalyEntities);

      for (const anomaly of anomalyEntities) {
        await this.createPredictiveAlert(organizationId, {
          alert_type: 'anomaly_detected',
          entity_type: dto.entity_type,
          entity_id: dto.entity_id,
          severity: anomaly.severity,
          title: `Anomaly detected in ${dto.entity_type}`,
          message: `Anomaly score ${anomaly.anomaly_score.toFixed(2)} exceeds threshold ${anomaly.threshold}`,
          details: { anomaly_id: anomaly.id, score: anomaly.anomaly_score },
          recommended_actions: ['Investigate root cause', 'Review related metrics', 'Consider corrective action'],
          model_id: anomaly.model_id,
        });
      }
    }

    this.eventEmitter.emit('anomalies.detected', {
      organizationId,
      entityType: dto.entity_type,
      entityId: dto.entity_id,
      anomalyCount: anomalyEntities.length,
    });

    return anomalyEntities;
  }

  async optimizePrice(
    organizationId: string,
    userId: string,
    dto: OptimizePriceDto,
  ): Promise<PriceOptimizationRecommendation> {
    const product = await this.productRepo.findOneBy({ id: dto.product_id });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (dto.price_history.length < 3) {
      throw new BadRequestException('Need at least 3 price points for elasticity calculation');
    }

    const elasticityResult = PredictiveMathUtil.calculatePriceElasticity(dto.price_history);

    let model: PredictiveModel | null = null;
    if (dto.model_id) {
      model = await this.modelRepo.findOneBy({ id: dto.model_id, organization_id: organizationId });
    } else {
      model = await this.getOrCreatePriceOptimizationModel(organizationId);
    }

    const recommendation = this.priceOptimizationRepo.create({
      organization_id: organizationId,
      product_id: dto.product_id,
      current_price: elasticityResult.currentPrice,
      recommended_price: elasticityResult.optimalPrice,
      expected_volume_change_pct: elasticityResult.expectedVolumeChange,
      expected_revenue_change_pct: elasticityResult.expectedRevenueChange,
      expected_margin_change_pct: elasticityResult.expectedRevenueChange * 0.3,
      price_elasticity: {
        elasticity: elasticityResult.elasticity,
        confidence: elasticityResult.confidence,
      },
      competitor_analysis: await this.fetchCompetitorPrices(organizationId, dto.product_id),
      demand_forecast: await this.fetchDemandForecast(organizationId, dto.product_id),
      model_id: model?.id,
      status: 'pending',
    });

    await this.priceOptimizationRepo.save(recommendation);

    await this.createPredictiveAlert(organizationId, {
      alert_type: 'price_optimization',
      entity_type: 'product',
      entity_id: dto.product_id,
      severity: elasticityResult.expectedRevenueChange > 10 ? 'high' : 'medium',
      title: 'Price optimization opportunity',
      message: `Recommended price change from ${elasticityResult.currentPrice} to ${elasticityResult.optimalPrice.toFixed(2)} (${elasticityResult.expectedRevenueChange.toFixed(1)}% revenue impact)`,
      details: { recommendation_id: recommendation.id, elasticity: elasticityResult.elasticity },
      recommended_actions: ['Review recommendation', 'Analyze competitor impact', 'A/B test price change'],
      model_id: model?.id,
    });

    this.eventEmitter.emit('price.optimization.generated', {
      organizationId,
      productId: dto.product_id,
      recommendedPrice: elasticityResult.optimalPrice,
    });

    return recommendation;
  }

  async calculateSupplierRisk(
    organizationId: string,
    userId: string,
    dto: CalculateSupplierRiskDto,
  ): Promise<SupplierRiskPrediction> {
    const riskResult = PredictiveMathUtil.calculateSupplierRiskScore(dto.risk_components);

    let model: PredictiveModel | null = null;
    if (dto.model_id) {
      model = await this.modelRepo.findOneBy({ id: dto.model_id, organization_id: organizationId });
    } else {
      model = await this.getOrCreateSupplierRiskModel(organizationId);
    }

    const prediction = this.supplierRiskRepo.create({
      organization_id: organizationId,
      supplier_id: dto.supplier_id,
      risk_score: riskResult.totalScore,
      risk_level: riskResult.riskLevel,
      risk_factors: riskResult.breakdown,
      contributing_signals: await this.fetchSupplierSignals(organizationId, dto.supplier_id),
      model_id: model?.id,
      valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    await this.supplierRiskRepo.save(prediction);

    if (riskResult.riskLevel === 'high' || riskResult.riskLevel === 'critical') {
      await this.createPredictiveAlert(organizationId, {
        alert_type: 'supplier_risk',
        entity_type: 'supplier',
        entity_id: dto.supplier_id,
        severity: riskResult.riskLevel,
        title: `Supplier risk ${riskResult.riskLevel}`,
        message: `Supplier risk score: ${riskResult.totalScore}/100 (${riskResult.riskLevel})`,
        details: { prediction_id: prediction.id, breakdown: riskResult.breakdown },
        recommended_actions: ['Review supplier performance', 'Consider alternative suppliers', 'Negotiate risk mitigation terms'],
        model_id: model?.id,
      });
    }

    this.eventEmitter.emit('supplier.risk.calculated', {
      organizationId,
      supplierId: dto.supplier_id,
      riskScore: riskResult.totalScore,
      riskLevel: riskResult.riskLevel,
    });

    return prediction;
  }

  async calculateSafetyStock(
    organizationId: string,
    userId: string,
    dto: CalculateSafetyStockDto,
  ): Promise<InventoryOptimizationRecommendation> {
    const product = await this.productRepo.findOneBy({ id: dto.product_id });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const result = PredictiveMathUtil.calculateSafetyStock(
      dto.demand_history,
      dto.lead_time_days,
      dto.lead_time_std_dev,
      dto.service_level,
      dto.review_period_days,
    );

    const model = await this.getOrCreateInventoryOptimizationModel(organizationId);

    const recommendation = this.inventoryOptimizationRepo.create({
      organization_id: organizationId,
      product_id: dto.product_id,
      warehouse_id: dto.warehouse_id,
      recommendation_type: 'safety_stock',
      current_value: 0,
      recommended_value: result.safetyStock,
      expected_cost_savings: result.safetyStock * 0.1,
      service_level_target: dto.service_level * 100,
      rationale: {
        method: 'statistical_safety_stock',
        lead_time_days: dto.lead_time_days,
        lead_time_std_dev: dto.lead_time_std_dev,
        service_level: dto.service_level,
        avg_daily_demand: result.avgDailyDemand,
      },
      simulation_results: { reorder_point: result.reorderPoint },
      model_id: model.id,
      status: 'pending',
    });

    await this.inventoryOptimizationRepo.save(recommendation);

    this.eventEmitter.emit('inventory.optimization.generated', {
      organizationId,
      productId: dto.product_id,
      warehouseId: dto.warehouse_id,
      recommendationType: 'safety_stock',
    });

    return recommendation;
  }

  async runWhatIfScenario(
    organizationId: string,
    userId: string,
    dto: RunWhatIfScenarioDto,
  ): Promise<WhatIfScenario> {
    const simulationFn = this.getSimulationFunction(dto.scenario_type);
    if (!simulationFn) {
      throw new BadRequestException(`Unknown scenario type: ${dto.scenario_type}`);
    }

    const result = PredictiveMathUtil.runWhatIfScenario(
      dto.base_parameters,
      dto.scenario_parameters,
      simulationFn,
    );

    const scenario = this.whatIfScenarioRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      scenario_type: dto.scenario_type,
      base_parameters: dto.base_parameters,
      scenario_parameters: dto.scenario_parameters,
      simulation_results: result,
      comparison_metrics: {
        base: result.baseResult,
        scenario: result.scenarioResult,
        difference: result.difference,
        percent_change: result.percentChange,
        sensitivity: result.sensitivity,
      },
      created_by: userId,
    });

    await this.whatIfScenarioRepo.save(scenario);

    this.eventEmitter.emit('what_if.scenario.run', {
      organizationId,
      scenarioId: scenario.id,
      scenarioType: dto.scenario_type,
    });

    return scenario;
  }

  async getDemandForecasts(
    organizationId: string,
    filters: {
      product_id?: string;
      warehouse_id?: string;
      start_date?: Date;
      end_date?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: DemandForecast[]; total: number }> {
    const qb = this.demandForecastRepo
      .createQueryBuilder('forecast')
      .where('forecast.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('forecast.product', 'product')
      .leftJoinAndSelect('forecast.model', 'model')
      .orderBy('forecast.forecast_date', 'ASC');

    if (filters.product_id) {
      qb.andWhere('forecast.product_id = :product_id', { product_id: filters.product_id });
    }
    if (filters.warehouse_id) {
      qb.andWhere('forecast.warehouse_id = :warehouse_id', { warehouse_id: filters.warehouse_id });
    }
    if (filters.start_date) {
      qb.andWhere('forecast.forecast_date >= :start_date', { start_date: filters.start_date });
    }
    if (filters.end_date) {
      qb.andWhere('forecast.forecast_date <= :end_date', { end_date: filters.end_date });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getAnomalies(
    organizationId: string,
    filters: {
      entity_type?: string;
      entity_id?: string;
      status?: string;
      severity?: string;
      start_date?: Date;
      end_date?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: AnomalyDetection[]; total: number }> {
    const qb = this.anomalyRepo
      .createQueryBuilder('anomaly')
      .where('anomaly.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('anomaly.model', 'model')
      .leftJoinAndSelect('anomaly.assignedTo', 'assignedTo')
      .orderBy('anomaly.detectedAt', 'DESC');

    if (filters.entity_type) {
      qb.andWhere('anomaly.entity_type = :entity_type', { entity_type: filters.entity_type });
    }
    if (filters.entity_id) {
      qb.andWhere('anomaly.entity_id = :entity_id', { entity_id: filters.entity_id });
    }
    if (filters.status) {
      qb.andWhere('anomaly.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      qb.andWhere('anomaly.severity = :severity', { severity: filters.severity });
    }
    if (filters.start_date) {
      qb.andWhere('anomaly.detectedAt >= :start_date', { start_date: filters.start_date });
    }
    if (filters.end_date) {
      qb.andWhere('anomaly.detectedAt <= :end_date', { end_date: filters.end_date });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async updateAnomalyStatus(
    organizationId: string,
    anomalyId: string,
    status: string,
    userId: string,
    resolutionNotes?: string,
  ): Promise<AnomalyDetection> {
    const anomaly = await this.anomalyRepo.findOneBy({ id: anomalyId, organization_id: organizationId });
    if (!anomaly) {
      throw new NotFoundException('Anomaly not found');
    }

    anomaly.status = status;
    if (status === 'acknowledged' || status === 'resolved') {
      anomaly.acknowledged_by = userId;
      anomaly.acknowledged_at = new Date();
    }
    if (status === 'resolved') {
      anomaly.resolved_at = new Date();
      anomaly.resolution_notes = resolutionNotes;
    }

    return this.anomalyRepo.save(anomaly);
  }

  async getPriceOptimizationRecommendations(
    organizationId: string,
    filters: {
      product_id?: string;
      status?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: PriceOptimizationRecommendation[]; total: number }> {
    const qb = this.priceOptimizationRepo
      .createQueryBuilder('rec')
      .where('rec.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('rec.product', 'product')
      .leftJoinAndSelect('rec.model', 'model')
      .leftJoinAndSelect('rec.reviewedBy', 'reviewedBy')
      .orderBy('rec.created_at', 'DESC');

    if (filters.product_id) {
      qb.andWhere('rec.product_id = :product_id', { product_id: filters.product_id });
    }
    if (filters.status) {
      qb.andWhere('rec.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async approvePriceRecommendation(
    organizationId: string,
    recommendationId: string,
    userId: string,
    notes?: string,
  ): Promise<PriceOptimizationRecommendation> {
    const rec = await this.priceOptimizationRepo.findOneBy({ id: recommendationId, organization_id: organizationId });
    if (!rec) {
      throw new NotFoundException('Recommendation not found');
    }

    rec.status = 'approved';
    rec.reviewed_by = userId;
    rec.reviewed_at = new Date();
    rec.review_notes = notes;

    return this.priceOptimizationRepo.save(rec);
  }

  async getSupplierRiskPredictions(
    organizationId: string,
    filters: {
      supplier_id?: string;
      risk_level?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: SupplierRiskPrediction[]; total: number }> {
    const qb = this.supplierRiskRepo
      .createQueryBuilder('risk')
      .where('risk.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('risk.model', 'model')
      .orderBy('risk.created_at', 'DESC');

    if (filters.supplier_id) {
      qb.andWhere('risk.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    }
    if (filters.risk_level) {
      qb.andWhere('risk.risk_level = :risk_level', { risk_level: filters.risk_level });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getInventoryOptimizationRecommendations(
    organizationId: string,
    filters: {
      product_id?: string;
      warehouse_id?: string;
      recommendation_type?: string;
      status?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: InventoryOptimizationRecommendation[]; total: number }> {
    const qb = this.inventoryOptimizationRepo
      .createQueryBuilder('rec')
      .where('rec.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('rec.product', 'product')
      .leftJoinAndSelect('rec.model', 'model')
      .leftJoinAndSelect('rec.reviewedBy', 'reviewedBy')
      .orderBy('rec.created_at', 'DESC');

    if (filters.product_id) {
      qb.andWhere('rec.product_id = :product_id', { product_id: filters.product_id });
    }
    if (filters.warehouse_id) {
      qb.andWhere('rec.warehouse_id = :warehouse_id', { warehouse_id: filters.warehouse_id });
    }
    if (filters.recommendation_type) {
      qb.andWhere('rec.recommendation_type = :recommendation_type', { recommendation_type: filters.recommendation_type });
    }
    if (filters.status) {
      qb.andWhere('rec.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getWhatIfScenarios(
    organizationId: string,
    filters: {
      scenario_type?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: WhatIfScenario[]; total: number }> {
    const qb = this.whatIfScenarioRepo
      .createQueryBuilder('scenario')
      .where('scenario.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('scenario.createdBy', 'createdBy')
      .orderBy('scenario.created_at', 'DESC');

    if (filters.scenario_type) {
      qb.andWhere('scenario.scenario_type = :scenario_type', { scenario_type: filters.scenario_type });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getPredictiveAlerts(
    organizationId: string,
    filters: {
      alert_type?: string;
      entity_type?: string;
      entity_id?: string;
      severity?: string;
      status?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: PredictiveAlert[]; total: number }> {
    const qb = this.alertRepo
      .createQueryBuilder('alert')
      .where('alert.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('alert.model', 'model')
      .leftJoinAndSelect('alert.acknowledgedBy', 'acknowledgedBy')
      .orderBy('alert.created_at', 'DESC');

    if (filters.alert_type) {
      qb.andWhere('alert.alert_type = :alert_type', { alert_type: filters.alert_type });
    }
    if (filters.entity_type) {
      qb.andWhere('alert.entity_type = :entity_type', { entity_type: filters.entity_type });
    }
    if (filters.entity_id) {
      qb.andWhere('alert.entity_id = :entity_id', { entity_id: filters.entity_id });
    }
    if (filters.severity) {
      qb.andWhere('alert.severity = :severity', { severity: filters.severity });
    }
    if (filters.status) {
      qb.andWhere('alert.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async acknowledgeAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<PredictiveAlert> {
    const alert = await this.alertRepo.findOneBy({ id: alertId, organization_id: organizationId });
    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    alert.status = 'acknowledged';
    alert.acknowledged_by = userId;
    alert.acknowledged_at = new Date();

    return this.alertRepo.save(alert);
  }

  async resolveAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<PredictiveAlert> {
    const alert = await this.alertRepo.findOneBy({ id: alertId, organization_id: organizationId });
    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    alert.status = 'resolved';
    alert.acknowledged_by = userId;
    alert.acknowledged_at = new Date();
    alert.resolved_at = new Date();

    return this.alertRepo.save(alert);
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async scheduledDemandForecasting() {
    this.logger.log('Running scheduled demand forecasting...');
    // Implementation would fetch all active products and generate forecasts
  }

  @Cron(CronExpression.EVERY_WEEK)
  async scheduledSpendPrediction() {
    this.logger.log('Running scheduled spend prediction...');
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async scheduledAnomalyDetection() {
    this.logger.log('Running scheduled anomaly detection...');
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async scheduledModelPerformanceTracking() {
    this.logger.log('Running model performance tracking...');
  }

  private async fetchDemandHistory(
    organizationId: string,
    productId: string,
    warehouseId?: string,
  ): Promise<TimeSeriesPoint[]> {
    // This would integrate with inventory/order management modules
    // For now, return mock data
    return Array.from({ length: 36 }, (_, i) => ({
      timestamp: new Date(Date.now() - (35 - i) * 24 * 60 * 60 * 1000),
      value: 50 + 20 * Math.sin((2 * Math.PI * i) / 12) + Math.random() * 10,
    }));
  }

  private async fetchSpendHistory(
    organizationId: string,
    categoryId?: string,
    predictionPeriod?: Date,
  ): Promise<TimeSeriesPoint[]> {
    return Array.from({ length: 12 }, (_, i) => ({
      timestamp: new Date(predictionPeriod?.getTime() || Date.now() - (11 - i) * 30 * 24 * 60 * 60 * 1000),
      value: 100000 + Math.random() * 50000,
    }));
  }

  private async calculateSpendBreakdown(
    organizationId: string,
    period: Date,
  ): Promise<Record<string, number>> {
    return {
      'direct_materials': 50000,
      'indirect_materials': 20000,
      'services': 30000,
      'capex': 15000,
    };
  }

  private async fetchCompetitorPrices(
    organizationId: string,
    productId: string,
  ): Promise<Record<string, any>> {
    return {
      competitors: [
        { name: 'Competitor A', price: 95 },
        { name: 'Competitor B', price: 105 },
        { name: 'Competitor C', price: 98 },
      ],
      market_avg: 99.33,
      position: 'above_average',
    };
  }

  private async fetchDemandForecast(
    organizationId: string,
    productId: string,
  ): Promise<Record<string, any>> {
    return {
      next_30_days: 1500,
      trend: 'increasing',
      seasonality_factor: 1.15,
    };
  }

  private async fetchSupplierSignals(
    organizationId: string,
    supplierId: string,
  ): Promise<Record<string, any>> {
    return {
      on_time_delivery_rate: 0.85,
      defect_rate: 0.02,
      dispute_count: 3,
      financial_health_score: 75,
      compliance_score: 90,
    };
  }

  private async getOrCreateDemandForecastModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.DEMAND_FORECASTING,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Demand Forecasting Model',
        description: 'Auto-created Holt-Winters demand forecasting model',
        model_type: PredictiveModelType.DEMAND_FORECASTING,
        framework: ModelFramework.PROPHET,
        status: ModelStatus.DEPLOYED,
        hyperparameters: { seasonality: 'multiplicative', season_length: 12 },
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async getOrCreateSpendPredictionModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.SPEND_PREDICTION,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Spend Prediction Model',
        description: 'Auto-created spend prediction model',
        model_type: PredictiveModelType.SPEND_PREDICTION,
        framework: ModelFramework.SCIKIT_LEARN,
        status: ModelStatus.DEPLOYED,
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async getOrCreateAnomalyDetectionModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.ANOMALY_DETECTION,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Anomaly Detection Model',
        description: 'Auto-created statistical anomaly detection model',
        model_type: PredictiveModelType.ANOMALY_DETECTION,
        framework: ModelFramework.SCIKIT_LEARN,
        status: ModelStatus.DEPLOYED,
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async getOrCreatePriceOptimizationModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.PRICE_OPTIMIZATION,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Price Optimization Model',
        description: 'Auto-created price elasticity based optimization model',
        model_type: PredictiveModelType.PRICE_OPTIMIZATION,
        framework: ModelFramework.SCIKIT_LEARN,
        status: ModelStatus.DEPLOYED,
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async getOrCreateSupplierRiskModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.SUPPLIER_RISK,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Supplier Risk Model',
        description: 'Auto-created multi-factor supplier risk scoring model',
        model_type: PredictiveModelType.SUPPLIER_RISK,
        framework: ModelFramework.XGBOOST,
        status: ModelStatus.DEPLOYED,
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async getOrCreateInventoryOptimizationModel(organizationId: string): Promise<PredictiveModel> {
    let model = await this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        model_type: PredictiveModelType.INVENTORY_OPTIMIZATION,
        status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]),
      },
      order: { created_at: 'DESC' },
    });

    if (!model) {
      model = this.modelRepo.create({
        organization_id: organizationId,
        name: 'Default Inventory Optimization Model',
        description: 'Auto-created inventory optimization model',
        model_type: PredictiveModelType.INVENTORY_OPTIMIZATION,
        framework: ModelFramework.SCIKIT_LEARN,
        status: ModelStatus.DEPLOYED,
      });
      await this.modelRepo.save(model);
    }

    return model;
  }

  private async createPredictionRecords(
    organizationId: string,
    modelId: string,
    predictions: Array<{
      entity_type: string;
      entity_id: string;
      prediction_type: string;
      input_features: Record<string, any>;
      prediction_result: Record<string, any>;
      confidence_score?: number;
    }>,
  ): Promise<void> {
    const records = predictions.map(p =>
      this.predictionRepo.create({
        organization_id: organizationId,
        model_id: modelId,
        ...p,
      }),
    );
    await this.predictionRepo.save(records);
  }

  private async createPredictiveAlert(
    organizationId: string,
    alert: {
      alert_type: string;
      entity_type: string;
      entity_id: string;
      severity: string;
      title: string;
      message: string;
      details?: Record<string, any>;
      recommended_actions?: string[];
      model_id?: string;
    },
  ): Promise<PredictiveAlert> {
    const alertEntity = this.alertRepo.create({
      organization_id: organizationId,
      ...alert,
      status: 'active',
    });
    return this.alertRepo.save(alertEntity);
  }

  private getSimulationFunction(scenarioType: string): ((params: Record<string, number>) => number) | null {
    const functions: Record<string, (params: Record<string, number>) => number> = {
      inventory_cost: (params) =>
        (params.avg_inventory || 0) * (params.holding_cost || 0) +
        (params.annual_demand / (params.order_qty || 1)) * (params.ordering_cost || 0) +
        (params.stockout_rate || 0) * (params.stockout_cost || 0),

      revenue_impact: (params) =>
        (params.price || 0) * (params.volume || 0) * (1 - (params.cost_pct || 0) / 100),

      supplier_risk_cost: (params) =>
        (params.risk_score || 0) * (params.spend_at_risk || 0) / 100,

      working_capital: (params) =>
        (params.avg_inventory || 0) + (params.avg_receivables || 0) - (params.avg_payables || 0),
    };

    return functions[scenarioType] || null;
  }
}