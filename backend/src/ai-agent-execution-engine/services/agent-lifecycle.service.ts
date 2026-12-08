import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';

import { AiAgentExecution, ExecutionStatus, ExecutionTrigger } from '../entities/ai-agent-execution.entity';
import { ExecutionLog } from '../entities/execution-log.entity';
import { TaskQueue } from '../entities/task-queue.entity';
import { WorkerNode, WorkerStatus } from '../entities/worker-node.entity';
import { ResourcePool } from '../entities/resource-pool.entity';

import { AiAgentMarketplaceService } from '../../ai-agent-marketplace/services/ai-agent-marketplace.service';

@Injectable()
export class AgentLifecycleService {
  private readonly logger = new Logger(AgentLifecycleService.name);
  private readonly lifecycleHooks: Map<string, Array<(context: any) => Promise<void>>> = new Map();
  private readonly terminationGracePeriod = 30000; // 30 seconds

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(ExecutionLog)
    private readonly logRepository: Repository<ExecutionLog>,
    @InjectRepository(TaskQueue)
    private readonly taskQueueRepository: Repository<TaskQueue>,
    @InjectRepository(WorkerNode)
    private readonly workerNodeRepository: Repository<WorkerNode>,
    @InjectRepository(ResourcePool)
    private readonly resourcePoolRepository: Repository<ResourcePool>,
    private readonly marketplaceService: AiAgentMarketplaceService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Register a lifecycle hook for an agent execution
   */
  registerLifecycleHook(executionId: string, hookType: 'onStart' | 'onPause' | 'onResume' | 'onTerminate' | 'onComplete', callback: (context: any) => Promise<void>): string {
    const hookKey = `${executionId}:${hookType}`;
    if (!this.lifecycleHooks.has(hookKey)) {
      this.lifecycleHooks.set(hookKey, []);
    }
    this.lifecycleHooks.get(hookKey)!.push(callback);
    return hookKey;
  }

  /**
   * Remove a lifecycle hook
   */
  unregisterLifecycleHook(hookKey: string): boolean {
    return this.lifecycleHooks.delete(hookKey);
  }

  /**
   * Pause an execution (suspend, not cancel)
   */
  async pauseExecution(executionId: string, organizationId: string, reason?: string): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (execution.status === ExecutionStatus.COMPLETED || 
        execution.status === ExecutionStatus.FAILED || 
        execution.status === ExecutionStatus.CANCELLED) {
      throw new BadRequestException(`Cannot pause execution in status ${execution.status}`);
    }

    if (execution.status === ExecutionStatus.PAUSED) {
      throw new ConflictException('Execution is already paused');
    }

    execution.status = ExecutionStatus.PAUSED;
    execution.paused_at = new Date();
    execution.metadata = execution.metadata || {};
    execution.metadata.pause_reason = reason;

    await this.executionRepository.save(execution);

    // Emit lifecycle event
    await this.emitLifecycleEvent(executionId, 'onPause', { reason, pausedBy: 'user' });

    this.logger.log(`Execution ${executionId} paused for reason: ${reason}`);
    return execution;
  }

  /**
   * Resume a paused execution
   */
  async resumeExecution(executionId: string, organizationId: string, resumeFromCheckpoint?: boolean): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (execution.status !== ExecutionStatus.PAUSED) {
      throw new BadRequestException(`Cannot resume execution in status ${execution.status}`);
    }

    // If resuming from checkpoint and checkpoint exists
    if (resumeFromCheckpoint && execution.checkpoint?.state) {
      execution.context = {
        ...execution.context,
        variables: execution.checkpoint.state,
      };
      execution.metadata = execution.metadata || {};
      execution.metadata.resume_from_checkpoint = true;
    }

    execution.status = ExecutionStatus.QUEUED;
    execution.resumed_at = new Date();
    delete execution.paused_at;

    await this.executionRepository.save(execution);

    // Add to task queue for processing
    await this.taskQueueRepository.save({
      execution_id: executionId,
      queue_name: 'resume_pipeline',
      priority: execution.priority,
      scheduled_at: new Date(),
      payload: { resume_from_checkpoint: resumeFromCheckpoint },
    });

    // Emit lifecycle event
    await this.emitLifecycleEvent(executionId, 'onResume', { resumeFromCheckpoint });

    this.logger.log(`Execution ${executionId} resumed${resumeFromCheckpoint ? ' from checkpoint' : ''}`);
    return execution;
  }

  /**
   * Terminate execution with graceful shutdown
   */
  async terminateExecution(
    executionId: string,
    organizationId: string,
    userId: string,
    options?: { 
      force?: boolean; 
      reason?: string;
      drainWorkers?: boolean;
    },
  ): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (![ExecutionStatus.RUNNING, ExecutionStatus.PAUSED, ExecutionStatus.QUEUED, ExecutionStatus.PROCESSING].includes(execution.status)) {
      throw new BadRequestException(`Cannot terminate execution in status ${execution.status}`);
    }

    const previousStatus = execution.status;
    execution.status = ExecutionStatus.CANCELLED;
    execution.cancelled_by = userId;
    execution.cancelled_at = new Date();
    execution.metadata = execution.metadata || {};
    execution.metadata.termination_reason = options?.reason;
    execution.metadata.termination_mode = options?.force ? 'force' : 'graceful';

    // Log termination
    await this.logRepository.save({
      execution_id: executionId,
      level: 'warn',
      message: `Execution terminated (${previousStatus}): ${options?.reason || 'User requested'}`,
      timestamp: new Date(),
      worker_id: execution.deployment?.node_id,
    });

    await this.executionRepository.save(execution);

    // Cancel any queued tasks
    await this.taskQueueRepository.update(
      { execution_id: executionId, status: In(['pending', 'delayed']) },
      { status: 'cancelled', error: options?.reason || 'Terminated by user' }
    );

    // Emit lifecycle events
    await this.emitLifecycleEvent(executionId, 'onTerminate', { 
      reason: options?.reason,
      force: options?.force,
      previousStatus,
    });

    this.eventEmitter.emit('ai-agent.execution.terminated', {
      executionId,
      organizationId,
      userId,
      previousStatus,
    });

    this.logger.log(`Execution ${executionId} terminated (mode: ${options?.force ? 'force' : 'graceful'})`);
    return execution;
  }

  /**
   * Scale execution resources
   */
  async scaleExecution(
    executionId: string,
    organizationId: string,
    resources: {
      cpu?: string;
      memory?: string;
      storage?: string;
      gpu?: number;
    },
  ): Promise<AiAgentExecution> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (execution.status !== ExecutionStatus.RUNNING) {
      throw new BadRequestException('Can only scale running executions');
    }

    // Update execution metadata with new resources
    execution.metadata = execution.metadata || {};
    execution.metadata.resources_scaled = {
      ...execution.metadata.resources_scaled,
      ...resources,
      scaled_at: new Date(),
    };

    await this.executionRepository.save(execution);

    // Emit event for resource manager
    this.eventEmitter.emit('ai-agent.execution.resources.scaled', {
      executionId,
      organizationId,
      resources,
    });

    this.logger.log(`Execution ${executionId} scaled with resources: ${JSON.stringify(resources)}`);
    return execution;
  }

  /**
   * Attach additional workers to execution
   */
  async attachWorkers(
    executionId: string,
    organizationId: string,
    workerIds: string[],
  ): Promise<{ success: number; failed: number; errors: Array<{ workerId: string; error: string }> }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (execution.status !== ExecutionStatus.RUNNING) {
      throw new BadRequestException('Can only attach workers to running executions');
    }

    const errors: Array<{ workerId: string; error: string }> = [];
    let success = 0;

    for (const workerId of workerIds) {
      const worker = await this.workerNodeRepository.findOne({ where: { id: workerId } });
      if (!worker) {
        errors.push({ workerId, error: 'Worker not found' });
        continue;
      }

      if (worker.status !== WorkerStatus.ONLINE && worker.status !== WorkerStatus.BUSY) {
        errors.push({ workerId, error: `Worker status is ${worker.status}` });
        continue;
      }

      // Mark worker as dedicated to this execution
      worker.status = WorkerStatus.BUSY;
      worker.current_task = executionId;
      await this.workerNodeRepository.save(worker);
      success++;
    }

    return { success, failed: errors.length, errors };
  }

  /**
   * Get execution lifecycle state
   */
  async getLifecycleState(executionId: string, organizationId: string): Promise<{
    status: ExecutionStatus;
    createdAt: Date;
    startedAt?: Date;
    completedAt?: Date;
    pausedAt?: Date;
    resumedAt?: Date;
    cancelledAt?: Date;
    failedAt?: Date;
    lastUpdated: Date;
    checkpointAvailable: boolean;
    checkpoint?: any;
    metadata: Record<string, any>;
  }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    return {
      status: execution.status,
      createdAt: execution.created_at,
      startedAt: execution.started_at,
      completedAt: execution.completed_at,
      pausedAt: execution.paused_at || undefined,
      resumedAt: execution.resumed_at,
      cancelledAt: execution.cancelled_at,
      failedAt: execution.failed_at,
      lastUpdated: execution.updated_at,
      checkpointAvailable: !!execution.checkpoint?.state,
      checkpoint: execution.checkpoint,
      metadata: execution.metadata || {},
    };
  }

  /**
   * Emit lifecycle event to registered hooks
   */
  private async emitLifecycleEvent(executionId: string, eventType: string, data: any): Promise<void> {
    const hookKey = `${executionId}:${eventType}`;
    const hooks = this.lifecycleHooks.get(hookKey);
    
    if (hooks) {
      await Promise.all(hooks.map(async (hook) => {
        try {
          await hook(data);
        } catch (error) {
          this.logger.error(`Lifecycle hook ${hookKey} failed: ${(error as Error).message}`);
        }
      }));
    }
  }

  /**
   * Bulk pause executions
   */
  async bulkPause(
    executionIds: string[],
    organizationId: string,
    reason?: string,
  ): Promise<{ paused: string[]; failed: Array<{ id: string; error: string }> }> {
    const paused: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    // Get all executions in a single query
    const executions = await this.executionRepository.find({
      where: {
        id: In(executionIds),
        organization_id: organizationId,
      },
    });

    const executionMap = new Map(executions.map(e => [e.id, e]));

    for (const id of executionIds) {
      const execution = executionMap.get(id);
      if (!execution) {
        failed.push({ id, error: 'Execution not found' });
        continue;
      }

      if (![ExecutionStatus.RUNNING, ExecutionStatus.QUEUED, ExecutionStatus.PROCESSING].includes(execution.status)) {
        failed.push({ id, error: `Cannot pause execution in status ${execution.status}` });
        continue;
      }

      execution.status = ExecutionStatus.PAUSED;
      execution.paused_at = new Date();
      await this.executionRepository.save(execution);
      paused.push(id);
    }

    return { paused, failed };
  }

  /**
   * Bulk resume executions
   */
  async bulkResume(
    executionIds: string[],
    organizationId: string,
    options?: { resumeFromCheckpoint?: boolean },
  ): Promise<{ resumed: string[]; failed: Array<{ id: string; error: string }> }> {
    const resumed: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    const executions = await this.executionRepository.find({
      where: {
        id: In(executionIds),
        organization_id: organizationId,
        status: ExecutionStatus.PAUSED,
      },
    });

    const executionMap = new Map(executions.map(e => [e.id, e]));

    for (const id of executionIds) {
      const execution = executionMap.get(id);
      if (!execution) {
        failed.push({ id, error: 'Execution not found or not paused' });
        continue;
      }

      execution.status = ExecutionStatus.QUEUED;
      execution.resumed_at = new Date();
      delete execution.paused_at;
      await this.executionRepository.save(execution);

      // Add to queue
      await this.taskQueueRepository.save({
        execution_id: id,
        queue_name: 'resume_pipeline',
        priority: execution.priority,
        scheduled_at: new Date(),
        payload: { resumeFromCheckpoint: options?.resumeFromCheckpoint || false },
      });

      resumed.push(id);
    }

    return { resumed, failed };
  }
}