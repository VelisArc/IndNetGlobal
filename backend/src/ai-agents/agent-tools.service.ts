import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AgentTool, ToolCategory, ToolStatus } from './entities/agent-tool.entity';
import { AgentToolExecution, ToolExecutionStatus } from './entities/agent-tool-execution.entity';
import { CircuitBreakerService } from './circuit-breaker.service';
import { RateLimiterService } from './rate-limiter.service';

export interface ToolExecutionParams {
  toolId: string;
  input: Record<string, any>;
  context?: Record<string, any>;
  timeout?: number;
  idempotencyKey?: string;
  priority?: 'low' | 'normal' | 'high' | 'critical';
  retryPolicy?: RetryPolicy;
  authentication?: AuthenticationContext;
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface AuthenticationContext {
  apiKey?: string;
  jwtToken?: string;
  oauthToken?: string;
  mtlsCert?: string;
  customHeaders?: Record<string, string>;
}

export interface ToolExecutionResult {
  success: boolean;
  output?: any;
  error?: ToolError;
  executionTimeMs: number;
  tokensUsed: number;
  cost: number;
  sideEffects: SideEffect[];
  metadata: ExecutionMetadata;
}

export interface ToolError {
  code: string;
  message: string;
  details?: any;
  retryable: boolean;
  suggestedAction?: string;
}

export interface SideEffect {
  type: 'state_change' | 'external_call' | 'data_write' | 'notification' | 'workflow_trigger' | 'custom';
  description: string;
  target: string;
  parameters: Record<string, any>;
  reversible: boolean;
  rollbackAction?: string;
}

export interface ExecutionMetadata {
  toolId: string;
  toolName: string;
  version: string;
  executionId: string;
  startTime: Date;
  endTime: Date;
  retries: number;
  cacheHit: boolean;
  circuitBreakerTriggered: boolean;
}

@Injectable()
export class AgentToolsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgentToolsService.name);
  private toolInstances: Map<string, any> = new Map();
  private executionQueue: Map<string, any[]> = new Map();
  private processingQueue: boolean = false;

  constructor(
    @InjectRepository(AgentTool)
    private readonly toolRepository: Repository<AgentTool>,
    @InjectRepository(AgentToolExecution)
    private readonly executionRepository: Repository<AgentToolExecution>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly circuitBreaker: CircuitBreakerService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  async onModuleInit() {
    await this.loadTools();
    this.startQueueProcessor();
    this.logger.log('Agent Tools Service initialized');
  }

  async onModuleDestroy() {
    // Cleanup tool instances
    for (const [toolId, instance] of this.toolInstances) {
      try {
        if (instance.cleanup) await instance.cleanup();
      } catch (error) {
        this.logger.error(`Failed to cleanup tool ${toolId}: ${error.message}`);
      }
    }
    this.toolInstances.clear();
  }

  async registerTool(tool: AgentTool): Promise<void> {
    const existing = this.toolInstances.get(tool.id);
    if (existing?.cleanup) await existing.cleanup();
    await this.initializeTool(tool);
  }

  private async loadTools() {
    const tools = await this.toolRepository.find({
      where: { status: In([ToolStatus.ACTIVE, ToolStatus.BETA]) },
    });

    for (const tool of tools) {
      try {
        await this.initializeTool(tool);
      } catch (error) {
        this.logger.error(`Failed to initialize tool ${tool.name}: ${error.message}`);
      }
    }

    this.logger.log(`Loaded ${this.toolInstances.size} tools`);
  }

  private async initializeTool(tool: any): Promise<void> {
    let instance: any;

    switch (tool.implementation?.type) {
      case 'builtin':
        instance = await this.createBuiltinTool(tool);
        break;
      case 'custom':
        instance = await this.createCustomTool(tool);
        break;
      case 'container':
        instance = await this.createContainerTool(tool);
        break;
      case 'function':
        instance = await this.createFunctionTool(tool);
        break;
      case 'api':
        instance = await this.createApiTool(tool);
        break;
      default:
        throw new Error(`Unknown tool implementation type: ${tool.implementation?.type}`);
    }

    if (instance) {
      this.toolInstances.set(tool.id, instance);
      tool.status = 'active';
      await this.toolRepository.save(tool);
    }
  }

  private async createBuiltinTool(tool: any): Promise<any> {
    // Built-in tools are pre-registered functions
    return {
      name: tool.name,
      execute: async (input: any, context: any) => {
        // Built-in tool execution logic
        return { success: true, output: `Builtin ${tool.name} executed` };
      },
      validate: (input: any) => this.validateInput(tool.schema.input, input),
      cleanup: async () => {},
    };
  }

  private async createCustomTool(tool: any): Promise<any> {
    // Custom tools are user-defined functions
    if (!tool.implementation?.code) {
      throw new Error('Custom tool requires implementation code');
    }

    // In a real implementation, this would use a secure sandbox
    // For now, return a mock implementation
    return {
      name: tool.name,
      execute: async (input: any, context: any) => {
        return { success: true, output: `Custom ${tool.name} executed` };
      },
      validate: (input: any) => this.validateInput(tool.schema.input, input),
      cleanup: async () => {},
    };
  }

  private async createContainerTool(tool: any): Promise<any> {
    // Container-based tools run in isolated containers
    return {
      name: tool.name,
      execute: async (input: any, context: any) => {
        // Would execute in container
        return { success: true, output: `Container ${tool.name} executed` };
      },
      validate: (input: any) => this.validateInput(tool.schema.input, input),
      cleanup: async () => {},
    };
  }

  private async createFunctionTool(tool: any): Promise<any> {
    // Function tools are serverless functions
    return {
      name: tool.name,
      execute: async (input: any, context: any) => {
        // Would invoke serverless function
        return { success: true, output: `Function ${tool.name} executed` };
      },
      validate: (input: any) => this.validateInput(tool.schema.input, input),
      cleanup: async () => {},
    };
  }

  private async createApiTool(tool: any): Promise<any> {
    // API tools call external APIs
    const config = tool.implementation.config || {};

    return {
      name: tool.name,
      execute: async (input: any, context: any) => {
        // Would make HTTP request to external API
        return { success: true, output: `API ${tool.name} called` };
      },
      validate: (input: any) => this.validateInput(tool.schema.input, input),
      cleanup: async () => {},
    };
  }

  async executeTool(params: ToolExecutionParams): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Check cache for idempotent operations
    if (params.idempotencyKey) {
      const cached = await this.getCachedResult(params.idempotencyKey);
      if (cached) {
        return {
          ...cached,
          metadata: { ...cached.metadata, cacheHit: true },
        };
      }
    }

    // Get tool
    const tool = await this.getTool(params.toolId);
    if (!tool) {
      throw new Error(`Tool ${params.toolId} not found`);
    }

    if (tool.status !== ToolStatus.ACTIVE && tool.status !== ToolStatus.BETA) {
      throw new Error(`Tool ${tool.name} is not active`);
    }

    // Validate input
    const validation = this.validateInput(tool.schema.input, params.input);
    if (!validation.valid) {
      return this.createErrorResult(
        executionId,
        {
          code: 'VALIDATION_ERROR',
          message: 'Input validation failed',
          details: validation.errors,
          retryable: false,
        },
        startTime
      );
    }

    // Check rate limits
    const rateLimitCheck = await this.rateLimiter.checkLimit(
      params.toolId,
      params.authentication?.apiKey || 'anonymous'
    );
    if (!rateLimitCheck.allowed) {
      return this.createErrorResult(
        executionId,
        {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Rate limit exceeded',
          retryable: true,
          suggestedAction: 'Wait before retrying',
        },
        startTime
      );
    }

    // Check circuit breaker
    const circuitBreaker = this.circuitBreaker.getCircuitBreaker(params.toolId);
    if (circuitBreaker?.isOpen()) {
      return this.createErrorResult(
        executionId,
        {
          code: 'CIRCUIT_BREAKER_OPEN',
          message: 'Tool circuit breaker is open',
          retryable: true,
          suggestedAction: 'Wait for circuit breaker to close',
        },
        startTime
      );
    }

    // Execute with retries
    let lastError: any;
    const maxAttempts = params.retryPolicy?.maxAttempts || 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = await this.executeToolInternal(
          executionId,
          params,
          tool
        );
        if (!result.success) throw new Error(result.error?.message || 'Tool execution failed');

        // Record successful execution
        await this.recordExecution({
          toolId: params.toolId,
          executionId,
          input: params.input,
          output: result.output,
          success: true,
          executionTimeMs: Date.now() - startTime,
          tokensUsed: result.tokensUsed || 0,
          cost: result.cost || 0,
          retries: attempt - 1,
        });
        this.circuitBreaker.recordSuccess(params.toolId);

        // Cache result if idempotent
        if (params.idempotencyKey && result.success) {
          await this.cacheResult(params.idempotencyKey, result);
        }

        return {
          ...result,
          metadata: {
            toolId: params.toolId,
            toolName: tool.name,
            version: tool.version,
            executionId,
            startTime: new Date(startTime),
            endTime: new Date(),
            retries: attempt - 1,
            cacheHit: false,
            circuitBreakerTriggered: false,
          },
        };
      } catch (error) {
        lastError = error;

        // Check if error is retryable
        if (attempt < maxAttempts && this.isRetryableError(error, params.retryPolicy)) {
          const delay = this.calculateBackoff(attempt, params.retryPolicy);
          await this.sleep(delay);
          continue;
        }

        // Record failed execution
        await this.recordExecution({
          toolId: params.toolId,
          executionId,
          input: params.input,
          output: null,
          success: false,
          error: error.message,
          executionTimeMs: Date.now() - startTime,
          tokensUsed: 0,
          cost: 0,
          retries: attempt - 1,
        });

        break;
      }
    }

    // All retries exhausted
    this.circuitBreaker.recordFailure(params.toolId);

    return this.createErrorResult(
      executionId,
      {
        code: 'MAX_RETRIES_EXCEEDED',
        message: lastError?.message || 'Max retries exceeded',
        details: lastError,
        retryable: false,
        suggestedAction: 'Check tool configuration and input',
      },
      startTime
    );
  }

  private async executeToolInternal(
    executionId: string,
    params: ToolExecutionParams,
    tool: any
  ): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const instance = this.toolInstances.get(params.toolId);
    if (!instance) {
      throw new Error(`Tool instance not found: ${params.toolId}`);
    }

    // Validate input
    const validation = instance.validate(params.input);
    if (!validation.valid) {
      throw new Error(`Input validation failed: ${validation.errors.join(', ')}`);
    }

    // Execute with timeout
    const timeout = params.timeout || 30000;
    const executePromise = instance.execute(params.input, params.context);

    let timeoutHandle: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error('Execution timeout')), timeout);
    });

    let result: any;
    try {
      result = await Promise.race([executePromise, timeoutPromise]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }

    return {
      success: true,
      output: result,
      executionTimeMs: Date.now() - startTime,
      tokensUsed: 0,
      cost: 0,
      sideEffects: [],
      metadata: {
        toolId: params.toolId,
        toolName: tool.name,
        version: tool.version,
        executionId,
        startTime: new Date(startTime),
        endTime: new Date(),
        retries: 0,
        cacheHit: false,
        circuitBreakerTriggered: false,
      },
    };
  }

  private validateInput(inputSchema: any, input: any): { valid: boolean; errors: string[] } {
    // JSON Schema validation would go here
    // For now, return valid
    return { valid: true, errors: [] };
  }

  private isRetryableError(error: any, retryPolicy?: RetryPolicy): boolean {
    if (!retryPolicy) return false;

    const errorCode = error.code || error.name || 'UNKNOWN';
    return retryPolicy.retryableErrors.includes(errorCode) ||
           retryPolicy.retryableErrors.includes('*');
  }

  private calculateBackoff(attempt: number, retryPolicy?: RetryPolicy): number {
    if (!retryPolicy) return 1000;

    const { backoffMs, backoffMultiplier, maxBackoffMs } = retryPolicy;
    const delay = Math.min(
      backoffMs * Math.pow(backoffMultiplier, attempt - 1),
      maxBackoffMs
    );

    // Add jitter
    const jitter = Math.random() * 0.3 * delay;
    return Math.floor(delay + jitter);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private createErrorResult(
    executionId: string,
    error: ToolError,
    startTime: number
  ): ToolExecutionResult {
    return {
      success: false,
      error,
      executionTimeMs: Date.now() - startTime,
      tokensUsed: 0,
      cost: 0,
      sideEffects: [],
      metadata: {
        toolId: '',
        toolName: '',
        version: '',
        executionId,
        startTime: new Date(startTime),
        endTime: new Date(),
        retries: 0,
        cacheHit: false,
        circuitBreakerTriggered: false,
      },
    };
  }

  private async getCachedResult(key: string): Promise<ToolExecutionResult | null> {
    // Would check Redis or in-memory cache
    return null;
  }

  private async cacheResult(key: string, result: ToolExecutionResult): Promise<void> {
    // Would store in Redis or in-memory cache
  }

  async getTool(toolId: string): Promise<any> {
    return this.toolRepository.findOne({ where: { id: toolId } });
  }

  async getToolByName(name: string): Promise<any> {
    return this.toolRepository.findOne({ where: { name } });
  }

  async listTools(filters?: {
    category?: string;
    status?: string;
    organizationId?: string;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    const query = this.toolRepository.createQueryBuilder('t');

    if (filters?.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters?.status) query.andWhere('t.status = :status', { status: filters.status });
    if (filters?.organizationId) query.andWhere('t.organizationId = :organizationId', { organizationId: filters.organizationId });

    query.orderBy('t.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async recordExecution(data: {
    toolId: string;
    executionId: string;
    input: any;
    output: any;
    success: boolean;
    error?: string;
    executionTimeMs: number;
    tokensUsed: number;
    cost: number;
    retries: number;
  }): Promise<void> {
    const execution = this.executionRepository.create({
      id: randomUUID(),
      toolId: data.toolId,
      executionId: data.executionId,
      input: data.input,
      output: data.output,
      success: data.success,
      error: data.error,
      executionTimeMs: data.executionTimeMs,
      tokensUsed: data.tokensUsed,
      cost: String(data.cost),
      retries: data.retries,
      status: data.success ? ToolExecutionStatus.SUCCEEDED : ToolExecutionStatus.FAILED,
    });

    await this.executionRepository.save(execution);
  }

  async getToolMetrics(toolId: string, from: Date, to: Date): Promise<{
    totalExecutions: number;
    successRate: number;
    avgLatencyMs: number;
    totalCost: number;
    errorBreakdown: Record<string, number>;
  }> {
    // Would query execution repository
    return {
      totalExecutions: 0,
      successRate: 1,
      avgLatencyMs: 0,
      totalCost: 0,
      errorBreakdown: {},
    };
  }

  async getToolExecutions(
    toolId: string,
    filters: {
      from?: Date;
      to?: Date;
      success?: boolean;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<any[]> {
    const query = this.executionRepository.createQueryBuilder('e')
      .where('e.toolId = :toolId', { toolId });

    if (filters.from) query.andWhere('e.createdAt >= :from', { from: filters.from });
    if (filters.to) query.andWhere('e.createdAt <= :to', { to: filters.to });
    if (filters.success !== undefined) query.andWhere('e.success = :success', { success: filters.success });

    query.orderBy('e.createdAt', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // Built-in tool implementations
  private async getBuiltinTool(name: string): Promise<any> {
    const builtins: Record<string, any> = {
      'web_search': {
        name: 'web_search',
        execute: async (input: any) => {
          // Web search implementation
          return { results: [] };
        },
      },
      'code_execution': {
        name: 'code_execution',
        execute: async (input: any) => {
          // Code execution in sandbox
          return { output: '' };
        },
      },
      'file_operation': {
        name: 'file_operation',
        execute: async (input: any) => {
          // File operations
          return { success: true };
        },
      },
      'database_query': {
        name: 'database_query',
        execute: async (input: any) => {
          // Database query execution
          return { rows: [] };
        },
      },
      'api_call': {
        name: 'api_call',
        execute: async (input: any) => {
          // HTTP API call
          return { status: 200, data: {} };
        },
      },
      'email_send': {
        name: 'email_send',
        execute: async (input: any) => {
          // Send email
          return { sent: true };
        },
      },
      'notification_send': {
        name: 'notification_send',
        execute: async (input: any) => {
          // Send notification
          return { sent: true };
        },
      },
      'data_transform': {
        name: 'data_transform',
        execute: async (input: any) => {
          // Data transformation
          return { transformed: input.data };
        },
      },
    };

    return builtins[name] || null;
  }

  // Queue processor for async tool executions
  private startQueueProcessor(): void {
    setInterval(() => {
      this.processQueue();
    }, 1000);
  }

  private async processQueue(): Promise<void> {
    if (this.processingQueue) return;
    this.processingQueue = true;

    try {
      for (const [toolId, queue] of this.executionQueue) {
        if (queue.length === 0) continue;

        const task = queue.shift();
        if (task) {
          try {
            await this.executeTool({
              toolId: task.toolId,
              input: task.input,
              context: task.context,
              timeout: task.timeout,
            });
          } catch (error) {
            this.logger.error(`Queue processing error for ${toolId}: ${error.message}`);
          }
        }
      }
    } finally {
      this.processingQueue = false;
    }
  }

  enqueueExecution(toolId: string, params: ToolExecutionParams): void {
    if (!this.executionQueue.has(toolId)) {
      this.executionQueue.set(toolId, []);
    }
    this.executionQueue.get(toolId)!.push(params);
  }

  // Health check
  async healthCheck(): Promise<{ status: string; tools: number; healthy: number }> {
    let healthy = 0;
    for (const [toolId, instance] of this.toolInstances) {
      try {
        if (instance.healthCheck) {
          await instance.healthCheck();
        }
        healthy++;
      } catch (error) {
        this.logger.warn(`Tool ${toolId} health check failed: ${error.message}`);
      }
    }

    return {
      status: healthy === this.toolInstances.size ? 'healthy' : 'degraded',
      tools: this.toolInstances.size,
      healthy,
    };
  }
}
