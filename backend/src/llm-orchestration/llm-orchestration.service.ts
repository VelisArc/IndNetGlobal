import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  LLMModelEntity,
  LLMProvider,
  LLMModelType,
  ModelPurpose,
  PromptTemplateEntity,
  PromptTemplateType,
  LLMChainEntity,
  ChainStep,
  ChainStepType,
  LLMExecutionEntity,
  ExecutionStatus,
  LLMUsageAnalyticsEntity,
  RAGKnowledgeBaseEntity,
  RAGDocumentEntity,
  LLMModelBenchmarkEntity,
  LLMEntities,
} from './entities/llm-orchestration.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { ConfigService } from '@nestjs/config';

interface LLMProviderClient {
  chatCompletion(params: ChatCompletionParams): Promise<ChatCompletionResult>;
  streamChatCompletion(params: ChatCompletionParams): AsyncIterable<ChatCompletionChunk>;
  getEmbeddings(texts: string[], modelId: string): Promise<number[][]>;
  countTokens(text: string, modelId: string): Promise<number>;
}

interface ChatCompletionParams {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  functions?: FunctionDefinition[];
  functionCall?: 'auto' | 'none' | { name: string };
  stream?: boolean;
  stop?: string[];
  responseFormat?: { type: 'json_object' | 'text' };
  seed?: number;
  user?: string;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'function' | 'tool';
  content: string | null;
  name?: string;
  functionCall?: {
    name: string;
    arguments: string;
  };
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface FunctionDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

interface ChatCompletionResult {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finishReason: string;
  }>;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  created: number;
}

interface ChatCompletionChunk {
  id: string;
  choices: Array<{
    index: number;
    delta: Partial<ChatMessage>;
    finishReason: string | null;
  }>;
}

@Injectable()
export class LLMOrchestrationService {
  private readonly logger = new Logger(LLMOrchestrationService.name);
  private readonly providerClients: Map<LLMProvider, LLMProviderClient> = new Map();
  private readonly runningExecutions: Map<string, AbortController> = new Map();
  private readonly rateLimiters: Map<string, { count: number; resetAt: number }> = new Map();
  private readonly encryptionKey: Buffer;

  constructor(
    @InjectRepository(LLMModelEntity)
    private readonly modelRepo: Repository<LLMModelEntity>,
    @InjectRepository(PromptTemplateEntity)
    private readonly templateRepo: Repository<PromptTemplateEntity>,
    @InjectRepository(LLMChainEntity)
    private readonly chainRepo: Repository<LLMChainEntity>,
    @InjectRepository(LLMExecutionEntity)
    private readonly executionRepo: Repository<LLMExecutionEntity>,
    @InjectRepository(LLMUsageAnalyticsEntity)
    private readonly analyticsRepo: Repository<LLMUsageAnalyticsEntity>,
    @InjectRepository(RAGKnowledgeBaseEntity)
    private readonly kbRepo: Repository<RAGKnowledgeBaseEntity>,
    @InjectRepository(RAGDocumentEntity)
    private readonly docRepo: Repository<RAGDocumentEntity>,
    @InjectRepository(LLMModelBenchmarkEntity)
    private readonly benchmarkRepo: Repository<LLMModelBenchmarkEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {
    this.encryptionKey = crypto.scryptSync(
      this.configService.get<string>('LLM_ENCRYPTION_KEY') || 'default-key-change-in-production',
      'salt',
      32,
    );
    this.initializeProviders();
  }

  private initializeProviders(): void {
    // Initialize provider clients (implementations would be in separate files)
    // this.providerClients.set(LLMProvider.OPENAI, new OpenAIClient(this.configService));
    // this.providerClients.set(LLMProvider.ANTHROPIC, new AnthropicClient(this.configService));
    // etc.
    this.logger.log('LLM Providers initialized');
  }

  // ==================== MODEL MANAGEMENT ====================

  async registerModel(
    organizationId: string,
    userId: string,
    data: {
      provider: LLMProvider;
      modelId: string;
      displayName: string;
      modelType: LLMModelType;
      purposes?: ModelPurpose[];
      maxTokens?: number;
      maxOutputTokens?: number;
      temperature?: number;
      topP?: number;
      frequencyPenalty?: number;
      presencePenalty?: number;
      supportsFunctions?: boolean;
      supportsVision?: boolean;
      supportsStreaming?: boolean;
      contextWindow?: number;
      costPer1kInputTokens?: number;
      costPer1kOutputTokens?: number;
      rateLimitRpm?: number;
      rateLimitTpm?: number;
      apiEndpoint?: string;
      apiKey?: string;
      deploymentName?: string;
      apiVersion?: string;
      customHeaders?: Record<string, string>;
      capabilities?: Record<string, any>;
      isDefault?: boolean;
      priority?: number;
    },
  ): Promise<LLMModelEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // If setting as default, unset other defaults for same purpose
    if (data.isDefault && data.purposes?.length) {
      await this.modelRepo.update(
        { organizationId, purposes: In(data.purposes), isDefault: true },
        { isDefault: false },
      );
    }

    const model = this.modelRepo.create({
      organizationId,
      provider: data.provider,
      modelId: data.modelId,
      displayName: data.displayName,
      modelType: data.modelType,
      purposes: data.purposes || [],
      maxTokens: data.maxTokens || 4096,
      maxOutputTokens: data.maxOutputTokens || 2048,
      temperature: data.temperature || 0.7,
      topP: data.topP || 1.0,
      frequencyPenalty: data.frequencyPenalty || 0,
      presencePenalty: data.presencePenalty || 0,
      supportsFunctions: data.supportsFunctions || false,
      supportsVision: data.supportsVision || false,
      supportsStreaming: data.supportsStreaming !== false,
      contextWindow: data.contextWindow || 4096,
      costPer1kInputTokens: data.costPer1kInputTokens || 0,
      costPer1kOutputTokens: data.costPer1kOutputTokens || 0,
      rateLimitRpm: data.rateLimitRpm || 60,
      rateLimitTpm: data.rateLimitTpm || 40000,
      apiEndpoint: data.apiEndpoint,
      apiKeyEncrypted: data.apiKey ? this.encrypt(data.apiKey) : null,
      deploymentName: data.deploymentName,
      apiVersion: data.apiVersion,
      customHeaders: data.customHeaders,
      capabilities: data.capabilities,
      isActive: true,
      isDefault: data.isDefault || false,
      priority: data.priority || 100,
      createdBy: userId,
    });

    const saved = await this.modelRepo.save(model);
    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.model.register',
      entityType: 'llm_model',
      entityId: saved.id,
      metadata: { provider: data.provider, modelId: data.modelId },
    });

    return saved;
  }

  async getModels(
    organizationId: string,
    filters?: {
      provider?: LLMProvider;
      modelType?: LLMModelType;
      purpose?: ModelPurpose;
      isActive?: boolean;
      isDefault?: boolean;
    },
  ): Promise<LLMModelEntity[]> {
    const query = this.modelRepo.createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId });

    if (filters?.provider) {
      query.andWhere('model.provider = :provider', { provider: filters.provider });
    }
    if (filters?.modelType) {
      query.andWhere('model.modelType = :modelType', { modelType: filters.modelType });
    }
    if (filters?.purpose) {
      query.andWhere(':purpose = ANY(model.purposes)', { purpose: filters.purpose });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('model.isActive = :isActive', { isActive: filters.isActive });
    }
    if (filters?.isDefault !== undefined) {
      query.andWhere('model.isDefault = :isDefault', { isDefault: filters.isDefault });
    }

    return query.orderBy('model.priority', 'ASC')
      .addOrderBy('model.createdAt', 'DESC')
      .getMany();
  }

  async getDefaultModel(organizationId: string, purpose: ModelPurpose): Promise<LLMModelEntity | null> {
    return this.modelRepo.findOne({
      where: { organizationId, purposes: In([purpose]), isDefault: true, isActive: true },
      order: { priority: 'ASC' },
    });
  }

  async getBestModelForTask(
    organizationId: string,
    purpose: ModelPurpose,
    requirements?: {
      minContextWindow?: number;
      requireFunctions?: boolean;
      requireVision?: boolean;
      maxCostPer1kTokens?: number;
    },
  ): Promise<LLMModelEntity | null> {
    const query = this.modelRepo.createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId })
      .andWhere('model.isActive = true')
      .andWhere(':purpose = ANY(model.purposes)', { purpose });

    if (requirements?.minContextWindow) {
      query.andWhere('model.contextWindow >= :minContextWindow', { minContextWindow: requirements.minContextWindow });
    }
    if (requirements?.requireFunctions) {
      query.andWhere('model.supportsFunctions = true');
    }
    if (requirements?.requireVision) {
      query.andWhere('model.supportsVision = true');
    }
    if (requirements?.maxCostPer1kTokens) {
      query.andWhere('(model.costPer1kInputTokens + model.costPer1kOutputTokens) / 2 <= :maxCost', {
        maxCost: requirements.maxCostPer1kTokens,
      });
    }

    return query.orderBy('model.priority', 'ASC')
      .addOrderBy('model.costPer1kInputTokens + model.costPer1kOutputTokens', 'ASC')
      .getOne();
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    data: Partial<LLMModelEntity>,
  ): Promise<LLMModelEntity> {
    const model = await this.modelRepo.findOneByOrFail({ id: modelId, organizationId });
    
    if ((data as { apiKey?: string }).apiKey) {
      const plainKey = (data as { apiKey?: string }).apiKey as string;
      data.apiKeyEncrypted = this.encrypt(plainKey);
      delete (data as { apiKey?: string }).apiKey;
    }

    // Handle default model logic
    if (data.isDefault && data.purposes?.length) {
      await this.modelRepo.update(
        { organizationId, purposes: In(data.purposes), isDefault: true },
        { isDefault: false },
      );
    }

    Object.assign(model, data);
    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.model.update',
      entityType: 'llm_model',
      entityId: modelId,
      metadata: data,
    });

    return saved;
  }

  async deleteModel(organizationId: string, modelId: string, userId: string): Promise<void> {
    const model = await this.modelRepo.findOneByOrFail({ id: modelId, organizationId });
    await this.modelRepo.remove(model);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.model.delete',
      entityType: 'llm_model',
      entityId: modelId,
    });
  }

  // ==================== PROMPT TEMPLATE MANAGEMENT ====================

  async createPromptTemplate(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: PromptTemplateType;
      template: string;
      variables?: Record<string, any>;
      systemPrompt?: string;
      fewShotExamples?: Array<{ input: Record<string, any>; output: string }>;
      modelPreferences?: PromptTemplateEntity['modelPreferences'];
      outputSchema?: Record<string, any>;
      tags?: string[];
      isSystem?: boolean;
    },
  ): Promise<PromptTemplateEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Check for existing template with same name
    const existing = await this.templateRepo.findOne({
      where: { organizationId, name: data.name, isActive: true },
    });

    let version = 1;
    if (existing) {
      version = existing.version + 1;
      existing.isActive = false;
      await this.templateRepo.save(existing);
    }

    const template = this.templateRepo.create({
      organizationId,
      name: data.name,
      version,
      description: data.description,
      type: data.type,
      template: data.template,
      variables: data.variables,
      systemPrompt: data.systemPrompt,
      fewShotExamples: data.fewShotExamples,
      modelPreferences: data.modelPreferences,
      outputSchema: data.outputSchema,
      tags: data.tags || [],
      isActive: true,
      isSystem: data.isSystem || false,
      createdBy: userId,
    });

    const saved = await this.templateRepo.save(template);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.prompt_template.create',
      entityType: 'prompt_template',
      entityId: saved.id,
      metadata: { name: data.name, type: data.type, version },
    });

    return saved;
  }

  async getPromptTemplate(
    organizationId: string,
    name: string,
    version?: number,
  ): Promise<PromptTemplateEntity | null> {
    const query = this.templateRepo.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId })
      .andWhere('template.name = :name', { name })
      .andWhere('template.isActive = true');

    if (version) {
      query.andWhere('template.version = :version', { version });
    } else {
      query.orderBy('template.version', 'DESC');
    }

    return query.getOne();
  }

  async renderPrompt(
    organizationId: string,
    templateName: string,
    variables: Record<string, any>,
    version?: number,
  ): Promise<{ systemPrompt: string; userPrompt: string; messages: ChatMessage[] }> {
    const template = await this.getPromptTemplate(organizationId, templateName, version);
    if (!template) {
      throw new NotFoundException(`Prompt template '${templateName}' not found`);
    }

    // Validate required variables
    if (template.variables) {
      for (const [key, config] of Object.entries(template.variables)) {
        if (config.required && !(key in variables)) {
          throw new BadRequestException(`Required variable '${key}' is missing`);
        }
        if (key in variables && config.validation) {
          const regex = new RegExp(config.validation);
          if (!regex.test(variables[key])) {
            throw new BadRequestException(`Variable '${key}' fails validation: ${config.validation}`);
          }
        }
      }
    }

    // Render template with variables
    const renderTemplate = (tmpl: string): string => {
      return tmpl.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        return variables[key] !== undefined ? String(variables[key]) : match;
      });
    };

    const systemPrompt = template.systemPrompt ? renderTemplate(template.systemPrompt) : '';
    const userPrompt = renderTemplate(template.template);

    const messages: ChatMessage[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    if (template.fewShotExamples) {
      for (const example of template.fewShotExamples) {
        const exampleInput = JSON.stringify(example.input);
        messages.push({ role: 'user', content: exampleInput });
        messages.push({ role: 'assistant', content: example.output });
      }
    }
    messages.push({ role: 'user', content: userPrompt });

    return { systemPrompt, userPrompt, messages };
  }

  // ==================== CHAIN MANAGEMENT ====================

  async createChain(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      steps: ChainStep[];
      inputSchema?: Record<string, any>;
      outputSchema?: Record<string, any>;
      globalConfig?: LLMChainEntity['globalConfig'];
      tags?: string[];
    },
  ): Promise<LLMChainEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate chain steps
    this.validateChainSteps(data.steps);

    const existing = await this.chainRepo.findOne({
      where: { organizationId, name: data.name, isActive: true },
    });

    let version = 1;
    if (existing) {
      version = existing.version + 1;
      existing.isActive = false;
      await this.chainRepo.save(existing);
    }

    const chain = this.chainRepo.create({
      organizationId,
      name: data.name,
      version,
      description: data.description,
      steps: data.steps,
      inputSchema: data.inputSchema,
      outputSchema: data.outputSchema,
      globalConfig: data.globalConfig,
      tags: data.tags || [],
      isActive: true,
      isPublished: false,
      createdBy: userId,
    });

    const saved = await this.chainRepo.save(chain);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.chain.create',
      entityType: 'llm_chain',
      entityId: saved.id,
      metadata: { name: data.name, stepCount: data.steps.length, version },
    });

    return saved;
  }

  private validateChainSteps(steps: ChainStep[]): void {
    const stepIds = new Set(steps.map(s => s.id));
    if (stepIds.size !== steps.length) {
      throw new BadRequestException('Duplicate step IDs found');
    }

    for (const step of steps) {
      for (const dep of step.dependsOn) {
        if (!stepIds.has(dep)) {
          throw new BadRequestException(`Step ${step.id} depends on non-existent step ${dep}`);
        }
      }
      if (step.fallbackStepId && !stepIds.has(step.fallbackStepId)) {
        throw new BadRequestException(`Step ${step.id} has non-existent fallback step ${step.fallbackStepId}`);
      }

      // Check for cycles
      const visited = new Set<string>();
      const visiting = new Set<string>();
      const checkCycle = (stepId: string) => {
        if (visiting.has(stepId)) {
          throw new BadRequestException(`Cycle detected in chain involving step ${stepId}`);
        }
        if (visited.has(stepId)) return;
        visiting.add(stepId);
        const step = steps.find(s => s.id === stepId);
        if (step) {
          for (const dep of step.dependsOn) {
            checkCycle(dep);
          }
        }
        visiting.delete(stepId);
        visited.add(stepId);
      };
      checkCycle(step.id);
    }
  }

  async executeChain(
    organizationId: string,
    userId: string,
    chainId: string,
    input: Record<string, any>,
    options?: {
      correlationId?: string;
      traceId?: string;
      enableTracing?: boolean;
      overrideModel?: string;
      abortSignal?: AbortSignal;
    },
  ): Promise<LLMExecutionEntity> {
    const chain = await this.chainRepo.findOneByOrFail({ id: chainId, organizationId, isActive: true });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Validate input against schema
    if (chain.inputSchema) {
      this.validateInput(input, chain.inputSchema);
    }

    const execution = this.executionRepo.create({
      organizationId,
      chainId,
      userId,
      correlationId: options?.correlationId,
      input,
      status: ExecutionStatus.RUNNING,
      startedAt: new Date(),
      traceId: options?.traceId,
    });

    await this.executionRepo.save(execution);

    // Execute asynchronously
    this.runChainExecution(execution.id, chain, input, options).catch(err => {
      this.logger.error(`Chain execution ${execution.id} failed:`, err);
    });

    return execution;
  }

  private async runChainExecution(
    executionId: string,
    chain: LLMChainEntity,
    input: Record<string, any>,
    options?: {
      correlationId?: string;
      traceId?: string;
      enableTracing?: boolean;
      overrideModel?: string;
      abortSignal?: AbortSignal;
    },
  ): Promise<void> {
    const abortController = new AbortController();
    this.runningExecutions.set(executionId, abortController);

    if (options?.abortSignal) {
      options.abortSignal.addEventListener('abort', () => abortController.abort());
    }

    try {
      const stepOutputs: Record<string, any> = { input };
      const stepDurations: Record<string, number> = {};
      let totalTokens = 0;
      let promptTokens = 0;
      let completionTokens = 0;
      let totalCost = 0;
      let modelUsed = '';

      // Build execution order (topological sort)
      const executionOrder = this.topologicalSort(chain.steps);

      const organizationId = chain.organizationId;
      for (const stepId of executionOrder) {
        if (abortController.signal.aborted) {
          throw new Error('Execution aborted');
        }

        const step = chain.steps.find(s => s.id === stepId);
        if (!step) continue;

        const stepStart = Date.now();

        // Resolve dependencies
        const stepInput = this.resolveStepInput(step, stepOutputs, input);

        let stepOutput: any;
        let tokensUsed = 0;
        let pTokens = 0;
        let cTokens = 0;
        let cost = 0;
        let model = '';

        try {
          switch (step.type) {
            case ChainStepType.LLM_CALL:
              const llmResult = await this.executeLLMCall(organizationId, step, stepInput, options?.overrideModel);
              stepOutput = llmResult.output;
              tokensUsed = llmResult.tokensUsed;
              pTokens = llmResult.promptTokens;
              cTokens = llmResult.completionTokens;
              cost = llmResult.cost;
              model = llmResult.model;
              modelUsed = model;
              break;

            case ChainStepType.TOOL_CALL:
              stepOutput = await this.executeToolCall(organizationId, step, stepInput);
              break;

            case ChainStepType.CONDITIONAL:
              stepOutput = this.evaluateCondition(step, stepInput);
              break;

            case ChainStepType.TRANSFORM:
              stepOutput = this.executeTransform(step, stepInput);
              break;

            case ChainStepType.VALIDATE:
              stepOutput = await this.executeValidation(step, stepInput);
              break;

            case ChainStepType.PARALLEL:
              stepOutput = await this.executeParallelSteps(organizationId, step, stepInput, chain, stepOutputs, options);
              break;

            case ChainStepType.LOOP:
              stepOutput = await this.executeLoop(organizationId, step, stepInput, chain, stepOutputs, options);
              break;

            case ChainStepType.HUMAN_IN_LOOP:
              stepOutput = await this.executeHumanInLoop(organizationId, step, stepInput, executionId);
              break;

            default:
              throw new BadRequestException(`Unknown step type: ${step.type}`);
          }
        } catch (error) {
          if (step.fallbackStepId) {
            this.logger.warn(`Step ${step.id} failed, falling back to ${step.fallbackStepId}: ${error.message}`);
            stepOutput = stepOutputs[step.fallbackStepId];
          } else if (step.retryPolicy) {
            // Retry logic would go here
            throw error;
          } else {
            throw error;
          }
        }

        stepOutputs[step.id] = stepOutput;
        stepDurations[step.id] = Date.now() - stepStart;
        totalTokens += tokensUsed;
        promptTokens += pTokens;
        completionTokens += cTokens;
        totalCost += cost;

        // Update execution progress
        await this.executionRepo.update(executionId, {
          currentStepId: step.id,
          stepOutputs,
          stepDurationsMs: stepDurations,
          totalTokensUsed: totalTokens,
          promptTokensUsed: promptTokens,
          completionTokensUsed: completionTokens,
          estimatedCostUsd: totalCost,
          modelUsed,
        });
      }

      // Final validation against output schema
      if (chain.outputSchema) {
        this.validateOutput(stepOutputs, chain.outputSchema);
      }

      await this.executionRepo.update(executionId, {
        status: ExecutionStatus.COMPLETED,
        output: stepOutputs,
        completedAt: new Date(),
      });

      // Record analytics
      await this.recordUsageAnalytics(organizationId, chain, totalTokens, promptTokens, completionTokens, totalCost, modelUsed);

      this.eventEmitter.emit('llm.chain.completed', {
        executionId,
        organizationId,
        chainId: chain.id,
        output: stepOutputs,
        cost: totalCost,
        tokens: totalTokens,
      });

    } catch (error) {
      await this.executionRepo.update(executionId, {
        status: ExecutionStatus.FAILED,
        errorMessage: error.message,
        errorDetails: { stack: error.stack },
        completedAt: new Date(),
      });

      this.eventEmitter.emit('llm.chain.failed', {
        executionId,
        organizationId,
        chainId: chain.id,
        error: error.message,
      });
    } finally {
      this.runningExecutions.delete(executionId);
    }
  }

  private topologicalSort(steps: ChainStep[]): string[] {
    const graph = new Map<string, Set<string>>();
    const inDegree = new Map<string, number>();

    for (const step of steps) {
      graph.set(step.id, new Set());
      inDegree.set(step.id, 0);
    }

    for (const step of steps) {
      for (const dep of step.dependsOn) {
        graph.get(dep)?.add(step.id);
        inDegree.set(step.id, (inDegree.get(step.id) || 0) + 1);
      }
    }

    const queue: string[] = [];
    for (const [node, degree] of inDegree) {
      if (degree === 0) queue.push(node);
    }

    const result: string[] = [];
    while (queue.length > 0) {
      const node = queue.shift()!;
      result.push(node);
      for (const neighbor of graph.get(node) || []) {
        const newDegree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, newDegree);
        if (newDegree === 0) queue.push(neighbor);
      }
    }

    if (result.length !== steps.length) {
      throw new BadRequestException('Cycle detected in chain dependencies');
    }

    return result;
  }

  private resolveStepInput(step: ChainStep, stepOutputs: Record<string, any>, globalInput: Record<string, any>): any {
    const input = { ...globalInput };
    for (const dep of step.dependsOn) {
      if (stepOutputs[dep] !== undefined) {
        input[dep] = stepOutputs[dep];
      }
    }
    // Merge step-specific config variables
    if (step.config.promptVariables) {
      Object.assign(input, step.config.promptVariables);
    }
    return input;
  }

  private async executeLLMCall(
    organizationId: string,
    step: ChainStep,
    input: Record<string, any>,
    overrideModel?: string,
  ): Promise<{ output: any; tokensUsed: number; promptTokens: number; completionTokens: number; cost: number; model: string }> {
    let model: LLMModelEntity;

    if (overrideModel) {
      model = await this.modelRepo.findOneByOrFail({ id: overrideModel, organizationId });
    } else if (step.config.modelId) {
      model = await this.modelRepo.findOneByOrFail({ id: step.config.modelId, organizationId });
    } else if (step.config.promptTemplateId) {
      const template = await this.templateRepo.findOneByOrFail({ id: step.config.promptTemplateId, organizationId });
      if (template.modelPreferences?.preferredModels?.length) {
        model = await this.getBestModelForTask(organizationId, ModelPurpose.GENERAL_CHAT, {
          minContextWindow: template.modelPreferences.maxTokens,
        });
      } else {
        model = await this.getDefaultModel(organizationId, ModelPurpose.GENERAL_CHAT);
      }
    } else {
      model = await this.getDefaultModel(organizationId, ModelPurpose.GENERAL_CHAT);
    }

    if (!model) {
      throw new BadRequestException('No suitable model found for LLM call');
    }

    const client = this.providerClients.get(model.provider);
    if (!client) {
      throw new BadRequestException(`Provider ${model.provider} not configured`);
    }

    // Build messages
    let messages: ChatMessage[];
    if (step.config.promptTemplateId) {
      const template = await this.templateRepo.findOneByOrFail({ id: step.config.promptTemplateId, organizationId });
      const rendered = await this.renderPrompt(organizationId, template.name, input, template.version);
      messages = rendered.messages;
    } else {
      // Assume input contains messages or a prompt
      messages = input.messages || [{ role: 'user', content: input.prompt || JSON.stringify(input) }];
    }

    // Check rate limits
    await this.checkRateLimit(model);

    const stepConfig = step.config as any;
    const params: ChatCompletionParams = {
      model: model.modelId,
      messages,
      temperature: stepConfig.temperature ?? model.temperature,
      topP: stepConfig.topP ?? model.topP,
      maxTokens: stepConfig.maxTokens ?? model.maxOutputTokens,
      stream: false,
      responseFormat: stepConfig.responseFormat ? { type: 'json_object' } : undefined,
    };

    if (model.supportsFunctions && stepConfig.functions) {
      params.functions = stepConfig.functions;
      params.functionCall = stepConfig.functionCall || 'auto';
    }

    const startTime = Date.now();
    const result = await client.chatCompletion(params);
    const latency = Date.now() - startTime;

    const choice = result.choices[0];
    let output: any = choice.message.content;

    // Try to parse JSON if response format is JSON
    if (params.responseFormat?.type === 'json_object' && output) {
      try {
        output = JSON.parse(output);
      } catch {
        // Keep as string if not valid JSON
      }
    }

    // Handle function calls
    if (choice.message.functionCall) {
      output = {
        functionCall: {
          name: choice.message.functionCall.name,
          arguments: JSON.parse(choice.message.functionCall.arguments),
        },
      };
    }

    if (choice.message.toolCalls?.length) {
      output = {
        toolCalls: choice.message.toolCalls.map(tc => ({
          id: tc.id,
          name: tc.function.name,
          arguments: JSON.parse(tc.function.arguments),
        })),
      };
    }

    const promptTokens = result.usage.promptTokens;
    const completionTokens = result.usage.completionTokens;
    const tokensUsed = result.usage.totalTokens;
    const cost = (promptTokens / 1000) * Number(model.costPer1kInputTokens) +
      (completionTokens / 1000) * Number(model.costPer1kOutputTokens);

    return { output, tokensUsed, promptTokens, completionTokens, cost, model: model.modelId };
  }

  private async executeToolCall(
    organizationId: string,
    step: ChainStep,
    input: Record<string, any>,
  ): Promise<any> {
    const toolName = step.config.toolName;
    const toolParams = step.config.toolParameters || {};

    // Resolve parameter values from input
    const resolvedParams: Record<string, any> = {};
    for (const [key, value] of Object.entries(toolParams)) {
      if (typeof value === 'string' && value.startsWith('{{') && value.endsWith('}}')) {
        const varName = value.slice(2, -2).trim();
        resolvedParams[key] = input[varName];
      } else {
        resolvedParams[key] = value;
      }
    }

    // Execute tool (would integrate with actual tool registry)
    this.logger.log(`Executing tool: ${toolName} with params:`, resolvedParams);
    
    // This would call actual tool implementations
    return { success: true, result: `Tool ${toolName} executed`, params: resolvedParams };
  }

  private evaluateCondition(step: ChainStep, input: Record<string, any>): boolean {
    const condition = step.config.condition;
    if (!condition) return true;

    try {
      // Simple expression evaluation (in production, use a safe expression evaluator)
      const func = new Function('input', `with(input) { return ${condition}; }`);
      return func(input);
    } catch {
      return false;
    }
  }

  private executeTransform(step: ChainStep, input: Record<string, any>): any {
    const code = step.config.transformCode;
    if (!code) return input;

    try {
      // Safe transform execution (in production, use a sandboxed environment)
      const func = new Function('input', `with(input) { ${code} }`);
      return func(input);
    } catch (error) {
      throw new BadRequestException(`Transform failed: ${error.message}`);
    }
  }

  private async executeValidation(step: ChainStep, input: Record<string, any>): Promise<{ valid: boolean; errors: string[] }> {
    const rules = step.config.validationRules;
    if (!rules) return { valid: true, errors: [] };

    const errors: string[] = [];
    // Implement validation logic based on rules
    // This would use a validation library like AJV or Zod

    return { valid: errors.length === 0, errors };
  }

  private async executeParallelSteps(
    organizationId: string,
    step: ChainStep,
    input: Record<string, any>,
    chain: LLMChainEntity,
    stepOutputs: Record<string, any>,
    options?: any,
  ): Promise<any[]> {
    const parallelStepIds = step.config.parallelSteps || [];
    const parallelSteps = chain.steps.filter(s => parallelStepIds.includes(s.id));

    const results = await Promise.all(
      parallelSteps.map(async (parallelStep) => {
        const stepInput = this.resolveStepInput(parallelStep, stepOutputs, input);
        // Execute each step (simplified - would need full execution logic)
        return { stepId: parallelStep.id, output: `Result from ${parallelStep.id}` };
      }),
    );

    return results;
  }

  private async executeLoop(
    organizationId: string,
    step: ChainStep,
    input: Record<string, any>,
    chain: LLMChainEntity,
    stepOutputs: Record<string, any>,
    options?: any,
  ): Promise<any[]> {
    const loopConfig = step.config.loopConfig;
    if (!loopConfig) throw new BadRequestException('Loop config required');

    const items = input[loopConfig.itemsVariable];
    if (!Array.isArray(items)) throw new BadRequestException(`Loop variable ${loopConfig.itemsVariable} is not an array`);

    const results: any[] = [];
    const maxIterations = Math.min(items.length, loopConfig.maxIterations);

    for (let i = 0; i < maxIterations; i++) {
      const itemInput = { ...input, item: items[i], index: i };
      const stepInput = this.resolveStepInput(
        chain.steps.find(s => s.id === loopConfig.stepId)!,
        stepOutputs,
        itemInput,
      );
      // Execute loop step (simplified)
      results.push({ index: i, output: `Loop iteration ${i}` });
    }

    return results;
  }

  private async executeHumanInLoop(
    organizationId: string,
    step: ChainStep,
    input: Record<string, any>,
    executionId: string,
  ): Promise<any> {
    // This would create a task for human review and wait for completion
    // For now, return a placeholder
    return { status: 'awaiting_human_review', executionId, stepId: step.id };
  }

  private async checkRateLimit(model: LLMModelEntity): Promise<void> {
    const key = `${model.organizationId}:${model.id}`;
    const now = Date.now();
    const limiter = this.rateLimiters.get(key);

    if (limiter && limiter.resetAt > now) {
      if (limiter.count >= model.rateLimitRpm) {
        const waitMs = limiter.resetAt - now;
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
      limiter.count++;
    } else {
      this.rateLimiters.set(key, { count: 1, resetAt: now + 60000 });
    }
  }

  private validateInput(input: Record<string, any>, schema: Record<string, any>): void {
    // JSON Schema validation would go here
  }

  private validateOutput(output: Record<string, any>, schema: Record<string, any>): void {
    // JSON Schema validation would go here
  }

  private async recordUsageAnalytics(
    organizationId: string,
    chain: LLMChainEntity,
    totalTokens: number,
    promptTokens: number,
    completionTokens: number,
    cost: number,
    modelUsed: string,
  ): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Find the model used
    const model = await this.modelRepo.findOne({ where: { modelId: modelUsed, organizationId } });
    if (!model) return;

    await this.dataSource.transaction(async manager => {
      // Upsert daily analytics
      await manager.query(`
        INSERT INTO llm_usage_analytics (
          organization_id, model_id, purpose, date,
          total_requests, successful_requests,
          total_prompt_tokens, total_completion_tokens, total_cost_usd,
          avg_latency_ms, unique_users, unique_chains
        ) VALUES ($1, $2, $3, $4, 1, 1, $5, $6, $7, 0, 1, 1)
        ON CONFLICT (organization_id, model_id, purpose, date) DO UPDATE SET
          total_requests = llm_usage_analytics.total_requests + 1,
          successful_requests = llm_usage_analytics.successful_requests + 1,
          total_prompt_tokens = llm_usage_analytics.total_prompt_tokens + $5,
          total_completion_tokens = llm_usage_analytics.total_completion_tokens + $6,
          total_cost_usd = llm_usage_analytics.total_cost_usd + $7
      `, [organizationId, model.id, ModelPurpose.GENERAL_CHAT, today, promptTokens, completionTokens, cost]);
    });
  }

  // ==================== RAG KNOWLEDGE BASE ====================

  async createKnowledgeBase(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      embeddingModelId: string;
      vectorDimension?: number;
      chunkSize?: number;
      chunkOverlap?: number;
      similarityThreshold?: number;
      maxResults?: number;
      rerankModelId?: string;
      metadataSchema?: Record<string, any>;
    },
  ): Promise<RAGKnowledgeBaseEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });
    const embeddingModel = await this.modelRepo.findOneByOrFail({ id: data.embeddingModelId, organizationId });

    const kb = this.kbRepo.create({
      organizationId,
      name: data.name,
      description: data.description,
      embeddingModelId: data.embeddingModelId,
      vectorDimension: data.vectorDimension || 1536,
      chunkSize: data.chunkSize || 1000,
      chunkOverlap: data.chunkOverlap || 200,
      similarityThreshold: data.similarityThreshold || 0.7,
      maxResults: data.maxResults || 10,
      rerankModelId: data.rerankModelId,
      metadataSchema: data.metadataSchema,
      isActive: true,
      createdBy: userId,
    });

    const saved = await this.kbRepo.save(kb);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.kb.create',
      entityType: 'rag_knowledge_base',
      entityId: saved.id,
    });

    return saved;
  }

  async addDocumentToKnowledgeBase(
    organizationId: string,
    kbId: string,
    data: {
      title: string;
      content: string;
      sourceType: string;
      sourceId?: string;
      sourceUrl?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<RAGDocumentEntity> {
    const kb = await this.kbRepo.findOneByOrFail({ id: kbId, organizationId });

    const doc = this.docRepo.create({
      knowledgeBaseId: kbId,
      title: data.title,
      content: data.content,
      sourceType: data.sourceType,
      sourceId: data.sourceId,
      sourceUrl: data.sourceUrl,
      metadata: data.metadata,
      status: 'pending',
    });

    const saved = await this.docRepo.save(doc);

    // Trigger async processing
    this.processDocument(saved.id).catch(err => this.logger.error(`Document processing failed:`, err));

    return saved;
  }

  private async processDocument(docId: string): Promise<void> {
    const doc = await this.docRepo.findOneByOrFail({ id: docId });
    const kb = await this.kbRepo.findOneByOrFail({ id: doc.knowledgeBaseId });

    try {
      // Chunk the document
      const chunks = this.chunkText(doc.content, kb.chunkSize, kb.chunkOverlap);
      
      // Generate embeddings for each chunk
      const embeddingModel = await this.modelRepo.findOneByOrFail({ id: kb.embeddingModelId });
      const client = this.providerClients.get(embeddingModel.provider);
      
      if (!client) throw new Error(`Embedding provider ${embeddingModel.provider} not configured`);

      const embeddings = await client.getEmbeddings(chunks, embeddingModel.modelId);

      // Store chunks with embeddings (would use pgvector or similar)
      // This is a simplified version - actual implementation would store in vector DB
      doc.chunkCount = chunks.length;
      doc.tokenCount = chunks.reduce((sum, c) => sum + c.length, 0);
      doc.status = 'completed';
      doc.processedAt = new Date();

      await this.docRepo.save(doc);

      this.eventEmitter.emit('llm.document.processed', { docId, kbId: kb.id, chunkCount: chunks.length });
    } catch (error) {
      doc.status = 'failed';
      doc.errorMessage = error.message;
      await this.docRepo.save(doc);
      throw error;
    }
  }

  private chunkText(text: string, chunkSize: number, overlap: number): string[] {
    const chunks: string[] = [];
    let start = 0;
    while (start < text.length) {
      const end = Math.min(start + chunkSize, text.length);
      chunks.push(text.slice(start, end));
      start += chunkSize - overlap;
    }
    return chunks;
  }

  async queryKnowledgeBase(
    organizationId: string,
    kbId: string,
    query: string,
    options?: {
      maxResults?: number;
      similarityThreshold?: number;
      filter?: Record<string, any>;
      rerank?: boolean;
    },
  ): Promise<Array<{ content: string; score: number; metadata: Record<string, any> }>> {
    const kb = await this.kbRepo.findOneByOrFail({ id: kbId, organizationId });

    // Generate query embedding
    const embeddingModel = await this.modelRepo.findOneByOrFail({ id: kb.embeddingModelId });
    const client = this.providerClients.get(embeddingModel.provider);
    if (!client) throw new Error(`Embedding provider not configured`);

    const [queryEmbedding] = await client.getEmbeddings([query], embeddingModel.modelId);

    // Search vector database (simplified - would use pgvector or similar)
    // This is a placeholder for actual vector search
    const docs = await this.docRepo.find({
      where: { knowledgeBaseId: kbId, status: 'completed' },
      take: options?.maxResults || kb.maxResults,
    });

    // Simulate similarity scoring
    return docs.map(doc => ({
      content: doc.content,
      score: Math.random(), // Placeholder
      metadata: doc.metadata || {},
    })).filter(r => r.score >= (options?.similarityThreshold || kb.similarityThreshold));
  }

  // ==================== ANALYTICS & MONITORING ====================

  async getUsageAnalytics(
    organizationId: string,
    filters?: {
      modelId?: string;
      purpose?: ModelPurpose;
      startDate?: Date;
      endDate?: Date;
    },
  ): Promise<LLMUsageAnalyticsEntity[]> {
    const query = this.analyticsRepo.createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId });

    if (filters?.modelId) {
      query.andWhere('analytics.modelId = :modelId', { modelId: filters.modelId });
    }
    if (filters?.purpose) {
      query.andWhere('analytics.purpose = :purpose', { purpose: filters.purpose });
    }
    if (filters?.startDate) {
      query.andWhere('analytics.date >= :startDate', { startDate: filters.startDate });
    }
    if (filters?.endDate) {
      query.andWhere('analytics.date <= :endDate', { endDate: filters.endDate });
    }

    return query.orderBy('analytics.date', 'DESC').getMany();
  }

  async getExecutionHistory(
    organizationId: string,
    filters?: {
      chainId?: string;
      userId?: string;
      status?: ExecutionStatus;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ executions: LLMExecutionEntity[]; total: number }> {
    const query = this.executionRepo.createQueryBuilder('execution')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (filters?.chainId) {
      query.andWhere('execution.chainId = :chainId', { chainId: filters.chainId });
    }
    if (filters?.userId) {
      query.andWhere('execution.userId = :userId', { userId: filters.userId });
    }
    if (filters?.status) {
      query.andWhere('execution.status = :status', { status: filters.status });
    }
    if (filters?.startDate) {
      query.andWhere('execution.createdAt >= :startDate', { startDate: filters.startDate });
    }
    if (filters?.endDate) {
      query.andWhere('execution.createdAt <= :endDate', { endDate: filters.endDate });
    }

    const total = await query.getCount();
    const executions = await query
      .orderBy('execution.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { executions, total };
  }

  async getCostSummary(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    totalCost: number;
    totalTokens: number;
    byModel: Array<{ modelId: string; modelName: string; cost: number; tokens: number }>;
    byPurpose: Array<{ purpose: ModelPurpose; cost: number; tokens: number }>;
    dailyCosts: Array<{ date: Date; cost: number }>;
  }> {
    const result = await this.analyticsRepo.query(`
      SELECT 
        SUM(total_cost_usd) as total_cost,
        SUM(total_prompt_tokens + total_completion_tokens) as total_tokens
      FROM llm_usage_analytics
      WHERE organization_id = $1 AND date BETWEEN $2 AND $3
    `, [organizationId, startDate, endDate]);

    const byModel = await this.analyticsRepo.query(`
      SELECT model_id, SUM(total_cost_usd) as cost, SUM(total_prompt_tokens + total_completion_tokens) as tokens
      FROM llm_usage_analytics
      WHERE organization_id = $1 AND date BETWEEN $2 AND $3
      GROUP BY model_id
      ORDER BY cost DESC
    `, [organizationId, startDate, endDate]);

    const byPurpose = await this.analyticsRepo.query(`
      SELECT purpose, SUM(total_cost_usd) as cost, SUM(total_prompt_tokens + total_completion_tokens) as tokens
      FROM llm_usage_analytics
      WHERE organization_id = $1 AND date BETWEEN $2 AND $3
      GROUP BY purpose
      ORDER BY cost DESC
    `, [organizationId, startDate, endDate]);

    const dailyCosts = await this.analyticsRepo.query(`
      SELECT date, SUM(total_cost_usd) as cost
      FROM llm_usage_analytics
      WHERE organization_id = $1 AND date BETWEEN $2 AND $3
      GROUP BY date
      ORDER BY date
    `, [organizationId, startDate, endDate]);

    return {
      totalCost: Number(result[0]?.total_cost || 0),
      totalTokens: Number(result[0]?.total_tokens || 0),
      byModel: byModel.map(m => ({
        modelId: m.model_id,
        modelName: '', // Would join with model table
        cost: Number(m.cost),
        tokens: Number(m.tokens),
      })),
      byPurpose: byPurpose.map(p => ({
        purpose: p.purpose,
        cost: Number(p.cost),
        tokens: Number(p.tokens),
      })),
      dailyCosts: dailyCosts.map(d => ({
        date: new Date(d.date),
        cost: Number(d.cost),
      })),
    };
  }

  // ==================== BENCHMARKING ====================

  async runBenchmark(
    organizationId: string,
    userId: string,
    data: {
      modelId: string;
      benchmarkName: string;
      benchmarkVersion?: string;
      category: string;
      testCases: Array<{ input: any; expectedOutput: any }>;
      evaluator?: (output: any, expected: any) => number;
    },
  ): Promise<LLMModelBenchmarkEntity> {
    const model = await this.modelRepo.findOneByOrFail({ id: data.modelId, organizationId });
    const client = this.providerClients.get(model.provider);
    if (!client) throw new Error(`Provider ${model.provider} not configured`);

    let totalScore = 0;
    for (const testCase of data.testCases) {
      const result = await client.chatCompletion({
        model: model.modelId,
        messages: [{ role: 'user', content: JSON.stringify(testCase.input) }],
        temperature: 0,
      });
      const output = result.choices[0].message.content;
      const score = data.evaluator ? data.evaluator(output, testCase.expectedOutput) : 
        (output === JSON.stringify(testCase.expectedOutput) ? 100 : 0);
      totalScore += score;
    }

    const avgScore = totalScore / data.testCases.length;

    const benchmark = this.benchmarkRepo.create({
      organizationId,
      modelId: data.modelId,
      benchmarkName: data.benchmarkName,
      benchmarkVersion: data.benchmarkVersion,
      category: data.category,
      score: avgScore,
      maxScore: 100,
      metadata: { testCases: data.testCases.length },
    });

    const saved = await this.benchmarkRepo.save(benchmark);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'llm.benchmark.run',
      entityType: 'llm_model_benchmark',
      entityId: saved.id,
      metadata: { modelId: data.modelId, benchmarkName: data.benchmarkName, score: avgScore },
    });

    return saved;
  }

  // ==================== UTILITIES ====================

  private encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted.toString('hex');
  }

  private decrypt(encryptedText: string): string {
    const [ivHex, authTagHex, encryptedHex] = encryptedText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encrypted = Buffer.from(encryptedHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  }

  async abortExecution(executionId: string): Promise<void> {
    const controller = this.runningExecutions.get(executionId);
    if (controller) {
      controller.abort();
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateHourlyAnalytics(): Promise<void> {
    this.logger.debug('Aggregating hourly LLM analytics');
    // Aggregate real-time metrics into hourly buckets
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldExecutions(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90); // Keep 90 days

    await this.executionRepo.delete({
      createdAt: LessThan(cutoffDate),
      status: In([ExecutionStatus.COMPLETED, ExecutionStatus.FAILED, ExecutionStatus.CANCELLED]),
    });
  }
}
