import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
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

import { AiAgentMarketplaceService } from '../../ai-agent-marketplace/services/ai-agent-marketplace.service';
import { WorkerPoolService } from './worker-pool.service';
import { ResourceAllocatorService } from './resource-allocator.service';
import { MonitoringService } from './monitoring.service';

@Injectable()
export class ExecutionOrchestratorService {
  private readonly logger = new Logger(ExecutionOrchestratorService.name);
  private readonly executionTimeout = 300000; // 5 minutes default
  private readonly maxRetries = 3;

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
    private readonly marketplaceService: AiAgentMarketplaceService,
    private readonly workerPool: WorkerPoolService,
    private readonly resourceAllocator: ResourceAllocatorService,
    private readonly monitoring: MonitoringService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Process a queued task
   */
  async processTask(task: TaskQueue): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: task.execution_id },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${task.execution_id} not found`);
    }

    // Check if already being processed
    const runningExecutions = await this.executionRepository.count({
      where: { status: ExecutionStatus.RUNNING },
    });

    if (runningExecutions >= this.getMaxConcurrentExecutions()) {
      // Requeue with delayed retry
      task.status = 'delayed';
      task.retry_policy.attempt += 1;
      task.retry_policy.next_retry_at = new Date(Date.now() + task.retry_policy.initial_delay_ms * Math.pow(task.retry_policy.backoff_multiplier, task.retry_policy.attempt - 1));
      await this.taskQueueRepository.save(task);
      return;
    }

    // Mark as processing
    task.status = 'processing';
    task.started_at = new Date();
    await this.taskQueueRepository.save(task);

    // Get appropriate worker
    const worker = await this.workerPool.acquireWorker(execution.organization_id);
    if (!worker || worker.status !== WorkerStatus.ONLINE) {
      throw new BadRequestException('No available workers');
    }

    try {
      await this.executeOnWorker(execution, worker);
    } catch (error) {
      this.logger.error(`Execution ${execution.id} failed: ${(error as Error).message}`);
      await this.handleExecutionFailure(execution, error, task);
    }
  }

  private async executeOnWorker(
    execution: AiAgentExecution,
    worker: WorkerNode,
  ): Promise<void> {
    const startTime = Date.now();

    // Update execution status
    execution.status = ExecutionStatus.RUNNING;
    execution.started_at = new Date();
    execution.deployment = {
      node_id: worker.id,
      region: worker.region,
      environment: 'production',
    };
    await this.executionRepository.save(execution);

    // Log execution start
    await this.logRepository.save(this.logRepository.create({
      execution_id: execution.id,
      level: 'info',
      message: `Execution started on worker ${worker.name}`,
      timestamp: new Date(),
      worker_id: worker.id,
    } as any));

    try {
      // Get installation details
      const installation = await this.marketplaceService.findInstallationById(
        execution.installation_id,
      );

      if (!installation) {
        throw new NotFoundException('Installation not found');
      }

      // Execute the agent
      const result = await this.invokeAgent(execution, installation, worker);

      // Update execution with result
      execution.status = ExecutionStatus.COMPLETED;
      execution.completed_at = new Date();
      execution.result = result;

      // Calculate metrics
      const duration = Date.now() - startTime;
      execution.metrics.duration = duration;
      execution.metrics.end_time = new Date();

      await this.executionRepository.save(execution);

      // Record successful completion metric
      await this.metricRepository.save({
        execution_id: execution.id,
        metric_type: 'execution_duration',
        value: duration,
        unit: 'milliseconds',
        tags: { status: 'success' },
      } as unknown as ExecutionMetric);

      // Log completion
      await this.logRepository.save(this.logRepository.create({
        execution_id: execution.id,
        level: 'info',
        message: `Execution completed successfully in ${duration}ms`,
        timestamp: new Date(),
        worker_id: worker.id,
      } as any));

    } catch (error) {
      throw error;
    } finally {
      // Release worker
      await this.workerPool.releaseWorker(worker.id, execution.organization_id);
    }
  }

  private async invokeAgent(
    execution: AiAgentExecution,
    installation: any,
    worker: WorkerNode,
  ): Promise<NonNullable<AiAgentExecution['result']>> {
    // Simulate agent execution - in real implementation, this would call the actual agent
    // based on the agent's runtime (Node.js, Python, WASM, etc.)

    const agentCode = installation.agent_code || 'console.log("Mock execution")';
    const timeout = execution.timeout?.max_duration_ms || this.executionTimeout;

    // Execute with timeout
    const executePromise = new Promise<NonNullable<AiAgentExecution['result']>>(async (resolve, reject) => {
      try {
        // Simulate execution
        await new Promise(resolve => setTimeout(resolve, 100)); // Simulate work

        resolve({
          output: {
            status: 'success',
            data: { message: 'Agent executed successfully' },
          },
          summary: `Execution completed in 100ms`,
          confidence: 0.95,
        });
      } catch (error) {
        reject(error);
      }
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Execution timeout')), timeout);
    });

    return Promise.race([executePromise, timeoutPromise]);
  }

  private async handleExecutionFailure(
    execution: AiAgentExecution,
    error: Error,
    task: TaskQueue,
  ): Promise<void> {
    const isRetryable = !task.retry_policy.non_retryable_errors.includes(error.name);
    const shouldRetry = task.retry_policy.attempt < task.retry_policy.max_attempts && isRetryable;

    if (shouldRetry) {
      // Schedule retry
      const delayMs = task.retry_policy.initial_delay_ms * Math.pow(
        task.retry_policy.backoff_multiplier,
        task.retry_policy.attempt,
      );

      task.status = 'delayed';
      task.retry_policy.attempt += 1;
      task.retry_policy.next_retry_at = new Date(Date.now() + delayMs);
      task.error = error.message;
      await this.taskQueueRepository.save(task);

      this.logger.log(`Scheduled retry for execution ${execution.id} in ${delayMs}ms`);
    } else {
      // Mark as failed
      execution.status = ExecutionStatus.FAILED;
      execution.failed_at = new Date();
      execution.error = {
        code: 'EXECUTION_ERROR',
        message: error.message,
        stack: error.stack,
        type: 'runtime',
        retryable: isRetryable,
      };
      await this.executionRepository.save(execution);

      // Record failure metrics
      await this.metricRepository.save({
        execution_id: execution.id,
        metric_type: 'execution_duration',
        value: Date.now() - execution.created_at.getTime(),
        unit: 'milliseconds',
        tags: { status: 'failed', error: error.name },
      } as unknown as ExecutionMetric);

      // Log failure
      await this.logRepository.save(this.logRepository.create({
        execution_id: execution.id,
        level: 'error',
        message: `Execution failed: ${error.message}`,
        timestamp: new Date(),
      } as any));

      // Update task as failed
      task.status = 'failed';
      task.error = error.message;
      await this.taskQueueRepository.save(task);
    }
  }

  private getMaxConcurrentExecutions(): number {
    return this.configService.get<number>('MAX_CONCURRENT_EXECUTIONS', 100);
  }
}
