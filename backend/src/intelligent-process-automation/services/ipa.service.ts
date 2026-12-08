import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import { CronJob } from 'cron';

import {
  IpaProcessEntity,
  IpaProcessExecutionEntity,
  IpaTaskEntity,
  IpaBotEntity,
  IpaProcessTemplateEntity,
  IpaAnalyticsEntity,
  ProcessType,
  ProcessStatus,
  ExecutionStatus,
  TaskType,
  TaskStatus,
  BotType,
  BotStatus,
  ProcessTriggerType,
  IpaEntities,
} from '../entities/ipa.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface ProcessFilters {
  type?: ProcessType;
  status?: ProcessStatus;
  category?: string;
  ownerId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ExecutionFilters {
  processId?: string;
  status?: ExecutionStatus;
  correlationId?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface TaskFilters {
  executionId?: string;
  processId?: string;
  assigneeId?: string;
  status?: TaskStatus;
  page?: number;
  limit?: number;
}

export interface BotFilters {
  type?: BotType;
  status?: BotStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export interface TemplateFilters {
  category?: string;
  type?: ProcessType;
  isPublic?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class IpaService implements OnModuleInit {
  private readonly logger = new Logger(IpaService.name);
  private readonly executionEngineUrl: string;
  private readonly maxConcurrentExecutions: number;
  private activeExecutions: Map<string, NodeJS.Timeout> = new Map();
  private botHeartbeats: Map<string, NodeJS.Timeout> = new Map();
  private scheduledTriggers: Map<string, CronJob> = new Map();

  constructor(
    @InjectRepository(IpaProcessEntity)
    private readonly processRepository: Repository<IpaProcessEntity>,
    @InjectRepository(IpaProcessExecutionEntity)
    private readonly executionRepository: Repository<IpaProcessExecutionEntity>,
    @InjectRepository(IpaTaskEntity)
    private readonly taskRepository: Repository<IpaTaskEntity>,
    @InjectRepository(IpaBotEntity)
    private readonly botRepository: Repository<IpaBotEntity>,
    @InjectRepository(IpaProcessTemplateEntity)
    private readonly templateRepository: Repository<IpaProcessTemplateEntity>,
    @InjectRepository(IpaAnalyticsEntity)
    private readonly analyticsRepository: Repository<IpaAnalyticsEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {
    this.executionEngineUrl = this.configService.get('IPA_EXECUTION_ENGINE_URL') || 'http://localhost:8004';
    this.maxConcurrentExecutions = this.configService.get('IPA_MAX_CONCURRENT_EXECUTIONS') || 10;
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.initializeSchedulers();
    } catch (error) {
      this.logger.warn(
        `Skipping initial IPA scheduler load: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async initializeSchedulers(): Promise<void> {
    const processes = await this.processRepository.find({
      where: { status: ProcessStatus.ACTIVE },
    });

    for (const process of processes) {
      if (process.triggerConfig?.type === ProcessTriggerType.SCHEDULE && process.triggerConfig?.scheduleCron) {
        this.scheduleProcessTrigger(process);
      }
    }
  }

  private scheduleProcessTrigger(process: IpaProcessEntity): void {
    if (this.scheduledTriggers.has(process.id)) {
      this.scheduledTriggers.get(process.id)?.stop();
    }

    const task = new CronJob(process.triggerConfig.scheduleCron, async () => {
      await this.executeProcess(process.organizationId, null, {
        processId: process.id,
        inputVariables: {},
        triggerType: ProcessTriggerType.SCHEDULE,
        triggerData: { scheduled: true },
      });
    });

    task.start();
    this.scheduledTriggers.set(process.id, task);
  }

  async createProcess(organizationId: string, userId: string, dto: any): Promise<IpaProcessEntity> {
    const process = this.processRepository.create({
      organizationId,
      name: dto.name,
      displayName: dto.displayName,
      description: dto.description,
      type: dto.type,
      category: dto.category,
      status: ProcessStatus.DRAFT,
      version: 1,
      bpmnXml: dto.bpmnXml,
      flowDefinition: dto.flowDefinition,
      triggerConfig: dto.triggerConfig,
      inputSchema: dto.inputSchema,
      outputSchema: dto.outputSchema,
      slaConfig: dto.slaConfig,
      executionConfig: dto.executionConfig,
      tags: dto.tags || [],
      ownerId: dto.ownerId,
      stewardIds: dto.stewardIds || [],
      documentation: dto.documentation,
      documentationUrl: dto.documentationUrl,
      createdBy: userId,
    });

    const savedProcess = await this.processRepository.save(process);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.process.create',
      resourceType: 'ipa_process',
      resourceId: savedProcess.id,
      metadata: { name: dto.name, type: dto.type, category: dto.category },
    });

    this.eventEmitter.emit('ipa.process.created', {
      processId: savedProcess.id,
      organizationId,
    });

    return savedProcess;
  }

  async getProcess(organizationId: string, processId: string): Promise<IpaProcessEntity> {
    const process = await this.processRepository.findOne({
      where: { id: processId, organizationId },
      relations: ['organization', 'owner', 'creator', 'publisher'],
    });
    if (!process) {
      throw new NotFoundException('Process not found');
    }
    return process;
  }

  async listProcesses(organizationId: string, filters: ProcessFilters): Promise<PaginatedResult<IpaProcessEntity>> {
    const { type, status, category, ownerId, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;

    const queryBuilder = this.processRepository.createQueryBuilder('process')
      .where('process.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('process.owner', 'owner')
      .leftJoinAndSelect('process.creator', 'creator');

    if (type) queryBuilder.andWhere('process.type = :type', { type });
    if (status) queryBuilder.andWhere('process.status = :status', { status });
    if (category) queryBuilder.andWhere('process.category = :category', { category });
    if (ownerId) queryBuilder.andWhere('process.ownerId = :ownerId', { ownerId });
    if (search) {
      queryBuilder.andWhere(
        '(process.name ILIKE :search OR process.displayName ILIKE :search OR process.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'status', 'type', 'executionCount', 'lastExecutedAt'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`process.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateProcess(organizationId: string, processId: string, userId: string, dto: any): Promise<IpaProcessEntity> {
    const process = await this.getProcess(organizationId, processId);

    if (dto.displayName !== undefined) process.displayName = dto.displayName;
    if (dto.description !== undefined) process.description = dto.description;
    if (dto.status) process.status = dto.status;
    if (dto.flowDefinition) {
      process.flowDefinition = dto.flowDefinition;
      process.version += 1;
    }
    if (dto.bpmnXml !== undefined) process.bpmnXml = dto.bpmnXml;
    if (dto.triggerConfig) {
      const oldCron = process.triggerConfig?.scheduleCron;
      const oldType = process.triggerConfig?.type;
      process.triggerConfig = dto.triggerConfig;
      if (process.status === ProcessStatus.ACTIVE) {
        if (oldType === ProcessTriggerType.SCHEDULE || dto.triggerConfig.type === ProcessTriggerType.SCHEDULE) {
          if (oldCron !== dto.triggerConfig.scheduleCron) {
            this.scheduleProcessTrigger(process);
          }
        }
      }
    }
    if (dto.inputSchema) process.inputSchema = dto.inputSchema;
    if (dto.outputSchema) process.outputSchema = dto.outputSchema;
    if (dto.slaConfig) process.slaConfig = dto.slaConfig;
    if (dto.executionConfig) process.executionConfig = dto.executionConfig;
    if (dto.tags) process.tags = dto.tags;
    if (dto.ownerId !== undefined) process.ownerId = dto.ownerId;
    if (dto.stewardIds) process.stewardIds = dto.stewardIds;
    if (dto.documentation !== undefined) process.documentation = dto.documentation;
    if (dto.documentationUrl !== undefined) process.documentationUrl = dto.documentationUrl;

    const updatedProcess = await this.processRepository.save(process);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.process.update',
      resourceType: 'ipa_process',
      resourceId: processId,
      metadata: { changes: dto, version: process.version },
    });

    this.eventEmitter.emit('ipa.process.updated', {
      processId,
      organizationId,
    });

    return updatedProcess;
  }

  async publishProcess(organizationId: string, processId: string, userId: string): Promise<IpaProcessEntity> {
    const process = await this.getProcess(organizationId, processId);

    if (process.status !== ProcessStatus.DRAFT) {
      throw new BadRequestException('Only draft processes can be published');
    }

    process.status = ProcessStatus.ACTIVE;
    process.publishedAt = new Date();
    process.publishedBy = userId;

    const publishedProcess = await this.processRepository.save(process);

    if (publishedProcess.triggerConfig?.type === ProcessTriggerType.SCHEDULE && publishedProcess.triggerConfig?.scheduleCron) {
      this.scheduleProcessTrigger(publishedProcess);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.process.publish',
      resourceType: 'ipa_process',
      resourceId: processId,
    });

    this.eventEmitter.emit('ipa.process.published', {
      processId,
      organizationId,
    });

    return publishedProcess;
  }

  async executeProcess(organizationId: string, userId: string | null, dto: any): Promise<IpaProcessExecutionEntity> {
    const process = await this.getProcess(organizationId, dto.processId);

    if (process.status !== ProcessStatus.ACTIVE) {
      throw new BadRequestException('Process is not active');
    }

    const runningCount = await this.executionRepository.count({
      where: { organizationId, status: In([ExecutionStatus.RUNNING, ExecutionStatus.WAITING, ExecutionStatus.QUEUED]) },
    });

    if (runningCount >= this.maxConcurrentExecutions) {
      throw new BadRequestException('Maximum concurrent executions reached');
    }

    const execution = this.executionRepository.create({
      organizationId,
      processId: dto.processId,
      status: ExecutionStatus.QUEUED,
      correlationId: dto.correlationId || `corr-${uuidv4()}`,
      parentExecutionId: dto.parentExecutionId,
      triggerType: dto.triggerType || ProcessTriggerType.MANUAL,
      triggerData: dto.triggerData || {},
      inputVariables: dto.inputVariables,
      initiatedBy: userId || undefined,
    });

    const savedExecution = await this.executionRepository.save(execution);

    process.executionCount += 1;
    process.lastExecutedAt = new Date();
    await this.processRepository.save(process);

    await this.auditService.log({
      organizationId,
      userId: userId || 'system',
      action: 'ipa.execution.start',
      resourceType: 'ipa_process_execution',
      resourceId: savedExecution.id,
      metadata: { processId: dto.processId, triggerType: dto.triggerType },
    });

    this.eventEmitter.emit('ipa.execution.queued', {
      executionId: savedExecution.id,
      processId: dto.processId,
      organizationId,
    });

    this.queueExecution(savedExecution.id);

    return savedExecution;
  }

  private async queueExecution(executionId: string): Promise<void> {
    const runningCount = await this.executionRepository.count({
      where: { status: In([ExecutionStatus.RUNNING, ExecutionStatus.WAITING]) },
    });

    if (runningCount >= this.maxConcurrentExecutions) {
      return;
    }

    await this.startExecution(executionId);
  }

  private async startExecution(executionId: string): Promise<void> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution || execution.status !== ExecutionStatus.QUEUED) {
      return;
    }

    execution.status = ExecutionStatus.RUNNING;
    execution.startedAt = new Date();
    await this.executionRepository.save(execution);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.executionEngineUrl}/executions/start`, {
          executionId,
          process: {
            id: execution.processId,
            flowDefinition: execution.process?.flowDefinition,
            executionConfig: execution.process?.executionConfig,
            slaConfig: execution.process?.slaConfig,
          },
          inputVariables: execution.inputVariables,
        }, { timeout: 30000 }),
      );

      this.monitorExecution(executionId);
    } catch (error) {
      execution.status = ExecutionStatus.FAILED;
      execution.errorMessage = error.message;
      execution.errorDetails = { stack: error.stack };
      execution.completedAt = new Date();
      execution.durationSeconds = Math.floor((Date.now() - execution.startedAt.getTime()) / 1000);
      await this.executionRepository.save(execution);

      await this.handleExecutionFailure(execution);
    }
  }

  private monitorExecution(executionId: string): void {
    const checkProgress = async () => {
      try {
        const execution = await this.executionRepository.findOne({
          where: { id: executionId },
          relations: ['process'],
        });
        if (!execution || ![ExecutionStatus.RUNNING, ExecutionStatus.WAITING].includes(execution.status)) {
          this.activeExecutions.delete(executionId);
          return;
        }

        const response = await firstValueFrom(
          this.httpService.get(`${this.executionEngineUrl}/executions/${executionId}/progress`),
        );

        const progress = response.data;

        execution.currentNodeId = progress.currentNodeId;
        execution.completedNodes = progress.completedNodes;
        execution.failedNodes = progress.failedNodes;
        execution.compensationStack = progress.compensationStack;
        execution.checkpointData = progress.checkpointData;

        await this.executionRepository.save(execution);

        this.eventEmitter.emit('ipa.execution.progress', {
          executionId,
          organizationId: execution.organizationId,
          currentNodeId: execution.currentNodeId,
          completedNodes: execution.completedNodes.length,
          failedNodes: execution.failedNodes.length,
        });

        if (progress.status === 'completed') {
          await this.completeExecution(executionId, progress.outputVariables);
        } else if (progress.status === 'failed') {
          await this.failExecution(executionId, progress.errorMessage, progress.errorNodeId, progress.errorDetails);
        } else if (progress.status === 'waiting') {
          execution.status = ExecutionStatus.WAITING;
          await this.executionRepository.save(execution);
          const timeout = setTimeout(checkProgress, 30000);
          this.activeExecutions.set(executionId, timeout);
        } else {
          const timeout = setTimeout(checkProgress, 10000);
          this.activeExecutions.set(executionId, timeout);
        }
      } catch (error) {
        console.error(`Error monitoring execution ${executionId}:`, error);
        const timeout = setTimeout(checkProgress, 30000);
        this.activeExecutions.set(executionId, timeout);
      }
    };

    checkProgress();
  }

  private async completeExecution(executionId: string, outputVariables: Record<string, any>): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId },
      relations: ['process'],
    });
    if (!execution) return;

    execution.status = ExecutionStatus.COMPLETED;
    execution.completedAt = new Date();
    execution.outputVariables = outputVariables;
    execution.durationSeconds = Math.floor((execution.completedAt.getTime() - execution.startedAt.getTime()) / 1000);

    await this.executionRepository.save(execution);

    execution.process.successCount += 1;
    const totalExecutions = execution.process.successCount + execution.process.failureCount;
    execution.process.avgExecutionTimeSeconds = Math.floor(
      ((execution.process.avgExecutionTimeSeconds * (totalExecutions - 1)) + execution.durationSeconds) / totalExecutions
    );
    await this.processRepository.save(execution.process);

    await this.recordAnalytics(execution);

    this.eventEmitter.emit('ipa.execution.completed', {
      executionId,
      processId: execution.processId,
      organizationId: execution.organizationId,
      durationSeconds: execution.durationSeconds,
    });

    await this.notificationsService.createNotification({
      userId: execution.initiatedBy || execution.process.ownerId,
      type: 'process_completed',
      title: `Process Completed: ${execution.process.name}`,
      body: `Process completed successfully in ${execution.durationSeconds} seconds.`,
      action_data: { executionId, processId: execution.processId },
    });

    this.activeExecutions.delete(executionId);
    this.checkQueue();
  }

  private async failExecution(executionId: string, errorMessage: string, errorNodeId: string, errorDetails: any): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId },
      relations: ['process'],
    });
    if (!execution) return;

    execution.status = ExecutionStatus.FAILED;
    execution.errorMessage = errorMessage;
    execution.errorNodeId = errorNodeId;
    execution.errorDetails = errorDetails;
    execution.completedAt = new Date();
    execution.durationSeconds = Math.floor((execution.completedAt.getTime() - execution.startedAt.getTime()) / 1000);

    await this.executionRepository.save(execution);

    execution.process.failureCount += 1;
    await this.processRepository.save(execution.process);

    await this.recordAnalytics(execution);

    await this.handleExecutionFailure(execution);

    this.activeExecutions.delete(executionId);
    this.checkQueue();
  }

  private async handleExecutionFailure(execution: IpaProcessExecutionEntity): Promise<void> {
    this.eventEmitter.emit('ipa.execution.failed', {
      executionId: execution.id,
      processId: execution.processId,
      organizationId: execution.organizationId,
      error: execution.errorMessage,
    });

    if (execution.process.executionConfig?.compensationEnabled && execution.compensationStack.length > 0) {
      execution.status = ExecutionStatus.COMPENSATING;
      await this.executionRepository.save(execution);
      await this.runCompensation(execution);
    }

    await this.notificationsService.createNotification({
      userId: execution.initiatedBy || execution.process.ownerId,
      type: 'process_failed',
      title: `Process Failed: ${execution.process.name}`,
      body: `Process failed: ${execution.errorMessage}`,
      action_data: { executionId: execution.id, processId: execution.processId, error: execution.errorMessage },
    });
  }

  private async runCompensation(execution: IpaProcessExecutionEntity): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.executionEngineUrl}/executions/${execution.id}/compensate`, {
          compensationStack: execution.compensationStack,
        }, { timeout: 300000 }),
      );

      execution.status = ExecutionStatus.COMPENSATED;
      execution.completedAt = new Date();
      await this.executionRepository.save(execution);

      this.eventEmitter.emit('ipa.execution.compensated', {
        executionId: execution.id,
        organizationId: execution.organizationId,
      });
    } catch (error) {
      execution.errorMessage = `Compensation failed: ${error.message}`;
      execution.status = ExecutionStatus.FAILED;
      await this.executionRepository.save(execution);
    }
  }

  private async recordAnalytics(execution: IpaProcessExecutionEntity): Promise<void> {
    const metrics = [
      { name: 'execution_count', value: 1 },
      { name: 'execution_duration_seconds', value: execution.durationSeconds },
      { name: 'execution_success', value: execution.status === ExecutionStatus.COMPLETED ? 1 : 0 },
    ];

    for (const metric of metrics) {
      const analytics = this.analyticsRepository.create({
        organizationId: execution.organizationId,
        processId: execution.processId,
        metricName: metric.name,
        metricValue: metric.value,
        dimensions: { status: execution.status, triggerType: execution.triggerType },
        date: new Date(),
        period: 'day',
      });
      await this.analyticsRepository.save(analytics);
    }
  }

  private checkQueue(): void {
    this.executionRepository
      .find({
        where: { status: ExecutionStatus.QUEUED },
        order: { createdAt: 'ASC' },
        take: this.maxConcurrentExecutions,
      })
      .then(executions => {
        executions.forEach(exec => this.startExecution(exec.id));
      });
  }

  async getExecution(organizationId: string, executionId: string): Promise<IpaProcessExecutionEntity> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organizationId },
      relations: ['process', 'organization', 'initiator', 'parentExecution'],
    });
    if (!execution) {
      throw new NotFoundException('Execution not found');
    }
    return execution;
  }

  async listExecutions(organizationId: string, filters: ExecutionFilters): Promise<PaginatedResult<IpaProcessExecutionEntity>> {
    const { processId, status, correlationId, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;

    const queryBuilder = this.executionRepository.createQueryBuilder('execution')
      .where('execution.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('execution.process', 'process')
      .leftJoinAndSelect('execution.initiator', 'initiator');

    if (processId) queryBuilder.andWhere('execution.processId = :processId', { processId });
    if (status) queryBuilder.andWhere('execution.status = :status', { status });
    if (correlationId) queryBuilder.andWhere('execution.correlationId = :correlationId', { correlationId });

    const allowedSortFields = ['createdAt', 'startedAt', 'completedAt', 'status', 'durationSeconds'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`execution.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async cancelExecution(organizationId: string, executionId: string, userId: string): Promise<IpaProcessExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (![ExecutionStatus.PENDING, ExecutionStatus.QUEUED, ExecutionStatus.RUNNING, ExecutionStatus.WAITING].includes(execution.status)) {
      throw new BadRequestException('Execution cannot be cancelled in current state');
    }

    const timeout = this.activeExecutions.get(executionId);
    if (timeout) {
      clearTimeout(timeout);
      this.activeExecutions.delete(executionId);
    }

    execution.status = ExecutionStatus.CANCELLED;
    execution.completedAt = new Date();
    execution.errorMessage = 'Cancelled by user';
    execution.durationSeconds = execution.startedAt ? Math.floor((Date.now() - execution.startedAt.getTime()) / 1000) : 0;

    const updatedExecution = await this.executionRepository.save(execution);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.execution.cancel',
      resourceType: 'ipa_process_execution',
      resourceId: executionId,
    });

    this.eventEmitter.emit('ipa.execution.cancelled', {
      executionId,
      organizationId,
    });

    this.checkQueue();

    return updatedExecution;
  }

  async retryExecution(organizationId: string, executionId: string, userId: string): Promise<IpaProcessExecutionEntity> {
    const execution = await this.getExecution(organizationId, executionId);

    if (![ExecutionStatus.FAILED, ExecutionStatus.CANCELLED].includes(execution.status)) {
      throw new BadRequestException('Only failed or cancelled executions can be retried');
    }

    const newExecution = this.executionRepository.create({
      organizationId,
      processId: execution.processId,
      status: ExecutionStatus.QUEUED,
      correlationId: execution.correlationId,
      parentExecutionId: execution.parentExecutionId,
      triggerType: execution.triggerType,
      triggerData: execution.triggerData,
      inputVariables: execution.inputVariables,
      initiatedBy: userId,
    });

    const savedExecution = await this.executionRepository.save(newExecution);

    execution.process.executionCount += 1;
    await this.processRepository.save(execution.process);

    this.queueExecution(savedExecution.id);

    return savedExecution;
  }

  async getExecutionTasks(organizationId: string, executionId: string): Promise<IpaTaskEntity[]> {
    return this.taskRepository.find({
      where: { executionId, organizationId },
      order: { createdAt: 'ASC' },
      relations: ['assignee', 'bot'],
    });
  }

  async getTask(organizationId: string, taskId: string): Promise<IpaTaskEntity> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['execution', 'process', 'assignee', 'bot'],
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  async listTasks(organizationId: string, filters: TaskFilters): Promise<PaginatedResult<IpaTaskEntity>> {
    const { executionId, processId, assigneeId, status, page = 1, limit = 20 } = filters;

    const queryBuilder = this.taskRepository.createQueryBuilder('task')
      .where('task.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.bot', 'bot');

    if (executionId) queryBuilder.andWhere('task.executionId = :executionId', { executionId });
    if (processId) queryBuilder.andWhere('task.processId = :processId', { processId });
    if (assigneeId) queryBuilder.andWhere('task.assignedTo = :assigneeId', { assigneeId });
    if (status) queryBuilder.andWhere('task.status = :status', { status });

    queryBuilder.orderBy('task.priority', 'DESC').addOrderBy('task.createdAt', 'ASC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async completeTask(organizationId: string, taskId: string, userId: string, dto: any): Promise<IpaTaskEntity> {
    const task = await this.getTask(organizationId, taskId);

    if (task.status !== TaskStatus.IN_PROGRESS && task.status !== TaskStatus.ASSIGNED) {
      throw new BadRequestException('Task cannot be completed in current state');
    }

    task.status = TaskStatus.COMPLETED;
    task.outputData = dto.outputData;
    task.formData = dto.formData;
    task.approvalResult = dto.approvalResult ? {
      ...dto.approvalResult,
      approver: userId,
      approvedAt: new Date(),
    } : task.approvalResult;
    task.completedAt = new Date();
    task.durationSeconds = Math.floor((task.completedAt.getTime() - (task.startedAt || task.createdAt).getTime()) / 1000);

    await this.taskRepository.save(task);

    this.eventEmitter.emit('ipa.task.completed', {
      taskId,
      executionId: task.executionId,
      organizationId,
      outputData: task.outputData,
    });

    return task;
  }

  async createBot(organizationId: string, userId: string, dto: any): Promise<IpaBotEntity> {
    const bot = this.botRepository.create({
      organizationId,
      name: dto.name,
      displayName: dto.displayName,
      description: dto.description,
      type: dto.type,
      status: BotStatus.IDLE,
      runtimeConfig: dto.runtimeConfig,
      credentialConfig: dto.credentialConfig,
      tags: dto.tags || [],
      ownerId: dto.ownerId,
      createdBy: userId,
    });

    const savedBot = await this.botRepository.save(bot);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.bot.create',
      resourceType: 'ipa_bot',
      resourceId: savedBot.id,
      metadata: { name: dto.name, type: dto.type, platform: dto.runtimeConfig.platform },
    });

    return savedBot;
  }

  async getBot(organizationId: string, botId: string): Promise<IpaBotEntity> {
    const bot = await this.botRepository.findOne({
      where: { id: botId, organizationId },
      relations: ['organization', 'owner', 'creator'],
    });
    if (!bot) {
      throw new NotFoundException('Bot not found');
    }
    return bot;
  }

  async listBots(organizationId: string, filters: BotFilters): Promise<PaginatedResult<IpaBotEntity>> {
    const { type, status, search, page = 1, limit = 20 } = filters;

    const queryBuilder = this.botRepository.createQueryBuilder('bot')
      .where('bot.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('bot.owner', 'owner')
      .leftJoinAndSelect('bot.creator', 'creator');

    if (type) queryBuilder.andWhere('bot.type = :type', { type });
    if (status) queryBuilder.andWhere('bot.status = :status', { status });
    if (search) {
      queryBuilder.andWhere(
        '(bot.name ILIKE :search OR bot.displayName ILIKE :search OR bot.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder.orderBy('bot.createdAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateBot(organizationId: string, botId: string, userId: string, dto: any): Promise<IpaBotEntity> {
    const bot = await this.getBot(organizationId, botId);

    if (dto.displayName !== undefined) bot.displayName = dto.displayName;
    if (dto.description !== undefined) bot.description = dto.description;
    if (dto.status) bot.status = dto.status;
    if (dto.runtimeConfig) bot.runtimeConfig = dto.runtimeConfig;
    if (dto.credentialConfig) bot.credentialConfig = dto.credentialConfig;
    if (dto.tags) bot.tags = dto.tags;
    if (dto.ownerId !== undefined) bot.ownerId = dto.ownerId;

    const updatedBot = await this.botRepository.save(bot);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.bot.update',
      resourceType: 'ipa_bot',
      resourceId: botId,
      metadata: { changes: dto },
    });

    return updatedBot;
  }

  async botHeartbeat(botId: string, status: BotStatus, currentExecutionId?: string, currentTaskId?: string): Promise<void> {
    const bot = await this.botRepository.findOne({ where: { id: botId } });
    if (!bot) return;

    bot.status = status;
    bot.lastHeartbeatAt = new Date();
    bot.currentExecutionId = currentExecutionId;
    bot.currentTaskId = currentTaskId;

    await this.botRepository.save(bot);
  }

  async createTemplate(organizationId: string, userId: string, dto: any): Promise<IpaProcessTemplateEntity> {
    const template = this.templateRepository.create({
      organizationId,
      name: dto.name,
      displayName: dto.displayName,
      description: dto.description,
      category: dto.category,
      type: dto.type,
      flowDefinition: dto.flowDefinition,
      inputSchema: dto.inputSchema,
      outputSchema: dto.outputSchema,
      parameters: dto.parameters,
      estimatedRoi: dto.estimatedRoi,
      prerequisites: dto.prerequisites || [],
      tags: dto.tags || [],
      isPublic: dto.isPublic || false,
      createdBy: userId,
    });

    const savedTemplate = await this.templateRepository.save(template);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ipa.template.create',
      resourceType: 'ipa_process_template',
      resourceId: savedTemplate.id,
      metadata: { name: dto.name, category: dto.category, type: dto.type },
    });

    return savedTemplate;
  }

  async listTemplates(organizationId: string, filters: TemplateFilters): Promise<PaginatedResult<IpaProcessTemplateEntity>> {
    const { category, type, isPublic, search, page = 1, limit = 20 } = filters;

    const queryBuilder = this.templateRepository.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (isPublic !== undefined) {
      queryBuilder.andWhere('template.isPublic = :isPublic', { isPublic });
    } else {
      queryBuilder.andWhere('(template.organizationId = :organizationId OR template.isPublic = true)', { organizationId });
    }

    if (category) queryBuilder.andWhere('template.category = :category', { category });
    if (type) queryBuilder.andWhere('template.type = :type', { type });
    if (search) {
      queryBuilder.andWhere(
        '(template.name ILIKE :search OR template.displayName ILIKE :search OR template.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder.orderBy('template.usageCount', 'DESC').addOrderBy('template.rating', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async createProcessFromTemplate(organizationId: string, userId: string, templateId: string, parameters: Record<string, any>): Promise<IpaProcessEntity> {
    const template = await this.templateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const flowDefinition = this.applyTemplateParameters(template.flowDefinition, parameters);

    const process = this.processRepository.create({
      organizationId,
      name: `${template.name} - ${new Date().toISOString().split('T')[0]}`,
      displayName: template.displayName,
      description: template.description,
      type: template.type,
      category: template.category,
      status: ProcessStatus.DRAFT,
      flowDefinition,
      inputSchema: template.inputSchema,
      outputSchema: template.outputSchema,
      createdBy: userId,
    });

    const savedProcess = await this.processRepository.save(process);

    template.usageCount += 1;
    await this.templateRepository.save(template);

    return savedProcess;
  }

  private applyTemplateParameters(flowDefinition: any, parameters: Record<string, any>): any {
    const str = JSON.stringify(flowDefinition);
    let result = str;
    for (const [key, value] of Object.entries(parameters)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), JSON.stringify(value));
    }
    return JSON.parse(result);
  }

  async getAnalytics(organizationId: string, dto: any): Promise<any> {
    const { processId, metricNames, fromDate, toDate, period = 'day', dimensions } = dto;

    const queryBuilder = this.analyticsRepository.createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId })
      .andWhere('analytics.metricName IN (:...metricNames)', { metricNames })
      .andWhere('analytics.date BETWEEN :fromDate AND :toDate', { fromDate, toDate })
      .andWhere('analytics.period = :period', { period });

    if (processId) queryBuilder.andWhere('analytics.processId = :processId', { processId });
    if (dimensions) {
      for (const [key, value] of Object.entries(dimensions)) {
        queryBuilder.andWhere(`analytics.dimensions->>'${key}' = :${key}`, { [key]: value });
      }
    }

    queryBuilder.orderBy('analytics.date', 'ASC');

    const data = await queryBuilder.getMany();

    const grouped = metricNames.reduce((acc, name) => {
      acc[name] = data
        .filter(d => d.metricName === name)
        .map(d => ({ date: d.date, value: Number(d.metricValue), dimensions: d.dimensions }));
      return acc;
    }, {} as Record<string, any[]>);

    return { metrics: grouped };
  }

  async getStatistics(organizationId: string): Promise<any> {
    const [
      totalProcesses,
      activeProcesses,
      totalExecutions,
      runningExecutions,
      completedExecutions,
      failedExecutions,
      totalBots,
      activeBots,
      totalTemplates,
    ] = await Promise.all([
      this.processRepository.count({ where: { organizationId } }),
      this.processRepository.count({ where: { organizationId, status: ProcessStatus.ACTIVE } }),
      this.executionRepository.count({ where: { organizationId } }),
      this.executionRepository.count({ where: { organizationId, status: In([ExecutionStatus.RUNNING, ExecutionStatus.WAITING]) } }),
      this.executionRepository.count({ where: { organizationId, status: ExecutionStatus.COMPLETED } }),
      this.executionRepository.count({ where: { organizationId, status: ExecutionStatus.FAILED } }),
      this.botRepository.count({ where: { organizationId } }),
      this.botRepository.count({ where: { organizationId, status: In([BotStatus.IDLE, BotStatus.BUSY]) } }),
      this.templateRepository.count({ where: { organizationId } }),
    ]);

    const avgExecutionTime = await this.executionRepository
      .createQueryBuilder('execution')
      .select('AVG(execution.durationSeconds)', 'avgSeconds')
      .where('execution.organizationId = :organizationId', { organizationId })
      .andWhere('execution.status = :status', { status: ExecutionStatus.COMPLETED })
      .getRawOne();

    const processesByType = await this.processRepository
      .createQueryBuilder('process')
      .select('process.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('process.organizationId = :organizationId', { organizationId })
      .groupBy('process.type')
      .getRawMany();

    const executionsByStatus = await this.executionRepository
      .createQueryBuilder('execution')
      .select('execution.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('execution.organizationId = :organizationId', { organizationId })
      .groupBy('execution.status')
      .getRawMany();

    return {
      processes: { total: totalProcesses, active: activeProcesses, byType: processesByType },
      executions: {
        total: totalExecutions,
        running: runningExecutions,
        completed: completedExecutions,
        failed: failedExecutions,
        successRate: totalExecutions > 0 ? (completedExecutions / totalExecutions) * 100 : 0,
        avgExecutionTimeSeconds: parseFloat(avgExecutionTime?.avgSeconds || '0'),
        byStatus: executionsByStatus,
      },
      bots: { total: totalBots, active: activeBots },
      templates: { total: totalTemplates },
    };
  }
}