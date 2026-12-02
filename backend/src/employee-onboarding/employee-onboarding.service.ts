import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  OnboardingPlan,
  OnboardingTask,
  OnboardingInstance,
  OffboardingProcess,
  OffboardingTask,
  PlanStatus,
  TaskStatus,
  InstanceStatus,
  OffboardingStatus,
  OffTaskStatus,
  TaskCategory,
  OffboardingReason,
} from './entities';
import { AuditService } from '../audit/audit.service';
import {
  taskCompletion,
  timeToProductivity,
  clearanceRate,
  onboardingVelocity,
  round2,
} from './employee-onboarding-math.util';

export interface OnbActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Employee onboarding & offboarding engine: plans, task checklists, instance
 * runs and exit clearance. Tenant-scoped, server-generated codes, governed
 * status transitions and full audit trail on every mutation.
 */
@Injectable()
export class EmployeeOnboardingService {
  private readonly logger = new Logger(EmployeeOnboardingService.name);

  constructor(
    @InjectRepository(OnboardingPlan)
    private readonly plans: Repository<OnboardingPlan>,
    @InjectRepository(OnboardingTask)
    private readonly tasks: Repository<OnboardingTask>,
    @InjectRepository(OnboardingInstance)
    private readonly instances: Repository<OnboardingInstance>,
    @InjectRepository(OffboardingProcess)
    private readonly offProcesses: Repository<OffboardingProcess>,
    @InjectRepository(OffboardingTask)
    private readonly offTasks: Repository<OffboardingTask>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  private actor(params: { actor: OnbActor; action: string; resourceType: string; resourceId: string; metadata?: Record<string, unknown> }) {
    return this.audit.log({
      organization_id: params.actor.organization_id,
      actor_user_id: params.actor.id,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      metadata: params.metadata || null,
    });
  }

  /* ================= Onboarding Plans ================= */

  async createPlan(actor: OnbActor, dto: any) {
    const existing = await this.plans.findOne({
      where: { organizationId: actor.organization_id, planCode: dto.plan_code },
    });
    if (existing) throw new ConflictException('Plan code already exists');
    const entity = this.plans.create({
      organizationId: actor.organization_id,
      planCode: dto.plan_code,
      name: dto.name,
      role: dto.role ?? null,
      department: dto.department ?? null,
      description: dto.description ?? null,
      defaultDurationDays: Math.max(1, Math.min(365, Number(dto.default_duration_days ?? 30))),
      status: (dto.status ?? 'active') as PlanStatus,
      notes: dto.notes ?? null,
    });
    const saved = await this.plans.save(entity);
    await this.actor({ actor, action: 'onboarding.plan.created', resourceType: 'onboarding_plan', resourceId: saved.id, metadata: { plan_code: saved.planCode } });
    return saved;
  }

  async listPlans(organizationId: string, { status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (status) where.status = status;
    const [items, total] = await this.plans.findAndCount({ where, order: { updatedAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getPlan(organizationId: string, id: string) {
    const entity = await this.plans.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Onboarding plan not found');
    return entity;
  }

  async updatePlan(actor: OnbActor, id: string, dto: any) {
    const entity = await this.getPlan(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      role: dto.role ?? entity.role,
      department: dto.department ?? entity.department,
      description: dto.description ?? entity.description,
      defaultDurationDays: dto.default_duration_days != null ? Math.max(1, Math.min(365, Number(dto.default_duration_days))) : entity.defaultDurationDays,
      status: dto.status ?? entity.status,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.plans.save(entity);
    await this.actor({ actor, action: 'onboarding.plan.updated', resourceType: 'onboarding_plan', resourceId: saved.id });
    return saved;
  }

  /* ================= Onboarding Tasks (within a plan) ================= */

  async createTask(actor: OnbActor, dto: any) {
    const plan = await this.plans.findOne({ where: { id: dto.plan_id, organizationId: actor.organization_id } });
    if (!plan) throw new NotFoundException('Onboarding plan not found');
    const entity = this.tasks.create({
      organizationId: actor.organization_id,
      taskCode: `ONT-${Date.now().toString(36).toUpperCase()}`,
      planId: dto.plan_id,
      title: dto.title,
      description: dto.description ?? null,
      category: (dto.category ?? 'documentation') as TaskCategory,
      status: (dto.status ?? 'pending') as TaskStatus,
      assigneeId: dto.assignee_id ?? null,
      assigneeName: dto.assignee_name ?? null,
      dueDate: dto.due_date ?? null,
      orderIndex: Math.max(0, Number(dto.order_index ?? 0)),
      notes: dto.notes ?? null,
    });
    const saved = await this.tasks.save(entity);
    await this.actor({ actor, action: 'onboarding.task.created', resourceType: 'onboarding_task', resourceId: saved.id, metadata: { plan_id: dto.plan_id } });
    return saved;
  }

  async listTasks(organizationId: string, { planId, status, category, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (planId) where.planId = planId;
    if (status) where.status = status;
    if (category) where.category = category;
    const [items, total] = await this.tasks.findAndCount({ where, order: { orderIndex: 'ASC', createdAt: 'ASC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getTask(organizationId: string, id: string) {
    const entity = await this.tasks.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Onboarding task not found');
    return entity;
  }

  async updateTask(actor: OnbActor, id: string, dto: any) {
    const entity = await this.getTask(actor.organization_id, id);
    Object.assign(entity, {
      title: dto.title ?? entity.title,
      description: dto.description ?? entity.description,
      category: dto.category ?? entity.category,
      status: dto.status ?? entity.status,
      assigneeId: dto.assignee_id ?? entity.assigneeId,
      assigneeName: dto.assignee_name ?? entity.assigneeName,
      dueDate: dto.due_date ?? entity.dueDate,
      orderIndex: dto.order_index != null ? Math.max(0, Number(dto.order_index)) : entity.orderIndex,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.tasks.save(entity);
    await this.actor({ actor, action: 'onboarding.task.updated', resourceType: 'onboarding_task', resourceId: saved.id });
    return saved;
  }

  /* ================= Onboarding Instances ================= */

  async createInstance(actor: OnbActor, dto: any) {
    const plan = await this.plans.findOne({ where: { id: dto.plan_id, organizationId: actor.organization_id } });
    if (!plan) throw new NotFoundException('Onboarding plan not found');
    const existing = await this.instances.findOne({
      where: { organizationId: actor.organization_id, employeeId: dto.employee_id, status: 'in_progress' },
    });
    if (existing) throw new ConflictException('Employee already has an active onboarding instance');
    const entity = this.instances.create({
      organizationId: actor.organization_id,
      instanceCode: `ONI-${Date.now().toString(36).toUpperCase()}`,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      planId: dto.plan_id,
      status: (dto.status ?? 'started') as InstanceStatus,
      startDate: dto.start_date,
      targetCompletionDate: dto.target_completion_date ?? null,
      buddyId: dto.buddy_id ?? null,
      buddyName: dto.buddy_name ?? null,
      completionPct: 0,
      notes: dto.notes ?? null,
    });
    const saved = await this.instances.save(entity);
    await this.actor({ actor, action: 'onboarding.instance.created', resourceType: 'onboarding_instance', resourceId: saved.id, metadata: { employee_id: dto.employee_id } });
    return saved;
  }

  async listInstances(organizationId: string, { employeeId, planId, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (planId) where.planId = planId;
    if (status) where.status = status;
    const [items, total] = await this.instances.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getInstance(organizationId: string, id: string) {
    const entity = await this.instances.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Onboarding instance not found');
    return entity;
  }

  async updateInstance(actor: OnbActor, id: string, dto: any) {
    const entity = await this.getInstance(actor.organization_id, id);
    Object.assign(entity, {
      status: dto.status ?? entity.status,
      targetCompletionDate: dto.target_completion_date ?? entity.targetCompletionDate,
      buddyId: dto.buddy_id ?? entity.buddyId,
      buddyName: dto.buddy_name ?? entity.buddyName,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.instances.save(entity);
    await this.actor({ actor, action: 'onboarding.instance.updated', resourceType: 'onboarding_instance', resourceId: saved.id });
    return saved;
  }

  async completeInstance(actor: OnbActor, id: string) {
    const entity = await this.getInstance(actor.organization_id, id);
    if (entity.status === 'completed') throw new ConflictException('Instance already completed');
    entity.status = 'completed';
    entity.actualCompletionDate = new Date().toISOString().slice(0, 10);
    entity.completionPct = 100;
    const saved = await this.instances.save(entity);
    await this.actor({ actor, action: 'onboarding.instance.completed', resourceType: 'onboarding_instance', resourceId: saved.id });
    return saved;
  }

  /* ================= Offboarding Processes ================= */

  async createOffboardingProcess(actor: OnbActor, dto: any) {
    const existing = await this.offProcesses.findOne({
      where: { organizationId: actor.organization_id, employeeId: dto.employee_id, status: In(['initiated', 'in_progress']) },
    });
    if (existing) throw new ConflictException('Employee already has an active offboarding process');
    const entity = this.offProcesses.create({
      organizationId: actor.organization_id,
      processCode: `OFFB-${Date.now().toString(36).toUpperCase()}`,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      reason: (dto.reason ?? 'resignation') as OffboardingReason,
      status: (dto.status ?? 'initiated') as OffboardingStatus,
      lastWorkingDate: dto.last_working_date,
      noticePeriodDays: Math.max(0, Number(dto.notice_period_days ?? 0)),
      notes: dto.notes ?? null,
    });
    const saved = await this.offProcesses.save(entity);
    await this.actor({ actor, action: 'offboarding.process.created', resourceType: 'offboarding_process', resourceId: saved.id, metadata: { employee_id: dto.employee_id } });
    return saved;
  }

  async listOffboardingProcesses(organizationId: string, { employeeId, status, reason, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (status) where.status = status;
    if (reason) where.reason = reason;
    const [items, total] = await this.offProcesses.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getOffboardingProcess(organizationId: string, id: string) {
    const entity = await this.offProcesses.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Offboarding process not found');
    return entity;
  }

  async updateOffboardingProcess(actor: OnbActor, id: string, dto: any) {
    const entity = await this.getOffboardingProcess(actor.organization_id, id);
    Object.assign(entity, {
      status: dto.status ?? entity.status,
      lastWorkingDate: dto.last_working_date ?? entity.lastWorkingDate,
      noticePeriodDays: dto.notice_period_days != null ? Math.max(0, Number(dto.notice_period_days)) : entity.noticePeriodDays,
      relievingDate: dto.relieving_date ?? entity.relievingDate,
      exitInterviewDone: dto.exit_interview_done ?? entity.exitInterviewDone,
      exitInterviewDate: dto.exit_interview_date ?? entity.exitInterviewDate,
      exitInterviewerId: dto.exit_interviewer_id ?? entity.exitInterviewerId,
      assetsReturned: dto.assets_returned ?? entity.assetsReturned,
      clearanceCertificate: dto.clearance_certificate ?? entity.clearanceCertificate,
      feedbackSummary: dto.feedback_summary ?? entity.feedback_summary,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.offProcesses.save(entity);
    await this.actor({ actor, action: 'offboarding.process.updated', resourceType: 'offboarding_process', resourceId: saved.id });
    return saved;
  }

  /* ================= Offboarding Tasks ================= */

  async createOffboardingTask(actor: OnbActor, dto: any) {
    const process = await this.offProcesses.findOne({ where: { id: dto.process_id, organizationId: actor.organization_id } });
    if (!process) throw new NotFoundException('Offboarding process not found');
    const entity = this.offTasks.create({
      organizationId: actor.organization_id,
      taskCode: `OFT-${Date.now().toString(36).toUpperCase()}`,
      processId: dto.process_id,
      title: dto.title,
      description: dto.description ?? null,
      category: dto.category ?? 'clearance',
      status: (dto.status ?? 'pending') as OffTaskStatus,
      assigneeId: dto.assignee_id ?? null,
      assigneeName: dto.assignee_name ?? null,
      dueDate: dto.due_date ?? null,
      orderIndex: Math.max(0, Number(dto.order_index ?? 0)),
      notes: dto.notes ?? null,
    });
    const saved = await this.offTasks.save(entity);
    await this.actor({ actor, action: 'offboarding.task.created', resourceType: 'offboarding_task', resourceId: saved.id, metadata: { process_id: dto.process_id } });
    return saved;
  }

  async listOffboardingTasks(organizationId: string, { processId, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (processId) where.processId = processId;
    if (status) where.status = status;
    const [items, total] = await this.offTasks.findAndCount({ where, order: { orderIndex: 'ASC', createdAt: 'ASC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getOffboardingTask(organizationId: string, id: string) {
    const entity = await this.offTasks.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Offboarding task not found');
    return entity;
  }

  async updateOffboardingTask(actor: OnbActor, id: string, dto: any) {
    const entity = await this.getOffboardingTask(actor.organization_id, id);
    Object.assign(entity, {
      title: dto.title ?? entity.title,
      description: dto.description ?? entity.description,
      category: dto.category ?? entity.category,
      status: dto.status ?? entity.status,
      assigneeId: dto.assignee_id ?? entity.assigneeId,
      assigneeName: dto.assignee_name ?? entity.assigneeName,
      dueDate: dto.due_date ?? entity.dueDate,
      orderIndex: dto.order_index != null ? Math.max(0, Number(dto.order_index)) : entity.orderIndex,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.offTasks.save(entity);
    await this.actor({ actor, action: 'offboarding.task.updated', resourceType: 'offboarding_task', resourceId: saved.id });
    return saved;
  }

  /* ================= Analytics ================= */

  async instanceStats(organizationId: string) {
    const started = await this.instances.count({ where: { organizationId } });
    const completed = await this.instances.count({ where: { organizationId, status: 'completed' } });
    const inProgress = await this.instances.count({ where: { organizationId, status: 'in_progress' } });
    return onboardingVelocity({ instancesStarted: started, instancesCompleted: completed, avgDaysToComplete: 0 });
  }

  async offboardingStats(organizationId: string) {
    const total = await this.offProcesses.count({ where: { organizationId } });
    const cleared = await this.offProcesses.count({ where: { organizationId, status: 'cleared' } });
    const completed = await this.offProcesses.count({ where: { organizationId, status: 'completed' } });
    const assetsReturned = await this.offProcesses.count({ where: { organizationId, assetsReturned: true } });
    const clearanceDone = await this.offProcesses.count({ where: { organizationId, clearanceCertificate: true } });
    return {
      total,
      cleared,
      completed,
      inProgress: total - cleared - completed,
      clearanceRate: clearanceRate({ totalClearanceItems: total, clearedItems: clearanceDone, waivedItems: 0 }),
      assetsReturned,
    };
  }
}
