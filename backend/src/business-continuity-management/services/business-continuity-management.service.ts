import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import {
  BcmPlan,
  BcmPlanStatus,
} from '../entities/bcm-plan.entity';
import {
  BIA_IMPACT_WEIGHTS,
  BcmCriticality,
  BcmImpactAnalysis,
  RTO_RPO_BY_CRITICALITY,
} from '../entities/bcm-impact-analysis.entity';
import {
  BcmExercise,
  BcmExerciseStatus,
  BcmExerciseType,
} from '../entities/bcm-exercise.entity';
import {
  BcmIncident,
  BcmIncidentSeverity,
  BcmIncidentStatus,
} from '../entities/bcm-incident.entity';
import {
  CompleteExerciseDto,
  CreateBcmPlanDto,
  CreateBiaDto,
  CreateExerciseDto,
  CreateIncidentDto,
  ListBcmPlansDto,
  ResolveIncidentDto,
  TransitionPlanDto,
  UpdateBcmPlanDto,
  UpdateBiaDto,
  UpdateIncidentDto,
} from '../dto';

const PLAN_TRANSITIONS: Record<BcmPlanStatus, BcmPlanStatus[]> = {
  [BcmPlanStatus.DRAFT]: [BcmPlanStatus.ASSESSMENT],
  [BcmPlanStatus.ASSESSMENT]: [BcmPlanStatus.APPROVED, BcmPlanStatus.DRAFT],
  [BcmPlanStatus.APPROVED]: [BcmPlanStatus.ACTIVE, BcmPlanStatus.UNDER_REVIEW],
  [BcmPlanStatus.ACTIVE]: [BcmPlanStatus.EXERCISE_DUE, BcmPlanStatus.UNDER_REVIEW],
  [BcmPlanStatus.EXERCISE_DUE]: [BcmPlanStatus.ACTIVE, BcmPlanStatus.UNDER_REVIEW],
  [BcmPlanStatus.UNDER_REVIEW]: [BcmPlanStatus.ACTIVE, BcmPlanStatus.APPROVED, BcmPlanStatus.RETIRED],
  [BcmPlanStatus.RETIRED]: [],
};

const EXERCISE_INTERVAL_DAYS: Record<BcmCriticality, number> = {
  [BcmCriticality.CRITICAL]: 90,
  [BcmCriticality.HIGH]: 180,
  [BcmCriticality.MEDIUM]: 365,
  [BcmCriticality.LOW]: 545,
};

@Injectable()
export class BusinessContinuityManagementService {
  constructor(
    @InjectRepository(BcmPlan) private readonly planRepo: Repository<BcmPlan>,
    @InjectRepository(BcmImpactAnalysis) private readonly biaRepo: Repository<BcmImpactAnalysis>,
    @InjectRepository(BcmExercise) private readonly exerciseRepo: Repository<BcmExercise>,
    @InjectRepository(BcmIncident) private readonly incidentRepo: Repository<BcmIncident>,
  ) {}

  // ---------- helpers ----------

  private clamp(value: number, min = 0, max = 100): number {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }

  computeCriticalityScore(scores: Record<string, number> = {}): number {
    let total = 0;
    let applied = 0;
    for (const [dimension, weight] of Object.entries(BIA_IMPACT_WEIGHTS)) {
      const raw = scores[dimension];
      if (typeof raw === 'number' && !isNaN(raw)) {
        total += this.clamp(raw) * weight;
        applied += weight;
      }
    }
    if (applied === 0) return 0;
    return Number((total / applied).toFixed(2));
  }

  criticalityFromScore(score: number): BcmCriticality {
    if (score >= 75) return BcmCriticality.CRITICAL;
    if (score >= 50) return BcmCriticality.HIGH;
    if (score >= 25) return BcmCriticality.MEDIUM;
    return BcmCriticality.LOW;
  }

  async findPlanOrFail(organizationId: string, id: string): Promise<BcmPlan> {
    const plan = await this.planRepo.findOne({ where: { id, organizationId, archived: false } });
    if (!plan) throw new NotFoundException(`Continuity plan ${id} not found`);
    return plan;
  }

  private async recalcPlanHealth(organizationId: string, planId: string): Promise<void> {
    const plan = await this.planRepo.findOne({ where: { id: planId, organizationId } });
    if (!plan) return;
    const [bias, exercises, openIncidents] = await Promise.all([
      this.biaRepo.find({ where: { organizationId, planId } }),
      this.exerciseRepo.find({ where: { organizationId, planId } }),
      this.incidentRepo.count({
        where: { organizationId, planId, status: In([BcmIncidentStatus.DECLARED, BcmIncidentStatus.ASSESSING, BcmIncidentStatus.RESPONDING, BcmIncidentStatus.RECOVERING]) },
      }),
    ]);
    const covered = new Set(bias.map((b) => b.processName)).size;
    const coverageScore = Math.min(30, covered * 10);
    const strategyScore = bias.length
      ? (bias.filter((b) => (b.recoveryStrategies?.length ?? 0) > 0).length / bias.length) * 25
      : 0;
    const latestExercise = exercises
      .filter((e) => e.status === BcmExerciseStatus.COMPLETED)
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))[0];
    let exerciseScore = 10;
    if (latestExercise) {
      const ageDays = (Date.now() - (latestExercise.completedAt?.getTime() ?? Date.now())) / 86400000;
      exerciseScore = ageDays <= 180 ? 25 : ageDays <= 365 ? 18 : ageDays <= 540 ? 10 : 0;
    }
    const criticalBias = bias.filter((b) => b.criticality === BcmCriticality.CRITICAL).length;
    const approvalBonus = plan.status === BcmPlanStatus.ACTIVE || plan.status === BcmPlanStatus.APPROVED ? 20 : 0;
    const health = this.clamp(coverageScore + strategyScore + exerciseScore + approvalBonus - openIncidents * 8 - criticalBias * 3);
    await this.planRepo.update({ id: planId, organizationId }, { healthScore: health });
  }

  // ---------- plans ----------

  async createPlan(organizationId: string, dto: CreateBcmPlanDto, userId: string): Promise<BcmPlan> {
    const plan = this.planRepo.create({
      organizationId,
      createdById: userId,
      planCode: `BCP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      name: dto.name,
      scope: dto.scope,
      owner: dto.owner,
      department: dto.department,
      status: BcmPlanStatus.DRAFT,
      approvedBy: undefined,
      approvedAt: undefined,
      lastExercisedAt: undefined,
      nextExerciseDue: undefined,
      healthScore: 0,
      archived: false,
    });
    return this.planRepo.save(plan);
  }

  async listPlans(organizationId: string, query: ListBcmPlansDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const qb = this.planRepo.createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.archived = false')
      .orderBy('p.healthScore', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) qb.andWhere('(LOWER(p.name) ILIKE :s OR LOWER(p.planCode) ILIKE :s)', { s: `%${query.search}%` });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getPlan(organizationId: string, id: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    const [impactAnalyses, exercises, incidents] = await Promise.all([
      this.biaRepo.find({ where: { organizationId, planId: id }, order: { criticalityScore: 'DESC' } }),
      this.exerciseRepo.find({ where: { organizationId, planId: id }, order: { createdAt: 'DESC' } }),
      this.incidentRepo.find({ where: { organizationId, planId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...plan, impactAnalyses, exercises, incidents };
  }

  async updatePlan(organizationId: string, id: string, dto: UpdateBcmPlanDto) {
    const plan = await this.findPlanOrFail(organizationId, id);
    if (dto.status && dto.status !== plan.status) {
      this.assertTransition(plan.status, dto.status);
      plan.status = dto.status;
    }
    if (dto.name) plan.name = dto.name;
    if (dto.scope !== undefined) plan.scope = dto.scope;
    if (dto.owner) plan.owner = dto.owner;
    if (dto.department) plan.department = dto.department;
    return this.planRepo.save(plan);
  }

  private assertTransition(from: BcmPlanStatus, to: BcmPlanStatus) {
    const allowed = PLAN_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(`Invalid plan transition from ${from} to ${to}`);
    }
  }

  async transitionPlan(organizationId: string, id: string, dto: TransitionPlanDto, userId?: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    this.assertTransition(plan.status, dto.status);
    if (dto.status === BcmPlanStatus.APPROVED) {
      const bias = await this.biaRepo.count({ where: { organizationId, planId: id } });
      if (bias === 0) {
        throw new BadRequestException('A continuity plan requires at least one business impact analysis before approval');
      }
      plan.approvedBy = userId;
      plan.approvedAt = new Date();
    }
    plan.status = dto.status;
    const saved = await this.planRepo.save(plan);
    await this.recalcPlanHealth(organizationId, id);
    return saved;
  }

  async archivePlan(organizationId: string, id: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    plan.archived = true;
    return this.planRepo.save(plan);
  }

  // ---------- impact analysis ----------

  async createBia(organizationId: string, planId: string, dto: CreateBiaDto) {
    await this.findPlanOrFail(organizationId, planId);
    const criticalityScore = this.computeCriticalityScore(dto.impactScores);
    const criticality = dto.criticality ?? this.criticalityFromScore(criticalityScore);
    const defaults = RTO_RPO_BY_CRITICALITY[criticality];
    const strategyCoverage = dto.recoveryStrategies?.length ? 25 : 0;
    const biaScore = this.clamp(criticalityScore * 0.7 + strategyCoverage + (dto.dependencies?.length ? 5 : 0));
    const bia = this.biaRepo.create({
      organizationId,
      planId,
      processName: dto.processName,
      description: dto.description,
      criticality,
      impactScores: dto.impactScores ?? {},
      criticalityScore,
      biaScore,
      rtoHours: dto.rtoHours ?? defaults.rtoHours,
      rpoHours: dto.rpoHours ?? defaults.rpoHours,
      maxTolerableDowntimeHours: dto.maxTolerableDowntimeHours ?? defaults.rtoHours * 2,
      dependencies: dto.dependencies ?? [],
      recoveryStrategies: dto.recoveryStrategies ?? [],
      owner: dto.owner,
    });
    const saved = await this.biaRepo.save(bia);
    await this.recalcPlanHealth(organizationId, planId);
    return saved;
  }

  async listBias(organizationId: string, planId: string) {
    await this.findPlanOrFail(organizationId, planId);
    const data = await this.biaRepo.find({ where: { organizationId, planId }, order: { criticalityScore: 'DESC' } });
    return { data, total: data.length };
  }

  async updateBia(organizationId: string, planId: string, biaId: string, dto: UpdateBiaDto) {
    await this.findPlanOrFail(organizationId, planId);
    const bia = await this.biaRepo.findOne({ where: { id: biaId, organizationId, planId } });
    if (!bia) throw new NotFoundException(`Impact analysis ${biaId} not found`);
    if (dto.impactScores) {
      bia.impactScores = dto.impactScores;
      bia.criticalityScore = this.computeCriticalityScore(dto.impactScores);
      bia.criticality = this.criticalityFromScore(bia.criticalityScore);
    }
    if (dto.criticality) bia.criticality = dto.criticality;
    if (dto.processName) bia.processName = dto.processName;
    if (dto.description !== undefined) bia.description = dto.description;
    if (dto.rtoHours !== undefined) bia.rtoHours = dto.rtoHours;
    if (dto.rpoHours !== undefined) bia.rpoHours = dto.rpoHours;
    if (dto.dependencies) bia.dependencies = dto.dependencies;
    if (dto.recoveryStrategies) bia.recoveryStrategies = dto.recoveryStrategies;
    if (dto.owner) bia.owner = dto.owner;
    const strategyCoverage = bia.recoveryStrategies?.length ? 25 : 0;
    bia.biaScore = this.clamp(bia.criticalityScore * 0.7 + strategyCoverage + (bia.dependencies?.length ? 5 : 0));
    const saved = await this.biaRepo.save(bia);
    await this.recalcPlanHealth(organizationId, planId);
    return saved;
  }

  async criticalProcesses(organizationId: string) {
    const data = await this.biaRepo.find({
      where: { organizationId, criticality: In([BcmCriticality.CRITICAL, BcmCriticality.HIGH]) },
      order: { criticalityScore: 'DESC' },
      take: 50,
    });
    return { data, total: data.length };
  }

  // ---------- exercises ----------

  async createExercise(organizationId: string, planId: string, dto: CreateExerciseDto) {
    await this.findPlanOrFail(organizationId, planId);
    const exercise = this.exerciseRepo.create({
      organizationId,
      planId,
      type: dto.type,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined,
      durationMinutes: dto.durationMinutes ?? 60,
      participants: dto.participants ?? [],
      objectives: dto.objectives ?? [],
      status: BcmExerciseStatus.PLANNED,
      completedAt: undefined,
      results: {},
      findings: [],
      successRate: 0,
      score: 0,
      lessonsLearned: undefined,
    });
    return this.exerciseRepo.save(exercise);
  }

  async listExercises(organizationId: string, planId?: string) {
    const where: any = { organizationId };
    if (planId) where.planId = planId;
    const data = await this.exerciseRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async completeExercise(organizationId: string, planId: string, exerciseId: string, dto: CompleteExerciseDto) {
    await this.findPlanOrFail(organizationId, planId);
    const exercise = await this.exerciseRepo.findOne({ where: { id: exerciseId, organizationId, planId } });
    if (!exercise) throw new NotFoundException(`Exercise ${exerciseId} not found`);
    if (exercise.status === BcmExerciseStatus.COMPLETED) {
      throw new BadRequestException('Exercise already completed');
    }
    const objectiveCount = exercise.objectives?.length ?? 0;
    const results = dto.results ?? {};
    const metObjectives = typeof results.objectivesMet === 'number'
      ? results.objectivesMet
      : objectiveCount;
    const successRate = objectiveCount ? this.clamp((metObjectives / objectiveCount) * 100) : (dto.status === BcmExerciseStatus.CANCELLED ? 0 : 100);
    const allowed = dto.allowedMinutes ?? exercise.durationMinutes;
    const actualMinutes = typeof results.actualMinutes === 'number' ? results.actualMinutes : allowed;
    const timePenalty = allowed > 0 ? this.clamp(((actualMinutes - allowed) / allowed) * 100, 0, 30) : 0;
    const score = this.clamp(successRate - timePenalty);
    exercise.status = dto.status ?? BcmExerciseStatus.COMPLETED;
    exercise.completedAt = new Date();
    exercise.results = { ...results, actualMinutes, allowedMinutes: allowed, objectivesMet: metObjectives };
    exercise.findings = dto.findings ?? exercise.findings ?? [];
    exercise.successRate = successRate;
    exercise.score = score;
    exercise.lessonsLearned = dto.lessonsLearned ?? exercise.lessonsLearned;
    const saved = await this.exerciseRepo.save(exercise);

    if (saved.status === BcmExerciseStatus.COMPLETED) {
      const bias = await this.biaRepo.find({ where: { organizationId, planId } });
      const worstCriticality = bias.reduce<BcmCriticality>((acc, b) => {
        const order = [BcmCriticality.LOW, BcmCriticality.MEDIUM, BcmCriticality.HIGH, BcmCriticality.CRITICAL];
        return order.indexOf(b.criticality) > order.indexOf(acc) ? b.criticality : acc;
      }, BcmCriticality.LOW);
      const interval = EXERCISE_INTERVAL_DAYS[worstCriticality];
      await this.planRepo.update({ id: planId, organizationId }, {
        lastExercisedAt: saved.completedAt,
        nextExerciseDue: new Date(saved.completedAt.getTime() + interval * 86400000),
        status: BcmPlanStatus.ACTIVE,
      });
      await this.recalcPlanHealth(organizationId, planId);
    }
    return saved;
  }

  async overdue(organizationId: string) {
    const now = new Date();
    const [plans, exercises] = await Promise.all([
      this.planRepo.find({ where: { organizationId, archived: false, nextExerciseDue: LessThan(now) }, take: 50 }),
      this.exerciseRepo.find({ where: { organizationId, status: BcmExerciseStatus.PLANNED }, order: { scheduledAt: 'ASC' }, take: 50 }),
    ]);
    return { overduePlans: plans, pendingExercises: exercises, total: plans.length + exercises.length };
  }

  // ---------- incidents ----------

  async declareIncident(organizationId: string, planId: string, dto: CreateIncidentDto) {
    await this.findPlanOrFail(organizationId, planId);
    const incident = this.incidentRepo.create({
      organizationId,
      planId,
      incidentCode: `BCI-${Date.now().toString(36).toUpperCase()}`,
      title: dto.title,
      severity: dto.severity ?? BcmIncidentSeverity.SEV3,
      status: BcmIncidentStatus.DECLARED,
      declaredAt: new Date(),
      activationReason: dto.activationReason,
      impact: dto.impact ?? {},
      recoveryActions: [],
      rtoAchievedHours: 0,
      dataLossHours: 0,
      postIncidentReview: {},
    });
    const saved = await this.incidentRepo.save(incident);
    await this.planRepo.update({ id: planId, organizationId }, { status: BcmPlanStatus.UNDER_REVIEW });
    await this.recalcPlanHealth(organizationId, planId);
    return saved;
  }

  async listIncidents(organizationId: string, planId?: string) {
    const where: any = { organizationId };
    if (planId) where.planId = planId;
    const data = await this.incidentRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async updateIncident(organizationId: string, incidentId: string, dto: UpdateIncidentDto) {
    const incident = await this.incidentRepo.findOne({ where: { id: incidentId, organizationId } });
    if (!incident) throw new NotFoundException(`Incident ${incidentId} not found`);
    if (dto.status) incident.status = dto.status;
    if (dto.severity) incident.severity = dto.severity;
    if (dto.title) incident.title = dto.title;
    if (dto.impact) incident.impact = dto.impact;
    return this.incidentRepo.save(incident);
  }

  async resolveIncident(organizationId: string, incidentId: string, dto: ResolveIncidentDto) {
    const incident = await this.incidentRepo.findOne({ where: { id: incidentId, organizationId } });
    if (!incident) throw new NotFoundException(`Incident ${incidentId} not found`);
    if (incident.status === BcmIncidentStatus.RESOLVED) {
      throw new BadRequestException('Incident already resolved');
    }
    const bias = await this.biaRepo.find({ where: { organizationId, planId: incident.planId }, order: { criticalityScore: 'DESC' } });
    const target = bias[0];
    incident.rtoAchievedHours = dto.rtoAchievedHours ?? 0;
    incident.dataLossHours = dto.dataLossHours ?? 0;
    incident.recoveryActions = dto.recoveryActions ?? incident.recoveryActions ?? [];
    incident.postIncidentReview = {
      ...(dto.postIncidentReview ?? {}),
      rtoTargetHours: target?.rtoHours ?? null,
      rtoMet: target ? incident.rtoAchievedHours <= target.rtoHours : null,
      rpoTargetHours: target?.rpoHours ?? null,
      dataLossMet: target ? incident.dataLossHours <= target.rpoHours : null,
    };
    incident.status = BcmIncidentStatus.RESOLVED;
    incident.resolvedAt = new Date();
    const saved = await this.incidentRepo.save(incident);
    await this.recalcPlanHealth(organizationId, incident.planId);
    return saved;
  }

  // ---------- summary ----------

  async summary(organizationId: string) {
    const [total, active, byStatusRaw, biases, exercises, openIncidents, avgHealth] = await Promise.all([
      this.planRepo.count({ where: { organizationId, archived: false } }),
      this.planRepo.count({ where: { organizationId, archived: false, status: In([BcmPlanStatus.ACTIVE, BcmPlanStatus.APPROVED]) } }),
      this.planRepo.createQueryBuilder('p').select('p.status', 'status').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.status').getRawMany(),
      this.biaRepo.find({ where: { organizationId } }),
      this.exerciseRepo.find({ where: { organizationId } }),
      this.incidentRepo.count({
        where: { organizationId, status: In([BcmIncidentStatus.DECLARED, BcmIncidentStatus.ASSESSING, BcmIncidentStatus.RESPONDING, BcmIncidentStatus.RECOVERING]) },
      }),
      this.planRepo.createQueryBuilder('p').select('AVG(p.healthScore)', 'avg')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).getRawOne(),
    ]);
    const byCriticality: Record<string, number> = {};
    for (const b of biases) byCriticality[b.criticality] = (byCriticality[b.criticality] ?? 0) + 1;
    const completedExercises = exercises.filter((e) => e.status === BcmExerciseStatus.COMPLETED);
    return {
      totalPlans: total,
      activePlans: active,
      byStatus: Object.fromEntries(byStatusRaw.map((r) => [r.status, Number(r.count)])),
      totalProcesses: biases.length,
      byCriticality,
      totalExercises: exercises.length,
      completedExercises: completedExercises.length,
      averageExerciseScore: completedExercises.length
        ? Number((completedExercises.reduce((s, e) => s + Number(e.score), 0) / completedExercises.length).toFixed(2))
        : 0,
      openIncidents,
      averageHealthScore: Number(avgHealth?.avg ?? 0).toFixed(2),
    };
  }
}
