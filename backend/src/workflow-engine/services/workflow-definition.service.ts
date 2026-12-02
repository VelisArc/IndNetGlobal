import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import {
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireString,
} from '../../utils/validation.util';
import {
  CreateWorkflowDefinitionDto,
  StartWorkflowDto,
  UpdateWorkflowDefinitionDto,
  WorkflowActionDto,
  WorkflowDefinitionQueryDto,
} from '../dto';
import {
  WORKFLOW_EXECUTION_STATUSES,
  WORKFLOW_EXECUTION_TRANSITIONS,
  WORKFLOW_STATUS_TRANSITIONS,
  WORKFLOW_STATUSES,
  WORKFLOW_STEP_TYPES,
  WorkflowApproval,
  WorkflowApprovalStatus,
  WorkflowDefinition,
  WorkflowDefinitionStep,
  WorkflowDefinitionStepInput,
  WorkflowExecution,
  WorkflowExecutionStatus,
  WorkflowExecutionStepResult,
  WorkflowStep,
  WorkflowStepRunStatus,
  WorkflowVersion,
} from '../entities';
import { evaluateScript } from '../utils/script-evaluator';
import { assertOutboundUrlAllowed, requestOutboundJson } from '../utils/outbound-http.util';

/** The authenticated principal as seen by the workflow engine. */
export interface WorkflowActor {
  id: string;
  organization_id: string;
  role?: string;
}

const MAX_STEPS_PER_DEFINITION = 50;
const MAX_DEFINITIONS_PER_ORG = 200;
const MAX_EXECUTIONS_PER_ORG = 50_000;
const MAX_APPROVAL_COMMENT_LENGTH = 2000;
const MAX_DELAY_MS = 60_000;
const DEFAULT_DELAY_MS = 1000;

/** Actions that an `action` step may perform. */
const SUPPORTED_ACTIONS = ['set_variables', 'echo'] as const;

interface StepOutcome {
  status: 'completed' | 'waiting' | 'failed';
  result: Record<string, any>;
  error?: string;
  /** Explicit index of the next step (branching). */
  nextIndex?: number;
  /** Variables to merge into the execution context. */
  variables?: Record<string, any>;
}

@Injectable()
export class WorkflowDefinitionService {
  private readonly logger = new Logger(WorkflowDefinitionService.name);

  constructor(
    @InjectRepository(WorkflowDefinition)
    private readonly definitionRepo: Repository<WorkflowDefinition>,
    @InjectRepository(WorkflowExecution)
    private readonly executionRepo: Repository<WorkflowExecution>,
    @InjectRepository(WorkflowStep)
    private readonly stepRepo: Repository<WorkflowStep>,
    @InjectRepository(WorkflowApproval)
    private readonly approvalRepo: Repository<WorkflowApproval>,
    @InjectRepository(WorkflowVersion)
    private readonly versionRepo: Repository<WorkflowVersion>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly http?: HttpService,
  ) {}

  // ---------------------------------------------------------------------------
  // Definitions
  // ---------------------------------------------------------------------------

  async listDefinitions(orgId: string, query: WorkflowDefinitionQueryDto = {}) {
    const window = parsePagination(
      { page: query.page, limit: query.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const qb = this.definitionRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (query.status) {
      requireEnum(query.status, 'status', WORKFLOW_STATUSES);
      qb.andWhere('d.status = :status', { status: query.status });
    }
    if (query.is_default !== undefined && query.is_default !== '') {
      qb.andWhere('d.is_default = :isDefault', {
        isDefault: query.is_default === 'true',
      });
    }
    if (query.q?.trim()) {
      const term = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(d.name) LIKE :term OR LOWER(COALESCE(d.description, \'\')) LIKE :term)',
        { term },
      );
    }

    const sortColumn = ['name', 'status', 'created_at', 'updated_at'].includes(
      query.sort_by ?? '',
    )
      ? (query.sort_by as string)
      : 'created_at';
    const sortOrder = query.sort_order?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    qb.orderBy(`d.${sortColumn}`, sortOrder)
      .skip(window.skip)
      .take(window.take);

    const [items, total] = await qb.getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getDefinition(id: string, orgId: string): Promise<WorkflowDefinition> {
    const definition = await this.definitionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!definition) throw new NotFoundException('Workflow definition not found');
    return definition;
  }

  async createDefinition(
    orgId: string,
    actorId: string,
    dto: CreateWorkflowDefinitionDto,
  ): Promise<WorkflowDefinition> {
    requireFields(dto as Record<string, any>, ['name'], 'workflow definition');

    const name = requireString(dto.name, 'name', {
      required: true,
      min: 2,
      max: 200,
    })!;
    const description = requireString(dto.description, 'description', {
      max: 2000,
    });
    const status = dto.status
      ? requireEnum(dto.status, 'status', WORKFLOW_STATUSES)
      : 'draft';
    const steps = this.normalizeSteps(dto.steps);

    const existing = await this.definitionRepo.count({
      where: { organization_id: orgId },
    });
    if (existing >= MAX_DEFINITIONS_PER_ORG) {
      throw new ConflictException(
        'Maximum number of workflow definitions reached',
      );
    }

    const saved = await this.definitionRepo.manager.transaction(
      async (manager: EntityManager) => {
        if (dto.is_default) {
          await manager
            .getRepository(WorkflowDefinition)
            .update(
              { organization_id: orgId, is_default: true },
              { is_default: false },
            );
        }

        const definition = manager.getRepository(WorkflowDefinition).create({
          organization_id: orgId,
          name,
          description: description ?? null,
          status,
          steps,
          config: dto.config ?? {},
          is_default: dto.is_default ?? false,
          version: 1,
          created_by: actorId,
          updated_by: actorId,
        });
        const persisted = await manager.getRepository(WorkflowDefinition).save(
          definition,
        );

        await this.snapshotDefinition(manager, persisted, actorId, 'Created');
        return persisted;
      },
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'workflow.definition.created',
      resource_type: 'workflow_definition',
      resource_id: saved.id,
      metadata: { name: saved.name, status: saved.status, step_count: saved.steps.length },
    });

    await this.webhooks?.dispatchEvent(orgId, 'workflow.definition.created', {
      definition_id: saved.id,
      name: saved.name,
      status: saved.status,
    });

    return saved;
  }

  async updateDefinition(
    id: string,
    orgId: string,
    actorId: string,
    dto: UpdateWorkflowDefinitionDto,
  ): Promise<WorkflowDefinition> {
    const definition = await this.getDefinition(id, orgId);

    const updates = pickDefined<WorkflowDefinition>(dto as Record<string, any>, [
      'name',
      'description',
      'config',
    ]);

    if (updates.name !== undefined) {
      updates.name = requireString(updates.name, 'name', {
        required: true,
        min: 2,
        max: 200,
      })!;
    }
    if (updates.description !== undefined) {
      updates.description =
        requireString(updates.description, 'description', { max: 2000 }) ?? null;
    }

    if (dto.status && dto.status !== definition.status) {
      const target = requireEnum(dto.status, 'status', WORKFLOW_STATUSES);
      const allowed = WORKFLOW_STATUS_TRANSITIONS[definition.status] ?? [];
      if (!allowed.includes(target)) {
        throw new ConflictException(
          `Cannot transition workflow definition from ${definition.status} to ${target}`,
        );
      }
      definition.status = target;
    }

    if (dto.steps !== undefined) {
      if (definition.status !== 'draft') {
        throw new ConflictException(
          'Steps can only be edited while the workflow definition is a draft',
        );
      }
      definition.steps = this.normalizeSteps(dto.steps);
    }

    if (dto.is_default !== undefined) {
      definition.is_default = dto.is_default;
    }

    Object.assign(definition, updates);
    definition.updated_by = actorId;
    definition.version += 1;

    const saved = await this.definitionRepo.manager.transaction(
      async (manager: EntityManager) => {
        if (dto.is_default) {
          await manager
            .getRepository(WorkflowDefinition)
            .update(
              { organization_id: orgId, is_default: true },
              { is_default: false },
            );
        }
        const persisted = await manager
          .getRepository(WorkflowDefinition)
          .save(definition);
        await this.snapshotDefinition(
          manager,
          persisted,
          actorId,
          'Updated',
        );
        return persisted;
      },
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'workflow.definition.updated',
      resource_type: 'workflow_definition',
      resource_id: saved.id,
      metadata: {
        version: saved.version,
        status: saved.status,
        step_count: saved.steps.length,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'workflow.definition.updated', {
      definition_id: saved.id,
      version: saved.version,
      status: saved.status,
    });

    return saved;
  }

  async deleteDefinition(
    id: string,
    orgId: string,
    actorId: string,
  ): Promise<{ deleted: boolean; id: string }> {
    const definition = await this.getDefinition(id, orgId);

    if (definition.status === 'active') {
      throw new ConflictException(
        'Cannot delete an active workflow definition. Deactivate it first.',
      );
    }

    const activeExecutions = await this.executionRepo.count({
      where: {
        definition_id: id,
        status: In(['pending', 'running', 'waiting']),
      },
    });
    if (activeExecutions > 0) {
      throw new ConflictException(
        'Cannot delete a workflow definition with active executions',
      );
    }

    await this.definitionRepo.manager.transaction(async (manager: EntityManager) => {
      await manager
        .getRepository(WorkflowVersion)
        .delete({ definition_id: id, organization_id: orgId });
      await manager.getRepository(WorkflowDefinition).remove(definition);
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'workflow.definition.deleted',
      resource_type: 'workflow_definition',
      resource_id: id,
      metadata: { name: definition.name },
    });

    await this.webhooks?.dispatchEvent(orgId, 'workflow.definition.deleted', {
      definition_id: id,
    });

    return { deleted: true, id };
  }

  // ---------------------------------------------------------------------------
  // Executions
  // ---------------------------------------------------------------------------

  async startWorkflow(
    orgId: string,
    actorId: string,
    dto: StartWorkflowDto,
  ): Promise<WorkflowExecution> {
    requireFields(dto as Record<string, any>, ['definition_id'], 'workflow execution');
    optionalUuid(dto.definition_id, 'definition_id');

    const definition = await this.getDefinition(dto.definition_id, orgId);
    if (definition.status !== 'active') {
      throw new ConflictException(
        'Workflow definition is not active. Publish it before starting an execution.',
      );
    }

    const count = await this.executionRepo.count({
      where: { organization_id: orgId },
    });
    if (count >= MAX_EXECUTIONS_PER_ORG) {
      throw new ConflictException('Maximum number of workflow executions reached');
    }

    const execution = this.executionRepo.create({
      organization_id: orgId,
      definition_id: definition.id,
      workflow_id: null,
      status: 'pending',
      trigger: 'manual',
      entity_type: dto.entity_type ?? null,
      entity_id: dto.entity_id ?? null,
      input: dto.input ?? {},
      output: {},
      step_results: [],
      current_step_index: 0,
      step_count: definition.steps.length,
      completed_step_count: 0,
      failed_step_count: 0,
      created_by: actorId,
      initiated_by: actorId,
      triggered_by: actorId,
    });
    const saved = await this.executionRepo.save(execution);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'workflow.execution.started',
      resource_type: 'workflow_execution',
      resource_id: saved.id,
      metadata: {
        definition_id: definition.id,
        entity_type: saved.entity_type,
        entity_id: saved.entity_id,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'workflow.execution.started', {
      execution_id: saved.id,
      definition_id: definition.id,
    });

    void this.advanceExecution(saved.id).catch((error) => {
      this.logger.error(
        `Workflow execution ${saved.id} crashed: ${error?.message || error}`,
      );
    });

    return saved;
  }

  async listExecutions(
    orgId: string,
    status?: string,
    page?: unknown,
    limit?: unknown,
  ) {
    const window = parsePagination(
      { page, limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const qb = this.executionRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });

    if (status) {
      requireEnum(status, 'status', WORKFLOW_EXECUTION_STATUSES);
      qb.andWhere('e.status = :status', { status });
    }

    qb.orderBy('e.created_at', 'DESC').skip(window.skip).take(window.take);

    const [items, total] = await qb.getManyAndCount();
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getExecution(id: string, orgId: string): Promise<WorkflowExecution> {
    const execution = await this.executionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!execution) throw new NotFoundException('Workflow execution not found');
    return execution;
  }

  /**
   * Acts on the step an execution currently sits on.
   *
   * Approval steps accept `approve`, `reject` and `delegate`; every other
   * step accepts `complete`, `skip` and `fail`. Using the wrong action for a
   * step kind is rejected with a 409.
   */
  async performAction(
    id: string,
    orgId: string,
    actorId: string,
    dto: WorkflowActionDto,
    actorRole?: string,
  ): Promise<WorkflowExecution> {
    requireFields(dto as Record<string, any>, ['action'], 'workflow action');

    const execution = await this.getExecution(id, orgId);
    if (!['running', 'waiting'].includes(execution.status)) {
      throw new ConflictException(
        `Workflow execution is ${execution.status} and cannot accept actions`,
      );
    }

    const definition = await this.definitionRepo.findOne({
      where: { id: execution.definition_id, organization_id: orgId },
    });
    if (!definition) {
      throw new NotFoundException('Workflow definition not found');
    }

    const steps = definition.steps ?? [];
    const index = execution.current_step_index;
    const step = steps[index];

    if (!step) {
      execution.status = 'completed';
      execution.completed_at = new Date();
      return this.executionRepo.save(execution);
    }

    if (step.type === 'approval') {
      return this.performApprovalAction(
        execution,
        definition,
        step,
        index,
        orgId,
        actorId,
        actorRole,
        dto,
      );
    }

    if (['approve', 'reject', 'delegate'].includes(dto.action)) {
      throw new ConflictException(
        `Action "${dto.action}" is only valid on approval steps`,
      );
    }

    const stepRow = await this.ensureStepRow(execution, step, index, orgId);

    if (dto.action === 'fail') {
      const reason =
        requireString(dto.comments, 'comments', {
          max: MAX_APPROVAL_COMMENT_LENGTH,
        }) ?? 'Step failed by user';
      stepRow.status = 'failed';
      stepRow.error_message = reason;
      stepRow.completed_at = new Date();
      stepRow.output = { ...(stepRow.output ?? {}), ...(dto.output ?? {}) };
      await this.stepRepo.save(stepRow);

      execution.status = 'failed';
      execution.error_message = reason;
      execution.failed_step_count += 1;
      execution.completed_at = new Date();
      const failed = await this.executionRepo.save(execution);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'workflow.execution.failed',
        resource_type: 'workflow_execution',
        resource_id: execution.id,
        metadata: { step_index: index, step_name: step.name, reason },
      });
      await this.webhooks?.dispatchEvent(orgId, 'workflow.execution.failed', {
        execution_id: execution.id,
        step_index: index,
        reason,
      });
      return failed;
    }

    const result = { ...(stepRow.output ?? {}), ...(dto.output ?? {}) };
    stepRow.status = dto.action === 'skip' ? 'skipped' : 'completed';
    stepRow.output = result;
    stepRow.completed_at = new Date();
    await this.stepRepo.save(stepRow);

    await this.recordStepResult(execution, step, index, stepRow.status, result);

    execution.current_step_index = index + 1;
    execution.completed_step_count += 1;
    execution.output = { ...(execution.output ?? {}), ...result };
    if (execution.status === 'waiting') execution.status = 'running';
    await this.executionRepo.save(execution);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: `workflow.execution.${dto.action}`,
      resource_type: 'workflow_execution',
      resource_id: execution.id,
      metadata: { step_index: index, step_name: step.name },
    });

    void this.advanceExecution(execution.id).catch((error) => {
      this.logger.error(
        `Workflow execution ${execution.id} crashed: ${error?.message || error}`,
      );
    });

    return this.getExecution(execution.id, orgId);
  }

  private async performApprovalAction(
    execution: WorkflowExecution,
    definition: WorkflowDefinition,
    step: WorkflowDefinitionStep,
    index: number,
    orgId: string,
    actorId: string,
    actorRole: string | undefined,
    dto: WorkflowActionDto,
  ): Promise<WorkflowExecution> {
    const approval = await this.approvalRepo.findOne({
      where: { execution_id: execution.id, step_index: index },
    });
    if (!approval) {
      throw new ConflictException(
        'This step has no pending approval. The execution is not waiting for a decision.',
      );
    }
    if (approval.status !== 'pending') {
      throw new ConflictException(
        `This approval was already ${approval.status}`,
      );
    }

    this.assertApprover(approval, step, actorId, actorRole);

    const comments = requireString(dto.comments, 'comments', {
      max: MAX_APPROVAL_COMMENT_LENGTH,
    });

    if (dto.action === 'delegate') {
      optionalUuid(dto.delegate_to_user_id, 'delegate_to_user_id');
      if (!dto.delegate_to_user_id) {
        throw new BadRequestException(
          'delegate_to_user_id is required to delegate an approval',
        );
      }
      if (dto.delegate_to_user_id === actorId) {
        throw new BadRequestException('An approval cannot be delegated to yourself');
      }

      approval.status = 'delegated';
      approval.delegated_to_user_id = dto.delegate_to_user_id;
      approval.approver_user_id = dto.delegate_to_user_id;
      approval.comments = comments ?? approval.comments;
      approval.decided_at = new Date();
      approval.decided_by = actorId;
      await this.approvalRepo.save(approval);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'workflow.approval.delegated',
        resource_type: 'workflow_approval',
        resource_id: approval.id,
        metadata: {
          execution_id: execution.id,
          delegated_to: dto.delegate_to_user_id,
        },
      });

      await this.webhooks?.dispatchEvent(orgId, 'workflow.approval.delegated', {
        execution_id: execution.id,
        approval_id: approval.id,
        delegated_to: dto.delegate_to_user_id,
      });

      return execution;
    }

    if (!['approve', 'reject'].includes(dto.action)) {
      throw new ConflictException(
        `Action "${dto.action}" is not valid on an approval step`,
      );
    }

    const status: WorkflowApprovalStatus =
      dto.action === 'approve' ? 'approved' : 'rejected';

    approval.status = status;
    approval.comments = comments ?? null;
    approval.decided_at = new Date();
    approval.decided_by = actorId;
    await this.approvalRepo.save(approval);

    const stepRow = await this.ensureStepRow(execution, step, index, orgId);
    stepRow.status = status === 'approved' ? 'approved' : 'rejected';
    stepRow.approved_at = new Date();
    stepRow.approved_by = actorId;
    stepRow.approval_comment = comments ?? null;
    stepRow.output = { ...(stepRow.output ?? {}), ...(dto.output ?? {}) };
    stepRow.completed_at = new Date();
    await this.stepRepo.save(stepRow);

    await this.recordStepResult(execution, step, index, stepRow.status, {
      action: dto.action,
      comments: comments ?? null,
      decided_by: actorId,
      ...(dto.output ?? {}),
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: `workflow.approval.${status}`,
      resource_type: 'workflow_approval',
      resource_id: approval.id,
      metadata: { execution_id: execution.id, step_index: index, step_name: step.name },
    });

    await this.webhooks?.dispatchEvent(
      orgId,
      status === 'approved'
        ? 'workflow.approval.approved'
        : 'workflow.approval.rejected',
      {
        execution_id: execution.id,
        approval_id: approval.id,
        step_index: index,
      },
    );

    if (status === 'rejected') {
      const nextIndex = this.resolveNextIndex(
        step,
        'next_on_reject',
        index,
        definition.steps ?? [],
      );
      execution.current_step_index = nextIndex;
      if (nextIndex >= definition.steps.length) {
        execution.status = 'failed';
        execution.error_message = `Rejected at step "${step.name}"`;
        execution.failed_step_count += 1;
      } else {
        execution.status = 'running';
      }
      execution.completed_at =
        execution.status === 'failed' ? new Date() : execution.completed_at;
      await this.executionRepo.save(execution);
      if (execution.status === 'running') {
        void this.advanceExecution(execution.id).catch(() => undefined);
      }
      return this.getExecution(execution.id, orgId);
    }

    execution.current_step_index = this.resolveNextIndex(
      step,
      'next_on_approve',
      index,
      definition.steps ?? [],
    );
    execution.completed_step_count += 1;
    execution.output = { ...(execution.output ?? {}), ...(dto.output ?? {}) };
    if (execution.status === 'waiting') execution.status = 'running';
    await this.executionRepo.save(execution);

    void this.advanceExecution(execution.id).catch((error) => {
      this.logger.error(
        `Workflow execution ${execution.id} crashed: ${error?.message || error}`,
      );
    });

    return this.getExecution(execution.id, orgId);
  }

  private assertApprover(
    approval: WorkflowApproval,
    step: WorkflowDefinitionStep,
    actorId: string,
    actorRole?: string,
  ): void {
    const privileged = ['owner', 'super_admin', 'org_admin', 'workspace_owner'];
    if (actorRole && privileged.includes(actorRole)) return;

    if (step.assignee_user_id || approval.approver_user_id) {
      const expected = step.assignee_user_id ?? approval.approver_user_id;
      if (expected === actorId) return;
      throw new ForbiddenException(
        'This approval is assigned to another workspace member',
      );
    }

    const expectedRole = step.assignee_role ?? approval.approver_role;
    if (actorRole && expectedRole && actorRole === expectedRole) return;

    throw new ForbiddenException(
      `This approval requires the role "${expectedRole}"`,
    );
  }

  // ---------------------------------------------------------------------------
  // Approvals & reporting
  // ---------------------------------------------------------------------------

  async getPendingApprovals(
    orgId: string,
    actorId: string,
    actorRole?: string,
  ): Promise<WorkflowApproval[]> {
    const approvals = await this.approvalRepo.find({
      where: { organization_id: orgId, status: 'pending' },
      order: { created_at: 'ASC' },
      take: 200,
    });

    const privileged = ['owner', 'super_admin', 'org_admin', 'workspace_owner'];
    if (actorRole && privileged.includes(actorRole)) return approvals;

    return approvals.filter((approval) => {
      if (approval.approver_user_id === actorId) return true;
      if (approval.delegated_to_user_id === actorId) return true;
      return Boolean(actorRole) && approval.approver_role === actorRole;
    });
  }

  async getSummary(orgId: string) {
    const [definitions, activeDefinitions, executions, running, completed, failed, pendingApprovals] =
      await Promise.all([
        this.definitionRepo.count({ where: { organization_id: orgId } }),
        this.definitionRepo.count({
          where: { organization_id: orgId, status: 'active' },
        }),
        this.executionRepo.count({ where: { organization_id: orgId } }),
        this.executionRepo.count({
          where: { organization_id: orgId, status: In(['running', 'waiting']) },
        }),
        this.executionRepo.count({
          where: { organization_id: orgId, status: 'completed' },
        }),
        this.executionRepo.count({
          where: { organization_id: orgId, status: 'failed' },
        }),
        this.approvalRepo.count({
          where: { organization_id: orgId, status: 'pending' },
        }),
      ]);

    const successRate = executions > 0 ? Math.round((completed / executions) * 100) : 0;

    return {
      definitions,
      active_definitions: activeDefinitions,
      executions,
      running,
      completed,
      failed,
      pending_approvals: pendingApprovals,
      success_rate: successRate,
    };
  }

  /** Ready made definitions that a workspace can install in one click. */
  async listTemplates() {
    return [
      {
        key: 'purchase_order_approval',
        name: 'Purchase Order Approval',
        description: 'Route a purchase order through validation and two approvals',
        steps: [
          {
            id: 'validate_po',
            name: 'Validate purchase order',
            type: 'action' as const,
            config: { action: 'set_variables', variables: { po_validated: true } },
          },
          {
            id: 'manager_approval',
            name: 'Manager approval',
            type: 'approval' as const,
            assignee_role: 'procurement_manager',
            next_on_reject: 'rejected',
          },
          {
            id: 'finance_approval',
            name: 'Finance approval',
            type: 'approval' as const,
            assignee_role: 'finance_viewer',
          },
          {
            id: 'notify_requester',
            name: 'Notify requester',
            type: 'notification' as const,
            config: { message: 'Purchase order approved', recipients: [] },
          },
        ],
      },
      {
        key: 'supplier_onboarding',
        name: 'Supplier Onboarding',
        description: 'Collect documents, run a compliance check and activate a supplier',
        steps: [
          {
            id: 'collect_documents',
            name: 'Collect documents',
            type: 'action' as const,
            config: { action: 'set_variables', variables: { documents_requested: true } },
          },
          {
            id: 'compliance_check',
            name: 'Compliance check',
            type: 'transform' as const,
            config: {
              map: { compliance_status: 'input.compliance_status' },
            },
          },
          {
            id: 'quality_review',
            name: 'Quality review',
            type: 'approval' as const,
            assignee_role: 'approver',
          },
          {
            id: 'activate_supplier',
            name: 'Activate supplier',
            type: 'action' as const,
            config: { action: 'set_variables', variables: { supplier_active: true } },
          },
        ],
      },
      {
        key: 'exception_handling',
        name: 'Exception Handling',
        description: 'Classify an exception, assign an owner and verify the resolution',
        steps: [
          {
            id: 'classify',
            name: 'Classify exception',
            type: 'transform' as const,
            config: { map: { severity: 'input.severity' } },
          },
          {
            id: 'assign_owner',
            name: 'Assign owner',
            type: 'action' as const,
            config: { action: 'set_variables', variables: { owner_assigned: true } },
          },
          {
            id: 'resolve',
            name: 'Resolve exception',
            type: 'action' as const,
            config: { action: 'set_variables', variables: { resolved: true } },
          },
          {
            id: 'verify_resolution',
            name: 'Verify resolution',
            type: 'approval' as const,
            assignee_role: 'approver',
          },
        ],
      },
    ];
  }

  async installTemplate(orgId: string, actorId: string, key: string) {
    const template = (await this.listTemplates()).find((item) => item.key === key);
    if (!template) throw new NotFoundException('Workflow template not found');

    return this.createDefinition(orgId, actorId, {
      name: template.name,
      description: template.description,
      status: 'draft',
      steps: template.steps as any,
    });
  }

  // ---------------------------------------------------------------------------
  // Execution engine
  // ---------------------------------------------------------------------------

  /**
   * Runs the execution from its current step until it completes, fails or
   * waits for a human decision. The method is safe to call repeatedly: it
   * reloads the execution on every step so a concurrent cancel is honoured.
   */
  private async advanceExecution(executionId: string): Promise<void> {
    let execution = await this.executionRepo.findOne({
      where: { id: executionId },
    });
    if (!execution) return;
    if (['completed', 'failed', 'cancelled'].includes(execution.status)) return;

    const definition = await this.definitionRepo.findOne({
      where: { id: execution.definition_id },
    });
    if (!definition) {
      execution.status = 'failed';
      execution.error_message = 'Workflow definition no longer exists';
      execution.completed_at = new Date();
      await this.executionRepo.save(execution);
      return;
    }

    if (execution.status === 'pending') {
      this.assertTransition(execution.status, 'running');
      execution.status = 'running';
      execution.started_at = new Date();
      await this.executionRepo.save(execution);
    }

    const steps = definition.steps ?? [];

    while (execution.current_step_index < steps.length) {
      const current = await this.executionRepo.findOne({
        where: { id: executionId },
      });
      if (!current) return;
      if (['cancelled', 'completed', 'failed'].includes(current.status)) return;
      execution = current;

      const index = execution.current_step_index;
      const step = steps[index];

      const stepRow = await this.ensureStepRow(execution, step, index, execution.organization_id);
      stepRow.status = 'running';
      stepRow.started_at = new Date();
      await this.stepRepo.save(stepRow);

      const scope = this.buildScope(execution, step);
      let outcome: StepOutcome;
      try {
        outcome = await this.executeStep(
          step,
          scope,
          execution,
          index,
          steps,
        );
      } catch (error) {
        outcome = {
          status: 'failed',
          result: {},
          error: error instanceof Error ? error.message : String(error),
        };
      }

      if (outcome.status === 'waiting') {
        stepRow.status = 'waiting_approval';
        stepRow.completed_at = new Date();
        await this.stepRepo.save(stepRow);

        execution.status = 'waiting';
        await this.executionRepo.save(execution);

        await this.auditService.log({
          organization_id: execution.organization_id,
          actor_user_id: execution.created_by ?? undefined,
          action: 'workflow.execution.waiting',
          resource_type: 'workflow_execution',
          resource_id: execution.id,
          metadata: { step_index: index, step_name: step.name },
        });
        return;
      }

      if (outcome.status === 'failed') {
        stepRow.status = 'failed';
        stepRow.error_message = outcome.error ?? 'Step failed';
        stepRow.completed_at = new Date();
        await this.stepRepo.save(stepRow);

        await this.recordStepResult(
          execution,
          step,
          index,
          'failed',
          outcome.result,
          outcome.error,
        );

        execution.status = 'failed';
        execution.error_message = outcome.error ?? 'Step failed';
        execution.failed_step_count += 1;
        execution.completed_at = new Date();
        await this.executionRepo.save(execution);

        await this.auditService.log({
          organization_id: execution.organization_id,
          actor_user_id: execution.created_by ?? undefined,
          action: 'workflow.execution.failed',
          resource_type: 'workflow_execution',
          resource_id: execution.id,
          metadata: {
            step_index: index,
            step_name: step.name,
            error: execution.error_message,
          },
        });

        await this.webhooks?.dispatchEvent(
          execution.organization_id,
          'workflow.execution.failed',
          {
            execution_id: execution.id,
            step_index: index,
            step_name: step.name,
            error: execution.error_message,
          },
        );
        return;
      }

      stepRow.status = 'completed';
      stepRow.output = outcome.result;
      stepRow.completed_at = new Date();
      await this.stepRepo.save(stepRow);

      await this.recordStepResult(
        execution,
        step,
        index,
        'completed',
        outcome.result,
      );

      execution.completed_step_count += 1;
      execution.output = { ...(execution.output ?? {}), ...outcome.result };
      execution.current_step_index =
        outcome.nextIndex !== undefined ? outcome.nextIndex : index + 1;
      await this.executionRepo.save(execution);
    }

    const finished = await this.executionRepo.findOne({
      where: { id: executionId },
    });
    if (!finished || finished.status !== 'running') return;

    finished.status = 'completed';
    finished.completed_at = new Date();
    finished.current_step_index = steps.length;
    if (finished.started_at) {
      finished.duration_ms =
        finished.completed_at.getTime() - finished.started_at.getTime();
    }
    await this.executionRepo.save(finished);

    await this.auditService.log({
      organization_id: finished.organization_id,
      actor_user_id: finished.created_by ?? undefined,
      action: 'workflow.execution.completed',
      resource_type: 'workflow_execution',
      resource_id: finished.id,
      metadata: {
        completed_steps: finished.completed_step_count,
        duration_ms: finished.duration_ms,
      },
    });

    await this.webhooks?.dispatchEvent(
      finished.organization_id,
      'workflow.execution.completed',
      {
        execution_id: finished.id,
        completed_steps: finished.completed_step_count,
        duration_ms: finished.duration_ms,
      },
    );
  }

  private async executeStep(
    step: WorkflowDefinitionStep,
    scope: Record<string, any>,
    execution: WorkflowExecution,
    index: number,
    steps: WorkflowDefinitionStep[],
  ): Promise<StepOutcome> {
    const config = step.config ?? {};

    switch (step.type) {
      case 'action': {
        const action = requireEnum(
          config.action ?? 'set_variables',
          'step config.action',
          SUPPORTED_ACTIONS,
        );
        if (action === 'echo') {
          const message = requireString(config.message, 'step config.message', {
            max: 2000,
          });
          return { status: 'completed', result: { message: message ?? step.name } };
        }
        const variables = config.variables;
        if (
          !variables ||
          typeof variables !== 'object' ||
          Array.isArray(variables)
        ) {
          throw new BadRequestException(
            'step config.variables must be an object for a set_variables action',
          );
        }
        return {
          status: 'completed',
          result: { variables },
          variables: variables as Record<string, any>,
        };
      }

      case 'approval': {
        const existing = await this.approvalRepo.findOne({
          where: { execution_id: execution.id, step_index: index },
        });
        if (!existing) {
          const approval = this.approvalRepo.create({
            organization_id: execution.organization_id,
            execution_id: execution.id,
            step_index: index,
            step_name: step.name,
            approver_role: step.assignee_role ?? 'viewer',
            approver_user_id: step.assignee_user_id ?? null,
            status: 'pending',
          });
          await this.approvalRepo.save(approval);
        }
        return { status: 'waiting', result: { approval: step.name } };
      }

      case 'condition': {
        const matched = this.evaluateCondition(config.condition, scope);
        const nextIndex = this.resolveNextIndex(
          step,
          matched ? 'next_on_condition_true' : 'next_on_condition_false',
          index,
          steps,
        );
        return {
          status: 'completed',
          result: { condition_matched: matched },
          nextIndex,
        };
      }

      case 'delay': {
        const duration = Math.min(
          Math.max(Number(config.duration_ms ?? DEFAULT_DELAY_MS), 0),
          MAX_DELAY_MS,
        );
        await new Promise((resolve) => setTimeout(resolve, duration));
        return { status: 'completed', result: { waited_ms: duration } };
      }

      case 'transform': {
        const map = config.map;
        if (!map || typeof map !== 'object' || Array.isArray(map)) {
          throw new BadRequestException(
            'step config.map must be an object for a transform step',
          );
        }
        const transformed: Record<string, any> = {};
        for (const [target, source] of Object.entries(
          map as Record<string, unknown>,
        )) {
          transformed[target] = this.resolveReference(source, scope);
        }
        return { status: 'completed', result: transformed };
      }

      case 'script': {
        const evaluation = evaluateScript(config.script ?? config, scope);
        return {
          status: 'completed',
          result: {
            script_executed: true,
            result: evaluation.result,
            outputs: evaluation.outputs,
          },
        };
      }

      case 'notification': {
        const message = requireString(config.message, 'step config.message', {
          max: 2000,
        });
        const recipients = Array.isArray(config.recipients)
          ? (config.recipients as unknown[])
              .filter((id): id is string => typeof id === 'string')
              .slice(0, 50)
          : [];
        let notified = 0;
        for (const userId of recipients) {
          try {
            await this.notifications?.createNotification({
              userId: userId,
              type: 'workflow_step',
              title: step.name,
              body: message ?? step.name,
              action_data: {
                execution_id: execution.id,
                step_index: index,
              },
            });
            notified += 1;
          } catch (error) {
            this.logger.warn(
              `Notification for workflow step ${step.name} failed: ${
                error?.message || error
              }`,
            );
          }
        }
        return {
          status: 'completed',
          result: { notified, message: message ?? step.name },
        };
      }

      case 'webhook': {
        if (!this.http) {
          throw new BadRequestException(
            'Outbound HTTP is not available in this deployment',
          );
        }
        const url = requireString(config.url, 'step config.url', {
          required: true,
          max: 1000,
        })!;
        assertOutboundUrlAllowed(url);
        const response = await requestOutboundJson(
          this.http,
          url,
          'POST',
          {
            headers: config.headers ?? {},
            body: {
              step: step.name,
              execution_id: execution.id,
              input: execution.input ?? {},
            },
            timeoutMs: Number(config.timeout_ms ?? 10_000),
          },
        );
        return {
          status: 'completed',
          result: {
            webhook_called: true,
            url,
            status_code: response.status,
            response: response.body,
          },
        };
      }

      default:
        throw new BadRequestException(
          `Unsupported workflow step type "${step.type}"`,
        );
    }
  }

  private evaluateCondition(
    condition: unknown,
    scope: Record<string, any>,
  ): boolean {
    if (!condition || typeof condition !== 'object') return true;
    const rule = condition as Record<string, any>;
    const actual = this.resolveReference(rule.field, scope);
    const expected = rule.value;

    switch (rule.operator) {
      case 'equals':
        return actual === expected;
      case 'not_equals':
        return actual !== expected;
      case 'exists':
        return expected
          ? actual !== undefined && actual !== null
          : actual === undefined || actual === null;
      case 'greater_than':
        return Number(actual) > Number(expected);
      case 'less_than':
        return Number(actual) < Number(expected);
      case 'in':
        return Array.isArray(expected) && expected.includes(actual);
      case 'contains':
        return String(actual ?? '').includes(String(expected ?? ''));
      default:
        return true;
    }
  }

  /** Resolves `a.b.c` style references against the execution scope. */
  private resolveReference(reference: unknown, scope: Record<string, any>): any {
    if (typeof reference !== 'string') return reference;
    const trimmed = reference.trim();
    if (trimmed === '') return undefined;
    if (!trimmed.includes('.') && !trimmed.includes('[')) {
      return scope[trimmed];
    }
    const path = trimmed
      .replace(/\[(\d+)\]/g, '.$1')
      .split('.')
      .filter((part) => part !== '');
    let current: any = scope;
    for (const part of path) {
      if (current === null || current === undefined) return undefined;
      current = current[part];
    }
    return current;
  }

  private buildScope(
    execution: WorkflowExecution,
    step: WorkflowDefinitionStep,
  ): Record<string, any> {
    return {
      ...(execution.input ?? {}),
      ...(execution.output ?? {}),
      input: execution.input ?? {},
      output: execution.output ?? {},
      entity_type: execution.entity_type,
      entity_id: execution.entity_id,
      execution_id: execution.id,
      step: { id: step.id, name: step.name, type: step.type },
    };
  }

  /**
   * Resolves the index of the step a branch points at. Unknown or missing
   * targets fall back to "the next step in the list".
   */
  private resolveNextIndex(
    step: WorkflowDefinitionStep,
    key:
      | 'next_on_approve'
      | 'next_on_reject'
      | 'next_on_condition_true'
      | 'next_on_condition_false',
    currentIndex: number,
    steps: WorkflowDefinitionStep[],
  ): number {
    const target = step[key];
    if (!target) return currentIndex + 1;
    const targetIndex = steps.findIndex((candidate) => candidate.id === target);
    return targetIndex >= 0 ? targetIndex : currentIndex + 1;
  }

  private async ensureStepRow(
    execution: WorkflowExecution,
    step: WorkflowDefinitionStep,
    index: number,
    orgId: string,
  ): Promise<WorkflowStep> {
    const existing = await this.stepRepo.findOne({
      where: { execution_id: execution.id, step_index: index },
    });
    if (existing) return existing;

    const row = this.stepRepo.create({
      organization_id: orgId,
      execution_id: execution.id,
      definition_step_id: step.id,
      step_index: index,
      step_name: step.name,
      step_type: step.type,
      status: 'pending' as WorkflowStepRunStatus,
      config: step.config ?? {},
      input: {},
      output: {},
      retry_count: 0,
      max_retries: 0,
    });
    return this.stepRepo.save(row);
  }

  private async recordStepResult(
    execution: WorkflowExecution,
    step: WorkflowDefinitionStep,
    index: number,
    status: string,
    result: Record<string, any>,
    error?: string,
  ): Promise<void> {
    const entry: WorkflowExecutionStepResult = {
      step_index: index,
      step_id: step.id,
      step_type: step.type,
      step_name: step.name,
      status,
      completed_at: new Date().toISOString(),
      result,
    };
    if (error) entry.result = { ...result, error };

    const results = Array.isArray(execution.step_results)
      ? [...execution.step_results]
      : [];
    results.push(entry);
    execution.step_results = results;
    await this.executionRepo.save(execution);
  }

  private assertTransition(
    from: WorkflowExecutionStatus,
    to: WorkflowExecutionStatus,
  ): void {
    const allowed = WORKFLOW_EXECUTION_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new ConflictException(
        `Cannot transition workflow execution from ${from} to ${to}`,
      );
    }
  }

  /** Validates and normalises the step list of a definition. */
  private normalizeSteps(
    steps: WorkflowDefinitionStepInput[] | undefined,
  ): WorkflowDefinitionStep[] {
    if (!steps) return [];
    if (!Array.isArray(steps)) {
      throw new BadRequestException('steps must be an array');
    }
    if (steps.length > MAX_STEPS_PER_DEFINITION) {
      throw new BadRequestException(
        `A workflow may have at most ${MAX_STEPS_PER_DEFINITION} steps`,
      );
    }

    const normalized: WorkflowDefinitionStep[] = [];
    const ids = new Set<string>();

    steps.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') {
        throw new BadRequestException(`steps[${index}] must be an object`);
      }
      const id = requireString(raw.id, `steps[${index}].id`, {
        required: true,
        max: 100,
      })!;
      if (ids.has(id)) {
        throw new BadRequestException(`Duplicate step id "${id}"`);
      }
      ids.add(id);

      const name = requireString(raw.name, `steps[${index}].name`, {
        required: true,
        max: 200,
      })!;
      const type = requireEnum(
        raw.type,
        `steps[${index}].type`,
        WORKFLOW_STEP_TYPES,
      );
      optionalUuid(raw.assignee_user_id, `steps[${index}].assignee_user_id`);

      normalized.push({
        id,
        name,
        type,
        description: raw.description ?? undefined,
        config: raw.config ?? {},
        next_on_approve: raw.next_on_approve ?? undefined,
        next_on_reject: raw.next_on_reject ?? undefined,
        next_on_condition_true: raw.next_on_condition_true ?? undefined,
        next_on_condition_false: raw.next_on_condition_false ?? undefined,
        assignee_role: raw.assignee_role ?? undefined,
        assignee_user_id: raw.assignee_user_id ?? null,
        due_in_minutes: raw.due_in_minutes ?? undefined,
      });
    });

    for (const step of normalized) {
      const branches = [
        step.next_on_approve,
        step.next_on_reject,
        step.next_on_condition_true,
        step.next_on_condition_false,
      ].filter(Boolean) as string[];
      for (const branch of branches) {
        if (!ids.has(branch)) {
          throw new BadRequestException(
            `Step "${step.id}" points to unknown step "${branch}"`,
          );
        }
      }
    }

    return normalized;
  }

  private async snapshotDefinition(
    manager: EntityManager,
    definition: WorkflowDefinition,
    actorId: string,
    changelog: string,
  ): Promise<void> {
    const version = manager.getRepository(WorkflowVersion).create({
      organization_id: definition.organization_id,
      definition_id: definition.id,
      workflow_id: null,
      version: String(definition.version),
      definition: {
        name: definition.name,
        description: definition.description,
        status: definition.status,
        steps: definition.steps,
        config: definition.config,
      },
      changelog,
      created_by: actorId,
    });
    await manager.getRepository(WorkflowVersion).save(version);
  }
}
