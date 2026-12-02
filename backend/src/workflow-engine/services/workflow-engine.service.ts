import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, LessThan, MoreThan, Repository } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import {
  optionalUuid,
  parseBoundedInt,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireString,
} from '../../utils/validation.util';
import {
  NODE_TYPES,
  NodeExecution,
  NodeType,
  TASK_STATUSES,
  TaskStatus,
  Workflow,
  WorkflowEdge,
  WorkflowExecution,
  WorkflowExecutionStatus,
  WorkflowLifecycleStatus,
  WorkflowNode,
  WorkflowSchedule,
  WorkflowTask,
  WorkflowTaskAttachment,
  WorkflowTaskComment,
  WorkflowTriggerType,
  WorkflowVersion,
  WORKFLOW_LIFECYCLE_STATUSES,
  WORKFLOW_LIFECYCLE_TRANSITIONS,
} from '../entities';
import {
  CreateScheduleDto,
  CreateWorkflowDto,
  TaskAttachmentDto,
  UpdateWorkflowDto,
  WorkflowGraphPayloadDto,
} from '../dto';
import { evaluateScript } from '../utils/script-evaluator';
import { getNextCronRun } from '../utils/cron.util';
import {
  assertOutboundUrlAllowed,
  requestOutboundJson,
} from '../utils/outbound-http.util';

/** The authenticated principal as seen by the workflow engine. */
export interface WorkflowActor {
  id: string;
  organization_id: string;
  role?: string;
}

/** A node of a workflow graph as supplied by the client. */
export interface WorkflowGraphNode {
  id: string;
  type: NodeType;
  name: string;
  config?: Record<string, any>;
  position?: { x: number; y: number };
  inputSchema?: Record<string, any>;
  outputSchema?: Record<string, any>;
}

/** A directed edge of a workflow graph as supplied by the client. */
export interface WorkflowGraphEdge {
  id?: string;
  source: string;
  target: string;
  sourcePort?: string;
  targetPort?: string;
  condition?: Record<string, any>;
}

/** The editable definition of a workflow graph. */
export interface WorkflowGraphDefinition {
  nodes: WorkflowGraphNode[];
  edges: WorkflowGraphEdge[];
  variables?: Record<string, any>;
}

/** Mutable state carried through an execution. */
export interface ExecutionContext {
  workflowId: string;
  executionId: string;
  variables: Record<string, any>;
  inputData: Record<string, any>;
  nodeOutputs: Record<string, any>;
  currentNodeId: string;
  metadata: Record<string, any>;
}

/** A handler registered by another module to serve `task` nodes. */
export type WorkflowActionHandler = (
  input: Record<string, any>,
  context: ExecutionContext,
) => Promise<Record<string, any>> | Record<string, any>;

const MAX_NODES_PER_WORKFLOW = 200;
const MAX_EDGES_PER_WORKFLOW = 500;
const MAX_LOOP_ITERATIONS = 50;
const MAX_DELAY_MS = 30_000;
const MAX_SCRIPT_INPUT_KEYS = 100;

interface CompiledNode {
  id: string;
  name: string;
  type: NodeType;
  config: Record<string, any>;
  inputSchema?: Record<string, any>;
  outputSchema?: Record<string, any>;
}

interface CompiledEdge {
  id: string;
  source: string;
  target: string;
  sourcePort: string;
  targetPort: string;
  condition: Record<string, any> | null;
}

interface CompiledDefinition {
  nodes: CompiledNode[];
  edges: CompiledEdge[];
  executionOrder: string[];
  variables: Record<string, any>;
  timeoutSeconds: number;
  maxRetries: number;
}

@Injectable()
export class WorkflowEngineService implements OnModuleInit {
  private readonly logger = new Logger(WorkflowEngineService.name);
  private readonly runningExecutions = new Set<string>();
  private readonly actionHandlers = new Map<string, WorkflowActionHandler>();

  constructor(
    @InjectRepository(Workflow)
    private readonly workflowRepo: Repository<Workflow>,
    @InjectRepository(WorkflowVersion)
    private readonly versionRepo: Repository<WorkflowVersion>,
    @InjectRepository(WorkflowNode)
    private readonly nodeRepo: Repository<WorkflowNode>,
    @InjectRepository(WorkflowEdge)
    private readonly edgeRepo: Repository<WorkflowEdge>,
    @InjectRepository(WorkflowExecution)
    private readonly executionRepo: Repository<WorkflowExecution>,
    @InjectRepository(NodeExecution)
    private readonly nodeExecutionRepo: Repository<NodeExecution>,
    @InjectRepository(WorkflowTask)
    private readonly taskRepo: Repository<WorkflowTask>,
    @InjectRepository(WorkflowTaskComment)
    private readonly commentRepo: Repository<WorkflowTaskComment>,
    @InjectRepository(WorkflowTaskAttachment)
    private readonly attachmentRepo: Repository<WorkflowTaskAttachment>,
    @InjectRepository(WorkflowSchedule)
    private readonly scheduleRepo: Repository<WorkflowSchedule>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly http?: HttpService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.registerBuiltinActionHandlers();
    await this.recoverStuckExecutions();
  }

  /**
   * Registers a handler that `task` nodes can invoke through
   * `config.taskType`. Other modules may plug their own business actions in
   * without touching the engine.
   */
  registerActionHandler(name: string, handler: WorkflowActionHandler): void {
    if (!name || typeof handler !== 'function') {
      throw new BadRequestException('An action handler needs a name and a function');
    }
    this.actionHandlers.set(name, handler);
  }

  // ---------------------------------------------------------------------------
  // Workflow CRUD
  // ---------------------------------------------------------------------------

  async createWorkflow(
    organizationId: string,
    userId: string,
    data: CreateWorkflowDto,
  ): Promise<Workflow> {
    requireFields(
      data as Record<string, any>,
      ['name', 'definition'],
      'workflow',
    );

    const name = requireString(data.name, 'name', {
      required: true,
      min: 2,
      max: 255,
    })!;
    const description = requireString(data.description, 'description', {
      max: 2000,
    });
    const category = requireString(data.category, 'category', { max: 100 });
    const triggerType = data.triggerType
      ? requireEnum<WorkflowTriggerType>(
          data.triggerType,
          'triggerType',
          ['manual', 'scheduled', 'event', 'webhook', 'api', 'condition'],
        )
      : 'manual';

    const definition = this.normalizeGraph(data.definition);

    const workflow = this.workflowRepo.create({
      organization_id: organizationId,
      name,
      description: description ?? null,
      category: category ?? null,
      trigger_type: triggerType,
      trigger_config: data.triggerConfig ?? null,
      variables: data.variables ?? {},
      definition: definition as unknown as Record<string, any>,
      status: 'draft',
      version: '1.0.0',
      timeout_seconds: Math.min(
        Math.max(Number(data.timeoutSeconds ?? 3600), 60),
        86_400,
      ),
      max_retries: Math.min(Math.max(Number(data.maxRetries ?? 3), 0), 10),
      tags: data.tags ?? null,
      created_by: userId,
      updated_by: userId,
    });

    const saved = await this.workflowRepo.manager.transaction(
      async (manager: EntityManager) => {
        const persisted = await manager.getRepository(Workflow).save(workflow);
        await this.saveGraph(manager, persisted.id, definition);
        return persisted;
      },
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.created',
      resource_type: 'workflow',
      resource_id: saved.id,
      metadata: { name: saved.name, trigger_type: saved.trigger_type },
    });

    await this.dispatch(organizationId, 'workflow.created', {
      workflow_id: saved.id,
      name: saved.name,
    });

    return saved;
  }

  async listWorkflows(
    organizationId: string,
    filters?: {
      status?: string;
      category?: string;
      triggerType?: string;
      page?: unknown;
      limit?: unknown;
    },
  ) {
    const window = parsePagination(
      { page: filters?.page, limit: filters?.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const query = this.workflowRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :organizationId', { organizationId });

    if (filters?.status) {
      requireEnum(filters.status, 'status', WORKFLOW_LIFECYCLE_STATUSES);
      query.andWhere('w.status = :status', { status: filters.status });
    }
    if (filters?.category) {
      query.andWhere('w.category = :category', { category: filters.category });
    }
    if (filters?.triggerType) {
      requireEnum(filters.triggerType, 'triggerType', [
        'manual',
        'scheduled',
        'event',
        'webhook',
        'api',
        'condition',
      ]);
      query.andWhere('w.trigger_type = :triggerType', {
        triggerType: filters.triggerType,
      });
    }

    query.orderBy('w.updated_at', 'DESC').skip(window.skip).take(window.take);

    const [items, total] = await query.getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getWorkflow(workflowId: string, organizationId: string): Promise<Workflow> {
    const workflow = await this.workflowRepo.findOne({
      where: { id: workflowId, organization_id: organizationId },
    });
    if (!workflow) throw new NotFoundException('Workflow not found');
    return workflow;
  }

  async updateWorkflow(
    workflowId: string,
    organizationId: string,
    userId: string,
    data: UpdateWorkflowDto,
  ): Promise<Workflow> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    if (workflow.status !== 'draft') {
      throw new ConflictException(
        'Only draft workflows can be updated. Create a new version instead.',
      );
    }

    const updates = pickDefined<Workflow>(data as Record<string, any>, [
      'name',
      'description',
      'category',
    ]);

    if (updates.name !== undefined) {
      updates.name = requireString(updates.name, 'name', {
        required: true,
        min: 2,
        max: 255,
      })!;
    }
    if (updates.description !== undefined) {
      updates.description =
        requireString(updates.description, 'description', { max: 2000 }) ?? null;
    }
    if (updates.category !== undefined) {
      updates.category =
        requireString(updates.category, 'category', { max: 100 }) ?? null;
    }
    if (data.triggerConfig !== undefined) {
      workflow.trigger_config = data.triggerConfig;
    }
    if (data.variables !== undefined) {
      workflow.variables = data.variables;
    }
    if (data.tags !== undefined) {
      workflow.tags = data.tags;
    }
    if (data.timeoutSeconds !== undefined) {
      workflow.timeout_seconds = Math.min(
        Math.max(Number(data.timeoutSeconds), 60),
        86_400,
      );
    }
    if (data.maxRetries !== undefined) {
      workflow.max_retries = Math.min(
        Math.max(Number(data.maxRetries), 0),
        10,
      );
    }

    Object.assign(workflow, updates);
    workflow.updated_by = userId;
    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.updated',
      resource_type: 'workflow',
      resource_id: workflowId,
      metadata: { name: saved.name },
    });

    await this.dispatch(organizationId, 'workflow.updated', {
      workflow_id: workflowId,
    });

    return saved;
  }

  async updateWorkflowDefinition(
    workflowId: string,
    organizationId: string,
    userId: string,
    payload: WorkflowGraphPayloadDto,
  ): Promise<Workflow> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    if (workflow.status !== 'draft') {
      throw new ConflictException(
        'Only draft workflows can have their definition updated',
      );
    }

    const definition = this.normalizeGraph(payload);

    workflow.definition = definition as unknown as Record<string, any>;
    workflow.compiled_definition = null;
    workflow.updated_by = userId;

    const saved = await this.workflowRepo.manager.transaction(
      async (manager: EntityManager) => {
        await manager.getRepository(WorkflowNode).delete({ workflow_id: workflowId });
        await manager.getRepository(WorkflowEdge).delete({ workflow_id: workflowId });
        await this.saveGraph(manager, workflowId, definition);
        return manager.getRepository(Workflow).save(workflow);
      },
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.definition.updated',
      resource_type: 'workflow',
      resource_id: workflowId,
      metadata: { node_count: definition.nodes.length },
    });

    await this.dispatch(organizationId, 'workflow.definition.updated', {
      workflow_id: workflowId,
      node_count: definition.nodes.length,
    });

    return saved;
  }

  async deleteWorkflow(
    workflowId: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    if (workflow.status === 'active') {
      throw new ConflictException(
        'Cannot delete an active workflow. Deprecate it first.',
      );
    }

    const activeExecutions = await this.executionRepo.count({
      where: {
        workflow_id: workflowId,
        status: In(['pending', 'running', 'waiting']),
      },
    });
    if (activeExecutions > 0) {
      throw new ConflictException(
        'Cannot delete a workflow with active executions',
      );
    }

    await this.workflowRepo.manager.transaction(async (manager: EntityManager) => {
      await manager.getRepository(WorkflowNode).delete({ workflow_id: workflowId });
      await manager.getRepository(WorkflowEdge).delete({ workflow_id: workflowId });
      await manager.getRepository(WorkflowVersion).delete({ workflow_id: workflowId });
      await manager.getRepository(Workflow).remove(workflow);
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.deleted',
      resource_type: 'workflow',
      resource_id: workflowId,
    });

    await this.dispatch(organizationId, 'workflow.deleted', {
      workflow_id: workflowId,
    });
  }

  // ---------------------------------------------------------------------------
  // Publishing & versioning
  // ---------------------------------------------------------------------------

  async publishWorkflow(
    workflowId: string,
    organizationId: string,
    userId: string,
    changelog?: string,
  ): Promise<Workflow> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    this.assertLifecycleTransition(workflow.status, 'active');

    const compiledDefinition = await this.compileWorkflow(workflow);

    workflow.status = 'active';
    workflow.compiled_definition = compiledDefinition;
    workflow.published_at = new Date();
    workflow.updated_by = userId;

    const saved = await this.workflowRepo.manager.transaction(
      async (manager: EntityManager) => {
        const version = manager.getRepository(WorkflowVersion).create({
          organization_id: organizationId,
          workflow_id: workflowId,
          definition_id: null,
          version: workflow.version,
          definition: workflow.definition,
          compiled_definition: compiledDefinition,
          changelog: changelog ?? null,
          created_by: userId,
        });
        await manager.getRepository(WorkflowVersion).save(version);
        return manager.getRepository(Workflow).save(workflow);
      },
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.published',
      resource_type: 'workflow',
      resource_id: workflowId,
      metadata: { version: saved.version },
    });

    await this.dispatch(organizationId, 'workflow.published', {
      workflow_id: workflowId,
      version: saved.version,
    });

    return saved;
  }

  async deprecateWorkflow(
    workflowId: string,
    organizationId: string,
    userId: string,
  ): Promise<Workflow> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    this.assertLifecycleTransition(workflow.status, 'deprecated');

    workflow.status = 'deprecated';
    workflow.updated_by = userId;
    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.deprecated',
      resource_type: 'workflow',
      resource_id: workflowId,
    });

    await this.dispatch(organizationId, 'workflow.deprecated', {
      workflow_id: workflowId,
    });

    return saved;
  }

  async createNewVersion(
    workflowId: string,
    organizationId: string,
    userId: string,
    changelog?: string,
  ): Promise<Workflow> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    if (!['active', 'deprecated'].includes(workflow.status)) {
      throw new ConflictException(
        'A new version can only be created from an active or deprecated workflow',
      );
    }

    const version = this.versionRepo.create({
      organization_id: organizationId,
      workflow_id: workflowId,
      definition_id: null,
      version: workflow.version,
      definition: workflow.definition,
      compiled_definition: workflow.compiled_definition,
      changelog: changelog ?? null,
      created_by: userId,
    });
    await this.versionRepo.save(version);

    const parts = workflow.version.split('.').map((part) => Number(part) || 0);
    parts[2] = (parts[2] ?? 0) + 1;
    workflow.version = parts.join('.');
    workflow.status = 'draft';
    workflow.compiled_definition = null;
    workflow.published_at = null;
    workflow.updated_by = userId;
    const saved = await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.version.created',
      resource_type: 'workflow',
      resource_id: workflowId,
      metadata: { version: saved.version },
    });

    return saved;
  }

  async getWorkflowVersions(
    workflowId: string,
    organizationId: string,
  ): Promise<WorkflowVersion[]> {
    await this.getWorkflow(workflowId, organizationId);
    return this.versionRepo.find({
      where: { workflow_id: workflowId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  // ---------------------------------------------------------------------------
  // Execution
  // ---------------------------------------------------------------------------

  async executeWorkflow(
    workflowId: string,
    organizationId: string,
    inputData: Record<string, any>,
    options?: {
      correlationId?: string;
      triggeredBy?: string;
      triggerPayload?: Record<string, any>;
      initiatedById?: string;
      parentExecutionId?: string;
      trigger?: 'manual' | 'scheduled' | 'event' | 'webhook' | 'api' | 'retry';
    },
  ): Promise<WorkflowExecution> {
    const workflow = await this.getWorkflow(workflowId, organizationId);
    if (workflow.status !== 'active') {
      throw new ConflictException('Only active workflows can be executed');
    }
    if (!workflow.compiled_definition) {
      throw new ConflictException(
        'Workflow has not been compiled. Publish it before executing.',
      );
    }

    if (workflow.enable_concurrency_control) {
      const runningCount = await this.executionRepo.count({
        where: {
          workflow_id: workflowId,
          status: In(['running', 'pending', 'waiting']),
        },
      });
      if (runningCount >= workflow.max_concurrent_executions) {
        throw new ConflictException(
          `Maximum number of concurrent executions (${workflow.max_concurrent_executions}) reached`,
        );
      }
    }

    const execution = this.executionRepo.create({
      organization_id: organizationId,
      definition_id: null,
      workflow_id: workflowId,
      workflow_version: workflow.version,
      status: 'pending',
      trigger: options?.trigger ?? 'manual',
      input: inputData ?? {},
      output: {},
      variables: { ...(workflow.variables ?? {}), ...(inputData ?? {}) },
      context: options?.triggerPayload ?? {},
      correlation_id: options?.correlationId ?? null,
      triggered_by: options?.triggeredBy ?? null,
      initiated_by: options?.initiatedById ?? null,
      parent_execution_id: options?.parentExecutionId ?? null,
      step_count: this.compiledNodeCount(workflow),
      created_by: options?.initiatedById ?? null,
    });
    const saved = await this.executionRepo.save(execution);

    workflow.execution_count += 1;
    workflow.last_executed_at = new Date();
    await this.workflowRepo.save(workflow);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: options?.initiatedById ?? undefined,
      action: 'workflow.execution.started',
      resource_type: 'workflow_execution',
      resource_id: saved.id,
      metadata: {
        workflow_id: workflowId,
        workflow_version: workflow.version,
        correlation_id: options?.correlationId ?? null,
      },
    });

    await this.webhooks?.dispatchEvent(organizationId, 'workflow.execution.started', {
      execution_id: saved.id,
      workflow_id: workflowId,
    });

    void this.runExecution(saved.id).catch((error) => {
      this.logger.error(
        `Execution ${saved.id} crashed: ${error?.message || error}`,
      );
    });

    return saved;
  }

  private compiledNodeCount(workflow: Workflow): number {
    const compiled = workflow.compiled_definition as CompiledDefinition | null;
    return Array.isArray(compiled?.nodes) ? compiled.nodes.length : 0;
  }

  private async runExecution(executionId: string): Promise<void> {
    if (this.runningExecutions.has(executionId)) return;
    this.runningExecutions.add(executionId);

    try {
      const execution = await this.executionRepo.findOne({
        where: { id: executionId },
      });
      if (!execution) return;
      if (['completed', 'failed', 'cancelled'].includes(execution.status)) return;

      const workflow = await this.workflowRepo.findOne({
        where: { id: execution.workflow_id },
      });
      if (!workflow) {
        await this.failExecution(execution, 'Workflow no longer exists');
        return;
      }

      const compiled = workflow.compiled_definition as CompiledDefinition | null;
      if (!compiled || !Array.isArray(compiled.nodes)) {
        await this.failExecution(execution, 'Workflow has not been compiled');
        return;
      }

      if (execution.status === 'pending') {
        execution.status = 'running';
        execution.started_at = new Date();
        await this.executionRepo.save(execution);
      } else if (execution.status === 'waiting') {
        execution.status = 'running';
        await this.executionRepo.save(execution);
      }

      const previousRuns = await this.nodeExecutionRepo.find({
        where: { execution_id: executionId },
      });
      const runByNode = new Map<string, NodeExecution>();
      for (const run of previousRuns) runByNode.set(run.node_id, run);

      const context: ExecutionContext = {
        workflowId: workflow.id,
        executionId: execution.id,
        variables: { ...(execution.variables ?? {}) },
        inputData: execution.input ?? {},
        nodeOutputs: {},
        currentNodeId: '',
        metadata: {},
      };

      const nodeById = new Map(compiled.nodes.map((node) => [node.id, node]));
      const takenEdges = new Set<string>();

      for (const nodeId of compiled.executionOrder) {
        const current = await this.executionRepo.findOne({
          where: { id: executionId },
        });
        if (!current || ['cancelled', 'completed', 'failed'].includes(current.status)) {
          return;
        }

        const node = nodeById.get(nodeId);
        if (!node) continue;

        const previous = runByNode.get(nodeId);
        if (previous?.status === 'completed') {
          context.nodeOutputs[nodeId] = previous.output_data ?? {};
          continue;
        }
        if (previous?.status === 'waiting') {
          execution.status = 'waiting';
          await this.executionRepo.save(execution);
          return;
        }

        const incoming = compiled.edges.filter((edge) => edge.target === nodeId);
        if (incoming.length > 0) {
          const relevant = incoming.filter((edge) => takenEdges.has(edge.id));
          const shouldRun =
            node.type === 'merge'
              ? relevant.length === incoming.length
              : relevant.length > 0;
          if (!shouldRun) {
            const skipped = await this.recordNodeExecution(
              execution,
              node,
              'skipped',
              {},
              { reason: 'incoming branch was not taken' },
            );
            runByNode.set(nodeId, skipped);
            continue;
          }
        }

        context.currentNodeId = nodeId;
        const outcome = await this.executeNode(
          execution,
          workflow,
          compiled,
          context,
          node,
          runByNode,
        );

        if (outcome.status === 'waiting') {
          execution.status = 'waiting';
          await this.executionRepo.save(execution);
          return;
        }
        if (outcome.status === 'failed') {
          await this.failExecution(execution, outcome.error ?? 'Node failed', {
            node_id: nodeId,
            node_name: node.name,
          });
          return;
        }

        context.nodeOutputs[nodeId] = outcome.output;
        if (outcome.variables) {
          Object.assign(context.variables, outcome.variables);
        }

        for (const edge of compiled.edges.filter((candidate) => candidate.source === nodeId)) {
          if (this.edgeConditionPasses(edge, context)) takenEdges.add(edge.id);
        }
      }

      const finished = await this.executionRepo.findOne({
        where: { id: executionId },
      });
      if (!finished || finished.status !== 'running') return;

      finished.status = 'completed';
      finished.completed_at = new Date();
      finished.output = context.nodeOutputs;
      finished.variables = context.variables;
      finished.completed_step_count = Object.keys(context.nodeOutputs).length;
      if (finished.started_at) {
        finished.duration_ms =
          finished.completed_at.getTime() - finished.started_at.getTime();
      }
      await this.executionRepo.save(finished);

      workflow.success_count += 1;
      await this.workflowRepo.save(workflow);

      await this.auditService.log({
        organization_id: finished.organization_id,
        action: 'workflow.execution.completed',
        resource_type: 'workflow_execution',
        resource_id: finished.id,
        metadata: { duration_ms: finished.duration_ms },
      });

      await this.webhooks?.dispatchEvent(
        finished.organization_id,
        'workflow.execution.completed',
        { execution_id: finished.id, workflow_id: finished.workflow_id },
      );
    } catch (error) {
      const execution = await this.executionRepo.findOne({
        where: { id: executionId },
      });
      if (execution) {
        await this.failExecution(
          execution,
          error instanceof Error ? error.message : String(error),
        );
      }
    } finally {
      this.runningExecutions.delete(executionId);
    }
  }

  private async executeNode(
    execution: WorkflowExecution,
    workflow: Workflow,
    compiled: CompiledDefinition,
    context: ExecutionContext,
    node: CompiledNode,
    runByNode: Map<string, NodeExecution>,
  ): Promise<{
    status: 'completed' | 'waiting' | 'failed';
    output: Record<string, any>;
    variables?: Record<string, any>;
    error?: string;
  }> {
    const input = this.prepareNodeInput(node, context);
    const nodeExecution = await this.recordNodeExecution(
      execution,
      node,
      'running',
      input,
    );
    runByNode.set(node.id, nodeExecution);

    try {
      const output = await this.runNode(
        node,
        input,
        context,
        execution,
        workflow,
        compiled,
      );

      nodeExecution.status = 'completed';
      nodeExecution.output_data = output;
      nodeExecution.completed_at = new Date();
      nodeExecution.duration_ms =
        nodeExecution.completed_at.getTime() - (nodeExecution.started_at?.getTime() ?? 0);
      await this.nodeExecutionRepo.save(nodeExecution);

      if (node.config?.outputVariables) {
        for (const [key, value] of Object.entries(
          node.config.outputVariables as Record<string, unknown>,
        )) {
          context.variables[key] = this.interpolate(value, context);
        }
      }

      return { status: 'completed', output };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      nodeExecution.status = 'failed';
      nodeExecution.error_message = message;
      nodeExecution.error_details = { node_id: node.id };
      nodeExecution.completed_at = new Date();
      nodeExecution.duration_ms =
        nodeExecution.completed_at.getTime() - (nodeExecution.started_at?.getTime() ?? 0);
      await this.nodeExecutionRepo.save(nodeExecution);
      return { status: 'failed', output: {}, error: message };
    }
  }

  private async runNode(
    node: CompiledNode,
    input: Record<string, any>,
    context: ExecutionContext,
    execution: WorkflowExecution,
    workflow: Workflow,
    compiled: CompiledDefinition,
  ): Promise<Record<string, any>> {
    const config = node.config ?? {};

    switch (node.type) {
      case 'start':
        return { started: true, at: new Date().toISOString() };

      case 'end':
        return { completed: true, at: new Date().toISOString() };

      case 'task': {
        const taskType = requireString(config.taskType, 'node config.taskType', {
          required: true,
          max: 80,
        })!;
        const handler = this.actionHandlers.get(taskType);
        if (!handler) {
          throw new BadRequestException(
            `No action handler registered for "${taskType}". Registered: ${[
              ...this.actionHandlers.keys(),
            ].sort().join(', ')}`,
          );
        }
        return handler(input, context);
      }

      case 'condition': {
        const matched = this.evaluateCondition(config.condition, context);
        return { condition_result: matched, branch: matched ? 'true' : 'false' };
      }

      case 'parallel':
        return {
          parallel: true,
          branches: compiled.edges
            .filter((edge) => edge.source === node.id)
            .map((edge) => edge.target),
        };

      case 'merge':
        return { merged: true };

      case 'delay': {
        const delay = Math.min(
          Math.max(Number(config.delayMs ?? config.duration_ms ?? 1000), 0),
          MAX_DELAY_MS,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        return { delayed: true, delay_ms: delay };
      }

      case 'human_task': {
        const task = await this.createHumanTask(node, input, execution);
        const nodeExecution = await this.nodeExecutionRepo.findOne({
          where: { execution_id: execution.id, node_id: node.id },
        });
        if (nodeExecution) {
          nodeExecution.status = 'waiting';
          await this.nodeExecutionRepo.save(nodeExecution);
        }
        return { task_created: true, task_id: task.id, status: 'waiting' };
      }

      case 'script': {
        const evaluation = evaluateScript(config.script ?? config, {
          ...context.variables,
          ...context.inputData,
          input: context.inputData,
          output: context.nodeOutputs,
        });
        return {
          script_executed: true,
          result: evaluation.result,
          outputs: evaluation.outputs,
        };
      }

      case 'api_call':
      case 'webhook': {
        if (!this.http) {
          throw new BadRequestException(
            'Outbound HTTP is not available in this deployment',
          );
        }
        const url = requireString(config.url, 'node config.url', {
          required: true,
          max: 1000,
        })!;
        assertOutboundUrlAllowed(url);
        const method = requireEnum(
          (config.method ?? 'POST').toUpperCase(),
          'node config.method',
          ['GET', 'POST', 'PUT', 'PATCH'] as const,
        );
        const response = await requestOutboundJson(this.http, url, method, {
          headers: config.headers ?? {},
          body:
            method === 'GET'
              ? undefined
              : { body: config.body ?? {}, input, ...context.inputData },
          timeoutMs: Number(config.timeoutMs ?? 10_000),
        });
        return {
          called: true,
          url,
          method,
          status_code: response.status,
          response: response.body,
        };
      }

      case 'sub_workflow': {
        const subWorkflowId = requireString(
          config.workflowId,
          'node config.workflowId',
          { required: true, max: 100 },
        )!;
        optionalUuid(subWorkflowId, 'node config.workflowId');
        const subExecution = await this.executeWorkflow(
          subWorkflowId,
          execution.organization_id,
          { ...context.inputData, ...input },
          {
            parentExecutionId: execution.id,
            triggeredBy: 'sub_workflow',
            trigger: 'manual',
          },
        );
        return {
          sub_workflow_executed: true,
          sub_execution_id: subExecution.id,
        };
      }

      case 'loop': {
        const items = this.resolveValue(config.items, context);
        if (!Array.isArray(items)) {
          throw new BadRequestException(
            'node config.items must resolve to an array',
          );
        }
        const results: unknown[] = [];
        const limit = Math.min(items.length, MAX_LOOP_ITERATIONS);
        for (let index = 0; index < limit; index += 1) {
          const scope = {
            ...context.variables,
            ...context.inputData,
            item: items[index],
            index,
          };
          results.push(
            config.expression
              ? this.interpolate(config.expression, {
                  ...context,
                  variables: scope,
                })
              : items[index],
          );
        }
        return {
          loop_iterations: limit,
          truncated: items.length > limit,
          results,
        };
      }

      case 'switch': {
        const value = this.resolveValue(config.value, context);
        const cases = (config.cases ?? {}) as Record<string, unknown>;
        const key = typeof value === 'string' ? value : String(value);
        const matched = Object.prototype.hasOwnProperty.call(cases, key)
          ? cases[key]
          : cases.default ?? null;
        return { switch_value: value, matched_case: matched };
      }

      case 'error_handler':
        return { handled: true, at: new Date().toISOString() };

      default:
        throw new BadRequestException(
          `Unsupported workflow node type "${node.type}"`,
        );
    }
  }

  private async createHumanTask(
    node: CompiledNode,
    input: Record<string, any>,
    execution: WorkflowExecution,
  ): Promise<WorkflowTask> {
    const config = node.config ?? {};
    const assigneeId = config.assigneeId ?? null;
    if (assigneeId) optionalUuid(assigneeId, 'node config.assigneeId');

    const task = this.taskRepo.create({
      organization_id: execution.organization_id,
      execution_id: execution.id,
      node_id: node.id,
      name: node.name,
      description: config.description ?? null,
      status: assigneeId ? 'assigned' : 'pending',
      form_schema: config.formSchema ?? null,
      form_data: input,
      priority: ['low', 'normal', 'high', 'urgent'].includes(config.priority)
        ? config.priority
        : 'normal',
      assignee_id: assigneeId,
      created_by: execution.created_by,
      due_date: config.dueDate ? new Date(config.dueDate) : null,
    });
    const saved = await this.taskRepo.save(task);

    if (assigneeId) {
      try {
        await this.notifications?.createNotification({
          userId: assigneeId,
          type: 'workflow_task_assigned',
          title: `Task assigned: ${saved.name}`,
          body: `A task is waiting for you in workflow execution ${execution.id}`,
          priority: saved.priority,
          action_data: { task_id: saved.id, execution_id: execution.id },
        });
      } catch (error) {
        this.logger.warn(
          `Could not notify assignee ${assigneeId}: ${error?.message || error}`,
        );
      }
    }

    await this.auditService.log({
      organization_id: execution.organization_id,
      action: 'workflow.task.created',
      resource_type: 'workflow_task',
      resource_id: saved.id,
      metadata: { execution_id: execution.id, node_id: node.id },
    });

    return saved;
  }

  private async recordNodeExecution(
    execution: WorkflowExecution,
    node: CompiledNode,
    status: 'running' | 'completed' | 'failed' | 'skipped' | 'waiting',
    input: Record<string, any>,
    errorDetails?: Record<string, any>,
  ): Promise<NodeExecution> {
    const existing = await this.nodeExecutionRepo.findOne({
      where: { execution_id: execution.id, node_id: node.id },
    });
    if (existing) {
      existing.status = status;
      if (status === 'running') existing.started_at = new Date();
      if (errorDetails) existing.error_details = errorDetails;
      return this.nodeExecutionRepo.save(existing);
    }

    const created = this.nodeExecutionRepo.create({
      execution_id: execution.id,
      node_id: node.id,
      node_name: node.name,
      node_type: node.type,
      status,
      input_data: input,
      started_at: status === 'running' ? new Date() : null,
      error_details: errorDetails ?? null,
      retry_count: 0,
    });
    return this.nodeExecutionRepo.save(created);
  }

  private prepareNodeInput(
    node: CompiledNode,
    context: ExecutionContext,
  ): Record<string, any> {
    const input: Record<string, any> = {};
    const mapping = node.config?.inputMapping;
    if (mapping && typeof mapping === 'object' && !Array.isArray(mapping)) {
      const entries = Object.entries(mapping as Record<string, unknown>);
      for (const [key, value] of entries.slice(0, MAX_SCRIPT_INPUT_KEYS)) {
        input[key] = this.interpolate(value, context);
      }
    }
    return input;
  }

  /** Resolves `{{variables.x}}` / `{{nodeOutputs.node.field}}` templates. */
  private interpolate(template: unknown, context: ExecutionContext): any {
    if (typeof template !== 'string') return template;
    return template.replace(
      /\{\{(\w+)\.(\w+(?:\.\w+)*)\}\}/g,
      (match, source: string, path: string) => {
        const root = source === 'variables' ? context.variables : context.nodeOutputs;
        const value = path
          .split('.')
          .reduce<any>(
            (accumulator, key) => (accumulator ? accumulator[key] : undefined),
            root,
          );
        if (value === undefined || value === null) return match;
        return typeof value === 'object' ? JSON.stringify(value) : String(value);
      },
    );
  }

  private resolveValue(value: unknown, context: ExecutionContext): any {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (trimmed.startsWith('{{') && trimmed.endsWith('}}')) {
      const path = trimmed.slice(2, -2).split('.');
      let current: any =
        path[0] === 'variables' ? context.variables : context.nodeOutputs;
      for (const part of path.slice(1)) {
        if (current === null || current === undefined) return undefined;
        current = current[part];
      }
      return current;
    }
    return this.interpolate(value, context);
  }

  private evaluateCondition(
    condition: unknown,
    context: ExecutionContext,
  ): boolean {
    if (!condition || typeof condition !== 'object') return true;
    const rule = condition as Record<string, any>;
    if (rule.expression) {
      try {
        const result = evaluateScript(
          { expression: rule.expression },
          {
            ...context.variables,
            ...context.inputData,
            nodeOutputs: context.nodeOutputs,
          },
        );
        return Boolean(result.result);
      } catch (error) {
        this.logger.warn(
          `Condition evaluation failed: ${error instanceof Error ? error.message : error}`,
        );
        return false;
      }
    }

    const actual = this.resolveValue(rule.field ?? rule.left, context);
    const expected = rule.value ?? rule.right;

    switch (rule.operator) {
      case 'equals':
        return actual === expected;
      case 'not_equals':
        return actual !== expected;
      case 'greater_than':
        return Number(actual) > Number(expected);
      case 'less_than':
        return Number(actual) < Number(expected);
      case 'greater_than_or_equal':
        return Number(actual) >= Number(expected);
      case 'less_than_or_equal':
        return Number(actual) <= Number(expected);
      case 'contains':
        return String(actual ?? '').includes(String(expected ?? ''));
      case 'in':
        return Array.isArray(expected) && expected.includes(actual);
      case 'exists':
        return expected
          ? actual !== undefined && actual !== null
          : actual === undefined || actual === null;
      default:
        return true;
    }
  }

  private edgeConditionPasses(
    edge: CompiledEdge,
    context: ExecutionContext,
  ): boolean {
    if (!edge.condition) return true;
    return this.evaluateCondition(edge.condition, context);
  }

  private async failExecution(
    execution: WorkflowExecution,
    message: string,
    details?: Record<string, any>,
  ): Promise<void> {
    execution.status = 'failed';
    execution.error_message = message;
    execution.error_details = details ?? null;
    execution.completed_at = new Date();
    if (execution.started_at) {
      execution.duration_ms =
        execution.completed_at.getTime() - execution.started_at.getTime();
    }
    await this.executionRepo.save(execution);

    const workflow = await this.workflowRepo.findOne({
      where: { id: execution.workflow_id },
    });
    if (workflow) {
      workflow.failure_count += 1;
      await this.workflowRepo.save(workflow);
    }

    await this.auditService.log({
      organization_id: execution.organization_id,
      action: 'workflow.execution.failed',
      resource_type: 'workflow_execution',
      resource_id: execution.id,
      metadata: { error: message, ...(details ?? {}) },
    });

    await this.webhooks?.dispatchEvent(
      execution.organization_id,
      'workflow.execution.failed',
      { execution_id: execution.id, error: message },
    );
  }

  // ---------------------------------------------------------------------------
  // Tasks
  // ---------------------------------------------------------------------------

  async getTasks(
    organizationId: string,
    userId?: string,
    filters?: { status?: string; assigneeId?: string; executionId?: string },
  ) {
    const query = this.taskRepo
      .createQueryBuilder('task')
      .where('task.organization_id = :organizationId', { organizationId });

    if (userId) query.andWhere('task.assignee_id = :userId', { userId });
    if (filters?.status) {
      requireEnum(filters.status, 'status', TASK_STATUSES);
      query.andWhere('task.status = :status', { status: filters.status });
    }
    if (filters?.assigneeId) {
      optionalUuid(filters.assigneeId, 'assigneeId');
      query.andWhere('task.assignee_id = :assigneeId', {
        assigneeId: filters.assigneeId,
      });
    }
    if (filters?.executionId) {
      query.andWhere('task.execution_id = :executionId', {
        executionId: filters.executionId,
      });
    }

    return query.orderBy('task.created_at', 'DESC').take(100).getMany();
  }

  async getTask(taskId: string, organizationId: string): Promise<WorkflowTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: organizationId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async claimTask(
    taskId: string,
    userId: string,
    organizationId: string,
  ): Promise<WorkflowTask> {
    const task = await this.getTask(taskId, organizationId);

    if (!['pending', 'assigned'].includes(task.status)) {
      throw new ConflictException(
        `Task cannot be claimed from status "${task.status}"`,
      );
    }
    if (task.assignee_id && task.assignee_id !== userId) {
      throw new ForbiddenException('Task is assigned to another workspace member');
    }

    task.status = 'in_progress';
    task.assignee_id = userId;
    task.claimed_at = new Date();
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.task.claimed',
      resource_type: 'workflow_task',
      resource_id: saved.id,
      metadata: { execution_id: saved.execution_id },
    });

    return saved;
  }

  async completeTask(
    taskId: string,
    userId: string,
    organizationId: string,
    resultData: Record<string, any>,
  ): Promise<WorkflowTask> {
    const task = await this.getTask(taskId, organizationId);

    if (!['pending', 'assigned', 'in_progress'].includes(task.status)) {
      throw new ConflictException(
        `Task cannot be completed from status "${task.status}"`,
      );
    }
    if (task.assignee_id && task.assignee_id !== userId) {
      throw new ForbiddenException(
        'Not authorized to complete this task',
      );
    }

    task.status = 'completed';
    task.result_data = resultData ?? {};
    task.assignee_id = task.assignee_id ?? userId;
    task.completed_at = new Date();
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.task.completed',
      resource_type: 'workflow_task',
      resource_id: saved.id,
      metadata: { execution_id: saved.execution_id },
    });

    await this.resumeExecutionAfterTask(saved);

    await this.webhooks?.dispatchEvent(organizationId, 'workflow.task.completed', {
      task_id: saved.id,
      execution_id: saved.execution_id,
    });

    return saved;
  }

  async rejectTask(
    taskId: string,
    userId: string,
    organizationId: string,
    reason: string,
  ): Promise<WorkflowTask> {
    const task = await this.getTask(taskId, organizationId);

    if (!['pending', 'assigned', 'in_progress'].includes(task.status)) {
      throw new ConflictException(
        `Task cannot be rejected from status "${task.status}"`,
      );
    }
    if (task.assignee_id && task.assignee_id !== userId) {
      throw new ForbiddenException('Not authorized to reject this task');
    }

    const rejectionReason = requireString(reason, 'reason', {
      required: true,
      min: 2,
      max: 2000,
    })!;

    task.status = 'rejected';
    task.rejection_reason = rejectionReason;
    task.completed_at = new Date();
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.task.rejected',
      resource_type: 'workflow_task',
      resource_id: saved.id,
      metadata: { execution_id: saved.execution_id, reason: rejectionReason },
    });

    await this.failTaskExecution(saved, rejectionReason);

    return saved;
  }

  async listTaskComments(
    taskId: string,
    organizationId: string,
  ): Promise<WorkflowTaskComment[]> {
    const task = await this.getTask(taskId, organizationId);
    return this.commentRepo.find({
      where: { task_id: task.id },
      order: { created_at: 'ASC' },
      take: 200,
    });
  }

  async addTaskComment(
    taskId: string,
    organizationId: string,
    userId: string,
    content: string,
  ): Promise<WorkflowTaskComment> {
    const task = await this.getTask(taskId, organizationId);
    const text = requireString(content, 'content', {
      required: true,
      min: 1,
      max: 4000,
    })!;

    const comment = this.commentRepo.create({
      task_id: task.id,
      content: text,
      author_id: userId,
    });
    const saved = await this.commentRepo.save(comment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.task.comment_added',
      resource_type: 'workflow_task',
      resource_id: task.id,
      metadata: { comment_id: saved.id },
    });

    return saved;
  }

  async listTaskAttachments(
    taskId: string,
    organizationId: string,
  ): Promise<WorkflowTaskAttachment[]> {
    const task = await this.getTask(taskId, organizationId);
    return this.attachmentRepo.find({
      where: { task_id: task.id },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  async addTaskAttachment(
    taskId: string,
    organizationId: string,
    userId: string,
    data: {
      file_name: string;
      file_url: string;
      mime_type: string;
      file_size: number;
    },
  ): Promise<WorkflowTaskAttachment> {
    const task = await this.getTask(taskId, organizationId);
    requireFields(
      data as Record<string, any>,
      ['file_name', 'file_url', 'mime_type', 'file_size'],
      'attachment',
    );

    const fileName = requireString(data.file_name, 'file_name', {
      required: true,
      max: 255,
    })!;
    const fileUrl = requireString(data.file_url, 'file_url', {
      required: true,
      max: 500,
    })!;
    const mimeType = requireString(data.mime_type, 'mime_type', {
      required: true,
      max: 100,
    })!;
    const fileSize = Number(data.file_size);
    if (!Number.isFinite(fileSize) || fileSize < 0 || fileSize > 100 * 1024 * 1024) {
      throw new BadRequestException(
        'file_size must be a number between 0 and 104857600',
      );
    }

    const attachment = this.attachmentRepo.create({
      task_id: task.id,
      file_name: fileName,
      file_url: fileUrl,
      mime_type: mimeType,
      file_size: Math.trunc(fileSize),
      uploaded_by_id: userId,
    });
    const saved = await this.attachmentRepo.save(attachment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.task.attachment_added',
      resource_type: 'workflow_task',
      resource_id: task.id,
      metadata: { attachment_id: saved.id, file_name: saved.file_name },
    });

    return saved;
  }

  private async resumeExecutionAfterTask(task: WorkflowTask): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: task.execution_id },
    });
    if (!execution || execution.status !== 'waiting') return;

    const nodeExecution = await this.nodeExecutionRepo.findOne({
      where: { execution_id: execution.id, node_id: task.node_id },
    });
    if (nodeExecution) {
      nodeExecution.status = 'completed';
      nodeExecution.output_data = {
        task_id: task.id,
        result: task.result_data ?? {},
      };
      nodeExecution.completed_at = new Date();
      await this.nodeExecutionRepo.save(nodeExecution);
    }

    void this.runExecution(execution.id).catch((error) => {
      this.logger.error(
        `Resumed execution ${execution.id} failed: ${error?.message || error}`,
      );
    });
  }

  private async failTaskExecution(
    task: WorkflowTask,
    reason: string,
  ): Promise<void> {
    const execution = await this.executionRepo.findOne({
      where: { id: task.execution_id },
    });
    if (!execution) return;
    if (!['pending', 'running', 'waiting'].includes(execution.status)) return;

    const nodeExecution = await this.nodeExecutionRepo.findOne({
      where: { execution_id: execution.id, node_id: task.node_id },
    });
    if (nodeExecution) {
      nodeExecution.status = 'failed';
      nodeExecution.error_message = reason;
      nodeExecution.completed_at = new Date();
      await this.nodeExecutionRepo.save(nodeExecution);
    }

    await this.failExecution(execution, reason, { task_id: task.id });
  }

  // ---------------------------------------------------------------------------
  // Executions
  // ---------------------------------------------------------------------------

  async getExecution(
    executionId: string,
    organizationId: string,
  ): Promise<WorkflowExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, organization_id: organizationId },
    });
    if (!execution) throw new NotFoundException('Execution not found');
    return execution;
  }

  async listExecutions(
    organizationId: string,
    filters?: {
      workflowId?: string;
      status?: string;
      correlationId?: string;
      page?: unknown;
      limit?: unknown;
    },
  ) {
    const window = parsePagination(
      { page: filters?.page, limit: filters?.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const query = this.executionRepo
      .createQueryBuilder('exec')
      .where('exec.organization_id = :organizationId', { organizationId });

    if (filters?.workflowId) {
      query.andWhere('exec.workflow_id = :workflowId', {
        workflowId: filters.workflowId,
      });
    }
    if (filters?.status) {
      requireEnum(filters.status, 'status', [
        'pending',
        'running',
        'waiting',
        'completed',
        'failed',
        'cancelled',
      ]);
      query.andWhere('exec.status = :status', { status: filters.status });
    }
    if (filters?.correlationId) {
      query.andWhere('exec.correlation_id = :correlationId', {
        correlationId: filters.correlationId,
      });
    }

    query.orderBy('exec.created_at', 'DESC').skip(window.skip).take(window.take);

    const [items, total] = await query.getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async cancelExecution(
    executionId: string,
    organizationId: string,
    userId: string,
  ): Promise<WorkflowExecution> {
    const execution = await this.getExecution(executionId, organizationId);
    if (!['pending', 'running', 'waiting'].includes(execution.status)) {
      throw new ConflictException(
        `Execution cannot be cancelled from status "${execution.status}"`,
      );
    }

    execution.status = 'cancelled';
    execution.completed_at = new Date();
    execution.error_message = 'Cancelled by user';
    if (execution.started_at) {
      execution.duration_ms =
        execution.completed_at.getTime() - execution.started_at.getTime();
    }
    await this.executionRepo.save(execution);

    await this.nodeExecutionRepo.update(
      { execution_id: executionId, status: In(['pending', 'running']) },
      { status: 'skipped' },
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.execution.cancelled',
      resource_type: 'workflow_execution',
      resource_id: executionId,
    });

    await this.webhooks?.dispatchEvent(
      organizationId,
      'workflow.execution.cancelled',
      { execution_id: executionId },
    );

    return execution;
  }

  async retryExecution(
    executionId: string,
    organizationId: string,
    userId: string,
  ): Promise<WorkflowExecution> {
    const execution = await this.getExecution(executionId, organizationId);
    if (execution.status !== 'failed') {
      throw new ConflictException('Only failed executions can be retried');
    }
    if (!execution.workflow_id) {
      throw new ConflictException('Only graph workflow executions can be retried');
    }

    const retried = await this.executeWorkflow(
      execution.workflow_id,
      organizationId,
      execution.input ?? {},
      {
        correlationId: execution.correlation_id ?? undefined,
        triggeredBy: 'retry',
        initiatedById: userId,
        parentExecutionId: execution.id,
        trigger: 'retry',
      },
    );

    execution.retry_count += 1;
    await this.executionRepo.save(execution);

    return retried;
  }

  // ---------------------------------------------------------------------------
  // Schedules
  // ---------------------------------------------------------------------------

  async createSchedule(
    organizationId: string,
    userId: string,
    data: {
      workflowId: string;
      name: string;
      cronExpression: string;
      triggerConfig?: Record<string, any>;
      inputData?: Record<string, any>;
    },
  ): Promise<WorkflowSchedule> {
    requireFields(
      data as Record<string, any>,
      ['workflowId', 'name', 'cronExpression'],
      'workflow schedule',
    );

    const workflow = await this.getWorkflow(data.workflowId, organizationId);
    if (workflow.trigger_type !== 'scheduled') {
      throw new ConflictException(
        'Only workflows with the "scheduled" trigger type can have a schedule',
      );
    }

    const name = requireString(data.name, 'name', {
      required: true,
      max: 100,
    })!;
    const cronExpression = requireString(data.cronExpression, 'cronExpression', {
      required: true,
      max: 100,
    })!;
    const nextRunAt = getNextCronRun(cronExpression);
    if (!nextRunAt) {
      throw new BadRequestException(
        'The cron expression never fires and cannot be scheduled',
      );
    }

    const schedule = this.scheduleRepo.create({
      organization_id: organizationId,
      workflow_id: workflow.id,
      name,
      cron_expression: cronExpression,
      trigger_config: data.triggerConfig ?? null,
      input_data: data.inputData ?? null,
      is_active: true,
      next_run_at: nextRunAt,
    });
    const saved = await this.scheduleRepo.save(schedule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.schedule.created',
      resource_type: 'workflow_schedule',
      resource_id: saved.id,
      metadata: { workflow_id: workflow.id, cron_expression: cronExpression },
    });

    return saved;
  }

  async getSchedules(
    organizationId: string,
    workflowId?: string,
  ): Promise<WorkflowSchedule[]> {
    const query = this.scheduleRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (workflowId) {
      query.andWhere('s.workflow_id = :workflowId', { workflowId });
    }
    return query.orderBy('s.next_run_at', 'ASC').take(200).getMany();
  }

  async toggleSchedule(
    scheduleId: string,
    organizationId: string,
    userId: string,
    isActive: boolean,
  ): Promise<WorkflowSchedule> {
    const schedule = await this.scheduleRepo.findOne({
      where: { id: scheduleId, organization_id: organizationId },
    });
    if (!schedule) throw new NotFoundException('Schedule not found');

    schedule.is_active = isActive;
    if (isActive) {
      const nextRunAt = getNextCronRun(schedule.cron_expression);
      if (!nextRunAt) {
        throw new BadRequestException(
          'The cron expression never fires and cannot be scheduled',
        );
      }
      schedule.next_run_at = nextRunAt;
    }

    const saved = await this.scheduleRepo.save(schedule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'workflow.schedule.toggled',
      resource_type: 'workflow_schedule',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active },
    });

    return saved;
  }

  /** Cron worker that starts the scheduled executions that are due. */
  @Cron(CronExpression.EVERY_MINUTE)
  async processSchedules(): Promise<void> {
    const now = new Date();
    const schedules = await this.scheduleRepo.find({
      where: { is_active: true, next_run_at: LessThan(now) },
      take: 100,
    });

    for (const schedule of schedules) {
      try {
        const workflow = await this.workflowRepo.findOne({
          where: { id: schedule.workflow_id },
        });
        if (!workflow || workflow.status !== 'active') {
          await this.deactivateSchedule(schedule);
          continue;
        }

        await this.executeWorkflow(
          schedule.workflow_id,
          schedule.organization_id,
          schedule.input_data ?? {},
          {
            triggeredBy: 'schedule',
            trigger: 'scheduled',
            triggerPayload: { schedule_id: schedule.id },
          },
        );

        schedule.last_run_at = now;
        schedule.run_count += 1;
        schedule.next_run_at = getNextCronRun(schedule.cron_expression, now);
        if (!schedule.next_run_at) schedule.is_active = false;
        await this.scheduleRepo.save(schedule);

        await this.auditService.log({
          organization_id: schedule.organization_id,
          action: 'workflow.schedule.executed',
          resource_type: 'workflow_schedule',
          resource_id: schedule.id,
          metadata: { workflow_id: schedule.workflow_id },
        });
      } catch (error) {
        this.logger.error(
          `Scheduled execution for schedule ${schedule.id} failed: ${
            error?.message || error
          }`,
        );
      }
    }
  }

  private async deactivateSchedule(schedule: WorkflowSchedule): Promise<void> {
    schedule.is_active = false;
    await this.scheduleRepo.save(schedule);
  }

  // ---------------------------------------------------------------------------
  // Recovery & analytics
  // ---------------------------------------------------------------------------

  private async recoverStuckExecutions(): Promise<void> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const stuck = await this.executionRepo.find({
      where: {
        status: In(['running', 'waiting']),
        started_at: LessThan(cutoff),
      },
      take: 100,
    });

    for (const execution of stuck) {
      this.logger.warn(`Recovering stuck execution ${execution.id}`);
      await this.failExecution(
        execution,
        'Execution was recovered after exceeding its 24 hour budget',
      );
    }
  }

  async getWorkflowAnalytics(
    workflowId: string,
    organizationId: string,
    days?: unknown,
  ) {
    await this.getWorkflow(workflowId, organizationId);
    const window = parseBoundedInt(days, 30, 1, 365);
    const since = new Date(Date.now() - window * 24 * 60 * 60 * 1000);

    const executions = await this.executionRepo.find({
      where: {
        workflow_id: workflowId,
        organization_id: organizationId,
        created_at: MoreThan(since),
      },
    });

    const total = executions.length;
    const successful = executions.filter(
      (execution) => execution.status === 'completed',
    ).length;
    const timed = executions.filter((execution) => execution.duration_ms);
    const averageDurationMs = timed.length
      ? Math.round(
          timed.reduce(
            (sum, execution) => sum + (execution.duration_ms ?? 0),
            0,
          ) / timed.length,
        )
      : 0;

    const executionsByStatus: Record<string, number> = {};
    const executionsByDay: Record<string, number> = {};
    for (const execution of executions) {
      executionsByStatus[execution.status] =
        (executionsByStatus[execution.status] ?? 0) + 1;
      const day = execution.created_at.toISOString().slice(0, 10);
      executionsByDay[day] = (executionsByDay[day] ?? 0) + 1;
    }

    const nodeExecutions = await this.nodeExecutionRepo
      .createQueryBuilder('ne')
      .innerJoin('ne.execution', 'e')
      .where('e.workflow_id = :workflowId', { workflowId })
      .andWhere('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.created_at > :since', { since })
      .getMany();

    const nodeStats = new Map<
      string,
      { total: number; failed: number; totalDuration: number }
    >();
    for (const nodeExecution of nodeExecutions) {
      const stat = nodeStats.get(nodeExecution.node_id) ?? {
        total: 0,
        failed: 0,
        totalDuration: 0,
      };
      stat.total += 1;
      if (nodeExecution.status === 'failed') stat.failed += 1;
      stat.totalDuration += nodeExecution.duration_ms ?? 0;
      nodeStats.set(nodeExecution.node_id, stat);
    }

    const nodePerformance = Array.from(nodeStats.entries()).map(
      ([nodeId, stat]) => ({
        node_id: nodeId,
        avg_duration_ms: Math.round(stat.totalDuration / stat.total),
        failure_rate: Number((stat.failed / stat.total).toFixed(4)),
      }),
    );

    return {
      total_executions: total,
      success_rate: total > 0 ? Number((successful / total).toFixed(4)) : 0,
      average_duration_ms: averageDurationMs,
      executions_by_status: executionsByStatus,
      executions_by_day: executionsByDay,
      node_performance: nodePerformance,
    };
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private registerBuiltinActionHandlers(): void {
    this.actionHandlers.set('set_variables', (input) => ({
      variables: (input.variables ?? {}) as Record<string, any>,
    }));
    this.actionHandlers.set('echo', (input) => ({
      message:
        typeof input.message === 'string' ? input.message : 'echo action executed',
    }));
    this.actionHandlers.set('data_transform', (input, context) => {
      const map = (input.map ?? input.transform ?? {}) as Record<string, unknown>;
      const transformed: Record<string, any> = {};
      for (const [target, source] of Object.entries(map)) {
        if (typeof source === 'string' && source.startsWith('$')) {
          transformed[target] = context.variables[source.slice(1)];
        } else {
          transformed[target] = source;
        }
      }
      return { transformed: true, values: transformed };
    });
    this.actionHandlers.set('notification', async (input, context) => {
      const recipients = Array.isArray(input.recipients)
        ? (input.recipients as unknown[])
            .filter((id): id is string => typeof id === 'string')
            .slice(0, 50)
        : [];
      let notified = 0;
      for (const userId of recipients) {
        try {
          await this.notifications?.createNotification({
            userId: userId,
            type: 'workflow_notification',
            title: String(input.title ?? 'Workflow notification'),
            body: String(input.message ?? 'A workflow step produced a notification'),
            action_data: { execution_id: context.executionId },
          });
          notified += 1;
        } catch (error) {
          this.logger.warn(
            `Notification to ${userId} failed: ${error?.message || error}`,
          );
        }
      }
      return { notification_sent: true, notified };
    });
  }

  private assertLifecycleTransition(
    from: WorkflowLifecycleStatus,
    to: WorkflowLifecycleStatus,
  ): void {
    const allowed = WORKFLOW_LIFECYCLE_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new ConflictException(
        `Cannot transition workflow from ${from} to ${to}`,
      );
    }
  }

  /**
   * Coerces the client supplied graph into the canonical definition the
   * engine persists and executes.
   *
   * The graph arrives as free-form JSON from a visual editor, so the node
   * and edge shapes are normalised here rather than trusted: ids and names
   * must be strings, the node type must be one the engine can execute, and
   * the ports default to the single implicit port of a node. The result is
   * validated as a whole, so a graph that cannot run is rejected at write
   * time instead of failing halfway through an execution.
   */
  private normalizeGraph(payload: unknown): WorkflowGraphDefinition {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException('definition must be an object');
    }

    const source = payload as Record<string, any>;
    const rawNodes = Array.isArray(source.nodes) ? source.nodes : [];
    const rawEdges = Array.isArray(source.edges) ? source.edges : [];

    const nodes: WorkflowGraphNode[] = rawNodes.map((raw, index) => {
      const node = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;

      const id = typeof node.id === 'string' && node.id.trim() ? node.id.trim() : `node_${index + 1}`;
      const name =
        typeof node.name === 'string' && node.name.trim()
          ? node.name.trim()
          : typeof node.label === 'string' && node.label.trim()
            ? node.label.trim()
            : id;

      const rawType = typeof node.type === 'string' ? node.type.trim().toLowerCase() : '';
      if (!rawType) {
        throw new BadRequestException(`Node "${id}" needs a type`);
      }
      if (!NODE_TYPES.includes(rawType as NodeType)) {
        throw new BadRequestException(`Unsupported node type "${rawType}"`);
      }

      const position =
        node.position && typeof node.position === 'object'
          ? {
              x: Number(node.position.x ?? 0) || 0,
              y: Number(node.position.y ?? 0) || 0,
            }
          : undefined;

      return {
        id,
        type: rawType as NodeType,
        name,
        config: this.normalizeGraphConfig(node.config),
        position,
        inputSchema: this.normalizeGraphSchema(node.inputSchema),
        outputSchema: this.normalizeGraphSchema(node.outputSchema),
      };
    });

    const nodeIds = new Set(nodes.map((node) => node.id));
    const edges: WorkflowGraphEdge[] = rawEdges.map((raw, index) => {
      const edge = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;

      const sourceId = typeof edge.source === 'string' ? edge.source.trim() : '';
      const targetId = typeof edge.target === 'string' ? edge.target.trim() : '';
      if (!sourceId || !targetId) {
        throw new BadRequestException(`Edge ${index + 1} needs a source and a target`);
      }
      if (!nodeIds.has(sourceId) || !nodeIds.has(targetId)) {
        throw new BadRequestException(
          `Edge references a non-existent node: ${sourceId} -> ${targetId}`,
        );
      }

      const condition =
        edge.condition && typeof edge.condition === 'object' && !Array.isArray(edge.condition)
          ? (edge.condition as Record<string, any>)
          : undefined;

      return {
        id: typeof edge.id === 'string' && edge.id.trim() ? edge.id.trim() : undefined,
        source: sourceId,
        target: targetId,
        sourcePort:
          typeof edge.sourcePort === 'string' && edge.sourcePort.trim()
            ? edge.sourcePort.trim()
            : 'default',
        targetPort:
          typeof edge.targetPort === 'string' && edge.targetPort.trim()
            ? edge.targetPort.trim()
            : 'default',
        condition,
      };
    });

    const definition: WorkflowGraphDefinition = {
      nodes,
      edges,
      variables:
        source.variables && typeof source.variables === 'object' && !Array.isArray(source.variables)
          ? (source.variables as Record<string, any>)
          : undefined,
    };

    this.validateGraph(definition);
    return definition;
  }

  /** A node configuration is a flat JSON object; anything else is dropped. */
  private normalizeGraphConfig(config: unknown): Record<string, any> {
    if (!config || typeof config !== 'object' || Array.isArray(config)) return {};
    return config as Record<string, any>;
  }

  /** A JSON schema is a plain object; anything else is dropped. */
  private normalizeGraphSchema(schema: unknown): Record<string, any> | undefined {
    if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return undefined;
    return schema as Record<string, any>;
  }

  /**
   * Publishes a workflow lifecycle event.
   *
   * The event is delivered to the tenant's webhook subscribers and to the
   * in-process automation bus. Delivery is best effort: a failing subscriber
   * must never roll back or fail the business operation that produced the
   * event, so failures are logged and swallowed.
   */
  private async dispatch(
    organizationId: string,
    eventType: string,
    payload: Record<string, any>,
  ): Promise<void> {
    if (!organizationId || !eventType) return;

    try {
      await this.webhooks?.dispatchEvent(organizationId, eventType, payload);
    } catch (error: any) {
      this.logger.warn(
        `Workflow event ${eventType} could not be delivered (${organizationId}): ${error?.message || error}`,
      );
    }
  }

  private validateGraph(definition: WorkflowGraphDefinition): void {
    if (!definition || typeof definition !== 'object') {
      throw new BadRequestException('definition must be an object');
    }
    if (!Array.isArray(definition.nodes) || definition.nodes.length === 0) {
      throw new BadRequestException('Workflow must have at least one node');
    }
    if (definition.nodes.length > MAX_NODES_PER_WORKFLOW) {
      throw new BadRequestException(
        `A workflow may have at most ${MAX_NODES_PER_WORKFLOW} nodes`,
      );
    }
    const edges = Array.isArray(definition.edges) ? definition.edges : [];
    if (edges.length > MAX_EDGES_PER_WORKFLOW) {
      throw new BadRequestException(
        `A workflow may have at most ${MAX_EDGES_PER_WORKFLOW} edges`,
      );
    }

    const startNodes = definition.nodes.filter((node) => node.type === 'start');
    if (startNodes.length !== 1) {
      throw new BadRequestException('Workflow must have exactly one START node');
    }
    if (!definition.nodes.some((node) => node.type === 'end')) {
      throw new BadRequestException('Workflow must have at least one END node');
    }

    const nodeIds = new Set<string>();
    for (const node of definition.nodes) {
      if (!node?.id || typeof node.id !== 'string') {
        throw new BadRequestException('Every node needs an id');
      }
      if (nodeIds.has(node.id)) {
        throw new BadRequestException(`Duplicate node id "${node.id}"`);
      }
      if (!NODE_TYPES.includes(node.type)) {
        throw new BadRequestException(`Unsupported node type "${node.type}"`);
      }
      if (!node.name || typeof node.name !== 'string') {
        throw new BadRequestException(`Node "${node.id}" needs a name`);
      }
      nodeIds.add(node.id);
    }

    for (const edge of edges) {
      if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
        throw new BadRequestException(
          `Edge references a non-existent node: ${edge.source} -> ${edge.target}`,
        );
      }
    }

    if (this.hasCycles(definition.nodes, edges)) {
      throw new BadRequestException('Workflow definition contains cycles');
    }
  }

  private hasCycles(
    nodes: WorkflowGraphNode[],
    edges: WorkflowGraphEdge[],
  ): boolean {
    const graph = new Map<string, string[]>();
    for (const node of nodes) graph.set(node.id, []);
    for (const edge of edges) {
      graph.get(edge.source)?.push(edge.target);
    }

    const visited = new Set<string>();
    const stack = new Set<string>();

    const visit = (nodeId: string): boolean => {
      visited.add(nodeId);
      stack.add(nodeId);
      for (const neighbour of graph.get(nodeId) ?? []) {
        if (!visited.has(neighbour)) {
          if (visit(neighbour)) return true;
        } else if (stack.has(neighbour)) {
          return true;
        }
      }
      stack.delete(nodeId);
      return false;
    };

    for (const node of nodes) {
      if (!visited.has(node.id) && visit(node.id)) return true;
    }
    return false;
  }

  private async saveGraph(
    manager: EntityManager,
    workflowId: string,
    definition: WorkflowGraphDefinition,
  ): Promise<void> {
    const nodeRepository = manager.getRepository(WorkflowNode);
    const edgeRepository = manager.getRepository(WorkflowEdge);

    const nodes = definition.nodes.map((node, index) =>
      nodeRepository.create({
        workflow_id: workflowId,
        node_id: node.id,
        name: node.name,
        type: node.type,
        config: node.config ?? {},
        ui_position: node.position ?? null,
        input_schema: node.inputSchema ?? null,
        output_schema: node.outputSchema ?? null,
        order_index: index,
      }),
    );
    const savedNodes = await nodeRepository.save(nodes);

    const nodeMap = new Map(savedNodes.map((node) => [node.node_id, node.id]));
    const edges = definition.edges.map((edge) =>
      edgeRepository.create({
        workflow_id: workflowId,
        source_node_id: nodeMap.get(edge.source)!,
        source_port: edge.sourcePort ?? 'default',
        target_node_id: nodeMap.get(edge.target)!,
        target_port: edge.targetPort ?? 'default',
        condition: edge.condition ?? null,
      }),
    );
    if (edges.length) await edgeRepository.save(edges);
  }

  private async compileWorkflow(
    workflow: Workflow,
  ): Promise<Record<string, any>> {
    const nodes = await this.nodeRepo.find({
      where: { workflow_id: workflow.id },
      order: { order_index: 'ASC' },
    });
    const edges = await this.edgeRepo.find({
      where: { workflow_id: workflow.id },
    });

    const nodeIdByKey = new Map(nodes.map((node) => [node.id, node.node_id]));
    const compiledNodes: CompiledNode[] = nodes.map((node) => ({
      id: node.node_id,
      name: node.name,
      type: node.type,
      config: node.config ?? {},
      inputSchema: node.input_schema ?? undefined,
      outputSchema: node.output_schema ?? undefined,
    }));

    const compiledEdges: CompiledEdge[] = edges.map((edge) => ({
      id: edge.id,
      source: nodeIdByKey.get(edge.source_node_id) ?? '',
      target: nodeIdByKey.get(edge.target_node_id) ?? '',
      sourcePort: edge.source_port,
      targetPort: edge.target_port,
      condition: edge.condition,
    }));

    const executionOrder = this.topologicalOrder(compiledNodes, compiledEdges);

    return {
      nodes: compiledNodes,
      edges: compiledEdges,
      executionOrder,
      variables: workflow.variables ?? {},
      timeoutSeconds: workflow.timeout_seconds,
      maxRetries: workflow.max_retries,
    };
  }

  private topologicalOrder(
    nodes: CompiledNode[],
    edges: CompiledEdge[],
  ): string[] {
    const graph = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    for (const node of nodes) {
      graph.set(node.id, []);
      inDegree.set(node.id, 0);
    }
    for (const edge of edges) {
      graph.get(edge.source)?.push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    }

    const queue = [...inDegree.entries()]
      .filter(([, degree]) => degree === 0)
      .map(([nodeId]) => nodeId)
      .sort();

    const ordered: string[] = [];
    while (queue.length) {
      const nodeId = queue.shift()!;
      ordered.push(nodeId);
      for (const neighbour of graph.get(nodeId) ?? []) {
        const degree = (inDegree.get(neighbour) ?? 0) - 1;
        inDegree.set(neighbour, degree);
        if (degree === 0) queue.push(neighbour);
      }
    }

    if (ordered.length !== nodes.length) {
      throw new BadRequestException(
        'Workflow graph contains a cycle and cannot be compiled',
      );
    }

    // The start node always runs first, the end node always last.
    const start = nodes.find((node) => node.type === 'start');
    const end = nodes.find((node) => node.type === 'end');
    const withoutStart = ordered.filter((id) => id !== start?.id);
    const withoutEnd = withoutStart.filter((id) => id !== end?.id);
    return start ? [start.id, ...withoutEnd, ...(end ? [end.id] : [])] : ordered;
  }
}
