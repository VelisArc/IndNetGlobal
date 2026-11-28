import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  WorkflowDefinitionEntity,
  WorkflowStatus,
  WorkflowVersionStatus,
  WorkflowVersionEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowInstanceEntity,
  WorkflowInstanceStatus,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowTaskEntity,
  TaskStatus,
  TaskType,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowTaskHistoryEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowExecutionLogEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowVariableEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowJobEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowDecisionTableEntity,
} from '../entities/workflow-orchestration.entity';
import {
  WorkflowDeploymentEntity,
} from '../entities/workflow-orchestration.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';
import { DocumentService } from '../../document/document.service';

interface WorkflowContext {
  organizationId: string;
  userId?: string;
  variables: Record<string, any>;
  tenantId?: string;
  executionSteps?: number;
}

interface ExecutionResult {
  instanceId: string;
  status: WorkflowInstanceStatus;
  variables?: Record<string, any>;
  error?: string;
}

@Injectable()
export class WorkflowOrchestrationService {
  private readonly logger = new Logger(WorkflowOrchestrationService.name);
  private readonly jobLockDuration = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectRepository(WorkflowDefinitionEntity)
    private readonly workflowRepository: Repository<WorkflowDefinitionEntity>,
    @InjectRepository(WorkflowVersionEntity)
    private readonly workflowVersionRepository: Repository<WorkflowVersionEntity>,
    @InjectRepository(WorkflowInstanceEntity)
    private readonly instanceRepository: Repository<WorkflowInstanceEntity>,
    @InjectRepository(WorkflowTaskEntity)
    private readonly taskRepository: Repository<WorkflowTaskEntity>,
    @InjectRepository(WorkflowTaskHistoryEntity)
    private readonly taskHistoryRepository: Repository<WorkflowTaskHistoryEntity>,
    @InjectRepository(WorkflowExecutionLogEntity)
    private readonly executionLogRepository: Repository<WorkflowExecutionLogEntity>,
    @InjectRepository(WorkflowVariableEntity)
    private readonly variableRepository: Repository<WorkflowVariableEntity>,
    @InjectRepository(WorkflowJobEntity)
    private readonly jobRepository: Repository<WorkflowJobEntity>,
    @InjectRepository(WorkflowDecisionTableEntity)
    private readonly decisionTableRepository: Repository<WorkflowDecisionTableEntity>,
    @InjectRepository(WorkflowDeploymentEntity)
    private readonly deploymentRepository: Repository<WorkflowDeploymentEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    @Inject(forwardRef(() => DocumentService))
    private readonly documentService: DocumentService,
  ) {}

  // ==================== WORKFLOW DEFINITION METHODS ====================

  async createWorkflow(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      bpmnXml: string;
      diagramJson?: any;
      variablesSchema?: any;
      configuration?: any;
    },
  ): Promise<WorkflowDefinitionEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });

    // Validate BPMN XML
    await this.validateBpmnXml(data.bpmnXml);

    // Check key uniqueness
    const existing = await this.workflowRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Workflow with key '${data.key}' already exists`);
    }

    const workflow = this.workflowRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: WorkflowStatus.DRAFT,
    });

    const savedWorkflow = await this.workflowRepository.save(workflow);

    // Create initial version
    await this.createWorkflowVersion(savedWorkflow.id, userId, {
      bpmnXml: data.bpmnXml,
      diagramJson: data.diagramJson,
      changelog: 'Initial version',
      status: WorkflowVersionStatus.DRAFT,
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_CREATED',
      resource_type: 'workflow_definition',
      resource_id: savedWorkflow.id,
      metadata: { key: savedWorkflow.key, name: savedWorkflow.name },
    });

    this.eventEmitter.emit('workflow.created', { workflow: savedWorkflow, userId });

    return savedWorkflow;
  }

  async getWorkflow(organizationId: string, workflowId: string): Promise<WorkflowDefinitionEntity> {
    const workflow = await this.workflowRepository.findOne({
      where: { id: workflowId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy'],
    });

    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    return workflow;
  }

  async getWorkflows(organizationId: string, query: {
    search?: string;
    status?: WorkflowStatus;
    key?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: WorkflowDefinitionEntity[]; total: number }> {
    const { page, limit } = this.normalizePagination(query.page, query.limit);
    const sortBy = this.normalizeSort(query.sortBy, ['createdAt', 'updatedAt', 'name', 'key', 'status']);
    const qb = this.workflowRepository
      .createQueryBuilder('workflow')
      .leftJoinAndSelect('workflow.organization', 'organization')
      .leftJoinAndSelect('workflow.createdBy', 'createdBy')
      .where('workflow.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(workflow.name ILIKE :search OR workflow.key ILIKE :search OR workflow.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('workflow.status = :status', { status: query.status });
    }

    if (query.key) {
      qb.andWhere('workflow.key = :key', { key: query.key });
    }

    const total = await qb.getCount();

    qb.orderBy(`workflow.${sortBy}`, query.sortOrder === 'ASC' ? 'ASC' : 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateWorkflow(
    organizationId: string,
    userId: string,
    workflowId: string,
    data: Partial<Pick<WorkflowDefinitionEntity, 'name' | 'description' | 'bpmnXml' | 'diagramJson' | 'variablesSchema' | 'configuration'>>,
  ): Promise<WorkflowDefinitionEntity> {
    const workflow = await this.getWorkflow(organizationId, workflowId);

    if (workflow.status === WorkflowStatus.ACTIVE) {
      throw new BadRequestException('Cannot modify active workflow. Create a new version instead.');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });

    if (data.bpmnXml) {
      await this.validateBpmnXml(data.bpmnXml);
    }

    Object.assign(workflow, data, { updatedBy: user });
    const savedWorkflow = await this.workflowRepository.save(workflow);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_UPDATED',
      resource_type: 'workflow_definition',
      resource_id: workflowId,
      metadata: { changes: Object.keys(data) },
    });

    return savedWorkflow;
  }

  async publishWorkflow(
    organizationId: string,
    userId: string,
    workflowId: string,
  ): Promise<WorkflowDefinitionEntity> {
    const workflow = await this.getWorkflow(organizationId, workflowId);

    if (workflow.status !== WorkflowStatus.DRAFT && workflow.status !== WorkflowStatus.INACTIVE) {
      throw new BadRequestException('Only draft or inactive workflows can be published');
    }

    // Validate workflow can be executed
    await this.validateWorkflowForExecution(workflow);

    workflow.status = WorkflowStatus.ACTIVE;
    workflow.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    await this.workflowRepository.save(workflow);

    await this.workflowVersionRepository.update(
      { workflowId, status: In([WorkflowVersionStatus.DRAFT, WorkflowVersionStatus.PUBLISHED]) },
      { status: WorkflowVersionStatus.DEPRECATED },
    );
    await this.createWorkflowVersion(workflowId, userId, {
      bpmnXml: workflow.bpmnXml,
      diagramJson: workflow.diagramJson,
      changelog: `Published version ${workflow.version}`,
      status: WorkflowVersionStatus.PUBLISHED,
    });
    const publishedWorkflow = await this.getWorkflow(organizationId, workflowId);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_PUBLISHED',
      resource_type: 'workflow_definition',
      resource_id: workflowId,
      metadata: { version: publishedWorkflow.version },
    });

    this.eventEmitter.emit('workflow.published', { workflow: publishedWorkflow, userId });

    return publishedWorkflow;
  }

  async createWorkflowVersion(
    workflowId: string,
    userId: string,
    data: {
      bpmnXml: string;
      diagramJson?: any;
      changelog?: string;
      status?: WorkflowVersionStatus;
    },
  ): Promise<WorkflowVersionEntity> {
    const workflow = await this.workflowRepository.findOneByOrFail({ id: workflowId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: workflow.organizationId, status: 'active' });
    const latestVersion = await this.workflowVersionRepository.findOne({
      where: { workflowId },
      order: { version: 'DESC' },
    });
    const newVersion = latestVersion ? latestVersion.version + 1 : Math.max(workflow.version || 1, 1);
    const version = this.workflowVersionRepository.create({
      workflowId,
      version: newVersion,
      status: data.status || WorkflowVersionStatus.DRAFT,
      bpmnXml: data.bpmnXml,
      diagramJson: data.diagramJson,
      changelog: data.changelog,
      createdById: user.id,
      createdBy: user,
    });
    const savedVersion = await this.workflowVersionRepository.save(version);
    workflow.version = newVersion;
    await this.workflowRepository.save(workflow);
    return savedVersion;
  }

  async getWorkflowVersions(organizationId: string, workflowId: string): Promise<WorkflowVersionEntity[]> {
    await this.getWorkflow(organizationId, workflowId);
    return this.workflowVersionRepository.find({
      where: { workflowId },
      relations: ['createdBy'],
      order: { version: 'DESC' },
    });
  }

  // ==================== WORKFLOW INSTANCE METHODS ====================

  async startWorkflow(
    context: WorkflowContext,
    workflowId: string,
    variables: Record<string, any> = {},
    businessKey?: string,
  ): Promise<WorkflowInstanceEntity> {
    context.variables = { ...variables };
    const workflow = await this.workflowRepository.findOne({
      where: { id: workflowId, organizationId: context.organizationId },
    });

    if (!workflow) {
      throw new NotFoundException('Workflow not found');
    }

    if (workflow.status !== WorkflowStatus.ACTIVE) {
      throw new BadRequestException('Workflow is not active');
    }

    // Validate variables against schema
    if (workflow.variablesSchema) {
      await this.validateVariables(workflow.variablesSchema, variables);
    }

    const startedBy = context.userId
      ? await this.userRepository.findOneByOrFail({ id: context.userId, organization_id: context.organizationId, status: 'active' })
      : null;

    const instance = this.instanceRepository.create({
      workflowId,
      organizationId: context.organizationId,
      businessKey,
      variables,
      status: WorkflowInstanceStatus.RUNNING,
      startedById: startedBy?.id,
      tenantId: context.tenantId,
      startedAt: new Date(),
    });

    const savedInstance = await this.instanceRepository.save(instance);

    // Initialize process variables
    await this.initializeProcessVariables(savedInstance.id, variables);

    // Start execution asynchronously
    this.executeWorkflow(savedInstance.id, workflow, context).catch(error => {
      this.logger.error(`Workflow execution failed for instance ${savedInstance.id}: ${error.message}`);
    });

    await this.auditService.log({
      organization_id: context.organizationId,
      userId: context.userId,
      action: 'WORKFLOW_STARTED',
      resource_type: 'workflow_instance',
      resource_id: savedInstance.id,
      metadata: { workflowKey: workflow.key, businessKey },
    });

    this.eventEmitter.emit('workflow.instance.started', { instance: savedInstance, workflow });

    return savedInstance;
  }

  async getInstance(organizationId: string, instanceId: string): Promise<WorkflowInstanceEntity> {
    const instance = await this.instanceRepository.findOne({
      where: { id: instanceId, organizationId },
      relations: ['workflow', 'organization', 'startedBy', 'tasks'],
    });

    if (!instance) {
      throw new NotFoundException('Workflow instance not found');
    }

    return instance;
  }

  async retryInstance(organizationId: string, userId: string, instanceId: string): Promise<WorkflowInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);
    if (![WorkflowInstanceStatus.PENDING, WorkflowInstanceStatus.FAILED].includes(instance.status)) {
      throw new BadRequestException('Only pending or failed workflow instances can be retried');
    }
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    const workflow = await this.getWorkflow(organizationId, instance.workflowId);
    if (workflow.status !== WorkflowStatus.ACTIVE) throw new BadRequestException('Workflow is not active');

    const result = await this.instanceRepository.update(
      { id: instanceId, organizationId, status: instance.status },
      {
        status: WorkflowInstanceStatus.RUNNING,
        startedAt: new Date(),
        completedAt: null,
        failedAt: null,
        startedById: user.id,
        updatedAt: new Date(),
      },
    );
    if (!result.affected) throw new BadRequestException('Workflow instance changed before it could be retried');

    await this.jobRepository.update(
      { instanceId, status: 'pending' },
      { status: 'cancelled' },
    );
    await this.taskRepository
      .createQueryBuilder()
      .update(WorkflowTaskEntity)
      .set({ status: TaskStatus.CANCELLED })
      .where('instance_id = :instanceId AND status IN (:...statuses)', {
        instanceId,
        statuses: [TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED],
      })
      .execute();
    const retriedInstance = await this.getInstance(organizationId, instanceId);
    const context: WorkflowContext = {
      organizationId,
      userId,
      variables: retriedInstance.variables || {},
    };
    void this.executeWorkflow(instanceId, workflow, context);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_INSTANCE_RETRIED',
      resource_type: 'workflow_instance',
      resource_id: instanceId,
    });
    this.eventEmitter.emit('workflow.instance.retried', { instance: retriedInstance, workflow });
    return retriedInstance;
  }

  async getInstances(organizationId: string, query: {
    workflowId?: string;
    status?: WorkflowInstanceStatus;
    businessKey?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: WorkflowInstanceEntity[]; total: number }> {
    const { page, limit } = this.normalizePagination(query.page, query.limit);
    const sortBy = this.normalizeSort(query.sortBy, ['createdAt', 'updatedAt', 'startedAt', 'completedAt', 'status', 'businessKey']);
    const qb = this.instanceRepository
      .createQueryBuilder('instance')
      .leftJoinAndSelect('instance.workflow', 'workflow')
      .leftJoinAndSelect('instance.startedBy', 'startedBy')
      .where('instance.organizationId = :organizationId', { organizationId });

    if (query.workflowId) {
      qb.andWhere('instance.workflowId = :workflowId', { workflowId: query.workflowId });
    }

    if (query.status) {
      qb.andWhere('instance.status = :status', { status: query.status });
    }

    if (query.businessKey) {
      qb.andWhere('instance.businessKey = :businessKey', { businessKey: query.businessKey });
    }

    const total = await qb.getCount();

    qb.orderBy(`instance.${sortBy}`, query.sortOrder === 'ASC' ? 'ASC' : 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async suspendInstance(organizationId: string, userId: string, instanceId: string): Promise<WorkflowInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== WorkflowInstanceStatus.RUNNING) {
      throw new BadRequestException('Only running instances can be suspended');
    }

    instance.status = WorkflowInstanceStatus.PAUSED;
    instance.updatedAt = new Date();
    const savedInstance = await this.instanceRepository.save(instance);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_INSTANCE_SUSPENDED',
      resource_type: 'workflow_instance',
      resource_id: instanceId,
    });

    this.eventEmitter.emit('workflow.instance.suspended', { instance: savedInstance });

    return savedInstance;
  }

  async resumeInstance(organizationId: string, userId: string, instanceId: string): Promise<WorkflowInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== WorkflowInstanceStatus.PAUSED) {
      throw new BadRequestException('Only paused instances can be resumed');
    }

    instance.status = WorkflowInstanceStatus.RUNNING;
    instance.updatedAt = new Date();
    const savedInstance = await this.instanceRepository.save(instance);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_INSTANCE_RESUMED',
      resource_type: 'workflow_instance',
      resource_id: instanceId,
    });

    this.eventEmitter.emit('workflow.instance.resumed', { instance: savedInstance });

    return savedInstance;
  }

  async terminateInstance(organizationId: string, userId: string, instanceId: string, reason?: string): Promise<WorkflowInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status === WorkflowInstanceStatus.COMPLETED || instance.status === WorkflowInstanceStatus.TERMINATED) {
      throw new BadRequestException('Instance is already completed or terminated');
    }

    instance.status = WorkflowInstanceStatus.TERMINATED;
    instance.completedAt = new Date();
    instance.updatedAt = new Date();
    const savedInstance = await this.instanceRepository.save(instance);

    await this.taskRepository
      .createQueryBuilder()
      .update(WorkflowTaskEntity)
      .set({ status: TaskStatus.CANCELLED })
      .where('instance_id = :instanceId AND status IN (:...statuses)', {
        instanceId,
        statuses: [TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED],
      })
      .execute();

    // Cancel pending jobs
    await this.jobRepository
      .createQueryBuilder()
      .update(WorkflowJobEntity)
      .set({ status: 'cancelled' })
      .where('instance_id = :instanceId AND status = :status', {
        instanceId,
        status: 'pending',
      })
      .execute();

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'WORKFLOW_INSTANCE_TERMINATED',
      resource_type: 'workflow_instance',
      resource_id: instanceId,
      metadata: { reason },
    });

    this.eventEmitter.emit('workflow.instance.terminated', { instance: savedInstance, reason });

    return savedInstance;
  }

  async signalInstance(
    organizationId: string,
    userId: string,
    instanceId: string,
    signalName: string,
    payload: Record<string, any> = {},
  ): Promise<WorkflowInstanceEntity> {
    const instance = await this.getInstance(organizationId, instanceId);
    if (![WorkflowInstanceStatus.RUNNING, WorkflowInstanceStatus.PAUSED].includes(instance.status)) {
      throw new BadRequestException('Signals can only be sent to running or paused workflow instances');
    }

    const job = this.jobRepository.create({
      type: 'signal',
      instanceId,
      organizationId,
      status: 'pending',
      payload: { signalName, signalPayload: payload, userId },
      nextRunAt: new Date(),
    });
    const savedJob = await this.jobRepository.save(job);
    await this.handleSignalJob(savedJob);
    savedJob.status = 'completed';
    savedJob.completedAt = new Date();
    await this.jobRepository.save(savedJob);
    return this.getInstance(organizationId, instanceId);
  }

  // ==================== TASK METHODS ====================

  async getTasks(organizationId: string, query: {
    instanceId?: string;
    assigneeId?: string;
    status?: TaskStatus;
    type?: TaskType;
    definitionKey?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: WorkflowTaskEntity[]; total: number }> {
    const { page, limit } = this.normalizePagination(query.page, query.limit);
    const sortBy = this.normalizeSort(query.sortBy, ['createdAt', 'updatedAt', 'dueDate', 'completedAt', 'status', 'name']);
    const qb = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.instance', 'instance')
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.owner', 'owner')
      .where('task.organizationId = :organizationId', { organizationId });

    if (query.instanceId) {
      qb.andWhere('task.instanceId = :instanceId', { instanceId: query.instanceId });
    }

    if (query.assigneeId) {
      qb.andWhere('task.assigneeId = :assigneeId', { assigneeId: query.assigneeId });
    }

    if (query.status) {
      qb.andWhere('task.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('task.type = :type', { type: query.type });
    }

    if (query.definitionKey) {
      qb.andWhere('task.definitionKey = :definitionKey', { definitionKey: query.definitionKey });
    }

    const total = await qb.getCount();

    qb.orderBy(`task.${sortBy}`, query.sortOrder === 'ASC' ? 'ASC' : 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async claimTask(organizationId: string, userId: string, taskId: string): Promise<WorkflowTaskEntity> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['instance', 'instance.workflow'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (![TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.DELEGATED, TaskStatus.ESCALATED].includes(task.status)) {
      throw new BadRequestException('Task cannot be claimed in current state');
    }
    if (task.instance?.status !== WorkflowInstanceStatus.RUNNING) {
      throw new BadRequestException('Task can only be claimed while its workflow instance is running');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });

    // Check if user is a candidate
    const candidates = task.configuration?.candidateUsers || [];
    const candidateGroups = task.configuration?.candidateGroups || [];
    if (task.assigneeId && task.assigneeId !== userId) {
      throw new ForbiddenException('Task is assigned to another user');
    }
    if (!task.assigneeId && (candidates.length > 0 || candidateGroups.length > 0) &&
      !candidates.includes(userId) && !candidateGroups.includes(user.team_id)) {
      throw new ForbiddenException('User is not a candidate for this task');
    }

    const previousAssignee = task.assigneeId;
    task.status = TaskStatus.IN_PROGRESS;
    task.assigneeId = userId;
    task.ownerId = userId;
    task.claimedAt = new Date();
    task.startedAt = new Date();
    const savedTask = await this.taskRepository.save(task);

    // Add history
    await this.addTaskHistory(taskId, 'claimed', userId, { previousAssignee });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TASK_CLAIMED',
      resource_type: 'workflow_task',
      resource_id: taskId,
      metadata: { taskName: task.name, instanceId: task.instanceId },
    });

    this.eventEmitter.emit('task.claimed', { task: savedTask, user });

    return savedTask;
  }

  async completeTask(
    organizationId: string,
    userId: string,
    taskId: string,
    outputVariables: Record<string, any> = {},
  ): Promise<WorkflowTaskEntity> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
      relations: ['instance', 'instance.workflow'],
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (![TaskStatus.IN_PROGRESS, TaskStatus.ASSIGNED, TaskStatus.DELEGATED, TaskStatus.ESCALATED].includes(task.status)) {
      throw new BadRequestException('Task cannot be completed in current state');
    }
    if (task.instance?.status !== WorkflowInstanceStatus.RUNNING) {
      throw new BadRequestException('Task can only be completed while its workflow instance is running');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    if (task.assigneeId && task.assigneeId !== userId && task.ownerId !== userId) {
      throw new ForbiddenException('Only the task assignee or owner can complete this task');
    }
    if (!task.assigneeId && !task.ownerId) {
      const candidates = task.configuration?.candidateUsers || [];
      const candidateGroups = task.configuration?.candidateGroups || [];
      if ((candidates.length > 0 || candidateGroups.length > 0) &&
        !candidates.includes(userId) && !candidateGroups.includes(user.team_id)) {
        throw new ForbiddenException('User is not a candidate for this task');
      }
    }

    task.status = TaskStatus.COMPLETED;
    task.outputVariables = outputVariables;
    task.completedById = userId;
    task.completedAt = new Date();
    const savedTask = await this.taskRepository.save(task);

    // Add history
    await this.addTaskHistory(taskId, 'completed', userId, { outputVariables });

    // Merge output variables into process
    await this.mergeVariablesIntoProcess(task.instanceId, outputVariables);

    // Continue workflow execution
    await this.continueExecutionAfterTask(task.instanceId, task.definitionKey, outputVariables);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TASK_COMPLETED',
      resource_type: 'workflow_task',
      resource_id: taskId,
      metadata: { taskName: task.name, instanceId: task.instanceId },
    });

    this.eventEmitter.emit('task.completed', { task: savedTask, user, outputVariables });

    return savedTask;
  }

  async delegateTask(
    organizationId: string,
    userId: string,
    taskId: string,
    newAssigneeId: string,
    reason?: string,
  ): Promise<WorkflowTaskEntity> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (![TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED].includes(task.status)) {
      throw new BadRequestException('Only active tasks can be delegated');
    }
    const actor = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    if (task.assigneeId && task.assigneeId !== userId && task.ownerId !== userId && !this.isWorkflowAdminRole(actor.role)) {
      throw new ForbiddenException('Only the task assignee, owner, or an administrator can delegate this task');
    }

    const newAssignee = await this.userRepository.findOneByOrFail({
      id: newAssigneeId,
      organization_id: organizationId,
      status: 'active',
    });

    const previousAssignee = task.assigneeId;
    task.assigneeId = newAssigneeId;
    task.status = TaskStatus.DELEGATED;
    const savedTask = await this.taskRepository.save(task);

    await this.addTaskHistory(taskId, 'delegated', userId, { previousAssignee, newAssigneeId, reason });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TASK_DELEGATED',
      resource_type: 'workflow_task',
      resource_id: taskId,
      metadata: { previousAssignee, newAssigneeId },
    });

    this.eventEmitter.emit('task.delegated', { task: savedTask, previousAssignee, newAssignee: newAssignee });

    return savedTask;
  }

  async escalateTask(
    organizationId: string,
    userId: string,
    taskId: string,
    escalationTargetId: string,
    reason?: string,
  ): Promise<WorkflowTaskEntity> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId, organizationId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (![TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED].includes(task.status)) {
      throw new BadRequestException('Only active tasks can be escalated');
    }
    const actor = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    if (task.assigneeId && task.assigneeId !== userId && task.ownerId !== userId && !this.isWorkflowAdminRole(actor.role)) {
      throw new ForbiddenException('Only the task assignee, owner, or an administrator can escalate this task');
    }
    const escalationTarget = await this.userRepository.findOneByOrFail({
      id: escalationTargetId,
      organization_id: organizationId,
      status: 'active',
    });

    task.status = TaskStatus.ESCALATED;
    task.assigneeId = escalationTargetId;
    const savedTask = await this.taskRepository.save(task);

    await this.addTaskHistory(taskId, 'escalated', userId, { escalationTargetId, reason });

    // Send notification
    await this.notificationsService.send({
      channel: 'email',
      config: { to: escalationTarget.email },
      template: 'task-escalated',
      data: { taskName: task.name, reason, escalatedBy: userId },
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TASK_ESCALATED',
      resource_type: 'workflow_task',
      resource_id: taskId,
      metadata: { escalationTargetId },
    });

    this.eventEmitter.emit('task.escalated', { task: savedTask, escalationTarget });

    return savedTask;
  }

  // ==================== VARIABLE METHODS ====================

  async getVariables(organizationId: string, instanceId: string): Promise<Record<string, any>> {
    await this.instanceRepository.findOneByOrFail({ id: instanceId, organizationId });
    const variables = await this.variableRepository.find({
      where: { instanceId },
    });

    const result: Record<string, any> = Object.create(null);
    for (const variable of variables) {
      try {
        result[variable.name] = JSON.parse(variable.value);
      } catch {
        result[variable.name] = variable.value;
      }
    }
    return result;
  }

  async setVariable(organizationId: string, userId: string, instanceId: string, name: string, value: any): Promise<void> {
    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId, organizationId });
    if (userId) await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });
    if (typeof name !== 'string' || !/^[A-Za-z_$][\w$]{0,99}$/.test(name) || ['__proto__', 'prototype', 'constructor'].includes(name)) {
      throw new BadRequestException('Workflow variable name is invalid');
    }

    const existing = await this.variableRepository.findOne({
      where: { instanceId, name },
    });

    const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);

    if (existing) {
      existing.value = stringValue;
      existing.type = this.inferType(value);
      await this.variableRepository.save(existing);
    } else {
      const variable = this.variableRepository.create({
        instanceId,
        name,
        value: stringValue,
        type: this.inferType(value),
      });
      await this.variableRepository.save(variable);
    }

    instance.variables = { ...(instance.variables || {}), [name]: value };
    await this.instanceRepository.save(instance);

    if (userId) {
      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'WORKFLOW_VARIABLE_SET',
        resource_type: 'workflow_variable',
        resource_id: instanceId,
        metadata: { name, type: this.inferType(value) },
      });
    }
  }

  // ==================== DECISION TABLE METHODS ====================

  async createDecisionTable(
    organizationId: string,
    userId: string,
    data: Partial<WorkflowDecisionTableEntity>,
  ): Promise<WorkflowDecisionTableEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });

    const existing = await this.decisionTableRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Decision table with key '${data.key}' already exists`);
    }

    const decisionTable = this.decisionTableRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
    });

    return this.decisionTableRepository.save(decisionTable);
  }

  async evaluateDecisionTable(
    organizationId: string,
    decisionTableId: string,
    inputs: Record<string, any>,
  ): Promise<Record<string, any>> {
    const decisionTable = await this.decisionTableRepository.findOne({
      where: { id: decisionTableId, organizationId },
    });

    if (!decisionTable) {
      throw new NotFoundException('Decision table not found');
    }

    // Evaluate rules
    for (const rule of decisionTable.rules) {
      const matches = this.evaluateDecisionRule(rule, inputs, decisionTable.inputs);
      if (matches) {
        return this.extractDecisionOutputs(rule, decisionTable.outputs);
      }
    }

    // No matching rule - return defaults or empty
    return {};
  }

  // ==================== PRIVATE EXECUTION METHODS ====================

  private async executeWorkflow(
    instanceId: string,
    workflow: WorkflowDefinitionEntity,
    context: WorkflowContext,
  ): Promise<void> {
    const startTime = Date.now();

    try {
      // Parse BPMN and find start events
      const bpmn = this.parseBpmn(workflow.bpmnXml);
      const startEvents = this.findStartEvents(bpmn);

      for (const startEvent of startEvents) {
        await this.executeActivity(instanceId, workflow, startEvent, context);
      }

      // Check if workflow completed
      await this.checkWorkflowCompletion(instanceId);

    } catch (error) {
      this.logger.error(`Workflow execution error for instance ${instanceId}: ${error.message}`);
      await this.handleExecutionError(instanceId, error);
    }
  }

  private async executeActivity(
    instanceId: string,
    workflow: WorkflowDefinitionEntity,
    activity: any,
    context: WorkflowContext,
  ): Promise<void> {
    // This is a simplified execution engine
    // Full implementation would use a proper BPMN engine like bpmn-js or Camunda

    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
    if (instance.status !== WorkflowInstanceStatus.RUNNING) return;
    context.executionSteps = (context.executionSteps || 0) + 1;
    if (context.executionSteps > 10_000) throw new BadRequestException('Workflow exceeded the automatic execution limit');
    context.variables = { ...(context.variables || {}), ...(instance.variables || {}) };

    switch (activity.type) {
      case 'startEvent':
        await this.continueAfterActivity(instanceId, activity, context);
        break;
      case 'serviceTask':
        await this.executeServiceTask(instance, activity, context);
        break;
      case 'userTask':
      case 'manualTask':
        await this.createUserTask(instance, activity, context);
        break;
      case 'scriptTask':
        await this.executeScriptTask(instance, activity, context);
        break;
      case 'exclusiveGateway':
        await this.executeExclusiveGateway(instance, activity, context);
        break;
      case 'parallelGateway':
      case 'inclusiveGateway':
        await this.executeParallelGateway(instance, activity, context);
        break;
      case 'businessRuleTask': {
        const decisionTableId = activity.configuration?.decision_table_id;
        if (!decisionTableId) throw new BadRequestException(`Business rule task '${activity.id}' must reference a decision table`);
        const result = await this.evaluateDecisionTable(instance.organizationId, decisionTableId, instance.variables || {});
        await this.mergeVariablesIntoProcess(instance.id, result);
        await this.continueAfterActivity(instance.id, activity, context);
        break;
      }
      case 'endEvent':
        break;
      default:
        throw new BadRequestException(`Unsupported BPMN activity type: ${activity.type}`);
    }
  }

  private async executeServiceTask(instance: WorkflowInstanceEntity, activity: any, context: WorkflowContext): Promise<void> {
    // Execute service task - could call external APIs, internal services, etc.
    const serviceConfig = activity.configuration?.service_config || {};

    // Log execution
    await this.logExecution(instance.id, activity.id, activity.name, 'serviceTask', 'start', {}, {});

    try {
      const result = await this.callService(serviceConfig, instance.variables || {});

      // Update variables with result
      await this.mergeVariablesIntoProcess(instance.id, result);

      // Continue to next activity
      await this.continueAfterActivity(instance.id, activity, context);

      await this.logExecution(instance.id, activity.id, activity.name, 'serviceTask', 'end', {}, result);
    } catch (error) {
      await this.logExecution(instance.id, activity.id, activity.name, 'serviceTask', 'error', {}, {}, error.message, error.stack);
      throw error;
    }
  }

  private async createUserTask(instance: WorkflowInstanceEntity, activity: any, context: WorkflowContext): Promise<void> {
    const task = this.taskRepository.create({
      instanceId: instance.id,
      organizationId: instance.organizationId,
      definitionKey: activity.id,
      name: activity.name || 'User Task',
      type: TaskType.USER,
      status: TaskStatus.PENDING,
      inputVariables: activity.configuration?.input_variables || {},
      configuration: {
        formKey: activity.configuration?.form_key,
        candidateUsers: activity.configuration?.candidate_users,
        candidateGroups: activity.configuration?.candidate_groups,
        dueDate: activity.configuration?.due_date,
        priority: activity.configuration?.priority || 50,
      },
      dueDate: activity.configuration?.due_date ? new Date(activity.configuration.due_date) : null,
    });

    const savedTask = await this.taskRepository.save(task);

    // Add history
    await this.addTaskHistory(savedTask.id, 'created', context.userId, { activityId: activity.id });

    // Send notifications to candidates
    if (activity.configuration?.candidate_users) {
      for (const candidateId of activity.configuration.candidate_users) {
        await this.notificationsService.send({
          channel: 'in_app',
          config: { userId: candidateId },
          template: 'task-assigned',
          data: { taskId: savedTask.id, taskName: task.name },
        });
      }
    }

    this.eventEmitter.emit('task.created', { task: savedTask, activity });
  }

  private async executeScriptTask(instance: WorkflowInstanceEntity, activity: any, context: WorkflowContext): Promise<void> {
    const script = activity.configuration?.script || '';

    await this.logExecution(instance.id, activity.id, activity.name, 'scriptTask', 'start', instance.variables || {}, {});

    try {
      // Execute script in sandboxed environment
      // In production, use a proper sandbox like vm2 or isolated containers
      const result = await this.executeScript(script, instance.variables || {});

      await this.mergeVariablesIntoProcess(instance.id, result);
      await this.continueAfterActivity(instance.id, activity, context);

      await this.logExecution(instance.id, activity.id, activity.name, 'scriptTask', 'end', {}, result);
    } catch (error) {
      await this.logExecution(instance.id, activity.id, activity.name, 'scriptTask', 'error', {}, {}, error.message, error.stack);
      throw error;
    }
  }

  private async executeExclusiveGateway(instance: WorkflowInstanceEntity, activity: any, context: WorkflowContext): Promise<void> {
    // Evaluate conditions on outgoing sequence flows
    const variables = instance.variables || {};

    for (const flow of activity.outgoing || []) {
      if (!flow.isDefault && flow.condition) {
        const result = await this.evaluateCondition(flow.condition, variables);
        if (result) {
          await this.continueExecution(instance.id, flow.targetRef, context);
          return;
        }
      }
    }

    // Default flow
    const defaultFlow = activity.outgoing?.find((f: any) => f.isDefault) ||
      activity.outgoing?.find((f: any) => !f.condition);
    if (defaultFlow) {
      await this.continueExecution(instance.id, defaultFlow.targetRef, context);
      return;
    }
    throw new BadRequestException(`Exclusive gateway '${activity.id}' did not match an outgoing flow`);
  }

  private async executeParallelGateway(instance: WorkflowInstanceEntity, activity: any, context: WorkflowContext): Promise<void> {
    // Fork - execute all outgoing flows in parallel
    const promises = (activity.outgoing || []).map((flow: any) =>
      this.continueExecution(instance.id, flow.targetRef, context)
    );

    await Promise.all(promises);
  }

  private async continueExecution(
    instanceId: string,
    activityId: string,
    context: WorkflowContext,
  ): Promise<void> {
    // Find and execute the next activity
    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
    if (instance.status !== WorkflowInstanceStatus.RUNNING) return;
    const workflow = await this.workflowRepository.findOneByOrFail({ id: instance.workflowId });

    const bpmn = this.parseBpmn(workflow.bpmnXml);
    const activity = this.findActivityById(bpmn, activityId);

    if (activity) {
      await this.executeActivity(instanceId, workflow, activity, context);
    } else {
      throw new NotFoundException(`Workflow activity '${activityId}' was not found`);
    }
  }

  private async continueAfterActivity(instanceId: string, activity: any, context: WorkflowContext): Promise<void> {
    const outgoing = activity.outgoing || [];
    for (const flow of outgoing) {
      if (activity.type === 'exclusiveGateway' && flow.isDefault) continue;
      if (activity.type === 'exclusiveGateway' && flow.condition && !this.evaluateCondition(flow.condition, context.variables)) continue;
      await this.continueExecution(instanceId, flow.targetRef, context);
      if (activity.type === 'exclusiveGateway') return;
    }
    if (activity.type === 'exclusiveGateway' && outgoing.some((flow: any) => flow.isDefault)) {
      const fallback = outgoing.find((flow: any) => flow.isDefault);
      await this.continueExecution(instanceId, fallback.targetRef, context);
    }
  }

  private async continueExecutionAfterTask(
    instanceId: string,
    taskDefinitionKey: string,
    outputVariables: Record<string, any>,
  ): Promise<void> {
    // Find the task in BPMN and continue from there
    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
    const workflow = await this.workflowRepository.findOneByOrFail({ id: instance.workflowId });

    const bpmn = this.parseBpmn(workflow.bpmnXml);
    const taskActivity = this.findActivityById(bpmn, taskDefinitionKey);

    if (taskActivity && taskActivity.outgoing) {
      for (const flow of taskActivity.outgoing) {
        await this.continueExecution(instanceId, flow.targetRef, {
          organizationId: instance.organizationId,
          userId: instance.startedById,
          variables: { ...(instance.variables || {}), ...outputVariables },
        });
      }
    } else {
      throw new NotFoundException(`Workflow task activity '${taskDefinitionKey}' was not found`);
    }
  }

  private async completeWorkflow(instance: WorkflowInstanceEntity): Promise<void> {
    if (instance.status !== WorkflowInstanceStatus.RUNNING) return;
    const activeTasks = await this.taskRepository.count({
      where: { instanceId: instance.id, status: In([TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED]) },
    });
    if (activeTasks > 0) return;
    instance.status = WorkflowInstanceStatus.COMPLETED;
    instance.completedAt = new Date();
    await this.instanceRepository.save(instance);

    this.eventEmitter.emit('workflow.instance.completed', { instance });
  }

  private async checkWorkflowCompletion(instanceId: string): Promise<void> {
    // Check if all parallel paths have completed
    const activeTasks = await this.taskRepository.count({
      where: { instanceId, status: In([TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.DELEGATED, TaskStatus.ESCALATED]) },
    });

    if (activeTasks === 0) {
      const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
      await this.completeWorkflow(instance);
    }
  }

  private async handleExecutionError(instanceId: string, error: Error): Promise<void> {
    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
    if ([WorkflowInstanceStatus.COMPLETED, WorkflowInstanceStatus.TERMINATED, WorkflowInstanceStatus.CANCELLED].includes(instance.status)) return;

    instance.status = WorkflowInstanceStatus.FAILED;
    instance.failedAt = new Date();
    await this.instanceRepository.save(instance);

    this.eventEmitter.emit('workflow.instance.failed', { instance, error: error.message });
  }

  // ==================== HELPER METHODS ====================

  private async validateBpmnXml(bpmnXml: string): Promise<void> {
    if (typeof bpmnXml !== 'string' || !/<(?:[\w.-]+:)?process\b[^>]*\bid\s*=\s*["'][^"']+["']/i.test(bpmnXml)) {
      throw new BadRequestException('Invalid BPMN XML: a process with an ID is required');
    }
    this.parseBpmn(bpmnXml);
  }

  private async validateWorkflowForExecution(workflow: WorkflowDefinitionEntity): Promise<void> {
    // Validate workflow has start event, end event, etc.
    const bpmn = this.parseBpmn(workflow.bpmnXml);
    const startEvents = this.findStartEvents(bpmn);
    const endEvents = this.findEndEvents(bpmn);

    if (startEvents.length === 0) {
      throw new BadRequestException('Workflow must have at least one start event');
    }
    if (endEvents.length === 0) {
      throw new BadRequestException('Workflow must have at least one end event');
    }
    for (const activity of bpmn.activities.values()) {
      if (activity.type !== 'endEvent' && activity.outgoing.length === 0) {
        throw new BadRequestException(`Workflow activity '${activity.id}' has no outgoing sequence flow`);
      }
    }
    const reachable = new Set<string>();
    const queue = [...startEvents];
    while (queue.length) {
      const activity = queue.shift();
      if (!activity || reachable.has(activity.id)) continue;
      reachable.add(activity.id);
      for (const flow of activity.outgoing) queue.push(bpmn.activities.get(flow.targetRef));
    }
    const unreachable = [...bpmn.activities.values()].find(activity => !reachable.has(activity.id));
    if (unreachable) throw new BadRequestException(`Workflow activity '${unreachable.id}' is unreachable from a start event`);
    if (!endEvents.some(event => reachable.has(event.id))) throw new BadRequestException('Workflow has no reachable end event');
  }

  private parseBpmn(bpmnXml: string): { activities: Map<string, any>; startEvents: any[]; endEvents: any[] } {
    const supportedTypes = new Set([
      'startEvent', 'endEvent', 'serviceTask', 'userTask', 'manualTask', 'scriptTask',
      'exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'businessRuleTask',
    ]);
    const activities = new Map<string, any>();
    const attributes = (source: string): Record<string, string> => {
      const result: Record<string, string> = {};
      const pattern = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(source))) {
        result[match[1]] = (match[2] ?? match[3] ?? '').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      }
      return result;
    };
    const localName = (qualifiedName: string) => qualifiedName.split(':').pop()!;
    const tags = /<([A-Za-z_][\w:.-]*)\b([^<>]*?)\/?\s*>/g;
    let tag: RegExpExecArray | null;
    while ((tag = tags.exec(bpmnXml))) {
      const type = localName(tag[1]);
      if (!supportedTypes.has(type)) continue;
      const attrs = attributes(tag[2]);
      if (!attrs.id) throw new BadRequestException(`BPMN ${type} is missing an id`);
      if (activities.has(attrs.id)) throw new BadRequestException(`BPMN contains duplicate activity id '${attrs.id}'`);
      const configuration: Record<string, any> = {
        service_config: {
          service: attrs['camunda:delegateExpression'] || attrs['camunda:class'] || attrs['indnet:service'],
          expression: attrs['camunda:expression'] || attrs['indnet:expression'],
        },
        form_key: attrs['camunda:formKey'] || attrs['indnet:formKey'],
        candidate_users: attrs['camunda:candidateUsers']?.split(',').map(value => value.trim()).filter(Boolean),
        candidate_groups: attrs['camunda:candidateGroups']?.split(',').map(value => value.trim()).filter(Boolean),
        due_date: attrs['camunda:dueDate'] || attrs['indnet:dueDate'],
        default_flow_id: attrs.default,
        decision_table_id: attrs['camunda:decisionTableRef'] || attrs['indnet:decisionTableId'],
      };
      if (type === 'scriptTask') {
        const escapedTagName = tag[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const contentPattern = new RegExp(`<${escapedTagName}\\b[^>]*>([\\s\\S]*?)<\\/${escapedTagName}\\s*>`, 'i');
        const content = contentPattern.exec(bpmnXml)?.[1] || '';
        const scriptPattern = /<(?:[\w.-]+:)?script\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?script\s*>/i;
        configuration.script = scriptPattern.exec(content)?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() || '';
      }
      activities.set(attrs.id, { id: attrs.id, name: attrs.name || attrs.id, type, configuration, outgoing: [] as any[] });
    }

    const sequenceFlows = /<(?:[\w.-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?sequenceFlow\s*>)/gi;
    let flowMatch: RegExpExecArray | null;
    while ((flowMatch = sequenceFlows.exec(bpmnXml))) {
      const attrs = attributes(flowMatch[1]);
      if (!attrs.sourceRef || !attrs.targetRef) throw new BadRequestException('BPMN sequence flows require sourceRef and targetRef');
      const source = activities.get(attrs.sourceRef);
      const target = activities.get(attrs.targetRef);
      if (!source || !target) throw new BadRequestException(`BPMN sequence flow '${attrs.id || ''}' references an unknown activity`);
      const conditionContent = /<(?:[\w.-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?conditionExpression\s*>/i.exec(flowMatch[2] || '')?.[1] || '';
      const condition = conditionContent.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').trim().replace(/^\$\{([\s\S]*)\}$/, '$1').replace(/^#\{([\s\S]*)\}$/, '$1');
      source.outgoing.push({ id: attrs.id, sourceRef: attrs.sourceRef, targetRef: attrs.targetRef, condition: condition || undefined, isDefault: source.configuration.default_flow_id === attrs.id });
    }

    if (!activities.size) throw new BadRequestException('BPMN process does not contain executable activities');
    const activityList = [...activities.values()];
    return {
      activities,
      startEvents: activityList.filter(activity => activity.type === 'startEvent'),
      endEvents: activityList.filter(activity => activity.type === 'endEvent'),
    };
  }

  private findStartEvents(bpmn: any): any[] {
    return bpmn.startEvents;
  }

  private findEndEvents(bpmn: any): any[] {
    return bpmn.endEvents;
  }

  private findActivityById(bpmn: any, activityId: string): any {
    return bpmn.activities.get(activityId);
  }

  private async initializeProcessVariables(instanceId: string, variables: Record<string, any>): Promise<void> {
    for (const [name, value] of Object.entries(variables)) {
      await this.variableRepository.save(this.variableRepository.create({
        instanceId,
        name,
        value: typeof value === 'object' ? JSON.stringify(value) : String(value),
        type: this.inferType(value),
      }));
    }
  }

  private async mergeVariablesIntoProcess(instanceId: string, variables: Record<string, any>): Promise<void> {
    const instance = await this.instanceRepository.findOneByOrFail({ id: instanceId });
    instance.variables = { ...(instance.variables || {}), ...variables };
    await this.instanceRepository.save(instance);
    for (const [name, value] of Object.entries(variables)) {
      await this.setVariable(
        instance.organizationId,
        '', // system
        instanceId,
        name,
        value,
      );
    }
  }

  private async callService(config: any, variables: Record<string, any>): Promise<Record<string, any>> {
    const serviceName = String(config?.service || config?.type || '').trim();
    if (!serviceName) {
      throw new BadRequestException('Service task must declare a supported service');
    }

    if (serviceName === 'expression') {
      return { result: this.evaluateExpression(String(config.expression || ''), variables) };
    }

    throw new BadRequestException(`Unsupported workflow service task: ${serviceName}`);
  }

  private async executeScript(script: string, variables: Record<string, any>): Promise<Record<string, any>> {
    const expression = script.trim().replace(/^return\s+/i, '').replace(/;\s*$/, '');
    return { scriptResult: this.evaluateExpression(expression, variables) };
  }

  private evaluateCondition(condition: string, variables: Record<string, any>): boolean {
    return Boolean(this.evaluateExpression(condition, variables));
  }

  private evaluateExpression(expression: string, variables: Record<string, any>): unknown {
    const tokens: string[] = [];
    const tokenPattern = /\s*(===|!==|==|!=|>=|<=|&&|\|\||[()!<>+*/%\-]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\d+(?:\.\d*)?|\.\d+)|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)/gy;
    let offset = 0;
    while (offset < expression.length) {
      tokenPattern.lastIndex = offset;
      const match = tokenPattern.exec(expression);
      if (!match) {
        if (expression.slice(offset).trim() === '') break;
        throw new BadRequestException('Workflow expression contains unsupported syntax');
      }
      tokens.push(match[1]);
      offset = tokenPattern.lastIndex;
    }
    if (!tokens.length) throw new BadRequestException('Workflow expression cannot be empty');

    let position = 0;
    const peek = () => tokens[position];
    const consume = () => tokens[position++];
    const resolveValue = (path: string): unknown => {
      const parts = path.split('.');
      const root = parts.shift()!;
      if (['__proto__', 'prototype', 'constructor'].includes(root)) return undefined;
      let value: any = root === 'variables' ? variables : variables[root];
      for (const part of parts) {
        if (['__proto__', 'prototype', 'constructor'].includes(part)) return undefined;
        value = value?.[part];
      }
      return value;
    };
    const parsePrimary = (): any => {
      const token = consume();
      if (token === undefined) throw new BadRequestException('Workflow expression is incomplete');
      if (token === '(') {
        const value = parseOr();
        if (consume() !== ')') throw new BadRequestException('Workflow expression has an unmatched parenthesis');
        return value;
      }
      if (token === 'true') return true;
      if (token === 'false') return false;
      if (token === 'null') return null;
      if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) return Number(token);
      if (token.startsWith('"')) return JSON.parse(token);
      if (token.startsWith("'")) return token.slice(1, -1).replace(/\\([\\'])/g, '$1').replace(/\\n/g, '\n').replace(/\\r/g, '\r');
      if ([')', '===', '!==', '==', '!=', '>=', '<=', '&&', '||', '>', '<', '+', '-', '*', '/', '%'].includes(token)) {
        throw new BadRequestException('Workflow expression has an unexpected operator');
      }
      return resolveValue(token);
    };
    const parseUnary = (): any => {
      if (peek() === '!') {
        consume();
        return !parseUnary();
      }
      if (peek() === '-') {
        consume();
        const value = parseUnary();
        if (typeof value !== 'number') throw new BadRequestException('Unary minus requires a number');
        return -value;
      }
      return parsePrimary();
    };
    const parseMultiplicative = (): any => {
      let left = parseUnary();
      while (['*', '/', '%'].includes(peek())) {
        const operator = consume();
        const right = parseUnary();
        if (typeof left !== 'number' || typeof right !== 'number') throw new BadRequestException('Arithmetic operators require numbers');
        if ((operator === '/' || operator === '%') && right === 0) throw new BadRequestException('Division by zero in workflow expression');
        left = operator === '*' ? left * right : operator === '/' ? left / right : left % right;
      }
      return left;
    };
    const parseAdditive = (): any => {
      let left = parseMultiplicative();
      while (peek() === '+' || peek() === '-') {
        const operator = consume();
        const right = parseMultiplicative();
        if (operator === '+' && (typeof left === 'string' || typeof right === 'string')) left = String(left ?? '') + String(right ?? '');
        else {
          if (typeof left !== 'number' || typeof right !== 'number') throw new BadRequestException('Arithmetic operators require numbers');
          left = operator === '+' ? left + right : left - right;
        }
      }
      return left;
    };
    const parseComparison = (): unknown => {
      const left: any = parseAdditive();
      const operator = peek();
      if (!['===', '!==', '==', '!=', '>', '<', '>=', '<='].includes(operator)) return left;
      consume();
      const right: any = parseAdditive();
      switch (operator) {
        case '===':
        case '==': return left === right;
        case '!==':
        case '!=': return left !== right;
        case '>': return (typeof left === 'number' && typeof right === 'number') || (typeof left === 'string' && typeof right === 'string') ? left > right : false;
        case '<': return (typeof left === 'number' && typeof right === 'number') || (typeof left === 'string' && typeof right === 'string') ? left < right : false;
        case '>=': return (typeof left === 'number' && typeof right === 'number') || (typeof left === 'string' && typeof right === 'string') ? left >= right : false;
        case '<=': return (typeof left === 'number' && typeof right === 'number') || (typeof left === 'string' && typeof right === 'string') ? left <= right : false;
      }
    };
    const parseAnd = (): unknown => {
      let value = parseComparison();
      while (peek() === '&&') {
        consume();
        const right = parseComparison();
        value = Boolean(value) && Boolean(right);
      }
      return value;
    };
    const parseOr = (): unknown => {
      let value = parseAnd();
      while (peek() === '||') {
        consume();
        const right = parseAnd();
        value = Boolean(value) || Boolean(right);
      }
      return value;
    };

    const value = parseOr();
    if (position !== tokens.length) throw new BadRequestException('Workflow expression contains unexpected trailing input');
    return value;
  }

  private async logExecution(
    instanceId: string,
    activityId: string,
    activityName: string,
    activityType: string,
    eventType: string,
    variablesBefore: Record<string, any>,
    variablesAfter: Record<string, any>,
    errorMessage?: string,
    errorStack?: string,
  ): Promise<void> {
    const log = this.executionLogRepository.create({
      instanceId,
      activityId,
      activityName,
      activityType,
      eventType,
      variablesBefore,
      variablesAfter,
      errorMessage,
      errorStack,
      executionTimeMs: 0,
    });

    await this.executionLogRepository.save(log);
  }

  private async addTaskHistory(
    taskId: string,
    action: string,
    userId: string | undefined,
    details: Record<string, any>,
  ): Promise<void> {
    const history = this.taskHistoryRepository.create({
      taskId,
      action,
      userId,
      details,
    });

    await this.taskHistoryRepository.save(history);
  }

  private inferType(value: any): string {
    if (value === null || value === undefined) return 'null';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'double';
    if (typeof value === 'string') {
      if (!isNaN(Date.parse(value))) return 'date';
      return 'string';
    }
    if (Array.isArray(value) || typeof value === 'object') return 'json';
    return 'string';
  }

  private normalizePagination(pageValue?: number, limitValue?: number): { page: number; limit: number } {
    const parsedPage = Number(pageValue);
    const parsedLimit = Number(limitValue);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(Math.floor(parsedLimit), 500) : 20;
    return { page, limit };
  }

  private normalizeSort(sortBy: string | undefined, allowed: string[]): string {
    return sortBy && allowed.includes(sortBy) ? sortBy : 'createdAt';
  }

  private isWorkflowAdminRole(role: string): boolean {
    return ['org_admin', 'super_admin', 'owner', 'workspace_owner'].includes(role);
  }

  private validateVariables(schema: any, variables: Record<string, any>): void {
    // Validate variables against JSON schema
    if (schema.required) {
      for (const required of schema.required) {
        if (!(required in variables)) {
          throw new BadRequestException(`Required variable '${required}' is missing`);
        }
      }
    }
  }

  private evaluateDecisionRule(
    rule: any,
    inputs: Record<string, any>,
    inputDefinitions: any[],
  ): boolean {
    for (const inputDef of inputDefinitions) {
      const ruleValue = rule.inputEntries[inputDef.id];
      const actualValue = inputs[inputDef.name];

      if (!this.matchCondition(ruleValue, actualValue, inputDef.type)) {
        return false;
      }
    }
    return true;
  }

  private matchCondition(ruleValue: string, actualValue: any, type: string): boolean {
    const expression = ruleValue.trim();
    if (/^(?:<=|>=|<|>|=|==|!=|===|!==)\s*/.test(expression)) {
      const normalizedExpression = expression.replace(/^=\s*/, '== ');
      return this.evaluateCondition(`value ${normalizedExpression}`, { value: actualValue });
    }
    if (ruleValue.includes('..')) {
      const [min, max] = ruleValue.split('..').map(Number);
      return Number.isFinite(min) && Number.isFinite(max) && typeof actualValue === 'number' && actualValue >= min && actualValue <= max;
    }
    return ruleValue === String(actualValue);
  }

  private extractDecisionOutputs(rule: any, outputDefinitions: any[]): Record<string, any> {
    const outputs: Record<string, any> = {};
    for (const outputDef of outputDefinitions) {
      outputs[outputDef.name] = rule.outputEntries[outputDef.id];
    }
    return outputs;
  }

  private validateVariablesSchema(schema: any, variables: Record<string, any>): void {
    // JSON Schema validation
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async processJobs(): Promise<void> {
    const now = new Date();
    const jobs = await this.jobRepository.find({
      where: {
        status: 'pending',
        nextRunAt: Between(new Date('2000-01-01'), now),
      },
      take: 100,
    });

    for (const job of jobs) {
      try {
        // Lock job
        job.status = 'running';
        job.lockedAt = now;
        job.lockedById = 'worker';
        await this.jobRepository.save(job);

        // Process job based on type
        await this.processJob(job);

        job.status = 'completed';
        job.completedAt = new Date();
        await this.jobRepository.save(job);
      } catch (error) {
        job.retries++;
        job.lastError = error.message;

        if (job.retries >= job.maxRetries) {
          job.status = 'failed';
        } else {
          job.status = 'pending';
          job.nextRunAt = new Date(Date.now() + Math.pow(2, job.retries) * 1000); // Exponential backoff
        }
        job.lockedAt = null;
        job.lockedById = null;
        await this.jobRepository.save(job);
      }
    }
  }

  private async processJob(job: WorkflowJobEntity): Promise<void> {
    switch (job.type) {
      case 'timer':
        await this.handleTimerJob(job);
        break;
      case 'async_continuation':
        await this.handleAsyncContinuation(job);
        break;
      case 'message':
        await this.handleMessageJob(job);
        break;
      case 'signal':
        await this.handleSignalJob(job);
        break;
      case 'escalation':
        await this.handleEscalationJob(job);
        break;
    }
  }

  private async handleTimerJob(job: WorkflowJobEntity): Promise<void> {
    // Handle timer events (boundary timers, intermediate timer events)
    if (job.taskId) {
      // Boundary timer on task
      const task = await this.taskRepository.findOneBy({ id: job.taskId });
      if (task && task.status === TaskStatus.IN_PROGRESS) {
        // Trigger timer boundary event
        task.status = TaskStatus.COMPLETED;
        task.outputVariables = { ...task.outputVariables, timer_triggered: true };
        await this.taskRepository.save(task);
        await this.continueExecutionAfterTask(job.instanceId!, task.definitionKey, task.outputVariables || {});
      }
    }
  }

  private async handleAsyncContinuation(job: WorkflowJobEntity): Promise<void> {
    // Continue workflow execution after async boundary
    if (job.executionId) {
      await this.continueExecution(job.instanceId!, job.executionId, {
        organizationId: job.organizationId,
        variables: job.payload || {},
      });
    }
  }

  private async handleMessageJob(job: WorkflowJobEntity): Promise<void> {
    // Handle message correlation
    // Find waiting message events and trigger them
  }

  private async handleSignalJob(job: WorkflowJobEntity): Promise<void> {
    if (!job.instanceId || !job.organizationId) {
      throw new BadRequestException('Signal job is missing its workflow instance scope');
    }
    const instance = await this.getInstance(job.organizationId, job.instanceId);
    const signalName = String(job.payload?.signalName || '').trim();
    if (!signalName) throw new BadRequestException('Signal name is required');

    const signal = {
      name: signalName,
      payload: job.payload?.signalPayload || {},
      receivedAt: new Date().toISOString(),
    };
    instance.variables = {
      ...(instance.variables || {}),
      [signalName]: signal.payload,
      lastSignal: signal,
    };
    await this.instanceRepository.save(instance);
    this.eventEmitter.emit('workflow.instance.signal_received', {
      instanceId: instance.id,
      organizationId: job.organizationId,
      signal,
    });
  }

  private async handleEscalationJob(job: WorkflowJobEntity): Promise<void> {
    // Handle escalation events
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldInstances(): Promise<void> {
    // Clean up completed/failed instances older than retention period
    const cutoffDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // 90 days

    const oldInstances = await this.instanceRepository.find({
      where: {
        status: In([WorkflowInstanceStatus.COMPLETED, WorkflowInstanceStatus.FAILED, WorkflowInstanceStatus.TERMINATED]),
        completedAt: Between(new Date('2000-01-01'), cutoffDate),
      },
      take: 1000,
    });

    for (const instance of oldInstances) {
      // Archive instead of delete for compliance
      // In production, move to archive table
      this.logger.log(`Archiving old instance ${instance.id}`);
    }
  }
}
