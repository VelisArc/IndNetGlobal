import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  AssetHealthMonitoring,
  FailurePrediction,
  MaintenanceOptimization,
  SparePartsOptimization,
  PredictiveWorkOrder,
  AssetReliabilityAnalysis,
} from '../entities/predictive-maintenance.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Asset } from '../../assets/entities/asset.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';
import { AssetsModule } from '../../assets/assets.module';

export interface HealthReadingRequest {
  assetId: string;
  parameterName: string;
  value: number;
  unit: string;
  sensorId?: string;
  sensorLocation?: string;
  readingType?: 'continuous' | 'periodic' | 'event_based';
  quality?: 'good' | 'uncertain' | 'bad';
}

export interface FailurePredictionRequest {
  assetId: string;
  failureMode?: string;
}

export interface MaintenanceOptimizationRequest {
  assetId: string;
  optimizationType: MaintenanceOptimization['optimization_type'];
}

@Injectable()
export class PredictiveMaintenanceService implements OnModuleInit {
  private readonly logger = new Logger(PredictiveMaintenanceService.name);

  constructor(
    @InjectRepository(AssetHealthMonitoring)
    private readonly healthRepo: Repository<AssetHealthMonitoring>,
    @InjectRepository(FailurePrediction)
    private readonly predictionRepo: Repository<FailurePrediction>,
    @InjectRepository(MaintenanceOptimization)
    private readonly optimizationRepo: Repository<MaintenanceOptimization>,
    @InjectRepository(SparePartsOptimization)
    private readonly sparePartsRepo: Repository<SparePartsOptimization>,
    @InjectRepository(PredictiveWorkOrder)
    private readonly workOrderRepo: Repository<PredictiveWorkOrder>,
    @InjectRepository(AssetReliabilityAnalysis)
    private readonly reliabilityRepo: Repository<AssetReliabilityAnalysis>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Asset)
    private readonly assetRepo: Repository<Asset>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => MLAnalyticsService))
    private readonly mlService: MLAnalyticsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Predictive Maintenance Service initialized');
  }

  // ==================== ASSET HEALTH MONITORING ====================

  async recordHealthReading(
    organizationId: string,
    userId: string,
    reading: HealthReadingRequest,
  ): Promise<AssetHealthMonitoring> {
    // Get asset to verify it belongs to organization
    const asset = await this.assetRepo.findOne({
      where: { id: reading.assetId, organization_id: organizationId },
    });
    if (!asset) throw new Error('Asset not found');

    // Determine health status based on thresholds
    const thresholds = await this.getThresholdsForParameter(organizationId, reading.assetId, reading.parameterName);
    const healthStatus = this.evaluateHealthStatus(reading.value, thresholds);

    const healthRecord = this.healthRepo.create({
      organization_id: organizationId,
      asset_id: reading.assetId,
      parameter_name: reading.parameterName,
      value: reading.value,
      unit: reading.unit,
      thresholds,
      health_status: healthStatus,
      metadata: {
        sensor_id: reading.sensorId || 'unknown',
        sensor_location: reading.sensorLocation || 'unknown',
        reading_type: reading.readingType || 'periodic',
        quality: reading.quality || 'good',
        raw_value: reading.value,
      },
      timestamp: new Date(),
    });

    const saved = await this.healthRepo.save(healthRecord);

    // Check if this triggers a failure prediction
    if (healthStatus === 'critical' || healthStatus === 'warning') {
      await this.evaluateFailureRisk(organizationId, reading.assetId, userId);
    }

    // Emit event for real-time dashboards
    this.eventEmitter.emit('asset.health.recorded', {
      organizationId,
      asset_id: reading.assetId,
      parameter: reading.parameterName,
      value: reading.value,
      status: healthStatus,
    });

    return saved;
  }

  async getHealthHistory(
    organizationId: string,
    assetId: string,
    parameterName?: string,
    hours = 168, // 7 days default
  ): Promise<AssetHealthMonitoring[]> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    const query = this.healthRepo
      .createQueryBuilder('health')
      .where('health.organization_id = :organizationId', { organizationId })
      .andWhere('health.asset_id = :assetId', { assetId })
      .andWhere('health.timestamp >= :since', { since });

    if (parameterName) {
      query.andWhere('health.parameter_name = :parameterName', { parameterName });
    }

    return query.orderBy('health.timestamp', 'DESC').limit(1000).getMany();
  }

  async getCurrentHealthStatus(organizationId: string, assetId: string): Promise<any[]> {
    // Get latest reading for each parameter
    const subQuery = this.healthRepo
      .createQueryBuilder('h')
      .select('h.asset_id', 'asset_id')
      .addSelect('h.parameter_name', 'parameter_name')
      .addSelect('MAX(h.timestamp)', 'max_timestamp')
      .where('h.organization_id = :organizationId', { organizationId })
      .andWhere('h.asset_id = :assetId', { assetId })
      .groupBy('h.asset_id, h.parameter_name');

    const latestReadings = await this.healthRepo
      .createQueryBuilder('health')
      .innerJoin(
        (qb) => qb.from(subQuery.getQuery(), 'latest'),
        'latest',
        'health.asset_id = latest.asset_id AND health.parameter_name = latest.parameter_name AND health.timestamp = latest.max_timestamp',
      )
      .setParameters(subQuery.getParameters())
      .getMany();

    return latestReadings.map(r => ({
      parameter: r.parameter_name,
      value: r.value,
      unit: r.unit,
      status: r.health_status,
      trend: r.trend,
      timestamp: r.timestamp,
      thresholds: r.thresholds,
    }));
  }

  // ==================== FAILURE PREDICTIONS ====================

  async predictFailure(
    organizationId: string,
    userId: string,
    request: FailurePredictionRequest,
  ): Promise<FailurePrediction> {
    const asset = await this.assetRepo.findOne({
      where: { id: request.assetId, organization_id: organizationId },
    });
    if (!asset) throw new Error('Asset not found');

    // Get recent health data
    const healthData = await this.getHealthHistory(organizationId, request.assetId, undefined, 720); // 30 days

    // Use ML model for prediction
    let prediction: FailurePrediction;

    try {
      const mlResult = await this.mlService.predict({
        modelId: 'asset-failure-prediction',
        entityType: 'asset',
        entityId: request.assetId,
        features: this.prepareFailureFeatures(healthData, asset),
      }, organizationId);

      prediction = this.predictionRepo.create({
        organization_id: organizationId,
        asset_id: request.assetId,
        model_id: 'asset-failure-prediction-v1',
        failure_mode: mlResult.prediction.failure_mode || request.failureMode || 'general',
        prediction_date: new Date(),
        predicted_failure_date: mlResult.prediction.predicted_failure_date 
          ? new Date(mlResult.prediction.predicted_failure_date) 
          : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        probability: mlResult.prediction.probability || 50,
        risk_level: this.calculateRiskLevel(mlResult.prediction.probability || 50),
        confidence: mlResult.confidence * 100,
        contributing_factors: mlResult.prediction.contributing_factors || [],
        recommended_actions: mlResult.prediction.recommended_actions || [],
        impact_assessment: mlResult.prediction.impact_assessment || {},
        status: 'active',
      });
    } catch (error) {
      // Fallback to rule-based prediction
      this.logger.warn('ML prediction failed, using rule-based', error);
      prediction = await this.ruleBasedFailurePrediction(organizationId, request.assetId, healthData);
    }

    const saved = await this.predictionRepo.save(prediction);

    // Notify if high risk
    if (prediction.risk_level === 'high' || prediction.risk_level === 'critical') {
      await this.notificationsService.createNotification({
        userId,
        type: 'asset_failure_prediction',
        title: `Failure Prediction: ${prediction.failure_mode} for Asset ${asset.name || asset.id}`,
        body: `Probability: ${prediction.probability}%, Predicted: ${prediction.predicted_failure_date.toISOString().split('T')[0]}`,
        priority: prediction.risk_level === 'critical' ? 'critical' : 'high',
        action_data: { predictionId: saved.id, asset_id: request.assetId },
      });
    }

    // Emit event
    this.eventEmitter.emit('asset.failure.predicted', { prediction: saved, asset });

    return saved;
  }

  async getActivePredictions(
    organizationId: string,
    assetId?: string,
  ): Promise<FailurePrediction[]> {
    const query = this.predictionRepo
      .createQueryBuilder('pred')
      .where('pred.organization_id = :organizationId', { organizationId })
      .andWhere('pred.status IN (:...statuses)', { statuses: ['active', 'acknowledged', 'in_progress'] });

    if (assetId) {
      query.andWhere('pred.asset_id = :assetId', { assetId });
    }

    return query.orderBy('pred.risk_level', 'DESC').addOrderBy('pred.predicted_failure_date', 'ASC').getMany();
  }

  async acknowledgePrediction(
    predictionId: string,
    organizationId: string,
    userId: string,
  ): Promise<FailurePrediction> {
    const prediction = await this.predictionRepo.findOne({
      where: { id: predictionId, organization_id: organizationId },
    });
    if (!prediction) throw new Error('Prediction not found');

    prediction.status = 'acknowledged';
    prediction.acknowledged_by = userId;
    prediction.acknowledged_at = new Date();

    return this.predictionRepo.save(prediction);
  }

  async resolvePrediction(
    predictionId: string,
    organizationId: string,
    userId: string,
    resolutionNotes: string,
    status: 'resolved' | 'false_positive' | 'superseded' = 'resolved',
  ): Promise<FailurePrediction> {
    const prediction = await this.predictionRepo.findOne({
      where: { id: predictionId, organization_id: organizationId },
    });
    if (!prediction) throw new Error('Prediction not found');

    prediction.status = status;
    prediction.resolved_by = userId;
    prediction.resolved_at = new Date();
    prediction.resolution_notes = resolutionNotes;

    return this.predictionRepo.save(prediction);
  }

  // ==================== MAINTENANCE OPTIMIZATION ====================

  async optimizeMaintenance(
    organizationId: string,
    userId: string,
    request: MaintenanceOptimizationRequest,
  ): Promise<MaintenanceOptimization> {
    const asset = await this.assetRepo.findOne({
      where: { id: request.assetId, organization_id: organizationId },
    });
    if (!asset) throw new Error('Asset not found');

    // Get current maintenance strategy
    const currentStrategy = await this.getCurrentMaintenanceStrategy(organizationId, request.assetId);

    // Analyze failure history
    const failureHistory = await this.getFailureHistory(organizationId, request.assetId);

    // Use ML for optimization
    let optimizedStrategy: MaintenanceOptimization['optimized_strategy'];

    try {
      const mlResult = await this.mlService.predict({
        modelId: 'maintenance-optimization',
        entityType: 'asset',
        entityId: request.assetId,
        features: {
          current_strategy: currentStrategy,
          failure_history: failureHistory,
          asset_type: asset.category,
          criticality: asset.criticality,
        },
      }, organizationId);

      optimizedStrategy = this.normalizeMaintenanceStrategy(mlResult.prediction);
    } catch (error) {
      // Rule-based optimization
      optimizedStrategy = this.ruleBasedOptimization(currentStrategy, failureHistory);
    }

    // Calculate ROI
    const roi = this.calculateMaintenanceROI(currentStrategy, optimizedStrategy);

    const optimization = this.optimizationRepo.create({
      organization_id: organizationId,
      asset_id: request.assetId,
      optimization_type: request.optimizationType,
      current_strategy: currentStrategy,
      optimized_strategy: {
        ...optimizedStrategy,
        cost_savings_pct: roi.costSavingsPct,
        downtime_reduction_pct: roi.downtimeReductionPct,
        reliability_improvement_pct: roi.reliabilityImprovementPct,
      },
      condition_monitoring_plan: this.generateMonitoringPlan(request.assetId, optimizedStrategy),
      roi_analysis: roi,
      status: 'proposed',
      created_by: userId,
    });

    return this.optimizationRepo.save(optimization);
  }

  async getMaintenanceOptimizations(
    organizationId: string,
    assetId?: string,
    status?: string,
  ): Promise<MaintenanceOptimization[]> {
    const query = this.optimizationRepo
      .createQueryBuilder('opt')
      .where('opt.organization_id = :organizationId', { organizationId });

    if (assetId) query.andWhere('opt.asset_id = :assetId', { assetId });
    if (status) query.andWhere('opt.status = :status', { status });

    return query.orderBy('opt.created_at', 'DESC').getMany();
  }

  // ==================== SPARE PARTS OPTIMIZATION ====================

  async optimizeSpareParts(
    organizationId: string,
    userId: string,
    assetId: string,
  ): Promise<SparePartsOptimization[]> {
    // Get asset BOM and critical parts
    const parts = await this.getAssetCriticalParts(organizationId, assetId);

    const optimizations: SparePartsOptimization[] = [];

    for (const part of parts) {
      const demandForecast = await this.forecastPartDemand(organizationId, assetId, part.part_number);
      const optimized = this.calculateOptimalInventory(part, demandForecast);

      const optimization = this.sparePartsRepo.create({
        organization_id: organizationId,
        asset_id: assetId,
        part_number: part.part_number,
        part_name: part.part_name,
        manufacturer: part.manufacturer,
        supplier_id: part.supplier_id,
        criticality: part.criticality,
        failure_data: part.failure_data,
        current_inventory: part.current_inventory,
        optimized_inventory: optimized,
        demand_forecast: demandForecast,
        stock_status: this.evaluateStockStatus(part.current_inventory, optimized),
        recommendations: this.generateSparePartRecommendations(part, optimized, demandForecast),
      });

      optimizations.push(await this.sparePartsRepo.save(optimization));
    }

    return optimizations;
  }

  // ==================== WORK ORDERS ====================

  async createPredictiveWorkOrder(
    organizationId: string,
    userId: string,
    data: {
      assetId: string;
      title: string;
      description?: string;
      workType: PredictiveWorkOrder['work_type'];
      priority: PredictiveWorkOrder['priority'];
      predictedFailureId?: string;
      tasks: PredictiveWorkOrder['tasks'];
      scheduling: PredictiveWorkOrder['scheduling'];
      costEstimate: PredictiveWorkOrder['cost_estimate'];
      assignedTo?: string;
    },
  ): Promise<PredictiveWorkOrder> {
    const asset = await this.assetRepo.findOne({
      where: { id: data.assetId, organization_id: organizationId },
    });
    if (!asset) throw new Error('Asset not found');

    // Generate WO number
    const woCount = await this.workOrderRepo.count({ where: { organization_id: organizationId } });
    const woNumber = `PM-WO-${String(woCount + 1).padStart(6, '0')}`;

    let predictiveInsights = {};
    if (data.predictedFailureId) {
      const prediction = await this.predictionRepo.findOne({
        where: { id: data.predictedFailureId, organization_id: organizationId },
      });
      if (prediction) {
        predictiveInsights = {
          failure_probability: prediction.probability,
          time_to_failure_days: Math.ceil((prediction.predicted_failure_date.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
          risk_level: prediction.risk_level,
          recommended_window_start: prediction.predicted_failure_date,
          recommended_window_end: new Date(prediction.predicted_failure_date.getTime() + 7 * 24 * 60 * 60 * 1000),
        };

        // Link prediction
        prediction.work_order_created = true;
        prediction.work_order_id = woNumber;
        await this.predictionRepo.save(prediction);
      }
    }

    const workOrder = this.workOrderRepo.create({
      organization_id: organizationId,
      asset_id: data.assetId,
      wo_number: woNumber,
      title: data.title,
      description: data.description,
      work_type: data.workType,
      priority: data.priority,
      predicted_failure_id: data.predictedFailureId,
      predictive_insights: predictiveInsights,
      tasks: data.tasks,
      scheduling: data.scheduling,
      cost_estimate: data.costEstimate,
      created_by: userId,
      assigned_to: data.assignedTo,
    });

    return this.workOrderRepo.save(workOrder);
  }

  async getPredictiveWorkOrders(
    organizationId: string,
    filters?: {
      assetId?: string;
      status?: string;
      priority?: string;
    },
  ): Promise<PredictiveWorkOrder[]> {
    const query = this.workOrderRepo
      .createQueryBuilder('wo')
      .where('wo.organization_id = :organizationId', { organizationId });

    if (filters?.assetId) query.andWhere('wo.asset_id = :assetId', { asset_id: filters.assetId });
    if (filters?.status) query.andWhere('wo.status = :status', { status: filters.status });
    if (filters?.priority) query.andWhere('wo.priority = :priority', { priority: filters.priority });

    return query.orderBy('wo.priority', 'DESC').addOrderBy('wo.created_at', 'DESC').getMany();
  }

  // ==================== RELIABILITY ANALYSIS ====================

  async runReliabilityAnalysis(
    organizationId: string,
    userId: string,
    assetId: string,
    period: 'monthly' | 'quarterly' | 'annual' = 'monthly',
  ): Promise<AssetReliabilityAnalysis> {
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: organizationId },
    });
    if (!asset) throw new Error('Asset not found');

    const { startDate, endDate } = this.getPeriodRange(period);
    
    // Get work orders in period
    const workOrders = await this.workOrderRepo.find({
      where: {
        organization_id: organizationId,
        asset_id: assetId,
        created_at: Between(startDate, endDate),
      },
    });

    // Calculate reliability metrics
    const metrics = this.calculateReliabilityMetrics(workOrders, asset, period);
    const failureAnalysis = this.analyzeFailures(workOrders);
    const maintenancePerformance = this.analyzeMaintenancePerformance(workOrders);
    const costAnalysis = this.analyzeMaintenanceCosts(workOrders);

    const analysis = this.reliabilityRepo.create({
      organization_id: organizationId,
      asset_id: assetId,
      analysis_date: new Date(),
      analysis_period: period,
      reliability_metrics: metrics,
      failure_analysis: failureAnalysis,
      maintenance_performance: maintenancePerformance,
      cost_analysis: costAnalysis,
      improvement_opportunities: this.identifyImprovementOpportunities(metrics, failureAnalysis),
    });

    return this.reliabilityRepo.save(analysis);
  }

  // ==================== HELPER METHODS ====================

  private async getThresholdsForParameter(
    organizationId: string,
    assetId: string,
    parameterName: string,
  ): Promise<any> {
    // In production, fetch from asset configuration or CMMS
    // Return defaults based on parameter type
    const defaults: Record<string, any> = {
      vibration: { warning_low: 0, warning_high: 4.5, critical_low: 0, critical_high: 7.0, normal_range: [0, 2.5] },
      temperature: { warning_low: -10, warning_high: 80, critical_low: -20, critical_high: 100, normal_range: [20, 60] },
      pressure: { warning_low: 0, warning_high: 150, critical_low: 0, critical_high: 200, normal_range: [50, 120] },
      oil_quality: { warning_low: 0, warning_high: 8, critical_low: 0, critical_high: 10, normal_range: [0, 4] },
      current: { warning_low: 0, warning_high: 90, critical_low: 0, critical_high: 100, normal_range: [20, 80] },
    };

    return defaults[parameterName] || { warning_low: 0, warning_high: 100, critical_low: 0, critical_high: 150, normal_range: [0, 80] };
  }

  private evaluateHealthStatus(value: number, thresholds: any): 'normal' | 'warning' | 'critical' | 'unknown' {
    if (value >= thresholds.critical_high || value <= thresholds.critical_low) return 'critical';
    if (value >= thresholds.warning_high || value <= thresholds.warning_low) return 'warning';
    return 'normal';
  }

  private calculateRiskLevel(probability: number): 'low' | 'medium' | 'high' | 'critical' {
    if (probability >= 80) return 'critical';
    if (probability >= 60) return 'high';
    if (probability >= 30) return 'medium';
    return 'low';
  }

  private async evaluateFailureRisk(
    organizationId: string,
    assetId: string,
    userId: string,
  ): Promise<void> {
    // Check if there's already an active high-risk prediction
    const existing = await this.predictionRepo.findOne({
      where: {
        organization_id: organizationId,
        asset_id: assetId,
        status: In(['active', 'acknowledged']),
        risk_level: In(['high', 'critical']),
      },
    });

    if (!existing) {
      await this.predictFailure(organizationId, userId, { assetId });
    }
  }

  private prepareFailureFeatures(healthData: AssetHealthMonitoring[], asset: Asset): Record<string, any> {
    // Aggregate health data into features
    const params = new Map<string, number[]>();
    for (const reading of healthData) {
      if (!params.has(reading.parameter_name)) params.set(reading.parameter_name, []);
      params.get(reading.parameter_name)!.push(reading.value);
    }

    const features: Record<string, any> = {
      asset_type: asset.category,
      criticality: asset.criticality,
      age_years: asset.purchase_date ? (Date.now() - new Date(asset.purchase_date).getTime()) / (1000 * 60 * 60 * 24 * 365) : 0,
    };

    for (const [param, values] of params) {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      const max = Math.max(...values);
      const min = Math.min(...values);
      const trend = values.length > 1 ? (values[values.length - 1] - values[0]) / values.length : 0;
      
      features[`${param}_avg`] = avg;
      features[`${param}_max`] = max;
      features[`${param}_min`] = min;
      features[`${param}_trend`] = trend;
    }

    return features;
  }

  private async ruleBasedFailurePrediction(
    organizationId: string,
    assetId: string,
    healthData: AssetHealthMonitoring[],
  ): Promise<FailurePrediction> {
    // Simple rule-based prediction based on health trends
    const criticalParams = healthData.filter(h => h.health_status === 'critical').length;
    const warningParams = healthData.filter(h => h.health_status === 'warning').length;
    
    let probability = 10;
    if (criticalParams > 0) probability = 85;
    else if (warningParams > 2) probability = 65;
    else if (warningParams > 0) probability = 40;

    return this.predictionRepo.create({
      organization_id: organizationId,
      asset_id: assetId,
      model_id: 'rule-based-v1',
      failure_mode: 'degradation',
      prediction_date: new Date(),
      predicted_failure_date: new Date(Date.now() + (100 - probability) * 24 * 60 * 60 * 1000),
      probability,
      risk_level: this.calculateRiskLevel(probability),
      confidence: 70,
      contributing_factors: healthData.filter(h => h.health_status !== 'normal').map(h => ({
        parameter: h.parameter_name,
        current_value: h.value,
        threshold: h.thresholds.warning_high,
        weight: h.health_status === 'critical' ? 0.8 : 0.4,
        trend: h.trend > 0 ? ('increasing' as const) : h.trend < 0 ? ('decreasing' as const) : ('stable' as const),
      })),
      recommended_actions: [
        { action: 'Schedule inspection', priority: 'scheduled', description: 'Inspect asset for degradation signs', estimated_cost: 5000, estimated_downtime_hours: 2, required_parts: [], required_skills: ['mechanical'] },
      ],
      impact_assessment: { production_loss_estimate: 0, safety_risk: 'low', environmental_risk: 'none', quality_impact: 'none', financial_exposure: 0 },
      status: 'active',
    });
  }

  private async getCurrentMaintenanceStrategy(organizationId: string, asset_id: string): Promise<any> {
    // In production, fetch from CMMS
    return {
      type: 'preventive',
      frequency_days: 90,
      tasks: [
        { task: 'Lubrication', frequency: '90 days', last_done: '2024-01-15', cost: 2000 },
        { task: 'Vibration Analysis', frequency: '30 days', last_done: '2024-02-01', cost: 5000 },
        { task: 'Oil Analysis', frequency: '180 days', last_done: '2023-12-01', cost: 8000 },
      ],
      annual_cost: 150000,
      annual_downtime_hours: 48,
      mtbf: 2000,
      mttr: 8,
    };
  }

  private async getFailureHistory(organizationId: string, assetId: string): Promise<any[]> {
    const workOrders = await this.workOrderRepo.find({
      where: { organization_id: organizationId, asset_id: assetId, work_type: 'corrective' },
      order: { created_at: 'DESC' },
      take: 50,
    });

    return workOrders.map(wo => ({
      date: wo.created_at,
      failure_mode: wo.title,
      duration_hours: wo.actuals?.downtime_hours || 0,
      cost: wo.actuals?.total_actual_cost || 0,
    }));
  }

  private normalizeMaintenanceStrategy(
    prediction: Record<string, any>,
  ): MaintenanceOptimization['optimized_strategy'] {
    const validTypes = ['predictive', 'condition_based', 'reliability_centered'] as const;
    const type = validTypes.find((candidate) => candidate === prediction.type);
    const tasks = Array.isArray(prediction.tasks) ? prediction.tasks : [];
    const isValidTask = (task: any) =>
      task &&
      typeof task.task === 'string' &&
      ['time', 'condition', 'event'].includes(task.trigger_type) &&
      typeof task.frequency === 'string' &&
      Number.isFinite(Number(task.estimated_cost)) &&
      Number.isFinite(Number(task.estimated_duration_hours)) &&
      Array.isArray(task.required_skills) &&
      Array.isArray(task.required_parts);
    const numberFields = [
      'predicted_annual_cost',
      'predicted_annual_downtime_hours',
      'predicted_mtbf',
      'predicted_mttr',
    ] as const;

    if (
      !type ||
      tasks.length === 0 ||
      !tasks.every(isValidTask) ||
      !numberFields.every((field) => Number.isFinite(Number(prediction[field])))
    ) {
      throw new Error('ML model returned an invalid maintenance strategy');
    }

    return {
      type,
      tasks: tasks.map((task) => ({
        task: task.task,
        trigger_type: task.trigger_type,
        trigger_value: task.trigger_value,
        frequency: task.frequency,
        estimated_cost: Number(task.estimated_cost),
        estimated_duration_hours: Number(task.estimated_duration_hours),
        required_skills: task.required_skills,
        required_parts: task.required_parts,
      })),
      predicted_annual_cost: Number(prediction.predicted_annual_cost),
      predicted_annual_downtime_hours: Number(prediction.predicted_annual_downtime_hours),
      predicted_mtbf: Number(prediction.predicted_mtbf),
      predicted_mttr: Number(prediction.predicted_mttr),
      cost_savings_pct: 0,
      downtime_reduction_pct: 0,
      reliability_improvement_pct: 0,
    };
  }

  private ruleBasedOptimization(
    current: MaintenanceOptimization['current_strategy'],
    history: any[],
  ): MaintenanceOptimization['optimized_strategy'] {
    const failureRate = history.length / Math.max(1, (Date.now() - new Date(history[history.length - 1]?.date || Date.now()).getTime()) / (1000 * 60 * 60 * 24 * 365));
    
    return {
      type: 'condition_based',
      tasks: [
        { task: 'Continuous Vibration Monitoring', trigger_type: 'condition', trigger_value: { parameter: 'vibration', threshold: 4.5 }, frequency: 'continuous', estimated_cost: 50000, estimated_duration_hours: 0, required_skills: [], required_parts: [] },
        { task: 'Oil Analysis', trigger_type: 'time', trigger_value: '180 days', frequency: '180 days', estimated_cost: 8000, estimated_duration_hours: 1, required_skills: ['lubrication'], required_parts: ['oil_sample_kit'] },
        { task: 'Thermal Imaging', trigger_type: 'time', trigger_value: '90 days', frequency: '90 days', estimated_cost: 10000, estimated_duration_hours: 2, required_skills: ['electrical'], required_parts: [] },
      ],
      predicted_annual_cost: 120000,
      predicted_annual_downtime_hours: 24,
      predicted_mtbf: 4000,
      predicted_mttr: 4,
      cost_savings_pct: 0,
      downtime_reduction_pct: 0,
      reliability_improvement_pct: 0,
    };
  }

  private calculateMaintenanceROI(current: any, optimized: any): any {
    const costSavings = current.annual_cost - optimized.predicted_annual_cost;
    const costSavingsPct = (costSavings / current.annual_cost) * 100;
    const downtimeReduction = current.annual_downtime_hours - optimized.predicted_annual_downtime_hours;
    const downtimeReductionPct = (downtimeReduction / current.annual_downtime_hours) * 100;
    const reliabilityImprovement = ((optimized.predicted_mtbf - current.mtbf) / current.mtbf) * 100;

    return {
      implementation_cost: 200000, // Sensors, software, training
      annual_savings: costSavings + downtimeReduction * 5000, // $5000/hour downtime cost
      payback_period_months: 200000 / ((costSavings + downtimeReduction * 5000) / 12),
      npv_5_years: (costSavings + downtimeReduction * 5000) * 4.5 - 200000, // Simplified NPV
      irr: 25, // Estimated IRR %
      assumptions: [
        'Downtime cost: $5000/hour',
        'Sensor installation: $150,000',
        'Software license: $50,000/year',
        'Training: $20,000',
        'Maintenance labor rate unchanged',
      ],
      costSavingsPct,
      downtimeReductionPct,
      reliabilityImprovementPct: reliabilityImprovement,
    };
  }

  private generateMonitoringPlan(assetId: string, strategy: any): any {
    return {
      parameters: [
        { parameter: 'vibration', sensor_required: true, sensor_id: `VIB-${assetId}-001`, sampling_frequency: '1 Hz', thresholds: { warning: [2.5, 4.5], critical: [4.5, 7.0] }, analysis_method: 'ml_model' },
        { parameter: 'temperature', sensor_required: true, sensor_id: `TMP-${assetId}-001`, sampling_frequency: '1/min', thresholds: { warning: [60, 80], critical: [80, 100] }, analysis_method: 'threshold' },
        { parameter: 'oil_quality', sensor_required: false, sampling_frequency: '180 days', thresholds: { warning: [4, 8], critical: [8, 10] }, analysis_method: 'trend' },
      ],
      data_collection: 'automated',
      analysis_frequency: 'real_time',
    };
  }

  private async getAssetCriticalParts(organizationId: string, asset_id: string): Promise<any[]> {
    // In production, fetch from BOM/asset hierarchy
    return [
      {
        part_number: 'BRG-001',
        part_name: 'Main Bearing Assembly',
        manufacturer: 'SKF',
        supplier_id: 'SUP-001',
        criticality: 'critical',
        failure_data: { mtbf_hours: 8000, failure_rate_per_year: 1.1, lead_time_days: 30, lead_time_variability: 5, shelf_life_years: 5, obsolescence_risk: 'low' },
        current_inventory: { on_hand: 2, on_order: 0, reserved: 1, available: 1, reorder_point: 2, max_stock: 5, unit_cost: 45000, currency: 'INR', carrying_cost_pct: 20 },
      },
      {
        part_number: 'SEAL-001',
        part_name: 'Mechanical Seal Kit',
        manufacturer: 'Flowserve',
        supplier_id: 'SUP-002',
        criticality: 'essential',
        failure_data: { mtbf_hours: 4000, failure_rate_per_year: 2.2, lead_time_days: 14, lead_time_variability: 3, shelf_life_years: 3, obsolescence_risk: 'low' },
        current_inventory: { on_hand: 5, on_order: 0, reserved: 2, available: 3, reorder_point: 3, max_stock: 10, unit_cost: 12000, currency: 'INR', carrying_cost_pct: 20 },
      },
    ];
  }

  private async forecastPartDemand(organizationId: string, asset_id: string, part_number: string): Promise<any> {
    // Simple forecast based on failure rate
    return {
      average_monthly_demand: 0.2,
      demand_variability: 0.5,
      seasonality_factor: 1.0,
      trend: 'stable',
      forecast_horizon_months: 12,
    };
  }

  private calculateOptimalInventory(part: any, forecast: any): any {
    const annualDemand = forecast.average_monthly_demand * 12;
    const leadTimeDays = part.failure_data.lead_time_days;
    const unitCost = part.current_inventory.unit_cost;
    const carryingCostPct = part.current_inventory.carrying_cost_pct;
    
    // EOQ calculation
    const orderingCost = 5000; // Assumed
    const carryingCostPerUnit = unitCost * (carryingCostPct / 100);
    const eoq = Math.sqrt((2 * annualDemand * orderingCost) / carryingCostPerUnit);
    
    // Safety stock for 95% service level
    const zScore = 1.65;
    const demandStdDev = forecast.average_monthly_demand * forecast.demand_variability;
    const leadTimeStdDev = part.failure_data.lead_time_variability;
    const safetyStock = zScore * Math.sqrt(
      (leadTimeDays / 30) * Math.pow(demandStdDev, 2) +
      Math.pow(forecast.average_monthly_demand, 2) * Math.pow(leadTimeStdDev / 30, 2)
    );

    const avgDailyDemand = forecast.average_monthly_demand / 30;
    const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays + safetyStock);
    const maxStock = Math.ceil(reorderPoint + eoq);

    return {
      recommended_reorder_point: reorderPoint,
      recommended_max_stock: maxStock,
      recommended_safety_stock: Math.ceil(safetyStock),
      eoq: Math.ceil(eoq),
      order_frequency_days: Math.ceil(eoq / avgDailyDemand / 30) * 30,
      stockout_risk_pct: 5,
      carrying_cost_reduction_pct: 15,
    };
  }

  private evaluateStockStatus(current: any, optimized: any): 'adequate' | 'low' | 'critical' | 'excess' | 'obsolete' {
    const available = current.available || 0;
    if (available <= 0) return 'critical';
    if (available <= optimized.recommended_reorder_point) return 'low';
    if (available >= optimized.recommended_max_stock) return 'excess';
    return 'adequate';
  }

  private generateSparePartRecommendations(part: any, optimized: any, forecast: any): any[] {
    const recommendations = [];
    const current = part.current_inventory;

    if (current.on_hand < optimized.recommended_reorder_point) {
      recommendations.push({
        action: 'increase_stock',
        priority: current.on_hand === 0 ? 'high' : 'medium',
        description: `Reorder ${optimized.recommended_reorder_point - current.on_hand} units to reach safety stock`,
        estimated_impact: (optimized.recommended_reorder_point - current.on_hand) * current.unit_cost,
      });
    }

    if (current.on_hand > optimized.recommended_max_stock) {
      recommendations.push({
        action: 'decrease_stock',
        priority: 'low',
        description: `Excess stock of ${current.on_hand - optimized.recommended_max_stock} units, consider redistribution`,
        estimated_impact: (current.on_hand - optimized.recommended_max_stock) * current.unitCost * 0.1,
      });
    }

    if (part.failure_data.obsolescence_risk === 'high') {
      recommendations.push({
        action: 'find_alternative',
        priority: 'high',
        description: 'Part at obsolescence risk, qualify alternative supplier',
        estimated_impact: 0,
      });
    }

    return recommendations;
  }

  private calculateReliabilityMetrics(workOrders: any[], asset: any, period: string): any {
    const corrective = workOrders.filter(wo => wo.work_type === 'corrective');
    const preventive = workOrders.filter(wo => wo.work_type === 'preventive');
    const predictive = workOrders.filter(wo => wo.work_type === 'predictive');

    const totalDowntime = workOrders.reduce((sum, wo) => sum + (wo.actuals?.downtime_hours || 0), 0);
    const unplannedDowntime = corrective.reduce((sum, wo) => sum + (wo.actuals?.downtime_hours || 0), 0);
    const plannedDowntime = preventive.reduce((sum, wo) => sum + (wo.actuals?.downtime_hours || 0), 0);

    const periodHours = period === 'monthly' ? 720 : period === 'quarterly' ? 2160 : 8760;
    const availability = ((periodHours - totalDowntime) / periodHours) * 100;

    return {
      mtbf_hours: corrective.length > 0 ? periodHours / corrective.length : periodHours,
      mttr_hours: corrective.length > 0 ? corrective.reduce((s, wo) => s + (wo.actuals?.downtime_hours || 0), 0) / corrective.length : 0,
      availability_pct: availability,
      reliability_pct: availability, // Simplified
      failure_rate: corrective.length / (periodHours / 8760), // Annualized
      total_failures: corrective.length,
      total_downtime_hours: totalDowntime,
      planned_downtime_hours: plannedDowntime,
      unplanned_downtime_hours: unplannedDowntime,
    };
  }

  private analyzeFailures(workOrders: any[]): any {
    const corrective = workOrders.filter(wo => wo.work_type === 'corrective');
    
    const byMode: Record<string, any> = {};
    const byCause: Record<string, number> = {};
    const byComponent: Record<string, number> = {};

    for (const wo of corrective) {
      const mode = wo.title || 'unknown';
      byMode[mode] = byMode[mode] || { count: 0, mtbf: 0, avg_repair_time: 0 };
      byMode[mode].count++;
      
      // Would parse cause/component from description
    }

    // Find recurring failures
    const recurring = Object.entries(byMode)
      .filter(([, data]) => data.count > 1)
      .map(([mode, data]) => ({ mode, count: data.count, trend: 'stable' }));

    return { by_mode: byMode, by_cause: byCause, by_component: byComponent, recurring_failures: recurring };
  }

  private analyzeMaintenancePerformance(workOrders: any[]): any {
    const total = workOrders.length;
    const completed = workOrders.filter(wo => wo.status === 'completed').length;
    const preventive = workOrders.filter(wo => wo.work_type === 'preventive' || wo.work_type === 'predictive').length;
    const corrective = workOrders.filter(wo => wo.work_type === 'corrective').length;

    const completedWOs = workOrders.filter(wo => wo.status === 'completed');
    const avgDuration = completedWOs.length > 0
      ? completedWOs.reduce((s, wo) => s + (wo.actuals?.downtime_hours || 0), 0) / completedWOs.length
      : 0;

    return {
      pm_compliance_pct: total > 0 ? (preventive / (preventive + corrective)) * 100 : 100,
      cm_ratio: preventive > 0 ? corrective / preventive : 0,
      wo_completion_rate: total > 0 ? (completed / total) * 100 : 100,
      avg_wo_duration_hours: avgDuration,
      backlog_hours: workOrders.filter(wo => wo.status === 'open' || wo.status === 'planned').reduce((s, wo) => s + (wo.cost_estimate?.labor_hours || 0), 0),
      overtime_pct: 10, // Placeholder
    };
  }

  private analyzeMaintenanceCosts(workOrders: any[]): any {
    const totalCost = workOrders.reduce((s, wo) => s + (wo.actuals?.total_actual_cost || wo.cost_estimate?.total_estimated_cost || 0), 0);
    const preventiveCost = workOrders.filter(wo => wo.work_type === 'preventive' || wo.work_type === 'predictive').reduce((s, wo) => s + (wo.actuals?.total_actual_cost || 0), 0);
    const correctiveCost = workOrders.filter(wo => wo.work_type === 'corrective').reduce((s, wo) => s + (wo.actuals?.total_actual_cost || 0), 0);
    const predictiveCost = workOrders.filter(wo => wo.work_type === 'predictive').reduce((s, wo) => s + (wo.actuals?.total_actual_cost || 0), 0);

    return {
      total_maintenance_cost: totalCost,
      preventive_cost: preventiveCost,
      corrective_cost: correctiveCost,
      predictive_cost: predictiveCost,
      cost_per_operating_hour: totalCost / 720, // Monthly
      cost_trend: 'stable',
    };
  }

  private identifyImprovementOpportunities(metrics: any, failureAnalysis: any): any[] {
    const opportunities = [];

    if (metrics.availability_pct < 95) {
      opportunities.push({
        area: 'Availability',
        description: `Availability is ${metrics.availability_pct.toFixed(1)}%, target 95%+`,
        estimated_savings: (95 - metrics.availability_pct) * 720 * 5000, // Downtime cost
        implementation_effort: 'high',
        priority: 'high',
      });
    }

    if (metrics.cm_ratio > 0.5) {
      opportunities.push({
        area: 'Maintenance Strategy',
        description: 'High corrective-to-preventive ratio, shift to predictive',
        estimated_savings: metrics.corrective_cost * 0.3,
        implementation_effort: 'medium',
        priority: 'high',
      });
    }

    if (failureAnalysis.recurring_failures.length > 0) {
      opportunities.push({
        area: 'Recurring Failures',
        description: `${failureAnalysis.recurring_failures.length} recurring failure modes identified`,
        estimated_savings: failureAnalysis.recurring_failures.reduce((s, f) => s + f.count * 50000, 0),
        implementation_effort: 'medium',
        priority: 'high',
      });
    }

    return opportunities;
  }

  private getPeriodRange(period: string): { startDate: Date; endDate: Date } {
    const end = new Date();
    const start = new Date();
    
    switch (period) {
      case 'monthly': start.setMonth(start.getMonth() - 1); break;
      case 'quarterly': start.setMonth(start.getMonth() - 3); break;
      case 'annual': start.setFullYear(start.getFullYear() - 1); break;
    }

    return { startDate: start, endDate: end };
  }
}

export * from './predictive-maintenance.service';
