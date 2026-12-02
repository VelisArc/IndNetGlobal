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
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  MLModel,
  MLModelType,
  MLFramework,
  ModelStatus,
  MLExperiment,
  ExperimentStatus,
  MLRun,
  RunStatus,
  MLModelDeployment,
  DeploymentTarget,
  MLFeatureStore,
  FeatureType,
  MLPipeline,
  PipelineStatus,
  MLPipelineRun,
  TriggerType,
  MLModelMonitoring,
  MLABTest,
  MLModelRegistry,
  MLComputeResource,
  ArtifactType,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';
import { AdvancedAnalyticsPlatformService } from '../advanced-analytics-platform/advanced-analytics-platform.service';

@Injectable()
export class MLOpsPlatformService {
  private readonly logger = new Logger(MLOpsPlatformService.name);
  private activeTrainingJobs = new Map<string, AbortController>();

  constructor(
    @InjectRepository(MLModel)
    private readonly modelRepo: Repository<MLModel>,
    @InjectRepository(MLExperiment)
    private readonly experimentRepo: Repository<MLExperiment>,
    @InjectRepository(MLRun)
    private readonly runRepo: Repository<MLRun>,
    @InjectRepository(MLModelDeployment)
    private readonly deploymentRepo: Repository<MLModelDeployment>,
    @InjectRepository(MLFeatureStore)
    private readonly featureStoreRepo: Repository<MLFeatureStore>,
    @InjectRepository(MLPipeline)
    private readonly pipelineRepo: Repository<MLPipeline>,
    @InjectRepository(MLPipelineRun)
    private readonly pipelineRunRepo: Repository<MLPipelineRun>,
    @InjectRepository(MLModelMonitoring)
    private readonly monitoringRepo: Repository<MLModelMonitoring>,
    @InjectRepository(MLABTest)
    private readonly abTestRepo: Repository<MLABTest>,
    @InjectRepository(MLModelRegistry)
    private readonly registryRepo: Repository<MLModelRegistry>,
    @InjectRepository(MLComputeResource)
    private readonly computeRepo: Repository<MLComputeResource>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
    private readonly analyticsService: AdvancedAnalyticsPlatformService,
  ) {}

  // ==================== MODEL REGISTRY ====================

  async registerModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      version: string;
      description?: string;
      modelType: MLModelType;
      framework: MLFramework;
      frameworkVersion?: string;
      hyperparameters: Record<string, any>;
      trainingConfig?: MLModel['training_config'];
      modelArtifact: MLModel['model_artifact'];
      preprocessingPipeline?: MLModel['preprocessing_pipeline'];
      postprocessingPipeline?: MLModel['postprocessing_pipeline'];
      dataSchema?: MLModel['data_schema'];
      driftConfig?: MLModel['drift_config'];
      abTestConfig?: MLModel['ab_test_config'];
      deploymentConfig?: MLModel['deployment_config'];
      tags?: string[];
      labels?: Record<string, string>;
      parentModelId?: string;
      experimentId?: string;
      runId?: string;
    },
  ): Promise<MLModel> {
    await this.validateOrgAccess(userId, organizationId);

    // Check if model with same name and version exists
    const existing = await this.modelRepo.findOne({
      where: { organization_id: organizationId, name: data.name, version: data.version },
    });
    if (existing) {
      throw new BadRequestException(`Model ${data.name} v${data.version} already exists`);
    }

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      model_type: data.modelType,
      framework: data.framework,
      framework_version: data.frameworkVersion,
      hyperparameters: data.hyperparameters,
      training_config: data.trainingConfig,
      model_artifact: data.modelArtifact,
      preprocessing_pipeline: data.preprocessingPipeline,
      postprocessing_pipeline: data.postprocessingPipeline,
      data_schema: data.dataSchema,
      drift_config: data.driftConfig,
      ab_test_config: data.abTestConfig,
      deployment_config: data.deploymentConfig,
      tags: data.tags || [],
      labels: data.labels || {},
      parent_model_id: data.parentModelId,
      experiment_id: data.experimentId,
      run_id: data.runId,
      is_registered: true,
      registered_at: new Date(),
      registered_by_id: userId,
      created_by_id: userId,
      status: ModelStatus.STAGING,
    });

    const saved = await this.modelRepo.save(model);

    // Register in model registry
    await this.registerModelInRegistry(saved.id, organizationId, userId, 'staging');

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_model_registered',
      resource_type: 'ml_model',
      resource_id: saved.id,
      metadata: { name: data.name, version: data.version, type: data.modelType },
    });

    this.eventEmitter.emit('ml_model.registered', { model: saved, organizationId });
    return saved;
  }

  async getModels(
    organizationId: string,
    filters?: {
      status?: ModelStatus;
      modelType?: MLModelType;
      framework?: MLFramework;
      isRegistered?: boolean;
      search?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ data: MLModel[]; total: number }> {
    const qb = this.modelRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.createdBy', 'creator')
      .leftJoinAndSelect('m.parentModel', 'parent')
      .where('m.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('m.status = :status', { status: filters.status });
    if (filters?.modelType) qb.andWhere('m.model_type = :modelType', { modelType: filters.modelType });
    if (filters?.framework) qb.andWhere('m.framework = :framework', { framework: filters.framework });
    if (filters?.isRegistered !== undefined) qb.andWhere('m.is_registered = :isRegistered', { isRegistered: filters.isRegistered });
    if (filters?.search) {
      qb.andWhere('(m.name ILIKE :search OR m.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    const total = await qb.getCount();
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;

    qb.orderBy('m.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const data = await qb.getMany();

    return { data, total };
  }

  async getModelById(organizationId: string, modelId: string): Promise<MLModel> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organization_id: organizationId },
      relations: ['createdBy', 'parentModel', 'registeredBy', 'deployedBy'],
    });

    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  async updateModelStatus(
    organizationId: string,
    userId: string,
    modelId: string,
    status: ModelStatus,
  ): Promise<MLModel> {
    const model = await this.getModelById(organizationId, modelId);
    const oldStatus = model.status;
    model.status = status;

    if (status === ModelStatus.PRODUCTION) {
      model.deployed_at = new Date();
      model.deployed_by_id = userId;
    }

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_model_status_changed',
      resource_type: 'ml_model',
      resource_id: modelId,
      metadata: { old_status: oldStatus, new_status: status },
    });

    this.eventEmitter.emit('ml_model.status_changed', { model: saved, oldStatus, organizationId });
    return saved;
  }

  async promoteModel(
    organizationId: string,
    userId: string,
    modelId: string,
    targetStage: 'staging' | 'production' | 'archived',
    reason?: string,
  ): Promise<MLModelRegistry> {
    const model = await this.getModelById(organizationId, modelId);

    // Create registry entry or update existing
    let registry = await this.registryRepo.findOne({
      where: { model_id: modelId, organization_id: organizationId },
    });

    if (!registry) {
      registry = this.registryRepo.create({
        organization_id: organizationId,
        model_id: modelId,
        stage: targetStage,
        entered_stage_at: new Date(),
        entered_by_id: userId,
      });
    } else {
      registry.transition_request = {
        from_stage: registry.stage,
        to_stage: targetStage,
        requested_by: userId,
        requested_at: new Date().toISOString(),
        reason,
      };
      registry.stage = targetStage;
      registry.entered_stage_at = new Date();
      registry.entered_by_id = userId;
    }

    const saved = await this.registryRepo.save(registry);

    // Update model status
    if (targetStage === 'production') {
      model.status = ModelStatus.PRODUCTION;
      model.deployed_at = new Date();
      model.deployed_by_id = userId;
    } else if (targetStage === 'archived') {
      model.status = ModelStatus.ARCHIVED;
    } else {
      model.status = ModelStatus.STAGING;
    }
    await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_model_promoted',
      resource_type: 'ml_model',
      resource_id: modelId,
      metadata: { target_stage: targetStage, reason },
    });

    return saved;
  }

  private async registerModelInRegistry(
    modelId: string,
    organizationId: string,
    userId: string,
    stage: 'staging' | 'production' | 'archived' = 'staging',
  ): Promise<void> {
    const registry = this.registryRepo.create({
      organization_id: organizationId,
      model_id: modelId,
      stage,
      entered_stage_at: new Date(),
      entered_by_id: userId,
    });
    await this.registryRepo.save(registry);
  }

  // ==================== EXPERIMENTS ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      tags?: string;
      config?: MLExperiment['config'];
      searchSpace?: MLExperiment['search_space'];
    },
  ): Promise<MLExperiment> {
    await this.validateOrgAccess(userId, organizationId);

    const experiment = this.experimentRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      tags: data.tags,
      config: data.config,
      search_space: data.searchSpace,
      created_by_id: userId,
      status: ExperimentStatus.RUNNING,
      started_at: new Date(),
    });

    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_experiment_created',
      resource_type: 'ml_experiment',
      resource_id: saved.id,
      metadata: { name: data.name },
    });

    return saved;
  }

  async getExperiments(
    organizationId: string,
    filters?: { status?: ExperimentStatus; search?: string },
  ): Promise<MLExperiment[]> {
    const qb = this.experimentRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.createdBy', 'creator')
      .where('e.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('e.status = :status', { status: filters.status });
    if (filters?.search) {
      qb.andWhere('(e.name ILIKE :search OR e.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    return qb.orderBy('e.created_at', 'DESC').getMany();
  }

  async createRun(
    organizationId: string,
    userId: string,
    data: {
      experimentId?: string;
      modelId?: string;
      name: string;
      description?: string;
      parameters: Record<string, any>;
      tags?: Record<string, string>;
      gitInfo?: MLRun['git_info'];
      environment?: MLRun['environment'];
    },
  ): Promise<MLRun> {
    await this.validateOrgAccess(userId, organizationId);

    const run = this.runRepo.create({
      organization_id: organizationId,
      experiment_id: data.experimentId,
      model_id: data.modelId,
      name: data.name,
      description: data.description,
      parameters: data.parameters,
      tags: data.tags,
      git_info: data.gitInfo,
      environment: data.environment,
      status: RunStatus.STARTING,
      created_by_id: userId,
      started_at: new Date(),
    });

    const saved = await this.runRepo.save(run);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_run_created',
      resource_type: 'ml_run',
      resource_id: saved.id,
      metadata: { experiment_id: data.experimentId, model_id: data.modelId },
    });

    return saved;
  }

  async updateRunMetrics(
    organizationId: string,
    runId: string,
    metrics: Record<string, number>,
  ): Promise<MLRun> {
    const run = await this.runRepo.findOne({ where: { id: runId, organization_id: organizationId } });
    if (!run) throw new NotFoundException('Run not found');

    run.metrics = { ...run.metrics, ...metrics };
    return this.runRepo.save(run);
  }

  async completeRun(
    organizationId: string,
    runId: string,
    data: {
      status: 'completed' | 'failed';
      metrics?: Record<string, number>;
      artifacts?: MLRun['artifacts'];
      systemMetrics?: MLRun['system_metrics'];
      errorMessage?: string;
      errorDetails?: Record<string, any>;
    },
  ): Promise<MLRun> {
    const run = await this.runRepo.findOne({ where: { id: runId, organization_id: organizationId } });
    if (!run) throw new NotFoundException('Run not found');

    run.status = data.status === 'completed' ? RunStatus.COMPLETED : RunStatus.FAILED;
    run.completed_at = new Date();
    run.duration_seconds = Math.floor((run.completed_at.getTime() - run.started_at!.getTime()) / 1000);

    if (data.metrics) run.metrics = { ...run.metrics, ...data.metrics };
    if (data.artifacts) run.artifacts = data.artifacts;
    if (data.systemMetrics) run.system_metrics = data.systemMetrics;
    if (data.errorMessage) run.error_message = data.errorMessage;
    if (data.errorDetails) run.error_details = data.errorDetails;

    const saved = await this.runRepo.save(run);

    // Update experiment best run if applicable
    if (run.experiment_id && data.status === 'completed' && run.metrics) {
      await this.updateExperimentBestRun(run.experiment_id, run);
    }

    return saved;
  }

  private async updateExperimentBestRun(experimentId: string, run: MLRun): Promise<void> {
    const experiment = await this.experimentRepo.findOneByOrFail({ id: experimentId });
    const optimizationMetric = experiment.config?.optimization_metric;
    const direction = experiment.config?.optimization_direction || 'maximize';

    if (!optimizationMetric || !run.metrics?.[optimizationMetric]) return;

    const currentValue = run.metrics[optimizationMetric];
    const bestValue = experiment.best_run?.metrics?.[optimizationMetric];

    const isBetter = direction === 'maximize'
      ? (bestValue === undefined || currentValue > bestValue)
      : (bestValue === undefined || currentValue < bestValue);

    if (isBetter) {
      experiment.best_run = {
        run_id: run.id,
        metrics: run.metrics,
        parameters: run.parameters,
      };
      await this.experimentRepo.save(experiment);
    }
  }

  async completeExperiment(
    organizationId: string,
    experimentId: string,
    status: 'completed' | 'failed' | 'stopped',
  ): Promise<MLExperiment> {
    const experiment = await this.experimentRepo.findOne({
      where: { id: experimentId, organization_id: organizationId },
    });
    if (!experiment) throw new NotFoundException('Experiment not found');

    experiment.status = status as ExperimentStatus;
    experiment.completed_at = new Date();
    return this.experimentRepo.save(experiment);
  }

  // ==================== MODEL DEPLOYMENT ====================

  async createDeployment(
    organizationId: string,
    userId: string,
    data: {
      modelId: string;
      name: string;
      description?: string;
      target: DeploymentTarget;
      config: MLModelDeployment['config'];
      rollbackConfig?: MLModelDeployment['rollback_config'];
    },
  ): Promise<MLModelDeployment> {
    await this.validateOrgAccess(userId, organizationId);

    const model = await this.getModelById(organizationId, data.modelId);

    const deployment = this.deploymentRepo.create({
      organization_id: organizationId,
      model_id: data.modelId,
      name: data.name,
      description: data.description,
      target: data.target,
      config: data.config,
      rollback_config: data.rollbackConfig,
      status: 'pending',
      created_by_id: userId,
    });

    const saved = await this.deploymentRepo.save(deployment);

    // Simulate deployment
    this.simulateDeployment(saved.id, model).catch((err) => {
      this.logger.error(`Deployment failed: ${err.message}`);
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_deployment_created',
      resource_type: 'ml_deployment',
      resource_id: saved.id,
      metadata: { model_id: data.modelId, target: data.target },
    });

    return saved;
  }

  private async simulateDeployment(deploymentId: string, model: MLModel): Promise<void> {
    const deployment = await this.deploymentRepo.findOneByOrFail({ id: deploymentId });

    deployment.status = 'deploying';
    await this.deploymentRepo.save(deployment);

    // Simulate deployment time
    await new Promise((resolve) => setTimeout(resolve, 5000));

    deployment.status = 'running';
    deployment.deployed_at = new Date();
    deployment.endpoint = {
      url: `https://ml-${deploymentId}.indnet.dev/predict`,
      api_key: `ml_${crypto.randomBytes(16).toString('hex')}`,
      health_check_url: `https://ml-${deploymentId}.indnet.dev/health`,
      metrics_url: `https://ml-${deploymentId}.indnet.dev/metrics`,
    };
    deployment.health_status = {
      status: 'healthy',
      last_check: new Date().toISOString(),
      checks: [
        { name: 'readiness', status: 'pass', latency_ms: 50 },
        { name: 'liveness', status: 'pass', latency_ms: 30 },
        { name: 'model_load', status: 'pass', latency_ms: 100 },
      ],
      uptime_percentage: 100,
    };

    await this.deploymentRepo.save(deployment);
  }

  async getDeployments(
    organizationId: string,
    filters?: { modelId?: string; status?: string; target?: DeploymentTarget },
  ): Promise<MLModelDeployment[]> {
    const qb = this.deploymentRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.model', 'm')
      .leftJoinAndSelect('d.createdBy', 'creator')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (filters?.modelId) qb.andWhere('d.model_id = :modelId', { modelId: filters.modelId });
    if (filters?.status) qb.andWhere('d.status = :status', { status: filters.status });
    if (filters?.target) qb.andWhere('d.target = :target', { target: filters.target });

    return qb.orderBy('d.created_at', 'DESC').getMany();
  }

  async getDeploymentById(organizationId: string, deploymentId: string): Promise<MLModelDeployment> {
    const deployment = await this.deploymentRepo.findOne({
      where: { id: deploymentId, organization_id: organizationId },
      relations: ['model', 'createdBy', 'deployedBy'],
    });
    if (!deployment) throw new NotFoundException('Deployment not found');
    return deployment;
  }

  async stopDeployment(
    organizationId: string,
    userId: string,
    deploymentId: string,
  ): Promise<MLModelDeployment> {
    const deployment = await this.getDeploymentById(organizationId, deploymentId);

    deployment.status = 'stopped';
    deployment.stopped_at = new Date();
    deployment.stopped_by_id = userId;

    return this.deploymentRepo.save(deployment);
  }

  async rollbackDeployment(
    organizationId: string,
    userId: string,
    deploymentId: string,
    targetDeploymentId?: string,
  ): Promise<MLModelDeployment> {
    const deployment = await this.getDeploymentById(organizationId, deploymentId);

    deployment.status = 'rolling_back';
    await this.deploymentRepo.save(deployment);

    // Simulate rollback
    await new Promise((resolve) => setTimeout(resolve, 3000));

    deployment.status = 'running';
    deployment.rollback_config = {
      ...deployment.rollback_config,
      enabled: true,
      target_deployment_id: targetDeploymentId,
    };

    const saved = await this.deploymentRepo.save(deployment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_deployment_rolled_back',
      resource_type: 'ml_deployment',
      resource_id: deploymentId,
      metadata: { target_deployment_id: targetDeploymentId },
    });

    return saved;
  }

  // ==================== FEATURE STORE ====================

  async createFeatureStore(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      version: string;
      description?: string;
      entityType: string;
      features: MLFeatureStore['features'];
      featureGroups?: MLFeatureStore['feature_groups'];
      storageConfig: MLFeatureStore['storage_config'];
      registryConfig?: MLFeatureStore['registry_config'];
    },
  ): Promise<MLFeatureStore> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.featureStoreRepo.findOne({
      where: { organization_id: organizationId, name: data.name, version: data.version },
    });
    if (existing) throw new BadRequestException('Feature store with this name and version already exists');

    const featureStore = this.featureStoreRepo.create({
      organization_id: organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      entity_type: data.entityType,
      features: data.features,
      feature_groups: data.featureGroups,
      storage_config: data.storageConfig,
      registry_config: data.registryConfig,
      created_by_id: userId,
    });

    const saved = await this.featureStoreRepo.save(featureStore);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_feature_store_created',
      resource_type: 'ml_feature_store',
      resource_id: saved.id,
      metadata: { name: data.name, version: data.version, entity_type: data.entityType },
    });

    return saved;
  }

  async getFeatureStores(
    organizationId: string,
    filters?: { entityType?: string; isActive?: boolean },
  ): Promise<MLFeatureStore[]> {
    const qb = this.featureStoreRepo
      .createQueryBuilder('fs')
      .leftJoinAndSelect('fs.createdBy', 'creator')
      .where('fs.organization_id = :orgId', { orgId: organizationId });

    if (filters?.entityType) qb.andWhere('fs.entity_type = :entityType', { entityType: filters.entityType });
    if (filters?.isActive !== undefined) qb.andWhere('fs.is_active = :isActive', { is_active: filters.isActive });

    return qb.orderBy('fs.created_at', 'DESC').getMany();
  }

  async materializeFeatures(
    organizationId: string,
    featureStoreId: string,
    featureNames?: string[],
  ): Promise<void> {
    const featureStore = await this.featureStoreRepo.findOne({
      where: { id: featureStoreId, organization_id: organizationId },
    });
    if (!featureStore) throw new NotFoundException('Feature store not found');

    // Simulate feature materialization
    this.logger.log(`Materializing features for ${featureStore.name} v${featureStore.version}`);
    await new Promise((resolve) => setTimeout(resolve, 10000));

    featureStore.last_materialized_at = new Date();
    await this.featureStoreRepo.save(featureStore);
  }

  async getOnlineFeatures(
    organizationId: string,
    featureStoreId: string,
    entityIds: string[],
    featureNames?: string[],
  ): Promise<Record<string, any>> {
    const featureStore = await this.featureStoreRepo.findOne({
      where: { id: featureStoreId, organization_id: organizationId },
    });
    if (!featureStore) throw new NotFoundException('Feature store not found');

    // Simulate online feature retrieval
    const result: Record<string, any> = {};
    for (const entityId of entityIds) {
      result[entityId] = {};
      const features = featureStore.features.filter((f) => !featureNames || featureNames.includes(f.name));
      for (const feature of features) {
        // Generate mock feature value based on type
        result[entityId][feature.name] = this.generateMockFeatureValue(feature.type);
      }
    }
    return result;
  }

  private generateMockFeatureValue(type: FeatureType): any {
    switch (type) {
      case FeatureType.NUMERICAL:
        return Math.random() * 100;
      case FeatureType.CATEGORICAL:
        return ['A', 'B', 'C'][Math.floor(Math.random() * 3)];
      case FeatureType.TEXT:
        return 'sample text';
      case FeatureType.BOOLEAN:
        return Math.random() > 0.5;
      case FeatureType.TIMESTAMP:
        return new Date().toISOString();
      case FeatureType.EMBEDDING:
        return Array(128).fill(0).map(() => Math.random());
      case FeatureType.ARRAY:
        return [1, 2, 3];
      default:
        return null;
    }
  }

  // ==================== PIPELINES ====================

  async createPipeline(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      definition: MLPipeline['definition'];
      defaultParameters?: Record<string, any>;
      notifications?: MLPipeline['notifications'];
    },
  ): Promise<MLPipeline> {
    await this.validateOrgAccess(userId, organizationId);

    const pipeline = this.pipelineRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      definition: data.definition,
      default_parameters: data.defaultParameters,
      notifications: data.notifications,
      status: PipelineStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.pipelineRepo.save(pipeline);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_pipeline_created',
      resource_type: 'ml_pipeline',
      resource_id: saved.id,
      metadata: { name: data.name },
    });

    return saved;
  }

  async runPipeline(
    organizationId: string,
    userId: string,
    pipelineId: string,
    data: {
      name?: string;
      parameters?: Record<string, any>;
      triggerType?: TriggerType;
      triggerData?: Record<string, any>;
    },
  ): Promise<MLPipelineRun> {
    const pipeline = await this.pipelineRepo.findOne({
      where: { id: pipelineId, organization_id: organizationId },
    });
    if (!pipeline) throw new NotFoundException('Pipeline not found');

    const run = this.pipelineRunRepo.create({
      organization_id: organizationId,
      pipeline_id: pipelineId,
      name: data.name || `${pipeline.name} - ${new Date().toISOString()}`,
      trigger_type: data.triggerType || TriggerType.MANUAL,
      trigger_data: data.triggerData,
      parameters: { ...pipeline.default_parameters, ...data.parameters },
      node_statuses: pipeline.definition.nodes.map((n) => ({
        node_id: n.id,
        status: 'pending' as const,
      })),
      status: 'pending',
      created_by_id: userId,
    });

    const saved = await this.pipelineRunRepo.save(run);

    // Execute pipeline asynchronously
    this.executePipeline(saved.id, pipeline).catch((err) => {
      this.logger.error(`Pipeline execution failed: ${err.message}`);
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_pipeline_run_started',
      resource_type: 'ml_pipeline_run',
      resource_id: saved.id,
      metadata: { pipeline_id: pipelineId, trigger_type: data.triggerType },
    });

    return saved;
  }

  private async executePipeline(runId: string, pipeline: MLPipeline): Promise<void> {
    const run = await this.pipelineRunRepo.findOneByOrFail({ id: runId });

    run.status = 'running';
    run.started_at = new Date();
    await this.pipelineRunRepo.save(run);

    const nodeStatuses = run.node_statuses || [];
    const definition = pipeline.definition as any;
    const nodes = definition.nodes || [];

    // Simple topological execution (in production, would use proper DAG execution)
    for (const node of nodes) {
      const nodeStatus = nodeStatuses.find((ns: any) => ns.node_id === node.id);
      if (!nodeStatus) continue;

      nodeStatus.status = 'running';
      nodeStatus.started_at = new Date().toISOString();
      await this.pipelineRunRepo.save(run);

      try {
        // Simulate node execution
        await new Promise((resolve) => setTimeout(resolve, 2000));

        nodeStatus.status = 'completed';
        nodeStatus.completed_at = new Date().toISOString();
        nodeStatus.duration_seconds = 2;
        nodeStatus.output_artifacts = [{
          type: ArtifactType.MODEL,
          name: `${node.name}_output`,
          path: `/artifacts/${runId}/${node.id}/output.pkl`,
          size_bytes: 1024 * 1024,
        }];
      } catch (error) {
        nodeStatus.status = 'failed';
        nodeStatus.error = error.message;
        nodeStatus.completed_at = new Date().toISOString();
      }

      await this.pipelineRunRepo.save(run);
    }

    const failedNodes = nodeStatuses.filter((ns: any) => ns.status === 'failed');
    run.status = failedNodes.length === 0 ? 'completed' : 'partial';
    run.completed_at = new Date();
    run.duration_seconds = Math.floor((run.completed_at.getTime() - run.started_at!.getTime()) / 1000);
    await this.pipelineRunRepo.save(run);

    // Update pipeline last run
    pipeline.last_run_at = new Date();
    pipeline.last_run_id = runId;
    if (pipeline.definition.schedule?.enabled) {
      // Calculate next run
      pipeline.next_run_at = new Date(Date.now() + 24 * 60 * 60 * 1000); // Simplified
    }
    await this.pipelineRepo.save(pipeline);
  }

  async getPipelines(
    organizationId: string,
    filters?: { status?: PipelineStatus; search?: string },
  ): Promise<MLPipeline[]> {
    const qb = this.pipelineRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.createdBy', 'creator')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters?.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    return qb.orderBy('p.created_at', 'DESC').getMany();
  }

  async getPipelineRuns(
    organizationId: string,
    pipelineId: string,
    filters?: { status?: string; triggerType?: TriggerType },
  ): Promise<MLPipelineRun[]> {
    const qb = this.pipelineRunRepo
      .createQueryBuilder('pr')
      .leftJoinAndSelect('pr.createdBy', 'creator')
      .where('pr.organization_id = :orgId', { orgId: organizationId })
      .andWhere('pr.pipeline_id = :pipelineId', { pipelineId });

    if (filters?.status) qb.andWhere('pr.status = :status', { status: filters.status });
    if (filters?.triggerType) qb.andWhere('pr.trigger_type = :triggerType', { triggerType: filters.triggerType });

    return qb.orderBy('pr.created_at', 'DESC').getMany();
  }

  // ==================== MODEL MONITORING ====================

  async recordMonitoringMetrics(
    organizationId: string,
    data: {
      modelId: string;
      deploymentId?: string;
      timestamp: Date;
      predictions: MLModelMonitoring['predictions'];
      dataDrift?: MLModelMonitoring['data_drift'];
      conceptDrift?: MLModelMonitoring['concept_drift'];
      performance?: MLModelMonitoring['performance'];
      featureStats?: MLModelMonitoring['feature_stats'];
      predictionDistribution?: MLModelMonitoring['prediction_distribution'];
    },
  ): Promise<MLModelMonitoring> {
    const monitoring = this.monitoringRepo.create({
      organization_id: organizationId,
      model_id: data.modelId,
      deployment_id: data.deploymentId,
      timestamp: data.timestamp,
      predictions: data.predictions,
      data_drift: data.dataDrift,
      concept_drift: data.conceptDrift,
      performance: data.performance,
      feature_stats: data.featureStats,
      prediction_distribution: data.predictionDistribution,
      alerts: this.generateAlerts(data),
    });

    return this.monitoringRepo.save(monitoring);
  }

  private generateAlerts(data: any): MLModelMonitoring['alerts'] {
    const alerts: MLModelMonitoring['alerts'] = [];

    // Check error rate
    if (data.predictions?.error_rate > 0.05) {
      alerts.push({
        type: 'error_rate_spike',
        severity: data.predictions.error_rate > 0.1 ? 'critical' : 'warning',
        message: `Error rate ${(data.predictions.error_rate * 100).toFixed(2)}% exceeds threshold`,
        metric: 'error_rate',
        value: data.predictions.error_rate,
        threshold: 0.05,
      });
    }

    // Check latency
    if (data.predictions?.latency_p99_ms > 5000) {
      alerts.push({
        type: 'latency_spike',
        severity: 'warning',
        message: `P99 latency ${data.predictions.latency_p99_ms}ms exceeds threshold`,
        metric: 'latency_p99_ms',
        value: data.predictions.latency_p99_ms,
        threshold: 5000,
      });
    }

    // Check data drift
    if (data.dataDrift?.drift_detected) {
      alerts.push({
        type: 'data_drift',
        severity: data.dataDrift.overall_psi > 0.2 ? 'critical' : 'warning',
        message: `Data drift detected (PSI: ${data.dataDrift.overall_psi.toFixed(3)})`,
        metric: 'psi',
        value: data.dataDrift.overall_psi,
        threshold: 0.1,
      });
    }

    return alerts;
  }

  async getMonitoringMetrics(
    organizationId: string,
    modelId: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<MLModelMonitoring[]> {
    return this.monitoringRepo.find({
      where: {
        organization_id: organizationId,
        model_id: modelId,
        timestamp: Between(fromDate, toDate),
      },
      order: { timestamp: 'ASC' },
    });
  }

  // ==================== A/B TESTING ====================

  async createABTest(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      modelAId: string;
      modelBId: string;
      config: MLABTest['config'];
    },
  ): Promise<MLABTest> {
    await this.validateOrgAccess(userId, organizationId);

    const modelA = await this.getModelById(organizationId, data.modelAId);
    const modelB = await this.getModelById(organizationId, data.modelBId);

    if (modelA.status !== ModelStatus.PRODUCTION || modelB.status !== ModelStatus.PRODUCTION) {
      throw new BadRequestException('Both models must be in production status');
    }

    const abTest = this.abTestRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      model_a_id: data.modelAId,
      model_b_id: data.modelBId,
      config: data.config,
      status: 'draft',
      created_by_id: userId,
    });

    const saved = await this.abTestRepo.save(abTest);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ml_ab_test_created',
      resource_type: 'ml_ab_test',
      resource_id: saved.id,
      metadata: { model_a: data.modelAId, model_b: data.modelBId },
    });

    return saved;
  }

  async startABTest(organizationId: string, abTestId: string, userId: string): Promise<MLABTest> {
    const abTest = await this.abTestRepo.findOne({
      where: { id: abTestId, organization_id: organizationId },
    });
    if (!abTest) throw new NotFoundException('A/B test not found');

    abTest.status = 'running';
    abTest.started_at = new Date();
    return this.abTestRepo.save(abTest);
  }

  async completeABTest(
    organizationId: string,
    abTestId: string,
    results: MLABTest['results'],
  ): Promise<MLABTest> {
    const abTest = await this.abTestRepo.findOne({
      where: { id: abTestId, organization_id: organizationId },
    });
    if (!abTest) throw new NotFoundException('A/B test not found');

    abTest.status = 'completed';
    abTest.completed_at = new Date();
    abTest.results = results;
    return this.abTestRepo.save(abTest);
  }

  async getABTests(
    organizationId: string,
    filters?: { status?: string; modelAId?: string; modelBId?: string },
  ): Promise<MLABTest[]> {
    const qb = this.abTestRepo
      .createQueryBuilder('ab')
      .leftJoinAndSelect('ab.modelA', 'ma')
      .leftJoinAndSelect('ab.modelB', 'mb')
      .leftJoinAndSelect('ab.createdBy', 'creator')
      .where('ab.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('ab.status = :status', { status: filters.status });
    if (filters?.modelAId) qb.andWhere('ab.model_a_id = :modelAId', { modelAId: filters.modelAId });
    if (filters?.modelBId) qb.andWhere('ab.model_b_id = :modelBId', { modelBId: filters.modelBId });

    return qb.orderBy('ab.created_at', 'DESC').getMany();
  }

  // ==================== COMPUTE RESOURCES ====================

  async registerComputeResource(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: MLComputeResource['type'];
      config: MLComputeResource['config'];
      quotas?: MLComputeResource['quotas'];
    },
  ): Promise<MLComputeResource> {
    await this.validateOrgAccess(userId, organizationId);

    const resource = this.computeRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      config: data.config,
      quotas: data.quotas,
      status: 'available',
      created_by_id: userId,
    });

    return this.computeRepo.save(resource);
  }

  async getComputeResources(organizationId: string): Promise<MLComputeResource[]> {
    return this.computeRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async updateComputeResourceUsage(
    organizationId: string,
    resourceId: string,
    usage: MLComputeResource['current_usage'],
  ): Promise<void> {
    await this.computeRepo.update(
      { id: resourceId, organization_id: organizationId },
      { current_usage: usage },
    );
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkModelDrift(): Promise<void> {
    const models = await this.modelRepo.find({
      where: { status: ModelStatus.PRODUCTION },
      relations: ['drift_config'],
    });

    for (const model of models) {
      if (model.drift_config?.enabled && model.drift_config.reference_dataset_id) {
        // Check drift - simplified
        this.logger.log(`Checking drift for model ${model.name} v${model.version}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateDeploymentHealth(): Promise<void> {
    const deployments = await this.deploymentRepo.find({
      where: { status: 'running' },
    });

    for (const deployment of deployments) {
      // Simulate health check
      deployment.last_health_check = new Date();
      deployment.health_status = {
        status: 'healthy',
        last_check: new Date().toISOString(),
        checks: [
          { name: 'readiness', status: 'pass', latency_ms: Math.floor(Math.random() * 100) + 50 },
          { name: 'liveness', status: 'pass', latency_ms: Math.floor(Math.random() * 50) + 30 },
        ],
        uptime_percentage: 99.9,
      };
      await this.deploymentRepo.save(deployment);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldRuns(): Promise<void> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await this.runRepo
      .createQueryBuilder()
      .delete()
      .where('created_at < :date', { date: thirtyDaysAgo })
      .andWhere('status IN (:...statuses)', { statuses: [RunStatus.COMPLETED, RunStatus.FAILED] })
      .execute();
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
