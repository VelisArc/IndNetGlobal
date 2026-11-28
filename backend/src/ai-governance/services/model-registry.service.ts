import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ModelRegistry,
  ModelVersion,
  ModelDeployment,
  ModelDeploymentMetric,
  ModelDeploymentLog,
  ModelStatus,
  ModelType,
  ModelFramework,
} from '../entities/model-registry.entity';
import { AuditAction } from '../entities/audit-privacy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from './audit.service';

export interface CreateModelDto {
  name: string;
  version: string;
  description?: string;
  modelType: ModelType;
  framework: ModelFramework;
  frameworkVersion?: string;
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  modelArchitecture?: Record<string, any>;
  featureSchema?: Record<string, any>;
  targetSchema?: Record<string, any>;
  metadata?: Record<string, any>;
  parentModelId?: string;
  dataLineage?: Record<string, any>;
  computeRequirements?: Record<string, any>;
  deploymentConfig?: Record<string, any>;
  monitoringConfig?: Record<string, any>;
  explainabilityConfig?: Record<string, any>;
  fairnessConfig?: Record<string, any>;
  privacyConfig?: Record<string, any>;
  securityConfig?: Record<string, any>;
  complianceTags?: string[];
  approvalWorkflow?: Record<string, any>;
}

export interface UpdateModelDto {
  description?: string;
  hyperparameters?: Record<string, any>;
  trainingConfig?: Record<string, any>;
  modelArchitecture?: Record<string, any>;
  featureSchema?: Record<string, any>;
  targetSchema?: Record<string, any>;
  metadata?: Record<string, any>;
  dataLineage?: Record<string, any>;
  computeRequirements?: Record<string, any>;
  deploymentConfig?: Record<string, any>;
  monitoringConfig?: Record<string, any>;
  explainabilityConfig?: Record<string, any>;
  fairnessConfig?: Record<string, any>;
  privacyConfig?: Record<string, any>;
  securityConfig?: Record<string, any>;
  complianceTags?: string[];
  approvalWorkflow?: Record<string, any>;
}

export interface CreateVersionDto {
  version: string;
  changelog?: string;
  artifacts?: Record<string, any>;
  metrics?: Record<string, any>;
}

export interface PromoteVersionDto {
  versionId: string;
  environment: string;
  isProduction?: boolean;
  isStaging?: boolean;
}

export interface DeployModelDto {
  modelVersionId: string;
  environment: string;
  endpointUrl: string;
  endpointConfig?: Record<string, any>;
  infrastructureConfig?: Record<string, any>;
  scalingConfig?: Record<string, any>;
  trafficConfig?: Record<string, any>;
  healthChecks?: Record<string, any>;
  rollbackConfig?: Record<string, any>;
}

@Injectable()
export class ModelRegistryService {
  constructor(
    @InjectRepository(ModelRegistry)
    private modelRepository: Repository<ModelRegistry>,
    @InjectRepository(ModelVersion)
    private versionRepository: Repository<ModelVersion>,
    @InjectRepository(ModelDeployment)
    private deploymentRepository: Repository<ModelDeployment>,
    @InjectRepository(ModelDeploymentMetric)
    private deploymentMetricRepository: Repository<ModelDeploymentMetric>,
    @InjectRepository(ModelDeploymentLog)
    private deploymentLogRepository: Repository<ModelDeploymentLog>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
    private auditService: AuditService,
  ) {}

  async createModel(
    organizationId: string,
    userId: string,
    dto: CreateModelDto,
  ): Promise<ModelRegistry> {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const existingModel = await this.modelRepository.findOne({
      where: { name: dto.name, version: dto.version, organizationId },
    });
    if (existingModel) {
      throw new ConflictException('Model with this name and version already exists');
    }

    if (dto.parentModelId) {
      const parentModel = await this.modelRepository.findOne({
        where: { id: dto.parentModelId, organizationId },
      });
      if (!parentModel) {
        throw new NotFoundException('Parent model not found');
      }
    }

    const model = this.modelRepository.create({
      ...dto,
      organizationId,
      createdById: userId,
      status: ModelStatus.DRAFT,
    });

    const saved = await this.modelRepository.save(model);

    await this.auditService.log({
      organizationId,
      modelId: saved.id,
      userId,
      action: AuditAction.MODEL_CREATED,
      description: `Model ${dto.name} v${dto.version} created`,
      afterState: saved,
      isComplianceRelevant: true,
      complianceFrameworks: dto.complianceTags || [],
    });

    this.eventEmitter.emit('model.created', {
      modelId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters?: {
      status?: ModelStatus;
      modelType?: ModelType;
      framework?: ModelFramework;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ): Promise<{ models: ModelRegistry[]; total: number }> {
    const {
      status,
      modelType,
      framework,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = filters || {};

    const queryBuilder = this.modelRepository
      .createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId });

    if (status) {
      queryBuilder.andWhere('model.status = :status', { status });
    }

    if (modelType) {
      queryBuilder.andWhere('model.modelType = :modelType', { modelType });
    }

    if (framework) {
      queryBuilder.andWhere('model.framework = :framework', { framework });
    }

    if (search) {
      queryBuilder.andWhere(
        '(model.name ILIKE :search OR model.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder
      .orderBy(`model.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [models, total] = await queryBuilder.getManyAndCount();

    return { models, total };
  }

  async findById(organizationId: string, modelId: string): Promise<ModelRegistry> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      relations: ['versions', 'deployments', 'alerts'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    return model;
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    dto: UpdateModelDto,
  ): Promise<ModelRegistry> {
    const model = await this.findById(organizationId, modelId);

    if (model.status === ModelStatus.PRODUCTION) {
      throw new BadRequestException('Cannot update a production model directly. Create a new version instead.');
    }

    const beforeState = { ...model };
    Object.assign(model, dto);
    const saved = await this.modelRepository.save(model);

    await this.auditService.log({
      organizationId,
      modelId,
      userId,
      action: AuditAction.MODEL_UPDATED,
      description: `Model ${model.name} updated`,
      beforeState,
      afterState: saved,
      isComplianceRelevant: true,
    });

    this.eventEmitter.emit('model.updated', {
      modelId,
      organizationId,
      userId,
    });

    return saved;
  }

  async deleteModel(organizationId: string, modelId: string, userId: string): Promise<void> {
    const model = await this.findById(organizationId, modelId);

    if (model.status === ModelStatus.PRODUCTION) {
      throw new BadRequestException('Cannot delete a production model. Deprecate it first.');
    }

    if (model.deployments?.some((d) => d.status === 'active')) {
      throw new BadRequestException('Cannot delete a model with active deployments');
    }

    await this.modelRepository.remove(model);

    await this.auditService.log({
      organizationId,
      modelId,
      userId,
      action: AuditAction.MODEL_DELETED,
      description: `Model ${model.name} deleted`,
      beforeState: model,
      isComplianceRelevant: true,
    });

    this.eventEmitter.emit('model.deleted', {
      modelId,
      organizationId,
      userId,
    });
  }

  async createVersion(
    organizationId: string,
    modelId: string,
    userId: string,
    dto: CreateVersionDto,
  ): Promise<ModelVersion> {
    const model = await this.findById(organizationId, modelId);

    const existingVersion = await this.versionRepository.findOne({
      where: { modelId, version: dto.version },
    });
    if (existingVersion) {
      throw new ConflictException('Version already exists');
    }

    const version = this.versionRepository.create({
      modelId,
      version: dto.version,
      changelog: dto.changelog,
      artifacts: dto.artifacts,
      metrics: dto.metrics,
    });

    const saved = await this.versionRepository.save(version);

    await this.auditService.log({
      organizationId,
      modelId,
      userId,
      action: AuditAction.VERSION_CREATED,
      description: `Version ${dto.version} created for model ${model.name}`,
      afterState: saved,
    });

    this.eventEmitter.emit('model.version_created', {
      modelId,
      versionId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async promoteVersion(
    organizationId: string,
    modelId: string,
    userId: string,
    dto: PromoteVersionDto,
  ): Promise<ModelVersion> {
    const model = await this.findById(organizationId, modelId);
    const version = await this.versionRepository.findOne({
      where: { id: dto.versionId, modelId },
    });

    if (!version) {
      throw new NotFoundException('Version not found');
    }

    if (dto.isProduction) {
      await this.versionRepository.update(
        { modelId, isProduction: true },
        { isProduction: false },
      );
    }

    if (dto.isStaging) {
      await this.versionRepository.update(
        { modelId, isStaging: true },
        { isStaging: false },
      );
    }

    version.isProduction = dto.isProduction ?? false;
    version.isStaging = dto.isStaging ?? false;
    version.promotedById = userId;
    version.promotedAt = new Date();

    const saved = await this.versionRepository.save(version);

    if (dto.isProduction) {
      model.status = ModelStatus.PRODUCTION;
      model.deployedAt = new Date();
      await this.modelRepository.save(model);
    }

    await this.auditService.log({
      organizationId,
      modelId,
      userId,
      action: AuditAction.VERSION_PROMOTED,
      description: `Version ${version.version} promoted to ${dto.environment}`,
      afterState: saved,
    });

    this.eventEmitter.emit('model.version_promoted', {
      modelId,
      versionId: version.id,
      environment: dto.environment,
      organizationId,
      userId,
    });

    return saved;
  }

  async deployModel(
    organizationId: string,
    modelId: string,
    userId: string,
    dto: DeployModelDto,
  ): Promise<ModelDeployment> {
    const model = await this.findById(organizationId, modelId);
    const version = await this.versionRepository.findOne({
      where: { id: dto.modelVersionId, modelId },
    });

    if (!version) {
      throw new NotFoundException('Model version not found');
    }

    const deployment = this.deploymentRepository.create({
      modelId,
      modelVersionId: dto.modelVersionId,
      environment: dto.environment,
      endpointUrl: dto.endpointUrl,
      endpointConfig: dto.endpointConfig,
      infrastructureConfig: dto.infrastructureConfig,
      scalingConfig: dto.scalingConfig,
      trafficConfig: dto.trafficConfig,
      healthChecks: dto.healthChecks,
      rollbackConfig: dto.rollbackConfig,
      status: 'deploying',
      deployedById: userId,
    });

    const saved = await this.deploymentRepository.save(deployment);

    try {
      await this.executeDeployment(saved);
      saved.status = 'active';
      saved.deployedAt = new Date();
      await this.deploymentRepository.save(saved);

      model.status = ModelStatus.PRODUCTION;
      model.deployedAt = new Date();
      await this.modelRepository.save(model);
    } catch (error) {
      saved.status = 'failed';
      await this.deploymentRepository.save(saved);
      throw error;
    }

    await this.auditService.log({
      organizationId,
      modelId,
      deploymentId: saved.id,
      userId,
      action: AuditAction.MODEL_DEPLOYED,
      description: `Model ${model.name} deployed to ${dto.environment}`,
      afterState: saved,
      isComplianceRelevant: true,
    });

    this.eventEmitter.emit('model.deployed', {
      modelId,
      deploymentId: saved.id,
      environment: dto.environment,
      organizationId,
      userId,
    });

    return saved;
  }

  private async executeDeployment(deployment: ModelDeployment): Promise<void> {
    await this.logDeployment(deployment.id, 'info', 'Starting deployment', {
      environment: deployment.environment,
      endpointUrl: deployment.endpointUrl,
    });

    await this.logDeployment(deployment.id, 'info', 'Provisioning infrastructure', {
      infrastructureConfig: deployment.infrastructureConfig,
    });

    await this.logDeployment(deployment.id, 'info', 'Configuring endpoint', {
      endpointConfig: deployment.endpointConfig,
    });

    await this.logDeployment(deployment.id, 'info', 'Running health checks', {
      healthChecks: deployment.healthChecks,
    });

    await this.logDeployment(deployment.id, 'info', 'Deployment completed successfully');
  }

  async logDeployment(
    deploymentId: string,
    level: string,
    message: string,
    context?: Record<string, any>,
  ): Promise<ModelDeploymentLog> {
    const log = this.deploymentLogRepository.create({
      deploymentId,
      level,
      message,
      context,
      timestamp: new Date(),
    });
    return this.deploymentLogRepository.save(log);
  }

  async recordDeploymentMetric(
    deploymentId: string,
    metrics: Record<string, any>,
  ): Promise<ModelDeploymentMetric> {
    const metric = this.deploymentMetricRepository.create({
      deploymentId,
      metrics,
      timestamp: new Date(),
    });
    return this.deploymentMetricRepository.save(metric);
  }

  async getDeploymentMetrics(
    deploymentId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<ModelDeploymentMetric[]> {
    const query = this.deploymentMetricRepository
      .createQueryBuilder('metric')
      .where('metric.deploymentId = :deploymentId', { deploymentId });

    if (startDate) {
      query.andWhere('metric.timestamp >= :startDate', { startDate });
    }
    if (endDate) {
      query.andWhere('metric.timestamp <= :endDate', { endDate });
    }

    return query.orderBy('metric.timestamp', 'ASC').getMany();
  }

  async rollbackDeployment(
    organizationId: string,
    deploymentId: string,
    userId: string,
  ): Promise<ModelDeployment> {
    const deployment = await this.deploymentRepository.findOne({
      where: { id: deploymentId },
      relations: ['model'],
    });

    if (!deployment) {
      throw new NotFoundException('Deployment not found');
    }

    if (deployment.model.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied');
    }

    deployment.status = 'rolling_back';
    await this.deploymentRepository.save(deployment);

    await this.logDeployment(deploymentId, 'info', 'Starting rollback', {
      rollbackConfig: deployment.rollbackConfig,
    });

    deployment.status = 'terminated';
    deployment.terminatedAt = new Date();
    await this.deploymentRepository.save(deployment);

    await this.auditService.log({
      organizationId,
      modelId: deployment.modelId,
      deploymentId,
      userId,
      action: AuditAction.MODEL_ROLLED_BACK,
      description: `Deployment rolled back for model ${deployment.model.name}`,
      isComplianceRelevant: true,
    });

    this.eventEmitter.emit('model.rolled_back', {
      modelId: deployment.modelId,
      deploymentId,
      organizationId,
      userId,
    });

    return deployment;
  }

  async getModelLineage(organizationId: string, modelId: string): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      relations: ['versions', 'deployments', 'parentModel'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    const lineage = {
      model: {
        id: model.id,
        name: model.name,
        version: model.version,
        status: model.status,
        modelType: model.modelType,
        framework: model.framework,
        parentModelId: model.parentModelId,
      },
      versions: model.versions.map((v) => ({
        id: v.id,
        version: v.version,
        isProduction: v.isProduction,
        isStaging: v.isStaging,
        promotedAt: v.promotedAt,
        metrics: v.metrics,
      })),
      deployments: model.deployments.map((d) => ({
        id: d.id,
        environment: d.environment,
        status: d.status,
        endpointUrl: d.endpointUrl,
        deployedAt: d.deployedAt,
        terminatedAt: d.terminatedAt,
      })),
      parent: undefined,
    };

    if (model.parentModelId) {
      const parent = await this.getModelLineage(organizationId, model.parentModelId);
      lineage.parent = parent;
    }

    return lineage;
  }

  async getModelStatistics(organizationId: string): Promise<any> {
    const models = await this.modelRepository.find({
      where: { organizationId },
    });

    const stats = {
      total: models.length,
      byStatus: {} as Record<ModelStatus, number>,
      byType: {} as Record<ModelType, number>,
      byFramework: {} as Record<ModelFramework, number>,
      productionCount: 0,
      stagingCount: 0,
      draftCount: 0,
      totalDeployments: 0,
      activeDeployments: 0,
    };

    for (const model of models) {
      stats.byStatus[model.status] = (stats.byStatus[model.status] || 0) + 1;
      stats.byType[model.modelType] = (stats.byType[model.modelType] || 0) + 1;
      stats.byFramework[model.framework] = (stats.byFramework[model.framework] || 0) + 1;

      if (model.status === ModelStatus.PRODUCTION) stats.productionCount++;
      if (model.status === ModelStatus.STAGING) stats.stagingCount++;
      if (model.status === ModelStatus.DRAFT) stats.draftCount++;
    }

    const deployments = await this.deploymentRepository
      .createQueryBuilder('deployment')
      .innerJoin('deployment.model', 'model')
      .where('model.organizationId = :organizationId', { organizationId })
      .getMany();

    stats.totalDeployments = deployments.length;
    stats.activeDeployments = deployments.filter((d) => d.status === 'active').length;

    return stats;
  }
}
