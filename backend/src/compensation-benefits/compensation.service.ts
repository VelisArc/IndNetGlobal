import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  PayGrade,
  CompensationPlan,
  Benefit,
  BenefitEnrollment,
  OpenEnrollment,
  BonusAward,
  PlanStatus,
  PlanType,
  EnrollmentStatus,
  AwardStatus,
} from './entities';
import { AuditService } from '../audit/audit.service';
import {
  compaRatio,
  allocateBonusPool,
  benefitsCost,
  salaryRangeAudit,
  meritIncrease,
  round2,
} from './compensation-math.util';

export interface CbActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Compensation & benefits engine: pay grades, compensation plans, benefits,
 * enrollments, open enrollment windows and bonus awards. Tenant-scoped,
 * governed by compa-ratio and band rules, fully audited.
 */
@Injectable()
export class CompensationService {
  private readonly logger = new Logger(CompensationService.name);

  constructor(
    @InjectRepository(PayGrade)
    private readonly payGrades: Repository<PayGrade>,
    @InjectRepository(CompensationPlan)
    private readonly plans: Repository<CompensationPlan>,
    @InjectRepository(Benefit)
    private readonly benefits: Repository<Benefit>,
    @InjectRepository(BenefitEnrollment)
    private readonly enrollments: Repository<BenefitEnrollment>,
    @InjectRepository(OpenEnrollment)
    private readonly windows: Repository<OpenEnrollment>,
    @InjectRepository(BonusAward)
    private readonly awards: Repository<BonusAward>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  private actor(params: { actor: CbActor; action: string; resourceType: string; resourceId: string; metadata?: Record<string, unknown> }) {
    return this.audit.log({
      organization_id: params.actor.organization_id,
      actor_user_id: params.actor.id,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      metadata: params.metadata || null,
    });
  }

  /* ================= Pay Grades ================= */

  async createPayGrade(actor: CbActor, dto: any) {
    const existing = await this.payGrades.findOne({
      where: { organizationId: actor.organization_id, gradeCode: dto.grade_code },
    });
    if (existing) throw new ConflictException('Pay grade code already exists');
    const min = Math.max(0, Number(dto.min_salary));
    const mid = Math.max(0, Number(dto.mid_salary));
    const max = Math.max(0, Number(dto.max_salary));
    if (mid < min) throw new BadRequestException('mid_salary must be >= min_salary');
    if (max < mid) throw new BadRequestException('max_salary must be >= mid_salary');
    const entity = this.payGrades.create({
      organizationId: actor.organization_id,
      gradeCode: dto.grade_code,
      title: dto.title,
      department: dto.department ?? null,
      minSalary: min,
      midSalary: mid,
      maxSalary: max,
      currency: dto.currency ?? 'INR',
      payFrequency: dto.pay_frequency ?? 'monthly',
      isActive: dto.is_active ?? true,
      notes: dto.notes ?? null,
    });
    const saved = await this.payGrades.save(entity);
    await this.actor({ actor, action: 'compensation.paygrade.created', resourceType: 'compensation_paygrade', resourceId: saved.id, metadata: { grade_code: saved.gradeCode } });
    return saved;
  }

  async listPayGrades(organizationId: string, { department, isActive, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (department) where.department = department;
    if (isActive !== undefined) where.isActive = isActive === 'true';
    const [items, total] = await this.payGrades.findAndCount({ where, order: { createdAt: 'ASC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getPayGrade(organizationId: string, id: string) {
    const entity = await this.payGrades.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Pay grade not found');
    return entity;
  }

  async updatePayGrade(actor: CbActor, id: string, dto: any) {
    const entity = await this.getPayGrade(actor.organization_id, id);
    const min = dto.min_salary != null ? Math.max(0, Number(dto.min_salary)) : entity.minSalary;
    const mid = dto.mid_salary != null ? Math.max(0, Number(dto.mid_salary)) : entity.midSalary;
    const max = dto.max_salary != null ? Math.max(0, Number(dto.max_salary)) : entity.maxSalary;
    if (mid < min) throw new BadRequestException('mid_salary must be >= min_salary');
    if (max < mid) throw new BadRequestException('max_salary must be >= mid_salary');
    Object.assign(entity, {
      title: dto.title ?? entity.title,
      department: dto.department ?? entity.department,
      minSalary: min,
      midSalary: mid,
      maxSalary: max,
      currency: dto.currency ?? entity.currency,
      payFrequency: dto.pay_frequency ?? entity.payFrequency,
      isActive: dto.is_active ?? entity.isActive,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.payGrades.save(entity);
    await this.actor({ actor, action: 'compensation.paygrade.updated', resourceType: 'compensation_paygrade', resourceId: saved.id });
    return saved;
  }

  async payGradeCompaRatio(organizationId: string, id: string, salary: number) {
    const entity = await this.getPayGrade(organizationId, id);
    return compaRatio({ salary, min: entity.minSalary, mid: entity.midSalary, max: entity.maxSalary });
  }

  /* ================= Compensation Plans ================= */

  async createPlan(actor: CbActor, dto: any) {
    const existing = await this.plans.findOne({
      where: { organizationId: actor.organization_id, planCode: dto.plan_code },
    });
    if (existing) throw new ConflictException('Plan code already exists');
    const entity = this.plans.create({
      organizationId: actor.organization_id,
      planCode: dto.plan_code,
      name: dto.name,
      planType: (dto.plan_type ?? 'performance_bonus') as PlanType,
      status: (dto.status ?? 'draft') as PlanStatus,
      appliesTo: dto.applies_to ?? null,
      startDate: dto.start_date,
      endDate: dto.end_date ?? null,
      poolAmount: Math.max(0, Number(dto.pool_amount ?? 0)),
      poolCurrency: dto.pool_currency ?? 'INR',
      distributionRule: dto.distribution_rule ?? null,
      notes: dto.notes ?? null,
    });
    const saved = await this.plans.save(entity);
    await this.actor({ actor, action: 'compensation.plan.created', resourceType: 'compensation_plan', resourceId: saved.id, metadata: { plan_code: saved.planCode } });
    return saved;
  }

  async listPlans(organizationId: string, { planType, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (planType) where.planType = planType;
    if (status) where.status = status;
    const [items, total] = await this.plans.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getPlan(organizationId: string, id: string) {
    const entity = await this.plans.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Compensation plan not found');
    return entity;
  }

  async updatePlan(actor: CbActor, id: string, dto: any) {
    const entity = await this.getPlan(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      planType: dto.plan_type ?? entity.planType,
      status: dto.status ?? entity.status,
      appliesTo: dto.applies_to ?? entity.appliesTo,
      startDate: dto.start_date ?? entity.startDate,
      endDate: dto.end_date ?? entity.endDate,
      poolAmount: dto.pool_amount != null ? Math.max(0, Number(dto.pool_amount)) : entity.poolAmount,
      poolCurrency: dto.pool_currency ?? entity.poolCurrency,
      distributionRule: dto.distribution_rule ?? entity.distributionRule,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.plans.save(entity);
    await this.actor({ actor, action: 'compensation.plan.updated', resourceType: 'compensation_plan', resourceId: saved.id });
    return saved;
  }

  async allocatePool(actor: CbActor, id: string, allocations: any[]) {
    const plan = await this.getPlan(actor.organization_id, id);
    const { allocations: result, pool, totalWeight } = allocateBonusPool({
      poolAmount: plan.poolAmount,
      allocations,
    });
    await this.actor({ actor, action: 'compensation.pool.allocated', resourceType: 'compensation_plan', resourceId: plan.id, metadata: { pool, totalWeight, allocationCount: result.length } });
    return { planId: plan.id, pool, totalWeight, allocations: result };
  }

  /* ================= Benefits ================= */

  async createBenefit(actor: CbActor, dto: any) {
    const existing = await this.benefits.findOne({
      where: { organizationId: actor.organization_id, benefitCode: dto.benefit_code },
    });
    if (existing) throw new ConflictException('Benefit code already exists');
    const entity = this.benefits.create({
      organizationId: actor.organization_id,
      benefitCode: dto.benefit_code,
      name: dto.name,
      benefitType: (dto.benefit_type ?? 'other') as any,
      contributionModel: (dto.contribution_model ?? 'employer_paid') as any,
      employerSharePct: Math.max(0, Math.min(100, Number(dto.employer_share_pct ?? 100))),
      employeeSharePct: Math.max(0, Math.min(100, Number(dto.employee_share_pct ?? 0))),
      annualCost: Math.max(0, Number(dto.annual_cost ?? 0)),
      currency: dto.currency ?? 'INR',
      isActive: dto.is_active ?? true,
      eligibilityRule: dto.eligibility_rule ?? null,
      notes: dto.notes ?? null,
    });
    const saved = await this.benefits.save(entity);
    await this.actor({ actor, action: 'compensation.benefit.created', resourceType: 'compensation_benefit', resourceId: saved.id, metadata: { benefit_code: saved.benefitCode } });
    return saved;
  }

  async listBenefits(organizationId: string, { benefitType, isActive, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (benefitType) where.benefitType = benefitType;
    if (isActive !== undefined) where.isActive = isActive === 'true';
    const [items, total] = await this.benefits.findAndCount({ where, order: { createdAt: 'ASC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getBenefit(organizationId: string, id: string) {
    const entity = await this.benefits.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Benefit not found');
    return entity;
  }

  async updateBenefit(actor: CbActor, id: string, dto: any) {
    const entity = await this.getBenefit(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      benefitType: dto.benefit_type ?? entity.benefitType,
      contributionModel: dto.contribution_model ?? entity.contributionModel,
      employerSharePct: dto.employer_share_pct != null ? Math.max(0, Math.min(100, Number(dto.employer_share_pct))) : entity.employerSharePct,
      employeeSharePct: dto.employee_share_pct != null ? Math.max(0, Math.min(100, Number(dto.employee_share_pct))) : entity.employeeSharePct,
      annualCost: dto.annual_cost != null ? Math.max(0, Number(dto.annual_cost)) : entity.annualCost,
      currency: dto.currency ?? entity.currency,
      isActive: dto.is_active ?? entity.isActive,
      eligibilityRule: dto.eligibility_rule ?? entity.eligibilityRule,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.benefits.save(entity);
    await this.actor({ actor, action: 'compensation.benefit.updated', resourceType: 'compensation_benefit', resourceId: saved.id });
    return saved;
  }

  /* ================= Benefit Enrollments ================= */

  async createEnrollment(actor: CbActor, dto: any) {
    const benefit = await this.benefits.findOne({ where: { id: dto.benefit_id, organizationId: actor.organization_id } });
    if (!benefit) throw new NotFoundException('Benefit not found');
    const existing = await this.enrollments.findOne({
      where: { organizationId: actor.organization_id, employeeId: dto.employee_id, benefitId: dto.benefit_id, status: 'active' },
    });
    if (existing) throw new ConflictException('Employee already enrolled in this benefit');
    const entity = this.enrollments.create({
      organizationId: actor.organization_id,
      enrollmentCode: `BEN-${Date.now().toString(36).toUpperCase()}`,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      benefitId: dto.benefit_id,
      status: (dto.status ?? 'active') as EnrollmentStatus,
      enrolledAt: dto.enrolled_at,
      effectiveFrom: dto.effective_from,
      effectiveTo: dto.effective_to ?? null,
      employerContribution: Math.max(0, Number(dto.employer_contribution ?? 0)),
      employeeContribution: Math.max(0, Number(dto.employee_contribution ?? 0)),
      currency: dto.currency ?? 'INR',
      notes: dto.notes ?? null,
    });
    const saved = await this.enrollments.save(entity);
    await this.actor({ actor, action: 'compensation.enrollment.created', resourceType: 'compensation_enrollment', resourceId: saved.id, metadata: { employee_id: dto.employee_id } });
    return saved;
  }

  async listEnrollments(organizationId: string, { employeeId, benefitId, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (benefitId) where.benefitId = benefitId;
    if (status) where.status = status;
    const [items, total] = await this.enrollments.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getEnrollment(organizationId: string, id: string) {
    const entity = await this.enrollments.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Enrollment not found');
    return entity;
  }

  async updateEnrollment(actor: CbActor, id: string, dto: any) {
    const entity = await this.getEnrollment(actor.organization_id, id);
    Object.assign(entity, {
      status: dto.status ?? entity.status,
      effectiveFrom: dto.effective_from ?? entity.effectiveFrom,
      effectiveTo: dto.effective_to ?? entity.effectiveTo,
      employerContribution: dto.employer_contribution != null ? Math.max(0, Number(dto.employer_contribution)) : entity.employerContribution,
      employeeContribution: dto.employee_contribution != null ? Math.max(0, Number(dto.employee_contribution)) : entity.employeeContribution,
      currency: dto.currency ?? entity.currency,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.enrollments.save(entity);
    await this.actor({ actor, action: 'compensation.enrollment.updated', resourceType: 'compensation_enrollment', resourceId: saved.id });
    return saved;
  }

  /* ================= Open Enrollment Windows ================= */

  async createWindow(actor: CbActor, dto: any) {
    const existing = await this.windows.findOne({
      where: { organizationId: actor.organization_id, windowCode: dto.window_code },
    });
    if (existing) throw new ConflictException('Window code already exists');
    const entity = this.windows.create({
      organizationId: actor.organization_id,
      windowCode: dto.window_code,
      name: dto.name,
      planYear: dto.plan_year,
      status: (dto.status ?? 'draft') as any,
      startsAt: dto.starts_at,
      endsAt: dto.ends_at,
      autoEnrollDefaults: Boolean(dto.auto_enroll_defaults),
      instructions: dto.instructions ?? null,
      notes: dto.notes ?? null,
    });
    const saved = await this.windows.save(entity);
    await this.actor({ actor, action: 'compensation.window.created', resourceType: 'compensation_window', resourceId: saved.id, metadata: { plan_year: saved.planYear } });
    return saved;
  }

  async listWindows(organizationId: string, { status, planYear, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (status) where.status = status;
    if (planYear) where.planYear = planYear;
    const [items, total] = await this.windows.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getWindow(organizationId: string, id: string) {
    const entity = await this.windows.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Open enrollment window not found');
    return entity;
  }

  async updateWindow(actor: CbActor, id: string, dto: any) {
    const entity = await this.getWindow(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      status: dto.status ?? entity.status,
      startsAt: dto.starts_at ?? entity.startsAt,
      endsAt: dto.ends_at ?? entity.endsAt,
      autoEnrollDefaults: dto.auto_enroll_defaults ?? entity.autoEnrollDefaults,
      instructions: dto.instructions ?? entity.instructions,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.windows.save(entity);
    await this.actor({ actor, action: 'compensation.window.updated', resourceType: 'compensation_window', resourceId: saved.id });
    return saved;
  }

  /* ================= Bonus Awards ================= */

  async createAward(actor: CbActor, dto: any) {
    const plan = await this.plans.findOne({ where: { id: dto.plan_id, organizationId: actor.organization_id } });
    if (!plan) throw new NotFoundException('Compensation plan not found');
    const entity = this.awards.create({
      organizationId: actor.organization_id,
      awardCode: `BNS-${Date.now().toString(36).toUpperCase()}`,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      planId: dto.plan_id,
      amount: Math.max(0, Number(dto.amount)),
      currency: dto.currency ?? 'INR',
      reason: dto.reason,
      status: (dto.status ?? 'proposed') as AwardStatus,
      awardDate: dto.award_date,
      notes: dto.notes ?? null,
    });
    const saved = await this.awards.save(entity);
    await this.actor({ actor, action: 'compensation.award.created', resourceType: 'compensation_award', resourceId: saved.id, metadata: { employee_id: dto.employee_id, amount: saved.amount } });
    return saved;
  }

  async listAwards(organizationId: string, { employeeId, planId, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (planId) where.planId = planId;
    if (status) where.status = status;
    const [items, total] = await this.awards.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getAward(organizationId: string, id: string) {
    const entity = await this.awards.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Bonus award not found');
    return entity;
  }

  async updateAward(actor: CbActor, id: string, dto: any) {
    const entity = await this.getAward(actor.organization_id, id);
    Object.assign(entity, {
      status: dto.status ?? entity.status,
      amount: dto.amount != null ? Math.max(0, Number(dto.amount)) : entity.amount,
      reason: dto.reason ?? entity.reason,
      awardDate: dto.award_date ?? entity.awardDate,
      paidDate: dto.paid_date ?? entity.paidDate,
      approvedBy: dto.approved_by ?? entity.approvedBy,
      notes: dto.notes ?? entity.notes,
    });
    if (dto.status === 'approved' && !entity.approvedAt) {
      entity.approvedAt = new Date();
      entity.approvedBy = dto.approved_by ?? actor.id;
    }
    const saved = await this.awards.save(entity);
    await this.actor({ actor, action: 'compensation.award.updated', resourceType: 'compensation_award', resourceId: saved.id });
    return saved;
  }

  /* ================= Analytics ================= */

  async compaRatioAudit(organizationId: string, salary: number, payGradeId?: string) {
    let min = 0, mid = 0, max = 0;
    if (payGradeId) {
      const pg = await this.getPayGrade(organizationId, payGradeId);
      min = pg.minSalary; mid = pg.midSalary; max = pg.maxSalary;
    }
    return compaRatio({ salary, min, mid, max });
  }

  async costStats(organizationId: string) {
    const enrollments = await this.enrollments.find({ where: { organizationId, status: 'active' } });
    const data = enrollments.map((e) => ({ employerContribution: Number(e.employerContribution), employeeContribution: Number(e.employeeContribution) }));
    return benefitsCost({ enrollments: data });
  }

  async bandAudit(organizationId: string, payGradeId: string, salaries: number[]) {
    const pg = await this.getPayGrade(organizationId, payGradeId);
    return salaryRangeAudit({ min: pg.minSalary, max: pg.maxSalary, salaries });
  }

  async meritStats(organizationId: string) {
    const awards = await this.awards.find({ where: { organizationId, status: 'approved' } });
    const total = round2(awards.reduce((s, a) => s + Number(a.amount), 0));
    return { approved_awards: awards.length, total_approved_amount: total };
  }
}
