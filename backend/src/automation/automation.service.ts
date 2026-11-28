import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AutomationEntity, AutomationStatus, AutomationCategory } from './entities/automation.entity';
import { AutomationStepEntity, AutomationStepType } from './entities/automation-step.entity';
import { AutomationTriggerEntity, TriggerType, EventType } from './entities/automation-trigger.entity';
import { AutomationVariableEntity, VariableType, VariableScope } from './entities/automation-variable.entity';
import { AutomationExecutionEntity, ExecutionStatus, ExecutionTrigger } from './entities/automation-execution.entity';
import { AutomationLogEntity, LogLevel, LogCategory } from './entities/automation-log.entity';
import { AutomationTemplateEntity, TemplateCategory } from './entities/automation-template.entity';
import { AutomationWebhookEntity, WebhookEvent, WebhookStatus } from './entities/automation-webhook.entity';
import { WorkflowEngineService } from './services/workflow-engine.service';
import { TriggerService } from './services/trigger.service';
import { ActionService } from './services/action.service';
import { ConditionService } from './services/condition.service';
import { VariableService } from './services/variable.service';
import { AutomationSchedulerService } from './services/automation-scheduler.service';
import { AutomationExecutionService } from './services/automation-execution.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

interface CreateAutomationDto {
  organization_id: string;
  name: string;
  description?: string;
  category?: AutomationCategory;
  trigger_type?: string;
  trigger_config?: Record<string, any>;
  settings?: Record<string, any>;
  steps?: CreateStepDto[];
  variables?: CreateVariableDto[];
  triggers?: CreateTriggerDto[];
}

interface CreateStepDto {
  name: string;
  description?: string;
  step_type: AutomationStepType;
  config: Record<string, any>;
  input_mapping?: Record<string, any>;
  output_mapping?: Record<string, any>;
  conditions?: Record<string, any>;
  retry_policy?: Record<string, any>;
  timeout_seconds?: number;
  continue_on_failure?: boolean;
  is_parallel?: boolean;
  parallel_group_id?: string;
}

interface CreateVariableDto {
  name: string;
  description?: string;
  variable_type?: VariableType;
  scope?: VariableScope;
  default_value?: any;
  is_secret?: boolean;
  is_required?: boolean;
  validation?: Record<string, any>;
}

interface CreateTriggerDto {
  trigger_type: TriggerType;
  event_type?: EventType;
  event_filters?: Record<string, any>;
  schedule_cron?: string;
  schedule_timezone?: string;
  webhook_path?: string;
  webhook_config?: Record<string, any>;
  condition?: Record<string, any>;
}

interface UpdateAutomationDto {
  name?: string;
  description?: string;
  category?: AutomationCategory;
  trigger_type?: string;
  trigger_config?: Record<string, any>;
  settings?: Record<string, any>;
  status?: AutomationStatus;
}

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(
    @InjectRepository(AutomationEntity)
    private readonly automationRepo: Repository<AutomationEntity>,
    @InjectRepository(AutomationStepEntity)
    private readonly stepRepo: Repository<AutomationStepEntity>,
    @InjectRepository(AutomationTriggerEntity)
    private readonly triggerRepo: Repository<AutomationTriggerEntity>,
    @InjectRepository(AutomationVariableEntity)
    private readonly variableRepo: Repository<AutomationVariableEntity>,
    @InjectRepository(AutomationExecutionEntity)
    private readonly executionRepo: Repository<AutomationExecutionEntity>,
    @InjectRepository(AutomationLogEntity)
    private readonly logRepo: Repository<AutomationLogEntity>,
    @InjectRepository(AutomationTemplateEntity)
    private readonly templateRepo: Repository<AutomationTemplateEntity>,
    @InjectRepository(AutomationWebhookEntity)
    private readonly webhookRepo: Repository<AutomationWebhookEntity>,
    @Inject(forwardRef(() => WorkflowEngineService))
    private readonly workflowEngine: WorkflowEngineService,
    private readonly triggerService: TriggerService,
    private readonly actionService: ActionService,
    private readonly conditionService: ConditionService,
    private readonly variableService: VariableService,
    @Inject(forwardRef(() => AutomationSchedulerService))
    private readonly scheduler: AutomationSchedulerService,
    @Inject(forwardRef(() => AutomationExecutionService))
    private readonly executionService: AutomationExecutionService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  async createAutomation(dto: CreateAutomationDto, actorId?: string): Promise<AutomationEntity> {
    const automation = this.automationRepo.create({
      ...dto,
      category: dto.category || AutomationCategory.CUSTOM,
      status: AutomationStatus.DRAFT,
      trigger_type: dto.trigger_type || 'manual',
      trigger_config: dto.trigger_config || {},
      settings: dto.settings || {},
      version: 1,
    });

    const saved = await this.automationRepo.save(automation);

    // Create steps
    if (dto.steps?.length) {
      const steps = dto.steps.map((step, index) =>
        this.stepRepo.create({
          automation_id: saved.id,
          order_index: index,
          ...step,
        }),
      );
      await this.stepRepo.save(steps);
    }

    // Create variables
    if (dto.variables?.length) {
      const variables = dto.variables.map((v) =>
        this.variableRepo.create({
          automation_id: saved.id,
          ...v,
          variable_type: v.variable_type || VariableType.STRING,
          scope: v.scope || VariableScope.AUTOMATION,
        }),
      );
      await this.variableRepo.save(variables);
    }

    // Create triggers
    if (dto.triggers?.length) {
      const triggers = dto.triggers.map((t) =>
        this.triggerRepo.create({
          automation_id: saved.id,
          ...t,
          trigger_type: t.trigger_type,
          is_active: true,
        }),
      );
      await this.triggerRepo.save(triggers);
    }

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: actorId,
      action: 'automation.create',
      resource_type: 'automation',
      resource_id: saved.id,
      metadata: { name: saved.name, category: saved.category },
    });

    return this.getAutomation(dto.organization_id, saved.id);
  }

  async getAutomation(organizationId: string, id: string): Promise<AutomationEntity> {
    const automation = await this.automationRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['steps', 'triggers', 'variables'],
    });
    if (!automation) throw new NotFoundException('Automation not found');
    return automation;
  }

  async listAutomations(
    organizationId: string,
    filters?: {
      status?: AutomationStatus;
      category?: AutomationCategory;
      search?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: AutomationEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category;
    if (filters?.search) {
      where.name = In([filters.search]); // Simplified - would use ILIKE
    }

    const [items, total] = await this.automationRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['steps', 'triggers'],
    });

    return { items, total };
  }

  async updateAutomation(
    organizationId: string,
    id: string,
    dto: UpdateAutomationDto,
    actorId?: string,
  ): Promise<AutomationEntity> {
    const automation = await this.getAutomation(organizationId, id);

    const allowedFields: Array<keyof AutomationEntity> = [
      'name',
      'description',
      'category',
      'trigger_type',
      'trigger_config',
      'settings',
      'status',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (automation as any)[key] = dto[key];
    }

    automation.version += 1;
    automation.updated_at = new Date();

    const saved = await this.automationRepo.save(automation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'automation.update',
      resource_type: 'automation',
      resource_id: id,
      metadata: { ...dto },
    });

    // Re-register triggers if status changed to active
    if (dto.status === AutomationStatus.ACTIVE) {
      await this.registerTriggers(saved);
    } else if (dto.status === AutomationStatus.PAUSED) {
      await this.unregisterTriggers(saved);
    }

    return saved;
  }

  async deleteAutomation(organizationId: string, id: string, actorId?: string): Promise<void> {
    const automation = await this.getAutomation(organizationId, id);

    // Unregister triggers
    await this.unregisterTriggers(automation);

    // Cancel any running executions
    await this.executionRepo.update(
      { automation_id: id, status: In([ExecutionStatus.PENDING, ExecutionStatus.RUNNING]) },
      { status: ExecutionStatus.CANCELLED },
    );

    await this.automationRepo.remove(automation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'automation.delete',
      resource_type: 'automation',
      resource_id: id,
    });
  }

  async deployAutomation(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<AutomationEntity> {
    return this.updateAutomation(organizationId, id, { status: AutomationStatus.ACTIVE }, actorId);
  }

  async pauseAutomation(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<AutomationEntity> {
    return this.updateAutomation(organizationId, id, { status: AutomationStatus.PAUSED }, actorId);
  }

  async executeAutomation(
    organizationId: string,
    id: string,
    input?: Record<string, any>,
    triggeredBy?: string,
    triggerSource: ExecutionTrigger = ExecutionTrigger.MANUAL,
    triggerData?: Record<string, any>,
  ): Promise<AutomationExecutionEntity> {
    const automation = await this.getAutomation(organizationId, id);

    if (automation.status !== AutomationStatus.ACTIVE) {
      throw new BadRequestException('Automation is not active');
    }

    return this.executionService.execute(automation, input, triggeredBy, triggerSource, triggerData);
  }

  async getExecution(
    organizationId: string,
    automationId: string,
    executionId: string,
  ): Promise<AutomationExecutionEntity> {
    const execution = await this.executionRepo.findOne({
      where: { id: executionId, automation_id: automationId },
      relations: ['automation'],
    });
    if (!execution) throw new NotFoundException('Execution not found');
    return execution;
  }

  async listExecutions(
    organizationId: string,
    automationId: string,
    filters?: {
      status?: ExecutionStatus;
      triggered_by?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: AutomationExecutionEntity[]; total: number }> {
    const where: any = { automation_id: automationId };
    if (filters?.status) where.status = filters.status;
    if (filters?.triggered_by) where.triggered_by = filters.triggered_by;

    const [items, total] = await this.executionRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async cancelExecution(
    organizationId: string,
    automationId: string,
    executionId: string,
  ): Promise<AutomationExecutionEntity> {
    const execution = await this.getExecution(organizationId, automationId, executionId);

    if (execution.status === ExecutionStatus.COMPLETED || execution.status === ExecutionStatus.FAILED) {
      throw new BadRequestException('Cannot cancel completed execution');
    }

    execution.status = ExecutionStatus.CANCELLED;
    execution.completed_at = new Date();
    execution.duration_ms = execution.started_at ? Date.now() - execution.started_at.getTime() : 0;

    return this.executionRepo.save(execution);
  }

  async retryExecution(
    organizationId: string,
    automationId: string,
    executionId: string,
  ): Promise<AutomationExecutionEntity> {
    const execution = await this.getExecution(organizationId, automationId, executionId);

    if (execution.status !== ExecutionStatus.FAILED && execution.status !== ExecutionStatus.CANCELLED) {
      throw new BadRequestException('Can only retry failed or cancelled executions');
    }

    return this.executionService.execute(
      execution.automation,
      execution.input_variables,
      execution.triggered_by,
      ExecutionTrigger.RETRY,
      { retry_of: executionId },
    );
  }

  // Step management
  async addStep(
    organizationId: string,
    automationId: string,
    dto: CreateStepDto,
  ): Promise<AutomationStepEntity> {
    const automation = await this.getAutomation(organizationId, automationId);

    const maxOrder = await this.stepRepo
      .createQueryBuilder('step')
      .where('step.automation_id = :id', { id: automationId })
      .select('MAX(step.order_index)', 'max')
      .getRawOne()
      .then((r) => (r?.max ?? -1) + 1);

    const step = this.stepRepo.create({
      automation_id: automationId,
      order_index: maxOrder,
      ...dto,
    });

    const saved = await this.stepRepo.save(step);

    // Update automation version
    automation.version += 1;
    await this.automationRepo.save(automation);

    return saved;
  }

  async updateStep(
    organizationId: string,
    automationId: string,
    stepId: string,
    dto: Partial<CreateStepDto>,
  ): Promise<AutomationStepEntity> {
    const automation = await this.getAutomation(organizationId, automationId);
    const step = await this.stepRepo.findOne({ where: { id: stepId, automation_id: automationId } });
    if (!step) throw new NotFoundException('Step not found');

    const allowedFields: Array<keyof AutomationStepEntity> = [
      'name',
      'description',
      'step_type',
      'config',
      'input_mapping',
      'output_mapping',
      'conditions',
      'retry_policy',
      'timeout_seconds',
      'continue_on_failure',
      'is_parallel',
      'parallel_group_id',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (step as any)[key] = dto[key];
    }

    automation.version += 1;
    await this.automationRepo.save(automation);

    return this.stepRepo.save(step);
  }

  async deleteStep(
    organizationId: string,
    automationId: string,
    stepId: string,
  ): Promise<void> {
    const step = await this.stepRepo.findOne({ where: { id: stepId, automation_id: automationId } });
    if (!step) throw new NotFoundException('Step not found');

    await this.stepRepo.remove(step);

    // Reorder remaining steps
    const steps = await this.stepRepo.find({
      where: { automation_id: automationId },
      order: { order_index: 'ASC' },
    });

    for (let i = 0; i < steps.length; i++) {
      if (steps[i].order_index !== i) {
        steps[i].order_index = i;
      }
    }

    await this.stepRepo.save(steps);

    const automation = await this.getAutomation(organizationId, automationId);
    automation.version += 1;
    await this.automationRepo.save(automation);
  }

  // Variable management
  async addVariable(
    organizationId: string,
    automationId: string,
    dto: CreateVariableDto,
  ): Promise<AutomationVariableEntity> {
    const automation = await this.getAutomation(organizationId, automationId);

    const variable = this.variableRepo.create({
      automation_id: automationId,
      ...dto,
      variable_type: dto.variable_type || VariableType.STRING,
      scope: dto.scope || VariableScope.AUTOMATION,
    });

    return this.variableRepo.save(variable);
  }

  async updateVariable(
    organizationId: string,
    automationId: string,
    variableId: string,
    dto: Partial<CreateVariableDto>,
  ): Promise<AutomationVariableEntity> {
    const variable = await this.variableRepo.findOne({
      where: { id: variableId, automation_id: automationId },
    });
    if (!variable) throw new NotFoundException('Variable not found');

    const allowedFields: Array<keyof AutomationVariableEntity> = [
      'name',
      'description',
      'variable_type',
      'scope',
      'default_value',
      'current_value',
      'is_secret',
      'is_required',
      'validation',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (variable as any)[key] = dto[key];
    }

    return this.variableRepo.save(variable);
  }

  async deleteVariable(
    organizationId: string,
    automationId: string,
    variableId: string,
  ): Promise<void> {
    const variable = await this.variableRepo.findOne({
      where: { id: variableId, automation_id: automationId },
    });
    if (!variable) throw new NotFoundException('Variable not found');

    await this.variableRepo.remove(variable);
  }

  // Trigger management
  async addTrigger(
    organizationId: string,
    automationId: string,
    dto: CreateTriggerDto,
  ): Promise<AutomationTriggerEntity> {
    const automation = await this.getAutomation(organizationId, automationId);

    const trigger = this.triggerRepo.create({
      automation_id: automationId,
      ...dto,
      trigger_type: dto.trigger_type,
      is_active: true,
    });

    const saved = await this.triggerRepo.save(trigger);

    // Register if automation is active
    if (automation.status === AutomationStatus.ACTIVE) {
      await this.triggerService.registerTrigger(saved);
    }

    return saved;
  }

  async updateTrigger(
    organizationId: string,
    automationId: string,
    triggerId: string,
    dto: Partial<CreateTriggerDto>,
  ): Promise<AutomationTriggerEntity> {
    const automation = await this.getAutomation(organizationId, automationId);
    const trigger = await this.triggerRepo.findOne({
      where: { id: triggerId, automation_id: automationId },
    });
    if (!trigger) throw new NotFoundException('Trigger not found');

    const wasActive = trigger.is_active;

    const allowedFields: Array<keyof AutomationTriggerEntity> = [
      'event_type',
      'event_filters',
      'schedule_cron',
      'schedule_timezone',
      'webhook_path',
      'webhook_config',
      'condition',
      'is_active',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (trigger as any)[key] = dto[key];
    }

    const saved = await this.triggerRepo.save(trigger);

    // Re-register if active status changed
    if (automation.status === AutomationStatus.ACTIVE) {
      if (wasActive && !saved.is_active) {
        await this.triggerService.unregisterTrigger(saved);
      } else if (!wasActive && saved.is_active) {
        await this.triggerService.registerTrigger(saved);
      } else if (wasActive && saved.is_active) {
        await this.triggerService.unregisterTrigger(saved);
        await this.triggerService.registerTrigger(saved);
      }
    }

    return saved;
  }

  async deleteTrigger(
    organizationId: string,
    automationId: string,
    triggerId: string,
  ): Promise<void> {
    const trigger = await this.triggerRepo.findOne({
      where: { id: triggerId, automation_id: automationId },
    });
    if (!trigger) throw new NotFoundException('Trigger not found');

    await this.triggerService.unregisterTrigger(trigger);
    await this.triggerRepo.remove(trigger);
  }

  // Template management
  async createTemplate(
    organizationId: string,
    dto: Partial<AutomationTemplateEntity>,
    actorId?: string,
  ): Promise<AutomationTemplateEntity> {
    const template = this.templateRepo.create({
      ...dto,
      created_by: actorId,
      is_active: true,
      is_official: false,
    });

    return this.templateRepo.save(template);
  }

  async getTemplate(id: string): Promise<AutomationTemplateEntity> {
    const template = await this.templateRepo.findOne({ where: { id } });
    if (!template) throw new NotFoundException('Template not found');
    return template;
  }

  async listTemplates(
    organizationId?: string,
    filters?: {
      category?: TemplateCategory;
      difficulty?: string;
      search?: string;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: AutomationTemplateEntity[]; total: number }> {
    const where: any = { is_active: true };
    if (filters?.category) where.category = filters.category;
    if (filters?.difficulty) where.difficulty = filters.difficulty;

    const [items, total] = await this.templateRepo.findAndCount({
      where,
      order: { use_count: 'DESC', rating: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async createAutomationFromTemplate(
    organizationId: string,
    templateId: string,
    actorId: string,
    customizations?: Record<string, any>,
  ): Promise<AutomationEntity> {
    const template = await this.getTemplate(templateId);

    const automationData = {
      ...template.definition,
      organization_id: organizationId,
      name: customizations?.name || template.name,
      description: customizations?.description || template.description,
      ...customizations,
      variables: this.normalizeTemplateVariables(
        customizations?.variables ?? template.definition.variables ?? template.variables,
      ),
    };

    return this.createAutomation(automationData, actorId);
  }

  private normalizeTemplateVariables(value: unknown): CreateVariableDto[] {
    if (Array.isArray(value)) return value as CreateVariableDto[];
    if (!value || typeof value !== 'object') return [];

    return Object.entries(value as Record<string, unknown>).map(([name, definition]) => {
      if (definition && typeof definition === 'object' && !Array.isArray(definition)) {
        return { name, ...(definition as Partial<CreateVariableDto>) };
      }
      return { name, default_value: definition };
    });
  }

  // Webhook management
  async createWebhook(
    organizationId: string,
    dto: Partial<AutomationWebhookEntity>,
    actorId?: string,
  ): Promise<AutomationWebhookEntity> {
    const webhook = this.webhookRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by: actorId,
      status: WebhookStatus.ACTIVE,
    });

    return this.webhookRepo.save(webhook);
  }

  async getWebhook(organizationId: string, id: string): Promise<AutomationWebhookEntity> {
    const webhook = await this.webhookRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!webhook) throw new NotFoundException('Webhook not found');
    return webhook;
  }

  async listWebhooks(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: AutomationWebhookEntity[]; total: number }> {
    const [items, total] = await this.webhookRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async updateWebhook(
    organizationId: string,
    id: string,
    dto: Partial<AutomationWebhookEntity>,
  ): Promise<AutomationWebhookEntity> {
    const webhook = await this.getWebhook(organizationId, id);

    const allowedFields: Array<keyof AutomationWebhookEntity> = [
      'name',
      'description',
      'url',
      'events',
      'headers',
      'filters',
      'retry_policy',
      'status',
      'verify_ssl',
      'timeout_seconds',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (webhook as any)[key] = dto[key];
    }

    return this.webhookRepo.save(webhook);
  }

  async deleteWebhook(organizationId: string, id: string): Promise<void> {
    const webhook = await this.getWebhook(organizationId, id);
    await this.webhookRepo.remove(webhook);
  }

  // Trigger registration
  private async registerTriggers(automation: AutomationEntity): Promise<void> {
    const triggers = await this.triggerRepo.find({
      where: { automation_id: automation.id, is_active: true },
    });

    for (const trigger of triggers) {
      await this.triggerService.registerTrigger(trigger);
    }
  }

  private async unregisterTriggers(automation: AutomationEntity): Promise<void> {
    const triggers = await this.triggerRepo.find({
      where: { automation_id: automation.id, is_active: true },
    });

    for (const trigger of triggers) {
      await this.triggerService.unregisterTrigger(trigger);
    }
  }

  // Logging
  async log(
    automationId: string,
    level: LogLevel,
    category: LogCategory,
    message: string,
    context?: Record<string, any>,
    executionId?: string,
    stepId?: string,
  ): Promise<void> {
    const log = this.logRepo.create({
      automation_id: automationId,
      execution_id: executionId,
      step_id: stepId,
      level,
      category,
      message,
      context: context || {},
    });
    await this.logRepo.save(log);
  }

  async getLogs(
    automationId: string,
    filters?: {
      execution_id?: string;
      step_id?: string;
      level?: LogLevel;
      category?: LogCategory;
    },
    page = 1,
    limit = 100,
  ): Promise<{ items: AutomationLogEntity[]; total: number }> {
    const where: any = { automation_id: automationId };
    if (filters?.execution_id) where.execution_id = filters.execution_id;
    if (filters?.step_id) where.step_id = filters.step_id;
    if (filters?.level) where.level = filters.level;
    if (filters?.category) where.category = filters.category;

    const [items, total] = await this.logRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }
}
