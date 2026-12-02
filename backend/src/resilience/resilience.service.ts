import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

import {
  BcDrill,
  BcIncident,
  BcPlan,
  BcProcess,
  BcRisk,
  BC_CRITICALITIES,
  BC_DRILL_STATUSES,
  BC_INCIDENT_SEVERITIES,
  BC_INCIDENT_STATUSES,
  BC_PLAN_STATUSES,
  BC_PLAN_STRATEGIES,
  BC_PROCESS_STATUSES,
  BC_RISK_CATEGORIES,
  BC_RISK_STATUSES,
} from './entities/resilience.entity';
import {
  CRITICALITY_WEIGHTS,
  buildRiskMatrix,
  daysUntilReview,
  drillConformance,
  inherentRisk,
  planGapScore,
  residualRisk,
  resilienceScore,
  riskBand,
} from './resilience-math.util';

interface Actor {
  id?: string;
  organization_id: string;
  [key: string]: unknown;
}

/**
 * Business continuity planning and operational resilience.
 *
 * Processes declare recovery objectives, risks are scored on a likelihood /
 * impact matrix with control effectiveness, plans are rehearsed through drills
 * with measured recovery times, and real incidents are tracked to closure.
 */
@Injectable()
export class ResilienceService {
  private readonly logger = new Logger(ResilienceService.name);

  constructor(
    @InjectRepository(BcProcess) private readonly processRepo: Repository<BcProcess>,
    @InjectRepository(BcRisk) private readonly riskRepo: Repository<BcRisk>,
    @InjectRepository(BcPlan) private readonly planRepo: Repository<BcPlan>,
    @InjectRepository(BcDrill) private readonly drillRepo: Repository<BcDrill>,
    @InjectRepository(BcIncident) private readonly incidentRepo: Repository<BcIncident>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- summary

  async summary(orgId: string) {
    const [processes, risks, plans, drills, incidents] = await Promise.all([
      this.processRepo.find({ where: { organization_id: orgId } }),
      this.riskRepo.find({ where: { organization_id: orgId } }),
      this.planRepo.find({ where: { organization_id: orgId } }),
      this.drillRepo.find({ where: { organization_id: orgId } }),
      this.incidentRepo.find({ where: { organization_id: orgId } }),
    ]);
    const matrix = buildRiskMatrix(
      risks.map((risk) => ({
        likelihood: Number(risk.likelihood),
        impact: Number(risk.impact),
        control_effectiveness: Number(risk.control_effectiveness),
        status: risk.status,
      })),
    );
    const critical = processes.filter((p) => p.criticality === 'critical' || p.criticality === 'high');
    const covered = critical.filter((p) =>
      plans.some((plan) => plan.process_id === p.id && plan.status === 'active'),
    ).length;
    const passedDrills = drills.filter((drill) => drill.conformance_score >= 100).length;
    const completedDrills = drills.filter((drill) => drill.status === 'completed').length;
    const score = resilienceScore({
      processes: processes.length,
      criticalProcessesWithActivePlans: covered,
      criticalProcesses: critical.length,
      riskMatrix: matrix,
      drillsPassed: passedDrills,
      drillsTotal: completedDrills,
    });
    return {
      processes: processes.length,
      risks: risks.length,
      plans: plans.length,
      drills: drills.length,
      incidents: incidents.length,
      open_incidents: incidents.filter((i) => !['closed', 'recovered'].includes(i.status)).length,
      critical_processes: critical.length,
      covered_critical_processes: covered,
      active_plans: plans.filter((p) => p.status === 'active').length,
      overdue_reviews: plans.filter((p) => {
        const days = daysUntilReview(p.next_review_at);
        return days !== null && days < 0;
      }).length,
      risk_matrix: matrix,
      resilience_score: score,
      posture: score >= 80 ? 'strong' : score >= 60 ? 'adequate' : score >= 40 ? 'at_risk' : 'critical',
      criticality_weights: CRITICALITY_WEIGHTS,
    };
  }

  // -------------------------------------------------------------- processes

  async listProcesses(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) where.status = requireEnum(query.status, 'status', BC_PROCESS_STATUSES);
    if (query.criticality) where.criticality = requireEnum(query.criticality, 'criticality', BC_CRITICALITIES);
    const [items, total] = await this.processRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return { items, total, page: window.page, limit: window.limit, pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async getProcess(orgId: string, id: string) {
    const process = await this.processRepo.findOne({ where: { id, organization_id: orgId } });
    if (!process) throw new NotFoundException('Business process not found');
    return process;
  }

  async createProcess(user: Actor, body: any) {
    requireFields(body, ['code', 'name']);
    const code = requireString(body.code, 'code', { required: true, min: 2, max: 60 })!;
    const created = this.processRepo.create({
      organization_id: user.organization_id,
      code,
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      department: requireString(body.department, 'department', { max: 100 }) ?? '',
      criticality: requireEnum(body.criticality ?? 'medium', 'criticality', BC_CRITICALITIES),
      rto_hours: requireNumber(body.rto_hours, 'rto_hours', { min: 0, max: 8760 }) ?? 24,
      rpo_hours: requireNumber(body.rpo_hours, 'rpo_hours', { min: 0, max: 8760 }) ?? 24,
      impact_per_hour: requireNumber(body.impact_per_hour, 'impact_per_hour', { min: 0 }) ?? 0,
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }) ?? '',
      dependencies: Array.isArray(body.dependencies) ? body.dependencies.map(String) : [],
      status: 'active',
      created_by: user.id ?? null,
    });
    let saved: BcProcess;
    try {
      saved = await this.processRepo.save(created);
    } catch {
      throw new BadRequestException(`Process code "${code}" already exists`);
    }
    await this.log(user, 'bc.process_created', saved.id, { code });
    return saved;
  }

  async updateProcess(user: Actor, id: string, body: any) {
    const process = await this.getProcess(user.organization_id, id);
    if (body.criticality !== undefined) process.criticality = requireEnum(body.criticality, 'criticality', BC_CRITICALITIES);
    if (body.status !== undefined) process.status = requireEnum(body.status, 'status', BC_PROCESS_STATUSES);
    for (const [key, label] of [['name', 'name'], ['department', 'department'], ['owner_name', 'owner_name']] as const) {
      const value = requireString(body[label], label, { max: 200 });
      if (value !== undefined) (process as any)[key] = value;
    }
    for (const key of ['rto_hours', 'rpo_hours', 'impact_per_hour'] as const) {
      const value = requireNumber(body[key], key, { min: 0 });
      if (value !== undefined) (process as any)[key] = value;
    }
    if (Array.isArray(body.dependencies)) process.dependencies = body.dependencies.map(String);
    await this.processRepo.save(process);
    await this.log(user, 'bc.process_updated', process.id, { criticality: process.criticality });
    return process;
  }

  // ------------------------------------------------------------------ risks

  async listRisks(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) where.status = requireEnum(query.status, 'status', BC_RISK_STATUSES);
    if (query.category) where.category = requireEnum(query.category, 'category', BC_RISK_CATEGORIES);
    if (query.band) where.band = requireEnum(query.band, 'band', ['low', 'moderate', 'elevated', 'high', 'critical'] as const);
    const [items, total] = await this.riskRepo.findAndCount({
      where,
      order: { residual_score: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return { items, total, page: window.page, limit: window.limit, pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async getRisk(orgId: string, id: string) {
    const risk = await this.riskRepo.findOne({ where: { id, organization_id: orgId } });
    if (!risk) throw new NotFoundException('Continuity risk not found');
    return risk;
  }

  private scoreRisk(risk: BcRisk): BcRisk {
    risk.inherent_score = inherentRisk(Number(risk.likelihood), Number(risk.impact));
    risk.residual_score = residualRisk(
      Number(risk.likelihood),
      Number(risk.impact),
      Number(risk.control_effectiveness),
    );
    risk.band = riskBand(Number(risk.residual_score));
    return risk;
  }

  async createRisk(user: Actor, body: any) {
    requireFields(body, ['title']);
    const likelihood = Math.round(requireNumber(body.likelihood, 'likelihood', { min: 1, max: 5 }) ?? 3);
    const impact = Math.round(requireNumber(body.impact, 'impact', { min: 1, max: 5 }) ?? 3);
    const control = Math.round(requireNumber(body.control_effectiveness, 'control_effectiveness', { min: 0, max: 100 }) ?? 50);
    const risk = this.riskRepo.create({
      organization_id: user.organization_id,
      title: requireString(body.title, 'title', { required: true, max: 200 })!,
      description: requireString(body.description, 'description', { max: 2000 }) ?? '',
      category: requireEnum(body.category ?? 'operational', 'category', BC_RISK_CATEGORIES),
      likelihood,
      impact,
      control_effectiveness: control,
      inherent_score: 0,
      residual_score: 0,
      band: 'low',
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }) ?? '',
      mitigation_plan: requireString(body.mitigation_plan, 'mitigation_plan', { max: 4000 }) ?? '',
      status: 'identified',
      created_by: user.id ?? null,
    });
    const saved = await this.riskRepo.save(this.scoreRisk(risk));
    await this.log(user, 'bc.risk_created', saved.id, { band: saved.band });
    return saved;
  }

  async updateRisk(user: Actor, id: string, body: any) {
    const risk = await this.getRisk(user.organization_id, id);
    const numeric: Array<[keyof BcRisk, string, number, number]> = [
      ['likelihood', 'likelihood', 1, 5],
      ['impact', 'impact', 1, 5],
      ['control_effectiveness', 'control_effectiveness', 0, 100],
    ];
    for (const [key, label, min, max] of numeric) {
      const value = requireNumber(body[label], label, { min, max });
      if (value !== undefined) (risk as any)[key] = Math.round(value);
    }
    if (body.status !== undefined) risk.status = requireEnum(body.status, 'status', BC_RISK_STATUSES);
    if (body.category !== undefined) risk.category = requireEnum(body.category, 'category', BC_RISK_CATEGORIES);
    for (const [key, label] of [['title', 'title'], ['description', 'description'], ['owner_name', 'owner_name'], ['mitigation_plan', 'mitigation_plan']] as const) {
      const value = requireString(body[label], label, { max: 4000 });
      if (value !== undefined) (risk as any)[key] = value;
    }
    const saved = await this.riskRepo.save(this.scoreRisk(risk));
    await this.log(user, 'bc.risk_updated', saved.id, { band: saved.band, status: saved.status });
    return saved;
  }

  // ------------------------------------------------------------------ plans

  async listPlans(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) where.status = requireEnum(query.status, 'status', BC_PLAN_STATUSES);
    if (query.process_id) where.process_id = query.process_id;
    const [items, total] = await this.planRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    const enriched = items.map((plan) => ({
      ...plan,
      days_to_review: daysUntilReview(plan.next_review_at),
    }));
    return { items: enriched, total, page: window.page, limit: window.limit, pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async getPlan(orgId: string, id: string) {
    const plan = await this.planRepo.findOne({ where: { id, organization_id: orgId } });
    if (!plan) throw new NotFoundException('Continuity plan not found');
    return plan;
  }

  async createPlan(user: Actor, body: any) {
    requireFields(body, ['process_id', 'name']);
    optionalUuid(body.process_id, 'process_id');
    const process = await this.getProcess(user.organization_id, String(body.process_id));
    const plan = this.planRepo.create({
      organization_id: user.organization_id,
      process_id: process.id,
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      strategy: requireEnum(body.strategy ?? 'backup_restore', 'strategy', BC_PLAN_STRATEGIES),
      summary: requireString(body.summary, 'summary', { max: 4000 }) ?? '',
      steps: Array.isArray(body.steps)
        ? body.steps.map((step: any, index: number) => ({
            order: Number(step?.order ?? index + 1),
            instruction: String(step?.instruction ?? ''),
            owner: String(step?.owner ?? ''),
          }))
        : [],
      target_rto_hours: requireNumber(body.target_rto_hours, 'target_rto_hours', { min: 0 }) ?? Number(process.rto_hours),
      target_rpo_hours: requireNumber(body.target_rpo_hours, 'target_rpo_hours', { min: 0 }) ?? Number(process.rpo_hours),
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }) ?? '',
      status: 'draft',
      next_review_at: optionalDate(body.next_review_at, 'next_review_at') ?? null,
      created_by: user.id ?? null,
    });
    const saved = await this.planRepo.save(plan);
    await this.log(user, 'bc.plan_created', saved.id, { process_id: process.id });
    return saved;
  }

  async updatePlanStatus(user: Actor, id: string, status: string) {
    const plan = await this.getPlan(user.organization_id, id);
    const next = requireEnum(status, 'status', BC_PLAN_STATUSES);
    if (next === 'active' && plan.status !== 'approved') {
      throw new BadRequestException('A plan must be approved before it can be activated');
    }
    plan.status = next;
    await this.planRepo.save(plan);
    await this.log(user, 'bc.plan_status_changed', plan.id, { status: next });
    await this.webhooks?.dispatchEvent(user.organization_id, 'bc.plan.status_changed', {
      plan_id: plan.id,
      status: next,
    });
    return plan;
  }

  /** Gap analysis of every process against its best active plan. */
  async gaps(orgId: string) {
    const [processes, plans] = await Promise.all([
      this.processRepo.find({ where: { organization_id: orgId } }),
      this.planRepo.find({ where: { organization_id: orgId, status: 'active' } }),
    ]);
    return processes.map((process) => {
      const plan = plans.find((candidate) => candidate.process_id === process.id);
      if (!plan) {
        return {
          process_id: process.id,
          code: process.code,
          name: process.name,
          criticality: process.criticality,
          covered: false,
          conformance: 0,
          rto_gap_hours: Number(process.rto_hours),
          rpo_gap_hours: Number(process.rpo_hours),
        };
      }
      const conformance = planGapScore({
        criticality: process.criticality,
        process_rto_hours: Number(process.rto_hours),
        process_rpo_hours: Number(process.rpo_hours),
        plan_rto_hours: Number(plan.target_rto_hours),
        plan_rpo_hours: Number(plan.target_rpo_hours),
      });
      return {
        process_id: process.id,
        code: process.code,
        name: process.name,
        criticality: process.criticality,
        covered: true,
        plan_id: plan.id,
        conformance,
        priority_weight: CRITICALITY_WEIGHTS[process.criticality] ?? 0.5,
        normalised_conformance: Math.round(conformance),
        rto_gap_hours: Math.max(0, Number(plan.target_rto_hours) - Number(process.rto_hours)),
        rpo_gap_hours: Math.max(0, Number(plan.target_rpo_hours) - Number(process.rpo_hours)),
      };
    });
  }

  // ----------------------------------------------------------------- drills

  async listDrills(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) where.status = requireEnum(query.status, 'status', BC_DRILL_STATUSES);
    if (query.plan_id) where.plan_id = query.plan_id;
    const [items, total] = await this.drillRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return { items, total, page: window.page, limit: window.limit, pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async scheduleDrill(user: Actor, body: any) {
    requireFields(body, ['plan_id', 'name']);
    optionalUuid(body.plan_id, 'plan_id');
    await this.getPlan(user.organization_id, String(body.plan_id));
    const drill = this.drillRepo.create({
      organization_id: user.organization_id,
      plan_id: String(body.plan_id),
      name: requireString(body.name, 'name', { required: true, max: 200 })!,
      scheduled_at: optionalDate(body.scheduled_at, 'scheduled_at') ?? null,
      status: 'scheduled',
      conformance_score: 0,
      created_by: user.id ?? null,
    });
    const saved = await this.drillRepo.save(drill);
    await this.log(user, 'bc.drill_scheduled', saved.id, { plan_id: saved.plan_id });
    return saved;
  }

  async completeDrill(user: Actor, id: string, body: any) {
    const drill = await this.drillRepo.findOne({ where: { id, organization_id: user.organization_id } });
    if (!drill) throw new NotFoundException('Continuity drill not found');
    if (drill.status === 'completed') throw new BadRequestException('Drill is already completed');
    const actualRto = requireNumber(body?.actual_rto_hours, 'actual_rto_hours', { min: 0, required: true })!;
    const actualRpo = requireNumber(body?.actual_rpo_hours, 'actual_rpo_hours', { min: 0, required: true })!;
    const plan = await this.getPlan(user.organization_id, drill.plan_id);
    const result = drillConformance(
      actualRto,
      actualRpo,
      Number(plan.target_rto_hours),
      Number(plan.target_rpo_hours),
    );
    drill.actual_rto_hours = actualRto;
    drill.actual_rpo_hours = actualRpo;
    drill.conformance_score = result.score;
    drill.status = result.passed ? 'completed' : 'failed';
    drill.completed_at = new Date();
    drill.findings = Array.isArray(body?.findings) ? body.findings.map(String) : [];
    await this.drillRepo.save(drill);
    await this.log(user, 'bc.drill_completed', drill.id, { passed: result.passed, score: result.score });
    await this.webhooks?.dispatchEvent(user.organization_id, 'bc.drill.completed', {
      drill_id: drill.id,
      passed: result.passed,
    });
    return { ...drill, passed: result.passed, target_rto_hours: plan.target_rto_hours, target_rpo_hours: plan.target_rpo_hours };
  }

  // -------------------------------------------------------------- incidents

  async listIncidents(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) where.status = requireEnum(query.status, 'status', BC_INCIDENT_STATUSES);
    if (query.severity) where.severity = requireEnum(query.severity, 'severity', BC_INCIDENT_SEVERITIES);
    const [items, total] = await this.incidentRepo.findAndCount({
      where,
      order: { started_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    return { items, total, page: window.page, limit: window.limit, pages: Math.max(1, Math.ceil(total / window.limit)) };
  }

  async reportIncident(user: Actor, body: any) {
    requireFields(body, ['title']);
    if (body.process_id) optionalUuid(body.process_id, 'process_id');
    if (body.plan_id) optionalUuid(body.plan_id, 'plan_id');
    const incident = this.incidentRepo.create({
      organization_id: user.organization_id,
      title: requireString(body.title, 'title', { required: true, max: 200 })!,
      description: requireString(body.description, 'description', { max: 4000 }) ?? '',
      severity: requireEnum(body.severity ?? 'sev3', 'severity', BC_INCIDENT_SEVERITIES),
      process_id: body.process_id || null,
      plan_id: body.plan_id || null,
      status: 'open',
      started_at: optionalDate(body.started_at, 'started_at') ?? new Date(),
      timeline: [{ at: new Date().toISOString(), note: 'Incident reported', actor: String(user.id ?? 'system') }],
      created_by: user.id ?? null,
    });
    const saved = await this.incidentRepo.save(incident);
    await this.log(user, 'bc.incident_reported', saved.id, { severity: saved.severity });
    await this.webhooks?.dispatchEvent(user.organization_id, 'bc.incident.reported', {
      incident_id: saved.id,
      severity: saved.severity,
    });
    return saved;
  }

  async updateIncident(user: Actor, id: string, body: any) {
    const incident = await this.incidentRepo.findOne({ where: { id, organization_id: user.organization_id } });
    if (!incident) throw new NotFoundException('Continuity incident not found');
    if (body.status !== undefined) {
      const status = requireEnum(body.status, 'status', BC_INCIDENT_STATUSES);
      const transitions: Record<string, string[]> = {
        open: ['contained', 'closed'],
        contained: ['recovered', 'postmortem'],
        recovered: ['postmortem', 'closed'],
        postmortem: ['closed'],
        closed: [],
      };
      if (!transitions[incident.status].includes(status)) {
        throw new BadRequestException(`Cannot move incident from ${incident.status} to ${status}`);
      }
      incident.status = status;
      if (status === 'recovered' || status === 'closed') incident.resolved_at = new Date();
    }
    if (body.severity !== undefined) incident.severity = requireEnum(body.severity, 'severity', BC_INCIDENT_SEVERITIES);
    for (const [key, label] of [['impact_summary', 'impact_summary'], ['root_cause', 'root_cause']] as const) {
      const value = requireString(body[label], label, { max: 4000 });
      if (value !== undefined) (incident as any)[key] = value;
    }
    const note = requireString(body.note, 'note', { max: 1000 });
    if (note) {
      incident.timeline = [
        ...(incident.timeline ?? []),
        { at: new Date().toISOString(), note, actor: String(user.id ?? 'system') },
      ];
    }
    await this.incidentRepo.save(incident);
    await this.log(user, 'bc.incident_updated', incident.id, { status: incident.status });
    return incident;
  }

  private async log(user: Actor, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action,
      resource_type: 'business_continuity',
      resource_id: resourceId,
      metadata,
    });
  }
}
