import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
} from '../entities/ai-agent-execution.entity';
import { TaskQueue } from '../entities/task-queue.entity';
import { ExecutionLog } from '../entities/execution-log.entity';
import { ExecutionMetric } from '../entities/execution-metric.entity';

@Injectable()
export class ExecutionSchedulerService {
  private readonly logger = new Logger(ExecutionSchedulerService.name);
  private readonly batchSize = 10;
  private readonly maxRetries = 3;
  private processing = false;

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    @InjectRepository(TaskQueue)
    private readonly taskQueueRepository: Repository<TaskQueue>,
    @InjectRepository(ExecutionLog)
    private readonly logRepository: Repository<ExecutionLog>,
    @InjectRepository(ExecutionMetric)
    private readonly metricRepository: Repository<ExecutionMetric>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Enqueue an execution for processing
   */
  async enqueueExecution(execution: AiAgentExecution): Promise<TaskQueue> {
    const priority = this.calculatePriority(execution);
    
    const task = this.taskQueueRepository.create({
      id: execution.id,
      execution_id: execution.id,
      queue_name: this.getQueueName(execution),
      organization_id: execution.organization_id,
      status: 'pending',
      priority,
      payload: {
        input: execution.input,
        configuration: execution.configuration,
        context: execution.context,
        trigger: execution.trigger,
        timeout: execution.timeout,
        notifications: execution.notifications,
      },
      retry_policy: {
        attempt: 0,
        max_attempts: execution.retry_policy?.max_attempts || this.maxRetries,
        backoff_multiplier: execution.retry_policy?.backoff_multiplier || 2,
        initial_delay_ms: execution.retry_policy?.initial_delay_ms || 1000,
        max_delay_ms: execution.retry_policy?.max_delay_ms || 60000,
        retryable_errors: execution.retry_policy?.retryable_errors || ['TIMEOUT', 'NETWORK_ERROR'],
        non_retryable_errors: execution.retry_policy?.non_retryable_errors || ['VALIDATION_ERROR'],
        next_retry_at: null,
      },
      timeout_ms: execution.timeout?.max_duration_ms || 300000,
    });

    await this.taskQueueRepository.save(task);
    
    this.eventEmitter.emit('ai-agent.task.enqueued', {
      executionId: execution.id,
      queueName: task.queue_name,
      priority,
    });

    return task;
  }

  /**
   * Calculate task priority based on execution properties
   */
  private calculatePriority(execution: AiAgentExecution): number {
    let priority = 100;

    // Higher priority for manual triggers
    if (execution.trigger === ExecutionTrigger.MANUAL) priority += 50;
    
    // Higher priority for scheduled executions due soon
    if (execution.scheduled_at) {
      const timeToExecution = execution.scheduled_at.getTime() - Date.now();
      if (timeToExecution < 60000) priority += 30; // Due in less than 1 minute
      else if (timeToExecution < 300000) priority += 15; // Due in less than 5 minutes
    }

    // Higher priority for high-priority tags
    if (execution.tags?.priority === 'high') priority += 40;
    if (execution.tags?.priority === 'urgent') priority += 70;

    return priority;
  }

  /**
   * Get queue name for execution
   */
  private getQueueName(execution: AiAgentExecution): string {
    // Use organization-specific queue if specified
    if (execution.tags?.queue) {
      return `organization-${execution.organization_id}-${execution.tags.queue}`;
    }
    
    // Default to execution-type queue
    return `organization-${execution.organization_id}-${execution.installation_id.slice(0, 8)}`;
  }

  /**
   * Process scheduled tasks (cron job)
   */
  @Cron(CronExpression.EVERY_5_SECONDS)
  async processScheduledTasks(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    try {
      await this.processPendingTasks();
    } catch (error) {
      this.logger.error('Error processing scheduled tasks', (error as Error).stack);
    } finally {
      this.processing = false;
    }
  }

  /**
   * Process all pending tasks
   */
  private async processPendingTasks(): Promise<void> {
    // Get pending tasks ordered by priority
    const pendingTasks = await this.taskQueueRepository
      .createQueryBuilder('task')
      .where('task.status = :status', { status: 'pending' })
      .orWhere(`
        (task.status = 'delayed' AND task.retry_policy->>'next_retry_at' < :now)
      `, { now: new Date().toISOString() })
      .orderBy('task.priority', 'DESC')
      .addOrderBy('task.created_at', 'ASC')
      .take(this.batchSize)
      .getMany();

    if (pendingTasks.length === 0) return;

    this.logger.debug(`Processing ${pendingTasks.length} pending tasks`);

    for (const task of pendingTasks) {
      try {
        // Update task status to processing
        task.status = 'processing';
        task.started_at = new Date();
        await this.taskQueueRepository.save(task);

        // Create execution if not exists
        let execution = await this.executionRepository.findOne({
          where: { id: task.execution_id },
        });

        if (!execution) {
          execution = await this.reconstructExecution(task);
        }

        // Process the task
        await this.processTask(execution, task);

      } catch (error) {
        this.logger.error(`Task ${task.id} failed: ${(error as Error).message}`);
        await this.handleTaskFailure(task, error);
      }
    }
  }

  /**
   * Reconstruct execution from task
   */
  private async reconstructExecution(task: TaskQueue): Promise<AiAgentExecution> {
    // This would typically fetch installation details and reconstruct execution
    // For now, create a minimal execution record
    const execution = this.executionRepository.create({
      id: task.execution_id,
      organization_id: task.organization_id,
      name: `Scheduled ${task.queue_name}`,
      trigger: ExecutionTrigger.SCHEDULED,
      status: ExecutionStatus.PENDING,
      input: task.payload?.input || {},
      configuration: task.payload?.configuration || {},
      context: task.payload?.context || {},
      scheduled_at: task.retry_policy.next_retry_at ? new Date(task.retry_policy.next_retry_at) : new Date(),
      timeout: task.timeout_ms ? { enabled: true, max_duration_ms: task.timeout_ms } : { enabled: false },
      notifications: task.payload?.notifications || { on_success: false, on_failure: false, on_completion: false, channels: {} },
    });

    return await this.executionRepository.save(execution);
  }

  /**
   * Process a single task
   */
  private async processTask(execution: AiAgentExecution, task: TaskQueue): Promise<void> {
    // Log task processing start
    await this.logRepository.save(this.logRepository.create({
      execution_id: execution.id,
      level: 'info',
      message: `Task processing started`,
      timestamp: new Date(),
      metadata: { task_id: task.id, queue_name: task.queue_name },
    } as any));

    // Record start metric
    await this.metricRepository.save({
      execution_id: execution.id,
      metric_type: 'task_queued_at',
      value: task.created_at?.getTime() || Date.now(),
      unit: 'milliseconds',
      tags: { queue: task.queue_name, priority: task.priority.toString() },
    } as unknown as ExecutionMetric);

    // Emit event for external processing
    this.eventEmitter.emit('ai-agent.task.processing', {
      executionId: execution.id,
      taskId: task.id,
      organizationId: execution.organization_id,
    });

    // Mark task as complete (actual execution would happen in orchestrator)
    task.status = 'completed';
    task.completed_at = new Date();
    await this.taskQueueRepository.save(task);
  }

  /**
   * Handle task failure with retry logic
   */
  private async handleTaskFailure(task: TaskQueue, error: Error): Promise<void> {
    const retryPolicy = task.retry_policy;
    const canRetry = retryPolicy.attempt < retryPolicy.max_attempts;

    if (canRetry) {
      // Schedule retry
      const delayMs = retryPolicy.initial_delay_ms * Math.pow(
        retryPolicy.backoff_multiplier,
        retryPolicy.attempt,
      );

      task.retry_policy.attempt += 1;
      task.retry_policy.next_retry_at = new Date(Date.now() + delayMs);
      task.status = 'delayed';
      task.error = error.message;

      await this.taskQueueRepository.save(task);

      this.eventEmitter.emit('ai-agent.task.retried', {
        taskId: task.id,
        attempt: task.retry_policy.attempt,
        delayMs,
      });
    } else {
      // Mark as failed
      task.status = 'failed';
      task.error = error.message;
      await this.taskQueueRepository.save(task);

      this.eventEmitter.emit('ai-agent.task.failed', {
        taskId: task.id,
        error: error.message,
      });
    }
  }

  /**
   * Cancel scheduled execution
   */
  async cancelExecution(executionId: string, organizationId: string): Promise<void> {
    const task = await this.taskQueueRepository.findOne({
      where: {
        execution_id: executionId,
        organization_id: organizationId,
      },
    });

    if (task) {
      task.status = 'cancelled';
      task.error = 'Cancelled by user';
      await this.taskQueueRepository.save(task);
    }

    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (execution) {
      execution.status = ExecutionStatus.CANCELLED;
      execution.cancelled_at = new Date();
      await this.executionRepository.save(execution);
    }
  }

  /**
   * Reschedule execution
   */
  async rescheduleExecution(
    executionId: string,
    newSchedule: {
      scheduled_at: Date;
      timezone?: string;
    },
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId },
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    execution.scheduled_at = newSchedule.scheduled_at;
    execution.status = ExecutionStatus.PENDING;
    await this.executionRepository.save(execution);

    // Remove and recreate task
    await this.taskQueueRepository.delete({ execution_id: executionId });
    await this.enqueueExecution(execution);

    this.eventEmitter.emit('ai-agent.execution.rescheduled', {
      executionId,
      scheduledAt: newSchedule.scheduled_at,
    });
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(organizationId: string): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    delayed: number;
    cancelled: number;
    total: number;
    byQueue: Record<string, { pending: number; processing: number }>;
  }> {
    const where = { organization_id: organizationId };

    const [pending, processing, completed, failed, delayed, cancelled] = await Promise.all([
      this.taskQueueRepository.count({ where: { ...where, status: 'pending' } }),
      this.taskQueueRepository.count({ where: { ...where, status: 'processing' } }),
      this.taskQueueRepository.count({ where: { ...where, status: 'completed' } }),
      this.taskQueueRepository.count({ where: { ...where, status: 'failed' } }),
      this.taskQueueRepository.count({ where: { ...where, status: 'delayed' } }),
      this.taskQueueRepository.count({ where: { ...where, status: 'cancelled' } }),
    ]);

    // Get by queue stats
    const tasks = await this.taskQueueRepository.find({
      where,
      select: ['queue_name', 'status'],
    });

    const byQueue: Record<string, { pending: number; processing: number }> = {};
    for (const task of tasks) {
      if (!byQueue[task.queue_name]) {
        byQueue[task.queue_name] = { pending: 0, processing: 0 };
      }
      if (task.status === 'pending') byQueue[task.queue_name].pending++;
      if (task.status === 'processing') byQueue[task.queue_name].processing++;
    }

    return {
      pending,
      processing,
      completed,
      failed,
      delayed,
      cancelled,
      total: pending + processing + completed + failed + delayed + cancelled,
      byQueue,
    };
  }

  /**
   * Clear completed tasks (cleanup)
   */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanupCompletedTasks(): Promise<void> {
    const cutoffDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago
    
    await this.taskQueueRepository
      .createQueryBuilder('task')
      .delete()
      .where('task.status IN (:...statuses)', { 
        statuses: ['completed', 'failed', 'cancelled'] 
      })
      .andWhere('task.completed_at < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log('Cleaned up completed tasks older than 7 days');
  }
}