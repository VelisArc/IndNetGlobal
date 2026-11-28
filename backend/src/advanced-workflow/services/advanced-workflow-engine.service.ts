import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  WorkflowDefinition,
  WorkflowNode,
  WorkflowTransition,
  WorkflowInstance,
  WorkflowTask,
  WorkflowCategory,
  WorkflowStatus,
  WorkflowInstanceStatus,
  NodeType,
  TaskStatus,
  TaskPriority,
  AssignmentType,
  SLAType,
  EscalationAction,
  InstanceState,
  WorkflowDefinitionDTO,
  WorkflowInstanceDTO,
  WorkflowTaskDTO,
  WorkflowExecutionResult,
} from '../entities/advanced-workflow.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { EnhancedEntitlementsService } from '../../entitlements/services/enhanced-entitlements.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface ExecutionContext {
  instance: WorkflowInstance;
  definition: WorkflowDefinition;
  variables: Record<string, any>;
  transientVariables: Record<string, any>;
  currentNodeIds: string[];
  completedNodeIds: string[];
  executionPath: Array<{ nodeId: string; timestamp: Date; action: string }>;
}

interface NodeExecutionResult {
  nextNodeIds: WorkflowNode[];
  completed: boolean;
  tasksCreated: WorkflowTask[];
  variablesUpdated: Record<string, any>;
  transientVariablesUpdated: Record<string, any>;
  waitForExternal: boolean;
  externalEvent?: string;
  error?: string;
}

@Injectable()
export class AdvancedWorkflowEngineService {
  private readonly logger = new Logger(AdvancedWorkflowEngineService.name);
  private activeExecutions: Map<string, ExecutionContext> = new Map();

  constructor(
    @InjectRepository(WorkflowDefinition)
    private readonly definitionRepo: Repository<WorkflowDefinition>,
    @InjectRepository(WorkflowNode)
    private readonly nodeRepo: Repository<WorkflowNode>,
    @InjectRepository(WorkflowTransition)
    private readonly transitionRepo: Repository<WorkflowTransition>,
    @InjectRepository(WorkflowInstance)
    private readonly instanceRepo: Repository<WorkflowInstance>,
    @InjectRepository(WorkflowTask)
    private readonly taskRepo: Repository<WorkflowTask>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly aiMlService: AiMlService,
  ) {}

  // ============================================================
  // Workflow Definition Management
  // ============================================================

  async createDefinition(
    organizationId: string,
    dto: WorkflowDefinitionDTO,
    createdBy: string,
  ): Promise<WorkflowDefinition> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'workflow.basic',
      1,
    );

    // Check if key already exists for this version
    const existing = await this.definitionRepo.findOne({
      where: { organization_id: organizationId, key: dto.key, version: 1 },
    });
    if (existing) {
      throw new BadRequestException(`Workflow with key ${dto.key} already exists`);
    }

    const definition = this.definitionRepo.create({
      organization_id: organizationId,
      key: dto.key,
      name: dto.name,
      description: dto.description,
      category: dto.category,
      version: 1,
      status: WorkflowStatus.DRAFT,
      bpmn_xml: dto.bpmn_xml,
      diagram_json: dto.diagram_json,
      form_schema: dto.form_schema,
      ui_schema: dto.ui_schema,
      variables_schema: dto.variables_schema,
      configuration: {
        async_execution: true,
        history_level: 'full',
        enable_persistence: true,
        max_instances: 10000,
        default_priority: TaskPriority.MEDIUM,
        timezone: 'UTC',
        locale: 'en',
        auto_claim: false,
        enable_delegation: true,
        enable_escalation: true,
        sla_enabled: true,
        notification_enabled: true,
        ...dto.configuration,
      },
      sla_config: {
        default_sla_hours: 24,
        business_hours_only: true,
        timezone: 'UTC',
        escalation_rules: [],
        ...dto.sla_config,
      },
      ai_config: {
        enabled: false,
        routing_model: 'default',
        prediction_enabled: false,
        auto_assignment: false,
        priority_prediction: false,
        duration_prediction: false,
        anomaly_detection: false,
        ...dto.ai_config,
      },
      integration_config: {
        webhooks: [],
        external_systems: [],
        ...dto.integration_config,
      },
      created_by: createdBy,
      is_template: dto.is_template || false,
      template_id: dto.template_id,
      tags: dto.tags || [],
      metadata: dto.metadata || {},
    });

    const saved = await this.definitionRepo.save(definition);
    this.eventEmitter.emit('workflow.definition.created', { definition: saved });
    return saved;
  }

  async getDefinition(organizationId: string, definitionId: string): Promise<WorkflowDefinition> {
    const definition = await this.definitionRepo.findOne({
      where: { id: definitionId, organization_id: organizationId, deleted_at: IsNull() },
      relations: ['nodes', 'transitions'],
    });
    if (!definition) throw new NotFoundException('Workflow definition not found');
    return definition;
  }

  async deleteDefinition(organizationId: string, definitionId: string, deletedBy: string): Promise<void> {
    const definition = await this.getDefinition(organizationId, definitionId);
    if (definition.status !== WorkflowStatus.DRAFT) {
      throw new BadRequestException('Only draft workflow definitions can be deleted');
    }

    const activeInstances = await this.instanceRepo.count({
      where: {
        organization_id: organizationId,
        definition_id: definitionId,
        status: In([
          WorkflowInstanceStatus.PENDING,
          WorkflowInstanceStatus.RUNNING,
          WorkflowInstanceStatus.WAITING,
          WorkflowInstanceStatus.SUSPENDED,
        ]),
        deleted_at: IsNull(),
      },
    });
    if (activeInstances > 0) {
      throw new BadRequestException('Cannot delete a workflow definition with active instances');
    }

    definition.deleted_at = new Date();
    definition.updated_by = deletedBy;
    await this.definitionRepo.save(definition);
    this.eventEmitter.emit('workflow.definition.deleted', { definitionId, organizationId, deletedBy });
  }

  async getTask(organizationId: string, taskId: string): Promise<WorkflowTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['node', 'instance', 'definition', 'assignee'],
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async listTasks(
    organizationId: string,
    filters: {
      status?: TaskStatus;
      assignee_id?: string;
      candidate_user?: string;
      priority?: TaskPriority;
      definition_id?: string;
      node_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: WorkflowTask[]; total: number; page: number; limit: number; totalPages: number }> {
    const pageValue = Number(filters.page);
    const limitValue = Number(filters.limit);
    const page = Number.isFinite(pageValue) ? Math.max(1, Math.trunc(pageValue)) : 1;
    const limit = Number.isFinite(limitValue) ? Math.min(100, Math.max(1, Math.trunc(limitValue))) : 20;

    for (const [key, value] of [['date_from', filters.date_from], ['date_to', filters.date_to]] as const) {
      if (value && !Number.isFinite(value.getTime())) {
        throw new BadRequestException(`${key} must be a valid date`);
      }
    }
    if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) {
      throw new BadRequestException('date_from must be before or equal to date_to');
    }
    if (filters.status && !Object.values(TaskStatus).includes(filters.status)) {
      throw new BadRequestException('status is not a supported task status');
    }
    if (filters.priority && !Object.values(TaskPriority).includes(filters.priority)) {
      throw new BadRequestException('priority is not a supported task priority');
    }

    const query = this.taskRepo
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.node', 'node')
      .leftJoinAndSelect('task.instance', 'instance')
      .where('task.organization_id = :organizationId', { organizationId })
      .andWhere('instance.deleted_at IS NULL');

    if (filters.status) query.andWhere('task.status = :status', { status: filters.status });
    if (filters.assignee_id) query.andWhere('task.assignee_id = :assigneeId', { assigneeId: filters.assignee_id });
    if (filters.candidate_user) {
      query.andWhere(':candidateUser = ANY(task.candidate_users)', { candidateUser: filters.candidate_user });
    }
    if (filters.priority) query.andWhere('task.priority = :priority', { priority: filters.priority });
    if (filters.definition_id) query.andWhere('task.definition_id = :definitionId', { definitionId: filters.definition_id });
    if (filters.node_id) query.andWhere('task.node_id = :nodeId', { nodeId: filters.node_id });
    if (filters.date_from) query.andWhere('task.created_at >= :dateFrom', { dateFrom: filters.date_from });
    if (filters.date_to) query.andWhere('task.created_at <= :dateTo', { dateTo: filters.date_to });

    const [items, total] = await query
      .orderBy('task.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async listDefinitions(
    organizationId: string,
    filters: {
      category?: WorkflowCategory;
      status?: WorkflowStatus;
      is_template?: boolean;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: WorkflowDefinition[]; total: number }> {
    const { category, status, is_template, search, page = 1, limit = 20 } = filters;
    const qb = this.definitionRepo
      .createQueryBuilder('def')
      .where('def.organization_id = :orgId', { orgId: organizationId })
      .andWhere('def.deleted_at IS NULL');

    if (category) qb.andWhere('def.category = :category', { category });
    if (status) qb.andWhere('def.status = :status', { status });
    if (is_template !== undefined) qb.andWhere('def.is_template = :isTemplate', { isTemplate: is_template });
    if (search) {
      qb.andWhere('(def.name ILIKE :search OR def.key ILIKE :search OR def.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('def.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateDefinition(
    organizationId: string,
    definitionId: string,
    updates: Partial<WorkflowDefinitionDTO>,
    updatedBy: string,
  ): Promise<WorkflowDefinition> {
    const definition = await this.getDefinition(organizationId, definitionId);

    if (definition.status === WorkflowStatus.PUBLISHED || definition.status === WorkflowStatus.ACTIVE) {
      throw new BadRequestException('Cannot modify published/active workflow. Create new version instead.');
    }

    Object.assign(definition, updates, { updated_by: updatedBy });
    const saved = await this.definitionRepo.save(definition);
    this.eventEmitter.emit('workflow.definition.updated', { definition: saved });
    return saved;
  }

  async publishDefinition(
    organizationId: string,
    definitionId: string,
    publishedBy: string,
  ): Promise<WorkflowDefinition> {
    const definition = await this.getDefinition(organizationId, definitionId);

    // Validate definition
    const validation = await this.validateDefinition(definition);
    if (!validation.valid) {
      throw new BadRequestException(`Workflow validation failed: ${validation.errors.join(', ')}`);
    }

    definition.status = WorkflowStatus.PUBLISHED;
    definition.published_by = publishedBy;
    definition.published_at = new Date();
    const saved = await this.definitionRepo.save(definition);

    this.eventEmitter.emit('workflow.definition.published', { definition: saved });
    return saved;
  }

  async createNewVersion(
    organizationId: string,
    definitionId: string,
    createdBy: string,
  ): Promise<WorkflowDefinition> {
    const definition = await this.getDefinition(organizationId, definitionId);

    // Create new version with incremented version number
    const newVersion = definition.version + 1;

    const newDefinition = this.definitionRepo.create({
      organization_id: organizationId,
      key: definition.key,
      name: definition.name,
      description: definition.description,
      category: definition.category,
      version: newVersion,
      status: WorkflowStatus.DRAFT,
      bpmn_xml: definition.bpmn_xml,
      diagram_json: definition.diagram_json,
      form_schema: definition.form_schema,
      ui_schema: definition.ui_schema,
      variables_schema: definition.variables_schema,
      configuration: definition.configuration,
      sla_config: definition.sla_config,
      ai_config: definition.ai_config,
      integration_config: definition.integration_config,
      created_by: createdBy,
      is_template: definition.is_template,
      template_id: definition.template_id,
      parent_definition_id: definition.id,
      tags: definition.tags,
      metadata: definition.metadata,
    });

    const saved = await this.definitionRepo.save(newDefinition);

    // Copy nodes and transitions
    await this.copyNodesAndTransitions(definition.id, saved.id);

    this.eventEmitter.emit('workflow.definition.version_created', {
      original: definition,
      newVersion: saved,
    });

    return saved;
  }

  private async copyNodesAndTransitions(sourceId: string, targetId: string): Promise<void> {
    const nodes = await this.nodeRepo.find({ where: { definition_id: sourceId } });
    const nodeIdMap = new Map<string, string>();

    for (const node of nodes) {
      const newNode = this.nodeRepo.create({
        ...node,
        id: undefined,
        definition_id: targetId,
        created_at: undefined,
        updated_at: undefined,
      });
      const saved = await this.nodeRepo.save(newNode);
      nodeIdMap.set(node.id, saved.id);
    }

    const transitions = await this.transitionRepo.find({ where: { definition_id: sourceId } });
    for (const transition of transitions) {
      const newTransition = this.transitionRepo.create({
        ...transition,
        id: undefined,
        definition_id: targetId,
        source_node_id: nodeIdMap.get(transition.source_node_id),
        target_node_id: nodeIdMap.get(transition.target_node_id),
        created_at: undefined,
        updated_at: undefined,
      });
      await this.transitionRepo.save(newTransition);
    }
  }

  private async validateDefinition(definition: WorkflowDefinition): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Check for start node
    const startNodes = definition.nodes.filter(n => n.type === NodeType.START);
    if (startNodes.length === 0) {
      errors.push('Workflow must have at least one start node');
    }

    // Check for end node
    const endNodes = definition.nodes.filter(n => n.type === NodeType.END);
    if (endNodes.length === 0) {
      errors.push('Workflow must have at least one end node');
    }

    // Check for unreachable nodes
    // In production, perform graph analysis

    // Validate transitions
    for (const transition of definition.transitions) {
      if (!definition.nodes.find(n => n.id === transition.source_node_id)) {
        errors.push(`Transition ${transition.transition_key} references non-existent source node`);
      }
      if (!definition.nodes.find(n => n.id === transition.target_node_id)) {
        errors.push(`Transition ${transition.transition_key} references non-existent target node`);
      }
    }

    return { valid: errors.length === 0, errors };
  }

  // ============================================================
  // Workflow Instance Execution
  // ============================================================

  async startInstance(
    organizationId: string,
    dto: WorkflowInstanceDTO,
    startedBy: string,
  ): Promise<WorkflowExecutionResult> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'workflow.basic',
      1,
    );

    const definition = await this.definitionRepo.findOne({
      where: { id: dto.definition_id, organization_id: organizationId, status: WorkflowStatus.PUBLISHED },
      relations: ['nodes', 'transitions'],
    });
    if (!definition) throw new NotFoundException('Published workflow definition not found');

    // Check instance limit
    const activeCount = await this.instanceRepo.count({
      where: { organization_id: organizationId, status: In([WorkflowInstanceStatus.RUNNING, WorkflowInstanceStatus.WAITING]) },
    });
    if (activeCount >= (definition.configuration?.max_instances || 10000)) {
      throw new BadRequestException('Maximum concurrent instances reached');
    }

    // Create instance
    const instance = this.instanceRepo.create({
      organization_id: organizationId,
      definition_id: definition.id,
      definition_version: definition.version,
      business_key: dto.business_key,
      correlation_id: dto.correlation_id,
      variables: dto.variables || {},
      transient_variables: {},
      status: WorkflowInstanceStatus.RUNNING,
      state: InstanceState.EXECUTING,
      started_by: startedBy,
      started_at: new Date(),
      last_activity_at: new Date(),
      priority: dto.priority || TaskPriority.MEDIUM,
      due_date: dto.due_date,
      sla_due_date: this.calculateSLADueDate(definition, dto.priority || TaskPriority.MEDIUM),
      sla_status: 'on_track',
    });

    const savedInstance = await this.instanceRepo.save(instance);

    // Create execution context
    const context: ExecutionContext = {
      instance: savedInstance,
      definition,
      variables: { ...savedInstance.variables },
      transientVariables: {},
      currentNodeIds: [],
      completedNodeIds: [],
      executionPath: [],
    };

    this.activeExecutions.set(savedInstance.id, context);

    // Execute from start nodes
    const startNodes = definition.nodes.filter(n => n.type === NodeType.START && n.is_active);
    const result = await this.executeNodes(context, startNodes);

    // Update instance
    savedInstance.current_node_ids = result.nextNodeIds.map(n => n.id);
    savedInstance.completed_node_ids = [...new Set(context.completedNodeIds)];
    savedInstance.variables = context.variables;
    savedInstance.transient_variables = context.transientVariables;
    savedInstance.last_activity_at = new Date();
    savedInstance.status = result.waitForExternal
      ? WorkflowInstanceStatus.WAITING
      : result.completed
        ? WorkflowInstanceStatus.COMPLETED
        : WorkflowInstanceStatus.RUNNING;
    savedInstance.state = result.waitForExternal
      ? InstanceState.WAITING
      : result.completed
        ? InstanceState.COMPLETED
        : InstanceState.EXECUTING;
    if (result.completed) savedInstance.completed_at = new Date();
    await this.instanceRepo.save(savedInstance);

    const tasks = result.tasksCreated;

    this.activeExecutions.delete(savedInstance.id);

    this.eventEmitter.emit('workflow.instance.started', { instance: savedInstance, tasks });

    return {
      instance: savedInstance,
      tasks,
      next_nodes: result.nextNodeIds,
      completed: result.completed,
    };
  }

  async executeInstance(
    organizationId: string,
    instanceId: string,
    triggerData: {
      node_id?: string;
      completed_node_id?: string;
      action?: string;
      form_data?: Record<string, any>;
      output_data?: Record<string, any>;
      variables?: Record<string, any>;
      completed_by?: string;
    },
  ): Promise<WorkflowExecutionResult> {
    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, organization_id: organizationId },
      relations: ['definition', 'definition.nodes', 'definition.transitions'],
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');

    if (instance.status !== WorkflowInstanceStatus.RUNNING && instance.status !== WorkflowInstanceStatus.WAITING) {
      throw new BadRequestException(`Cannot execute instance in status ${instance.status}`);
    }

    // Update variables
    if (triggerData.variables) {
      instance.variables = { ...instance.variables, ...triggerData.variables };
    }
    if (triggerData.form_data) {
      instance.variables = { ...instance.variables, form_data: triggerData.form_data };
    }
    if (triggerData.output_data) {
      instance.variables = { ...instance.variables, output_data: triggerData.output_data };
    }
    if (triggerData.action) {
      instance.variables = { ...instance.variables, action: triggerData.action };
    }

    // Create execution context
    const context: ExecutionContext = {
      instance,
      definition: instance.definition,
      variables: { ...instance.variables },
      transientVariables: { ...instance.transient_variables },
      currentNodeIds: instance.current_node_ids,
      completedNodeIds: instance.completed_node_ids,
      executionPath: [],
    };

    this.activeExecutions.set(instanceId, context);

    // Determine which nodes to execute
    let nodesToExecute: WorkflowNode[] = [];

    if (triggerData.completed_node_id) {
      const completedNode = instance.definition.nodes.find(n => n.id === triggerData.completed_node_id);
      if (!completedNode) throw new NotFoundException('Completed workflow node not found');
      context.completedNodeIds.push(completedNode.id);
      nodesToExecute = await this.getNextNodes(context, completedNode.id);
    } else if (triggerData.node_id) {
      // Execute specific node (e.g., after task completion)
      const node = instance.definition.nodes.find(n => n.id === triggerData.node_id);
      if (node) nodesToExecute = [node];
    } else {
      // Execute all current nodes
      nodesToExecute = instance.definition.nodes.filter(n =>
        instance.current_node_ids.includes(n.id) && n.is_active
      );
    }

    const result = await this.executeNodes(context, nodesToExecute, triggerData.action);

    const activeTasks = await this.taskRepo.find({
      where: {
        organization_id: organizationId,
        instance_id: instanceId,
        status: In([
          TaskStatus.CREATED,
          TaskStatus.ASSIGNED,
          TaskStatus.CLAIMED,
          TaskStatus.IN_PROGRESS,
          TaskStatus.WAITING,
          TaskStatus.ESCALATED,
        ]),
      },
    });
    if (activeTasks.length > 0) {
      const pendingNodes = activeTasks
        .map(task => instance.definition.nodes.find(node => node.id === task.node_id))
        .filter((node): node is WorkflowNode => Boolean(node?.is_active));
      result.nextNodeIds = [...new Map([...result.nextNodeIds, ...pendingNodes].map(node => [node.id, node])).values()];
      result.waitForExternal = true;
      result.completed = false;
    }

    // Update instance
    instance.current_node_ids = result.nextNodeIds.map(n => n.id);
    context.currentNodeIds = instance.current_node_ids;
    instance.completed_node_ids = [...new Set([...instance.completed_node_ids, ...context.completedNodeIds])];
    instance.variables = context.variables;
    instance.transient_variables = context.transientVariables;
    instance.last_activity_at = new Date();
    instance.status = result.waitForExternal
      ? WorkflowInstanceStatus.WAITING
      : result.completed
        ? WorkflowInstanceStatus.COMPLETED
        : WorkflowInstanceStatus.RUNNING;
    if (result.completed) {
      instance.completed_at = new Date();
      instance.state = InstanceState.COMPLETED;
    } else if (result.waitForExternal) {
      instance.state = InstanceState.WAITING;
      instance.completed_at = null;
    } else {
      instance.state = InstanceState.EXECUTING;
      instance.completed_at = null;
    }

    await this.instanceRepo.save(instance);

    const tasks = result.tasksCreated;

    this.activeExecutions.delete(instanceId);

    this.eventEmitter.emit('workflow.instance.executed', { instance, tasks, triggerData });

    return {
      instance,
      tasks,
      next_nodes: result.nextNodeIds,
      completed: result.completed,
    };
  }

  private async executeNodes(
    context: ExecutionContext,
    nodes: WorkflowNode[],
    action?: string,
  ): Promise<NodeExecutionResult> {
    const result: NodeExecutionResult = {
      nextNodeIds: [],
      completed: false,
      tasksCreated: [],
      variablesUpdated: {},
      transientVariablesUpdated: {},
      waitForExternal: false,
    };

    const queue = [...nodes];
    const visited = new Set<string>();
    let steps = 0;

    while (queue.length > 0) {
      if (++steps > 1000) {
        throw new BadRequestException('Workflow exceeded the 1000 automatic step limit');
      }

      const node = queue.shift();
      if (!node?.is_active || visited.has(node.id)) continue;
      visited.add(node.id);
      context.executionPath.push({ nodeId: node.id, timestamp: new Date(), action: action || 'execute' });

      const nodeResult = await this.executeNode(context, node, action);
      result.tasksCreated.push(...nodeResult.tasksCreated);
      result.variablesUpdated = { ...result.variablesUpdated, ...nodeResult.variablesUpdated };
      result.transientVariablesUpdated = { ...result.transientVariablesUpdated, ...nodeResult.transientVariablesUpdated };

      if (nodeResult.waitForExternal) {
        result.waitForExternal = true;
        result.externalEvent = result.externalEvent || nodeResult.externalEvent;
        result.nextNodeIds.push(node);
        continue;
      }

      if (!context.completedNodeIds.includes(node.id)) context.completedNodeIds.push(node.id);
      queue.push(...nodeResult.nextNodeIds);
      if (nodeResult.error) {
        result.error = nodeResult.error;
        break;
      }
    }

    result.nextNodeIds = [...new Map(result.nextNodeIds.map(node => [node.id, node])).values()];
    result.completed = !result.waitForExternal;

    return result;
  }

  private async executeNode(
    context: ExecutionContext,
    node: WorkflowNode,
    action?: string,
  ): Promise<NodeExecutionResult> {
    const result: NodeExecutionResult = {
      nextNodeIds: [],
      completed: false,
      tasksCreated: [],
      variablesUpdated: {},
      transientVariablesUpdated: {},
      waitForExternal: false,
    };

    switch (node.type) {
      case NodeType.START:
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.END:
        result.completed = true;
        break;

      case NodeType.USER_TASK:
      case NodeType.TASK:
      case NodeType.APPROVAL:
      case NodeType.MANUAL_TASK:
        // Create task and wait for completion
        const task = await this.createTask(context.instance, node, action);
        result.tasksCreated.push(task);
        result.waitForExternal = true;
        result.externalEvent = 'task_completed';
        break;

      case NodeType.SERVICE_TASK:
        // Execute service task
        await this.executeServiceTask(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.SCRIPT:
        // Execute script
        await this.executeScript(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.BUSINESS_RULE:
        // Evaluate business rules
        await this.evaluateBusinessRules(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.EXCLUSIVE_GATEWAY:
        result.nextNodeIds = await this.evaluateExclusiveGateway(context, node);
        result.completed = true;
        break;

      case NodeType.PARALLEL_GATEWAY:
        result.nextNodeIds = await this.evaluateParallelGateway(context, node);
        result.completed = true;
        break;

      case NodeType.INCLUSIVE_GATEWAY:
        result.nextNodeIds = await this.evaluateInclusiveGateway(context, node);
        result.completed = true;
        break;

      case NodeType.EVENT_GATEWAY:
        result.waitForExternal = true;
        result.externalEvent = node.gateway_config?.event_subscriptions?.[0];
        break;

      case NodeType.SUB_PROCESS:
        // Start sub-process
        await this.startSubProcess(context, node);
        result.waitForExternal = true;
        result.externalEvent = 'sub_process_completed';
        break;

      case NodeType.CALL_ACTIVITY:
        // Call external workflow
        await this.callActivity(context, node);
        result.waitForExternal = true;
        result.externalEvent = 'call_activity_completed';
        break;

      case NodeType.TIMER:
        // Schedule timer
        await this.scheduleTimer(context, node);
        result.waitForExternal = true;
        result.externalEvent = 'timer_fired';
        break;

      case NodeType.SIGNAL:
        // Broadcast signal
        await this.broadcastSignal(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.MESSAGE:
        // Send message
        await this.sendMessage(context, node);
        result.waitForExternal = true;
        result.externalEvent = 'message_response';
        break;

      case NodeType.TERMINATE:
        result.completed = true;
        break;

      case NodeType.ERROR:
        throw new Error(node.configuration?.error_message || 'Error node executed');

      case NodeType.ESCALATION:
        await this.triggerEscalation(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      case NodeType.COMPENSATION:
        await this.triggerCompensation(context, node);
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
        break;

      default:
        result.nextNodeIds = await this.getNextNodes(context, node.id);
        result.completed = true;
    }

    // Apply variable updates
    context.variables = { ...context.variables, ...result.variablesUpdated };
    context.transientVariables = { ...context.transientVariables, ...result.transientVariablesUpdated };

    return result;
  }

  private async getNextNodes(context: ExecutionContext, nodeId: string): Promise<WorkflowNode[]> {
    const transitions = context.definition.transitions.filter(t => t.source_node_id === nodeId);
    const nextNodes: WorkflowNode[] = [];

    for (const transition of transitions.filter(t => !t.is_default)) {
      // Evaluate condition
      const shouldTake = await this.evaluateTransitionCondition(context, transition);
      if (shouldTake) {
        const targetNode = context.definition.nodes.find(n => n.id === transition.target_node_id);
        if (targetNode && targetNode.is_active) {
          nextNodes.push(targetNode);
        }
      }
    }

    // If no transitions matched and there's a default, take it
    if (nextNodes.length === 0) {
      const defaultTransition = transitions.find(t => t.is_default);
      if (defaultTransition) {
        const targetNode = context.definition.nodes.find(n => n.id === defaultTransition.target_node_id);
        if (targetNode && targetNode.is_active) {
          nextNodes.push(targetNode);
        }
      }
    }

    return nextNodes;
  }

  private async evaluateTransitionCondition(
    context: ExecutionContext,
    transition: WorkflowTransition,
  ): Promise<boolean> {
    if (!transition.condition || transition.condition_type === 'always') {
      return true;
    }

    try {
      switch (transition.condition_type) {
        case 'expression':
          return Boolean(this.evaluateExpression(transition.condition, context.variables));
        case 'script':
          // Script evaluation (in production, use sandboxed JS engine)
          return this.evaluateScript(transition.condition, context.variables);
        case 'rule':
          // Business rule evaluation
          return this.evaluateRule(transition.condition, context.variables);
        default:
          return true;
      }
    } catch (error) {
      this.logger.warn(`Transition condition evaluation failed: ${error.message}`);
      return false;
    }
  }

  private evaluateExpression(expression: string, variables: Record<string, any>): unknown {
    // Workflow conditions are tenant-authored input. Parse a small expression
    // language instead of evaluating JavaScript in the API process.
    const tokens: string[] = [];
    const tokenPattern = /\s*(===|!==|==|!=|>=|<=|&&|\|\||[()!<>]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\d+(?:\.\d*)?|\.\d+)|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)/gy;
    let offset = 0;
    while (offset < expression.length) {
      tokenPattern.lastIndex = offset;
      const match = tokenPattern.exec(expression);
      if (!match) {
        if (expression.slice(offset).trim() === '') break;
        throw new BadRequestException('Workflow condition contains unsupported syntax');
      }
      tokens.push(match[1]);
      offset = tokenPattern.lastIndex;
    }
    if (tokens.length === 0) throw new BadRequestException('Workflow expression cannot be empty');

    let position = 0;
    const peek = () => tokens[position];
    const consume = () => tokens[position++];
    const resolveValue = (path: string): unknown => {
      const parts = path.split('.');
      let value: any = parts[0] === 'variables' ? variables : variables[parts.shift()!];
      if (parts[0] === 'variables') parts.shift();
      for (const part of parts) {
        if (['__proto__', 'prototype', 'constructor'].includes(part)) return undefined;
        value = value?.[part];
      }
      return value;
    };
    const parsePrimary = (): unknown => {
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
      if (token.startsWith("'")) {
        return token.slice(1, -1).replace(/\\([\\'])/g, '$1').replace(/\\n/g, '\n').replace(/\\r/g, '\r');
      }
      if (token === ')' || ['===', '!==', '==', '!=', '>=', '<=', '&&', '||', '>', '<'].includes(token)) {
        throw new BadRequestException('Workflow expression has an unexpected operator');
      }
      return resolveValue(token);
    };
    const parseUnary = (): unknown => peek() === '!' ? (consume(), !parseUnary()) : parsePrimary();
    const parseComparison = (): unknown => {
      let left = parseUnary();
      const operator = peek();
      if (['===', '!==', '==', '!=', '>', '<', '>=', '<='].includes(operator)) {
        consume();
        const right = parseUnary();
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
      }
      return left;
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
    if (position !== tokens.length) throw new BadRequestException('Workflow expression contains trailing syntax');
    return value;
  }

  private evaluateScript(script: string, variables: Record<string, any>): boolean {
    return Boolean(this.evaluateExpression(script, variables));
  }

  private evaluateRule(ruleId: string, variables: Record<string, any>): boolean {
    return Boolean(variables?.rules?.[ruleId] ?? variables?.[ruleId]);
  }

  private async executeServiceTask(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    const config = node.service_config;
    if (!config?.service_type) throw new BadRequestException('Service tasks require a configured service_type');
    throw new ServiceUnavailableException(`No ${config.service_type} service-task executor is configured`);
  }

  private async executeScript(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    const expression = node.configuration?.expression;
    const resultVariable = node.configuration?.result_variable;
    if (typeof expression !== 'string' || !expression.trim()) {
      throw new BadRequestException('Script nodes require a supported expression and result_variable');
    }
    if (typeof resultVariable !== 'string' || !resultVariable.trim()) {
      throw new BadRequestException('Script nodes require a result_variable');
    }
    context.variables[resultVariable] = this.evaluateExpression(expression, context.variables);
  }

  private async evaluateBusinessRules(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    if (!node.rule_config?.rule_set_id || !node.rule_config.rule_engine) {
      throw new BadRequestException('Business-rule nodes require a rule set and rule engine');
    }
    throw new ServiceUnavailableException(`No ${node.rule_config.rule_engine} business-rule executor is configured`);
  }

  private async evaluateExclusiveGateway(context: ExecutionContext, node: WorkflowNode): Promise<WorkflowNode[]> {
    const transitions = context.definition.transitions.filter(t => t.source_node_id === node.id);

    // Evaluate in priority order
    const sortedTransitions = transitions.filter(t => !t.is_default).sort((a, b) => a.execution_order - b.execution_order);

    for (const transition of sortedTransitions) {
      if (await this.evaluateTransitionCondition(context, transition)) {
        const target = context.definition.nodes.find(candidate => candidate.id === transition.target_node_id);
        return target?.is_active ? [target] : [];
      }
    }

    // Check default
    const defaultTransition = transitions.find(t => t.is_default);
    const defaultTarget = defaultTransition
      ? context.definition.nodes.find(candidate => candidate.id === defaultTransition.target_node_id)
      : undefined;
    return defaultTarget?.is_active ? [defaultTarget] : [];
  }

  private async evaluateParallelGateway(context: ExecutionContext, node: WorkflowNode): Promise<WorkflowNode[]> {
    const transitions = context.definition.transitions.filter(t => t.source_node_id === node.id);
    return transitions
      .map(transition => context.definition.nodes.find(candidate => candidate.id === transition.target_node_id))
      .filter((target): target is WorkflowNode => Boolean(target?.is_active));
  }

  private async evaluateInclusiveGateway(context: ExecutionContext, node: WorkflowNode): Promise<WorkflowNode[]> {
    const transitions = context.definition.transitions.filter(t => t.source_node_id === node.id);
    const targets: WorkflowNode[] = [];

    for (const transition of transitions.filter(t => !t.is_default)) {
      if (await this.evaluateTransitionCondition(context, transition)) {
        const target = context.definition.nodes.find(candidate => candidate.id === transition.target_node_id);
        if (target?.is_active) targets.push(target);
      }
    }

    // Check default if none matched
    if (targets.length === 0) {
      const defaultTransition = transitions.find(t => t.is_default);
      if (defaultTransition) {
        const target = context.definition.nodes.find(candidate => candidate.id === defaultTransition.target_node_id);
        if (target?.is_active) targets.push(target);
      }
    }

    return targets;
  }

  private async startSubProcess(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    if (!node.sub_process_definition_id) throw new BadRequestException('Sub-process nodes require a definition ID');
    this.eventEmitter.emit('workflow.sub_process.requested', {
      organizationId: context.instance.organization_id,
      parentInstanceId: context.instance.id,
      nodeId: node.id,
      definitionId: node.sub_process_definition_id,
      variables: context.variables,
    });
  }

  private async callActivity(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    const activityId = node.configuration?.activity_id || node.configuration?.workflow_id;
    if (!activityId) throw new BadRequestException('Call-activity nodes require an activity_id or workflow_id');
    this.eventEmitter.emit('workflow.call_activity.requested', {
      organizationId: context.instance.organization_id,
      instanceId: context.instance.id,
      nodeId: node.id,
      activityId,
      variables: context.variables,
    });
  }

  private async scheduleTimer(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    if (!node.timer_config?.timer_type) throw new BadRequestException('Timer nodes require timer configuration');
    this.eventEmitter.emit('workflow.timer.requested', {
      organizationId: context.instance.organization_id,
      instanceId: context.instance.id,
      nodeId: node.id,
      timer: node.timer_config,
    });
  }

  private async broadcastSignal(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    this.eventEmitter.emit('workflow.signal', {
      signalName: node.configuration?.signal_name,
      payload: context.variables,
      organizationId: context.instance.organization_id,
    });
  }

  private async sendMessage(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    this.eventEmitter.emit('workflow.message.requested', {
      organizationId: context.instance.organization_id,
      instanceId: context.instance.id,
      nodeId: node.id,
      message: node.configuration?.message,
      variables: context.variables,
    });
  }

  private async triggerEscalation(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    this.eventEmitter.emit('workflow.escalation', {
      instanceId: context.instance.id,
      nodeId: node.id,
      organizationId: context.instance.organization_id,
    });
  }

  private async triggerCompensation(context: ExecutionContext, node: WorkflowNode): Promise<void> {
    this.eventEmitter.emit('workflow.compensation.requested', {
      organizationId: context.instance.organization_id,
      instanceId: context.instance.id,
      nodeId: node.id,
      variables: context.variables,
      executionPath: context.executionPath,
    });
  }

  private async createTask(
    instance: WorkflowInstance,
    node: WorkflowNode,
    action?: string,
  ): Promise<WorkflowTask> {
    const config = node.task_config || ({} as NonNullable<WorkflowNode['task_config']>);

    // Determine assignee
    let assigneeId: string | undefined;
    const candidateUserIds = new Set<string>(config.candidate_users || []);
    const candidateGroups = [...new Set([
      ...(config.candidate_groups || []),
      ...(config.assignee_type === AssignmentType.GROUP ? config.assignee_groups || [] : []),
    ])];

    if (config.assignee_type === AssignmentType.USER && config.assignee_users?.length) {
      assigneeId = config.assignee_users[0];
      for (const userId of config.assignee_users) candidateUserIds.add(userId);
    } else if (config.assignee_type === AssignmentType.EXPRESSION && config.assignee_expression) {
      // Evaluate expression to get assignee
      const resolvedAssignee = this.evaluateExpression(config.assignee_expression, instance.variables);
      if (typeof resolvedAssignee === 'string') assigneeId = resolvedAssignee;
      if (assigneeId) candidateUserIds.add(assigneeId);
    }

    if (config.assignee_type === AssignmentType.ROLE && config.assignee_roles?.length) {
      const roleMembers = await this.userRepo.find({
        where: { organization_id: instance.organization_id, status: 'active', role: In(config.assignee_roles) },
        select: ['id'],
      });
      for (const user of roleMembers) candidateUserIds.add(user.id);
    }
    if (candidateGroups.length) {
      const groupMembers = await this.userRepo.find({
        where: { organization_id: instance.organization_id, status: 'active', team_id: In(candidateGroups) },
        select: ['id'],
      });
      for (const user of groupMembers) candidateUserIds.add(user.id);
    }
    if (assigneeId) candidateUserIds.add(assigneeId);
    if (candidateUserIds.size) {
      const candidates = await this.userRepo.find({
        where: { organization_id: instance.organization_id, status: 'active', id: In([...candidateUserIds]) },
        select: ['id'],
      });
      if (candidates.length !== candidateUserIds.size) {
        throw new BadRequestException('Workflow task candidates must be active members of this organization');
      }
    }
    const candidateUsers = [...candidateUserIds];

    const task = this.taskRepo.create({
      organization_id: instance.organization_id,
      instance_id: instance.id,
      definition_id: instance.definition_id,
      node_id: node.id,
      task_key: `${node.node_key}_${Date.now()}`,
      name: node.name,
      description: node.description,
      status: assigneeId ? TaskStatus.ASSIGNED : TaskStatus.CREATED,
      priority: config.priority || instance.priority || TaskPriority.MEDIUM,
      assignee_type: config.assignee_type || AssignmentType.USER,
      assignee_id: assigneeId,
      candidate_users: candidateUsers,
      candidate_groups: candidateGroups,
      form_data: config.form_fields || {},
      due_date: config.due_date_expression
        ? this.evaluateDueDate(config.due_date_expression, instance.variables)
        : instance.due_date,
      sla_due_date: instance.sla_due_date,
      sla_status: 'on_track',
      metadata: { action },
    });

    const saved = await this.taskRepo.save(task);

    // Add to history
    saved.history = [{
      timestamp: new Date(),
      from_status: TaskStatus.CREATED,
      to_status: saved.status,
      actor_id: 'system',
      actor_name: 'System',
      action: 'created',
      details: { node_id: node.id },
    }];

    await this.taskRepo.save(saved);

    // Send notification
    if (assigneeId) {
      await this.sendTaskNotification(saved, 'assigned');
    } else if (candidateUsers.length > 0) {
      for (const userId of candidateUsers) {
        await this.sendTaskNotification(saved, 'candidate', userId);
      }
    }

    return saved;
  }

  private evaluateDueDate(expression: string, variables: Record<string, any>): Date {
    // Simple due date evaluation - in production use proper expression language
    try {
      const result = this.evaluateExpression(expression, variables);
      if (result instanceof Date) return result;
      if (typeof result === 'number') return new Date(Date.now() + result * 60 * 60 * 1000);
      if (typeof result === 'string') return new Date(result);
    } catch {
      // Ignore
    }
    return new Date(Date.now() + 24 * 60 * 60 * 1000); // Default 24 hours
  }

  private async sendTaskNotification(task: WorkflowTask, type: 'assigned' | 'candidate' | 'reminder' | 'escalated', userId?: string): Promise<void> {
    // In production, integrate with notifications module
    this.eventEmitter.emit('workflow.task.notification', {
      taskId: task.id,
      type,
      userId: userId || task.assignee_id,
      taskName: task.name,
      dueDate: task.due_date,
    });
  }

  private calculateSLADueDate(definition: WorkflowDefinition, priority: TaskPriority): Date {
    const baseHours = definition.sla_config?.default_sla_hours || 24;
    const priorityMultiplier: Record<TaskPriority, number> = {
      [TaskPriority.LOW]: 2,
      [TaskPriority.MEDIUM]: 1,
      [TaskPriority.HIGH]: 0.5,
      [TaskPriority.URGENT]: 0.25,
      [TaskPriority.CRITICAL]: 0.1,
    };
    const hours = baseHours * (priorityMultiplier[priority] || 1);
    return new Date(Date.now() + hours * 60 * 60 * 1000);
  }

  // ============================================================
  // Task Management
  // ============================================================

  async claimTask(organizationId: string, taskId: string, userId: string): Promise<WorkflowTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['instance', 'instance.definition'],
    });
    if (!task) throw new NotFoundException('Task not found');

    if (task.status !== TaskStatus.CREATED && task.status !== TaskStatus.ASSIGNED) {
      throw new BadRequestException(`Cannot claim task in status ${task.status}`);
    }

    if (task.assignee_id && task.assignee_id !== userId) {
      throw new ForbiddenException('Task already assigned to another user');
    }

    if (!task.assignee_id && !(await this.isTaskCandidate(task, userId))) {
      throw new ForbiddenException('User is not a candidate for this task');
    }

    const previousStatus = task.status;
    task.assignee_id = userId;
    task.owner_id = userId;
    task.status = TaskStatus.CLAIMED;
    task.claimed_at = new Date();

    task.history = [
      ...(task.history || []),
      {
        timestamp: new Date(),
        from_status: previousStatus,
        to_status: TaskStatus.CLAIMED,
        actor_id: userId,
        actor_name: 'User',
        action: 'claimed',
        details: {},
      },
    ];

    await this.taskRepo.save(task);

    this.eventEmitter.emit('workflow.task.claimed', { task, userId });
    return task;
  }

  async completeTask(
    organizationId: string,
    taskId: string,
    userId: string,
    action: string,
    formData?: Record<string, any>,
    outputData?: Record<string, any>,
  ): Promise<WorkflowExecutionResult> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['instance', 'instance.definition', 'instance.definition.nodes', 'instance.definition.transitions'],
    });
    if (!task) throw new NotFoundException('Task not found');

    if (![TaskStatus.CREATED, TaskStatus.ASSIGNED, TaskStatus.CLAIMED, TaskStatus.IN_PROGRESS, TaskStatus.WAITING, TaskStatus.ESCALATED].includes(task.status)) {
      throw new BadRequestException(`Cannot complete task in status ${task.status}`);
    }

    if (task.assignee_id && task.assignee_id !== userId) {
      throw new ForbiddenException('Task assigned to another user');
    }
    if (!task.assignee_id && !(await this.isTaskCandidate(task, userId))) {
      throw new ForbiddenException('User is not a candidate for this task');
    }

    // Update task
    const previousStatus = task.status;
    task.status = TaskStatus.COMPLETED;
    task.completed_at = new Date();
    task.completed_by = userId;
    task.completed_action = action;
    if (formData) task.form_data = { ...task.form_data, ...formData };
    if (outputData) task.output_data = outputData;
    task.execution_time_ms = task.started_at
      ? Date.now() - task.started_at.getTime()
      : 0;
    task.wait_time_ms = task.claimed_at
      ? Date.now() - task.claimed_at.getTime()
      : 0;

    task.history = [
      ...(task.history || []),
      {
        timestamp: new Date(),
        from_status: previousStatus,
        to_status: TaskStatus.COMPLETED,
        actor_id: userId,
        actor_name: 'User',
        action: 'completed',
        details: { action, formData },
      },
    ];

    await this.taskRepo.save(task);

    // Execute workflow instance
    return this.executeInstance(organizationId, task.instance_id, {
      completed_node_id: task.node_id,
      action,
      form_data: formData,
      output_data: outputData,
      completed_by: userId,
    });
  }

  async delegateTask(
    organizationId: string,
    taskId: string,
    fromUserId: string,
    toUserId: string,
    reason?: string,
  ): Promise<WorkflowTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['node'],
    });
    if (!task) throw new NotFoundException('Task not found');

    if (![TaskStatus.ASSIGNED, TaskStatus.CLAIMED, TaskStatus.IN_PROGRESS].includes(task.status)) {
      throw new BadRequestException(`Cannot delegate task in status ${task.status}`);
    }

    if (task.assignee_id !== fromUserId && task.owner_id !== fromUserId) {
      throw new ForbiddenException('Only assignee or owner can delegate task');
    }

    const delegate = await this.userRepo.findOne({
      where: { id: toUserId, organization_id: organizationId, status: 'active' },
    });
    if (!delegate) throw new BadRequestException('Delegate must be an active member of this organization');

    if (!task.node?.task_config?.allow_delegation) {
      throw new BadRequestException('Delegation not allowed for this task');
    }

    const delegatedTask = this.taskRepo.create({
      organization_id: organizationId,
      instance_id: task.instance_id,
      definition_id: task.definition_id,
      node_id: task.node_id,
      task_key: `${task.task_key}_delegated`,
      name: task.name,
      description: task.description,
      status: TaskStatus.ASSIGNED,
      priority: task.priority,
      assignee_type: task.assignee_type,
      assignee_id: toUserId,
      owner_id: fromUserId,
      candidate_users: [],
      candidate_groups: [],
      form_data: task.form_data,
      due_date: task.due_date,
      sla_due_date: task.sla_due_date,
      sla_status: task.sla_status,
      delegated_from_id: task.id,
      parent_task_id: task.parent_task_id,
      metadata: { ...task.metadata, delegation_reason: reason },
    });

    const saved = await this.taskRepo.save(delegatedTask);

    // Update original task
    const previousStatus = task.status;
    task.delegated_to_id = saved.id;
    task.status = TaskStatus.DELEGATED;
    task.history = [
      ...(task.history || []),
      {
        timestamp: new Date(),
        from_status: previousStatus,
        to_status: TaskStatus.DELEGATED,
        actor_id: fromUserId,
        actor_name: 'User',
        action: 'delegated',
        details: { delegated_to: toUserId, reason },
      },
    ];

    await this.taskRepo.save(task);

    this.eventEmitter.emit('workflow.task.delegated', { originalTask: task, delegatedTask: saved });
    return saved;
  }

  private async isTaskCandidate(task: WorkflowTask, userId: string): Promise<boolean> {
    if (task.candidate_users?.includes(userId)) return true;
    if (!task.candidate_groups?.length) return false;
    return Boolean(await this.userRepo.findOne({
      where: {
        id: userId,
        organization_id: task.organization_id,
        status: 'active',
        team_id: In(task.candidate_groups),
      },
      select: ['id'],
    }));
  }

  async escalateTask(
    organizationId: string,
    taskId: string,
    escalatedBy: string,
    reason?: string,
  ): Promise<WorkflowTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['instance', 'instance.definition'],
    });
    if (!task) throw new NotFoundException('Task not found');

    const previousStatus = task.status;
    task.escalated = true;
    task.escalated_at = new Date();
    task.escalation_level += 1;
    task.status = TaskStatus.ESCALATED;

    task.history = [
      ...(task.history || []),
      {
        timestamp: new Date(),
        from_status: previousStatus,
        to_status: TaskStatus.ESCALATED,
        actor_id: escalatedBy,
        actor_name: 'User',
        action: 'escalated',
        details: { reason, level: task.escalation_level },
      },
    ];

    await this.taskRepo.save(task);

    // Trigger escalation actions
    await this.executeEscalationActions(task);

    this.eventEmitter.emit('workflow.task.escalated', { task, escalatedBy, reason });
    return task;
  }

  private async executeEscalationActions(task: WorkflowTask): Promise<void> {
    const definition = task.instance.definition;
    const escalationRules = definition.sla_config?.escalation_rules || [];

    for (const rule of escalationRules) {
      if (rule.trigger === 'resolution_time' || rule.trigger === 'completion_time') {
        for (const action of rule.actions) {
          await this.executeEscalationAction(task, action, rule);
        }
      }
    }
  }

  private async executeEscalationAction(
    task: WorkflowTask,
    action: { type: EscalationAction; parameters: Record<string, any> },
    rule: any,
  ): Promise<void> {
    this.eventEmitter.emit('workflow.sla.action.requested', {
      organizationId: task.organization_id,
      instanceId: task.instance_id,
      taskId: task.id,
      action: action.type,
      parameters: action.parameters,
      rule,
    });
  }

  // ============================================================
  // Instance Management
  // ============================================================

  async getInstance(organizationId: string, instanceId: string): Promise<WorkflowInstance> {
    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, organization_id: organizationId },
      relations: ['definition', 'tasks', 'tasks.node'],
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');
    return instance;
  }

  async listInstances(
    organizationId: string,
    filters: {
      definition_id?: string;
      status?: WorkflowInstanceStatus;
      business_key?: string;
      correlation_id?: string;
      started_by?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: WorkflowInstance[]; total: number }> {
    const { definition_id, status, business_key, correlation_id, started_by, date_from, date_to, page = 1, limit = 20 } = filters;
    const qb = this.instanceRepo
      .createQueryBuilder('inst')
      .where('inst.organization_id = :orgId', { orgId: organizationId })
      .andWhere('inst.deleted_at IS NULL');

    if (definition_id) qb.andWhere('inst.definition_id = :definitionId', { definitionId: definition_id });
    if (status) qb.andWhere('inst.status = :status', { status });
    if (business_key) qb.andWhere('inst.business_key = :businessKey', { businessKey: business_key });
    if (correlation_id) qb.andWhere('inst.correlation_id = :correlationId', { correlationId: correlation_id });
    if (started_by) qb.andWhere('inst.started_by = :startedBy', { startedBy: started_by });
    if (date_from) qb.andWhere('inst.created_at >= :dateFrom', { dateFrom: date_from });
    if (date_to) qb.andWhere('inst.created_at <= :dateTo', { dateTo: date_to });

    qb.orderBy('inst.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async suspendInstance(organizationId: string, instanceId: string, suspendedBy: string): Promise<WorkflowInstance> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== WorkflowInstanceStatus.RUNNING && instance.status !== WorkflowInstanceStatus.WAITING) {
      throw new BadRequestException(`Cannot suspend instance in status ${instance.status}`);
    }

    instance.status = WorkflowInstanceStatus.SUSPENDED;
    instance.state = InstanceState.SUSPENDED;
    instance.suspended_at = new Date();
    instance.suspended_by = suspendedBy;
    instance.sla_status = 'paused';

    await this.instanceRepo.save(instance);

    this.eventEmitter.emit('workflow.instance.suspended', { instance, suspendedBy });
    return instance;
  }

  async resumeInstance(organizationId: string, instanceId: string, resumedBy: string): Promise<WorkflowInstance> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status !== WorkflowInstanceStatus.SUSPENDED) {
      throw new BadRequestException(`Instance is not suspended`);
    }

    instance.status = WorkflowInstanceStatus.RUNNING;
    instance.state = InstanceState.EXECUTING;
    instance.suspended_at = null;
    instance.suspended_by = null;
    instance.sla_status = 'on_track';
    instance.last_activity_at = new Date();

    await this.instanceRepo.save(instance);

    this.eventEmitter.emit('workflow.instance.resumed', { instance, resumedBy });
    return instance;
  }

  async cancelInstance(organizationId: string, instanceId: string, cancelledBy: string): Promise<WorkflowInstance> {
    const instance = await this.getInstance(organizationId, instanceId);

    if (instance.status === WorkflowInstanceStatus.COMPLETED ||
        instance.status === WorkflowInstanceStatus.CANCELLED ||
        instance.status === WorkflowInstanceStatus.TERMINATED) {
      throw new BadRequestException(`Cannot cancel instance in status ${instance.status}`);
    }

    instance.status = WorkflowInstanceStatus.CANCELLED;
    instance.state = InstanceState.CANCELLED;
    instance.completed_at = new Date();

    // Cancel pending tasks
    await this.taskRepo
      .createQueryBuilder()
      .update(WorkflowTask)
      .set({ status: TaskStatus.CANCELLED })
      .where('instance_id = :instanceId', { instanceId })
      .andWhere('status IN (:...statuses)', {
        statuses: [TaskStatus.CREATED, TaskStatus.ASSIGNED, TaskStatus.CLAIMED, TaskStatus.IN_PROGRESS, TaskStatus.WAITING],
      })
      .execute();

    await this.instanceRepo.save(instance);

    this.eventEmitter.emit('workflow.instance.cancelled', { instance, cancelledBy });
    return instance;
  }

  async terminateInstance(organizationId: string, instanceId: string, terminatedBy: string): Promise<WorkflowInstance> {
    const instance = await this.getInstance(organizationId, instanceId);

    instance.status = WorkflowInstanceStatus.TERMINATED;
    instance.state = InstanceState.TERMINATED;
    instance.completed_at = new Date();

    await this.instanceRepo.save(instance);

    this.eventEmitter.emit('workflow.instance.terminated', { instance, terminatedBy });
    return instance;
  }

  // ============================================================
  // SLA Monitoring
  // ============================================================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkSLAs(): Promise<void> {
    const now = new Date();

    // Check instance SLAs
    const instances = await this.instanceRepo.find({
      where: {
        status: In([WorkflowInstanceStatus.RUNNING, WorkflowInstanceStatus.WAITING]),
        sla_due_date: LessThanOrEqual(now),
        sla_status: In(['on_track', 'at_risk']),
      },
      take: 1000,
    });

    for (const instance of instances) {
      const overdue = now > instance.sla_due_date!;
      const atRisk = !overdue && (instance.sla_due_date!.getTime() - now.getTime()) < 3600000; // 1 hour

      if (overdue) {
        instance.sla_status = 'breached';
        await this.triggerSLAEscalation(instance);
      } else if (atRisk) {
        instance.sla_status = 'at_risk';
        await this.sendSLAWarning(instance);
      }

      await this.instanceRepo.save(instance);
    }

    // Check task SLAs
    const tasks = await this.taskRepo.find({
      where: {
        status: In([TaskStatus.CREATED, TaskStatus.ASSIGNED, TaskStatus.CLAIMED, TaskStatus.IN_PROGRESS]),
        sla_due_date: LessThanOrEqual(now),
        sla_status: In(['on_track', 'at_risk']),
      },
      take: 1000,
    });

    for (const task of tasks) {
      const overdue = now > task.sla_due_date!;
      const atRisk = !overdue && (task.sla_due_date!.getTime() - now.getTime()) < 3600000;

      if (overdue) {
        task.sla_status = 'breached';
        await this.escalateTask(task.organization_id, task.id, 'system', 'SLA breached');
      } else if (atRisk) {
        task.sla_status = 'at_risk';
        await this.sendTaskSLAWarning(task);
      }

      await this.taskRepo.save(task);
    }
  }

  private async triggerSLAEscalation(instance: WorkflowInstance): Promise<void> {
    const definition = await this.definitionRepo.findOne({ where: { id: instance.definition_id } });
    if (!definition) return;

    const rules = definition.sla_config?.escalation_rules || [];
    for (const rule of rules) {
      if (rule.trigger === 'completion_time') {
        for (const action of rule.actions) {
          // Execute escalation action
        }
      }
    }

    this.eventEmitter.emit('workflow.sla.breached', { instance });
  }

  private async sendSLAWarning(instance: WorkflowInstance): Promise<void> {
    this.eventEmitter.emit('workflow.sla.at_risk', { instance });
  }

  private async sendTaskSLAWarning(task: WorkflowTask): Promise<void> {
    this.eventEmitter.emit('workflow.task.sla.at_risk', { task });
  }

  // ============================================================
  // AI-Powered Features
  // ============================================================

  async predictInstanceOutcome(organizationId: string, instanceId: string): Promise<{
    predicted_duration: number;
    predicted_outcome: 'success' | 'failure' | 'timeout';
    risk_score: number;
    recommended_actions: string[];
  }> {
    const instance = await this.getInstance(organizationId, instanceId);
    const now = Date.now();
    const startedAt = instance.started_at || instance.created_at;
    const elapsed = Math.max(0, now - new Date(startedAt).getTime());
    const completedTaskDurations = (instance.tasks || [])
      .filter((task) => task.status === TaskStatus.COMPLETED && task.started_at && task.completed_at)
      .map((task) => Math.max(0, new Date(task.completed_at).getTime() - new Date(task.started_at).getTime()));
    const averageTaskDuration = completedTaskDurations.length
      ? completedTaskDurations.reduce((sum, duration) => sum + duration, 0) / completedTaskDurations.length
      : elapsed;
    const pendingTasks = (instance.tasks || []).filter((task) => [
      TaskStatus.CREATED,
      TaskStatus.ASSIGNED,
      TaskStatus.CLAIMED,
      TaskStatus.IN_PROGRESS,
      TaskStatus.WAITING,
      TaskStatus.ESCALATED,
    ].includes(task.status)).length;
    const remainingNodes = Math.max((instance.current_node_ids || []).length, pendingTasks);
    const predictedDuration = instance.completed_at
      ? Math.max(0, new Date(instance.completed_at).getTime() - new Date(startedAt).getTime())
      : elapsed + averageTaskDuration * remainingNodes;
    const deadline = instance.sla_due_date || instance.due_date;
    const predictedEnd = instance.completed_at
      ? new Date(instance.completed_at).getTime()
      : now + Math.max(0, predictedDuration - elapsed);
    const predictedOutcome = [WorkflowInstanceStatus.FAILED, WorkflowInstanceStatus.CANCELLED, WorkflowInstanceStatus.TERMINATED].includes(instance.status)
      ? 'failure'
      : deadline && new Date(deadline).getTime() < predictedEnd
        ? 'timeout'
        : 'success';
    const recommendedActions: string[] = [];
    if (predictedOutcome === 'timeout') recommendedActions.push('Review overdue tasks and adjust the SLA or add capacity');
    if (pendingTasks > 0 && !completedTaskDurations.length) recommendedActions.push('Assign task owners to establish execution progress');
    if (instance.retry_count > 0) recommendedActions.push('Review failed steps before retrying the workflow');
    const riskScore = predictedOutcome === 'failure'
      ? 1
      : predictedOutcome === 'timeout'
        ? 0.75
        : instance.sla_status === 'at_risk'
          ? 0.4
          : instance.sla_status === 'breached'
            ? 0.8
            : Math.min(0.35, instance.retry_count * 0.1);
    return {
      predicted_duration: predictedDuration,
      predicted_outcome: predictedOutcome,
      risk_score: riskScore,
      recommended_actions: recommendedActions,
    };
  }

  async suggestTaskAssignee(organizationId: string, taskId: string): Promise<string[]> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
      relations: ['instance', 'instance.definition'],
    });
    if (!task) throw new NotFoundException('Task not found');

    const candidates = [...new Set([task.assignee_id, ...(task.candidate_users || [])].filter(Boolean))];
    if (!candidates.length) return [];
    const activeStatuses = [
      TaskStatus.CREATED,
      TaskStatus.ASSIGNED,
      TaskStatus.CLAIMED,
      TaskStatus.IN_PROGRESS,
      TaskStatus.WAITING,
      TaskStatus.ESCALATED,
    ];
    const workloads = await Promise.all(candidates.map(async (userId) => ({
      userId,
      activeTaskCount: await this.taskRepo.count({
        where: { organization_id: organizationId, assignee_id: userId, status: In(activeStatuses) },
      }),
    })));
    return workloads.sort((left, right) => left.activeTaskCount - right.activeTaskCount || left.userId.localeCompare(right.userId))
      .map((candidate) => candidate.userId);
  }

  async detectAnomalies(organizationId: string, instanceId: string): Promise<{
    anomalies: Array<{ type: string; severity: string; description: string }>;
    anomaly_score: number;
  }> {
    const instance = await this.getInstance(organizationId, instanceId);

    const now = Date.now();
    const anomalies: Array<{ type: string; severity: string; description: string }> = [];
    if (instance.status === WorkflowInstanceStatus.FAILED || (instance.failed_node_ids || []).length > 0) {
      anomalies.push({ type: 'execution_failure', severity: 'high', description: instance.error_message || 'Workflow has failed nodes' });
    }
    if (instance.retry_count > 0) {
      anomalies.push({ type: 'retries', severity: instance.retry_count > 2 ? 'high' : 'medium', description: `Workflow has been retried ${instance.retry_count} time(s)` });
    }
    const deadline = instance.sla_due_date || instance.due_date;
    const deadlineMissed = deadline && new Date(deadline).getTime() < (
      instance.completed_at ? new Date(instance.completed_at).getTime() : now
    );
    if (deadlineMissed && ![WorkflowInstanceStatus.CANCELLED, WorkflowInstanceStatus.TERMINATED].includes(instance.status)) {
      anomalies.push({ type: 'deadline_breach', severity: 'high', description: 'Workflow is past its due date' });
    }
    if (instance.last_activity_at && now - new Date(instance.last_activity_at).getTime() > 24 * 60 * 60 * 1000 &&
        [WorkflowInstanceStatus.RUNNING, WorkflowInstanceStatus.WAITING].includes(instance.status)) {
      anomalies.push({ type: 'stalled_execution', severity: 'medium', description: 'Workflow has had no activity for more than 24 hours' });
    }
    const severityScores = anomalies.map((anomaly) => anomaly.severity === 'high' ? 1 : anomaly.severity === 'medium' ? 0.5 : 0.2);
    return { anomalies, anomaly_score: severityScores.length ? Math.max(...severityScores) : 0 };
  }

  // ============================================================
  // Analytics & Reporting
  // ============================================================

  async getWorkflowAnalytics(organizationId: string, filters: {
    definition_id?: string;
    date_from?: Date;
    date_to?: Date;
  } = {}): Promise<{
    total_instances: number;
    completed_instances: number;
    failed_instances: number;
    avg_duration_ms: number;
    avg_task_duration_ms: number;
    sla_compliance_rate: number;
    by_status: Record<WorkflowInstanceStatus, number>;
    by_category: Record<WorkflowCategory, number>;
    by_definition: Record<string, number>;
    bottleneck_tasks: Array<{ task_key: string; avg_duration_ms: number; count: number }>;
    top_errors: Array<{ error: string; count: number }>;
  }> {
    const { definition_id, date_from, date_to } = filters;
    const qb = this.instanceRepo
      .createQueryBuilder('inst')
      .where('inst.organization_id = :orgId', { orgId: organizationId });

    if (definition_id) qb.andWhere('inst.definition_id = :definitionId', { definitionId: definition_id });
    if (date_from) qb.andWhere('inst.created_at >= :dateFrom', { dateFrom: date_from });
    if (date_to) qb.andWhere('inst.created_at <= :dateTo', { dateTo: date_to });

    const instances = await qb.getMany();

    const analytics = {
      total_instances: instances.length,
      completed_instances: instances.filter(i => i.status === WorkflowInstanceStatus.COMPLETED).length,
      failed_instances: instances.filter(i => i.status === WorkflowInstanceStatus.FAILED).length,
      avg_duration_ms: 0,
      avg_task_duration_ms: 0,
      sla_compliance_rate: 0,
      by_status: {} as Record<WorkflowInstanceStatus, number>,
      by_category: {} as Record<WorkflowCategory, number>,
      by_definition: {} as Record<string, number>,
      bottleneck_tasks: [],
      top_errors: [],
    };

    let totalDuration = 0;
    let completedCount = 0;

    for (const inst of instances) {
      analytics.by_status[inst.status] = (analytics.by_status[inst.status] || 0) + 1;

      if (inst.completed_at && inst.started_at) {
        totalDuration += inst.completed_at.getTime() - inst.started_at.getTime();
        completedCount++;
      }

      if (inst.sla_status === 'on_track' || inst.sla_status === 'paused') {
        analytics.sla_compliance_rate++;
      }
    }

    analytics.avg_duration_ms = completedCount > 0 ? Math.round(totalDuration / completedCount) : 0;
    analytics.sla_compliance_rate = instances.length > 0
      ? Math.round((analytics.sla_compliance_rate / instances.length) * 10000) / 100
      : 0;

    // Task analytics
    const taskQb = this.taskRepo
      .createQueryBuilder('task')
      .where('task.organization_id = :orgId', { orgId: organizationId });

    if (date_from) taskQb.andWhere('task.created_at >= :dateFrom', { dateFrom: date_from });
    if (date_to) taskQb.andWhere('task.created_at <= :dateTo', { dateTo: date_to });

    const tasks = await taskQb.getMany();

    let totalTaskDuration = 0;
    let completedTaskCount = 0;

    for (const task of tasks) {
      if (task.execution_time_ms > 0) {
        totalTaskDuration += task.execution_time_ms;
        completedTaskCount++;
      }
    }

    analytics.avg_task_duration_ms = completedTaskCount > 0
      ? Math.round(totalTaskDuration / completedTaskCount)
      : 0;

    return analytics;
  }
}
