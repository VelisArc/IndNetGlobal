import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';

import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
} from '../entities/ai-agent-execution.entity';
import { ExecutionLog } from '../entities/execution-log.entity';
import { ExecutionMetric } from '../entities/execution-metric.entity';
import { TaskQueue } from '../entities/task-queue.entity';
import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { ResourcePool } from '../entities/resource-pool.entity';

import { ExecutionOrchestratorService } from './execution-orchestrator.service';
import { WorkerPoolService } from './worker-pool.service';
import { ResourceAllocatorService } from './resource-allocator.service';
import { ExecutionSchedulerService } from './execution-scheduler.service';
import { MonitoringService } from './monitoring.service';

@Injectable()
export class AiAgentExecutionEngineService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiAgentExecutionEngineService.name);
  private readonly isInitialized = false;
  private readonly maxConcurrentExecutions = 100;
  private currentExecutingCount = 0;

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(ExecutionLog)
    private readonly logRepository: Repository<ExecutionLog>,
    @InjectRepository(ExecutionMetric)
    private readonly metricRepository: Repository<ExecutionMetric>,
    @InjectRepository(TaskQueue)
    private readonly taskQueueRepository: Repository<TaskQueue>,
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    @InjectRepository(ResourcePool)
    private readonly resourcePoolRepository: Repository<ResourcePool>,
    private readonly orchestrator: ExecutionOrchestratorService,
    private readonly workerPool: WorkerPoolService,
    private readonly resourceAllocator: ResourceAllocatorService,
    private readonly scheduler: ExecutionSchedulerService,
    private readonly monitoring: MonitoringService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private workerHealthInterval?: NodeJS.Timeout;
  private taskProcessorInterval?: NodeJS.Timeout;

  async onModuleInit() {
    this.logger.log('AI Agent Execution Engine initializing...');

    if (process.env.DISABLE_SCHEDULERS !== 'true') {
      // Start worker health monitoring
      this.startWorkerHealthMonitor();

      // Start task queue processor
      this.startTaskProcessor();
    }

    this.logger.log('AI Agent Execution Engine initialized successfully');
  }

  async onModuleDestroy() {
    this.logger.log('AI Agent Execution Engine shutting down...');

    if (this.workerHealthInterval) clearInterval(this.workerHealthInterval);
    if (this.taskProcessorInterval) clearInterval(this.taskProcessorInterval);

    // Graceful shutdown of running executions
    await this.gracefulShutdown();
  }

  /**
   * Execute an AI agent with full orchestration
   */
  async executeExecution(
    organizationId: string,
    input: {
      installation_id: string;
      name: string;
      input_data: Record<string, any>;
      configuration?: Record<string, any>;
      context?: Record<string, any>;
      trigger?: ExecutionTrigger;
      priority?: number;
      scheduled_at?: Date;
      timeout_ms?: number;
      notifications?: Record<string, any>;
      correlation_id?: string;
      parent_execution_id?: string;
      tags?: Record<string, string>;
    },
    userId: string,
  ): Promise<AiAgentExecution> {
    // Validate input
    if (!input.installation_id || !input.name) {
      throw new BadRequestException('Installation ID and name are required');
    }

    // Check concurrent execution limits
    if (this.currentExecutingCount >= this.maxConcurrentExecutions) {
      throw new BadRequestException('Maximum concurrent executions reached');
    }

    // Create execution record
    const execution = this.executionRepository.create({
      id: uuidv4(),
      organization_id: organizationId,
      installation_id: input.installation_id,
      name: input.name,
      trigger: input.trigger || ExecutionTrigger.MANUAL,
      status: ExecutionStatus.PENDING,
      input: input.input_data,
      configuration: input.configuration || {},
      context: input.context || {},
      priority: input.priority || 0,
      scheduled_at: input.scheduled_at,
      timeout: input.timeout_ms ? { enabled: true, max_duration_ms: input.timeout_ms, warning_at_ms: input.timeout_ms * 0.8 } : { enabled: false },
      notifications: (input.notifications || {
        on_success: false,
        on_failure: false,
        on_completion: false,
        channels: {},
      }) as AiAgentExecution['notifications'],
      correlation_id: input.correlation_id,
      parent_execution_id: input.parent_execution_id,
      tags: input.tags || {},
      triggered_by: userId,
      created_by: userId,
      metrics: {
        start_time: new Date(),
        end_time: new Date(),
        duration: 0,
        cpu_time_ms: 0,
        memory_peak_mb: 0,
        memory_avg_mb: 0,
        network_in_bytes: 0,
        network_out_bytes: 0,
        disk_reads: 0,
        disk_writes: 0,
        io_wait_time_ms: 0,
        context_switches: 0,
        thread_count: 1,
        cost_usd: 0,
        tokens_processed: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        latency_percentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
        error_breakdown: {},
        throughput: { requests_per_second: 0, requests_per_minute: 0 },
      },
      retry_policy: {
        max_attempts: 3,
        backoff_multiplier: 2,
        initial_delay_ms: 1000,
        max_delay_ms: 60000,
        retryable_errors: ['TIMEOUT', 'NETWORK_ERROR', 'RESOURCE_UNAVAILABLE'],
        non_retryable_errors: ['VALIDATION_ERROR', 'AUTH_ERROR', 'NOT_FOUND', 'PERMISSION_DENIED'],
      },
    });

    const savedExecution = await this.executionRepository.save(execution);

    // Emit event for external listeners
    this.eventEmitter.emit('ai-agent.execution.created', {
      executionId: savedExecution.id,
      organizationId,
      userId,
    });

    // Queue for processing
    await this.scheduler.enqueueExecution(savedExecution);

    return savedExecution;
  }

  /**
   * Get execution details
   */
  async getExecution(
    executionId: string,
    organizationId: string,
  ): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    return execution;
  }

  /**
   * Cancel an execution
   */
  async cancelExecution(
    executionId: string,
    organizationId: string,
    userId: string,
  ): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (execution.status === ExecutionStatus.COMPLETED || 
        execution.status === ExecutionStatus.CANCELLED ||
        execution.status === ExecutionStatus.FAILED) {
      throw new BadRequestException(`Cannot cancel execution in status ${execution.status}`);
    }

    execution.status = ExecutionStatus.CANCELLED;
    execution.cancelled_by = userId;
    execution.cancelled_at = new Date();

    await this.executionRepository.save(execution);

    this.eventEmitter.emit('ai-agent.execution.cancelled', {
      executionId,
      organizationId,
      userId,
    });

    return execution;
  }

  /**
   * Retry a failed execution
   */
  async retryExecution(
    executionId: string,
    organizationId: string,
    options?: { fromCheckpoint?: boolean; delayMs?: number },
  ): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (execution.status !== ExecutionStatus.FAILED && execution.status !== ExecutionStatus.TIMEOUT) {
      throw new BadRequestException('Only failed or timed out executions can be retried');
    }

    // Create new execution with same parameters
    const newExecution = this.executionRepository.create({
      id: uuidv4(),
      organization_id: execution.organization_id,
      installation_id: execution.installation_id,
      name: execution.name,
      trigger: execution.trigger,
      status: ExecutionStatus.PENDING,
      input: execution.input,
      configuration: execution.configuration,
      context: options?.fromCheckpoint && execution.checkpoint?.state 
        ? { ...execution.context, variables: execution.checkpoint.state }
        : execution.context,
      checkpoint: execution.checkpoint,
      streaming: execution.streaming,
      notifications: execution.notifications,
      tags: execution.tags,
      correlation_id: execution.correlation_id,
      triggered_by: execution.created_by,
      created_by: execution.created_by,
      scheduled_at: options?.delayMs ? new Date(Date.now() + options.delayMs) : new Date(),
      metrics: {
        start_time: new Date(),
        end_time: new Date(),
        duration: 0,
        cpu_time_ms: 0,
        memory_peak_mb: 0,
        memory_avg_mb: 0,
        network_in_bytes: 0,
        network_out_bytes: 0,
        disk_reads: 0,
        disk_writes: 0,
        io_wait_time_ms: 0,
        context_switches: 0,
        thread_count: 1,
        cost_usd: 0,
        tokens_processed: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        latency_percentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
        error_breakdown: {},
        throughput: { requests_per_second: 0, requests_per_minute: 0 },
      },
      retry_policy: {
        max_attempts: execution.retry_policy?.max_attempts || 3,
        backoff_multiplier: execution.retry_policy?.backoff_multiplier || 2,
        initial_delay_ms: 100,
        max_delay_ms: execution.retry_policy?.max_delay_ms || 60000,
        retryable_errors: execution.retry_policy?.retryable_errors || ['TIMEOUT', 'NETWORK_ERROR'],
        non_retryable_errors: execution.retry_policy?.non_retryable_errors || ['VALIDATION_ERROR'],
      },
      parent_execution_id: executionId,
      metadata: { ...execution.metadata, retried: true, retry_reason: options?.fromCheckpoint ? 'checkpoint' : 'manual' },
    });

    const savedExecution = await this.executionRepository.save(newExecution);

    this.eventEmitter.emit('ai-agent.execution.retried', {
      executionId: savedExecution.id,
      parentExecutionId: executionId,
      organizationId,
    });

    return savedExecution;
  }

  /**
   * List executions with filters
   */
  async listExecutions(
    organizationId: string,
    filters: {
      status?: ExecutionStatus[];
      trigger?: ExecutionTrigger[];
      page?: number;
      limit?: number;
      offset?: number;
      createdAfter?: Date;
      createdBefore?: Date;
      search?: string;
      tags?: Record<string, string>;
    } = {},
  ): Promise<{ data: AiAgentExecution[]; total: number }> {
    const query = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId });

    if (filters.status && filters.status.length > 0) {
      query.andWhere('execution.status IN (:...statuses)', { statuses: filters.status });
    }

    if (filters.trigger && filters.trigger.length > 0) {
      query.andWhere('execution.trigger IN (:...triggers)', { triggers: filters.trigger });
    }

    if (filters.createdAfter) {
      query.andWhere('execution.created_at >= :createdAfter', { createdAfter: filters.createdAfter });
    }

    if (filters.createdBefore) {
      query.andWhere('execution.created_at <= :createdBefore', { createdBefore: filters.createdBefore });
    }

    if (filters.search) {
      query.andWhere('execution.name ILIKE :search', { search: `%${filters.search}%` });
    }

    const limit = filters.limit || 50;
    const offset = filters.offset ?? ((filters.page ? Math.max(1, filters.page) - 1 : 0) * limit);

    query.orderBy('execution.created_at', 'DESC');
    query.skip(offset);
    query.take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  /**
   * Get execution metrics
   */
  async getExecutionMetrics(
    executionId: string,
    organizationId: string,
    metricTypes?: string[],
  ): Promise<ExecutionMetric[]> {
    const query = this.metricRepository.createQueryBuilder('metric')
      .where('metric.execution_id = :executionId', { executionId })
      .andWhere('metric.organization_id = :organizationId', { organizationId });

    if (metricTypes && metricTypes.length > 0) {
      query.andWhere('metric.metric_type IN (:...types)', { types: metricTypes });
    }

    return query.orderBy('metric.created_at', 'ASC').getMany();
  }

  /**
   * Get execution logs
   */
  async getExecutionLogs(
    executionId: string,
    organizationId: string,
    level?: 'debug' | 'info' | 'warn' | 'error',
  ): Promise<ExecutionLog[]> {
    let query = this.logRepository.createQueryBuilder('log')
      .where('log.execution_id = :executionId', { executionId })
      .andWhere('log.timestamp IS NOT NULL')
      .orderBy('log.timestamp', 'ASC');

    if (level) {
      query = query.andWhere('log.level = :level', { level });
    }

    return query.getMany();
  }

  /**
   * Bulk execute multiple agents
   */
  async executeBatch(
    organizationId: string,
    executions: Array<{
      installation_id: string;
      name: string;
      input_data: Record<string, any>;
      configuration?: Record<string, any>;
    }>,
    userId: string,
    options?: { parallel?: number; stopOnError?: boolean },
  ): Promise<{ created: AiAgentExecution[]; failed: Array<{ index: number; error: string }> }> {
    const parallel = options?.parallel || 5;
    const stopOnError = options?.stopOnError || false;
    const created: AiAgentExecution[] = [];
    const failed: Array<{ index: number; error: string }> = [];

    // Process in batches
    for (let i = 0; i < executions.length; i += parallel) {
      const batch = executions.slice(i, i + parallel);
      
      const batchPromises = batch.map(async (exec, idx) => {
        try {
          const result = await this.executeExecution(
            organizationId,
            {
              installation_id: exec.installation_id,
              name: exec.name,
              input_data: exec.input_data,
              configuration: exec.configuration,
              trigger: ExecutionTrigger.BATCH,
            },
            userId,
          );
          return { success: true as const, result, index: i + idx };
        } catch (error) {
          return { success: false as const, error: error as Error, index: i + idx };
        }
      });

      const results = await Promise.allSettled(batchPromises);

      for (const result of results) {
        if (result.status === 'fulfilled') {
          const r = result.value;
          if (r.success) {
            created.push(r.result);
          } else {
            failed.push({ index: r.index, error: r.error.message });
          }
        } else {
          failed.push({ index: i + (results.indexOf(result) as number), error: 'Unknown error' });
        }
      }

      if (stopOnError && failed.length > 0) {
        break;
      }
    }

    return { created, failed };
  }

  private startWorkerHealthMonitor() {
    let running = false;
    this.workerHealthInterval = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        const workers = await this.workerNodeRepository.find({
          where: { status: In([WorkerStatus.ONLINE, WorkerStatus.BUSY]) },
        });

        for (const worker of workers) {
          const now = new Date();
          const lastHeartbeat = worker.last_heartbeat || worker.created_at;
          const heartbeatAge = now.getTime() - lastHeartbeat.getTime();

          if (heartbeatAge > 60000) { // 1 minute
            if (worker.status !== WorkerStatus.OFFLINE) {
              worker.status = WorkerStatus.OFFLINE;
              await this.workerNodeRepository.save(worker);

              this.logger.warn(`Worker ${worker.name} marked as offline (last heartbeat: ${lastHeartbeat})`);
            }
          }
        }
      } catch (err) {
        this.logger.warn(`Worker health monitor error: ${(err as Error).message}`);
      } finally {
        running = false;
      }
    }, 30000); // Check every 30 seconds
  }

  private startTaskProcessor() {
    let running = false;
    this.taskProcessorInterval = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        const pendingTasks = await this.taskQueueRepository.find({
          where: { status: 'pending' },
          order: { priority: 'DESC', created_at: 'ASC' },
          take: 10,
        });

        for (const task of pendingTasks) {
          try {
            await this.orchestrator.processTask(task);
          } catch (error) {
            this.logger.error(`Failed to process task ${task.id}: ${(error as Error).message}`);
          }
        }
      } catch (err) {
        this.logger.warn(`Task processor sweep error: ${(err as Error).message}`);
      } finally {
        running = false;
      }
    }, 5000); // Check every 5 seconds with overlap guard
  }

  private async gracefulShutdown() {
    // Mark all running executions as cancelling
    const runningExecutions = await this.executionRepository.find({
      where: { status: In([ExecutionStatus.RUNNING, ExecutionStatus.QUEUED, ExecutionStatus.PROCESSING]) },
    });

    for (const execution of runningExecutions) {
      execution.status = ExecutionStatus.CANCELLED;
      execution.cancelled_at = new Date();
      await this.executionRepository.save(execution);
    }

    this.logger.log(`Graceful shutdown complete. Cancelled ${runningExecutions.length} executions.`);
  }

  // Monitoring hooks
  async recordExecutionStart(executionId: string, workerId: string) {
    this.currentExecutingCount++;
    
    await this.executionRepository.update(executionId, {
      status: ExecutionStatus.RUNNING,
      started_at: new Date(),
      started_by: workerId,
    });

    this.eventEmitter.emit('ai-agent.execution.started', { executionId, workerId });
  }

  async recordExecutionComplete(executionId: string, result: any) {
    this.currentExecutingCount--;
    
    await this.executionRepository.update(executionId, {
      status: ExecutionStatus.COMPLETED,
      completed_at: new Date(),
      result,
    });

    this.eventEmitter.emit('ai-agent.execution.completed', { executionId });
  }

  async recordExecutionFailed(executionId: string, error: Error) {
    this.currentExecutingCount--;
    
    await this.executionRepository.update(executionId, {
      status: ExecutionStatus.FAILED,
      failed_at: new Date(),
      error: {
        code: 'EXECUTION_ERROR',
        message: error.message,
        stack: error.stack,
        type: 'runtime',
        retryable: true,
      },
    });

    this.eventEmitter.emit('ai-agent.execution.failed', { executionId, error: error.message });
  }

  async updateExecutionProgress(executionId: string, progress: number, message?: string) {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (execution) {
      if (!execution.metadata) {
        execution.metadata = {};
      }
      execution.metadata.progress = progress;
      if (message) {
        execution.metadata.progress_message = message;
      }
      await this.executionRepository.save(execution);
    }
  }

  /**
   * Create an execution checkpoint for resumable execution
   */
  async createCheckpoint(
    executionId: string,
    organizationId: string,
    state: Record<string, any>,
    description?: string,
  ): Promise<{ checkpoint_id: string; created_at: Date }> {
    const execution = await this.getExecution(executionId, organizationId);

    const checkpointId = `chk_${executionId}_${Date.now()}`;

    execution.checkpoint = {
      enabled: true,
      interval_ms: 0,
      resume_enabled: true,
      state: {
        ...execution.checkpoint?.state,
        [checkpointId]: {
          state,
          description,
          created_at: new Date(),
        },
      },
    };

    await this.executionRepository.save(execution);

    return {
      checkpoint_id: checkpointId,
      created_at: new Date(),
    };
  }

  /**
   * Resume execution from a checkpoint
   */
  async resumeFromCheckpoint(
    executionId: string,
    organizationId: string,
    checkpointId: string,
  ): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (!execution.checkpoint?.state?.[checkpointId]) {
      throw new BadRequestException('Checkpoint not found');
    }

    const checkpointData = execution.checkpoint.state[checkpointId];

    // Create new execution with checkpointed state
    const newExecution = this.executionRepository.create({
      id: uuidv4(),
      organization_id: execution.organization_id,
      installation_id: execution.installation_id,
      name: execution.name,
      trigger: ExecutionTrigger.MANUAL,
      status: ExecutionStatus.PENDING,
      input: checkpointData.state,
      configuration: execution.configuration,
      context: { ...execution.context, resumed_from_checkpoint: checkpointId },
      checkpoint: execution.checkpoint,
      streaming: execution.streaming,
      notifications: execution.notifications,
      tags: execution.tags,
      correlation_id: execution.correlation_id,
      parent_execution_id: executionId,
      triggered_by: execution.created_by,
      created_by: execution.created_by,
      scheduled_at: new Date(),
      metadata: {
        ...execution.metadata,
        resumed_from_checkpoint: checkpointId,
        checkpoint_description: checkpointData.description,
      },
      metrics: {
        start_time: new Date(),
        end_time: new Date(),
        duration: 0,
        cpu_time_ms: 0,
        memory_peak_mb: 0,
        memory_avg_mb: 0,
        network_in_bytes: 0,
        network_out_bytes: 0,
        disk_reads: 0,
        disk_writes: 0,
        io_wait_time_ms: 0,
        context_switches: 0,
        thread_count: 1,
        cost_usd: 0,
        tokens_processed: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        latency_percentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
        error_breakdown: {},
        throughput: { requests_per_second: 0, requests_per_minute: 0 },
      },
      retry_policy: {
        max_attempts: 3,
        backoff_multiplier: 2,
        initial_delay_ms: 100,
        max_delay_ms: 60000,
        retryable_errors: ['TIMEOUT', 'NETWORK_ERROR', 'RESOURCE_UNAVAILABLE'],
        non_retryable_errors: ['VALIDATION_ERROR', 'AUTH_ERROR', 'NOT_FOUND', 'PERMISSION_DENIED'],
      },
    });

    const savedExecution = await this.executionRepository.save(newExecution);

    this.eventEmitter.emit('ai-agent.execution.resumed', {
      executionId: savedExecution.id,
      parentExecutionId: executionId,
      organizationId,
      checkpointId,
    });

    await this.scheduler.enqueueExecution(savedExecution);

    return savedExecution;
  }

  /**
   * List all available checkpoints for an execution
   */
  async listCheckpoints(
    executionId: string,
    organizationId: string,
  ): Promise<Array<{
    checkpoint_id: string;
    description?: string;
    created_at: Date;
  }>> {
    const execution = await this.getExecution(executionId, organizationId);

    const checkpoints = execution.checkpoint?.state
      ? Object.entries(execution.checkpoint.state)
          .map(([id, data]: [string, any]) => ({
            checkpoint_id: id,
            description: data.description,
            created_at: data.created_at,
          }))
          .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
      : [];

    return checkpoints;
  }

  /**
   * Execute a workflow with orchestration support
   */
  async executeWorkflow(
    organizationId: string,
    input: {
      workflow_id: string;
      trigger?: ExecutionTrigger;
      variables?: Record<string, any>;
      run_as_user_id?: string;
      dry_run?: boolean;
    },
    userId: string,
  ): Promise<{ execution_id: string; status: string; message: string }> {
    // Create a workflow execution - this would integrate with external workflow engines
    const executionName = `workflow-${input.workflow_id}-${Date.now()}`;

    const execution = this.executionRepository.create({
      id: uuidv4(),
      organization_id: organizationId,
      installation_id: input.workflow_id,
      name: executionName,
      trigger: input.trigger || ExecutionTrigger.WORKFLOW,
      status: input.dry_run ? ExecutionStatus.PENDING : ExecutionStatus.RUNNING,
      input: input.variables || {},
      configuration: { workflow_id: input.workflow_id, dry_run: input.dry_run },
      context: { triggered_by: userId },
      triggered_by: userId,
      created_by: userId,
      metadata: { workflow_execution: true },
      metrics: {
        start_time: new Date(),
        end_time: new Date(),
        duration: 0,
        cpu_time_ms: 0,
        memory_peak_mb: 0,
        memory_avg_mb: 0,
        network_in_bytes: 0,
        network_out_bytes: 0,
        disk_reads: 0,
        disk_writes: 0,
        io_wait_time_ms: 0,
        context_switches: 0,
        thread_count: 1,
        cost_usd: 0,
        tokens_processed: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        latency_percentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 },
        error_breakdown: {},
        throughput: { requests_per_second: 0, requests_per_minute: 0 },
      },
    });

    const savedExecution = await this.executionRepository.save(execution);

    if (!input.dry_run) {
      await this.scheduler.enqueueExecution(savedExecution);
    }

    return {
      execution_id: savedExecution.id,
      status: savedExecution.status,
      message: input.dry_run
        ? 'Workflow validation complete. No execution started.'
        : 'Workflow execution started successfully.',
    };
  }

  /**
   * Get execution tree (parent and children executions)
   */
  async getExecutionTree(
    executionId: string,
    organizationId: string,
    deep?: boolean,
  ): Promise<{
    root: AiAgentExecution;
    children: AiAgentExecution[];
    descendants?: AiAgentExecution[];
  }> {
    const root = await this.getExecution(executionId, organizationId);

    // Get direct children
    const children = await this.executionRepository.find({
      where: { parent_execution_id: executionId, organization_id: organizationId },
    });

    if (!deep) {
      return { root, children };
    }

    // Get all descendants recursively
    const descendants: AiAgentExecution[] = [];
    const toProcess = [...children];

    while (toProcess.length > 0) {
      const current = toProcess.shift()!;
      descendants.push(current);

      const nestedChildren = await this.executionRepository.find({
        where: { parent_execution_id: current.id, organization_id: organizationId },
      });

      toProcess.push(...nestedChildren);
    }

    return { root, children, descendants };
  }

  /**
   * Bulk status update for multiple executions
   */
  async bulkUpdateStatus(
    organizationId: string,
    updates: Array<{
      execution_id: string;
      status: ExecutionStatus;
      reason?: string;
    }>,
    userId: string,
  ): Promise<{ updated: number; failed: number; errors: Array<{ execution_id: string; error: string }> }> {
    let updated = 0;
    const errors: Array<{ execution_id: string; error: string }> = [];

    for (const update of updates) {
      try {
        const execution = await this.executionRepository.findOne({
          where: { id: update.execution_id, organization_id: organizationId },
        });

        if (!execution) {
          errors.push({ execution_id: update.execution_id, error: 'Execution not found' });
          continue;
        }

        execution.status = update.status;
        if (update.reason) {
          if (!execution.metadata) execution.metadata = {};
          execution.metadata.status_change_reason = update.reason;
        }
        if (update.status === ExecutionStatus.CANCELLED) {
          execution.cancelled_by = userId;
          execution.cancelled_at = new Date();
        }

        await this.executionRepository.save(execution);
        updated++;

        this.eventEmitter.emit('ai-agent.execution.status.updated', {
          executionId: update.execution_id,
          organizationId,
          newStatus: update.status,
          userId,
        });
      } catch (error) {
        errors.push({ execution_id: update.execution_id, error: (error as Error).message });
      }
    }

    return { updated, failed: errors.length, errors };
  }

  // ==================== EXPORT ENDPOINTS ====================

  /**
   * Export executions data
   */
  async exportExecutions(
    organizationId: string,
    filters?: Record<string, any>,
    format: 'json' | 'csv' = 'json',
  ): Promise<{ data: any[]; format: string; count: number }> {
    const query = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId });

    if (filters?.status) {
      query.andWhere('execution.status IN (:...statuses)', { statuses: Array.isArray(filters.status) ? filters.status : [filters.status] });
    }

    if (filters?.trigger) {
      query.andWhere('execution.trigger = :trigger', { trigger: filters.trigger });
    }

    if (filters?.fromDate) {
      query.andWhere('execution.created_at >= :fromDate', { fromDate: new Date(filters.fromDate) });
    }

    if (filters?.toDate) {
      query.andWhere('execution.created_at <= :toDate', { toDate: new Date(filters.toDate) });
    }

    const executions = await query.orderBy('execution.created_at', 'DESC').getMany();

    const data = executions.map(e => ({
      id: e.id,
      name: e.name,
      status: e.status,
      trigger: e.trigger,
      duration_ms: e.metrics?.duration,
      cost_usd: e.metrics?.cost_usd,
      result_summary: e.result?.summary,
      error: e.error?.message,
      started_at: e.started_at,
      completed_at: e.completed_at,
      created_at: e.created_at,
    }));

    return { data, format, count: data.length };
  }

  /**
   * Export metrics data
   */
  async exportMetrics(
    organizationId: string,
    metricTypes?: string[],
    days = 30,
    format: 'json' | 'csv' = 'json',
  ): Promise<{ data: any[]; format: string; count: number }> {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const query = this.metricRepository.createQueryBuilder('metric')
      .innerJoin('execution', 'execution', 'metric.execution_id = execution.id')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('metric.created_at >= :cutoff', { cutoff: cutoffDate });

    if (metricTypes && metricTypes.length > 0) {
      query.andWhere('metric.metric_type IN (:...types)', { types: metricTypes });
    }

    const metrics = await query.getMany();

    const data = metrics.map(m => ({
      id: m.id,
      execution_id: m.execution_id,
      metric_type: m.metric_type,
      value: m.value,
      unit: m.unit,
      tags: m.tags,
      created_at: m.created_at,
    }));

    return { data, format, count: data.length };
  }

  // ==================== SCHEDULER ENDPOINTS ====================

  /**
   * Get scheduled executions
   */
  async getScheduledExecutions(
    organizationId: string,
    includePast = false,
    pendingOnly = false,
  ): Promise<{
    pending: AiAgentExecution[];
    scheduled: AiAgentExecution[];
    past?: AiAgentExecution[];
  }> {
    const now = new Date();

    const pendingQuery = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.status = :status', { status: ExecutionStatus.PENDING });

    const pending = await pendingQuery.getMany();

    const scheduledQuery = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.scheduled_at IS NOT NULL')
      .andWhere('execution.scheduled_at > :now', { now });

    if (pendingOnly) {
      return { pending, scheduled: [] };
    }

    const scheduled = await scheduledQuery
      .orderBy('execution.scheduled_at', 'ASC')
      .getMany();

    let past: AiAgentExecution[] = [];
    if (includePast) {
      const pastQuery = this.executionRepository.createQueryBuilder('execution')
        .where('execution.organization_id = :organizationId', { organizationId })
        .andWhere('execution.scheduled_at IS NOT NULL')
        .andWhere('execution.scheduled_at <= :now', { now });

      past = await pastQuery
        .orderBy('execution.scheduled_at', 'DESC')
        .take(100)
        .getMany();
    }

    return { pending, scheduled, ...(includePast && { past }) };
  }

  /**
   * Cancel scheduled execution
   */
  async cancelScheduledExecution(
    organizationId: string,
    executionId: string,
    userId: string,
  ): Promise<AiAgentExecution> {
    const execution = await this.getExecution(executionId, organizationId);

    if (execution.status === ExecutionStatus.COMPLETED ||
        execution.status === ExecutionStatus.CANCELLED) {
      throw new BadRequestException('Cannot cancel completed or cancelled execution');
    }

    execution.status = ExecutionStatus.CANCELLED;
    execution.cancelled_by = userId;
    execution.cancelled_at = new Date();

    await this.executionRepository.save(execution);

    // Also cancel from task queue if exists
    await this.taskQueueRepository.update(
      { execution_id: executionId },
      { status: 'cancelled', error: 'Cancelled by user' },
    );

    return execution;
  }

  // ==================== HELPER ENDPOINTS ====================

  /**
   * Get execution counts by status
   */
  async getExecutionCounts(organizationId: string): Promise<Record<string, number>> {
    const statuses = Object.values(ExecutionStatus);
    const counts: Record<string, number> = {};

    for (const status of statuses) {
      counts[status] = await this.executionRepository.count({
        where: { organization_id: organizationId, status },
      });
    }

    return counts;
  }

  /**
   * Get average execution time by installation
   */
  async getAverageExecutionTimeByInstallation(
    organizationId: string,
    days = 7,
    limit = 10,
  ): Promise<Array<{ installation_id: string; avg_duration_ms: number; count: number }>> {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const results = await this.executionRepository
      .createQueryBuilder('execution')
      .select('execution.installation_id', 'installation_id')
      .select('AVG(execution.metrics->0->\'duration\')', 'avg_duration_ms')
      .select('COUNT(*)', 'count')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :cutoff', { cutoff: cutoffDate })
      .andWhere('execution.status = :status', { status: ExecutionStatus.COMPLETED })
      .groupBy('execution.installation_id')
      .orderBy('avg_duration_ms', 'DESC')
      .limit(limit)
      .getRawMany();

    return results.map(r => ({
      installation_id: r.installation_id,
      avg_duration_ms: parseFloat(r.avg_duration_ms) || 0,
      count: parseInt(r.count) || 0,
    }));
  }

  async rescheduleExecution(
    executionId: string,
    dto: { scheduled_at?: Date | string; reason?: string },
    organizationId?: string,
  ): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: organizationId ? { id: executionId, organization_id: organizationId } : { id: executionId },
    });
    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }
    const newSchedule = dto.scheduled_at ? new Date(dto.scheduled_at) : new Date();
    await this.scheduler.rescheduleExecution(executionId, { scheduled_at: newSchedule });
    return this.executionRepository.findOneOrFail({ where: { id: executionId } });
  }

  async generateHealthReport(organizationId: string) {
    return this.monitoring.generateHealthReport(organizationId);
  }

  async getSystemMetrics(organizationId: string) {
    return this.monitoring.getSystemMetrics(organizationId);
  }

  async detectAnomalies(organizationId: string) {
    return this.monitoring.detectAnomalies(organizationId);
  }

  async getQueueStats(organizationId: string) {
    return this.scheduler.getQueueStats(organizationId);
  }
}