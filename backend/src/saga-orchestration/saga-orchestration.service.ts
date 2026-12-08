import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  SagaInstance,
  SagaStepExecution,
  SagaCompensationLog,
} from './entities';
import {
  SagaStatus,
  StepStatus,
  CompensationStatus,
  SagaTriggerType,
} from './saga-orchestration-enums';
import { SagaDefinitionRegistry } from './saga-definition.registry';
import { SagaStateMachine } from './saga-state-machine.util';
import {
  CreateSagaDto,
  SagaQuery,
  SagaStepCompleteDto,
  SagaStepFailDto,
  CompensateSagaDto,
  RetryStepDto,
  SagaInstanceView,
  SagaSummary,
} from './dto/saga.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/services/notification.service';

const STEP_TIMEOUT_MS = 120_000;

@Injectable()
export class SagaOrchestrationService {
  private readonly logger = new Logger(SagaOrchestrationService.name);

  constructor(
    @InjectRepository(SagaInstance)
    private readonly sagaRepo: Repository<SagaInstance>,
    @InjectRepository(SagaStepExecution)
    private readonly stepRepo: Repository<SagaStepExecution>,
    @InjectRepository(SagaCompensationLog)
    private readonly compRepo: Repository<SagaCompensationLog>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly http: HttpService,
    private readonly definitionRegistry: SagaDefinitionRegistry,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationService: NotificationsService,
  ) {}

  // ==================== REGISTRY ====================

  registerDefinition(definition: any): void {
    this.definitionRegistry.register(definition);
    this.logger.log(`Registered saga definition: ${definition.key} v${definition.version ?? 1}`);
  }

  listDefinitions(): any[] {
    return this.definitionRegistry.list();
  }

  getDefinition(key: string): any {
    const def = this.definitionRegistry.get(key);
    if (!def) throw new NotFoundException(`Saga definition ${key} not found`);
    return def;
  }

  // ==================== CREATE ====================

  async createSaga(organizationId: string, dto: CreateSagaDto): Promise<SagaInstanceView> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const definition = this.definitionRegistry.get(dto.definition_key);
    if (!definition) {
      throw new NotFoundException(`Saga definition ${dto.definition_key} not found`);
    }

    const saga = this.sagaRepo.create({
      organization_id: organizationId,
      definition_key: dto.definition_key,
      definition_version: definition.version ?? 1,
      name: dto.name ?? definition.name,
      description: dto.description ?? definition.description,
      status: SagaStatus.PENDING,
      trigger_type: dto.trigger_type ?? SagaTriggerType.API,
      entity_type: dto.entity_type,
      entity_id: dto.entity_id,
      entity_label: dto.entity_label,
      context: dto.context ?? {},
      variables: dto.variables ?? {},
      current_step: null,
      completed_step_count: 0,
      failed_step_count: 0,
      compensated_step_count: 0,
      max_duration_seconds: dto.max_duration_seconds ?? definition.max_overall_duration_seconds,
      auto_compensate: dto.auto_compensate ?? definition.auto_compensate_on_failure ?? true,
      error: null,
      history: [],
      created_by: dto.created_by,
    });

    const saved = await this.sagaRepo.save(saga);
    await this.appendHistory(saved.id, 'saga.created', dto.created_by, undefined, SagaStatus.PENDING, `Saga created: ${saved.name}`);
    await this.logActivity(organizationId, dto.created_by, 'saga.created', `Saga created: ${saved.name}`, saved.id);

    // Auto-start for API-triggered sagas
    if (dto.trigger_type === SagaTriggerType.API) {
      return this.runSaga(saved.id, organizationId, dto.created_by);
    }

    return this.toView(saved);
  }

  // ==================== EXECUTION ====================

  async runSaga(sagaId: string, organizationId: string, actorId?: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    if (saga.status === SagaStatus.COMPLETED || saga.status === SagaStatus.COMPENSATED) {
      throw new BadRequestException(`Saga already ${saga.status}`);
    }

    saga.status = SagaStatus.RUNNING;
    saga.started_at = new Date();
    saga.current_step = null;
    await this.sagaRepo.save(saga);
    await this.appendHistory(sagaId, 'saga.started', actorId, undefined, SagaStatus.RUNNING, 'Saga execution started');

    return this.processSteps(sagaId, organizationId, actorId);
  }

  private async processSteps(sagaId: string, organizationId: string, actorId?: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    const definition = this.definitionRegistry.get(saga.definition_key);
    if (!definition) throw new NotFoundException(`Saga definition ${saga.definition_key} not found`);

    const steps = await this.stepRepo.find({
      where: { saga_id: sagaId },
      order: { created_at: 'ASC' },
    });

    const completed = steps.filter((s) => s.status === StepStatus.COMPLETED || s.status === StepStatus.SKIPPED).map((s) => s.step_name);
    const failed = steps.filter((s) => s.status === StepStatus.FAILED).map((s) => s.step_name);

    const eligible = SagaStateMachine.eligibleSteps(definition, completed, failed);

    if (eligible.length === 0) {
      // No more steps eligible — finalize
      const finalStatus = SagaStateMachine.overallStatus(steps, saga.auto_compensate);
      saga.status = finalStatus;
      if (finalStatus === SagaStatus.COMPLETED || finalStatus === SagaStatus.COMPENSATED) {
        saga.completed_at = new Date();
        saga.current_step = null;
      }
      await this.sagaRepo.save(saga);
      await this.appendHistory(sagaId, `saga.${finalStatus}`, actorId, saga.status, finalStatus, `Saga reached ${finalStatus}`);
      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: 'saga.completed',
        data: { sagaId, status: finalStatus },
      });
      return this.toView(await this.sagaRepo.findOneBy({ id: sagaId }));
    }

    // Run the first eligible step (could parallelize in future)
    const nextStep = eligible[0];
    saga.current_step = nextStep.stepName;
    await this.sagaRepo.save(saga);

    return this.executeStep(saga, definition, nextStep, actorId);
  }

  private async executeStep(
    saga: SagaInstance,
    definition: any,
    stepDef: any,
    actorId?: string,
  ): Promise<SagaInstanceView> {
    const existing = await this.stepRepo.findOne({
      where: { saga_id: saga.id, step_name: stepDef.stepName },
    });

    const stepExecution = this.stepRepo.create({
      saga_id: saga.id,
      step_name: stepDef.stepName,
      display_name: stepDef.displayName ?? stepDef.stepName,
      status: StepStatus.RUNNING,
      action_module: stepDef.actionModule,
      action_endpoint: stepDef.actionEndpoint,
      action_method: stepDef.actionMethod,
      input: {},
      output: null,
      error: null,
      retry_count: 0,
      max_retries: stepDef.maxRetries ?? 3,
      http_status: null,
      duration_ms: null,
      compensation_triggered: false,
      compensated_at: null,
      started_at: new Date(),
      completed_at: null,
      idempotency_key: SagaStateMachine.buildIdempotencyKey(stepDef, saga.context || {}, saga.id),
      history: [],
    });

    // Apply input mapping from saga context
    const baseInput = stepDef.inputMapping ? SagaStateMachine.applyInputMapping(saga.context || {}, stepDef, {}) : {};
    stepExecution.input = baseInput;
    await this.stepRepo.save(stepExecution);

    const start = Date.now();
    try {
      const result = await this.invokeStep(stepDef, baseInput, saga.id, stepExecution.id);
      const duration = Date.now() - start;

      stepExecution.status = StepStatus.COMPLETED;
      stepExecution.output = result;
      stepExecution.http_status = result?.http_status ?? 200;
      stepExecution.duration_ms = duration;
      stepExecution.completed_at = new Date();
      await this.stepRepo.save(stepExecution);

      // Apply output mapping into context
      const outputPayload = result?.output ?? result;
      const newContext = SagaStateMachine.applyOutputMapping(saga.context || {}, stepDef, outputPayload || {});
      saga.context = newContext;
      saga.variables = { ...saga.variables, ...newContext };
      await this.sagaRepo.save(saga);

      await this.logActivity(saga.organization_id, actorId, 'saga.step.completed', `Step ${stepDef.stepName} completed`, saga.id);
      await this.domainEventsService.emit({
        organization_id: saga.organization_id,
        event_type: 'saga.step.completed',
        data: { sagaId: saga.id, step: stepDef.stepName, output: outputPayload },
      });

      return this.processSteps(saga.id, saga.organization_id, actorId);
    } catch (err) {
      const duration = Date.now() - start;
      stepExecution.status = StepStatus.FAILED;
      stepExecution.error = { message: err.message, code: err.code };
      stepExecution.http_status = err.response?.status ?? err.status ?? 500;
      stepExecution.duration_ms = duration;
      stepExecution.completed_at = new Date();
      await this.stepRepo.save(stepExecution);

      await this.logActivity(saga.organization_id, actorId, 'saga.step.failed', `Step ${stepDef.stepName} failed: ${err.message}`, saga.id);
      await this.domainEventsService.emit({
        organization_id: saga.organization_id,
        event_type: 'saga.step.failed',
        data: { sagaId: saga.id, step: stepDef.stepName, error: err.message },
      });

      if (saga.auto_compensate) {
        await this.compensateSaga(saga.id, saga.organization_id, stepDef.stepName, actorId, `Step ${stepDef.stepName} failed`);
      } else {
        saga.status = SagaStatus.FAILED;
        saga.error = { message: err.message, failedStep: stepDef.stepName };
        await this.sagaRepo.save(saga);
        await this.appendHistory(saga.id, 'saga.failed', actorId, SagaStatus.RUNNING, SagaStatus.FAILED, err.message);
      }

      return this.toView(await this.sagaRepo.findOneBy({ id: saga.id }));
    }
  }

  private async invokeStep(
    stepDef: any,
    input: Record<string, unknown>,
    sagaId: string,
    stepId: string,
  ): Promise<any> {
    const baseUrl = process.env.INTERNAL_API_BASE_URL || 'http://localhost:3001';
    const url = `${baseUrl}${stepDef.actionEndpoint}`;
    const method = (stepDef.actionMethod || 'POST').toLowerCase() as 'post' | 'put' | 'patch' | 'delete';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Saga-Id': sagaId,
      'X-Step-Id': stepId,
      'X-Idempotency-Key': stepExecutionIdempotencyKey(input, stepDef),
    };

    const request$ = this.http.request({
      method,
      url,
      data: input,
      headers,
    }).pipe(
      timeout(STEP_TIMEOUT_MS),
      catchError((err) => {
        throw err;
      }),
    );

    const response = await firstValueFrom(request$);
    return response.data;
  }

  // ==================== COMPENSATION ====================

  async compensateSaga(
    sagaId: string,
    organizationId: string,
    fromStep?: string,
    actorId?: string,
    reason?: string,
  ): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    const completedSteps = await this.stepRepo.find({
      where: { saga_id: sagaId, status: StepStatus.COMPLETED },
      order: { completed_at: 'DESC' },
    });

    const startFrom = fromStep ? completedSteps.findIndex((s) => s.step_name === fromStep) : -1;
    const toCompensate = startFrom >= 0 ? completedSteps.slice(0, startFrom + 1) : completedSteps.slice(0, 1);

    saga.status = SagaStatus.COMPENSATING;
    await this.sagaRepo.save(saga);
    await this.appendHistory(sagaId, 'saga.compensating', actorId, saga.status, SagaStatus.COMPENSATING, reason ?? 'Compensation triggered');

    for (const step of toCompensate) {
      await this.compensateStep(saga, step, actorId);
    }

    saga.status = SagaStatus.COMPENSATED;
    saga.completed_at = new Date();
    saga.current_step = null;
    await this.sagaRepo.save(saga);
    await this.appendHistory(sagaId, 'saga.compensated', actorId, SagaStatus.COMPENSATING, SagaStatus.COMPENSATED, 'All compensations executed');

    return this.toView(await this.sagaRepo.findOneBy({ id: sagaId }));
  }

  private async compensateStep(saga: SagaInstance, step: SagaStepExecution, actorId?: string): Promise<void> {
    const definition = this.definitionRegistry.get(saga.definition_key);
    const stepDef = definition.steps.find((s: any) => s.stepName === step.step_name);
    const compModule = stepDef?.compensationModule || stepDef?.compensation_endpoint;
    if (!compModule) {
      this.logger.warn(`No compensation defined for step ${step.step_name}, skipping`);
      return;
    }

    const compLog = this.compRepo.create({
      saga_id: saga.id,
      step_name: step.step_name,
      compensation_module: stepDef?.compensationModule,
      compensation_endpoint: stepDef?.compensationEndpoint,
      compensation_method: stepDef?.compensationMethod || 'POST',
      status: CompensationStatus.RUNNING,
      input: { originalOutput: step.output },
      output: null,
      error: null,
      retry_count: 0,
      http_status: null,
      duration_ms: null,
      executed_at: null,
      created_by: actorId,
    });
    await this.compRepo.save(compLog);

    const start = Date.now();
    try {
      const baseUrl = process.env.INTERNAL_API_BASE_URL || 'http://localhost:3001';
      const endpoint = stepDef.compensationEndpoint.replace(':id', step.output?.id ?? saga.entity_id ?? '');
      const url = `${baseUrl}${endpoint}`;
      const response = await firstValueFrom(
        this.http.request({
          method: stepDef.compensationMethod?.toLowerCase() as 'post' | 'put' | 'patch' | 'delete',
          url,
          data: { saga_id: saga.id, step_name: step.step_name, original_output: step.output },
          headers: { 'Content-Type': 'application/json', 'X-Saga-Id': saga.id, 'X-Step-Id': step.id },
        }).pipe(timeout(STEP_TIMEOUT_MS)),
      );

      compLog.status = CompensationStatus.COMPLETED;
      compLog.output = response.data;
      compLog.http_status = response.status;
      compLog.duration_ms = Date.now() - start;
      compLog.executed_at = new Date();
      await this.compRepo.save(compLog);

      step.status = StepStatus.COMPENSATED;
      step.compensation_triggered = true;
      step.compensated_at = new Date();
      await this.stepRepo.save(step);

      await this.domainEventsService.emit({
        organization_id: saga.organization_id,
        event_type: 'saga.step.compensated',
        data: { sagaId: saga.id, step: step.step_name },
      });
    } catch (err) {
      compLog.status = CompensationStatus.FAILED;
      compLog.error = { message: err.message };
      compLog.http_status = err.response?.status ?? 500;
      compLog.duration_ms = Date.now() - start;
      compLog.executed_at = new Date();
      await this.compRepo.save(compLog);

      this.logger.error(`Compensation failed for step ${step.step_name}: ${err.message}`);
    }
  }

  // ==================== RETRY ====================

  async retryStep(dto: RetryStepDto, organizationId: string, actorId?: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: dto.saga_id, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    const step = await this.stepRepo.findOne({ where: { saga_id: saga.id, step_name: dto.step_name } });
    if (!step) throw new NotFoundException(`Step ${dto.step_name} not found`);

    if (step.status !== StepStatus.FAILED) {
      throw new BadRequestException(`Step ${dto.step_name} is not in failed state`);
    }

    step.status = StepStatus.RETRYING;
    step.retry_count += 1;
    step.error = null;
    step.started_at = new Date();
    step.completed_at = null;
    await this.stepRepo.save(step);

    const definition = this.definitionRegistry.get(saga.definition_key);
    const stepDef = definition.steps.find((s: any) => s.stepName === dto.step_name);
    return this.executeStep(saga, definition, stepDef, actorId);
  }

  // ==================== QUERY ====================

  async listSagas(organizationId: string, query: SagaQuery = {}): Promise<{ data: SagaInstanceView[]; total: number; page: number; limit: number }> {
    const { status, definition_key, entity_type, entity_id, trigger_type, search, page = 1, limit = 50, sort = 'created_at', order = 'DESC' } = query;

    const qb = this.sagaRepo.createQueryBuilder('s').where('s.organization_id = :organizationId', { organizationId });

    if (status && status !== 'all') qb.andWhere('s.status = :status', { status });
    if (definition_key) qb.andWhere('s.definition_key = :definition_key', { definition_key });
    if (entity_type) qb.andWhere('s.entity_type = :entity_type', { entity_type });
    if (entity_id) qb.andWhere('s.entity_id = :entity_id', { entity_id });
    if (trigger_type) qb.andWhere('s.trigger_type = :trigger_type', { trigger_type });
    if (search) qb.andWhere('(s.name ILIKE :search OR s.entity_label ILIKE :search OR s.definition_key ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy(`s.${sort}`, order).skip((page - 1) * limit).take(limit);

    const rows = await qb.getMany();
    const data = await Promise.all(rows.map((r) => this.toView(r)));
    return { data, total, page, limit };
  }

  async getSaga(sagaId: string, organizationId: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');
    return this.toView(saga);
  }

  async getSummary(organizationId: string): Promise<SagaSummary> {
    const sagas = await this.sagaRepo.find({ where: { organization_id: organizationId } });
    const totals: Record<SagaStatus, number> = {} as Record<SagaStatus, number>;
    Object.values(SagaStatus).forEach((s) => (totals[s] = 0));
    const byDefinition: Record<string, number> = {};
    let failedSagas = 0;
    let compensatingSagas = 0;
    let totalDuration = 0;
    let durationCount = 0;
    const recentFailures: SagaSummary['recentFailures'] = [];

    for (const s of sagas) {
      totals[s.status] = (totals[s.status] || 0) + 1;
      byDefinition[s.definition_key] = (byDefinition[s.definition_key] || 0) + 1;
      if (s.status === SagaStatus.FAILED) failedSagas += 1;
      if (s.status === SagaStatus.COMPENSATING) compensatingSagas += 1;
      if (s.started_at && s.completed_at) {
        totalDuration += s.completed_at.getTime() - s.started_at.getTime();
        durationCount += 1;
      }
      if (s.status === SagaStatus.FAILED && s.error) {
        recentFailures.push({
          id: s.id,
          definition_key: s.definition_key,
          name: s.name,
          current_step: s.current_step,
          failed_at: s.completed_at,
          error: String(s.error?.message ?? 'unknown'),
        });
      }
    }

    recentFailures.sort((a, b) => b.failed_at.getTime() - a.failed_at.getTime());

    return {
      totals,
      byDefinition,
      averageDurationMs: durationCount ? Math.round(totalDuration / durationCount) : 0,
      failedSagas,
      compensatingSagas,
      recentFailures: recentFailures.slice(0, 10),
    };
  }

  // ==================== STEP COMPLETE / FAIL (external callbacks) ====================

  async completeStep(sagaId: string, organizationId: string, dto: SagaStepCompleteDto, actorId?: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    const step = await this.stepRepo.findOne({ where: { saga_id: saga.id, step_name: dto.step_name } });
    if (!step) throw new NotFoundException(`Step ${dto.step_name} not found`);

    step.status = StepStatus.COMPLETED;
    step.output = dto.result ?? {};
    step.http_status = dto.http_status ?? 200;
    step.completed_at = new Date();
    step.duration_ms = step.started_at ? Date.now() - step.started_at.getTime() : null;
    await this.stepRepo.save(step);

    const definition = this.definitionRegistry.get(saga.definition_key);
    const newContext = SagaStateMachine.applyOutputMapping(saga.context || {}, definition.steps.find((s: any) => s.stepName === dto.step_name), dto.result ?? {});
    saga.context = newContext;
    saga.variables = { ...saga.variables, ...newContext };
    await this.sagaRepo.save(saga);

    await this.domainEventsService.emit({
      organization_id: saga.organization_id,
      event_type: 'saga.step.completed',
      data: { sagaId, step: dto.step_name, output: dto.result },
    });

    return this.processSteps(saga.id, organizationId, actorId);
  }

  async failStep(sagaId: string, organizationId: string, dto: SagaStepFailDto, actorId?: string): Promise<SagaInstanceView> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId, organization_id: organizationId });
    if (!saga) throw new NotFoundException('Saga not found');

    const step = await this.stepRepo.findOne({ where: { saga_id: saga.id, step_name: dto.step_name } });
    if (!step) throw new NotFoundException(`Step ${dto.step_name} not found`);

    step.status = StepStatus.FAILED;
    step.error = dto.error;
    step.http_status = dto.http_status ?? 500;
    step.completed_at = new Date();
    await this.stepRepo.save(step);

    if (dto.force_compensate || saga.auto_compensate) {
      return this.compensateSaga(saga.id, organizationId, dto.step_name, actorId, String(dto.error?.message ?? 'Step failed'));
    }

    saga.status = SagaStatus.FAILED;
    saga.error = { message: dto.error?.message ?? 'step failed', failedStep: dto.step_name };
    await this.sagaRepo.save(saga);
    await this.appendHistory(saga.id, 'saga.failed', actorId, SagaStatus.RUNNING, SagaStatus.FAILED, String(dto.error?.message));

    return this.toView(await this.sagaRepo.findOneBy({ id: saga.id }));
  }

  // ==================== PRIVATE ====================

  private async toView(saga: SagaInstance): Promise<SagaInstanceView> {
    const steps = await this.stepRepo.find({ where: { saga_id: saga.id }, order: { created_at: 'ASC' } });
    return {
      id: saga.id,
      definition_key: saga.definition_key,
      definition_version: saga.definition_version,
      name: saga.name,
      status: saga.status,
      trigger_type: saga.trigger_type,
      entity_type: saga.entity_type,
      entity_id: saga.entity_id,
      entity_label: saga.entity_label,
      current_step: saga.current_step,
      completed_step_count: saga.completed_step_count,
      failed_step_count: saga.failed_step_count,
      compensated_step_count: saga.compensated_step_count,
      context: saga.context || {},
      variables: saga.variables || {},
      started_at: saga.started_at,
      completed_at: saga.completed_at,
      error: saga.error || {},
      history: saga.history || [],
      created_at: saga.created_at,
      updated_at: saga.updated_at,
      steps: steps.map((s) => ({
        id: s.id,
        step_name: s.step_name,
        display_name: s.display_name,
        status: s.status,
        action_module: s.action_module,
        action_endpoint: s.action_endpoint,
        action_method: s.action_method,
        input: s.input || {},
        output: s.output || {},
        error: s.error || {},
        retry_count: s.retry_count,
        max_retries: s.max_retries,
        http_status: s.http_status,
        duration_ms: s.duration_ms,
        compensation_triggered: s.compensation_triggered,
        compensated_at: s.compensated_at,
        started_at: s.started_at,
        completed_at: s.completed_at,
        idempotency_key: s.idempotency_key,
        created_at: s.created_at,
        updated_at: s.updated_at,
      })),
    };
  }

  private async appendHistory(
    sagaId: string,
    action: string,
    actorId?: string,
    from?: SagaStatus,
    to?: SagaStatus,
    note?: string,
  ): Promise<void> {
    const saga = await this.sagaRepo.findOneBy({ id: sagaId });
    if (!saga) return;
    const entry = { at: new Date(), action, actor: actorId || 'system', from, to, note };
    saga.history = [...(saga.history || []), entry].slice(-100);
    await this.sagaRepo.save(saga);
  }

  private async logActivity(organizationId: string, userId: string | undefined, action: string, description: string, resourceId: string): Promise<void> {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'saga',
      resource_id: resourceId,
      metadata: { module: 'saga-orchestration' },
    } as any);
  }

  private async emitEvent(event: string, payload: Record<string, unknown>): Promise<void> {
    try {
      await this.domainEventsService.emit({ organization_id: payload.organization_id as string, event_type: event, data: payload });
    } catch (e) {
      this.logger.warn(`Event emit failed: ${event}`);
    }
  }
}

function stepExecutionIdempotencyKey(input: Record<string, unknown>, stepDef: any): string | undefined {
  if (!stepDef.idempotencyKeyPath) return undefined;
  return `saga-step:${stepDef.stepName}:${String(input[stepDef.idempotencyKeyPath] ?? '')}`;
}
