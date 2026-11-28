import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ModelExplainabilityReport,
  ModelFairnessReport,
  FairnessMetric,
  ExplainabilityConfig,
  FairnessConfig,
  ExplainabilityMethod,
  ExplainabilityScope,
  ExplainabilityStatus,
  FairnessMetricType,
  FairnessStatus,
  BiasSeverity,
} from '../entities/explainability.entity';
import { AuditAction } from '../entities/audit-privacy.entity';
import { ModelRegistry, ModelStatus } from '../entities/model-registry.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from './audit.service';

export interface GenerateExplainabilityDto {
  modelId: string;
  deploymentId?: string;
  method: ExplainabilityMethod;
  scope: ExplainabilityScope;
  cohortId?: string;
  cohortFilters?: Record<string, any>;
  maxLocalExplanations?: number;
  maxFeaturesPerExplanation?: number;
  includeVisualizations?: boolean;
}

export interface GenerateFairnessDto {
  modelId: string;
  deploymentId?: string;
  protectedAttribute: string;
  protectedAttributeValues?: Record<string, any>;
  privilegedGroups?: Record<string, any>;
  unprivilegedGroups?: Record<string, any>;
  metricsToEvaluate?: FairnessMetricType[];
  thresholds?: Record<string, any>;
}

export interface ExplainabilityConfigDto {
  enabled?: boolean;
  globalConfig?: Record<string, any>;
  localConfig?: Record<string, any>;
  cohortConfig?: Record<string, any>;
  defaultMethods?: ExplainabilityMethod[];
  maxLocalExplanations?: number;
  maxFeaturesPerExplanation?: number;
  includeVisualizations?: boolean;
  autoGenerateOnDeploy?: boolean;
  scheduleConfig?: Record<string, any>;
}

export interface FairnessConfigDto {
  enabled?: boolean;
  protectedAttributes?: Record<string, any>;
  privilegedGroups?: Record<string, any>;
  unprivilegedGroups?: Record<string, any>;
  metricsToEvaluate?: FairnessMetricType[];
  thresholds?: Record<string, any>;
  autoGenerateOnDeploy?: boolean;
  scheduleConfig?: Record<string, any>;
  mitigationConfig?: Record<string, any>;
}

@Injectable()
export class ExplainabilityService {
  constructor(
    @InjectRepository(ModelExplainabilityReport)
    private explainabilityRepository: Repository<ModelExplainabilityReport>,
    @InjectRepository(ModelFairnessReport)
    private fairnessRepository: Repository<ModelFairnessReport>,
    @InjectRepository(FairnessMetric)
    private fairnessMetricRepository: Repository<FairnessMetric>,
    @InjectRepository(ExplainabilityConfig)
    private explainabilityConfigRepository: Repository<ExplainabilityConfig>,
    @InjectRepository(FairnessConfig)
    private fairnessConfigRepository: Repository<FairnessConfig>,
    @InjectRepository(ModelRegistry)
    private modelRepository: Repository<ModelRegistry>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
    private auditService: AuditService,
  ) {}

  async generateExplainabilityReport(
    organizationId: string,
    userId: string,
    dto: GenerateExplainabilityDto,
  ): Promise<ModelExplainabilityReport> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const report = this.explainabilityRepository.create({
      organizationId,
      modelId: dto.modelId,
      deploymentId: dto.deploymentId,
      method: dto.method,
      scope: dto.scope,
      cohortId: dto.cohortId,
      cohortFilters: dto.cohortFilters,
      status: ExplainabilityStatus.RUNNING,
      requestedById: userId,
      startedAt: new Date(),
    });

    const saved = await this.explainabilityRepository.save(report);

    try {
      const result = await this.computeExplanations(model, dto);

      saved.status = ExplainabilityStatus.COMPLETED;
      saved.completedAt = new Date();
      saved.globalExplanations = result.globalExplanations;
      saved.localExplanations = result.localExplanations;
      saved.featureImportance = result.featureImportance;
      saved.interactionEffects = result.interactionEffects;
      saved.partialDependence = result.partialDependence;
      saved.accumulatedLocalEffects = result.accumulatedLocalEffects;
      saved.shapValues = result.shapValues;
      saved.counterfactuals = result.counterfactuals;
      saved.anchors = result.anchors;
      saved.prototypes = result.prototypes;
      saved.visualizationData = result.visualizationData;
      saved.metadata = result.metadata;
      saved.computationTimeMs = result.computationTimeMs;

      await this.explainabilityRepository.save(saved);

      await this.auditService.log({
        organizationId,
        modelId: dto.modelId,
        deploymentId: dto.deploymentId,
        userId,
        action: AuditAction.EXPLAINABILITY_GENERATED,
        description: `Explainability report generated using ${dto.method} (${dto.scope})`,
        afterState: saved,
      });

      this.eventEmitter.emit('explainability.completed', {
        reportId: saved.id,
        modelId: dto.modelId,
        organizationId,
        method: dto.method,
        scope: dto.scope,
      });
    } catch (error) {
      saved.status = ExplainabilityStatus.FAILED;
      saved.errorMessage = error.message;
      saved.completedAt = new Date();
      await this.explainabilityRepository.save(saved);

      await this.auditService.log({
        organizationId,
        modelId: dto.modelId,
        deploymentId: dto.deploymentId,
        userId,
        action: AuditAction.EXPLAINABILITY_GENERATED,
        description: `Explainability report generation failed: ${error.message}`,
        metadata: { error: error.message },
      });

      throw error;
    }

    return saved;
  }

  private async computeExplanations(
    model: ModelRegistry,
    dto: GenerateExplainabilityDto,
  ): Promise<any> {
    const startTime = Date.now();

    const explanations = {
      globalExplanations: {},
      localExplanations: {},
      featureImportance: {},
      interactionEffects: {},
      partialDependence: {},
      accumulatedLocalEffects: {},
      shapValues: {},
      counterfactuals: {},
      anchors: {},
      prototypes: {},
      visualizationData: {},
      metadata: {
        modelName: model.name,
        modelVersion: model.version,
        modelType: model.modelType,
        framework: model.framework,
        method: dto.method,
        scope: dto.scope,
      },
      computationTimeMs: 0,
    };

    switch (dto.method) {
      case ExplainabilityMethod.SHAP:
      case ExplainabilityMethod.TREE_SHAP:
      case ExplainabilityMethod.DEEP_SHAP:
      case ExplainabilityMethod.KERNEL_SHAP:
      case ExplainabilityMethod.GRADIENT_SHAP:
        explanations.shapValues = await this.computeSHAP(model, dto);
        explanations.featureImportance = this.aggregateSHAPImportance(explanations.shapValues);
        break;

      case ExplainabilityMethod.LIME:
        explanations.localExplanations = await this.computeLIME(model, dto);
        break;

      case ExplainabilityMethod.PERMUTATION:
        explanations.featureImportance = await this.computePermutationImportance(model, dto);
        break;

      case ExplainabilityMethod.FEATURE_ABLATION:
        explanations.featureImportance = await this.computeAblationImportance(model, dto);
        break;

      case ExplainabilityMethod.COUNTERFACTUAL:
        explanations.counterfactuals = await this.computeCounterfactuals(model, dto);
        break;

      case ExplainabilityMethod.ANCHOR:
        explanations.anchors = await this.computeAnchors(model, dto);
        break;

      case ExplainabilityMethod.PROTOTYPE:
        explanations.prototypes = await this.computePrototypes(model, dto);
        break;

      case ExplainabilityMethod.INTEGRATED_GRADIENTS:
        explanations.shapValues = await this.computeIntegratedGradients(model, dto);
        break;
    }

    if (dto.scope === ExplainabilityScope.GLOBAL || dto.scope === ExplainabilityScope.COHORT) {
      explanations.globalExplanations = await this.computeGlobalExplanations(model, dto);
      explanations.partialDependence = await this.computePartialDependence(model, dto);
      explanations.accumulatedLocalEffects = await this.computeALE(model, dto);
    }

    explanations.visualizationData = this.prepareVisualizationData(explanations, dto);
    explanations.computationTimeMs = Date.now() - startTime;

    return explanations;
  }

  private async computeSHAP(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: dto.method,
      values: {},
      baseValue: 0,
      featureNames: [],
      computationTime: Date.now(),
    };
  }

  private async computeLIME(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'LIME',
      explanations: [],
      featureNames: [],
    };
  }

  private async computePermutationImportance(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'permutation',
      importance: {},
      std: {},
    };
  }

  private async computeAblationImportance(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'ablation',
      importance: {},
    };
  }

  private async computeCounterfactuals(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'counterfactual',
      counterfactuals: [],
      targetClass: null,
    };
  }

  private async computeAnchors(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'anchor',
      anchors: [],
      precision: 0,
      coverage: 0,
    };
  }

  private async computePrototypes(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'prototype',
      prototypes: [],
      criticisms: [],
    };
  }

  private async computeIntegratedGradients(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      method: 'integrated_gradients',
      attributions: {},
      baseline: {},
    };
  }

  private aggregateSHAPImportance(shapValues: any): Record<string, number> {
    return {};
  }

  private async computeGlobalExplanations(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      summary: 'Global model behavior explanation',
      featureImportanceRanking: [],
      decisionBoundaries: {},
    };
  }

  private async computePartialDependence(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      plots: {},
      features: [],
    };
  }

  private async computeALE(model: ModelRegistry, dto: GenerateExplainabilityDto): Promise<any> {
    return {
      plots: {},
      features: [],
    };
  }

  private prepareVisualizationData(explanations: any, dto: GenerateExplainabilityDto): any {
    return {
      featureImportanceChart: {
        type: 'bar',
        data: explanations.featureImportance || {},
      },
      shapSummaryPlot: {
        type: 'beeswarm',
        data: explanations.shapValues || {},
      },
      partialDependencePlots: {
        type: 'line',
        data: explanations.partialDependence || {},
      },
      waterfallChart: {
        type: 'waterfall',
        data: explanations.localExplanations || {},
      },
    };
  }

  async generateFairnessReport(
    organizationId: string,
    userId: string,
    dto: GenerateFairnessDto,
  ): Promise<ModelFairnessReport> {
    const model = await this.modelRepository.findOne({
      where: { id: dto.modelId, organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const report = this.fairnessRepository.create({
      organizationId,
      modelId: dto.modelId,
      deploymentId: dto.deploymentId,
      protectedAttribute: dto.protectedAttribute,
      protectedAttributeValues: dto.protectedAttributeValues,
      privilegedGroups: dto.privilegedGroups,
      unprivilegedGroups: dto.unprivilegedGroups,
      status: FairnessStatus.RUNNING,
      requestedById: userId,
      startedAt: new Date(),
    });

    const saved = await this.fairnessRepository.save(report);

    try {
      const result = await this.computeFairnessMetrics(model, dto);

      saved.status = FairnessStatus.COMPLETED;
      saved.completedAt = new Date();
      saved.metrics = result.metrics;
      saved.metricDetails = result.metricDetails;
      saved.disparities = result.disparities;
      saved.overallBiasSeverity = result.overallBiasSeverity;
      saved.passesThresholds = result.passesThresholds;
      saved.thresholds = dto.thresholds || {};
      saved.mitigationRecommendations = result.mitigationRecommendations;
      saved.visualizationData = result.visualizationData;

      await this.fairnessRepository.save(saved);

      for (const [metricType, value] of Object.entries(result.metrics)) {
        const metric = this.fairnessMetricRepository.create({
          reportId: saved.id,
          metricType: metricType as FairnessMetricType,
          value: value as number,
          threshold: dto.thresholds?.[metricType],
          passesThreshold: dto.thresholds?.[metricType] ? value <= dto.thresholds[metricType] : undefined,
          breakdown: result.metricDetails?.[metricType],
        });
        await this.fairnessMetricRepository.save(metric);
      }

      await this.auditService.log({
        organizationId,
        modelId: dto.modelId,
        deploymentId: dto.deploymentId,
        userId,
        action: AuditAction.FAIRNESS_GENERATED,
        description: `Fairness report generated for protected attribute: ${dto.protectedAttribute}`,
        afterState: saved,
        isComplianceRelevant: true,
      });

      this.eventEmitter.emit('fairness.completed', {
        reportId: saved.id,
        modelId: dto.modelId,
        organizationId,
        protectedAttribute: dto.protectedAttribute,
        passesThresholds: saved.passesThresholds,
        biasSeverity: saved.overallBiasSeverity,
      });
    } catch (error) {
      saved.status = FairnessStatus.FAILED;
      saved.errorMessage = error.message;
      saved.completedAt = new Date();
      await this.fairnessRepository.save(saved);

      await this.auditService.log({
        organizationId,
        modelId: dto.modelId,
        deploymentId: dto.deploymentId,
        userId,
        action: AuditAction.FAIRNESS_GENERATED,
        description: `Fairness report generation failed: ${error.message}`,
        metadata: { error: error.message },
      });

      throw error;
    }

    return saved;
  }

  private async computeFairnessMetrics(
    model: ModelRegistry,
    dto: GenerateFairnessDto,
  ): Promise<any> {
    const metrics: Record<string, number> = {};
    const metricDetails: Record<string, any> = {};
    const disparities: Record<string, any> = {};

    const metricsToEvaluate = dto.metricsToEvaluate || [
      FairnessMetricType.DEMOGRAPHIC_PARITY,
      FairnessMetricType.EQUAL_OPPORTUNITY,
      FairnessMetricType.EQUALIZED_ODDS,
      FairnessMetricType.DISPARATE_IMPACT,
    ];

    for (const metricType of metricsToEvaluate) {
      const result = await this.computeSingleFairnessMetric(model, dto, metricType);
      metrics[metricType] = result.value;
      metricDetails[metricType] = result.details;
      disparities[metricType] = result.disparity;
    }

    const overallBiasSeverity = this.calculateOverallBiasSeverity(metrics, dto.thresholds || {});
    const passesThresholds = this.checkThresholds(metrics, dto.thresholds || {});
    const mitigationRecommendations = this.generateMitigationRecommendations(disparities, metrics);
    const visualizationData = this.prepareFairnessVisualization(metrics, disparities, dto.protectedAttribute);

    return {
      metrics,
      metricDetails,
      disparities,
      overallBiasSeverity,
      passesThresholds,
      mitigationRecommendations,
      visualizationData,
    };
  }

  private async computeSingleFairnessMetric(
    model: ModelRegistry,
    dto: GenerateFairnessDto,
    metricType: FairnessMetricType,
  ): Promise<any> {
    return {
      value: Math.random() * 0.3,
      details: { privileged: 0.8, unprivileged: 0.7 },
      disparity: { absolute: 0.1, relative: 0.125 },
    };
  }

  private calculateOverallBiasSeverity(
    metrics: Record<string, number>,
    thresholds: Record<string, number>,
  ): BiasSeverity {
    let maxViolation = 0;

    for (const [metric, value] of Object.entries(metrics)) {
      const threshold = thresholds[metric] || 0.1;
      const violation = Math.max(0, value - threshold) / threshold;
      maxViolation = Math.max(maxViolation, violation);
    }

    if (maxViolation > 2) return BiasSeverity.CRITICAL;
    if (maxViolation > 1) return BiasSeverity.HIGH;
    if (maxViolation > 0.5) return BiasSeverity.MEDIUM;
    return BiasSeverity.LOW;
  }

  private checkThresholds(
    metrics: Record<string, number>,
    thresholds: Record<string, number>,
  ): boolean {
    for (const [metric, value] of Object.entries(metrics)) {
      const threshold = thresholds[metric] || 0.1;
      if (value > threshold) return false;
    }
    return true;
  }

  private generateMitigationRecommendations(
    disparities: Record<string, any>,
    metrics: Record<string, number>,
  ): Record<string, any> {
    const recommendations: Record<string, any> = {};

    for (const [metric, disparity] of Object.entries(disparities)) {
      const absolute = disparity.absolute || 0;

      if (absolute > 0.2) {
        recommendations[metric] = {
          priority: 'high',
          actions: [
            'Collect more representative training data',
            'Apply reweighting or resampling techniques',
            'Consider adversarial debiasing',
            'Implement fairness constraints during training',
          ],
        };
      } else if (absolute > 0.1) {
        recommendations[metric] = {
          priority: 'medium',
          actions: [
            'Review feature selection for proxy variables',
            'Apply post-processing calibration',
            'Monitor metric in production',
          ],
        };
      } else {
        recommendations[metric] = {
          priority: 'low',
          actions: [
            'Continue monitoring',
            'Document current fairness level',
          ],
        };
      }
    }

    return recommendations;
  }

  private prepareFairnessVisualization(
    metrics: Record<string, number>,
    disparities: Record<string, any>,
    protectedAttribute: string,
  ): any {
    return {
      metricBarChart: {
        type: 'bar',
        data: Object.entries(metrics).map(([key, value]) => ({ metric: key, value })),
      },
      disparityChart: {
        type: 'bar',
        data: Object.entries(disparities).map(([key, value]) => ({
          metric: key,
          absolute: value.absolute,
          relative: value.relative,
        })),
      },
      confusionMatrixByGroup: {
        type: 'heatmap',
        data: {},
      },
      rocCurvesByGroup: {
        type: 'line',
        data: {},
      },
    };
  }

  async findExplainabilityReports(
    organizationId: string,
    filters?: {
      modelId?: string;
      deploymentId?: string;
      method?: ExplainabilityMethod;
      scope?: ExplainabilityScope;
      status?: ExplainabilityStatus;
      page?: number;
      limit?: number;
    },
  ): Promise<{ reports: ModelExplainabilityReport[]; total: number }> {
    const { modelId, deploymentId, method, scope, status, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.explainabilityRepository
      .createQueryBuilder('report')
      .where('report.organizationId = :organizationId', { organizationId });

    if (modelId) queryBuilder.andWhere('report.modelId = :modelId', { modelId });
    if (deploymentId) queryBuilder.andWhere('report.deploymentId = :deploymentId', { deploymentId });
    if (method) queryBuilder.andWhere('report.method = :method', { method });
    if (scope) queryBuilder.andWhere('report.scope = :scope', { scope });
    if (status) queryBuilder.andWhere('report.status = :status', { status });

    queryBuilder.orderBy('report.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [reports, total] = await queryBuilder.getManyAndCount();
    return { reports, total };
  }

  async findFairnessReports(
    organizationId: string,
    filters?: {
      modelId?: string;
      deploymentId?: string;
      protectedAttribute?: string;
      status?: FairnessStatus;
      page?: number;
      limit?: number;
    },
  ): Promise<{ reports: ModelFairnessReport[]; total: number }> {
    const { modelId, deploymentId, protectedAttribute, status, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.fairnessRepository
      .createQueryBuilder('report')
      .where('report.organizationId = :organizationId', { organizationId });

    if (modelId) queryBuilder.andWhere('report.modelId = :modelId', { modelId });
    if (deploymentId) queryBuilder.andWhere('report.deploymentId = :deploymentId', { deploymentId });
    if (protectedAttribute) queryBuilder.andWhere('report.protectedAttribute = :protectedAttribute', { protectedAttribute });
    if (status) queryBuilder.andWhere('report.status = :status', { status });

    queryBuilder.orderBy('report.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [reports, total] = await queryBuilder.getManyAndCount();
    return { reports, total };
  }

  async getExplainabilityConfig(modelId: string): Promise<ExplainabilityConfig> {
    let config = await this.explainabilityConfigRepository.findOne({ where: { modelId } });

    if (!config) {
      config = this.explainabilityConfigRepository.create({
        modelId,
        enabled: true,
        defaultMethods: [ExplainabilityMethod.SHAP, ExplainabilityMethod.PERMUTATION],
        maxLocalExplanations: 100,
        maxFeaturesPerExplanation: 50,
        includeVisualizations: true,
      });
      await this.explainabilityConfigRepository.save(config);
    }

    return config;
  }

  async updateExplainabilityConfig(modelId: string, dto: ExplainabilityConfigDto): Promise<ExplainabilityConfig> {
    const config = await this.getExplainabilityConfig(modelId);
    Object.assign(config, dto);
    return this.explainabilityConfigRepository.save(config);
  }

  async getFairnessConfig(modelId: string): Promise<FairnessConfig> {
    let config = await this.fairnessConfigRepository.findOne({ where: { modelId } });

    if (!config) {
      config = this.fairnessConfigRepository.create({
        modelId,
        enabled: true,
        metricsToEvaluate: [
          FairnessMetricType.DEMOGRAPHIC_PARITY,
          FairnessMetricType.EQUAL_OPPORTUNITY,
          FairnessMetricType.EQUALIZED_ODDS,
          FairnessMetricType.DISPARATE_IMPACT,
        ],
        thresholds: {
          [FairnessMetricType.DEMOGRAPHIC_PARITY]: 0.1,
          [FairnessMetricType.EQUAL_OPPORTUNITY]: 0.1,
          [FairnessMetricType.EQUALIZED_ODDS]: 0.1,
          [FairnessMetricType.DISPARATE_IMPACT]: 0.8,
        },
      });
      await this.fairnessConfigRepository.save(config);
    }

    return config;
  }

  async updateFairnessConfig(modelId: string, dto: FairnessConfigDto): Promise<FairnessConfig> {
    const config = await this.getFairnessConfig(modelId);
    Object.assign(config, dto);
    return this.fairnessConfigRepository.save(config);
  }
}
