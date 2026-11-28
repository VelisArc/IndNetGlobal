import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { EmbeddingService } from '../embedding.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';

export enum ModelStage {
  NONE = 'none',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum ModelType {
  SKLEARN = 'sklearn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  PYTORCH = 'pytorch',
  TENSORFLOW = 'tensorflow',
  ONNX = 'onnx',
  CUSTOM = 'custom',
  GNN = 'gnn',
  LLM_FINETUNED = 'llm_finetuned',
}

export enum DeploymentTarget {
  REST_API = 'rest_api',
  BATCH = 'batch',
  STREAMING = 'streaming',
  EDGE = 'edge',
  SERVERLESS = 'serverless',
}

export interface ModelVersion {
  id: string;
  model_id: string;
  version: string;
  stage: ModelStage;
  model_type: ModelType;
  artifact_uri: string;
  run_id: string;
  experiment_id: string;
  metrics: Record<string, number>;
  params: Record<string, any>;
  tags: Record<string, string>;
  signature: ModelSignature;
  flavor: ModelFlavor;
  size_bytes: number;
  checksum: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  description?: string;
  aliases: string[];
  deployment_status?: DeploymentStatus;
}

export interface ModelSignature {
  inputs: ModelTensorSpec[];
  outputs: ModelTensorSpec[];
}

export interface ModelTensorSpec {
  name: string;
  type: string;
  shape: number[];
  description?: string;
}

export interface ModelFlavor {
  framework: string;
  framework_version: string;
  python_version: string;
  dependencies: string[];
  code_path?: string;
  entry_point?: string;
}

export interface DeploymentStatus {
  target: DeploymentTarget;
  status: 'pending' | 'deploying' | 'running' | 'failed' | 'stopped';
  endpoint_url?: string;
  replica_count: number;
  auto_scaling: boolean;
  min_replicas: number;
  max_replicas: number;
  cpu_request: string;
  memory_request: string;
  gpu_request?: number;
  last_deployed_at?: Date;
  health_check_url?: string;
  error_message?: string;
}

export interface ModelRegistry {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  model_type: ModelType;
  tags: string[];
  latest_version?: string;
  production_version?: string;
  staging_version?: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  owner_team?: string;
  labels: Record<string, string>;
}

export interface Experiment {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  artifact_location: string;
  tags: Record<string, string>;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface Run {
  id: string;
  experiment_id: string;
  name: string;
  status: 'running' | 'completed' | 'failed' | 'killed';
  start_time: Date;
  end_time?: Date;
  artifacts_uri: string;
  parameters: Record<string, any>;
  metrics: Record<string, number>;
  tags: Record<string, string>;
  user_id: string;
  parent_run_id?: string;
}

export interface ModelDeployment {
  id: string;
  model_version_id: string;
  target: DeploymentTarget;
  name: string;
  config: DeploymentConfig;
  status: DeploymentStatus;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface DeploymentConfig {
  replica_count: number;
  auto_scaling: boolean;
  min_replicas: number;
  max_replicas: number;
  cpu_request: string;
  memory_request: string;
  gpu_request?: number;
  environment_variables: Record<string, string>;
  secrets: string[];
  health_check_path: string;
  health_check_interval_seconds: number;
  timeout_seconds: number;
  max_batch_size?: number;
  max_latency_ms?: number;
  canary_config?: CanaryConfig;
  rollout_config?: RolloutConfig;
}

export interface CanaryConfig {
  enabled: boolean;
  traffic_percentage: number;
  duration_minutes: number;
  success_criteria: CanaryCriteria[];
}

export interface CanaryCriteria {
  metric: string;
  threshold: number;
  comparison: 'greater_than' | 'less_than' | 'equal';
  window_minutes: number;
}

export interface RolloutConfig {
  strategy: 'rolling' | 'blue_green' | 'canary';
  max_surge: number;
  max_unavailable: number;
  pause_between_batches_seconds: number;
}

export interface ModelMonitoringConfig {
  model_version_id: string;
  enabled: boolean;
  metrics: MonitoringMetric[];
  alerts: MonitoringAlert[];
  data_drift_config: DataDriftConfig;
  concept_drift_config: ConceptDriftConfig;
  performance_thresholds: PerformanceThreshold[];
}

export interface MonitoringMetric {
  name: string;
  type: 'latency' | 'throughput' | 'error_rate' | 'accuracy' | 'custom';
  query: string;
  interval_seconds: number;
  aggregation: 'avg' | 'sum' | 'min' | 'max' | 'p50' | 'p95' | 'p99';
}

export interface MonitoringAlert {
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'gte' | 'lte';
  threshold: number;
  duration_minutes: number;
  severity: 'info' | 'warning' | 'critical';
  notification_channels: string[];
  cooldown_minutes: number;
}

export interface DataDriftConfig {
  enabled: boolean;
  reference_dataset_id: string;
  features: string[];
  methods: ('psi' | 'ks' | 'chi2' | 'wasserstein' | 'kl_divergence')[];
  thresholds: Record<string, number>;
  check_interval_hours: number;
}

export interface ConceptDriftConfig {
  enabled: boolean;
  detection_method: 'adwin' | 'ddm' | 'eddm' | 'page_hinkley' | 'kswin';
  sensitivity: number;
  min_samples: number;
  check_interval_hours: number;
}

export interface PerformanceThreshold {
  metric: string;
  warning_threshold: number;
  critical_threshold: number;
  direction: 'higher_better' | 'lower_better';
}

export interface ABTestConfig {
  id: string;
  name: string;
  description: string;
  model_a_version_id: string;
  model_b_version_id: string;
  traffic_split: number; // Percentage to model B
  start_time: Date;
  end_time?: Date;
  status: 'draft' | 'running' | 'completed' | 'stopped';
  success_metrics: string[];
  minimum_sample_size: number;
  confidence_level: number;
  created_by: string;
  created_at: Date;
}

export interface ABTestResult {
  test_id: string;
  model_a_metrics: Record<string, number[]>;
  model_b_metrics: Record<string, number[]>;
  statistical_significance: Record<string, { p_value: number; significant: boolean }>;
  lift: Record<string, number>;
  recommendation: 'model_a' | 'model_b' | 'inconclusive';
  confidence_intervals: Record<string, [number, number]>;
}

export interface ModelLineage {
  model_version_id: string;
  upstream: LineageNode[];
  downstream: LineageNode[];
  transformations: LineageTransformation[];
}

export interface LineageNode {
  id: string;
  type: 'dataset' | 'model' | 'feature' | 'experiment' | 'run';
  name: string;
  version?: string;
}

export interface LineageTransformation {
  id: string;
  type: 'preprocessing' | 'training' | 'evaluation' | 'deployment' | 'feature_engineering';
  description: string;
  input_nodes: string[];
  output_nodes: string[];
  parameters: Record<string, any>;
  timestamp: Date;
}

export interface CreateModelRequest {
  name: string;
  description?: string;
  model_type: ModelType;
  tags?: string[];
  owner_team?: string;
  labels?: Record<string, string>;
}

export interface LogModelRequest {
  model_id: string;
  run_id: string;
  artifact_path: string;
  artifact_size_bytes?: number;
  artifact_sha256?: string;
  model_type: ModelType;
  signature?: ModelSignature;
  flavor?: ModelFlavor;
  description?: string;
  aliases?: string[];
}

export interface TransitionStageRequest {
  model_id: string;
  version: string;
  stage: ModelStage;
  archive_existing_versions?: boolean;
}

export interface DeployModelRequest {
  model_version_id: string;
  target: DeploymentTarget;
  name: string;
  config: DeploymentConfig;
}

export interface CreateABTestRequest {
  name: string;
  description?: string;
  model_a_version_id: string;
  model_b_version_id: string;
  traffic_split: number;
  start_time: Date;
  end_time?: Date;
  success_metrics: string[];
  minimum_sample_size?: number;
  confidence_level?: number;
}

export interface ModelSearchRequest {
  query?: string;
  model_type?: ModelType;
  stage?: ModelStage;
  tags?: string[];
  owner_team?: string;
  labels?: Record<string, string>;
  page?: number;
  limit?: number;
  sort_by?: 'created_at' | 'updated_at' | 'name';
  sort_order?: 'asc' | 'desc';
}

@Injectable()
export class MLOpsService {
  private readonly logger = new Logger(MLOpsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Model Registry
  // ============================================================

  async createModel(
    organizationId: string,
    userId: string,
    request: CreateModelRequest,
  ): Promise<ModelRegistry> {
    const model: ModelRegistry = {
      id: `model_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      organization_id: organizationId,
      name: request.name,
      description: request.description || '',
      model_type: request.model_type,
      tags: request.tags || [],
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
      owner_team: request.owner_team,
      labels: request.labels || {},
    };

    await this.ds.query(
      `INSERT INTO mlops_models (id, organization_id, name, description, model_type, tags, created_by, created_at, updated_at, owner_team, labels)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        model.id,
        model.organization_id,
        model.name,
        model.description,
        model.model_type,
        JSON.stringify(model.tags),
        model.created_by,
        model.created_at,
        model.updated_at,
        model.owner_team,
        JSON.stringify(model.labels),
      ],
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.model.create',
      resource_type: 'mlops_model',
      resource_id: model.id,
      metadata: { name: model.name, model_type: model.model_type },
    });

    return model;
  }

  async getModel(organizationId: string, modelId: string): Promise<ModelRegistry> {
    const result = await this.ds.query(
      `SELECT * FROM mlops_models WHERE id = $1 AND organization_id = $2`,
      [modelId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Model not found');
    return this.mapModel(result[0]);
  }

  async searchModels(
    organizationId: string,
    request: ModelSearchRequest,
  ): Promise<{ items: ModelRegistry[]; total: number }> {
    let query = `SELECT * FROM mlops_models WHERE organization_id = $1`;
    const params: any[] = [organizationId];
    let paramIndex = 2;

    if (request.query) {
      query += ` AND (name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
      params.push(`%${request.query}%`);
      paramIndex++;
    }

    if (request.model_type) {
      query += ` AND model_type = $${paramIndex}`;
      params.push(request.model_type);
      paramIndex++;
    }

    if (request.stage) {
      // Join with versions to filter by stage
      query += ` AND EXISTS (SELECT 1 FROM mlops_model_versions WHERE model_id = mlops_models.id AND stage = $${paramIndex})`;
      params.push(request.stage);
      paramIndex++;
    }

    if (request.tags && request.tags.length > 0) {
      query += ` AND tags @> $${paramIndex}`;
      params.push(JSON.stringify(request.tags));
      paramIndex++;
    }

    if (request.owner_team) {
      query += ` AND owner_team = $${paramIndex}`;
      params.push(request.owner_team);
      paramIndex++;
    }

    if (request.labels) {
      query += ` AND labels @> $${paramIndex}`;
      params.push(JSON.stringify(request.labels));
      paramIndex++;
    }

    const sortBy = ['created_at', 'updated_at', 'name'].includes(request.sort_by || '') ? request.sort_by : 'created_at';
    const sortOrder = request.sort_order?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${sortBy} ${sortOrder}`;

    const page = request.page || 1;
    const limit = request.limit || 20;
    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, (page - 1) * limit);

    const results = await this.ds.query(query, params);

    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*)').split(' ORDER BY')[0];
    const countResult = await this.ds.query(countQuery, params.slice(0, -2));

    return {
      items: results.map(r => this.mapModel(r)),
      total: parseInt(countResult[0]?.count || '0'),
    };
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    updates: Partial<CreateModelRequest>,
  ): Promise<ModelRegistry> {
    const model = await this.getModel(organizationId, modelId);

    const allowedFields = ['name', 'description', 'tags', 'owner_team', 'labels'];
    for (const field of allowedFields) {
      if (updates[field as keyof CreateModelRequest] !== undefined) {
        (model as any)[field] = updates[field as keyof CreateModelRequest];
      }
    }

    model.updated_at = new Date();

    await this.ds.query(
      `UPDATE mlops_models SET name = $1, description = $2, tags = $3, owner_team = $4, labels = $5, updated_at = $6 WHERE id = $7`,
      [
        model.name,
        model.description,
        JSON.stringify(model.tags),
        model.owner_team,
        JSON.stringify(model.labels),
        model.updated_at,
        modelId,
      ],
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.model.update',
      resource_type: 'mlops_model',
      resource_id: modelId,
      metadata: updates,
    });

    return model;
  }

  async deleteModel(organizationId: string, modelId: string, userId: string): Promise<void> {
    await this.ds.query(
      `DELETE FROM mlops_models WHERE id = $1 AND organization_id = $2`,
      [modelId, organizationId],
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.model.delete',
      resource_type: 'mlops_model',
      resource_id: modelId,
    });
  }

  // ============================================================
  // Model Versions
  // ============================================================

  async logModelVersion(
    organizationId: string,
    userId: string,
    request: LogModelRequest,
  ): Promise<ModelVersion> {
    const model = await this.getModel(organizationId, request.model_id);
    if (model.model_type !== request.model_type) {
      throw new BadRequestException('model_type must match the registered model');
    }
    // Get run details
    const run = await this.getRun(organizationId, request.run_id);

    // Calculate artifact size and checksum
    const { sizeBytes, checksum } = await this.getArtifactInfo(
      request.artifact_path,
      request.artifact_size_bytes,
      request.artifact_sha256,
    );

    // Infer signature if not provided
    const signature = request.signature || await this.inferSignature(request.artifact_path, request.model_type);

    // Infer flavor if not provided
    const flavor = request.flavor || this.inferFlavor(request.model_type);

    const version = `v${Date.now()}`;
    const modelVersion: ModelVersion = {
      id: `mv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      model_id: request.model_id,
      version,
      stage: ModelStage.NONE,
      model_type: request.model_type,
      artifact_uri: request.artifact_path,
      run_id: request.run_id,
      experiment_id: run.experiment_id,
      metrics: run.metrics,
      params: run.parameters,
      tags: run.tags,
      signature,
      flavor,
      size_bytes: sizeBytes,
      checksum,
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
      description: request.description,
      aliases: request.aliases || [],
    };

    await this.ds.query(
      `INSERT INTO mlops_model_versions (id, model_id, version, stage, model_type, artifact_uri, run_id, experiment_id,
       metrics, params, tags, signature, flavor, size_bytes, checksum, created_by, created_at, updated_at, description, aliases)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [
        modelVersion.id,
        modelVersion.model_id,
        modelVersion.version,
        modelVersion.stage,
        modelVersion.model_type,
        modelVersion.artifact_uri,
        modelVersion.run_id,
        modelVersion.experiment_id,
        JSON.stringify(modelVersion.metrics),
        JSON.stringify(modelVersion.params),
        JSON.stringify(modelVersion.tags),
        JSON.stringify(modelVersion.signature),
        JSON.stringify(modelVersion.flavor),
        modelVersion.size_bytes,
        modelVersion.checksum,
        modelVersion.created_by,
        modelVersion.created_at,
        modelVersion.updated_at,
        modelVersion.description,
        JSON.stringify(modelVersion.aliases),
      ],
    );

    // Update model registry
    await this.updateModelRegistry(modelVersion.model_id);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.version.create',
      resource_type: 'mlops_model_version',
      resource_id: modelVersion.id,
      metadata: { model_id: modelVersion.model_id, version: modelVersion.version },
    });

    return modelVersion;
  }

  async getModelVersion(organizationId: string, modelId: string, version: string): Promise<ModelVersion> {
    const result = await this.ds.query(
      `SELECT mv.* FROM mlops_model_versions mv
       JOIN mlops_models m ON mv.model_id = m.id
       WHERE mv.model_id = $1 AND mv.version = $2 AND m.organization_id = $3`,
      [modelId, version, organizationId],
    );
    if (!result.length) throw new NotFoundException('Model version not found');
    return this.mapModelVersion(result[0]);
  }

  async listModelVersions(
    organizationId: string,
    modelId: string,
    stage?: ModelStage,
    page = 1,
    limit = 20,
  ): Promise<{ items: ModelVersion[]; total: number }> {
    let query = `SELECT mv.* FROM mlops_model_versions mv
                 JOIN mlops_models m ON mv.model_id = m.id
                 WHERE mv.model_id = $1 AND m.organization_id = $2`;
    const params: (string | number)[] = [modelId, organizationId];

    if (stage) {
      query += ` AND mv.stage = $3`;
      params.push(stage);
    }

    query += ` ORDER BY mv.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, (page - 1) * limit);

    const results = await this.ds.query(query, params);

    const countResult = await this.ds.query(
      `SELECT COUNT(*) FROM mlops_model_versions mv
       JOIN mlops_models m ON mv.model_id = m.id
       WHERE mv.model_id = $1 AND m.organization_id = $2 ${stage ? 'AND mv.stage = $3' : ''}`,
      params.slice(0, stage ? 3 : 2),
    );

    return {
      items: results.map(r => this.mapModelVersion(r)),
      total: parseInt(countResult[0]?.count || '0'),
    };
  }

  async transitionStage(
    organizationId: string,
    userId: string,
    versionId: string,
    request: Pick<TransitionStageRequest, 'stage' | 'archive_existing_versions'>,
  ): Promise<ModelVersion> {
    const version = await this.getModelVersionById(organizationId, versionId);
    const previousStage = version.stage;

    // Archive existing versions in target stage if requested
    if (request.archive_existing_versions) {
      await this.ds.query(
        `UPDATE mlops_model_versions SET stage = $1 WHERE model_id = $2 AND stage = $3 AND version != $4`,
        [ModelStage.ARCHIVED, version.model_id, request.stage, version.version],
      );
    }

    version.stage = request.stage;
    version.updated_at = new Date();

    await this.ds.query(
      `UPDATE mlops_model_versions SET stage = $1, updated_at = $2 WHERE id = $3`,
      [version.stage, version.updated_at, version.id],
    );

    // Update aliases
    if (request.stage === ModelStage.PRODUCTION) {
      version.aliases.push('production');
    } else if (request.stage === ModelStage.STAGING) {
      version.aliases.push('staging');
    }

    await this.updateModelRegistry(version.model_id);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'mlops.version.transition',
      actor_user_id: userId,
      resource_type: 'mlops_model_version',
      resource_id: version.id,
      metadata: { from_stage: previousStage, to_stage: request.stage },
    });

    // Notify
    await this.notificationService.sendNotification({
      organization_id: organizationId,
      user_ids: [userId],
      type: 'mlops_stage_transition',
      title: `Model ${version.version} transitioned to ${request.stage}`,
      message: `Model version ${version.version} of model ${version.model_id} has been transitioned to ${request.stage} stage.`,
      priority: 'normal',
      channels: ['in_app', 'email'],
    });

    return version;
  }

  async addAlias(
    organizationId: string,
    modelId: string,
    version: string,
    alias: string,
    userId: string,
  ): Promise<ModelVersion> {
    const modelVersion = await this.getModelVersion(organizationId, modelId, version);

    if (!modelVersion.aliases.includes(alias)) {
      modelVersion.aliases.push(alias);
      await this.ds.query(
        `UPDATE mlops_model_versions SET aliases = $1 WHERE id = $2`,
        [JSON.stringify(modelVersion.aliases), modelVersion.id],
      );
    }

    return modelVersion;
  }

  async deleteAlias(
    organizationId: string,
    modelId: string,
    version: string,
    alias: string,
  ): Promise<ModelVersion> {
    const modelVersion = await this.getModelVersion(organizationId, modelId, version);

    modelVersion.aliases = modelVersion.aliases.filter(a => a !== alias);
    await this.ds.query(
      `UPDATE mlops_model_versions SET aliases = $1 WHERE id = $2`,
      [JSON.stringify(modelVersion.aliases), modelVersion.id],
    );

    return modelVersion;
  }

  private async updateModelRegistry(modelId: string): Promise<void> {
    const versions = await this.ds.query(
      `SELECT version, stage FROM mlops_model_versions WHERE model_id = $1 ORDER BY created_at DESC`,
      [modelId],
    );

    const latest = versions[0]?.version;
    const production = versions.find(v => v.stage === ModelStage.PRODUCTION)?.version;
    const staging = versions.find(v => v.stage === ModelStage.STAGING)?.version;

    await this.ds.query(
      `UPDATE mlops_models SET latest_version = $1, production_version = $2, staging_version = $3, updated_at = $4 WHERE id = $5`,
      [latest, production, staging, new Date(), modelId],
    );
  }

  // ============================================================
  // Experiments & Runs
  // ============================================================

  async createExperiment(
    organizationId: string,
    userId: string,
    name: string,
    description?: string,
    artifactLocation?: string,
    tags?: Record<string, string>,
  ): Promise<Experiment> {
    const experiment: Experiment = {
      id: `exp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      organization_id: organizationId,
      name,
      description: description || '',
      artifact_location: artifactLocation || `s3://mlops-artifacts/${organizationId}/experiments`,
      tags: tags || {},
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    await this.ds.query(
      `INSERT INTO mlops_experiments (id, organization_id, name, description, artifact_location, tags, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        experiment.id,
        experiment.organization_id,
        experiment.name,
        experiment.description,
        experiment.artifact_location,
        JSON.stringify(experiment.tags),
        experiment.created_by,
        experiment.created_at,
        experiment.updated_at,
      ],
    );

    return experiment;
  }

  async getExperiment(experimentId: string): Promise<Experiment> {
    const result = await this.ds.query(
      `SELECT * FROM mlops_experiments WHERE id = $1`,
      [experimentId],
    );
    if (!result.length) throw new NotFoundException('Experiment not found');
    return this.mapExperiment(result[0]);
  }

  async listExperiments(organizationId: string, page = 1, limit = 50): Promise<{ items: Experiment[]; total: number }> {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 50)));
    const [rows, count] = await Promise.all([
      this.ds.query(
        `SELECT * FROM mlops_experiments WHERE organization_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [organizationId, safeLimit, (safePage - 1) * safeLimit],
      ),
      this.ds.query(`SELECT COUNT(*) FROM mlops_experiments WHERE organization_id = $1`, [organizationId]),
    ]);
    return { items: rows.map((row: any) => this.mapExperiment(row)), total: Number(count[0]?.count || 0) };
  }

  async listRuns(organizationId: string, experimentId: string, limit = 50, offset = 0): Promise<{ items: Run[]; total: number }> {
    await this.getExperimentForOrganization(organizationId, experimentId);
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 50)));
    const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
    const [rows, count] = await Promise.all([
      this.ds.query(`SELECT * FROM mlops_runs WHERE experiment_id = $1 ORDER BY start_time DESC LIMIT $2 OFFSET $3`, [experimentId, safeLimit, safeOffset]),
      this.ds.query(`SELECT COUNT(*) FROM mlops_runs WHERE experiment_id = $1`, [experimentId]),
    ]);
    return { items: rows.map((row: any) => this.mapRun(row)), total: Number(count[0]?.count || 0) };
  }

  private async getExperimentForOrganization(organizationId: string, experimentId: string): Promise<Experiment> {
    const rows = await this.ds.query(
      `SELECT * FROM mlops_experiments WHERE id = $1 AND organization_id = $2`,
      [experimentId, organizationId],
    );
    if (!rows.length) throw new NotFoundException('Experiment not found');
    return this.mapExperiment(rows[0]);
  }

  async startRun(
    experimentId: string,
    userId: string,
    name?: string,
    tags?: Record<string, string>,
    parentRunId?: string,
  ): Promise<Run> {
    const run: Run = {
      id: `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      experiment_id: experimentId,
      name: name || `Run ${new Date().toISOString()}`,
      status: 'running',
      start_time: new Date(),
      artifacts_uri: '',
      parameters: {},
      metrics: {},
      tags: tags || {},
      user_id: userId,
      parent_run_id: parentRunId,
    };

    const experiment = await this.getExperiment(experimentId);
    run.artifacts_uri = `${experiment.artifact_location}/${experimentId}/${run.id}`;

    await this.ds.query(
      `INSERT INTO mlops_runs (id, experiment_id, name, status, start_time, artifacts_uri, parameters, metrics, tags, user_id, parent_run_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        run.id,
        run.experiment_id,
        run.name,
        run.status,
        run.start_time,
        run.artifacts_uri,
        JSON.stringify(run.parameters),
        JSON.stringify(run.metrics),
        JSON.stringify(run.tags),
        run.user_id,
        run.parent_run_id,
      ],
    );

    return run;
  }

  async logParam(runId: string, key: string, value: any): Promise<void> {
    await this.ds.query(
      `UPDATE mlops_runs SET parameters = jsonb_set(parameters, $1, $2) WHERE id = $3`,
      [`{${key}}`, JSON.stringify(value), runId],
    );
  }

  async logMetric(runId: string, key: string, value: number, step?: number, timestamp?: Date): Promise<void> {
    await this.ds.query(
      `UPDATE mlops_runs SET metrics = jsonb_set(metrics, $1, $2) WHERE id = $3`,
      [`{${key}}`, JSON.stringify(value), runId],
    );

    // Also store metric history
    await this.ds.query(
      `INSERT INTO mlops_metric_history (run_id, metric_name, value, step, timestamp)
       VALUES ($1, $2, $3, $4, $5)`,
      [runId, key, value, step || 0, timestamp || new Date()],
    );
  }

  async logArtifact(runId: string, localPath: string, artifactPath?: string): Promise<string> {
    // Would upload to artifact store
    const artifactUri = `artifact://${runId}/${artifactPath || localPath}`;
    return artifactUri;
  }

  async endRun(runId: string, status: 'completed' | 'failed' | 'killed' = 'completed'): Promise<Run> {
    const endTime = new Date();
    await this.ds.query(
      `UPDATE mlops_runs SET status = $1, end_time = $2 WHERE id = $3`,
      [status, endTime, runId],
    );

    const result = await this.ds.query(`SELECT * FROM mlops_runs WHERE id = $1`, [runId]);
    return this.mapRun(result[0]);
  }

  async getRun(organizationId: string, runId: string): Promise<Run> {
    const result = await this.ds.query(
      `SELECT r.* FROM mlops_runs r
       JOIN mlops_experiments e ON r.experiment_id = e.id
       WHERE r.id = $1 AND e.organization_id = $2`,
      [runId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Run not found');
    return this.mapRun(result[0]);
  }

  // ============================================================
  // Deployments
  // ============================================================

  async deployModel(
    organizationId: string,
    userId: string,
    request: DeployModelRequest,
  ): Promise<ModelDeployment> {
    const modelVersion = await this.getModelVersionById(organizationId, request.model_version_id);

    if (modelVersion.stage !== ModelStage.STAGING && modelVersion.stage !== ModelStage.PRODUCTION) {
      throw new BadRequestException('Model must be in Staging or Production stage to deploy');
    }

    const deployment: ModelDeployment = {
      id: `deploy_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      model_version_id: request.model_version_id,
      target: request.target,
      name: request.name,
      config: request.config,
      status: {
        target: request.target,
        status: 'deploying',
        replica_count: 0,
        auto_scaling: request.config.auto_scaling,
        min_replicas: request.config.min_replicas,
        max_replicas: request.config.max_replicas,
        cpu_request: request.config.cpu_request,
        memory_request: request.config.memory_request,
        gpu_request: request.config.gpu_request,
      },
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    await this.ds.query(
      `INSERT INTO mlops_deployments (id, model_version_id, target, name, config, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        deployment.id,
        deployment.model_version_id,
        deployment.target,
        deployment.name,
        JSON.stringify(deployment.config),
        JSON.stringify(deployment.status),
        deployment.created_by,
        deployment.created_at,
        deployment.updated_at,
      ],
    );

    // Trigger actual deployment (async)
    this.executeDeployment(deployment).catch(err => {
      this.logger.error(`Deployment ${deployment.id} failed: ${err.message}`);
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.deploy',
      resource_type: 'mlops_deployment',
      resource_id: deployment.id,
      metadata: { model_version_id: request.model_version_id, target: request.target },
    });

    return deployment;
  }

  private async executeDeployment(deployment: ModelDeployment): Promise<void> {
    try {
      // Simulate deployment process
      await this.updateDeploymentStatus(deployment.id, 'running', {
        replica_count: deployment.config.replica_count,
        endpoint_url: `https://api.indnetglobal.com/ml/models/${deployment.model_version_id}`,
      });

      // Health checks
      await this.waitForHealthy(deployment.id, deployment.config.health_check_path);

      await this.updateDeploymentStatus(deployment.id, 'running', {
        replica_count: deployment.config.replica_count,
        endpoint_url: `https://api.indnetglobal.com/ml/models/${deployment.model_version_id}`,
      });

      // If canary configured, start canary analysis
      if (deployment.config.canary_config?.enabled) {
        this.runCanaryAnalysis(deployment);
      }
    } catch (error) {
      await this.updateDeploymentStatus(deployment.id, 'failed', {
        error_message: error.message,
      });
      throw error;
    }
  }

  private async updateDeploymentStatus(
    deploymentId: string,
    status: DeploymentStatus['status'],
    updates: Partial<DeploymentStatus> = {},
  ): Promise<void> {
    await this.ds.query(
      `UPDATE mlops_deployments SET status = jsonb_set(status, '{status}', $1), updated_at = $2 WHERE id = $3`,
      [JSON.stringify(status), new Date(), deploymentId],
    );
  }

  private async waitForHealthy(deploymentId: string, healthPath: string): Promise<void> {
    // Simulate health check waiting
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  private async runCanaryAnalysis(deployment: ModelDeployment): Promise<void> {
    // Would analyze canary metrics
    this.logger.log(`Running canary analysis for deployment ${deployment.id}`);
  }

  async getDeployment(organizationId: string, deploymentId: string): Promise<ModelDeployment> {
    const result = await this.ds.query(
      `SELECT d.* FROM mlops_deployments d
       JOIN mlops_model_versions mv ON d.model_version_id = mv.id
       JOIN mlops_models m ON mv.model_id = m.id
       WHERE d.id = $1 AND m.organization_id = $2`,
      [deploymentId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Deployment not found');
    return this.mapDeployment(result[0]);
  }

  async listDeployments(
    organizationId: string,
    modelVersionId?: string,
    status?: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ModelDeployment[]; total: number }> {
    let query = `SELECT d.* FROM mlops_deployments d
                 JOIN mlops_model_versions mv ON d.model_version_id = mv.id
                 JOIN mlops_models m ON mv.model_id = m.id
                 WHERE m.organization_id = $1`;
    const params: (string | number)[] = [organizationId];

    if (modelVersionId) {
      query += ` AND d.model_version_id = $2`;
      params.push(modelVersionId);
    }

    if (status) {
      query += ` AND d.status->>'status' = $${params.length + 1}`;
      params.push(status);
    }

    query += ` ORDER BY d.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, (page - 1) * limit);

    const results = await this.ds.query(query, params);

    const countResult = await this.ds.query(
      `SELECT COUNT(*) FROM mlops_deployments d
       JOIN mlops_model_versions mv ON d.model_version_id = mv.id
       JOIN mlops_models m ON mv.model_id = m.id
       WHERE m.organization_id = $1 ${modelVersionId ? 'AND d.model_version_id = $2' : ''} ${status ? `AND d.status->>'status' = $${modelVersionId ? 3 : 2}` : ''}`,
      params.slice(0, modelVersionId ? 2 : 1),
    );

    return {
      items: results.map(r => this.mapDeployment(r)),
      total: parseInt(countResult[0]?.count || '0'),
    };
  }

  async rollbackDeployment(organizationId: string, deploymentId: string, userId: string): Promise<ModelDeployment> {
    const deployment = await this.getDeployment(organizationId, deploymentId);

    // Find previous deployment for same model
    const previous = await this.ds.query(
      `SELECT * FROM mlops_deployments
       WHERE model_version_id = $1 AND id != $2 AND status->>'status' = 'running'
       ORDER BY created_at DESC LIMIT 1`,
      [deployment.model_version_id, deploymentId],
    );

    if (previous.length > 0) {
      // Scale up previous, scale down current
      await this.updateDeploymentStatus(previous[0].id, 'running', {
        replica_count: previous[0].config.replica_count,
      });
      await this.updateDeploymentStatus(deploymentId, 'stopped');
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'mlops.rollback',
      resource_type: 'mlops_deployment',
      resource_id: deploymentId,
    });

    return this.getDeployment(organizationId, deploymentId);
  }

  // ============================================================
  // A/B Testing
  // ============================================================

  async createABTest(
    organizationId: string,
    userId: string,
    request: CreateABTestRequest,
  ): Promise<ABTestConfig> {
    // Verify both model versions exist and are deployed
    const modelA = await this.getModelVersionById(organizationId, request.model_a_version_id);
    const modelB = await this.getModelVersionById(organizationId, request.model_b_version_id);

    const abTest: ABTestConfig = {
      id: `ab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: request.name,
      description: request.description || '',
      model_a_version_id: request.model_a_version_id,
      model_b_version_id: request.model_b_version_id,
      traffic_split: request.traffic_split,
      start_time: request.start_time,
      end_time: request.end_time,
      status: 'draft',
      success_metrics: request.success_metrics,
      minimum_sample_size: request.minimum_sample_size || 1000,
      confidence_level: request.confidence_level || 0.95,
      created_by: userId,
      created_at: new Date(),
    };

    await this.ds.query(
      `INSERT INTO mlops_ab_tests (id, name, description, model_a_version_id, model_b_version_id,
       traffic_split, start_time, end_time, status, success_metrics, minimum_sample_size,
       confidence_level, created_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        abTest.id,
        abTest.name,
        abTest.description,
        abTest.model_a_version_id,
        abTest.model_b_version_id,
        abTest.traffic_split,
        abTest.start_time,
        abTest.end_time,
        abTest.status,
        JSON.stringify(abTest.success_metrics),
        abTest.minimum_sample_size,
        abTest.confidence_level,
        abTest.created_by,
        abTest.created_at,
      ],
    );

    return abTest;
  }

  async startABTest(organizationId: string, testId: string, userId: string): Promise<ABTestConfig> {
    const test = await this.getABTest(organizationId, testId);

    if (test.status !== 'draft') {
      throw new BadRequestException('Test already started or completed');
    }

    // Do not persist a running state until a routing adapter has accepted the split.
    await this.configureABTestRouting(test);
    test.status = 'running';
    await this.ds.query(
      `UPDATE mlops_ab_tests SET status = $1 WHERE id = $2`,
      ['running', testId],
    );

    return test;
  }

  async stopABTest(organizationId: string, testId: string, userId: string): Promise<ABTestConfig> {
    const test = await this.getABTest(organizationId, testId);

    await this.removeABTestRouting(test);
    test.status = 'stopped';
    await this.ds.query(
      `UPDATE mlops_ab_tests SET status = $1, end_time = $2 WHERE id = $3`,
      ['stopped', new Date(), testId],
    );

    return test;
  }

  async getABTestResults(organizationId: string, testId: string): Promise<ABTestResult> {
    const test = await this.getABTest(organizationId, testId);

    // Get metrics for both models
    const modelAMetrics = await this.getModelMetrics(test.model_a_version_id, test.start_time, test.end_time || new Date());
    const modelBMetrics = await this.getModelMetrics(test.model_b_version_id, test.start_time, test.end_time || new Date());

    // Statistical significance testing
    const significance: Record<string, { p_value: number; significant: boolean }> = {};
    const lift: Record<string, number> = {};
    const confidenceIntervals: Record<string, [number, number]> = {};

    for (const metric of test.success_metrics) {
      const aValues = modelAMetrics[metric] || [];
      const bValues = modelBMetrics[metric] || [];

      const requiredSamples = Math.max(2, test.minimum_sample_size || 2);
      if (aValues.length >= requiredSamples && bValues.length >= requiredSamples) {
        const { pValue, significant, ci, liftValue } = this.tTest(aValues, bValues, test.confidence_level);
        significance[metric] = { p_value: pValue, significant };
        confidenceIntervals[metric] = ci;
        lift[metric] = liftValue;
      }
    }

    // Determine recommendation
    let recommendation: 'model_a' | 'model_b' | 'inconclusive' = 'inconclusive';
    const significantMetrics = Object.entries(significance).filter(([_, s]) => s.significant);
    if (significantMetrics.length > 0) {
      const avgLift = significantMetrics.reduce((sum, [metric]) => sum + (lift[metric] || 0), 0) / significantMetrics.length;
      recommendation = avgLift > 0 ? 'model_b' : 'model_a';
    }

    return {
      test_id: testId,
      model_a_metrics: modelAMetrics,
      model_b_metrics: modelBMetrics,
      statistical_significance: significance,
      lift,
      recommendation,
      confidence_intervals: confidenceIntervals,
    };
  }

  async listABTests(organizationId: string): Promise<ABTestConfig[]> {
    const rows = await this.ds.query(
      `SELECT t.*
       FROM mlops_ab_tests t
       JOIN mlops_model_versions a ON a.id = t.model_a_version_id
       JOIN mlops_models am ON am.id = a.model_id
       JOIN mlops_model_versions b ON b.id = t.model_b_version_id
       JOIN mlops_models bm ON bm.id = b.model_id
       WHERE am.organization_id = $1 AND bm.organization_id = $1
       ORDER BY t.created_at DESC`,
      [organizationId],
    );
    return rows.map((row: any) => this.mapABTest(row));
  }

  private tTest(
    a: number[],
    b: number[],
    confidence: number,
  ): { pValue: number; significant: boolean; ci: [number, number]; liftValue: number } {
    if (a.length < 2 || b.length < 2 || !Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
      throw new BadRequestException('A/B significance requires at least two observations per model and confidence between 0 and 1');
    }
    const meanA = a.reduce((sum, v) => sum + v, 0) / a.length;
    const meanB = b.reduce((sum, v) => sum + v, 0) / b.length;
    if ([...a, ...b].some(value => !Number.isFinite(value))) {
      throw new BadRequestException('A/B metrics must contain only finite numeric observations');
    }
    const varA = a.reduce((sum, v) => sum + Math.pow(v - meanA, 2), 0) / (a.length - 1);
    const varB = b.reduce((sum, v) => sum + Math.pow(v - meanB, 2), 0) / (b.length - 1);

    const varianceTermA = varA / a.length;
    const varianceTermB = varB / b.length;
    const se = Math.sqrt(varianceTermA + varianceTermB);
    const diff = meanB - meanA;
    if (se === 0) {
      const ci: [number, number] = [diff, diff];
      return { pValue: diff === 0 ? 1 : 0, significant: diff !== 0, ci, liftValue: meanA !== 0 ? diff / Math.abs(meanA) : 0 };
    }
    const tStat = diff / se;
    const df = (varianceTermA + varianceTermB) ** 2 /
      (varianceTermA ** 2 / (a.length - 1) + varianceTermB ** 2 / (b.length - 1));

    const pValue = Math.min(1, 2 * (1 - this.studentTCDF(Math.abs(tStat), df)));
    const significant = pValue < (1 - confidence);

    const margin = this.studentTInverse(1 - (1 - confidence) / 2, df) * se;
    const ci: [number, number] = [diff - margin, diff + margin];

    const liftValue = meanA !== 0 ? diff / Math.abs(meanA) : 0;

    return { pValue, significant, ci, liftValue };
  }

  private studentTCDF(t: number, df: number): number {
    if (!Number.isFinite(t) || !Number.isFinite(df) || df <= 0) {
      throw new BadRequestException('Student t-distribution requires a finite statistic and positive degrees of freedom');
    }
    const x = df / (df + t * t);
    const tail = this.betaIncomplete(x, df / 2, 0.5) / 2;
    return t >= 0 ? 1 - tail : tail;
  }

  private studentTInverse(p: number, df: number): number {
    if (!Number.isFinite(p) || p <= 0 || p >= 1 || !Number.isFinite(df) || df <= 0) {
      throw new BadRequestException('Student t quantile requires probability between 0 and 1 and positive degrees of freedom');
    }
    let low = -1000;
    let high = 1000;
    for (let iteration = 0; iteration < 100; iteration++) {
      const middle = (low + high) / 2;
      if (this.studentTCDF(middle, df) < p) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  private betaIncomplete(x: number, a: number, b: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const factor = Math.exp(
      this.logGamma(a + b) - this.logGamma(a) - this.logGamma(b) + a * Math.log(x) + b * Math.log1p(-x),
    );
    if (x < (a + 1) / (a + b + 2)) {
      return factor * this.betaContinuedFraction(a, b, x) / a;
    }
    return 1 - factor * this.betaContinuedFraction(b, a, 1 - x) / b;
  }

  private betaContinuedFraction(a: number, b: number, x: number): number {
    const maxIterations = 200;
    const epsilon = 3e-14;
    const floor = 1e-300;
    const sum = a + b;
    const aPlusOne = a + 1;
    const aMinusOne = a - 1;
    let c = 1;
    let d = 1 - sum * x / aPlusOne;
    if (Math.abs(d) < floor) d = floor;
    d = 1 / d;
    let result = d;

    for (let iteration = 1; iteration <= maxIterations; iteration++) {
      const twice = 2 * iteration;
      let coefficient = iteration * (b - iteration) * x / ((aMinusOne + twice) * (a + twice));
      d = 1 + coefficient * d;
      if (Math.abs(d) < floor) d = floor;
      c = 1 + coefficient / c;
      if (Math.abs(c) < floor) c = floor;
      d = 1 / d;
      result *= d * c;

      coefficient = -(a + iteration) * (sum + iteration) * x / ((a + twice) * (aPlusOne + twice));
      d = 1 + coefficient * d;
      if (Math.abs(d) < floor) d = floor;
      c = 1 + coefficient / c;
      if (Math.abs(c) < floor) c = floor;
      d = 1 / d;
      const delta = d * c;
      result *= delta;
      if (Math.abs(delta - 1) < epsilon) return result;
    }
    throw new ServiceUnavailableException('Student t significance calculation did not converge');
  }

  private logGamma(value: number): number {
    const coefficients = [
      676.5203681218851,
      -1259.1392167224028,
      771.3234287776531,
      -176.6150291621406,
      12.507343278686905,
      -0.13857109526572012,
      9.984369578019572e-6,
      1.5056327351493116e-7,
    ];
    if (value < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * value)) - this.logGamma(1 - value);
    const shifted = value - 1;
    let sum = 0.99999999999980993;
    for (let i = 0; i < coefficients.length; i++) sum += coefficients[i] / (shifted + i + 1);
    const t = shifted + coefficients.length - 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(sum);
  }

  private async configureABTestRouting(test: ABTestConfig): Promise<void> {
    throw new ServiceUnavailableException('A/B traffic routing adapter is not configured; the test was not started');
  }

  private async removeABTestRouting(test: ABTestConfig): Promise<void> {
    throw new ServiceUnavailableException('A/B traffic routing adapter is not configured; the test status was not changed');
  }

  private async getModelMetrics(
    modelVersionId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<Record<string, number[]>> {
    throw new ServiceUnavailableException('Model metrics adapter is not configured; A/B results are unavailable');
  }

  private async getABTest(organizationId: string, testId: string): Promise<ABTestConfig> {
    const result = await this.ds.query(
      `SELECT t.*
       FROM mlops_ab_tests t
       JOIN mlops_model_versions a ON a.id = t.model_a_version_id
       JOIN mlops_models am ON am.id = a.model_id
       JOIN mlops_model_versions b ON b.id = t.model_b_version_id
       JOIN mlops_models bm ON bm.id = b.model_id
       WHERE t.id = $1 AND am.organization_id = $2 AND bm.organization_id = $2`,
      [testId, organizationId],
    );
    if (!result.length) throw new NotFoundException('A/B test not found');
    return this.mapABTest(result[0]);
  }

  // ============================================================
  // Monitoring
  // ============================================================

  async configureMonitoring(
    organizationId: string,
    modelVersionId: string,
    config: ModelMonitoringConfig,
    userId: string,
  ): Promise<ModelMonitoringConfig> {
    await this.getModelVersionById(organizationId, modelVersionId);
    if (!config || config.model_version_id !== modelVersionId || !Array.isArray(config.metrics) ||
        !Array.isArray(config.alerts) || !Array.isArray(config.performance_thresholds)) {
      throw new BadRequestException('Monitoring configuration must match the model version and include valid metric, alert, and threshold arrays');
    }
    await this.ds.query(
      `INSERT INTO mlops_monitoring_configs (model_version_id, config, created_by, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (model_version_id) DO UPDATE SET config = $2, updated_at = $4`,
      [modelVersionId, JSON.stringify(config), userId, new Date()],
    );

    return config;
  }

  async getMonitoringConfig(modelVersionId: string): Promise<ModelMonitoringConfig | null> {
    const result = await this.ds.query(
      `SELECT config FROM mlops_monitoring_configs WHERE model_version_id = $1`,
      [modelVersionId],
    );
    return result[0]?.config || null;
  }

  async checkDataDrift(
    modelVersionId: string,
    referenceDatasetId: string,
    currentDatasetId: string,
    features: string[],
  ): Promise<Record<string, { drift_detected: boolean; score: number; method: string }>> {
    if (!modelVersionId || !referenceDatasetId || !currentDatasetId || !Array.isArray(features) || !features.length ||
        features.some(feature => typeof feature !== 'string' || !feature.trim())) {
      throw new BadRequestException('Model version, both dataset IDs, and at least one feature are required for data-drift analysis');
    }
    throw new ServiceUnavailableException('Data-drift analysis requires a configured dataset statistics adapter');
  }

  async checkConceptDrift(
    modelVersionId: string,
    feature: string,
    windowSize: number,
  ): Promise<{ drift_detected: boolean; p_value: number; method: string }> {
    if (!modelVersionId || typeof feature !== 'string' || !feature.trim() || !Number.isInteger(windowSize) || windowSize < 2) {
      throw new BadRequestException('Concept-drift analysis requires a model version, feature, and windowSize of at least 2');
    }
    throw new ServiceUnavailableException('Concept-drift analysis requires a configured prediction telemetry adapter');
  }

  // ============================================================
  // Lineage
  // ============================================================

  async getModelLineage(modelVersionId: string): Promise<ModelLineage> {
    // Build lineage graph
    return {
      model_version_id: modelVersionId,
      upstream: [],
      downstream: [],
      transformations: [],
    };
  }

  async recordLineage(
    modelVersionId: string,
    transformation: Omit<LineageTransformation, 'id' | 'timestamp'>,
  ): Promise<LineageTransformation> {
    const lineage: LineageTransformation = {
      id: `lineage_${Date.now()}`,
      ...transformation,
      timestamp: new Date(),
    };

    await this.ds.query(
      `INSERT INTO mlops_lineage (model_version_id, transformation) VALUES ($1, $2)`,
      [modelVersionId, JSON.stringify(lineage)],
    );

    return lineage;
  }

  // ============================================================
  // Helpers
  // ============================================================

  private async getArtifactInfo(
    artifactPath: string,
    sizeBytes: number | undefined,
    checksum: string | undefined,
  ): Promise<{ sizeBytes: number; checksum: string }> {
    if (typeof artifactPath !== 'string' || !artifactPath.trim()) {
      throw new BadRequestException('artifact_path is required');
    }
    if (typeof sizeBytes !== 'number' || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 ||
        typeof checksum !== 'string' || !/^[a-f\d]{64}$/i.test(checksum)) {
      throw new ServiceUnavailableException('Provide artifact_size_bytes and a SHA-256 artifact_sha256, or configure an artifact-store adapter');
    }
    return { sizeBytes, checksum: checksum.toLowerCase() };
  }

  private async inferSignature(artifactPath: string, modelType: ModelType): Promise<ModelSignature> {
    throw new ServiceUnavailableException(`Automatic signature inference for ${modelType} requires a configured model runtime`);
  }

  private inferFlavor(modelType: ModelType): ModelFlavor {
    const flavors: Record<ModelType, ModelFlavor> = {
      [ModelType.SKLEARN]: { framework: 'sklearn', framework_version: '1.3.0', python_version: '3.10', dependencies: ['scikit-learn'] },
      [ModelType.XGBOOST]: { framework: 'xgboost', framework_version: '2.0.0', python_version: '3.10', dependencies: ['xgboost'] },
      [ModelType.LIGHTGBM]: { framework: 'lightgbm', framework_version: '4.0.0', python_version: '3.10', dependencies: ['lightgbm'] },
      [ModelType.CATBOOST]: { framework: 'catboost', framework_version: '1.2.0', python_version: '3.10', dependencies: ['catboost'] },
      [ModelType.PYTORCH]: { framework: 'pytorch', framework_version: '2.0.0', python_version: '3.10', dependencies: ['torch'] },
      [ModelType.TENSORFLOW]: { framework: 'tensorflow', framework_version: '2.13.0', python_version: '3.10', dependencies: ['tensorflow'] },
      [ModelType.ONNX]: { framework: 'onnx', framework_version: '1.14.0', python_version: '3.10', dependencies: ['onnxruntime'] },
      [ModelType.CUSTOM]: { framework: 'custom', framework_version: '1.0.0', python_version: '3.10', dependencies: [] },
      [ModelType.GNN]: { framework: 'pytorch_geometric', framework_version: '2.3.0', python_version: '3.10', dependencies: ['torch', 'torch_geometric'] },
      [ModelType.LLM_FINETUNED]: { framework: 'huggingface', framework_version: '4.33.0', python_version: '3.10', dependencies: ['transformers', 'peft'] },
    };
    return flavors[modelType] || flavors[ModelType.CUSTOM];
  }

  private async getModelVersionById(organizationId: string, versionId: string): Promise<ModelVersion> {
    const result = await this.ds.query(
      `SELECT mv.* FROM mlops_model_versions mv
       JOIN mlops_models m ON mv.model_id = m.id
       WHERE mv.id = $1 AND m.organization_id = $2`,
      [versionId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Model version not found');
    return this.mapModelVersion(result[0]);
  }

  private mapModel(row: any): ModelRegistry {
    return {
      ...row,
      tags: this.parseJson(row.tags, []),
      labels: this.parseJson(row.labels, {}),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }

  private mapModelVersion(row: any): ModelVersion {
    return {
      ...row,
      metrics: this.parseJson(row.metrics, {}),
      params: this.parseJson(row.params, {}),
      tags: this.parseJson(row.tags, {}),
      signature: this.parseJson(row.signature, {}),
      flavor: this.parseJson(row.flavor, {}),
      aliases: this.parseJson(row.aliases, []),
      deployment_status: row.deployment_status ? this.parseJson(row.deployment_status, undefined) : undefined,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }

  private mapExperiment(row: any): Experiment {
    return {
      ...row,
      tags: this.parseJson(row.tags, {}),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }

  private mapRun(row: any): Run {
    return {
      ...row,
      parameters: this.parseJson(row.parameters, {}),
      metrics: this.parseJson(row.metrics, {}),
      tags: this.parseJson(row.tags, {}),
      start_time: new Date(row.start_time),
      end_time: row.end_time ? new Date(row.end_time) : undefined,
    };
  }

  private parseJson<T>(value: unknown, fallback: T): T {
    if (value == null) return fallback;
    if (typeof value !== 'string') return value as T;
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }

  private mapDeployment(row: any): ModelDeployment {
    return {
      ...row,
      config: JSON.parse(row.config || '{}'),
      status: JSON.parse(row.status || '{}'),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }

  private mapABTest(row: any): ABTestConfig {
    return {
      ...row,
      success_metrics: JSON.parse(row.success_metrics || '[]'),
      start_time: new Date(row.start_time),
      end_time: row.end_time ? new Date(row.end_time) : undefined,
      created_at: new Date(row.created_at),
    };
  }
}
