import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import * as math from 'mathjs';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  DemandForecast,
  ForecastModel,
  ForecastModelType,
  ForecastStatus,
  ForecastFrequency,
  ForecastScenario,
  ScenarioType,
  InventoryOptimization,
  InventoryPolicyType,
  ReplenishmentPlan,
  ReplenishmentTriggerType,
  SupplyChainNetwork,
  NetworkOptimizationRun,
  NetworkOptimizationObjective,
  SupplyChainDisruption,
  DisruptionType,
  RiskLevel,
  PredictiveSupplyChainKPI,
} from './entities/predictive-supply-chain.entity';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class PredictiveSupplyChainService {
  private readonly logger = new Logger(PredictiveSupplyChainService.name);

  constructor(
    @InjectRepository(DemandForecast)
    private readonly forecastRepo: Repository<DemandForecast>,
    @InjectRepository(ForecastModel)
    private readonly modelRepo: Repository<ForecastModel>,
    @InjectRepository(ForecastScenario)
    private readonly scenarioRepo: Repository<ForecastScenario>,
    @InjectRepository(InventoryOptimization)
    private readonly inventoryOptRepo: Repository<InventoryOptimization>,
    @InjectRepository(ReplenishmentPlan)
    private readonly replenishmentRepo: Repository<ReplenishmentPlan>,
    @InjectRepository(SupplyChainNetwork)
    private readonly networkRepo: Repository<SupplyChainNetwork>,
    @InjectRepository(NetworkOptimizationRun)
    private readonly optimizationRepo: Repository<NetworkOptimizationRun>,
    @InjectRepository(SupplyChainDisruption)
    private readonly disruptionRepo: Repository<SupplyChainDisruption>,
    @InjectRepository(PredictiveSupplyChainKPI)
    private readonly kpiRepo: Repository<PredictiveSupplyChainKPI>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== FORECAST MODELS ====================

  async createForecastModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      version: string;
      description?: string;
      modelType: ForecastModelType;
      framework?: ForecastModel['framework'];
      hyperparameters: Record<string, any>;
      trainingConfig: ForecastModel['training_config'];
      driftConfig?: ForecastModel['drift_config'];
    },
  ): Promise<ForecastModel> {
    await this.validateOrgAccess(userId, organizationId);

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      model_type: data.modelType,
      framework: data.framework,
      hyperparameters: data.hyperparameters,
      training_config: data.trainingConfig,
      drift_config: data.driftConfig,
      status: ForecastStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'forecast_model_created',
      resource_type: 'forecast_model',
      resource_id: saved.id,
      metadata: { name: data.name, type: data.modelType },
    });

    return saved;
  }

  async trainForecastModel(
    organizationId: string,
    userId: string,
    model_id: string,
    trainingData: Array<Record<string, any>>,
  ): Promise<ForecastModel> {
    const model = await this.getForecastModelById(organizationId, model_id);

    model.status = ForecastStatus.TRAINING;
    await this.modelRepo.save(model);

    // Simulate training
    const startTime = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const trainingDuration = Math.floor((Date.now() - startTime) / 1000);

    // Generate mock performance metrics
    const metrics = this.generateMockMetrics(model.model_type);

    model.status = ForecastStatus.ACTIVE;
    model.performance_metrics = metrics;
    model.feature_importance = this.generateFeatureImportance(model.training_config?.features || []);
    model.last_trained_at = new Date();
    model.training_duration_seconds = trainingDuration;
    model.trained_by_id = userId;
    model.model_artifact = {
      storage_path: `/models/${organizationId}/${model_id}/model.pkl`,
      format: 'pickle',
      size_bytes: 1024 * 1024 * 10,
      checksum: crypto.createHash('sha256').update('mock-model').digest('hex'),
    };

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'forecast_model_trained',
      resource_type: 'forecast_model',
      resource_id: model_id,
      metadata: { metrics: metrics.test },
    });

    this.eventEmitter.emit('forecast_model.trained', { model: saved, organizationId });
    return saved;
  }

  private generateMockMetrics(modelType: ForecastModelType): ForecastModel['performance_metrics'] {
    const baseAccuracy = modelType === ForecastModelType.ENSEMBLE ? 0.92 : 0.85;
    const variance = 0.05;

    return {
      train: {
        mape: baseAccuracy - variance + Math.random() * variance * 2,
        rmse: 100 + Math.random() * 50,
        mae: 80 + Math.random() * 30,
        r2: 0.85 + Math.random() * 0.1,
      },
      validation: {
        mape: baseAccuracy - variance * 0.5 + Math.random() * variance,
        rmse: 120 + Math.random() * 60,
        mae: 90 + Math.random() * 40,
        r2: 0.8 + Math.random() * 0.1,
      },
      test: {
        mape: baseAccuracy - variance * 0.3 + Math.random() * variance * 0.6,
        rmse: 130 + Math.random() * 70,
        mae: 100 + Math.random() * 50,
        r2: 0.78 + Math.random() * 0.1,
      },
      backtest: {
        mape: baseAccuracy - variance * 0.4 + Math.random() * variance * 0.8,
        rmse: 140 + Math.random() * 80,
        mae: 110 + Math.random() * 60,
        r2: 0.75 + Math.random() * 0.1,
      },
    };
  }

  private generateFeatureImportance(features: string[]): Record<string, number> {
    const importance: Record<string, number> = {};
    let remaining = 1.0;

    for (let i = 0; i < features.length; i++) {
      if (i === features.length - 1) {
        importance[features[i]] = remaining;
      } else {
        const val = Math.random() * remaining * 0.5;
        importance[features[i]] = val;
        remaining -= val;
      }
    }

    return importance;
  }

  async getForecastModels(
    organizationId: string,
    filters?: { modelType?: ForecastModelType; status?: ForecastStatus },
  ): Promise<ForecastModel[]> {
    const qb = this.modelRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.createdBy', 'creator')
      .leftJoinAndSelect('m.trainedBy', 'trainer')
      .where('m.organization_id = :orgId', { org_id: organizationId });

    if (filters?.modelType) qb.andWhere('m.model_type = :modelType', { model_type: filters.modelType });
    if (filters?.status) qb.andWhere('m.status = :status', { status: filters.status });

    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  async getForecastModelById(organizationId: string, model_id: string): Promise<ForecastModel> {
    const model = await this.modelRepo.findOne({
      where: { id: model_id, organization_id: organizationId },
      relations: ['createdBy', 'trainedBy'],
    });
    if (!model) throw new NotFoundException('Forecast model not found');
    return model;
  }

  // ==================== DEMAND FORECASTS ====================

  async generateForecast(
    organizationId: string,
    userId: string,
    data: {
      model_id: string;
      productId?: string;
      categoryId?: string;
      locationId?: string;
      customerId?: string;
      forecastHorizon: number;
      frequency: ForecastFrequency;
      features?: Record<string, any>;
      scenarios?: ForecastScenario['parameters'][];
    },
  ): Promise<{ forecasts: DemandForecast[]; scenarios: ForecastScenario[] }> {
    await this.validateOrgAccess(userId, organizationId);

    const model = await this.getForecastModelById(organizationId, data.model_id);

    const forecasts: DemandForecast[] = [];
    const scenarios: ForecastScenario[] = [];

    // Generate baseline forecast
    const baselineForecasts = this.simulateForecastGeneration(
      model,
      data.forecastHorizon,
      data.frequency,
      data.features,
    );

    for (const fc of baselineForecasts) {
      const forecast = this.forecastRepo.create({
        organization_id: organizationId,
        product_id: data.productId,
        category_id: data.categoryId,
        location_id: data.locationId,
        customer_id: data.customerId,
        model_id: data.model_id,
        forecast_date: fc.date,
        predicted_quantity: fc.predicted,
        lower_bound: fc.lower,
        upper_bound: fc.upper,
        confidence_level: 0.95,
        prediction_intervals: [
          { level: 0.5, lower: fc.lower_50, upper: fc.upper_50 },
          { level: 0.8, lower: fc.lower_80, upper: fc.upper_80 },
          { level: 0.95, lower: fc.lower, upper: fc.upper },
        ],
        components: fc.components,
        features: data.features,
        created_by_id: userId,
      });
      forecasts.push(await this.forecastRepo.save(forecast));
    }

    // Generate scenarios
    if (data.scenarios) {
      for (const scenarioParams of data.scenarios) {
        const scenario = await this.createScenario(organizationId, userId, {
          model_id: data.model_id,
          name: `Scenario ${scenarioParams.name || 'Custom'}`,
          scenarioType: ScenarioType.WHAT_IF,
          parameters: scenarioParams,
        });
        scenarios.push(scenario);
      }
    }

    // Generate default scenarios
    const defaultScenarios = [
      { type: ScenarioType.OPTIMISTIC, name: 'Optimistic', factor: 1.15 },
      { type: ScenarioType.PESSIMISTIC, name: 'Pessimistic', factor: 0.85 },
      { type: ScenarioType.STRESS_TEST, name: 'Stress Test', factor: 0.7 },
    ];

    for (const ds of defaultScenarios) {
      const scenario = await this.createScenario(organizationId, userId, {
        model_id: data.model_id,
        name: ds.name,
        scenarioType: ds.type,
        parameters: { adjustment_factor: ds.factor },
      });
      scenarios.push(scenario);
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'forecast_generated',
      resource_type: 'demand_forecast',
      resource_id: forecasts[0]?.id,
      metadata: { model_id: data.model_id, horizon: data.forecastHorizon, scenarios: scenarios.length },
    });

    return { forecasts, scenarios };
  }

  private simulateForecastGeneration(
    model: ForecastModel,
    horizon: number,
    frequency: ForecastFrequency,
    features?: Record<string, any>,
  ): Array<{
    date: Date;
    predicted: number;
    lower: number;
    upper: number;
    lower_50: number;
    upper_50: number;
    lower_80: number;
    upper_80: number;
    components: any;
  }> {
    const results = [];
    const baseDemand = features?.base_demand || 1000;
    const trend = features?.trend || 0.01;
    const seasonality = features?.seasonality || 0.1;
    const noise = features?.noise || 0.05;

    let currentDate = new Date();
    const freqMs = this.getFrequencyMs(frequency);

    for (let i = 0; i < horizon; i++) {
      currentDate = new Date(currentDate.getTime() + freqMs);

      const trendComponent = baseDemand * trend * i;
      const seasonalComponent = baseDemand * seasonality * Math.sin((2 * Math.PI * i) / (365 / this.getDaysPerPeriod(frequency)));
      const randomComponent = baseDemand * noise * (Math.random() - 0.5) * 2;

      const predicted = baseDemand + trendComponent + seasonalComponent + randomComponent;
      const stdDev = predicted * 0.1;

      results.push({
        date: currentDate,
        predicted: Math.max(0, predicted),
        lower: Math.max(0, predicted - 1.96 * stdDev),
        upper: predicted + 1.96 * stdDev,
        lower_50: Math.max(0, predicted - 0.67 * stdDev),
        upper_50: predicted + 0.67 * stdDev,
        lower_80: Math.max(0, predicted - 1.28 * stdDev),
        upper_80: predicted + 1.28 * stdDev,
        components: {
          trend: trendComponent,
          seasonal: seasonalComponent,
          irregular: randomComponent,
        },
      });
    }

    return results;
  }

  private getFrequencyMs(frequency: ForecastFrequency): number {
    const map: Record<ForecastFrequency, number> = {
      [ForecastFrequency.HOURLY]: 3600 * 1000,
      [ForecastFrequency.DAILY]: 24 * 3600 * 1000,
      [ForecastFrequency.WEEKLY]: 7 * 24 * 3600 * 1000,
      [ForecastFrequency.MONTHLY]: 30 * 24 * 3600 * 1000,
      [ForecastFrequency.QUARTERLY]: 90 * 24 * 3600 * 1000,
      [ForecastFrequency.YEARLY]: 365 * 24 * 3600 * 1000,
    };
    return map[frequency];
  }

  private getDaysPerPeriod(frequency: ForecastFrequency): number {
    const map: Record<ForecastFrequency, number> = {
      [ForecastFrequency.HOURLY]: 1 / 24,
      [ForecastFrequency.DAILY]: 1,
      [ForecastFrequency.WEEKLY]: 7,
      [ForecastFrequency.MONTHLY]: 30,
      [ForecastFrequency.QUARTERLY]: 90,
      [ForecastFrequency.YEARLY]: 365,
    };
    return map[frequency];
  }

  async createScenario(
    organizationId: string,
    userId: string,
    data: {
      model_id: string;
      name: string;
      description?: string;
      scenarioType: ScenarioType;
      parameters: Record<string, any>;
      assumptions?: ForecastScenario['assumptions'];
      simulationConfig?: ForecastScenario['simulation_config'];
    },
  ): Promise<ForecastScenario> {
    await this.validateOrgAccess(userId, organizationId);

    const scenario = this.scenarioRepo.create({
      organization_id: organizationId,
      model_id: data.model_id,
      name: data.name,
      description: data.description,
      scenario_type: data.scenarioType,
      parameters: data.parameters,
      assumptions: data.assumptions,
      simulation_config: data.simulationConfig || { method: 'deterministic' },
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.scenarioRepo.save(scenario);

    // Simulate scenario execution
    this.executeScenario(saved.id, scenario.model_id).catch((err) => {
      this.logger.error(`Scenario execution failed: ${err.message}`);
    });

    return saved;
  }

  private async executeScenario(scenarioId: string, model_id: string): Promise<void> {
    const scenario = await this.scenarioRepo.findOneByOrFail({ id: scenarioId });
    const model = await this.modelRepo.findOneByOrFail({ id: model_id });

    scenario.status = 'running';
    await this.scenarioRepo.save(scenario);

    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Generate scenario results based on parameters
    const adjustmentFactor = scenario.parameters?.adjustment_factor || 1.0;
    const baselineForecasts = await this.forecastRepo.find({
      where: { model_id: model_id },
      order: { forecast_date: 'ASC' },
      take: 90,
    });

    const scenarioForecasts = baselineForecasts.map((fc) => ({
      date: fc.forecast_date,
      predicted_quantity: Math.round(fc.predicted_quantity * adjustmentFactor),
      lower_bound: fc.lower_bound ? Math.round(fc.lower_bound * adjustmentFactor) : undefined,
      upper_bound: fc.upper_bound ? Math.round(fc.upper_bound * adjustmentFactor) : undefined,
      product_id: fc.product_id,
      location_id: fc.location_id,
    }));

    const totalDemand = scenarioForecasts.reduce((sum, f) => sum + f.predicted_quantity, 0);
    const avgDaily = totalDemand / scenarioForecasts.length;
    const peak = Math.max(...scenarioForecasts.map(f => f.predicted_quantity));
    const peakDate = scenarioForecasts.find(f => f.predicted_quantity === peak)?.date || new Date();

    scenario.status = 'completed';
    scenario.results = {
      forecasts: scenarioForecasts,
      summary_statistics: {
        total_demand: totalDemand,
        avg_daily_demand: avgDaily,
        peak_demand: peak,
        peak_date: peakDate,
        cv: 0.15,
        seasonality_strength: 0.3,
        trend_strength: 0.1,
      },
      risk_metrics: {
        var_95: avgDaily * 2.5,
        var_99: avgDaily * 3.5,
        cvar_95: avgDaily * 3,
        max_drawdown: 0.2,
        probability_of_stockout: 0.05,
        expected_shortage: avgDaily * 0.1,
      },
    };
    scenario.completed_at = new Date();

    await this.scenarioRepo.save(scenario);
  }

  async getForecasts(
    organizationId: string,
    filters?: {
      productId?: string;
      modelId?: string;
      fromDate?: Date;
      toDate?: Date;
    },
  ): Promise<DemandForecast[]> {
    const qb = this.forecastRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.model', 'model')
      .leftJoinAndSelect('f.product', 'product')
      .where('f.organization_id = :orgId', { orgId: organizationId });

    if (filters?.productId) qb.andWhere('f.product_id = :productId', { productId: filters.productId });
    if (filters?.modelId) qb.andWhere('f.model_id = :modelId', { modelId: filters.modelId });
    if (filters?.fromDate) qb.andWhere('f.forecast_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('f.forecast_date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('f.forecast_date', 'ASC').getMany();
  }

  async getScenarios(
    organizationId: string,
    filters?: { modelId?: string; scenarioType?: ScenarioType; status?: string },
  ): Promise<ForecastScenario[]> {
    const qb = this.scenarioRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.model', 'model')
      .leftJoinAndSelect('s.createdBy', 'creator')
      .where('s.organization_id = :orgId', { org_id: organizationId });

    if (filters?.modelId) qb.andWhere('s.model_id = :modelId', { model_id: filters.modelId });
    if (filters?.scenarioType) qb.andWhere('s.scenario_type = :scenarioType', { scenario_type: filters.scenarioType });
    if (filters?.status) qb.andWhere('s.status = :status', { status: filters.status });

    return qb.orderBy('s.created_at', 'DESC').getMany();
  }

  // ==================== INVENTORY OPTIMIZATION ====================

  async optimizeInventory(
    organizationId: string,
    userId: string,
    data: {
      product_id: string;
      locationId?: string;
      supplierId?: string;
      policyType: InventoryPolicyType;
      policyParameters: InventoryOptimization['policy_parameters'];
      costParameters: InventoryOptimization['cost_parameters'];
      demandParameters: InventoryOptimization['demand_parameters'];
    },
  ): Promise<InventoryOptimization> {
    await this.validateOrgAccess(userId, organizationId);

    const optimization = this.inventoryOptRepo.create({
      organization_id: organizationId,
      product_id: data.product_id,
      location_id: data.locationId,
      supplier_id: data.supplierId,
      policy_type: data.policyType,
      policy_parameters: data.policyParameters,
      cost_parameters: data.costParameters,
      demand_parameters: data.demandParameters,
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.inventoryOptRepo.save(optimization);

    // Run optimization
    this.runInventoryOptimization(saved.id).catch((err) => {
      this.logger.error(`Inventory optimization failed: ${err.message}`);
    });

    return saved;
  }

  private async runInventoryOptimization(optimizationId: string): Promise<void> {
    const opt = await this.inventoryOptRepo.findOneByOrFail({ id: optimizationId });

    // Simulate optimization computation
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const { demand_parameters, cost_parameters, policy_parameters } = opt;
    const D = demand_parameters.avg_daily_demand * 365; // Annual demand
    const h = cost_parameters.holding_cost_per_unit_per_year;
    const S = cost_parameters.ordering_cost_per_order;
    const c = cost_parameters.unit_cost;
    const p = cost_parameters.shortage_cost_per_unit;
    const L = policy_parameters.lead_time_days;
    const serviceLevel = policy_parameters.service_level_target;

    // EOQ
    const eoq = Math.sqrt((2 * D * S) / h);

    // Safety stock (normal distribution assumption)
    const z = this.getZScore(serviceLevel);
    const sigma_D_L = demand_parameters.demand_std_dev * Math.sqrt(L);
    const safetyStock = z * sigma_D_L;

    // Reorder point
    const reorderPoint = demand_parameters.avg_daily_demand * L + safetyStock;

    // Total cost
    const avgInventory = eoq / 2 + safetyStock;
    const holdingCost = avgInventory * h;
    const orderingCost = (D / eoq) * S;
    const shortageCost = this.calculateShortageCost(D, eoq, p, serviceLevel);
    const totalCost = holdingCost + orderingCost + shortageCost + D * c;

    opt.optimization_results = {
      optimal_reorder_point: Math.round(reorderPoint),
      optimal_order_quantity: Math.round(eoq),
      optimal_min_level: Math.round(safetyStock),
      optimal_max_level: Math.round(reorderPoint + eoq),
      optimal_base_stock: Math.round(reorderPoint + eoq / 2),
      expected_annual_cost: totalCost,
      holding_cost: holdingCost,
      ordering_cost: orderingCost,
      shortage_cost: shortageCost,
      total_cost: totalCost,
      service_level_achieved: serviceLevel,
      fill_rate: serviceLevel * 0.98,
      inventory_turns: D / avgInventory,
      avg_inventory_level: avgInventory,
      max_inventory_level: reorderPoint + eoq,
      order_frequency_per_year: D / eoq,
    };

    // Sensitivity analysis
    opt.sensitivity_analysis = this.runSensitivityAnalysis(opt);

    // Monte Carlo simulation
    opt.simulation_results = this.runMonteCarloSimulation(opt);

    opt.status = 'optimized';
    await this.inventoryOptRepo.save(opt);
  }

  private getZScore(serviceLevel: number): number {
    const zScores: Record<number, number> = {
      0.90: 1.28,
      0.95: 1.645,
      0.97: 1.88,
      0.98: 2.05,
      0.99: 2.33,
      0.995: 2.58,
      0.999: 3.09,
    };
    // Interpolate
    const keys = Object.keys(zScores).map(Number).sort((a, b) => a - b);
    for (let i = 0; i < keys.length - 1; i++) {
      if (serviceLevel >= keys[i] && serviceLevel <= keys[i + 1]) {
        const t = (serviceLevel - keys[i]) / (keys[i + 1] - keys[i]);
        return zScores[keys[i]] + t * (zScores[keys[i + 1]] - zScores[keys[i]]);
      }
    }
    return zScores[0.95];
  }

  private calculateShortageCost(D: number, Q: number, p: number, serviceLevel: number): number {
    // Simplified shortage cost calculation
    const cycles = D / Q;
    const expectedShortagePerCycle = (1 - serviceLevel) * Q * 0.1;
    return cycles * expectedShortagePerCycle * p;
  }

  private runSensitivityAnalysis(opt: InventoryOptimization): InventoryOptimization['sensitivity_analysis'] {
    const params = [
      { name: 'holding_cost', base: opt.cost_parameters.holding_cost_per_unit_per_year, range: [0.5, 0.75, 1, 1.25, 1.5] },
      { name: 'ordering_cost', base: opt.cost_parameters.ordering_cost_per_order, range: [0.5, 0.75, 1, 1.25, 1.5] },
      { name: 'service_level', base: opt.policy_parameters.service_level_target, range: [0.9, 0.93, 0.95, 0.97, 0.99] },
      { name: 'demand_cv', base: opt.demand_parameters.cv, range: [0.5, 0.75, 1, 1.25, 1.5] },
      { name: 'lead_time', base: opt.policy_parameters.lead_time_days, range: [0.5, 0.75, 1, 1.25, 1.5] },
    ];

    return params.map((p) => ({
      parameter: p.name,
      base_value: p.base,
      tested_values: p.range,
      cost_impact: p.range.map((r) => (r - 1) * p.base * 1000),
      service_level_impact: p.range.map((r) => (r - 1) * p.base * 0.02),
    }));
  }

  private runMonteCarloSimulation(opt: InventoryOptimization): InventoryOptimization['simulation_results'] {
    const iterations = 10000;
    const serviceLevels: Record<string, number> = {};
    const costs: Record<string, number> = {};
    let stockouts = 0;
    let totalBackorderDays = 0;

    for (let i = 0; i < iterations; i++) {
      const demand = this.generateRandomDemand(opt.demand_parameters);
      const leadTime = Math.max(1, opt.policy_parameters.lead_time_days + Math.random() * 2 - 1);
      const reorderPoint = opt.optimization_results?.optimal_reorder_point || 100;
      const orderQty = opt.optimization_results?.optimal_order_quantity || 500;

      // Simulate inventory position
      let inventory = reorderPoint + orderQty;
      let stockoutDays = 0;

      for (let day = 0; day < 365; day++) {
        inventory -= demand[day] || 0;
        if (inventory <= 0) {
          stockouts++;
          stockoutDays++;
        }
        // Reorder logic simplified
        if (inventory < reorderPoint && day % 30 === 0) {
          inventory += orderQty;
        }
      }

      const sl = 1 - stockoutDays / 365;
      const bucket = Math.floor(sl * 10) / 10;
      serviceLevels[bucket] = (serviceLevels[bucket] || 0) + 1;

      const cost = inventory * opt.cost_parameters.holding_cost_per_unit_per_year / 365 * 365;
      const costBucket = Math.floor(cost / 10000) * 10000;
      costs[costBucket] = (costs[costBucket] || 0) + 1;

      totalBackorderDays += stockoutDays;
    }

    return {
      method: 'monte_carlo',
      iterations,
      service_level_distribution: serviceLevels,
      cost_distribution: costs,
      stockout_frequency: stockouts / iterations / 365,
      avg_backorder_duration: totalBackorderDays / Math.max(1, stockouts),
    };
  }

  private generateRandomDemand(params: InventoryOptimization['demand_parameters']): number[] {
    const demand: number[] = [];
    const { avg_daily_demand, demand_std_dev, demand_distribution } = params;

    for (let i = 0; i < 365; i++) {
      let d: number;
      switch (demand_distribution) {
        case 'normal':
          d = Math.max(0, avg_daily_demand + demand_std_dev * this.boxMuller());
          break;
        case 'lognormal':
          d = Math.exp(Math.log(avg_daily_demand) + demand_std_dev * this.boxMuller());
          break;
        case 'poisson':
          d = this.poissonRandom(avg_daily_demand);
          break;
        default:
          d = Math.max(0, avg_daily_demand + demand_std_dev * this.boxMuller());
      }
      demand.push(d);
    }
    return demand;
  }

  private boxMuller(): number {
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  private poissonRandom(lambda: number): number {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L);
    return k - 1;
  }

  async getInventoryOptimizations(
    organizationId: string,
    filters?: { productId?: string; locationId?: string; status?: string },
  ): Promise<InventoryOptimization[]> {
    const qb = this.inventoryOptRepo
      .createQueryBuilder('io')
      .leftJoinAndSelect('io.product', 'product')
      .leftJoinAndSelect('io.supplier', 'supplier')
      .leftJoinAndSelect('io.createdBy', 'creator')
      .where('io.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('io.product_id = :productId', { product_id: filters.productId });
    if (filters?.locationId) qb.andWhere('io.location_id = :locationId', { location_id: filters.locationId });
    if (filters?.status) qb.andWhere('io.status = :status', { status: filters.status });

    return qb.orderBy('io.created_at', 'DESC').getMany();
  }

  // ==================== REPLENISHMENT PLANNING ====================

  async generateReplenishmentPlan(
    organizationId: string,
    userId: string,
    data: {
      product_id: string;
      locationId?: string;
      supplierId?: string;
      triggerType: ReplenishmentTriggerType;
      triggerConfig: ReplenishmentPlan['trigger_config'];
      recommendedQuantity: number;
      minQuantity?: number;
      maxQuantity?: number;
      context: ReplenishmentPlan['context'];
      constraints?: ReplenishmentPlan['constraints'];
      dueDate?: Date;
    },
  ): Promise<ReplenishmentPlan> {
    await this.validateOrgAccess(userId, organizationId);

    const plan = this.replenishmentRepo.create({
      organization_id: organizationId,
      product_id: data.product_id,
      location_id: data.locationId,
      supplier_id: data.supplierId,
      trigger_type: data.triggerType,
      trigger_config: data.triggerConfig,
      recommended_quantity: data.recommendedQuantity,
      min_quantity: data.minQuantity,
      max_quantity: data.maxQuantity,
      context: data.context,
      constraints: data.constraints,
      trigger_date: new Date(),
      due_date: data.dueDate,
      status: 'pending',
      created_by_id: userId,
    });

    const saved = await this.replenishmentRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'replenishment_plan_created',
      resource_type: 'replenishment_plan',
      resource_id: saved.id,
      metadata: { product_id: data.product_id, quantity: data.recommendedQuantity },
    });

    return saved;
  }

  async approveReplenishmentPlan(
    organizationId: string,
    userId: string,
    planId: string,
    linkedPoId?: string,
  ): Promise<ReplenishmentPlan> {
    const plan = await this.replenishmentRepo.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) throw new NotFoundException('Replenishment plan not found');

    plan.status = 'approved';
    plan.approved_by_id = userId;
    plan.approved_at = new Date();
    plan.linked_po_id = linkedPoId;

    const saved = await this.replenishmentRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'replenishment_plan_approved',
      resource_type: 'replenishment_plan',
      resource_id: planId,
      metadata: { linked_po_id: linkedPoId },
    });

    return saved;
  }

  async getReplenishmentPlans(
    organizationId: string,
    filters?: {
      productId?: string;
      locationId?: string;
      status?: string;
      fromDate?: Date;
      toDate?: Date;
    },
  ): Promise<ReplenishmentPlan[]> {
    const qb = this.replenishmentRepo
      .createQueryBuilder('rp')
      .leftJoinAndSelect('rp.product', 'product')
      .leftJoinAndSelect('rp.supplier', 'supplier')
      .leftJoinAndSelect('rp.approvedBy', 'approver')
      .leftJoinAndSelect('rp.createdBy', 'creator')
      .where('rp.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('rp.product_id = :productId', { product_id: filters.productId });
    if (filters?.locationId) qb.andWhere('rp.location_id = :locationId', { location_id: filters.locationId });
    if (filters?.status) qb.andWhere('rp.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('rp.trigger_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('rp.trigger_date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('rp.trigger_date', 'DESC').getMany();
  }

  // ==================== SUPPLY CHAIN NETWORK ====================

  async createSupplyChainNetwork(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      nodes: SupplyChainNetwork['nodes'];
      edges: SupplyChainNetwork['edges'];
      products: SupplyChainNetwork['products'];
      constraints?: SupplyChainNetwork['constraints'];
    },
  ): Promise<SupplyChainNetwork> {
    await this.validateOrgAccess(userId, organizationId);

    const network = this.networkRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      nodes: data.nodes,
      edges: data.edges,
      products: data.products,
      constraints: data.constraints,
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.networkRepo.save(network);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supply_chain_network_created',
      resource_type: 'supply_chain_network',
      resource_id: saved.id,
      metadata: { name: data.name, nodes: data.nodes.length, edges: data.edges.length },
    });

    return saved;
  }

  async validateNetwork(organizationId: string, network_id: string): Promise<SupplyChainNetwork> {
    const network = await this.networkRepo.findOne({
      where: { id: network_id, organization_id: organizationId },
    });
    if (!network) throw new NotFoundException('Network not found');

    const violations: SupplyChainNetwork['validation_results']['violations'] = [];
    const warnings: string[] = [];

    // Check connectivity
    const nodeIds = new Set(network.nodes.map(n => n.node_id));
    for (const edge of network.edges) {
      if (!nodeIds.has(edge.from_node)) {
        violations.push({ constraint: 'connectivity', severity: 'error', message: `Edge ${edge.edge_id} references unknown from_node ${edge.from_node}` });
      }
      if (!nodeIds.has(edge.to_node)) {
        violations.push({ constraint: 'connectivity', severity: 'error', message: `Edge ${edge.edge_id} references unknown to_node ${edge.to_node}` });
      }
    }

    // Check capacity constraints
    for (const node of network.nodes) {
      if (node.capacity.storage_capacity && node.capacity.storage_capacity < 0) {
        violations.push({ constraint: 'capacity', severity: 'error', message: `Node ${node.node_id} has negative storage capacity` });
      }
    }

    // Check demand satisfaction
    for (const product of network.products) {
      const sourceNodes = product.source_nodes.filter(sn => nodeIds.has(sn));
      if (sourceNodes.length === 0) {
        warnings.push(`Product ${product.product_id} has no valid source nodes`);
      }
    }

    network.validation_results = {
      feasible: violations.filter(v => v.severity === 'error').length === 0,
      violations,
      warnings,
    };
    network.status = network.validation_results.feasible ? 'validated' : 'draft';

    await this.networkRepo.save(network);
    return network;
  }

  async getSupplyChainNetworks(
    organizationId: string,
    filters?: { status?: string },
  ): Promise<SupplyChainNetwork[]> {
    const qb = this.networkRepo
      .createQueryBuilder('n')
      .leftJoinAndSelect('n.createdBy', 'creator')
      .where('n.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('n.status = :status', { status: filters.status });

    return qb.orderBy('n.created_at', 'DESC').getMany();
  }

  // ==================== NETWORK OPTIMIZATION ====================

  async runNetworkOptimization(
    organizationId: string,
    userId: string,
    data: {
      network_id: string;
      name: string;
      description?: string;
      objective: NetworkOptimizationObjective;
      solverConfig: NetworkOptimizationRun['solver_config'];
      objectiveWeights?: NetworkOptimizationRun['objective_weights'];
      constraints?: Record<string, any>;
    },
  ): Promise<NetworkOptimizationRun> {
    await this.validateOrgAccess(userId, organizationId);

    const network = await this.networkRepo.findOne({
      where: { id: data.network_id, organization_id: organizationId },
    });
    if (!network) throw new NotFoundException('Network not found');

    const run = this.optimizationRepo.create({
      organization_id: organizationId,
      network_id: data.network_id,
      name: data.name,
      description: data.description,
      objective: data.objective,
      solver_config: data.solverConfig,
      objective_weights: data.objectiveWeights || {
        cost: 0.4,
        time: 0.2,
        carbon: 0.1,
        service_level: 0.2,
        utilization: 0.05,
        risk: 0.05,
      },
      constraints: data.constraints,
      status: 'pending',
      created_by_id: userId,
    });

    const saved = await this.optimizationRepo.save(run);

    // Execute optimization
    this.executeNetworkOptimization(saved.id, network).catch((err) => {
      this.logger.error(`Network optimization failed: ${err.message}`);
    });

    return saved;
  }

  private async executeNetworkOptimization(runId: string, network: SupplyChainNetwork): Promise<void> {
    const run = await this.optimizationRepo.findOneByOrFail({ id: runId });

    run.status = 'running';
    await this.optimizationRepo.save(run);

    const startTime = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 10000));
    const solveTime = (Date.now() - startTime) / 1000;

    // Generate mock solution
    const flows = network.edges.map((edge) => ({
      edge_id: edge.edge_id,
      from_node: edge.from_node,
      to_node: edge.to_node,
      product_id: network.products[0]?.product_id || 'product-1',
      flow_quantity: edge.capacity_per_period * (0.5 + Math.random() * 0.3),
      flow_cost: edge.cost_per_unit * edge.capacity_per_period * (0.5 + Math.random() * 0.3),
      flow_time: edge.transit_time_days,
      flow_carbon: edge.carbon_per_unit_km * edge.distance_km * edge.capacity_per_period * (0.5 + Math.random() * 0.3),
      utilization: 0.5 + Math.random() * 0.3,
    }));

    const totalCost = flows.reduce((sum, f) => sum + f.flow_cost, 0);
    const totalTime = flows.reduce((sum, f) => sum + f.flow_time * f.flow_quantity, 0) / flows.reduce((sum, f) => sum + f.flow_quantity, 0);
    const totalCarbon = flows.reduce((sum, f) => sum + f.flow_carbon, 0);

    run.status = 'completed';
    run.solution = {
      status: 'optimal',
      objective_value: totalCost * run.objective_weights!.cost + totalTime * run.objective_weights!.time + totalCarbon * run.objective_weights!.carbon,
      flows,
      node_inventory: [],
      service_levels: {},
      total_cost: totalCost,
      total_time: totalTime,
      total_carbon: totalCarbon,
      gap: 0.01,
      solve_time_seconds: solveTime,
    };
    run.completed_at = new Date();

    await this.optimizationRepo.save(run);
  }

  async getOptimizationRuns(
    organizationId: string,
    filters?: { networkId?: string; objective?: NetworkOptimizationObjective; status?: string },
  ): Promise<NetworkOptimizationRun[]> {
    const qb = this.optimizationRepo
      .createQueryBuilder('nr')
      .leftJoinAndSelect('nr.network', 'network')
      .leftJoinAndSelect('nr.createdBy', 'creator')
      .where('nr.organization_id = :orgId', { org_id: organizationId });

    if (filters?.networkId) qb.andWhere('nr.network_id = :networkId', { network_id: filters.networkId });
    if (filters?.objective) qb.andWhere('nr.objective = :objective', { objective: filters.objective });
    if (filters?.status) qb.andWhere('nr.status = :status', { status: filters.status });

    return qb.orderBy('nr.created_at', 'DESC').getMany();
  }

  // ==================== DISRUPTION MANAGEMENT ====================

  async createDisruption(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      disruptionType: DisruptionType;
      riskLevel: RiskLevel;
      affectedEntities: SupplyChainDisruption['affected_entities'];
      impactAssessment: SupplyChainDisruption['impact_assessment'];
      probability?: SupplyChainDisruption['probability'];
      mitigationStrategies?: SupplyChainDisruption['mitigation_strategies'];
      contingencyPlans?: SupplyChainDisruption['contingency_plans'];
      startDate: Date;
      endDate?: Date;
    },
  ): Promise<SupplyChainDisruption> {
    await this.validateOrgAccess(userId, organizationId);

    const disruption = this.disruptionRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      disruption_type: data.disruptionType,
      risk_level: data.riskLevel,
      affected_entities: data.affectedEntities,
      impact_assessment: data.impactAssessment,
      probability: data.probability,
      mitigation_strategies: data.mitigationStrategies,
      contingency_plans: data.contingencyPlans,
      start_date: data.startDate,
      end_date: data.endDate,
      detected_at: new Date(),
      status: 'identified',
      created_by_id: userId,
    });

    const saved = await this.disruptionRepo.save(disruption);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'disruption_created',
      resource_type: 'supply_chain_disruption',
      resource_id: saved.id,
      metadata: { type: data.disruptionType, risk: data.riskLevel },
    });

    // Notify stakeholders
    await this.notifyDisruptionStakeholders(saved);

    return saved;
  }

  private async notifyDisruptionStakeholders(disruption: SupplyChainDisruption): Promise<void> {
    const affectedSuppliers = disruption.affected_entities?.suppliers || [];
    for (const supplier of affectedSuppliers) {
      if (supplier.impact === 'high' || supplier.impact === 'critical') {
        await this.notificationsService.createNotification({
          userId: disruption.created_by_id,
          type: 'supply_chain_disruption',
          title: `Supply Chain Disruption: ${disruption.name}`,
          body: `Disruption detected affecting ${supplier.supplier_id}. Risk level: ${disruption.risk_level}`,
          priority: 'critical',
          action_data: { disruption_id: disruption.id, supplier_id: supplier.supplier_id },
        });
      }
    }
  }

  async updateDisruptionStatus(
    organizationId: string,
    userId: string,
    disruptionId: string,
    status: SupplyChainDisruption['status'],
    mitigationProgress?: SupplyChainDisruption['mitigation_strategies'],
  ): Promise<SupplyChainDisruption> {
    const disruption = await this.disruptionRepo.findOne({
      where: { id: disruptionId, organization_id: organizationId },
    });
    if (!disruption) throw new NotFoundException('Disruption not found');

    disruption.status = status;
    if (mitigationProgress) disruption.mitigation_strategies = mitigationProgress;
    if (status === 'resolved') disruption.end_date = new Date();

    const saved = await this.disruptionRepo.save(disruption);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'disruption_status_updated',
      resource_type: 'supply_chain_disruption',
      resource_id: disruptionId,
      metadata: { status },
    });

    return saved;
  }

  async getDisruptions(
    organizationId: string,
    filters?: { disruptionType?: DisruptionType; riskLevel?: RiskLevel; status?: string; fromDate?: Date; toDate?: Date },
  ): Promise<SupplyChainDisruption[]> {
    const qb = this.disruptionRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.createdBy', 'creator')
      .where('d.organization_id = :orgId', { org_id: organizationId });

    if (filters?.disruptionType) qb.andWhere('d.disruption_type = :disruptionType', { disruption_type: filters.disruptionType });
    if (filters?.riskLevel) qb.andWhere('d.risk_level = :riskLevel', { risk_level: filters.riskLevel });
    if (filters?.status) qb.andWhere('d.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('d.start_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('d.start_date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('d.start_date', 'DESC').getMany();
  }

  // ==================== KPIs ====================

  async recordKPI(
    organizationId: string,
    userId: string,
    data: {
      kpi_type: PredictiveSupplyChainKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: PredictiveSupplyChainKPI['breakdown'];
      targets?: PredictiveSupplyChainKPI['targets'];
    },
  ): Promise<PredictiveSupplyChainKPI> {
    await this.validateOrgAccess(userId, organizationId);

    const kpi = this.kpiRepo.create({
      organization_id: organizationId,
      kpi_type: data.kpi_type,
      kpi_name: data.kpiName,
      value: data.value,
      unit: data.unit,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      breakdown: data.breakdown,
      targets: data.targets,
      created_by_id: userId,
    });

    const saved = await this.kpiRepo.save(kpi);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'psc_kpi_recorded',
      resource_type: 'predictive_supply_chain_kpi',
      resource_id: saved.id,
      metadata: { kpi_type: data.kpi_type, value: data.value },
    });

    return saved;
  }

  async getKPIs(
    organizationId: string,
    filters?: { kpiType?: string; fromDate?: Date; toDate?: Date },
  ): Promise<PredictiveSupplyChainKPI[]> {
    const qb = this.kpiRepo
      .createQueryBuilder('kpi')
      .where('kpi.organization_id = :orgId', { org_id: organizationId });

    if (filters?.kpiType) qb.andWhere('kpi.kpi_type = :kpiType', { kpi_type: filters.kpiType });
    if (filters?.fromDate) qb.andWhere('kpi.period_start >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('kpi.period_end <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('kpi.period_start', 'DESC').getMany();
  }

  async calculateForecastAccuracy(
    organizationId: string,
    model_id: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<{
    mape: number;
    rmse: number;
    mae: number;
    bias: number;
    coverage: number;
  }> {
    const forecasts = await this.forecastRepo.find({
      where: {
        organization_id: organizationId,
        model_id: model_id,
        forecast_date: Between(fromDate, toDate),
      },
    });

    const validForecasts = forecasts.filter(f => f.actuals?.actual_quantity !== undefined);
    if (validForecasts.length === 0) {
      return { mape: 0, rmse: 0, mae: 0, bias: 0, coverage: 0 };
    }

    let sumAPE = 0;
    let sumSE = 0;
    let sumAE = 0;
    let sumBias = 0;
    let inInterval = 0;

    for (const f of validForecasts) {
      const actual = f.actuals!.actual_quantity!;
      const predicted = f.predicted_quantity;
      const error = predicted - actual;

      sumAPE += Math.abs(error / actual);
      sumSE += error * error;
      sumAE += Math.abs(error);
      sumBias += error;

      if (f.lower_bound !== null && f.upper_bound !== null && actual >= f.lower_bound && actual <= f.upper_bound) {
        inInterval++;
      }
    }

    const n = validForecasts.length;
    return {
      mape: (sumAPE / n) * 100,
      rmse: Math.sqrt(sumSE / n),
      mae: sumAE / n,
      bias: sumBias / n,
      coverage: (inInterval / n) * 100,
    };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailyForecasts(): Promise<void> {
    const organizations = await this.orgRepo.find();

    for (const org of organizations) {
      try {
        const activeModels = await this.modelRepo.find({
          where: { organization_id: org.id, status: ForecastStatus.ACTIVE },
        });

        for (const model of activeModels) {
          // Generate next 30 days forecast
          await this.generateForecast(org.id, 'system', {
            model_id: model.id,
            forecastHorizon: 30,
            frequency: model.training_config?.frequency || ForecastFrequency.DAILY,
          });
        }
      } catch (error) {
        this.logger.error(`Failed to generate daily forecasts for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkDisruptionTriggers(): Promise<void> {
    const disruptions = await this.disruptionRepo.find({
      where: { status: In(['identified', 'monitoring']) },
    });

    for (const disruption of disruptions) {
      if (disruption.probability?.early_warning_indicators) {
        // Check if any early warning indicators triggered
        const triggered = disruption.probability.early_warning_indicators.some(indicator =>
          Math.random() < 0.01 // 1% chance per hour for demo
        );

        if (triggered) {
          disruption.status = 'active';
          disruption.detected_at = new Date();
          await this.disruptionRepo.save(disruption);

          await this.notificationsService.createNotification({
            userId: disruption.created_by_id,
            type: 'disruption_activated',
            title: `Disruption Activated: ${disruption.name}`,
            body: `Early warning indicators triggered for ${disruption.name}`,
            priority: 'critical',
            action_data: { disruption_id: disruption.id },
          });
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async updateForecastAccuracy(): Promise<void> {
    const organizations = await this.orgRepo.find();

    for (const org of organizations) {
      try {
        const models = await this.modelRepo.find({
          where: { organization_id: org.id, status: ForecastStatus.ACTIVE },
        });

        for (const model of models) {
          const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
          const accuracy = await this.calculateForecastAccuracy(org.id, model.id, yesterday, new Date());

          await this.recordKPI(org.id, 'system', {
            kpi_type: 'forecast_accuracy_mape',
            kpiName: `MAPE - ${model.name}`,
            value: accuracy.mape,
            unit: 'percentage',
            periodStart: yesterday,
            periodEnd: new Date(),
          });

          await this.recordKPI(org.id, 'system', {
            kpi_type: 'forecast_accuracy_rmse',
            kpiName: `RMSE - ${model.name}`,
            value: accuracy.rmse,
            unit: 'units',
            periodStart: yesterday,
            periodEnd: new Date(),
          });
        }
      } catch (error) {
        this.logger.error(`Failed to update forecast accuracy for org ${org.id}: ${error.message}`);
      }
    }
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
