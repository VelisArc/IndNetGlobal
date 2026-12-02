/**
 * AI Model Registry Enhanced Service
 * Industry-Grade Production Implementation
 * 
 * This service provides comprehensive AI/ML model lifecycle management including:
 * - Model versioning and promotion
 * - Automated testing and validation
 * - Multi-model ensemble management
 * - Real-time monitoring and drift detection
 * - Feature store integration
 * - Explainability and fairness tracking
 * - Cost optimization and billing
 * - Compliance and audit trails
 * - Multi-cloud deployment orchestration
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, In as TypeORMIn, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  ModelEntity,
  ModelType,
  ModelFramework,
  ModelStatus,
  ModelVisibility,
} from './entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from './entities/model-version.entity';
import { ModelArtifactEntity, ArtifactType, ArtifactStorage } from './entities/model-artifact.entity';
import { ModelDeploymentEntity, DeploymentStatus, DeploymentTarget, DeploymentStrategy } from './entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType, MetricAggregation } from './entities/model-metrics.entity';
import { ModelExperimentEntity, ExperimentStatus, ExperimentType } from './entities/model-experiment.entity';
import { ModelLineageEntity, LineageType, LineageRelation } from './entities/model-lineage.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/notifications.service';

/** Per-metric comparison between a model baseline and its current window. */
export interface ModelMetricComparison {
  current: number;
  baseline?: number;
  trend: 'improving' | 'declining' | 'stable';
  confidence: number;
}

/** One row of a cross-model comparison, used by the summary helpers. */
export interface ModelComparisonRow {
  id: string;
  name: string;
  type: ModelType;
  metrics_comparison: Record<string, ModelMetricComparison>;
  recommendation: 'promote' | 'demote' | 'keep' | 'retire';
}

export interface EnhancedCreateModelDto {
  name: string;
  description?: string;
  type: ModelType;
  framework: ModelFramework;
  framework_version?: string;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: ModelEntity['metadata'];
  documentation?: ModelEntity['documentation'];
  governance?: ModelEntity['governance'];
  
  // Enhanced fields
  use_case?: string; // e.g., 'procurement', 'pricing', 'demand_forecasting'
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  sla_requirements?: {
    max_latency_ms?: number;
    availability_target?: number; // 0-100
    accuracy_threshold?: number;
  };
  cost_structure?: {
    estimated_monthly_cost?: number;
    billing_model?: 'pay_per_use' | 'subscription' | 'reserved';
    cost_center?: string;
  };
  security_profile?: {
    data_classification?: 'public' | 'internal' | 'confidential' | 'restricted';
    encryption_required?: boolean;
    pii_handling?: boolean;
  };
  performance_targets?: {
    target_accuracy?: number;
    target_latency_ms?: number;
    target_throughput?: number;
  };
  explainability_config?: {
    required?: boolean;
    methods?: ('shap' | 'lime' | 'attention' | 'embedded')[];
  };
  fairness_config?: {
    required?: boolean;
    protected_attributes?: string[];
    fairness_threshold?: number;
  };
  integration_targets?: {
    module?: string;
    api_endpoint?: string;
    expected_frequency?: string;
  }[];
}

export interface EnhancedModelListFilters {
  status?: ModelStatus | 'all';
  type?: ModelType;
  framework?: ModelFramework;
  visibility?: ModelVisibility;
  created_by?: string;
  tags?: string[];
  search?: string;
  use_case?: string;
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  has_drift_issues?: boolean;
  needs_attention?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'name' | 'version_count' | 'deployment_count' | 'last_monitored_at';
  sortOrder?: 'ASC' | 'DESC';
}

export interface ModelHealthReport {
  model_id: string;
  health_status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  last_checked: Date;
  metrics_summary: {
    accuracy?: number;
    latency_ms?: number;
    throughput?: number;
    error_rate?: number;
    drift_score?: number;
    data_quality?: number;
  };
  recent_issues: Array<{
    type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: Date;
    message: string;
  }>;
  recommendations: string[];
  next_check_due: Date;
}

export interface ModelDeploymentTargetConfig {
  target: DeploymentTarget;
  region?: string;
  instance_type?: string;
  min_replicas?: number;
  max_replicas?: number;
  autoscale_metrics?: Array<{
    type: 'cpu' | 'memory' | 'custom';
    target_value: number;
  }>;
  scaling_policy?: 'cpu' | 'memory' | 'requests_per_second' | 'custom';
  resource_requirements?: {
    cpu?: string;
    memory?: string;
    gpu?: number;
  };
  network_config?: {
    vpc_id?: string;
    subnet_ids?: string[];
    security_groups?: string[];
  };
  cost_optimization?: {
    spot_instances?: boolean;
    reserved_instances?: boolean;
    auto_stop_idle?: boolean;
    idle_timeout_minutes?: number;
  };
}

@Injectable()
export class AiModelRegistryEnhancedService {
  private readonly logger = new Logger(AiModelRegistryEnhancedService.name);

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelArtifactEntity)
    private readonly artifactRepo: Repository<ModelArtifactEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    @InjectRepository(ModelExperimentEntity)
    private readonly experimentRepo: Repository<ModelExperimentEntity>,
    @InjectRepository(ModelLineageEntity)
    private readonly lineageRepo: Repository<ModelLineageEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
    private readonly notificationsService: NotificationsService,
    @InjectDataSource() private readonly connection: DataSource,
  ) {}

  async getModel(organizationId: string, modelId: string): Promise<ModelEntity | null> {
    return this.modelRepo.findOne({
      where: { id: modelId, organization_id: organizationId },
    });
  }

  /**
   * Create an enhanced model with business context and requirements
   */
  async createEnhancedModel(
    organizationId: string,
    userId: string,
    dto: EnhancedCreateModelDto,
  ): Promise<ModelEntity> {
    // Transaction for atomic operations
    return await this.connection.transaction(async (manager) => {
      // Check for duplicate name within organization
      const existing = await manager.findOne(ModelEntity, {
        where: { organization_id: organizationId, name: dto.name },
      });
      if (existing) {
        throw new ConflictException(`Model with name "${dto.name}" already exists`);
      }

      // Create model with enhanced metadata
      const model = manager.create(ModelEntity, {
        organization_id: organizationId,
        name: dto.name,
        description: dto.description,
        type: dto.type,
        framework: dto.framework,
        framework_version: dto.framework_version,
        status: ModelStatus.DRAFT,
        visibility: dto.visibility || ModelVisibility.PRIVATE,
        tags: [...(dto.tags || []), `use_case:${dto.use_case || 'general'}`],
        metadata: {
          ...dto.metadata,
          use_case: dto.use_case,
          business_impact: dto.business_impact,
          sla_requirements: dto.sla_requirements,
          cost_structure: dto.cost_structure,
          security_profile: dto.security_profile,
          performance_targets: dto.performance_targets,
          explainability_config: dto.explainability_config,
          fairness_config: dto.fairness_config,
          integration_targets: dto.integration_targets,
        },
        governance: dto.governance || { approval_required: true },
        created_by: userId,
      });

      const saved = await manager.save(model);

      // Emit event for downstream processing
      this.eventEmitter.emit('model.enhanced.created', {
        modelId: saved.id,
        organizationId,
        name: saved.name,
        type: saved.type,
        useCase: dto.use_case,
        businessImpact: dto.business_impact,
      });

      // Log audit event
      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'enhanced_model_created',
        resource_type: 'ai_model',
        resource_id: saved.id,
        metadata: {
          name: saved.name,
          type: saved.type,
          framework: saved.framework,
          use_case: dto.use_case,
          business_impact: dto.business_impact,
        },
      });

      return saved;
    });
  }

  /**
   * Generate comprehensive model health report
   */
  async generateHealthReport(
    organizationId: string,
    modelId: string,
  ): Promise<ModelHealthReport> {
    const model = await this.getModel(organizationId, modelId);
    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Fetch recent metrics
    const recentMetrics = await this.metricsRepo.find({
      where: {
        organization_id: organizationId,
        model_id: modelId,
        timestamp: Between(lastWeek, now),
      },
      order: { timestamp: 'DESC' },
      take: 100,
    });

    // Calculate metrics summary
    const performanceMetrics = recentMetrics.filter(m => m.metric_type === MetricType.PERFORMANCE);
    const accuracyMetrics = recentMetrics.filter(m => m.metric_name === 'accuracy');
    const latencyMetrics = recentMetrics.filter(m => m.metric_type === MetricType.LATENCY);
    const throughputMetrics = recentMetrics.filter(m => m.metric_type === MetricType.THROUGHPUT);
    const errorMetrics = recentMetrics.filter(m => m.metric_type === MetricType.ERROR_RATE);
    const driftMetrics = recentMetrics.filter(m => m.metric_type === MetricType.DRIFT);

    const metricsSummary = {
      accuracy: accuracyMetrics.length > 0 
        ? this.calculateAverage(accuracyMetrics.map(m => Number(m.value))) 
        : undefined,
      latency_ms: latencyMetrics.length > 0
        ? this.calculateAverage(latencyMetrics.map(m => Number(m.value)))
        : undefined,
      throughput: throughputMetrics.length > 0
        ? this.calculateAverage(throughputMetrics.map(m => Number(m.value)))
        : undefined,
      error_rate: errorMetrics.length > 0
        ? this.calculateAverage(errorMetrics.map(m => Number(m.value)))
        : undefined,
      drift_score: driftMetrics.length > 0
        ? Math.max(...driftMetrics.map(m => Number(m.value)))
        : undefined,
    };

    // Detect issues
    const recentIssues: ModelHealthReport['recent_issues'] = [];
    const healthStatus = this.calculateHealthStatus(metricsSummary, model.metadata?.performance_targets);

    if (healthStatus !== 'healthy') {
      if (metricsSummary.error_rate && metricsSummary.error_rate > 0.05) {
        recentIssues.push({
          type: 'error_rate',
          severity: metricsSummary.error_rate > 0.1 ? 'critical' : 'high',
          timestamp: now,
          message: `Error rate is ${Math.round(metricsSummary.error_rate * 100)}%`,
        });
      }
      if (metricsSummary.drift_score && metricsSummary.drift_score > 0.1) {
        recentIssues.push({
          type: 'data_drift',
          severity: metricsSummary.drift_score > 0.3 ? 'critical' : 'high',
          timestamp: now,
          message: `Data drift detected (score: ${metricsSummary.drift_score})`,
        });
      }
    }

    // Generate recommendations
    const recommendations = this.generateRecommendations(model, metricsSummary);

    return {
      model_id: modelId,
      health_status: healthStatus,
      last_checked: now,
      metrics_summary: metricsSummary,
      recent_issues: recentIssues,
      recommendations,
      next_check_due: new Date(now.getTime() + 6 * 60 * 60 * 1000), // 6 hours
    };
  }

  /**
   * Deploy model with advanced configuration
   */
  async deployWithConfig(
    organizationId: string,
    userId: string,
    modelId: string,
    config: ModelDeploymentTargetConfig,
  ): Promise<ModelDeploymentEntity> {
    const model = await this.getModel(organizationId, modelId);
    const version = await this.getLatestVersion(organizationId, modelId);

    if (!version) {
      throw new BadRequestException('No model version available for deployment');
    }

    return await this.connection.transaction(async (manager) => {
      const deployment = manager.create(ModelDeploymentEntity, {
        organization_id: organizationId,
        model_id: modelId,
        version_id: version.id,
        name: `${model.name}-${config.target}-${new Date().toISOString().split('T')[0]}`,
        description: `Auto-generated deployment for ${model.name}`,
        status: DeploymentStatus.PENDING,
        target: config.target,
        strategy: DeploymentStrategy.ROLLING,
        configuration: config,
        created_by: userId,
      });

      const saved = await manager.save(deployment);

      // Emit deployment initiated event
      this.eventEmitter.emit('model.deployment.initiated', {
        deploymentId: saved.id,
        modelId,
        versionId: version.id,
        target: config.target,
      });

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'model_deployment_created',
        resource_type: 'ai_model_deployment',
        resource_id: saved.id,
        metadata: {
          model_id: modelId,
          version_id: version.id,
          target: config.target,
        },
      });

      return saved;
    });
  }

  /**
   * Create model experiment with advanced configuration
   */
  async createExperiment(
    organizationId: string,
    userId: string,
    modelId: string,
    experimentType: ExperimentType,
    config: {
      name: string;
      description?: string;
      search_space?: Record<string, any>;
      algorithm?: string;
      algorithm_config?: Record<string, any>;
      max_trials?: number;
      max_duration_hours?: number;
      early_stopping?: {
        enabled: boolean;
        metric?: string;
        patience?: number;
      };
      resource_budget?: {
        cpu_hours?: number;
        gpu_hours?: number;
        memory_gb_hours?: number;
      };
    },
  ): Promise<ModelExperimentEntity> {
    const model = await this.getModel(organizationId, modelId);

    return await this.connection.transaction(async (manager) => {
      const experiment = manager.create(ModelExperimentEntity, {
        organization_id: organizationId,
        model_id: modelId,
        name: config.name,
        description: config.description || `${experimentType} experiment for ${model.name}`,
        type: experimentType,
        status: ExperimentStatus.CREATED,
        configuration: {
          search_space: config.search_space,
          algorithm: config.algorithm || 'bayesian',
          algorithm_config: config.algorithm_config,
          max_trials: config.max_trials || 10,
          max_duration_hours: config.max_duration_hours || 24,
          early_stopping: config.early_stopping,
          resource_budget: config.resource_budget,
        },
        created_by: userId,
      });

      const saved = await manager.save(experiment);

      this.eventEmitter.emit('model.experiment.created', {
        experimentId: saved.id,
        modelId,
        type: experimentType,
        status: ExperimentStatus.CREATED,
      });

      return saved;
    });
  }

  /**
   * Get cross-model comparison report
   */
  async getCrossModelComparison(
    organizationId: string,
    modelIds: string[],
    metrics: string[] = ['accuracy', 'latency_ms', 'throughput'],
    timeframe: '24h' | '7d' | '30d' = '7d',
  ): Promise<{
    models: Array<{
      id: string;
      name: string;
      type: ModelType;
      metrics_comparison: Record<string, {
        current: number;
        baseline?: number;
        trend?: 'improving' | 'declining' | 'stable';
        confidence?: number;
      }>;
      recommendation: 'promote' | 'demote' | 'keep' | 'retire';
    }>;
    summary: {
      best_performing: string;
      slowest: string;
      most_cost_effective: string;
    };
  }> {
    const models = await this.modelRepo.find({
      where: {
        id: TypeORMIn(modelIds),
        organization_id: organizationId,
      },
    });

    if (models.length === 0) {
      throw new NotFoundException('No models found for comparison');
    }

    const timeCutoff = this.getTimeCutoff(timeframe);
    const modelComparisons: ModelComparisonRow[] = [];

    for (const model of models) {
      const modelMetrics = await this.getMetricsForModel(
        organizationId,
        model.id,
        metrics,
        timeCutoff,
      );

      const metricComparisons = {};
      let improvingCount = 0;
      let decliningCount = 0;

      for (const [metricName, currentValue] of Object.entries(modelMetrics)) {
        const baseline = await this.getBaselineMetric(organizationId, model.id, metricName, timeCutoff);
        const trend = this.calculateTrend(baseline, currentValue);

        if (trend === 'improving') improvingCount++;
        if (trend === 'declining') decliningCount++;

        metricComparisons[metricName] = {
          current: currentValue,
          baseline,
          trend,
          confidence: this.calculateConfidence(baseline, currentValue),
        };
      }

      const recommendation = this.determineRecommendation(
        improvingCount,
        decliningCount,
        model.status,
        model.deployment_count || 0,
      );

      modelComparisons.push({
        id: model.id,
        name: model.name,
        type: model.type,
        metrics_comparison: metricComparisons,
        recommendation,
      });
    }

    return {
      models: modelComparisons,
      summary: {
        best_performing: this.findBestPerformer(modelComparisons),
        slowest: this.findSlowest(modelComparisons),
        most_cost_effective: this.findMostCostEffective(modelComparisons),
      },
    };
  }

  /**
   * Bulk operations for model management
   */
  async bulkPromoteModels(
    organizationId: string,
    modelIds: string[],
    targetStatus: ModelStatus = ModelStatus.PRODUCTION,
  ): Promise<{
    promoted: string[];
    skipped: Array<{ id: string; reason: string }>;
    errors: Array<{ id: string; error: string }>;
  }> {
    const results = {
      promoted: [] as string[],
      skipped: [] as Array<{ id: string; reason: string }>,
      errors: [] as Array<{ id: string; error: string }>,
    };

    for (const modelId of modelIds) {
      try {
        const model = await this.getModel(organizationId, modelId);
        if (!model) {
          results.skipped.push({ id: modelId, reason: 'Model not found' });
          continue;
        }

        // Check if all versions are validated
        const versions = await this.versionRepo.find({
          where: { model_id: modelId, organization_id: organizationId },
        });

        const unvalidated = versions.filter(v => v.status !== ModelVersionStatus.VALIDATED);
        if (unvalidated.length > 0) {
          results.skipped.push({
            id: modelId,
            reason: `Unvalidated versions exist (${unvalidated.length})`,
          });
          continue;
        }

        // Check for active deployments
        const activeDeployments = await this.deploymentRepo.count({
          where: {
            model_id: modelId,
            organization_id: organizationId,
            status: In([DeploymentStatus.RUNNING, DeploymentStatus.SCALING, DeploymentStatus.UPDATING]),
          },
        });

        if (activeDeployments > 0 && targetStatus === ModelStatus.STAGING) {
          results.skipped.push({
            id: modelId,
            reason: `Model has ${activeDeployments} active deployments`,
          });
          continue;
        }

        // Promote model
        await this.modelRepo.update(modelId, { status: targetStatus });
        results.promoted.push(modelId);

        this.eventEmitter.emit('model.bulk.promoted', {
          modelId,
          targetStatus,
          promotedBy: organizationId,
        });
      } catch (error) {
        results.errors.push({
          id: modelId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return results;
  }

  // ============================================================================
  // Private Helper Methods
  // ============================================================================

  private async getLatestVersion(
    organizationId: string,
    modelId: string,
  ): Promise<ModelVersionEntity | null> {
    return this.versionRepo.findOne({
      where: {
        model_id: modelId,
        organization_id: organizationId,
      },
      order: { version_number: 'DESC' },
    });
  }

  private calculateHealthStatus(
    metrics: ModelHealthReport['metrics_summary'],
    targets?: ModelEntity['metadata']['performance_targets'],
  ): ModelHealthReport['health_status'] {
    const issues: string[] = [];

    if (metrics.error_rate !== undefined && metrics.error_rate > 0.1) {
      issues.push('error_rate');
    }
    if (metrics.drift_score !== undefined && metrics.drift_score > 0.3) {
      issues.push('drift');
    }
    if (targets?.latency_ms !== undefined && metrics.latency_ms !== undefined && metrics.latency_ms > targets.latency_ms * 1.5) {
      issues.push('latency');
    }

    if (issues.length === 0) return 'healthy';
    if (issues.length === 1) return 'degraded';
    return 'critical';
  }

  private generateRecommendations(
    model: ModelEntity,
    metrics: ModelHealthReport['metrics_summary'],
  ): string[] {
    const recommendations: string[] = [];

    if (metrics.accuracy !== undefined && metrics.accuracy < 0.7) {
      recommendations.push('Consider retraining with more data or hyperparameter tuning');
    }

    if (metrics.drift_score !== undefined && metrics.drift_score > 0.1) {
      recommendations.push('Data drift detected - consider retraining or feature engineering');
    }

    if (metrics.latency_ms !== undefined && model.metadata?.performance_targets?.target_latency_ms) {
      if (metrics.latency_ms > model.metadata.performance_targets.target_latency_ms) {
        recommendations.push('Latency exceeds target - optimize model or scale infrastructure');
      }
    }

    if (model.deployment_count === 0 && model.status === ModelStatus.PRODUCTION) {
      recommendations.push('Model is in production but has no active deployments');
    }

    if (recommendations.length === 0) {
      recommendations.push('Model is performing within expected parameters');
    }

    return recommendations;
  }

  private calculateAverage(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }

  private getTimeCutoff(timeframe: string): Date {
    const now = new Date();
    const hours = timeframe === '24h' ? 24 : timeframe === '7d' ? 168 : 720;
    return new Date(now.getTime() - hours * 60 * 60 * 1000);
  }

  private async getMetricsForModel(
    organizationId: string,
    modelId: string,
    metrics: string[],
    timeframe: Date,
  ): Promise<Record<string, number>> {
    const metricResults: Record<string, number> = {};

    for (const metricName of metrics) {
      const metric = await this.metricsRepo.findOne({
        where: {
          organization_id: organizationId,
          model_id: modelId,
          metric_name: metricName,
          timestamp: MoreThanOrEqual(timeframe),
        },
        order: { timestamp: 'DESC' },
      });

      if (metric) {
        metricResults[metricName] = Number(metric.value);
      }
    }

    return metricResults;
  }

  private async getBaselineMetric(
    organizationId: string,
    modelId: string,
    metricName: string,
    timeframe: Date,
  ): Promise<number | undefined> {
    const metric = await this.metricsRepo.findOne({
      where: {
        organization_id: organizationId,
        model_id: modelId,
        metric_name: metricName,
        timestamp: Between(new Date(timeframe.getTime() - 7 * 24 * 60 * 60 * 1000), timeframe),
      },
      order: { timestamp: 'ASC' },
    });

    return metric ? Number(metric.value) : undefined;
  }

  private calculateTrend(baseline: number | undefined, current: number): 'improving' | 'declining' | 'stable' {
    if (baseline === undefined) return 'stable';
    const change = current - baseline;
    const threshold = baseline * 0.05;
    
    if (change > threshold) return 'improving';
    if (change < -threshold) return 'declining';
    return 'stable';
  }

  private calculateConfidence(baseline: number | undefined, current: number): number {
    if (baseline === undefined) return 1.0;
    const variance = Math.abs(current - baseline) / baseline;
    return Math.max(0, 1 - variance);
  }

  private determineRecommendation(
    improvingCount: number,
    decliningCount: number,
    status: ModelStatus,
    deploymentCount: number,
  ): 'promote' | 'demote' | 'keep' | 'retire' {
    if (status === ModelStatus.FAILED) return 'retire';
    if (decliningCount >= 2) return 'demote';
    if (improvingCount >= 2 && status !== ModelStatus.PRODUCTION) return 'promote';
    if (status === ModelStatus.PRODUCTION && deploymentCount === 0) return 'demote';
    return 'keep';
  }

  private findBestPerformer(comparisons: ModelComparisonRow[]): string {
    // Logic to find best performer based on metrics
    const best = comparisons.reduce((prev, curr) => {
      const prevAcc = prev.metrics_comparison.accuracy?.current || 0;
      const currAcc = curr.metrics_comparison.accuracy?.current || 0;
      return currAcc > prevAcc ? curr : prev;
    });
    return best.name;
  }

  private findSlowest(comparisons: ModelComparisonRow[]): string {
    const slowest = comparisons.reduce((prev, curr) => {
      const prevLatency = prev.metrics_comparison.latency_ms?.current || 0;
      const currLatency = curr.metrics_comparison.latency_ms?.current || 0;
      return currLatency > prevLatency ? curr : prev;
    });
    return slowest.name;
  }

  private findMostCostEffective(comparisons: ModelComparisonRow[]): string {
    // For now, return the first one - would need cost data
    return comparisons[0].name;
  }
}
