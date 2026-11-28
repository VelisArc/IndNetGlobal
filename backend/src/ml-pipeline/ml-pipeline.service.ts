import { Injectable, Logger, OnModuleInit, NotFoundException } from '@nestjs/common';
import { randomUUID, createHash } from 'crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Experiment, ExperimentStatus, ExperimentType } from './entities/experiment.entity';
import { ExperimentRun, RunStatus, RunType } from './entities/experiment-run.entity';
import { Model, ModelStatus, ModelType, ModelFramework } from './entities/model.entity';
import { ModelVersion, VersionStatus, PromotionStrategy } from './entities/model-version.entity';
import { Deployment, DeploymentStatus, DeploymentStrategy, DeploymentTarget } from './entities/deployment.entity';
import { FeatureSet, FeatureSetStatus, FeatureType, FeatureSource } from './entities/feature-set.entity';
import { Pipeline, PipelineStatus, PipelineType, PipelineTrigger } from './entities/pipeline.entity';
import { PipelineRun, PipelineRunStatus, PipelineRunTrigger } from './entities/pipeline-run.entity';
import { ModelMonitor, MonitorStatus, AlertSeverity } from './entities/model-monitor.entity';
import { FeatureStoreService } from './feature-store.service';
import { PipelineOrchestratorService } from './pipeline-orchestrator.service';
import { ModelMonitoringService } from './model-monitoring.service';
import { MlflowIntegrationService } from './mlflow-integration.service';
import { KubeflowIntegrationService } from './kubeflow-integration.service';
import { AutoMLService } from '../ai-ml/services/automl/automl.service';
import { ModelVersioningService } from './model-versioning.service';

@Injectable()
export class MlPipelineService implements OnModuleInit {
  private readonly logger = new Logger(MlPipelineService.name);

  constructor(
    @InjectRepository(Experiment)
    private readonly experimentRepository: Repository<Experiment>,
    @InjectRepository(ExperimentRun)
    private readonly experimentRunRepository: Repository<ExperimentRun>,
    @InjectRepository(Model)
    private readonly modelRepository: Repository<Model>,
    @InjectRepository(ModelVersion)
    private readonly modelVersionRepository: Repository<ModelVersion>,
    @InjectRepository(Deployment)
    private readonly deploymentRepository: Repository<Deployment>,
    @InjectRepository(FeatureSet)
    private readonly featureSetRepository: Repository<FeatureSet>,
    @InjectRepository(Pipeline)
    private readonly pipelineRepository: Repository<Pipeline>,
    @InjectRepository(PipelineRun)
    private readonly pipelineRunRepository: Repository<PipelineRun>,
    private readonly featureStore: FeatureStoreService,
    private readonly pipelineOrchestrator: PipelineOrchestratorService,
    private readonly modelMonitoring: ModelMonitoringService,
    private readonly mlflow: MlflowIntegrationService,
    private readonly kubeflow: KubeflowIntegrationService,
    private readonly automl: AutoMLService,
    private readonly versioning: ModelVersioningService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.initializeIntegrations();
    this.logger.log('ML Pipeline Service initialized');
  }

  private async initializeIntegrations() {
    try {
      await this.mlflow.connect();
      await this.kubeflow.connect();
      this.logger.log('ML integrations initialized');
    } catch (error) {
      this.logger.warn(`ML integration initialization warning: ${error.message}`);
    }
  }

  // ============ EXPERIMENTS ============

  async createExperiment(data: {
    organizationId: string;
    name: string;
    description?: string;
    type?: ExperimentType;
    config?: any;
    tags?: string[];
    createdBy: string;
    projectId?: string;
  }): Promise<Experiment> {
    const experiment = this.experimentRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      name: data.name,
      description: data.description,
      type: data.type || ExperimentType.TRAINING,
      config: data.config,
      tags: data.tags,
      createdBy: data.createdBy,
      projectId: data.projectId,
      status: ExperimentStatus.ACTIVE,
    });

    const saved = await this.experimentRepository.save(experiment);

    // Sync with MLflow
    if (this.mlflow.isConnected()) await this.mlflow.createExperiment(saved);

    this.eventEmitter.emit('ml.experiment.created', { experimentId: saved.id });
    return saved;
  }

  async getExperiment(id: string, organizationId?: string): Promise<Experiment | null> {
    return this.experimentRepository.findOne({ where: { id, ...(organizationId ? { organizationId } : {}) } });
  }

  async listExperiments(organizationId: string, filters?: {
    status?: ExperimentStatus;
    type?: ExperimentType;
    projectId?: string;
    createdBy?: string;
    limit?: number;
    offset?: number;
  }): Promise<Experiment[]> {
    const query = this.experimentRepository.createQueryBuilder('e')
      .where('e.organizationId = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('e.status = :status', { status: filters.status });
    if (filters?.type) query.andWhere('e.type = :type', { type: filters.type });
    if (filters?.projectId) query.andWhere('e.projectId = :projectId', { projectId: filters.projectId });
    if (filters?.createdBy) query.andWhere('e.createdBy = :createdBy', { createdBy: filters.createdBy });

    query.orderBy('e.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async startExperimentRun(data: {
    experimentId: string;
    name: string;
    parameters: Record<string, any>;
    runType?: RunType;
    triggeredBy: string;
    organizationId?: string;
  }): Promise<ExperimentRun> {
    const experiment = await this.getExperiment(data.experimentId, data.organizationId);
    if (!experiment) throw new Error('Experiment not found');

    const run = this.experimentRunRepository.create({
      id: randomUUID(),
      experimentId: data.experimentId,
      organizationId: experiment.organizationId,
      runId: randomUUID(),
      name: data.name,
      type: data.runType || RunType.TRAINING,
      status: RunStatus.PENDING,
      parameters: data.parameters,
      triggeredBy: data.triggeredBy,
      startedAt: new Date(),
    });

    const saved = await this.experimentRunRepository.save(run);

    // Execute on Kubeflow
    if (this.kubeflow.isConnected()) await this.kubeflow.submitExperimentRun(saved);

    // Track in MLflow
    if (this.mlflow.isConnected()) {
      const mlflowRunId = await this.mlflow.startRun(saved);
      saved.tags = { ...(saved.tags ?? {}), mlflow_run_id: mlflowRunId };
      await this.experimentRunRepository.save(saved);
    }

    this.eventEmitter.emit('ml.run.started', { runId: saved.id });
    return saved;
  }

  async completeExperimentRun(runId: string, result: {
    status: RunStatus;
    metrics?: Record<string, number>;
    artifacts?: any[];
    model?: any;
    error?: string;
  }, organizationId?: string): Promise<ExperimentRun> {
    const run = await this.experimentRunRepository.findOne({ where: { id: runId, ...(organizationId ? { organizationId } : {}) } });
    if (!run) throw new NotFoundException('Run not found');

    run.status = result.status;
    if (result.metrics) run.metrics = result.metrics;
    if (result.artifacts) run.artifacts = result.artifacts;
    if (result.model) run.model = result.model;
    if (result.error) run.error = result.error;
    run.endedAt = new Date();
    run.durationMs = (run.endedAt.getTime() - (run.startedAt ?? run.createdAt).getTime()).toString();

    const saved = await this.experimentRunRepository.save(run);

    // Update MLflow
    if (this.mlflow.isConnected() && (run.tags?.mlflow_run_id || run.runId)) {
      await this.mlflow.endRun(run, result);
    }

    // If model created, register it
    if (result.model && result.status === RunStatus.COMPLETED) {
      const experiment = await this.experimentRepository.findOne({ where: { id: run.experimentId, organizationId: run.organizationId } });
      if (!experiment) throw new NotFoundException('Experiment not found');
      const modelInfo = result.model as Record<string, any>;
      const supportedFrameworks = Object.values(ModelFramework) as string[];
      const framework = supportedFrameworks.includes(modelInfo.framework)
        ? modelInfo.framework as ModelFramework
        : ModelFramework.CUSTOM;
      const modelHash = modelInfo.modelHash || createHash('sha256').update(JSON.stringify(modelInfo)).digest('hex');
      await this.registerModel({
        organizationId: experiment.organizationId,
        name: modelInfo.name || run.name,
        type: (Object.values(ModelType) as string[]).includes(modelInfo.type) ? modelInfo.type as ModelType : ModelType.CUSTOM,
        framework,
        version: modelInfo.version || '1.0.0',
        description: modelInfo.description,
        hyperparameters: modelInfo.hyperparameters,
        evaluationMetrics: result.metrics,
        modelPath: modelInfo.modelPath,
        modelHash,
        modelSizeBytes: Number(modelInfo.modelSize ?? modelInfo.modelSizeBytes) || 0,
        experimentRunId: run.id,
        createdBy: run.triggeredBy || experiment.createdBy,
      });
    }

    this.eventEmitter.emit('ml.run.completed', { runId: run.id, status: result.status });
    return saved;
  }

  // ============ MODEL REGISTRY ============

  async registerModel(data: {
    organizationId: string;
    name: string;
    type: ModelType;
    framework: ModelFramework;
    version: string;
    description?: string;
    hyperparameters?: Record<string, any>;
    trainingConfig?: any;
    evaluationMetrics?: Record<string, number>;
    inputSchema?: any;
    outputSchema?: any;
    experimentRunId?: string;
    modelPath?: string;
    modelHash: string;
    modelSizeBytes: number;
    artifactPaths?: Record<string, string>;
    createdBy: string;
  }): Promise<Model> {
    const model = this.modelRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      type: data.type,
      framework: data.framework,
      status: ModelStatus.DRAFT,
      hyperparameters: data.hyperparameters,
      trainingConfig: data.trainingConfig,
      evaluationMetrics: data.evaluationMetrics,
      inputSchema: data.inputSchema,
      outputSchema: data.outputSchema,
      modelPath: data.modelPath,
      modelHash: data.modelHash,
      modelSizeBytes: data.modelSizeBytes.toString(),
      artifactPaths: data.artifactPaths,
      metadata: { experimentRunId: data.experimentRunId },
      governance: {
        owner: data.createdBy,
        reviewers: [],
        approvalStatus: 'pending',
        riskLevel: 'low',
        dataClassification: 'internal',
      },
    });

    const saved = await this.modelRepository.save(model);

    // Register in MLflow
    if (this.mlflow.isConnected()) await this.mlflow.registerModel(saved);

    // Create initial version
    await this.versioning.createVersion(saved.id, {
      version: data.version,
      metrics: data.evaluationMetrics,
      artifacts: [],
      promotedBy: data.createdBy,
    });

    this.eventEmitter.emit('ml.model.registered', { modelId: saved.id });
    return saved;
  }

  async promoteModelVersion(versionId: string, targetStage: string, promotedBy: string, organizationId: string, strategy: PromotionStrategy = PromotionStrategy.MANUAL): Promise<ModelVersion> {
    return this.versioning.promoteVersion(versionId, targetStage, promotedBy, strategy, organizationId);
  }

  async getModel(id: string, organizationId?: string): Promise<Model | null> {
    return this.modelRepository.findOne({ where: { id, ...(organizationId ? { organizationId } : {}) }, relations: ['versions'] });
  }

  async listModels(organizationId: string, filters?: {
    status?: ModelStatus;
    type?: ModelType;
    framework?: ModelFramework;
    limit?: number;
    offset?: number;
  }): Promise<Model[]> {
    const query = this.modelRepository.createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('m.versions', 'v');

    if (filters?.status) query.andWhere('m.status = :status', { status: filters.status });
    if (filters?.type) query.andWhere('m.type = :type', { type: filters.type });
    if (filters?.framework) query.andWhere('m.framework = :framework', { framework: filters.framework });

    query.orderBy('m.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // ============ DEPLOYMENTS ============

  async deployModel(data: {
    organizationId: string;
    modelVersionId: string;
    name: string;
    strategy?: DeploymentStrategy;
    target: DeploymentTarget;
    targetConfig?: any;
    resources?: any;
    autoscaling?: any;
    monitoring?: any;
    trafficSplit?: any;
    deployedBy: string;
  }): Promise<Deployment> {
    const version = await this.modelVersionRepository.findOne({ where: { id: data.modelVersionId }, relations: ['model'] });
    if (!version || version.model.organizationId !== data.organizationId) throw new NotFoundException('Model version not found');

    const deployment = this.deploymentRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      modelVersionId: data.modelVersionId,
      deploymentId: `dep-${randomUUID()}`,
      name: data.name,
      strategy: data.strategy || DeploymentStrategy.ROLLING,
      target: data.target,
      targetConfig: data.targetConfig,
      infrastructure: data.resources,
      autoscaling: data.autoscaling,
      monitoring: data.monitoring,
      trafficSplit: data.trafficSplit,
      healthChecks: {},
      status: DeploymentStatus.PENDING,
    });

    const saved = await this.deploymentRepository.save(deployment);

    if (data.target === DeploymentTarget.KUBERNETES && this.kubeflow.isConnected()) {
      try {
        await this.kubeflow.deployModel(saved, version);
        saved.status = DeploymentStatus.RUNNING;
        saved.deployedAt = new Date();
        version.status = VersionStatus.STAGING;
        await this.modelVersionRepository.save(version);
      } catch (error) {
        saved.status = DeploymentStatus.FAILED;
        saved.error = error instanceof Error ? error.message : String(error);
        await this.deploymentRepository.save(saved);
        throw error;
      }
    }
    await this.deploymentRepository.save(saved);

    this.eventEmitter.emit('ml.deployment.started', { deploymentId: saved.id });
    return saved;
  }

  async getDeployment(id: string, organizationId?: string): Promise<Deployment | null> {
    return this.deploymentRepository.findOne({ where: { id, ...(organizationId ? { organizationId } : {}) } });
  }

  // ============ FEATURE STORE ============

  async createFeatureSet(data: {
    organizationId: string;
    name: string;
    version: string;
    entityType: string;
    entityIdColumn: string;
    features: any[];
    description?: string;
    createdBy: string;
  }): Promise<FeatureSet> {
    const featureSet = this.featureSetRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      name: data.name,
      version: data.version,
      description: data.description,
      entityType: data.entityType,
      entityIdColumn: data.entityIdColumn,
      features: data.features,
      status: FeatureSetStatus.DRAFT,
      metadata: { createdBy: data.createdBy },
    });

    return this.featureSetRepository.save(featureSet);
  }

  async getFeatureVector(data: {
    featureSetId: string;
    entityIds: string[];
    organizationId: string;
    features?: string[];
  }): Promise<any> {
    return this.featureStore.getFeatureVector(data);
  }

  async activateFeatureSet(featureSetId: string, organizationId: string): Promise<FeatureSet> {
    const featureSet = await this.featureSetRepository.findOne({ where: { id: featureSetId, organizationId } });
    if (!featureSet) throw new NotFoundException('Feature set not found');
    featureSet.status = FeatureSetStatus.ACTIVE;
    return this.featureSetRepository.save(featureSet);
  }

  // ============ PIPELINES ============

  async createPipeline(data: {
    organizationId: string;
    name: string;
    version: string;
    type?: PipelineType;
    triggerType?: PipelineTrigger;
    dag: any;
    parameters?: any[];
    resources?: any;
    createdBy: string;
  }): Promise<Pipeline> {
    const pipeline = this.pipelineRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      name: data.name,
      version: data.version,
      type: data.type || PipelineType.TRAINING,
      triggerType: data.triggerType || PipelineTrigger.MANUAL,
      dag: data.dag,
      parameters: data.parameters,
      status: PipelineStatus.DRAFT,
      metadata: { createdBy: data.createdBy },
    });

    return this.pipelineRepository.save(pipeline);
  }

  async runPipeline(data: {
    pipelineId: string;
    organizationId: string;
    parameters?: Record<string, any>;
    triggeredBy: string;
    trigger?: any;
  }): Promise<PipelineRun> {
    return this.pipelineOrchestrator.executePipeline(data);
  }

  // ============ AUTOML ============

  async runAutoML(data: {
    organizationId: string;
    datasetId: string;
    targetColumn: string;
    taskType: ModelType;
    timeBudgetSeconds: number;
    metric: string;
    algorithms?: string[];
    createdBy: string;
  }): Promise<any> {
    const experiment = await this.automl.createExperiment(data.organizationId, data.createdBy, {
      name: `AutoML ${data.targetColumn} (${data.datasetId})`,
      dataset_id: data.datasetId,
      target_column: data.targetColumn,
      task_type: data.taskType as any,
      time_budget_seconds: data.timeBudgetSeconds,
      metric: data.metric as any,
      included_algorithms: data.algorithms,
    } as any);
    return this.automl.startExperiment(data.organizationId, experiment.id, data.createdBy);
  }

  // ============ MONITORING ============

  async createMonitor(data: {
    deploymentId: string;
    organizationId: string;
    name: string;
    metrics: any[];
    driftDetection?: any[];
    alerting?: any;
    sampling?: any;
    baselines?: any[];
    schedules?: any[];
  }): Promise<ModelMonitor> {
    return this.modelMonitoring.createMonitor(data);
  }

  // ============ ANALYTICS ============

  async getMLStats(organizationId: string): Promise<{
    experiments: number;
    runs: number;
    models: number;
    deployments: number;
    featureSets: number;
    pipelines: number;
    totalRuns: number;
    successfulRuns: number;
    avgRunDuration: number;
    deployedModels: number;
  }> {
    const [
      experiments,
      runs,
      models,
      deployments,
      featureSets,
      pipelines,
      completedRuns,
      successfulRuns,
      activeDeployments,
    ] = await Promise.all([
      this.experimentRepository.count({ where: { organizationId } }),
      this.experimentRunRepository.count({ where: { organizationId } }),
      this.modelRepository.count({ where: { organizationId } }),
      this.deploymentRepository.count({ where: { organizationId } }),
      this.featureSetRepository.count({ where: { organizationId } }),
      this.pipelineRepository.count({ where: { organizationId } }),
      this.experimentRunRepository.count({ where: { organizationId, status: RunStatus.COMPLETED } }),
      this.experimentRunRepository.count({ where: { organizationId, status: RunStatus.COMPLETED } }),
      this.deploymentRepository.count({ where: { organizationId, status: DeploymentStatus.RUNNING } }),
    ]);

    const avgDuration = await this.experimentRunRepository
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId })
      .andWhere('r.status = :status', { status: RunStatus.COMPLETED })
      .select('AVG(CAST(r.durationMs AS FLOAT))', 'avg')
      .getRawOne();

    return {
      experiments,
      runs,
      models,
      deployments,
      featureSets,
      pipelines,
      totalRuns: runs,
      successfulRuns,
      avgRunDuration: avgDuration?.avg || 0,
      deployedModels: activeDeployments,
    };
  }
}
