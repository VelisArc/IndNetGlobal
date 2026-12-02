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
  ReviewCycle,
  Goal,
  Review,
  Competency,
  CompetencyRating,
  CycleStatus,
  CycleFrequency,
  GoalStatus,
  GoalType,
  ReviewType,
  ReviewStatus,
  CompetencyLevel,
} from './entities';
import { AuditService } from '../audit/audit.service';
import {
  weightedScore,
  goalAttainment,
  nineBox,
  ratingDistribution,
  competencyGap,
  round2,
} from './performance-math.util';

export interface PmActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Performance management engine: review cycles, goals/OKRs, reviews, competencies
 * and competency ratings. Tenant-scoped, governed scoring, weighted overall
 * calculations and full audit trail on every mutation.
 */
@Injectable()
export class PerformanceService {
  private readonly logger = new Logger(PerformanceService.name);

  constructor(
    @InjectRepository(ReviewCycle)
    private readonly cycles: Repository<ReviewCycle>,
    @InjectRepository(Goal)
    private readonly goals: Repository<Goal>,
    @InjectRepository(Review)
    private readonly reviews: Repository<Review>,
    @InjectRepository(Competency)
    private readonly competencies: Repository<Competency>,
    @InjectRepository(CompetencyRating)
    private readonly competencyRatings: Repository<CompetencyRating>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  private actor(params: { actor: PmActor; action: string; resourceType: string; resourceId: string; metadata?: Record<string, unknown> }) {
    return this.audit.log({
      organization_id: params.actor.organization_id,
      actor_user_id: params.actor.id,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      metadata: params.metadata || null,
    });
  }

  /* ================= Review Cycles ================= */

  async createCycle(actor: PmActor, dto: any) {
    const existing = await this.cycles.findOne({
      where: { organizationId: actor.organization_id, cycleCode: dto.cycle_code },
    });
    if (existing) throw new ConflictException('Cycle code already exists');
    const gw = Math.max(0, Math.min(100, Number(dto.goal_weight_pct ?? 50)));
    const cw = Math.max(0, Math.min(100, Number(dto.competency_weight_pct ?? 30)));
    const vw = Math.max(0, Math.min(100, Number(dto.values_weight_pct ?? 20)));
    const entity = this.cycles.create({
      organizationId: actor.organization_id,
      cycleCode: dto.cycle_code,
      name: dto.name,
      frequency: (dto.frequency ?? 'quarterly') as CycleFrequency,
      startDate: dto.start_date,
      endDate: dto.end_date,
      selfReviewDeadline: dto.self_review_deadline ?? null,
      managerReviewDeadline: dto.manager_review_deadline ?? null,
      status: (dto.status ?? 'draft') as CycleStatus,
      goalWeightPct: gw,
      competencyWeightPct: cw,
      valuesWeightPct: vw,
      minRating: Math.max(0, Math.min(5, Number(dto.min_rating ?? 1))),
      maxRating: Math.max(0, Math.min(5, Number(dto.max_rating ?? 5))),
      notes: dto.notes ?? null,
    });
    const saved = await this.cycles.save(entity);
    await this.actor({ actor, action: 'performance.cycle.created', resourceType: 'performance_cycle', resourceId: saved.id, metadata: { cycle_code: saved.cycleCode } });
    return saved;
  }

  async listCycles(organizationId: string, { status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (status) where.status = status;
    const [items, total] = await this.cycles.findAndCount({ where, order: { updatedAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getCycle(organizationId: string, id: string) {
    const entity = await this.cycles.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Review cycle not found');
    return entity;
  }

  async updateCycle(actor: PmActor, id: string, dto: any) {
    const entity = await this.getCycle(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      frequency: dto.frequency ?? entity.frequency,
      startDate: dto.start_date ?? entity.startDate,
      endDate: dto.end_date ?? entity.endDate,
      selfReviewDeadline: dto.self_review_deadline ?? entity.selfReviewDeadline,
      managerReviewDeadline: dto.manager_review_deadline ?? entity.managerReviewDeadline,
      status: dto.status ?? entity.status,
      goalWeightPct: dto.goal_weight_pct != null ? Math.max(0, Math.min(100, Number(dto.goal_weight_pct))) : entity.goalWeightPct,
      competencyWeightPct: dto.competency_weight_pct != null ? Math.max(0, Math.min(100, Number(dto.competency_weight_pct))) : entity.competencyWeightPct,
      valuesWeightPct: dto.values_weight_pct != null ? Math.max(0, Math.min(100, Number(dto.values_weight_pct))) : entity.valuesWeightPct,
      minRating: dto.min_rating != null ? Math.max(0, Math.min(5, Number(dto.min_rating))) : entity.minRating,
      maxRating: dto.max_rating != null ? Math.max(0, Math.min(5, Number(dto.max_rating))) : entity.maxRating,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.cycles.save(entity);
    await this.actor({ actor, action: 'performance.cycle.updated', resourceType: 'performance_cycle', resourceId: saved.id });
    return saved;
  }

  /* ================= Goals ================= */

  async createGoal(actor: PmActor, dto: any) {
    const cycle = await this.cycles.findOne({ where: { id: dto.cycle_id, organizationId: actor.organization_id } });
    if (!cycle) throw new NotFoundException('Review cycle not found');
    const entity = this.goals.create({
      organizationId: actor.organization_id,
      goalCode: `GOAL-${Date.now().toString(36).toUpperCase()}`,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      cycleId: dto.cycle_id,
      title: dto.title,
      description: dto.description ?? null,
      goalType: (dto.goal_type ?? 'individual') as GoalType,
      parentGoalId: dto.parent_goal_id ?? null,
      status: (dto.status ?? 'draft') as GoalStatus,
      targetValue: dto.target_value != null ? Math.max(0, Number(dto.target_value)) : null,
      currentValue: Math.max(0, Number(dto.current_value ?? 0)),
      unit: dto.unit ?? 'number',
      startDate: dto.start_date,
      endDate: dto.end_date,
      weightPct: Math.max(0, Math.min(100, Number(dto.weight_pct ?? 100))),
      notes: dto.notes ?? null,
    });
    const saved = await this.goals.save(entity);
    await this.actor({ actor, action: 'performance.goal.created', resourceType: 'performance_goal', resourceId: saved.id, metadata: { employee_id: dto.employee_id } });
    return saved;
  }

  async listGoals(organizationId: string, { employeeId, cycleId, status, goalType, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (cycleId) where.cycleId = cycleId;
    if (status) where.status = status;
    if (goalType) where.goalType = goalType;
    const [items, total] = await this.goals.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getGoal(organizationId: string, id: string) {
    const entity = await this.goals.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Goal not found');
    return entity;
  }

  async updateGoal(actor: PmActor, id: string, dto: any) {
    const entity = await this.getGoal(actor.organization_id, id);
    Object.assign(entity, {
      title: dto.title ?? entity.title,
      description: dto.description ?? entity.description,
      goalType: dto.goal_type ?? entity.goalType,
      parentGoalId: dto.parent_goal_id ?? entity.parentGoalId,
      status: dto.status ?? entity.status,
      targetValue: dto.target_value != null ? Math.max(0, Number(dto.target_value)) : entity.targetValue,
      currentValue: dto.current_value != null ? Math.max(0, Number(dto.current_value)) : entity.currentValue,
      unit: dto.unit ?? entity.unit,
      startDate: dto.start_date ?? entity.startDate,
      endDate: dto.end_date ?? entity.endDate,
      weightPct: dto.weight_pct != null ? Math.max(0, Math.min(100, Number(dto.weight_pct))) : entity.weightPct,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.goals.save(entity);
    await this.actor({ actor, action: 'performance.goal.updated', resourceType: 'performance_goal', resourceId: saved.id });
    return saved;
  }

  /* ================= Reviews ================= */

  async createReview(actor: PmActor, dto: any) {
    const cycle = await this.cycles.findOne({ where: { id: dto.cycle_id, organizationId: actor.organization_id } });
    if (!cycle) throw new NotFoundException('Review cycle not found');
    const duplicate = await this.reviews.findOne({
      where: { organizationId: actor.organization_id, cycleId: dto.cycle_id, employeeId: dto.employee_id, reviewerId: dto.reviewer_id, reviewType: dto.review_type ?? 'self' },
    });
    if (duplicate) throw new ConflictException('Review already exists for this employee/reviewer/cycle');
    const { weightedScore: ws, normalizedScore } = weightedScore({
      goalScore: dto.goal_score ?? 0,
      competencyScore: dto.competency_score ?? 0,
      valuesScore: dto.values_score ?? 0,
      goalWeightPct: cycle.goalWeightPct,
      competencyWeightPct: cycle.competencyWeightPct,
      valuesWeightPct: cycle.valuesWeightPct,
    });
    const entity = this.reviews.create({
      organizationId: actor.organization_id,
      reviewCode: `REV-${Date.now().toString(36).toUpperCase()}`,
      cycleId: dto.cycle_id,
      employeeId: dto.employee_id,
      employeeName: dto.employee_name,
      reviewerId: dto.reviewer_id,
      reviewerName: dto.reviewer_name,
      reviewType: (dto.review_type ?? 'self') as ReviewType,
      status: (dto.status ?? 'draft') as ReviewStatus,
      goalScore: Math.max(0, Math.min(5, Number(dto.goal_score ?? 0))),
      competencyScore: Math.max(0, Math.min(5, Number(dto.competency_score ?? 0))),
      valuesScore: Math.max(0, Math.min(5, Number(dto.values_score ?? 0))),
      overallScore: normalizedScore,
      overallRating: dto.overall_rating != null ? Math.max(0, Math.min(5, Number(dto.overall_rating))) : null,
      strengths: dto.strengths ?? null,
      improvements: dto.improvements ?? null,
      development_plan: dto.development_plan ?? null,
      comments: dto.comments ?? null,
    });
    const saved = await this.reviews.save(entity);
    await this.actor({ actor, action: 'performance.review.created', resourceType: 'performance_review', resourceId: saved.id, metadata: { employee_id: dto.employee_id, review_type: saved.reviewType } });
    return { ...saved, weightedScore: ws };
  }

  async listReviews(organizationId: string, { employeeId, cycleId, reviewType, status, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (cycleId) where.cycleId = cycleId;
    if (reviewType) where.reviewType = reviewType;
    if (status) where.status = status;
    const [items, total] = await this.reviews.findAndCount({ where, order: { createdAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getReview(organizationId: string, id: string) {
    const entity = await this.reviews.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Review not found');
    return entity;
  }

  async updateReview(actor: PmActor, id: string, dto: any) {
    const entity = await this.getReview(actor.organization_id, id);
    Object.assign(entity, {
      status: dto.status ?? entity.status,
      goalScore: dto.goal_score != null ? Math.max(0, Math.min(5, Number(dto.goal_score))) : entity.goalScore,
      competencyScore: dto.competency_score != null ? Math.max(0, Math.min(5, Number(dto.competency_score))) : entity.competencyScore,
      valuesScore: dto.values_score != null ? Math.max(0, Math.min(5, Number(dto.values_score))) : entity.valuesScore,
      overallScore: dto.overall_score != null ? Math.max(0, Math.min(5, Number(dto.overall_score))) : entity.overallScore,
      overallRating: dto.overall_rating != null ? Math.max(0, Math.min(5, Number(dto.overall_rating))) : entity.overallRating,
      strengths: dto.strengths ?? entity.strengths,
      improvements: dto.improvements ?? entity.improvements,
      development_plan: dto.development_plan ?? entity.development_plan,
      comments: dto.comments ?? entity.comments,
    });
    if (dto.status === 'submitted' && !entity.submittedAt) entity.submittedAt = new Date();
    if (dto.status === 'finalized') {
      entity.finalizedAt = new Date();
      entity.finalizedBy = dto.finalized_by ?? actor.id;
    }
    const saved = await this.reviews.save(entity);
    await this.actor({ actor, action: 'performance.review.updated', resourceType: 'performance_review', resourceId: saved.id });
    return saved;
  }

  /* ================= Competencies ================= */

  async createCompetency(actor: PmActor, dto: any) {
    const existing = await this.competencies.findOne({
      where: { organizationId: actor.organization_id, competencyCode: dto.competency_code },
    });
    if (existing) throw new ConflictException('Competency code already exists');
    const entity = this.competencies.create({
      organizationId: actor.organization_id,
      competencyCode: dto.competency_code,
      name: dto.name,
      category: dto.category,
      description: dto.description ?? null,
      defaultLevel: (dto.default_level ?? 'intermediate') as CompetencyLevel,
      isCore: Boolean(dto.is_core),
      notes: dto.notes ?? null,
    });
    const saved = await this.competencies.save(entity);
    await this.actor({ actor, action: 'performance.competency.created', resourceType: 'performance_competency', resourceId: saved.id, metadata: { competency_code: saved.competencyCode } });
    return saved;
  }

  async listCompetencies(organizationId: string, { category, isCore, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (category) where.category = category;
    if (isCore !== undefined) where.isCore = isCore;
    const [items, total] = await this.competencies.findAndCount({ where, order: { createdAt: 'ASC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getCompetency(organizationId: string, id: string) {
    const entity = await this.competencies.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Competency not found');
    return entity;
  }

  async updateCompetency(actor: PmActor, id: string, dto: any) {
    const entity = await this.getCompetency(actor.organization_id, id);
    Object.assign(entity, {
      name: dto.name ?? entity.name,
      category: dto.category ?? entity.category,
      description: dto.description ?? entity.description,
      defaultLevel: dto.default_level ?? entity.defaultLevel,
      isCore: dto.is_core ?? entity.isCore,
      notes: dto.notes ?? entity.notes,
    });
    const saved = await this.competencies.save(entity);
    await this.actor({ actor, action: 'performance.competency.updated', resourceType: 'performance_competency', resourceId: saved.id });
    return saved;
  }

  /* ================= Competency Ratings ================= */

  async createCompetencyRating(actor: PmActor, dto: any) {
    const rating = Math.max(0, Math.min(5, Number(dto.rating)));
    const entity = this.competencyRatings.create({
      organizationId: actor.organization_id,
      employeeId: dto.employee_id,
      cycleId: dto.cycle_id,
      competencyId: dto.competency_id,
      reviewId: dto.review_id ?? null,
      rating,
      comments: dto.comments ?? null,
      evidence: dto.evidence ?? null,
      assessedBy: dto.assessed_by ?? actor.id,
    });
    const saved = await this.competencyRatings.save(entity);
    await this.actor({ actor, action: 'performance.competency_rating.created', resourceType: 'performance_competency_rating', resourceId: saved.id, metadata: { employee_id: dto.employee_id, rating } });
    return saved;
  }

  async listCompetencyRatings(organizationId: string, { employeeId, cycleId, competencyId, page = 1, limit = 20 }: any = {}) {
    const take = Math.min(Math.max(1, Number(limit) || 20), MAX_ROWS);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const where: any = { organizationId };
    if (employeeId) where.employeeId = employeeId;
    if (cycleId) where.cycleId = cycleId;
    if (competencyId) where.competencyId = competencyId;
    const [items, total] = await this.competencyRatings.findAndCount({ where, order: { assessedAt: 'DESC' }, take, skip });
    return { items, total, page: Math.max(1, Number(page)), limit: take, totalPages: Math.ceil(total / take) };
  }

  async getCompetencyRating(organizationId: string, id: string) {
    const entity = await this.competencyRatings.findOne({ where: { organizationId, id } });
    if (!entity) throw new NotFoundException('Competency rating not found');
    return entity;
  }

  async updateCompetencyRating(actor: PmActor, id: string, dto: any) {
    const entity = await this.getCompetencyRating(actor.organization_id, id);
    Object.assign(entity, {
      rating: dto.rating != null ? Math.max(0, Math.min(5, Number(dto.rating))) : entity.rating,
      comments: dto.comments ?? entity.comments,
      evidence: dto.evidence ?? entity.evidence,
      assessedBy: dto.assessed_by ?? entity.assessedBy,
    });
    const saved = await this.competencyRatings.save(entity);
    await this.actor({ actor, action: 'performance.competency_rating.updated', resourceType: 'performance_competency_rating', resourceId: saved.id });
    return saved;
  }

  /* ================= Analytics ================= */

  async reviewStats(organizationId: string, cycleId?: string) {
    const where: any = { organizationId };
    if (cycleId) where.cycleId = cycleId;
    const total = await this.reviews.count({ where });
    const submitted = await this.reviews.count({ where: { ...where, status: 'submitted' } });
    const finalized = await this.reviews.count({ where: { ...where, status: 'finalized' } });
    const reviews = await this.reviews.find({ where, select: ['overallScore'] });
    const scores = reviews.map((r) => Number(r.overallScore || 0));
    return { total, submitted, finalized, draft: total - submitted - finalized, distribution: ratingDistribution({ ratings: scores }) };
  }

  async goalStats(organizationId: string, cycleId?: string) {
    const where: any = { organizationId };
    if (cycleId) where.cycleId = cycleId;
    const total = await this.goals.count({ where });
    const achieved = await this.goals.count({ where: { ...where, status: 'achieved' } });
    const active = await this.goals.count({ where: { ...where, status: 'active' } });
    const goals = await this.goals.find({ where, select: ['currentValue', 'targetValue'] });
    const attainments = goals.map((g) => goalAttainment({ targetValue: Number(g.targetValue || 0), currentValue: Number(g.currentValue || 0) }));
    const avgAttainment = attainments.length > 0 ? round2(attainments.reduce((a, b) => a + b.attainmentPct, 0) / attainments.length) : 0;
    return { total, achieved, active, notAchieved: total - achieved - active, avgAttainmentPct: avgAttainment };
  }

  async nineBoxMatrix(organizationId: string, cycleId?: string) {
    const where: any = { organizationId };
    if (cycleId) where.cycleId = cycleId;
    const reviews = await this.reviews.find({ where, select: ['employeeId', 'overallScore'] });
    const matrix: Array<{ employeeId: string; performance: number; potential: number; box: string; quadrant: string }> = [];
    for (const r of reviews) {
      const perf = Number(r.overallScore || 0);
      const potential = Math.min(5, Math.max(0, perf)); // potential proxy = performance when not separately captured
      const nb = nineBox({ performanceScore: perf, potentialScore: potential });
      matrix.push({ employeeId: r.employeeId, performance: nb.performance, potential: nb.potential, box: nb.box, quadrant: nb.quadrant });
    }
    return { cycleId, total: matrix.length, matrix };
  }
}
