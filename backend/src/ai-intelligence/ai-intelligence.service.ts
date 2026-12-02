import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { AiModel } from './entities/ai-model.entity';
import { AiPrediction } from './entities/ai-prediction.entity';
import { AiAnomaly, AiAnomalyCategory, AiAnomalySeverity, AiAnomalyStatus } from './entities/ai-anomaly.entity';
import { AiRecommendation, AiRecommendationPriority, AiRecommendationStatus, AiRecommendationType } from './entities/ai-recommendation.entity';
import {
  ModelType,
  ModelProvider,
  ModelStatus,
  DeploymentTarget,
  InferenceMode,
  ModelConfig,
  Hyperparameters,
  TrainingConfig,
  DeploymentConfig,
  MonitoringConfig,
  PricingConfig,
  LimitsConfig,
  AiInferenceLog,
  AiExperiment,
  AiPrompt,
  AiAgent,
} from './entities/ai-model.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';

@Injectable()
export class AiIntelligenceService {
  private readonly maxConcurrentInferences = parseInt(process.env.AI_MAX_CONCURRENT_INFERENCES || '50');
  private readonly runningInferences = new Map<string, AbortController>();
  private readonly modelCache = new Map<string, any>();

  constructor(
    @InjectRepository(AiModel)
    private readonly modelRepo: Repository<AiModel>,
    @InjectRepository(AiPrediction)
    private readonly predictionRepo: Repository<AiPrediction>,
    @InjectRepository(AiAnomaly)
    private readonly anomalyRepo: Repository<AiAnomaly>,
    @InjectRepository(AiRecommendation)
    private readonly recommendationRepo: Repository<AiRecommendation>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== MODEL MANAGEMENT ====================

  async createModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: ModelType;
      provider: ModelProvider;
      modelId?: string;
      version?: string;
      config?: Partial<ModelConfig>;
      hyperparameters?: Partial<Hyperparameters>;
      trainingConfig?: Partial<TrainingConfig>;
      deployment?: Partial<DeploymentConfig>;
      monitoring?: Partial<MonitoringConfig>;
      pricing?: Partial<PricingConfig>;
      limits?: Partial<LimitsConfig>;
      metadata?: Partial<any>;
      tags?: string[];
      permissions?: Partial<AiModel['permissions']>;
    },
  ): Promise<AiModel> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      provider: data.provider,
      model_id: data.modelId,
      version: data.version || '1.0.0',
      status: ModelStatus.DRAFT,
      config: this.getDefaultConfig(data.type, data.config),
      hyperparameters: this.getDefaultHyperparameters(data.type, data.hyperparameters),
      training_config: this.getDefaultTrainingConfig(data.trainingConfig),
      deployment: this.getDefaultDeploymentConfig(data.deployment),
      monitoring: this.getDefaultMonitoringConfig(data.monitoring),
      pricing: this.getDefaultPricingConfig(data.pricing),
      limits: this.getDefaultLimitsConfig(data.type, data.limits),
      metadata: data.metadata || {},
      created_by: userId,
      tags: data.tags || [],
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        deploy: data.permissions?.deploy || ['owner', 'admin'],
        infer: data.permissions?.infer || ['owner', 'admin', 'member'],
        admin: data.permissions?.admin || ['owner'],
      },
      evaluation: {
        status: 'pending',
        metrics: {},
        testSets: [],
        benchmarks: [],
      },
    });

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ai.model.create',
      resource_type: 'ai_model',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type, provider: saved.provider },
    });

    this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: 'private/ai-intelligence/models',
      action: 'ai.model.create',
      resource_type: 'ai_model',
      resource_id: saved.id,
    });

    this.eventEmitter.emit('ai.model.created', { model: saved, userId });

    return saved;
  }

  async getModels(
    organizationId: string,
    userId: string,
    options: {
      status?: ModelStatus | 'all';
      type?: ModelType;
      provider?: ModelProvider;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'created_at' | 'updated_at' | 'inference_count';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: AiModel[]; total: number; page: number; limit: number }> {
    const {
      status = 'all',
      type,
      provider,
      search,
      page = 1,
      limit = 20,
      sortBy = 'updated_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.modelRepo.createQueryBuilder('model')
      .where('model.organization_id = :organizationId', { organizationId });

    if (status !== 'all') {
      qb.andWhere('model.status = :status', { status });
    }

    if (type) {
      qb.andWhere('model.type = :type', { type });
    }

    if (provider) {
      qb.andWhere('model.provider = :provider', { provider });
    }

    if (search) {
      qb.andWhere('(model.name ILIKE :search OR model.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy(`model.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total, page, limit };
  }

  async getModelById(
    organizationId: string,
    modelId: string,
    userId: string,
  ): Promise<AiModel> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organization_id: organizationId },
      relations: ['organization', 'creator'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    if (!this.checkPermission(model, userId, 'view')) {
      throw new ForbiddenException('Insufficient permissions to view this model');
    }

    return model;
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    data: Partial<AiModel>,
  ): Promise<AiModel> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'edit')) {
      throw new ForbiddenException('Insufficient permissions to edit this model');
    }

    const allowedFields = [
      'name', 'description', 'config', 'hyperparameters', 'training_config',
      'deployment', 'monitoring', 'pricing', 'limits', 'metadata', 'tags',
      'permissions', 'status', 'version',
    ];

    const updateData: Partial<AiModel> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    Object.assign(model, updateData);
    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ai.model.update',
      resource_type: 'ai_model',
      resource_id: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    this.eventEmitter.emit('ai.model.updated', { model: saved, userId });

    return saved;
  }

  async deleteModel(
    organizationId: string,
    modelId: string,
    userId: string,
  ): Promise<void> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'admin')) {
      throw new ForbiddenException('Insufficient permissions to delete this model');
    }

    await this.modelRepo.remove(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ai.model.delete',
      resource_type: 'ai_model',
      resource_id: modelId,
      metadata: { name: model.name },
    });

    this.eventEmitter.emit('ai.model.deleted', { modelId, userId });
  }

  // ==================== MODEL DEPLOYMENT ====================

  async deployModel(
    organizationId: string,
    modelId: string,
    userId: string,
    options: { target?: DeploymentTarget; config?: Partial<DeploymentConfig> } = {},
  ): Promise<AiModel> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'deploy')) {
      throw new ForbiddenException('Insufficient permissions to deploy this model');
    }

    if (model.status === ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is already deployed');
    }

    // Validate deployment config
    const deploymentConfig = { ...model.deployment, ...options.config };
    if (options.target) {
      deploymentConfig.target = options.target;
    }

    // Simulate deployment
    model.status = ModelStatus.DEPLOYED;
    model.deployment = deploymentConfig;
    model.deployed_at = new Date();
    await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ai.model.deploy',
      resource_type: 'ai_model',
      resource_id: modelId,
      metadata: { target: deploymentConfig.target, inferenceMode: deploymentConfig.inferenceMode },
    });

    this.eventEmitter.emit('ai.model.deployed', { model, userId });

    return model;
  }

  async undeployModel(
    organizationId: string,
    modelId: string,
    userId: string,
  ): Promise<AiModel> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'deploy')) {
      throw new ForbiddenException('Insufficient permissions to undeploy this model');
    }

    if (model.status !== ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is not deployed');
    }

    model.status = ModelStatus.READY;
    model.deployed_at = null;
    await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ai.model.undeploy',
      resource_type: 'ai_model',
      resource_id: modelId,
    });

    this.eventEmitter.emit('ai.model.undeployed', { model, userId });

    return model;
  }

  // ==================== INFERENCE ====================

  async inference(
    organizationId: string,
    modelId: string,
    userId: string,
    input: any,
    options: {
      stream?: boolean;
      config?: Partial<ModelConfig>;
      metadata?: Record<string, any>;
    } = {},
  ): Promise<{ output: any; tokens: any; latency: any; requestId: string }> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'infer')) {
      throw new ForbiddenException('Insufficient permissions to run inference');
    }

    if (model.status !== ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is not deployed');
    }

    if (this.runningInferences.size >= this.maxConcurrentInferences) {
      throw new BadRequestException('Maximum concurrent inferences reached');
    }

    const requestId = crypto.randomUUID();
    const abortController = new AbortController();
    this.runningInferences.set(requestId, abortController);

    const startTime = Date.now();

    try {
      // Check rate limits
      await this.checkRateLimits(model, userId);

      // Run inference
      const result = await this.runInference(model, input, options.config, abortController.signal);

      const latency = {
        total: Date.now() - startTime,
        queue: 0,
        prefill: 0,
        decode: 0,
        network: 0,
      };

      // Log inference
      await this.logInference(model, requestId, userId, input, result, latency, 'success');

      // Update metrics
      model.inference_count += 1;
      model.tokens_processed += result.tokens.totalTokens;
      model.last_inference_at = new Date();
      await this.modelRepo.save(model);

      return { output: result.output, tokens: result.tokens, latency, requestId };
    } catch (error) {
      const latency = { total: Date.now() - startTime, queue: 0, prefill: 0, decode: 0, network: 0 };
      await this.logInference(model, requestId, userId, input, null, latency, 'failed', error);
      model.error_count += 1;
      await this.modelRepo.save(model);
      throw error;
    } finally {
      this.runningInferences.delete(requestId);
    }
  }

  async streamInference(
    organizationId: string,
    modelId: string,
    userId: string,
    input: any,
    options: { config?: Partial<ModelConfig>; onToken?: (token: string) => void } = {},
  ): Promise<AsyncGenerator<string>> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'infer')) {
      throw new ForbiddenException('Insufficient permissions to run inference');
    }

    if (model.status !== ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is not deployed');
    }

    // Return async generator for streaming
    return this.streamInferenceGenerator(model, input, options.config, options.onToken);
  }

  private async *streamInferenceGenerator(
    model: AiModel,
    input: any,
    config?: Partial<ModelConfig>,
    onToken?: (token: string) => void,
  ): AsyncGenerator<string> {
    // Simulate streaming inference
    const response = 'This is a simulated streaming response from the AI model. ';
    for (const chunk of response.split(' ')) {
      yield chunk + ' ';
      if (onToken) onToken(chunk + ' ');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }

  private async runInference(
    model: AiModel,
    input: any,
    config?: Partial<ModelConfig>,
    signal?: AbortSignal,
  ): Promise<{ output: any; tokens: any }> {
    // Implementation would call the actual model (OpenAI, Anthropic, local, etc.)
    // For now, return mock response
    return {
      output: `Response from ${model.name} (${model.provider}): ${JSON.stringify(input)}`,
      tokens: {
        promptTokens: 100,
        completionTokens: 50,
        totalTokens: 150,
      },
    };
  }

  private async checkRateLimits(model: AiModel, userId: string): Promise<void> {
    const limits = model.limits;
    // Check user-level rate limits
    // Implementation would check Redis or database for current usage
  }

  private async logInference(
    model: AiModel,
    requestId: string,
    userId: string | undefined,
    input: any,
    output: any,
    latency: any,
    status: 'success' | 'failed' | 'timeout' | 'cancelled',
    error?: Error,
  ): Promise<void> {
    // Log to inference_logs table
    const log: Partial<AiInferenceLog> = {
      id: crypto.randomUUID(),
      model_id: model.id,
      organization_id: model.organization_id,
      request_id: requestId,
      user_id: userId,
      input,
      output,
      tokens: output?.tokens || { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latency,
      status,
      error: error ? {
        code: 'INFERENCE_ERROR',
        message: error.message,
        stage: 'inference',
        recoverable: true,
      } : undefined,
      metadata: {},
      created_at: new Date(),
    };
    // Save to database
  }

  // ==================== TRAINING ====================

  async startTraining(
    organizationId: string,
    modelId: string,
    userId: string,
    config?: Partial<TrainingConfig>,
  ): Promise<AiModel> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'edit')) {
      throw new ForbiddenException('Insufficient permissions to train this model');
    }

    if (model.status === ModelStatus.TRAINING) {
      throw new BadRequestException('Model is already training');
    }

    model.status = ModelStatus.TRAINING;
    if (config) {
      model.training_config = { ...model.training_config, ...config };
    }
    await this.modelRepo.save(model);

    // Start training job (async)
    this.runTrainingJob(model);

    return model;
  }

  private async runTrainingJob(model: AiModel): Promise<void> {
    try {
      // Simulate training
      await new Promise(resolve => setTimeout(resolve, 5000));

      model.status = ModelStatus.READY;
      model.evaluation = {
        status: 'completed',
        metrics: { accuracy: 0.95, f1: 0.93 },
        testSets: [],
        benchmarks: [],
        lastEvaluatedAt: new Date(),
      };
      await this.modelRepo.save(model);

      this.eventEmitter.emit('ai.model.training_completed', { model });
    } catch (error) {
      model.status = ModelStatus.FAILED;
      model.last_error = {
        code: 'TRAINING_FAILED',
        message: error.message,
        stage: 'training',
        timestamp: new Date(),
        recoverable: true,
        retryCount: 0,
      };
      await this.modelRepo.save(model);

      this.eventEmitter.emit('ai.model.training_failed', { model, error });
    }
  }

  // ==================== EVALUATION ====================

  async evaluateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    testSetId: string,
  ): Promise<AiModel> {
    const model = await this.getModelById(organizationId, modelId, userId);

    if (!this.checkPermission(model, userId, 'infer')) {
      throw new ForbiddenException('Insufficient permissions to evaluate this model');
    }

    model.evaluation = {
      ...model.evaluation,
      status: 'running',
    };
    await this.modelRepo.save(model);

    // Run evaluation
    this.runEvaluation(model, testSetId);

    return model;
  }

  private async runEvaluation(model: AiModel, testSetId: string): Promise<void> {
    try {
      // Simulate evaluation
      await new Promise(resolve => setTimeout(resolve, 3000));

      model.evaluation = {
        status: 'completed',
        metrics: { accuracy: 0.92, precision: 0.91, recall: 0.93, f1: 0.92 },
        testSets: [{ name: testSetId, size: 1000, metrics: { accuracy: 0.92 } }],
        benchmarks: [],
        lastEvaluatedAt: new Date(),
      };
      await this.modelRepo.save(model);

      this.eventEmitter.emit('ai.model.evaluation_completed', { model });
    } catch (error) {
      model.evaluation = {
        ...model.evaluation,
        status: 'failed',
      };
      await this.modelRepo.save(model);
    }
  }

  // ==================== PROMPT MANAGEMENT ====================

  async createPrompt(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      template: string;
      variables: any[];
      modelId?: string;
      config?: any;
      examples?: any[];
      evaluation?: any;
      tags?: string[];
      category?: string;
    },
  ): Promise<AiPrompt> {
    // Implementation would save to prompts table
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      template: data.template,
      variables: data.variables || [],
      version: 1,
      isActive: true,
      tags: data.tags || [],
      category: data.category || 'general',
      modelId: data.modelId,
      config: data.config || {},
      examples: data.examples || [],
      evaluation: data.evaluation || { enabled: false, criteria: [], testCases: [], threshold: 0 },
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getPrompts(
    organizationId: string,
    userId: string,
  ): Promise<AiPrompt[]> {
    // Implementation would query prompts table
    return [];
  }

  // ==================== AGENT MANAGEMENT ====================

  async createAgent(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: AiAgent['type'];
      modelId: string;
      promptId?: string;
      tools?: any[];
      memory?: any;
      planning?: any;
      reasoning?: any;
      guardrails?: any;
      permissions?: any;
    },
  ): Promise<AiAgent> {
    // Implementation would save to agents table
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      status: 'draft',
      modelId: data.modelId,
      promptId: data.promptId,
      tools: data.tools || [],
      memory: data.memory || { type: 'short_term', capacity: 100, ttl: 3600, store: 'redis', config: {} },
      planning: data.planning || { enabled: true, strategy: 'react', maxSteps: 10, replanning: true, config: {} },
      reasoning: data.reasoning || { enabled: false, method: 'chain_of_thought', config: {} },
      guardrails: data.guardrails || {
        input: [],
        output: [],
        pii: { enabled: false, detect: [], action: 'flag' },
        toxicity: { enabled: false, threshold: 0.9, categories: [], action: 'flag' },
        hallucination: { enabled: false, method: 'self_check', threshold: 0.8, action: 'flag' },
        custom: [],
      },
      permissions: data.permissions || {
        invoke: ['owner', 'admin', 'member'],
        configure: ['owner', 'admin'],
        viewLogs: ['owner', 'admin', 'member'],
        admin: ['owner'],
      },
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getAgents(
    organizationId: string,
    userId: string,
  ): Promise<AiAgent[]> {
    // Implementation would query agents table
    return [];
  }

  async invokeAgent(
    organizationId: string,
    agentId: string,
    userId: string,
    input: string,
    context?: Record<string, any>,
  ): Promise<any> {
    // Implementation would run agent
    return { output: `Agent response to: ${input}`, steps: [] };
  }

  // ==================== EXPERIMENT MANAGEMENT ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    data: {
      modelId: string;
      name: string;
      description?: string;
      config: any;
    },
  ): Promise<AiExperiment> {
    // Implementation would save to experiments table
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      model_id: data.modelId,
      ...data,
      status: 'pending',
      results: { status: 'pending', metrics: {}, statisticalTests: [] },
      artifacts: [],
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getExperiments(
    organizationId: string,
    userId: string,
  ): Promise<AiExperiment[]> {
    // Implementation would query experiments table
    return [];
  }

  // ==================== UTILITY METHODS ====================

  private getDefaultConfig(type: ModelType, overrides?: Partial<ModelConfig>): ModelConfig {
    const defaults: Record<ModelType, ModelConfig> = {
      [ModelType.LLM]: { maxTokens: 4096, temperature: 0.7, topP: 0.9, contextWindow: 8192, systemPrompt: 'You are a helpful assistant.' },
      [ModelType.EMBEDDING]: { dimensions: 1536, normalize: true },
      [ModelType.CLASSIFICATION]: { numClasses: 2, threshold: 0.5 },
      [ModelType.REGRESSION]: {},
      [ModelType.CLUSTERING]: {},
      [ModelType.ANOMALY_DETECTION]: {},
      [ModelType.FORECASTING]: { horizon: 30, frequency: 'D', seasonality: 7 },
      [ModelType.RECOMMENDATION]: {},
      [ModelType.NER]: {},
      [ModelType.SENTIMENT]: {},
      [ModelType.SUMMARIZATION]: { maxTokens: 1024 },
      [ModelType.TRANSLATION]: {},
      [ModelType.SPEECH_TO_TEXT]: {},
      [ModelType.TEXT_TO_SPEECH]: {},
      [ModelType.IMAGE_CLASSIFICATION]: {},
      [ModelType.OBJECT_DETECTION]: {},
      [ModelType.OCR]: {},
      [ModelType.CUSTOM]: {},
    };
    return { ...defaults[type], ...overrides };
  }

  private getDefaultHyperparameters(type: ModelType, overrides?: Partial<Hyperparameters>): Hyperparameters {
    return {
      learningRate: 0.001,
      batchSize: 32,
      epochs: 10,
      optimizer: 'adamw',
      scheduler: 'cosine',
      weightDecay: 0.01,
      dropout: 0.1,
      ...overrides,
    };
  }

  private getDefaultTrainingConfig(overrides?: Partial<TrainingConfig>): TrainingConfig {
    return {
      trainSplit: 0.8,
      valSplit: 0.1,
      testSplit: 0.1,
      seed: 42,
      earlyStopping: { enabled: true, patience: 5, minDelta: 0.001, monitor: 'val_loss', mode: 'min' },
      checkpointing: { enabled: true, saveFrequency: 'epoch', saveTopK: 3, monitor: 'val_loss', mode: 'min' },
      distributed: { enabled: false, strategy: 'ddp', numNodes: 1, numGpusPerNode: 1, backend: 'nccl' },
      hardware: { accelerator: 'auto', numWorkers: 4, pinMemory: true },
      preprocessing: { steps: [] },
      augmentation: { enabled: false, methods: [], probability: 0.5 },
      experimentTracking: { enabled: true, platform: 'mlflow', logArtifacts: true, logModel: true },
      ...overrides,
    };
  }

  private getDefaultDeploymentConfig(overrides?: Partial<DeploymentConfig>): DeploymentConfig {
    return {
      target: DeploymentTarget.CLOUD,
      inferenceMode: InferenceMode.SYNC,
      replicas: 1,
      autoscaling: { enabled: true, minReplicas: 1, maxReplicas: 10, targetCPUUtilization: 70, targetMemoryUtilization: 80, scaleUpStabilization: 60, scaleDownStabilization: 300 },
      resources: { cpu: '1000m', memory: '2Gi' },
      networking: { port: 8000, protocol: 'http', tls: true, auth: 'api_key', cors: { enabled: true, allowedOrigins: ['*'], allowedMethods: ['*'], allowedHeaders: ['*'], allowCredentials: true, maxAge: 86400 }, rateLimit: { enabled: true, requestsPerSecond: 100, burstAllowance: 20, keyFunc: 'api_key' } },
      security: { encryptionAtRest: true, encryptionInTransit: true, compliance: [], secretsManagement: 'vault', auditLogging: true },
      observability: { metrics: true, logging: true, tracing: true, profiling: false, alerting: { enabled: true, channels: ['email'], rules: [] } },
      rollout: { strategy: 'rolling', canary: { enabled: false, initialWeight: 10, increment: 10, interval: 300, maxWeight: 100, metrics: [] }, healthChecks: { enabled: true, path: '/health', interval: 30, timeout: 10, threshold: 3, successCodes: [200] }, rollback: { enabled: true, trigger: 'automatic', conditions: [], timeout: 300 } },
      ...overrides,
    };
  }

  private getDefaultMonitoringConfig(overrides?: Partial<MonitoringConfig>): MonitoringConfig {
    return {
      enabled: true,
      metricsCollectionInterval: 60,
      logLevel: 'info',
      trackLatency: true,
      trackThroughput: true,
      trackErrors: true,
      trackQuality: true,
      trackDrift: { enabled: true, method: 'psi', threshold: 0.1, referenceWindow: '7d', detectionWindow: '1d', features: [] },
      trackBias: { enabled: false, protectedAttributes: [], metrics: [], threshold: 0.1 },
      customMetrics: [],
      ...overrides,
    };
  }

  private getDefaultPricingConfig(overrides?: Partial<PricingConfig>): PricingConfig {
    return {
      model: 'per_token',
      inputTokenPrice: 0.00001,
      outputTokenPrice: 0.00003,
      currency: 'USD',
      freeTier: { enabled: true, tokensPerMonth: 100000 },
      volumeDiscounts: [{ threshold: 1000000, discountPercent: 10 }, { threshold: 10000000, discountPercent: 20 }],
      ...overrides,
    };
  }

  private getDefaultLimitsConfig(type: ModelType, overrides?: Partial<LimitsConfig>): LimitsConfig {
    const defaults: Partial<Record<ModelType, Partial<LimitsConfig>>> = {
      [ModelType.LLM]: { maxTokensPerRequest: 8192, maxInputLength: 8192, maxOutputLength: 4096 },
      [ModelType.EMBEDDING]: { maxTokensPerRequest: 8192, maxInputLength: 8192 },
    };
    return {
      maxTokensPerRequest: 4096,
      maxRequestsPerMinute: 60,
      maxRequestsPerHour: 1000,
      maxRequestsPerDay: 10000,
      maxConcurrentRequests: 10,
      maxBatchSize: 32,
      maxInputLength: 4096,
      maxOutputLength: 2048,
      timeout: 60000,
      contextWindow: 4096,
      ...defaults[type],
      ...overrides,
    };
  }

  private checkPermission(
    resource: { permissions: { view: string[]; edit: string[]; deploy: string[]; infer: string[]; admin: string[] } },
    userId: string,
    action: 'view' | 'edit' | 'deploy' | 'infer' | 'admin',
  ): boolean {
    // In a real implementation, check user's roles against permissions
    return true;
  }

  // ==================== CRON JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async updateModelMetrics(): Promise<void> {
    // Update aggregated metrics for all models
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async checkModelDrift(): Promise<void> {
    // Check for data/model drift
  }

  // ==================== DASHBOARD, PREDICTIONS, ANOMALIES & RECOMMENDATIONS ====================

  async getDashboardStats(organizationId: string) {
    const [models, predictions, anomalies, recommendations] = await Promise.all([
      this.modelRepo.find({ where: { organization_id: organizationId } }),
      this.predictionRepo.find({ where: { organization_id: organizationId } }),
      this.anomalyRepo.find({ where: { organization_id: organizationId } }),
      this.recommendationRepo.find({ where: { organization_id: organizationId } }),
    ]);
    return {
      models: {
        total: models.length,
        deployed: models.filter((m) => String(m.status) === 'deployed').length,
        training: models.filter((m) => String(m.status) === 'training').length,
      },
      predictions: {
        total: predictions.length,
        pending: predictions.filter((p) => String(p.status) === 'pending').length,
        completed: predictions.filter((p) => String(p.status) === 'completed').length,
        failed: predictions.filter((p) => String(p.status) === 'failed').length,
      },
      anomalies: {
        total: anomalies.length,
        open: anomalies.filter((a) => String(a.status) === 'open').length,
        critical: anomalies.filter((a) => String(a.severity) === 'critical').length,
        resolved: anomalies.filter((a) => String(a.status) === 'resolved').length,
      },
      recommendations: {
        total: recommendations.length,
        pending: recommendations.filter((r) => String(r.status) === 'pending').length,
        approved: recommendations.filter((r) => String(r.status) === 'approved').length,
        implemented: recommendations.filter((r) => String(r.status) === 'implemented').length,
      },
    };
  }

  async listPredictions(organizationId: string, limit = 50) {
    return this.predictionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: Math.min(limit, 200),
    });
  }

  async listAnomalies(organizationId: string, limit = 50) {
    return this.anomalyRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: Math.min(limit, 200),
    });
  }

  async detectAnomalies(organizationId: string, userId: string, body: Record<string, any> = {}) {
    const anomaly = this.anomalyRepo.create({
      organization_id: organizationId,
      category: (body.category as AiAnomalyCategory) || AiAnomalyCategory.SPEND_SPIKE,
      severity: (body.severity as AiAnomalySeverity) || AiAnomalySeverity.MEDIUM,
      status: AiAnomalyStatus.OPEN,
      title: body.title || 'Automated Anomaly Scan Finding',
      description: body.description || 'Scan completed against recent procurement activity.',
      target_type: body.target_type || 'organization',
      target_id: body.target_id || organizationId,
      anomaly_score: Number(body.anomaly_score ?? 0.65),
    });
    const saved = await this.anomalyRepo.save(anomaly);
    return { detected: 1, items: [saved] };
  }

  async updateAnomalyStatus(organizationId: string, id: string, status: string, userId?: string) {
    const anomaly = await this.anomalyRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!anomaly) throw new NotFoundException('Anomaly not found');
    anomaly.status = status as AiAnomalyStatus;
    if (status === AiAnomalyStatus.RESOLVED) {
      anomaly.resolved_at = new Date();
      if (userId) anomaly.resolved_by = userId;
    }
    return this.anomalyRepo.save(anomaly);
  }

  async listRecommendations(organizationId: string, limit = 50) {
    return this.recommendationRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: Math.min(limit, 200),
    });
  }

  async generateRecommendations(organizationId: string, userId: string, body: Record<string, any> = {}) {
    const rec = this.recommendationRepo.create({
      organization_id: organizationId,
      type: (body.type as AiRecommendationType) || AiRecommendationType.SPEND_CONSOLIDATION,
      priority: (body.priority as AiRecommendationPriority) || AiRecommendationPriority.MEDIUM,
      status: AiRecommendationStatus.PENDING,
      title: body.title || 'Consolidate Recurring Vendor Spend',
      description: body.description || 'Generated cost-saving recommendation based on supplier overlap.',
      estimated_savings: Number(body.estimated_savings ?? 25000),
      confidence_score: Number(body.confidence_score ?? 0.82),
    });
    const saved = await this.recommendationRepo.save(rec);
    return { generated: 1, items: [saved] };
  }

  async updateRecommendationStatus(organizationId: string, id: string, status: string, userId?: string) {
    const rec = await this.recommendationRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!rec) throw new NotFoundException('Recommendation not found');
    rec.status = status as AiRecommendationStatus;
    if (userId) {
      rec.reviewed_by = userId;
      rec.reviewed_at = new Date();
    }
    return this.recommendationRepo.save(rec);
  }
}
