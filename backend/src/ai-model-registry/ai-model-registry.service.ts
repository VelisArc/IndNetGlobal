import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, ILike } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ModelEntity, ModelType, ModelFramework, ModelStatus, ModelVisibility } from './entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from './entities/model-version.entity';
import { ModelArtifactEntity, ArtifactType, ArtifactStorage } from './entities/model-artifact.entity';
import { ModelDeploymentEntity, DeploymentStatus, DeploymentTarget, DeploymentStrategy } from './entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType, MetricAggregation } from './entities/model-metrics.entity';
import { ModelExperimentEntity, ExperimentStatus, ExperimentType } from './entities/model-experiment.entity';
import { ModelLineageEntity, LineageType, LineageRelation } from './entities/model-lineage.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { ModelRegistryEventEmitter } from './events/model-registry.events';
import { AuditService } from '../audit/audit.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface CreateModelDto {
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
}

export interface UpdateModelDto {
  name?: string;
  description?: string;
  status?: ModelStatus;
  visibility?: ModelVisibility;
  tags?: string[];
  metadata?: ModelEntity['metadata'];
  documentation?: ModelEntity['documentation'];
  governance?: ModelEntity['governance'];
  is_favorite?: boolean;
}

export interface CreateVersionDto {
  model_id: string;
  version: string;
  hyperparameters?: Record<string, any>;
  training_config?: ModelVersionEntity['training_config'];
  environment?: ModelVersionEntity['environment'];
  parent_version_id?: string;
  is_baseline?: boolean;
  tags?: string[];
  custom_metadata?: Record<string, any>;
}

export interface CreateDeploymentDto {
  model_id: string;
  version_id: string;
  name: string;
  description?: string;
  target: DeploymentTarget;
  strategy?: DeploymentStrategy;
  configuration?: ModelDeploymentEntity['configuration'];
  environment_variables?: Record<string, string>;
  secrets?: string[];
  networking?: ModelDeploymentEntity['networking'];
  monitoring?: ModelDeploymentEntity['monitoring'];
  security?: ModelDeploymentEntity['security'];
  tags?: string[];
}

export interface RecordMetricsDto {
  model_id: string;
  version_id?: string;
  deployment_id?: string;
  metrics: Array<{
    metric_type: MetricType;
    metric_name: string;
    value: number;
    unit?: string;
    aggregation?: MetricAggregation;
    dimensions?: Record<string, string>;
    labels?: Record<string, string>;
    timestamp?: Date;
    metadata?: ModelMetricsEntity['metadata'];
  }>;
}

export interface ModelListFilters {
  status?: ModelStatus | 'all';
  type?: ModelType;
  framework?: ModelFramework;
  visibility?: ModelVisibility;
  use_case?: string;
  business_impact?: 'low' | 'medium' | 'high' | 'critical';
  has_drift_issues?: boolean;
  needs_attention?: boolean;
  created_by?: string;
  tags?: string[];
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'name' | 'version_count' | 'deployment_count' | 'last_monitored_at';
  sortOrder?: 'ASC' | 'DESC';
}

export interface ModelSummary {
  total: number;
  by_status: Record<ModelStatus, number>;
  by_type: Record<ModelType, number>;
  by_framework: Record<ModelFramework, number>;
  total_deployments: number;
  total_experiments: number;
  models_in_production: number;
  models_with_drift: number;
}

@Injectable()
export class AiModelRegistryService {
  private readonly logger = new Logger(AiModelRegistryService.name);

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
    private readonly registryEvents: ModelRegistryEventEmitter,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== Model CRUD ====================

  async createModel(
    organizationId: string,
    userId: string,
    dto: CreateModelDto
  ): Promise<ModelEntity> {
    // Check for duplicate name
    const existing = await this.modelRepo.findOne({
      where: { organization_id: organizationId, name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Model with name "${dto.name}" already exists`);
    }

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      framework: dto.framework,
      framework_version: dto.framework_version,
      status: ModelStatus.DRAFT,
      visibility: dto.visibility || ModelVisibility.PRIVATE,
      tags: dto.tags || [],
      metadata: dto.metadata,
      documentation: dto.documentation,
      governance: dto.governance || { approval_required: true },
      created_by: userId,
    });

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_created',
      resource_type: 'ai_model',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type, framework: saved.framework },
    });

    this.registryEvents.emitModelCreated({
      modelId: saved.id,
      organizationId,
      name: saved.name,
      type: saved.type,
      createdBy: userId,
    });

    return saved;
  }

  async getModel(organizationId: string, modelId: string): Promise<ModelEntity> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organization_id: organizationId },
      relations: ['organization', 'creator', 'updater'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    return model;
  }

  async getModelWithVersions(organizationId: string, modelId: string): Promise<ModelEntity> {
    const model = await this.getModel(organizationId, modelId);
    model.versions = await this.versionRepo.find({
      where: { model_id: modelId, organization_id: organizationId },
      order: { version_number: 'DESC' },
    });
    return model;
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    dto: UpdateModelDto
  ): Promise<ModelEntity> {
    const model = await this.getModel(organizationId, modelId);

    const { name, description, status, visibility, tags, metadata, documentation, governance, is_favorite } = dto;
    if (name !== undefined) model.name = name;
    if (description !== undefined) model.description = description;
    if (status !== undefined) model.status = status;
    if (visibility !== undefined) model.visibility = visibility;
    if (tags !== undefined) model.tags = tags;
    if (metadata !== undefined) model.metadata = metadata;
    if (documentation !== undefined) model.documentation = documentation;
    if (governance !== undefined) model.governance = governance;
    if (is_favorite !== undefined) model.is_favorite = is_favorite;
    model.updated_by = userId;

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_updated',
      resource_type: 'ai_model',
      resource_id: modelId,
      metadata: { updates: Object.keys(dto) },
    });

    return saved;
  }

  async deleteModel(organizationId: string, modelId: string, userId: string): Promise<void> {
    const model = await this.getModel(organizationId, modelId);

    // Check if model has deployments in production
    const prodDeployments = await this.deploymentRepo.count({
      where: {
        model_id: modelId,
        organization_id: organizationId,
        status: In([DeploymentStatus.RUNNING, DeploymentStatus.SCALING, DeploymentStatus.UPDATING]),
      },
    });

    if (prodDeployments > 0) {
      throw new BadRequestException('Cannot delete model with active production deployments');
    }

    model.deleted_at = new Date();
    await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_deleted',
      resource_type: 'ai_model',
      resource_id: modelId,
      metadata: { name: model.name },
    });
  }

  async listModels(
    organizationId: string,
    filters: ModelListFilters = {}
  ): Promise<{ models: ModelEntity[]; total: number }> {
    const {
      status,
      type,
      framework,
      visibility,
      created_by,
      tags,
      search,
      page = 1,
      limit = 20,
      sortBy = 'updated_at',
      sortOrder = 'DESC',
    } = filters;

    const query = this.modelRepo.createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId })
      .andWhere('m.deleted_at IS NULL');

    if (status && status !== 'all') {
      query.andWhere('m.status = :status', { status });
    }
    if (type) {
      query.andWhere('m.type = :type', { type });
    }
    if (framework) {
      query.andWhere('m.framework = :framework', { framework });
    }
    if (visibility) {
      query.andWhere('m.visibility = :visibility', { visibility });
    }
    if (created_by) {
      query.andWhere('m.created_by = :created_by', { created_by });
    }
    if (tags && tags.length > 0) {
      query.andWhere('m.tags && :tags', { tags });
    }
    if (search) {
      query.andWhere('(m.name ILIKE :search OR m.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    const validSortFields = ['created_at', 'updated_at', 'name', 'version_count', 'deployment_count'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'updated_at';
    query.orderBy(`m.${sortField}`, sortOrder);

    query.skip((page - 1) * limit);
    query.take(limit);

    const [models, total] = await query.getManyAndCount();

    return { models, total };
  }

  async getModelSummary(organizationId: string): Promise<ModelSummary> {
    const models = await this.modelRepo.find({
      where: { organization_id: organizationId },
      select: ['id', 'status', 'type', 'framework', 'deployment_count'],
    });

    const deployments = await this.deploymentRepo.find({
      where: { organization_id: organizationId },
      select: ['id', 'status', 'model_id'],
    });

    const experiments = await this.experimentRepo.count({
      where: { organization_id: organizationId },
    });

    const byStatus: Record<ModelStatus, number> = {
      [ModelStatus.DRAFT]: 0,
      [ModelStatus.TRAINING]: 0,
      [ModelStatus.VALIDATING]: 0,
      [ModelStatus.STAGING]: 0,
      [ModelStatus.PRODUCTION]: 0,
      [ModelStatus.ARCHIVED]: 0,
      [ModelStatus.DEPRECATED]: 0,
      [ModelStatus.FAILED]: 0,
    };

    const byType: Record<ModelType, number> = {
      [ModelType.CLASSIFICATION]: 0,
      [ModelType.REGRESSION]: 0,
      [ModelType.CLUSTERING]: 0,
      [ModelType.ANOMALY_DETECTION]: 0,
      [ModelType.RECOMMENDATION]: 0,
      [ModelType.NLP]: 0,
      [ModelType.COMPUTER_VISION]: 0,
      [ModelType.TIME_SERIES]: 0,
      [ModelType.REINFORCEMENT_LEARNING]: 0,
      [ModelType.GENERATIVE]: 0,
      [ModelType.MULTIMODAL]: 0,
      [ModelType.CUSTOM]: 0,
    };

    const byFramework: Record<ModelFramework, number> = {
      [ModelFramework.TENSORFLOW]: 0,
      [ModelFramework.PYTORCH]: 0,
      [ModelFramework.SCIKIT_LEARN]: 0,
      [ModelFramework.XGBOOST]: 0,
      [ModelFramework.LIGHTGBM]: 0,
      [ModelFramework.CATBOOST]: 0,
      [ModelFramework.ONNX]: 0,
      [ModelFramework.HUGGINGFACE]: 0,
      [ModelFramework.LANGCHAIN]: 0,
      [ModelFramework.CUSTOM]: 0,
    };

    let modelsInProduction = 0;
    let modelsWithDrift = 0;

    for (const model of models) {
      byStatus[model.status]++;
      byType[model.type]++;
      byFramework[model.framework]++;

      if (model.status === ModelStatus.PRODUCTION) modelsInProduction++;
    }

    // Check for drift alerts
    const driftAlerts = await this.metricsRepo.count({
      where: {
        organization_id: organizationId,
        metric_type: MetricType.DRIFT,
        metadata: { alert_triggered: true },
      },
    });
    modelsWithDrift = driftAlerts;

    return {
      total: models.length,
      by_status: byStatus,
      by_type: byType,
      by_framework: byFramework,
      total_deployments: deployments.length,
      total_experiments: experiments,
      models_in_production: modelsInProduction,
      models_with_drift: modelsWithDrift,
    };
  }

  // ==================== Version Management ====================

  async createVersion(
    organizationId: string,
    userId: string,
    dto: CreateVersionDto
  ): Promise<ModelVersionEntity> {
    const model = await this.getModel(organizationId, dto.model_id);

    // Check version uniqueness
    const existing = await this.versionRepo.findOne({
      where: { model_id: dto.model_id, version: dto.version },
    });
    if (existing) {
      throw new BadRequestException(`Version "${dto.version}" already exists for this model`);
    }

    // Get next version number
    const lastVersion = await this.versionRepo.findOne({
      where: { model_id: dto.model_id },
      order: { version_number: 'DESC' },
    });
    const versionNumber = (lastVersion?.version_number || 0) + 1;

    const version = this.versionRepo.create({
      model_id: dto.model_id,
      organization_id: organizationId,
      version: dto.version,
      version_number: versionNumber,
      status: ModelVersionStatus.PENDING,
      hyperparameters: dto.hyperparameters,
      training_config: dto.training_config,
      environment: dto.environment,
      parent_version_id: dto.parent_version_id,
      is_baseline: dto.is_baseline || false,
      tags: dto.tags || [],
      custom_metadata: dto.custom_metadata,
      created_by: userId,
    });

    const saved = await this.versionRepo.save(version);

    // Update model version count and latest
    model.version_count = versionNumber;
    model.latest_version_id = saved.id;
    model.latest_version_tag = saved.version;
    await this.modelRepo.save(model);

    // Create lineage
    if (dto.parent_version_id) {
      await this.createLineage({
        organization_id: organizationId,
        source_type: LineageType.MODEL,
        source_id: dto.parent_version_id,
        source_version_id: dto.parent_version_id,
        target_type: LineageType.MODEL,
        target_id: saved.id,
        target_model_id: dto.model_id,
        target_version_id: saved.id,
        relation_type: LineageRelation.DERIVED_FROM,
        created_by: userId,
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_version_created',
      resource_type: 'ai_model_version',
      resource_id: saved.id,
      metadata: { model_id: dto.model_id, version: dto.version },
    });

    this.registryEvents.emitModelVersionCreated({
      modelId: dto.model_id,
      versionId: saved.id,
      version: dto.version,
      organizationId,
      createdBy: userId,
    });

    return saved;
  }

  async getVersion(organizationId: string, versionId: string): Promise<ModelVersionEntity> {
    const version = await this.versionRepo.findOne({
      where: { id: versionId, organization_id: organizationId },
      relations: ['model', 'creator', 'validator', 'parent_version'],
    });

    if (!version) {
      throw new NotFoundException('Model version not found');
    }

    return version;
  }

  async listVersions(
    organizationId: string,
    modelId: string,
    filters: {
      status?: ModelVersionStatus;
      is_baseline?: boolean;
      is_champion?: boolean;
      is_challenger?: boolean;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ versions: ModelVersionEntity[]; total: number }> {
    const { status, is_baseline, is_champion, is_challenger, page = 1, limit = 20 } = filters;

    const query = this.versionRepo.createQueryBuilder('v')
      .where('v.model_id = :modelId', { modelId })
      .andWhere('v.organization_id = :organizationId', { organizationId });

    if (status) {
      query.andWhere('v.status = :status', { status });
    }
    if (is_baseline !== undefined) {
      query.andWhere('v.is_baseline = :is_baseline', { is_baseline });
    }
    if (is_champion !== undefined) {
      query.andWhere('v.is_champion = :is_champion', { is_champion });
    }
    if (is_challenger !== undefined) {
      query.andWhere('v.is_challenger = :is_challenger', { is_challenger });
    }

    query.orderBy('v.version_number', 'DESC');
    query.skip((page - 1) * limit);
    query.take(limit);

    const [versions, total] = await query.getManyAndCount();
    return { versions, total };
  }

  async updateVersionStatus(
    organizationId: string,
    versionId: string,
    userId: string,
    status: ModelVersionStatus,
    validationNotes?: string
  ): Promise<ModelVersionEntity> {
    const version = await this.getVersion(organizationId, versionId);
    version.status = status;

    if (status === ModelVersionStatus.VALIDATED) {
      version.validated_by = userId;
      version.validated_at = new Date();
      version.validation_notes = validationNotes;
    }

    if (status === ModelVersionStatus.TRAINED || status === ModelVersionStatus.FAILED) {
      version.completed_at = new Date();
    }

    const saved = await this.versionRepo.save(version);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_version_status_updated',
      resource_type: 'ai_model_version',
      resource_id: versionId,
      metadata: { status, validation_notes: validationNotes },
    });

    if (status === ModelVersionStatus.VALIDATED) {
      this.registryEvents.emitModelVersionValidated({
        modelId: version.model_id,
        versionId,
        version: version.version,
        organizationId,
        validatedBy: userId,
        metrics: version.evaluation_results?.metrics || {},
      });
    }

    return saved;
  }

  // ==================== Artifact Management ====================

  async uploadArtifact(
    organizationId: string,
    userId: string,
    versionId: string,
    data: {
      type: ArtifactType;
      name: string;
      description?: string;
      storage_type: ArtifactStorage;
      storage_path: string;
      file_size_bytes?: number;
      checksum_sha256?: string;
      mime_type?: string;
      metadata?: ModelArtifactEntity['metadata'];
      expires_at?: Date;
    }
  ): Promise<ModelArtifactEntity> {
    const version = await this.getVersion(organizationId, versionId);

    const artifact = this.artifactRepo.create({
      version_id: versionId,
      organization_id: organizationId,
      ...data,
      uploaded_by: userId,
    });

    return this.artifactRepo.save(artifact);
  }

  async getArtifacts(organizationId: string, versionId: string): Promise<ModelArtifactEntity[]> {
    return this.artifactRepo.find({
      where: { version_id: versionId, organization_id: organizationId, is_active: true },
      order: { created_at: 'DESC' },
    });
  }

  async deleteArtifact(organizationId: string, artifactId: string, userId: string): Promise<void> {
    const artifact = await this.artifactRepo.findOne({
      where: { id: artifactId, organization_id: organizationId },
    });
    if (!artifact) {
      throw new NotFoundException('Artifact not found');
    }
    artifact.is_active = false;
    await this.artifactRepo.save(artifact);
  }

  // ==================== Deployment Management ====================

  async createDeployment(
    organizationId: string,
    userId: string,
    dto: CreateDeploymentDto
  ): Promise<ModelDeploymentEntity> {
    const model = await this.getModel(organizationId, dto.model_id);
    const version = await this.getVersion(organizationId, dto.version_id);

    if (version.model_id !== dto.model_id) {
      throw new BadRequestException('Version does not belong to the specified model');
    }

    const deployment = this.deploymentRepo.create({
      organization_id: organizationId,
      model_id: dto.model_id,
      version_id: dto.version_id,
      name: dto.name,
      description: dto.description,
      status: DeploymentStatus.PENDING,
      target: dto.target,
      strategy: dto.strategy || DeploymentStrategy.ROLLING,
      configuration: dto.configuration,
      environment_variables: dto.environment_variables,
      secrets: dto.secrets,
      networking: dto.networking,
      monitoring: dto.monitoring,
      security: dto.security,
      tags: dto.tags || [],
      created_by: userId,
    });

    const saved = await this.deploymentRepo.save(deployment);

    // Update model deployment count
    model.deployment_count = (model.deployment_count || 0) + 1;
    await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_deployment_created',
      resource_type: 'ai_model_deployment',
      resource_id: saved.id,
      metadata: { model_id: dto.model_id, version_id: dto.version_id, target: dto.target },
    });

    return saved;
  }

  async getDeployment(organizationId: string, deploymentId: string): Promise<ModelDeploymentEntity> {
    const deployment = await this.deploymentRepo.findOne({
      where: { id: deploymentId, organization_id: organizationId },
      relations: ['model', 'version', 'creator', 'updater', 'metrics'],
    });

    if (!deployment) {
      throw new NotFoundException('Deployment not found');
    }

    return deployment;
  }

  async listDeployments(
    organizationId: string,
    filters: {
      model_id?: string;
      version_id?: string;
      status?: DeploymentStatus;
      target?: DeploymentTarget;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ deployments: ModelDeploymentEntity[]; total: number }> {
    const { model_id, version_id, status, target, page = 1, limit = 20 } = filters;

    const query = this.deploymentRepo.createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });

    if (model_id) {
      query.andWhere('d.model_id = :model_id', { model_id });
    }
    if (version_id) {
      query.andWhere('d.version_id = :version_id', { version_id });
    }
    if (status) {
      query.andWhere('d.status = :status', { status });
    }
    if (target) {
      query.andWhere('d.target = :target', { target });
    }

    query.orderBy('d.created_at', 'DESC');
    query.skip((page - 1) * limit);
    query.take(limit);

    const [deployments, total] = await query.getManyAndCount();
    return { deployments, total };
  }

  async updateDeploymentStatus(
    organizationId: string,
    deploymentId: string,
    userId: string,
    status: DeploymentStatus,
    errorMessage?: string,
    endpointUrl?: string
  ): Promise<ModelDeploymentEntity> {
    const deployment = await this.getDeployment(organizationId, deploymentId);
    deployment.status = status;
    deployment.updated_by = userId;

    if (status === DeploymentStatus.RUNNING) {
      deployment.deployed_at = new Date();
      if (endpointUrl) deployment.endpoint_url = endpointUrl;
    }

    if (status === DeploymentStatus.STOPPED) {
      deployment.stopped_at = new Date();
    }

    if (status === DeploymentStatus.FAILED) {
      deployment.error_message = errorMessage;
    }

    if (status === DeploymentStatus.ROLLED_BACK) {
      deployment.rollback_info = {
        ...deployment.rollback_info,
        rolled_back_at: new Date(),
        rolled_back_by: userId,
      };
    }

    const saved = await this.deploymentRepo.save(deployment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_deployment_status_updated',
      resource_type: 'ai_model_deployment',
      resource_id: deploymentId,
      metadata: { status, error_message: errorMessage },
    });

    if (status === DeploymentStatus.RUNNING) {
      this.registryEvents.emitModelDeployed({
        modelId: deployment.model_id,
        versionId: deployment.version_id,
        deploymentId,
        organizationId,
        endpoint: deployment.endpoint_url || '',
        target: deployment.target,
      });
    }

    return saved;
  }

  // ==================== Metrics Recording ====================

  async recordMetrics(
    organizationId: string,
    userId: string,
    dto: RecordMetricsDto
  ): Promise<ModelMetricsEntity[]> {
    const metrics = dto.metrics.map(m => this.metricsRepo.create({
      organization_id: organizationId,
      model_id: dto.model_id,
      version_id: dto.version_id,
      deployment_id: dto.deployment_id,
      metric_type: m.metric_type,
      metric_name: m.metric_name,
      value: m.value,
      unit: m.unit,
      aggregation: m.aggregation || MetricAggregation.RAW,
      dimensions: m.dimensions,
      labels: m.labels,
      timestamp: m.timestamp || new Date(),
      metadata: m.metadata,
    }));

    const saved = await this.metricsRepo.save(metrics);

    // Check for drift and performance alerts
    await this.checkAlerts(organizationId, dto.model_id, dto.deployment_id, saved);

    return saved;
  }

  async getMetrics(
    organizationId: string,
    filters: {
      model_id?: string;
      deployment_id?: string;
      version_id?: string;
      metric_type?: MetricType;
      metric_name?: string;
      from?: Date;
      to?: Date;
      aggregation?: MetricAggregation;
      limit?: number;
    } = {}
  ): Promise<ModelMetricsEntity[]> {
    const { model_id, deployment_id, version_id, metric_type, metric_name, from, to, aggregation, limit = 1000 } = filters;

    const query = this.metricsRepo.createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId });

    if (model_id) query.andWhere('m.model_id = :model_id', { model_id });
    if (deployment_id) query.andWhere('m.deployment_id = :deployment_id', { deployment_id });
    if (version_id) query.andWhere('m.version_id = :version_id', { version_id });
    if (metric_type) query.andWhere('m.metric_type = :metric_type', { metric_type });
    if (metric_name) query.andWhere('m.metric_name = :metric_name', { metric_name });
    if (from) query.andWhere('m.timestamp >= :from', { from });
    if (to) query.andWhere('m.timestamp <= :to', { to });
    if (aggregation) query.andWhere('m.aggregation = :aggregation', { aggregation });

    query.orderBy('m.timestamp', 'DESC');
    query.take(limit);

    return query.getMany();
  }

  async getAggregatedMetrics(
    organizationId: string,
    modelId: string,
    metricNames: string[],
    from: Date,
    to: Date,
    aggregation: MetricAggregation = MetricAggregation.HOUR
  ): Promise<Record<string, Array<{ timestamp: Date; value: number }>>> {
    const metrics = await this.metricsRepo
      .createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId })
      .andWhere('m.model_id = :modelId', { modelId })
      .andWhere('m.metric_name IN (:...metricNames)', { metricNames })
      .andWhere('m.timestamp >= :from', { from })
      .andWhere('m.timestamp <= :to', { to })
      .andWhere('m.aggregation = :aggregation', { aggregation })
      .orderBy('m.timestamp', 'ASC')
      .getMany();

    const result: Record<string, Array<{ timestamp: Date; value: number }>> = {};
    for (const metric of metrics) {
      if (!result[metric.metric_name]) {
        result[metric.metric_name] = [];
      }
      result[metric.metric_name].push({
        timestamp: metric.timestamp,
        value: Number(metric.value),
      });
    }

    return result;
  }

  // ==================== Lineage ====================

  async createLineage(data: {
    organization_id: string;
    source_type: LineageType;
    source_id: string;
    source_model_id?: string;
    source_version_id?: string;
    target_type: LineageType;
    target_id: string;
    target_model_id?: string;
    target_version_id?: string;
    relation_type: LineageRelation;
    metadata?: ModelLineageEntity['metadata'];
    diff?: ModelLineageEntity['diff'];
    created_by?: string;
  }): Promise<ModelLineageEntity> {
    const lineage = this.lineageRepo.create(data);
    return this.lineageRepo.save(lineage);
  }

  async getLineage(
    organizationId: string,
    modelId: string,
    direction: 'upstream' | 'downstream' | 'both' = 'both',
    depth: number = 10
  ): Promise<{
    nodes: Array<{ id: string; type: LineageType; name: string; version?: string }>;
    edges: Array<{ source: string; target: string; relation: LineageRelation }>;
  }> {
    // This is a simplified version - in production you'd use a graph database or recursive CTE
    const lineages = await this.lineageRepo.find({
      where: [
        { organization_id: organizationId, source_model_id: modelId },
        { organization_id: organizationId, target_model_id: modelId },
      ],
    });

    const nodes = new Map();
    const edges = [];

    for (const lineage of lineages) {
      const sourceKey = `${lineage.source_type}:${lineage.source_id}`;
      const targetKey = `${lineage.target_type}:${lineage.target_id}`;

      if (!nodes.has(sourceKey)) {
        nodes.set(sourceKey, { id: sourceKey, type: lineage.source_type, name: lineage.source_id });
      }
      if (!nodes.has(targetKey)) {
        nodes.set(targetKey, { id: targetKey, type: lineage.target_type, name: lineage.target_id });
      }

      edges.push({
        source: sourceKey,
        target: targetKey,
        relation: lineage.relation_type,
      });
    }

    return { nodes: Array.from(nodes.values()), edges };
  }

  // ==================== Private Helpers ====================

  private async checkAlerts(
    organizationId: string,
    modelId: string,
    deploymentId: string | undefined,
    metrics: ModelMetricsEntity[]
  ): Promise<void> {
    for (const metric of metrics) {
      // Check drift alerts
      if (metric.metric_type === MetricType.DRIFT && metric.metadata?.threshold_breached) {
        const rawSev = metric.metadata.alert_severity;
        const driftSeverity: 'low' | 'medium' | 'high' | 'critical' =
          rawSev === 'critical' ? 'critical' : rawSev === 'info' ? 'low' : 'medium';
        this.registryEvents.emitModelDriftDetected({
          modelId,
          versionId: metric.version_id || '',
          deploymentId: metric.deployment_id || '',
          organizationId,
          driftType: metric.metric_name,
          severity: driftSeverity,
          metrics: { [metric.metric_name]: Number(metric.value) },
        });
      }

      // Check performance alerts
      if (metric.metadata?.alert_triggered) {
        this.registryEvents.emitModelPerformanceAlert({
          modelId,
          deploymentId: metric.deployment_id || '',
          organizationId,
          metricName: metric.metric_name,
          currentValue: Number(metric.value),
          threshold: metric.metadata.threshold_value || 0,
          severity: metric.metadata.alert_severity || 'warning',
        });
      }
    }
  }

  // ==================== Scheduled Tasks ====================

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateMetrics(): Promise<void> {
    this.logger.log('Running hourly metrics aggregation');
    // Aggregate raw metrics to minute/hour/day aggregations
    // This would be implemented with raw SQL for performance
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldMetrics(): Promise<void> {
    this.logger.log('Cleaning up old raw metrics');
    // Delete raw metrics older than 7 days, keep aggregated
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await this.metricsRepo
      .createQueryBuilder()
      .delete()
      .where('aggregation = :aggregation', { aggregation: MetricAggregation.RAW })
      .andWhere('timestamp < :cutoff', { cutoff })
      .execute();
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async checkModelHealth(): Promise<void> {
    this.logger.log('Checking model health');
    // Check for stale deployments, drift, performance degradation
  }
}