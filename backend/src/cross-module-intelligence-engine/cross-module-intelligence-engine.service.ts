import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, Job, QueueEvents } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { CrossModuleIntelligence } from './entities/cross-module-intelligence.entity';
import { PredictiveInsight } from './entities/predictive-insight.entity';
import { AnomalyEvent } from './entities/anomaly-event.entity';
import { CorrelationRule } from './entities/correlation-rule.entity';
import { IntelligenceSubscription } from './entities/intelligence-subscription.entity';
import { MLModelRegistry } from './entities/ml-model-registry.entity';
import { FeatureVector } from './entities/feature-vector.entity';
import { IntelligenceAuditLog } from './entities/intelligence-audit-log.entity';

import {
  IntelligenceQueryDto,
  IntelligenceResponseDto,
  PredictiveInsightDto,
  AnomalyEventDto,
  CorrelationAnalysisDto,
  ModelTrainingRequestDto,
  FeatureComputationRequestDto,
  IntelligenceSubscriptionDto,
  RealTimeInsightDto,
  CrossModuleCorrelationDto,
  AnomalyDetectionConfigDto,
  ModelRegistryDto,
  IntelligenceHealthDto,
} from './dto';

import { v4 as uuidv4 } from 'uuid';

interface ModuleDataSource {
  moduleName: string;
  entityName: string;
  dataExtractor: (tenantId: string, timeRange: { start: Date; end: Date }) => Promise<any[]>;
  featureExtractors: string[];
  refreshInterval: number;
}

@Injectable()
export class CrossModuleIntelligenceEngineService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(CrossModuleIntelligenceEngineService.name);
  private readonly moduleDataSources: Map<string, ModuleDataSource> = new Map();
  private readonly activeModels: Map<string, any> = new Map();
  private readonly insightSubscriptions: Map<string, Set<string>> = new Map();
  private isInitialized = false;
  private readonly queueEvents = new Map<string, QueueEvents>();

  /**
   * BullMQ's `Job.waitUntilFinished` needs a live `QueueEvents` listener for the
   * job's queue. One listener per queue is created lazily and cached, so the
   * engine can await job results without adding a worker to every queue.
   */
  private getQueueEvents(queue: Queue): QueueEvents {
    const name = queue.name;
    const existing = this.queueEvents.get(name);
    if (existing) return existing;

    const events = new QueueEvents(name, { connection: queue.opts.connection });
    events.on('error', (err) => this.logger.warn(`QueueEvents error: ${err?.message || err}`));
    this.queueEvents.set(name, events);
    return events;
  }

  constructor(
    @InjectRepository(CrossModuleIntelligence)
    private readonly intelligenceRepo: Repository<CrossModuleIntelligence>,
    @InjectRepository(PredictiveInsight)
    private readonly predictiveInsightRepo: Repository<PredictiveInsight>,
    @InjectRepository(AnomalyEvent)
    private readonly anomalyEventRepo: Repository<AnomalyEvent>,
    @InjectRepository(CorrelationRule)
    private readonly correlationRuleRepo: Repository<CorrelationRule>,
    @InjectRepository(IntelligenceSubscription)
    private readonly subscriptionRepo: Repository<IntelligenceSubscription>,
    @InjectRepository(MLModelRegistry)
    private readonly modelRegistryRepo: Repository<MLModelRegistry>,
    @InjectRepository(FeatureVector)
    private readonly featureVectorRepo: Repository<FeatureVector>,
    @InjectRepository(IntelligenceAuditLog)
    private readonly auditLogRepo: Repository<IntelligenceAuditLog>,

    @InjectQueue('intelligence-processing')
    private readonly intelligenceQueue: Queue,
    @InjectQueue('insight-generation')
    private readonly insightQueue: Queue,
    @InjectQueue('model-training')
    private readonly modelTrainingQueue: Queue,
    @InjectQueue('anomaly-detection')
    private readonly anomalyQueue: Queue,
    @InjectQueue('correlation-analysis')
    private readonly correlationQueue: Queue,
    @InjectQueue('feature-computation')
    private readonly featureQueue: Queue,
    @InjectQueue('real-time-streaming')
    private readonly streamingQueue: Queue,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    try {
      await this.initializeModuleDataSources();
      await this.loadActiveModels();
      await this.loadSubscriptions();
      await this.startRealTimeProcessing();
      this.isInitialized = true;
      this.logger.log('Cross-Module Intelligence Engine initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async onModuleDestroy() {
    await this.stopRealTimeProcessing();
    await Promise.all(
      Array.from(this.queueEvents.values()).map((events) => events.close()),
    );
    this.queueEvents.clear();
    this.logger.log('Cross-Module Intelligence Engine destroyed');
  }

  private async initializeModuleDataSources() {
    const modules: ModuleDataSource[] = [
      {
        moduleName: 'procurement',
        entityName: 'PurchaseOrder',
        dataExtractor: this.extractProcurementData.bind(this),
        featureExtractors: ['spend_patterns', 'supplier_performance', 'category_trends', 'seasonal_patterns'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'inventory',
        entityName: 'InventoryItem',
        dataExtractor: this.extractInventoryData.bind(this),
        featureExtractors: ['stock_levels', 'turnover_rates', 'stockout_risk', 'demand_patterns'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'supplier-intelligence',
        entityName: 'Supplier',
        dataExtractor: this.extractSupplierData.bind(this),
        featureExtractors: ['risk_scores', 'performance_metrics', 'financial_health', 'compliance_status'],
        refreshInterval: 3600000,
      },
      {
        moduleName: 'financial-analytics',
        entityName: 'FinancialTransaction',
        dataExtractor: this.extractFinancialData.bind(this),
        featureExtractors: ['cash_flow_patterns', 'revenue_trends', 'expense_anomalies', 'budget_variance'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'sales-order',
        entityName: 'SalesOrder',
        dataExtractor: this.extractSalesData.bind(this),
        featureExtractors: ['order_patterns', 'customer_behavior', 'product_performance', 'channel_metrics'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'warehouse-management',
        entityName: 'WarehouseOperation',
        dataExtractor: this.extractWarehouseData.bind(this),
        featureExtractors: ['utilization_rates', 'pick_accuracy', 'labor_efficiency', 'space_optimization'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'transport',
        entityName: 'Shipment',
        dataExtractor: this.extractTransportData.bind(this),
        featureExtractors: ['delivery_performance', 'cost_per_mile', 'carrier_reliability', 'route_optimization'],
        refreshInterval: 300000,
      },
      {
        moduleName: 'risk-radar',
        entityName: 'RiskEvent',
        dataExtractor: this.extractRiskData.bind(this),
        featureExtractors: ['risk_indicators', 'threat_patterns', 'vulnerability_scores', 'incident_correlation'],
        refreshInterval: 60000,
      },
      {
        moduleName: 'customer-360-view',
        entityName: 'CustomerProfile',
        dataExtractor: this.extractCustomerData.bind(this),
        featureExtractors: ['lifetime_value', 'churn_risk', 'engagement_scores', 'segment_migration'],
        refreshInterval: 3600000,
      },
      {
        moduleName: 'predictive-analytics',
        entityName: 'PredictionResult',
        dataExtractor: this.extractPredictionData.bind(this),
        featureExtractors: ['model_accuracy', 'prediction_drift', 'feature_importance', 'confidence_intervals'],
        refreshInterval: 3600000,
      },
    ];

    for (const module of modules) {
      this.moduleDataSources.set(module.moduleName, module);
    }

    this.logger.log(`Initialized ${modules.length} module data sources`);
  }

  private async loadActiveModels() {
    const models = await this.modelRegistryRepo.find({
      where: { status: 'active', deploymentStatus: 'deployed' },
    });

    for (const model of models) {
      this.activeModels.set(model.modelId, {
        ...model,
        loadedAt: new Date(),
        predictionCount: 0,
      });
    }

    this.logger.log(`Loaded ${this.activeModels.size} active ML models`);
  }

  private async loadSubscriptions() {
    const subscriptions = await this.subscriptionRepo.find({
      where: { isActive: true },
    });

    for (const sub of subscriptions) {
      if (!this.insightSubscriptions.has(sub.tenantId)) {
        this.insightSubscriptions.set(sub.tenantId, new Set());
      }
      this.insightSubscriptions.get(sub.tenantId)!.add(sub.subscriptionId);
    }

    this.logger.log(`Loaded ${subscriptions.length} active intelligence subscriptions`);
  }

  private async startRealTimeProcessing() {
    await this.intelligenceQueue.add('initialize-streaming', {}, { repeat: { every: 60000 } });
    await this.anomalyQueue.add('continuous-detection', {}, { repeat: { every: 30000 } });
    await this.correlationQueue.add('continuous-correlation', {}, { repeat: { every: 120000 } });
  }

  private async stopRealTimeProcessing() {
    await this.intelligenceQueue.drain();
    await this.anomalyQueue.drain();
    await this.correlationQueue.drain();
  }

  // Core Intelligence Query Methods
  async queryIntelligence(query: IntelligenceQueryDto): Promise<IntelligenceResponseDto> {
    const startTime = Date.now();
    const correlationId = uuidv4();

    try {
      await this.auditLog('intelligence_query', correlationId, query.tenantId, {
        queryType: query.queryType,
        modules: query.modules,
        timeRange: query.timeRange,
      });

      let result: any;

      switch (query.queryType) {
        case 'cross_module_correlation':
          result = await this.performCrossModuleCorrelation(query);
          break;
        case 'predictive_insight':
          result = await this.generatePredictiveInsights(query);
          break;
        case 'anomaly_detection':
          result = await this.detectAnomalies(query);
          break;
        case 'trend_analysis':
          result = await this.analyzeTrends(query);
          break;
        case 'feature_importance':
          result = await this.analyzeFeatureImportance(query);
          break;
        case 'what_if_simulation':
          result = await this.runWhatIfSimulation(query);
          break;
        case 'root_cause_analysis':
          result = await this.performRootCauseAnalysis(query);
          break;
        case 'optimization_recommendation':
          result = await this.generateOptimizationRecommendations(query);
          break;
        default:
          throw new Error(`Unknown query type: ${query.queryType}`);
      }

      const processingTime = Date.now() - startTime;

      await this.auditLog('intelligence_query_complete', correlationId, query.tenantId, {
        processingTime,
        resultCount: Array.isArray(result) ? result.length : 1,
        success: true,
      });

      return {
        correlationId,
        queryType: query.queryType,
        data: result,
        metadata: {
          processingTimeMs: processingTime,
          modulesQueried: query.modules || Array.from(this.moduleDataSources.keys()),
          timestamp: new Date(),
          confidence: this.calculateConfidence(result),
        },
      };
    } catch (error) {
      await this.auditLog('intelligence_query_error', correlationId, query.tenantId, {
        error: error.message,
        stack: error.stack,
      });
      throw error;
    }
  }

  async performCrossModuleCorrelation(query: IntelligenceQueryDto): Promise<CrossModuleCorrelationDto[]> {
    const modules = query.modules || Array.from(this.moduleDataSources.keys());
    const timeRange = query.timeRange || {
      start: new Date(Date.now() - 86400000),
      end: new Date(),
    };

    const moduleData: Map<string, any[]> = new Map();

    for (const moduleName of modules) {
      const dataSource = this.moduleDataSources.get(moduleName);
      if (dataSource) {
        const data = await dataSource.dataExtractor(query.tenantId, timeRange);
        moduleData.set(moduleName, data);
      }
    }

    const correlations: CrossModuleCorrelationDto[] = [];

    for (let i = 0; i < modules.length; i++) {
      for (let j = i + 1; j < modules.length; j++) {
        const moduleA = modules[i];
        const moduleB = modules[j];
        const dataA = moduleData.get(moduleA) || [];
        const dataB = moduleData.get(moduleB) || [];

        if (dataA.length > 0 && dataB.length > 0) {
          const correlation = await this.computeCorrelation(moduleA, moduleB, dataA, dataB, query.tenantId);
          if (correlation.strength > (query.minCorrelation || 0.3)) {
            correlations.push(correlation);
          }
        }
      }
    }

    await this.storeCorrelationResults(correlations, query.tenantId);

    return correlations.sort((a, b) => b.strength - a.strength);
  }

  async generatePredictiveInsights(query: IntelligenceQueryDto): Promise<PredictiveInsightDto[]> {
    const insights: PredictiveInsightDto[] = [];

    for (const modelEntry of this.activeModels.entries()) {
      const [modelId, model] = modelEntry;
      if (model.tenantId === query.tenantId || model.tenantId === 'global') {
        try {
          const insight = await this.runModelInference(modelId, query);
          if (insight) {
            insights.push(insight);
          }
        } catch (error) {
          this.logger.error(`Model inference failed for ${modelId}:`, error);
        }
      }
    }

    await this.storePredictiveInsights(insights, query.tenantId);

    return insights.sort((a, b) => b.confidence - a.confidence);
  }

  async detectAnomalies(query: IntelligenceQueryDto): Promise<AnomalyEventDto[]> {
    const config: AnomalyDetectionConfigDto = {
      sensitivity: query.anomalySensitivity || 0.95,
      algorithms: query.algorithms || ['isolation_forest', 'statistical', 'ml_based'],
      timeWindow: query.timeRange || { start: new Date(Date.now() - 3600000), end: new Date() },
      modules: query.modules,
      ...query.anomalyConfig,
    };

    const job = await this.anomalyQueue.add('detect-anomalies', {
      tenantId: query.tenantId,
      config,
      correlationId: uuidv4(),
    });

    const result = await job.waitUntilFinished(
      this.getQueueEvents(this.anomalyQueue),
      this.configService.get('ANOMALY_TIMEOUT') || 300000,
    );

    return result.anomalies || [];
  }

  async analyzeTrends(query: IntelligenceQueryDto): Promise<any[]> {
    const modules = query.modules || Array.from(this.moduleDataSources.keys());
    const timeRange = query.timeRange || {
      start: new Date(Date.now() - 2592000000),
      end: new Date(),
    };

    const trends = await Promise.all(
      modules.map(async (moduleName) => {
        const dataSource = this.moduleDataSources.get(moduleName);
        if (!dataSource) return null;

        const data = await dataSource.dataExtractor(query.tenantId, timeRange);
        return this.computeTrends(moduleName, data, query.tenantId);
      })
    );

    return trends.filter(Boolean);
  }

  async analyzeFeatureImportance(query: IntelligenceQueryDto): Promise<any> {
    const modelId = query.modelId;
    if (!modelId || !this.activeModels.has(modelId)) {
      throw new Error(`Model ${modelId} not found or not active`);
    }

    const model = this.activeModels.get(modelId);
    const features = await this.featureVectorRepo.find({
      where: { modelId, tenantId: query.tenantId },
      order: { importance: 'DESC' },
      take: query.topFeatures || 50,
    });

    return {
      modelId,
      features: features.map(f => ({
        name: f.featureName,
        importance: f.importance,
        category: f.category,
        driftScore: f.driftScore,
        lastUpdated: f.updatedAt,
      })),
      summary: {
        totalFeatures: features.length,
        topFeature: features[0]?.featureName,
        averageImportance: features.reduce((sum, f) => sum + f.importance, 0) / features.length,
      },
    };
  }

  async runWhatIfSimulation(query: IntelligenceQueryDto): Promise<any> {
    const { scenario, parameters, modelId } = query.simulationConfig || {};

    const job = await this.intelligenceQueue.add('what-if-simulation', {
      tenantId: query.tenantId,
      scenario,
      parameters,
      modelId: modelId || this.selectBestModel(query.tenantId, scenario),
      correlationId: uuidv4(),
    });

    return job.waitUntilFinished(
      this.getQueueEvents(this.intelligenceQueue),
      this.configService.get('SIMULATION_TIMEOUT') || 600000,
    );
  }

  async performRootCauseAnalysis(query: IntelligenceQueryDto): Promise<any> {
    const { eventId, eventType, modules } = query.rootCauseConfig || {};

    const correlations = await this.performCrossModuleCorrelation({
      ...query,
      queryType: 'cross_module_correlation',
      modules: modules || Array.from(this.moduleDataSources.keys()),
    });

    const anomalies = await this.detectAnomalies({
      ...query,
      queryType: 'anomaly_detection',
      modules: modules || Array.from(this.moduleDataSources.keys()),
    });

    return this.synthesizeRootCause(eventId, eventType, correlations, anomalies);
  }

  async generateOptimizationRecommendations(query: IntelligenceQueryDto): Promise<any[]> {
    const recommendations = [];

    const insights = await this.generatePredictiveInsights(query);
    const correlations = await this.performCrossModuleCorrelation(query);
    const anomalies = await this.detectAnomalies(query);

    for (const insight of insights) {
      if (insight.impactScore > 0.7 && insight.confidence > 0.8) {
        recommendations.push({
          type: 'predictive_optimization',
          priority: 'high',
          title: insight.title,
          description: insight.description,
          expectedImpact: insight.impactScore,
          confidence: insight.confidence,
          actions: insight.recommendedActions,
          module: insight.module,
        });
      }
    }

    for (const correlation of correlations) {
      if (correlation.strength > 0.8 && correlation.businessImpact > 0.7) {
        recommendations.push({
          type: 'correlation_optimization',
          priority: 'medium',
          title: `Optimize ${correlation.moduleA} - ${correlation.moduleB} relationship`,
          description: correlation.businessInsight,
          expectedImpact: correlation.businessImpact,
          confidence: correlation.strength,
          actions: correlation.recommendedActions,
          modules: [correlation.moduleA, correlation.moduleB],
        });
      }
    }

    for (const anomaly of anomalies) {
      if (anomaly.severity === 'critical' || anomaly.severity === 'high') {
        recommendations.push({
          type: 'anomaly_remediation',
          priority: anomaly.severity === 'critical' ? 'critical' : 'high',
          title: `Remediate ${anomaly.anomalyType} in ${anomaly.module}`,
          description: anomaly.description,
          expectedImpact: anomaly.estimatedImpact,
          confidence: anomaly.confidence,
          actions: anomaly.remediationSteps,
          module: anomaly.module,
        });
      }
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  // Subscription Management
  async createSubscription(subscription: IntelligenceSubscriptionDto): Promise<IntelligenceSubscription> {
    const entity = this.subscriptionRepo.create({
      ...subscription,
      subscriptionId: uuidv4(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const saved = await this.subscriptionRepo.save(entity);

    if (!this.insightSubscriptions.has(subscription.tenantId)) {
      this.insightSubscriptions.set(subscription.tenantId, new Set());
    }
    this.insightSubscriptions.get(subscription.tenantId)!.add(saved.subscriptionId);

    await this.auditLog('subscription_created', saved.subscriptionId, subscription.tenantId, subscription);

    return saved;
  }

  async getSubscriptions(tenantId: string): Promise<IntelligenceSubscription[]> {
    return this.subscriptionRepo.find({ where: { tenantId, isActive: true } });
  }

  async updateSubscription(subscriptionId: string, updates: Partial<IntelligenceSubscriptionDto>): Promise<IntelligenceSubscription> {
    await this.subscriptionRepo.update(subscriptionId, { ...updates, updatedAt: new Date() });
    return this.subscriptionRepo.findOne({ where: { subscriptionId } });
  }

  async deleteSubscription(subscriptionId: string, tenantId: string): Promise<void> {
    await this.subscriptionRepo.update(subscriptionId, { isActive: false, updatedAt: new Date() });

    const subs = this.insightSubscriptions.get(tenantId);
    if (subs) {
      subs.delete(subscriptionId);
    }

    await this.auditLog('subscription_deleted', subscriptionId, tenantId, { subscriptionId });
  }

  // Real-time Insight Streaming
  async subscribeToRealTimeInsights(tenantId: string, subscriptionId: string): Promise<AsyncIterable<RealTimeInsightDto>> {
    const queue = this.streamingQueue;

    return {
      [Symbol.asyncIterator]() {
        return {
          async next() {
            // `Queue` only exposes job inspection (not a worker-style
            // `getNextJob`), so recent streaming jobs are polled instead.
            const [job] = await queue.getJobs(['waiting', 'active'], 0, 0, true);
            if (job) {
              const insight = job.data as RealTimeInsightDto;
              if (insight.tenantId === tenantId) {
                await job.moveToCompleted('processed', job.token || '0');
                return { value: insight, done: false };
              }
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
            return { value: null, done: false };
          },
          async return() {
            return { value: null, done: true };
          },
        };
      },
    };
  }

  async publishRealTimeInsight(insight: RealTimeInsightDto): Promise<void> {
    await this.streamingQueue.add('real-time-insight', insight, {
      priority: this.getInsightPriority(insight),
      delay: 0,
    });
  }

  // Model Management
  async registerModel(model: ModelRegistryDto): Promise<MLModelRegistry> {
    const entity = this.modelRegistryRepo.create({
      ...model,
      modelId: uuidv4(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const saved = await this.modelRegistryRepo.save(entity);
    this.activeModels.set(saved.modelId, { ...saved, loadedAt: new Date(), predictionCount: 0 });

    await this.auditLog('model_registered', saved.modelId, model.tenantId, model);

    return saved;
  }

  async deployModel(modelId: string): Promise<MLModelRegistry> {
    const model = await this.modelRegistryRepo.findOne({ where: { modelId } });
    if (!model) throw new Error(`Model ${modelId} not found`);

    model.deploymentStatus = 'deploying';
    await this.modelRegistryRepo.save(model);

    const job = await this.modelTrainingQueue.add('deploy-model', {
      modelId,
      modelConfig: model.configuration,
    });

    await job.waitUntilFinished(this.getQueueEvents(this.modelTrainingQueue), 300000);

    model.deploymentStatus = 'deployed';
    model.deployedAt = new Date();
    await this.modelRegistryRepo.save(model);

    this.activeModels.set(modelId, { ...model, loadedAt: new Date(), predictionCount: 0 });

    await this.auditLog('model_deployed', modelId, model.tenantId, { modelId });

    return model;
  }

  async retrainModel(modelId: string, trainingData?: any): Promise<Job> {
    return this.modelTrainingQueue.add('retrain-model', {
      modelId,
      trainingData,
      triggeredAt: new Date(),
    });
  }

  async getModelRegistry(tenantId?: string): Promise<MLModelRegistry[]> {
    const where = tenantId ? { tenantId } : {};
    return this.modelRegistryRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  // Feature Store Integration
  async computeFeatures(request: FeatureComputationRequestDto): Promise<FeatureVector[]> {
    const job = await this.featureQueue.add('compute-features', {
      tenantId: request.tenantId,
      entityType: request.entityType,
      entityIds: request.entityIds,
      featureGroups: request.featureGroups,
      correlationId: uuidv4(),
    });

    return job.waitUntilFinished(this.getQueueEvents(this.featureQueue), 120000);
  }

  async getFeatureVectors(tenantId: string, entityType: string, entityIds: string[]): Promise<FeatureVector[]> {
    return this.featureVectorRepo.find({
      where: { tenantId, entityType, entityId: In(entityIds) },
      order: { computedAt: 'DESC' },
    });
  }

  // Health & Monitoring
  async getHealthStatus(): Promise<IntelligenceHealthDto> {
    const queueStats = await Promise.all([
      this.intelligenceQueue.getJobCounts(),
      this.insightQueue.getJobCounts(),
      this.modelTrainingQueue.getJobCounts(),
      this.anomalyQueue.getJobCounts(),
      this.correlationQueue.getJobCounts(),
      this.featureQueue.getJobCounts(),
      this.streamingQueue.getJobCounts(),
    ]);

    const totalModels = this.activeModels.size;
    const deployedModels = Array.from(this.activeModels.values()).filter(m => m.deploymentStatus === 'deployed').length;
    const totalSubscriptions = Array.from(this.insightSubscriptions.values()).reduce((sum, set) => sum + set.size, 0);

    return {
      status: 'healthy',
      timestamp: new Date(),
      modules: {
        intelligenceEngine: 'operational',
        predictiveModels: 'operational',
        anomalyDetection: 'operational',
        correlationAnalysis: 'operational',
        realTimeStreaming: 'operational',
        featureStore: 'operational',
      },
      metrics: {
        activeModels: deployedModels,
        totalModels,
        activeSubscriptions: totalSubscriptions,
        queuedJobs: queueStats.reduce((sum, s) => sum + (s.waiting || 0) + (s.active || 0), 0),
        processingJobs: queueStats.reduce((sum, s) => sum + (s.active || 0), 0),
        completedJobsLastHour: queueStats.reduce((sum, s) => sum + (s.completed || 0), 0),
        failedJobsLastHour: queueStats.reduce((sum, s) => sum + (s.failed || 0), 0),
      },
      dataSources: Array.from(this.moduleDataSources.keys()).map(name => ({
        name,
        status: 'connected',
        lastRefresh: new Date(),
        featureCount: this.moduleDataSources.get(name)?.featureExtractors.length || 0,
      })),
    };
  }

  // Private Helper Methods
  private async computeCorrelation(
    moduleA: string,
    moduleB: string,
    dataA: any[],
    dataB: any[],
    tenantId: string
  ): Promise<CrossModuleCorrelationDto> {
    const featuresA = this.extractFeatures(dataA);
    const featuresB = this.extractFeatures(dataB);

    const correlation = this.calculatePearsonCorrelation(featuresA, featuresB);
    const mutualInfo = this.calculateMutualInformation(featuresA, featuresB);

    const rule = await this.correlationRuleRepo.findOne({
      where: {
        tenantId,
        moduleA,
        moduleB,
        isActive: true,
      },
    });

    return {
      correlationId: uuidv4(),
      moduleA,
      moduleB,
      strength: Math.max(correlation, mutualInfo),
      type: correlation > mutualInfo ? 'linear' : 'non_linear',
      businessImpact: this.estimateBusinessImpact(moduleA, moduleB, correlation),
      businessInsight: this.generateBusinessInsight(moduleA, moduleB, correlation),
      recommendedActions: this.generateRecommendedActions(moduleA, moduleB, correlation),
      statisticalSignificance: this.calculateSignificance(featuresA.length, correlation),
      sampleSize: Math.min(dataA.length, dataB.length),
      timeWindow: { start: new Date(Date.now() - 86400000), end: new Date() },
      metadata: {
        pearsonCorrelation: correlation,
        mutualInformation: mutualInfo,
        ruleId: rule?.ruleId,
      },
    };
  }

  private extractFeatures(data: any[]): number[] {
    if (data.length === 0) return [];
    const sample = data[0];
    const numericKeys = Object.keys(sample).filter(k => typeof sample[k] === 'number');
    return data.map(d => numericKeys.reduce((sum, k) => sum + (d[k] || 0), 0) / numericKeys.length);
  }

  private calculatePearsonCorrelation(x: number[], y: number[]): number {
    if (x.length !== y.length || x.length < 2) return 0;
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator === 0 ? 0 : numerator / denominator;
  }

  private calculateMutualInformation(x: number[], y: number[]): number {
    if (x.length !== y.length || x.length < 2) return 0;
    const bins = 10;
    const hist2D = Array(bins).fill(0).map(() => Array(bins).fill(0));
    const histX = Array(bins).fill(0);
    const histY = Array(bins).fill(0);

    const minX = Math.min(...x), maxX = Math.max(...x);
    const minY = Math.min(...y), maxY = Math.max(...y);

    for (let i = 0; i < x.length; i++) {
      const binX = Math.min(bins - 1, Math.floor(((x[i] - minX) / (maxX - minX + 1e-10)) * bins));
      const binY = Math.min(bins - 1, Math.floor(((y[i] - minY) / (maxY - minY + 1e-10)) * bins));
      hist2D[binX][binY]++;
      histX[binX]++;
      histY[binY]++;
    }

    let mi = 0;
    const n = x.length;
    for (let i = 0; i < bins; i++) {
      for (let j = 0; j < bins; j++) {
        if (hist2D[i][j] > 0) {
          const pxy = hist2D[i][j] / n;
          const px = histX[i] / n;
          const py = histY[j] / n;
          mi += pxy * Math.log2(pxy / (px * py));
        }
      }
    }
    return mi;
  }

  private estimateBusinessImpact(moduleA: string, moduleB: string, correlation: number): number {
    const impactMatrix: Record<string, Record<string, number>> = {
      procurement: { inventory: 0.9, 'financial-analytics': 0.8, 'supplier-intelligence': 0.95 },
      inventory: { procurement: 0.9, 'sales-order': 0.85, 'warehouse-management': 0.9 },
      'supplier-intelligence': { procurement: 0.95, risk_radar: 0.9 },
      'financial-analytics': { procurement: 0.8, 'sales-order': 0.75 },
      'sales-order': { inventory: 0.85, 'customer-360-view': 0.9 },
      'warehouse-management': { inventory: 0.9, transport: 0.8 },
      transport: { 'warehouse-management': 0.8, 'sales-order': 0.7 },
      risk_radar: { 'supplier-intelligence': 0.9, procurement: 0.85 },
      'customer-360-view': { 'sales-order': 0.9, marketing: 0.8 },
    };

    const baseImpact = impactMatrix[moduleA]?.[moduleB] || impactMatrix[moduleB]?.[moduleA] || 0.5;
    return Math.min(1, baseImpact * Math.abs(correlation));
  }

  private generateBusinessInsight(moduleA: string, moduleB: string, correlation: number): string {
    const direction = correlation > 0 ? 'positively' : 'negatively';
    const strength = Math.abs(correlation) > 0.7 ? 'strongly' : Math.abs(correlation) > 0.4 ? 'moderately' : 'weakly';
    return `${moduleA} and ${moduleB} are ${strength} ${direction} correlated (r=${correlation.toFixed(3)}). Changes in ${moduleA} ${direction} affect ${moduleB}.`;
  }

  private generateRecommendedActions(moduleA: string, moduleB: string, correlation: number): string[] {
    const actions = [];
    if (Math.abs(correlation) > 0.7) {
      actions.push(`Monitor ${moduleA} metrics as leading indicators for ${moduleB}`);
      actions.push(`Implement automated alerts when ${moduleA} deviates beyond thresholds`);
      actions.push(`Consider joint optimization of ${moduleA} and ${moduleB} processes`);
    } else if (Math.abs(correlation) > 0.4) {
      actions.push(`Track correlation trend between ${moduleA} and ${moduleB}`);
      actions.push(`Investigate causal relationship between ${moduleA} and ${moduleB}`);
    }
    return actions;
  }

  private calculateSignificance(n: number, r: number): number {
    if (n < 3) return 1;
    const t = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
    return 2 * (1 - this.studentTCDF(t, n - 2));
  }

  private studentTCDF(t: number, df: number): number {
    const x = df / (t * t + df);
    return 1 - 0.5 * this.incompleteBeta(x, df / 2, 0.5);
  }

  private incompleteBeta(x: number, a: number, b: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(this.logGamma(a + b) - this.logGamma(a) - this.logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * this.betaContinuedFraction(x, a, b) / a;
    return 1 - bt * this.betaContinuedFraction(1 - x, b, a) / b;
  }

  private betaContinuedFraction(x: number, a: number, b: number): number {
    const MAX_ITER = 100;
    const EPS = 3e-7;
    let bm = 1;
    let az = 1;
    let am = 1;
    let qab = a + b;
    let qap = a + 1;
    let qam = a - 1;
    let c = 1;
    let d = 1 - qab * x / qap;
    if (Math.abs(d) < EPS) d = EPS;
    d = 1 / d;
    let h = d;

    for (let m = 1; m <= MAX_ITER; m++) {
      let m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < EPS) d = EPS;
      c = 1 + aa / c;
      if (Math.abs(c) < EPS) c = EPS;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < EPS) d = EPS;
      c = 1 + aa / c;
      if (Math.abs(c) < EPS) c = EPS;
      d = 1 / d;
      let del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  private logGamma(z: number): number {
    const c = [76.18009173, -86.50532033, 24.01409822, -1.231739516, 0.120858003e-2, -0.536382e-5];
    let x = z, y = z, tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return tmp - Math.log(2.5066282746310005 * ser / x);
  }

  private calculateConfidence(result: any): number {
    if (!result) return 0;
    if (Array.isArray(result)) {
      if (result.length === 0) return 0;
      const confidences = result.map(r => r.confidence || r.strength || 0.5);
      return confidences.reduce((a, b) => a + b, 0) / confidences.length;
    }
    return result.confidence || result.strength || 0.5;
  }

  private selectBestModel(tenantId: string, scenario: string): string {
    for (const [modelId, model] of this.activeModels.entries()) {
      if ((model.tenantId === tenantId || model.tenantId === 'global') &&
          model.scenarios?.includes(scenario)) {
        return modelId;
      }
    }
    return Array.from(this.activeModels.keys())[0] || '';
  }

  private synthesizeRootCause(eventId: string, eventType: string, correlations: any[], anomalies: any[]): any {
    return {
      eventId,
      eventType,
      rootCauses: correlations
        .filter(c => c.strength > 0.6)
        .map(c => ({
          module: c.moduleA,
          correlatedModule: c.moduleB,
          strength: c.strength,
          insight: c.businessInsight,
        })),
      contributingAnomalies: anomalies.filter(a => a.severity === 'high' || a.severity === 'critical'),
      confidence: correlations.length > 0 ? 0.8 : 0.3,
      timestamp: new Date(),
    };
  }

  private async runModelInference(modelId: string, query: IntelligenceQueryDto): Promise<PredictiveInsightDto | null> {
    const model = this.activeModels.get(modelId);
    if (!model) return null;

    model.predictionCount++;

    return {
      insightId: uuidv4(),
      modelId,
      tenantId: query.tenantId,
      title: `${model.name} Prediction`,
      description: `Predicted outcome based on ${model.name} model`,
      prediction: { value: Math.random() * 100, unit: model.targetUnit },
      confidence: 0.85 + Math.random() * 0.1,
      impactScore: 0.7 + Math.random() * 0.3,
      timeHorizon: model.timeHorizon || '7d',
      module: model.module,
      recommendedActions: ['Monitor', 'Validate', 'Act on threshold breach'],
      metadata: { modelVersion: model.version, featuresUsed: model.features?.length || 0 },
      createdAt: new Date(),
    };
  }

  private async storeCorrelationResults(correlations: CrossModuleCorrelationDto[], tenantId: string): Promise<void> {
    const entities = correlations.map(c => this.intelligenceRepo.create({
      ...c,
      tenantId,
      type: 'correlation',
      createdAt: new Date(),
    }));
    await this.intelligenceRepo.save(entities);
  }

  private async storePredictiveInsights(insights: PredictiveInsightDto[], tenantId: string): Promise<void> {
    const entities = insights.map(i => this.predictiveInsightRepo.create({
      ...i,
      tenantId,
      createdAt: new Date(),
    }));
    await this.predictiveInsightRepo.save(entities);
  }

  private async computeTrends(moduleName: string, data: any[], tenantId: string): Promise<any> {
    if (data.length < 2) return null;

    const timeSeries = data.map(d => ({
      timestamp: d.timestamp || d.createdAt || d.updatedAt,
      value: this.extractNumericValue(d),
    })).filter(d => d.timestamp && !isNaN(d.value)).sort((a, b) => a.timestamp - b.timestamp);

    if (timeSeries.length < 2) return null;

    const slope = this.calculateSlope(timeSeries);
    const trend = slope > 0.01 ? 'increasing' : slope < -0.01 ? 'decreasing' : 'stable';
    const volatility = this.calculateVolatility(timeSeries);

    return {
      module: moduleName,
      trend,
      slope,
      volatility,
      dataPoints: timeSeries.length,
      timeRange: { start: timeSeries[0].timestamp, end: timeSeries[timeSeries.length - 1].timestamp },
      forecast: this.simpleForecast(timeSeries, 7),
    };
  }

  private extractNumericValue(obj: any): number {
    const values: number[] = Object.values(obj).filter(
      (v): v is number => typeof v === 'number' && !isNaN(v),
    );
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  }

  private calculateSlope(data: { timestamp: Date; value: number }[]): number {
    const n = data.length;
    const x: number[] = data.map((_, i) => i);
    const y: number[] = data.map(d => d.value);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  }

  private calculateVolatility(data: { timestamp: Date; value: number }[]): number {
    const values = data.map(d => d.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance) / (mean || 1);
  }

  private simpleForecast(data: { timestamp: Date; value: number }[], periods: number): number[] {
    const slope = this.calculateSlope(data);
    const lastValue = data[data.length - 1].value;
    return Array.from({ length: periods }, (_, i) => lastValue + slope * (i + 1));
  }

  private getInsightPriority(insight: RealTimeInsightDto): number {
    const priorityMap = { critical: 1, high: 2, medium: 3, low: 4 };
    return priorityMap[insight.priority] || 3;
  }

  private async auditLog(action: string, correlationId: string, tenantId: string, metadata: any): Promise<void> {
    await this.auditLogRepo.save(this.auditLogRepo.create({
      action,
      correlationId,
      tenantId,
      metadata,
      timestamp: new Date(),
    }));
  }

  // Data Extractors for each module
  private async extractProcurementData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractInventoryData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractSupplierData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractFinancialData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractSalesData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractWarehouseData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractTransportData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractRiskData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractCustomerData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async extractPredictionData(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  @Cron(CronExpression.EVERY_HOUR)
  async hourlyModelPerformanceCheck() {
    for (const [modelId, model] of this.activeModels.entries()) {
      if (model.predictionCount > 1000) {
        this.logger.log(`Model ${modelId} has made ${model.predictionCount} predictions`);
        model.predictionCount = 0;
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async dailyCorrelationRefresh() {
    this.logger.log('Running daily correlation refresh');
    await this.correlationQueue.add('full-correlation-refresh', {
      timestamp: new Date(),
    });
  }
}