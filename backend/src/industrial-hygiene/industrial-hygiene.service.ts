import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  pickDefined,
  requireBoolean,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  IH_AGENT_SOURCES,
  IH_AGENT_STATUSES,
  IH_AGENT_TYPES,
  IH_ASSESSMENT_STATUSES,
  IH_CONTROL_HIERARCHY,
  IH_CONTROL_STATUSES,
  IH_EXPOSURE_ROUTES,
  IH_FIT_TEST_STATUSES,
  IH_FIT_TEST_TYPES,
  IH_INCIDENT_STATUSES,
  IH_INCIDENT_TYPES,
  IH_PLAN_STATUSES,
  IH_RISK_RATINGS,
  IH_SAMPLE_STATUSES,
  IH_UNITS,
  IhAgent,
  IhAgentStatus,
  IhAgentType,
  IhControlMeasure,
  IhExposureAssessment,
  IhFitTest,
  IhIncidentExposure,
  IhSample,
  IhSamplingPlan,
  type IhAgentSource,
  type IhExposureRoute,
  type IhFitTestStatus,
  type IhFitTestType,
  type IhIncidentStatus,
  type IhIncidentType,
  type IhPlanStatus,
  type IhRiskRating,
  type IhSampleStatus,
} from './entities';
import {
  controlEffectiveness,
  durationFromWindow,
  exposureIndex,
  fitTestExpiry,
  planOverdue,
  riskBand,
  round2,
  sampleValidity,
  segGroupAverage,
  stelExceeded,
  ceilingExceeded,
  timeWeightedAverage,
} from './industrial-hygiene-math.util';

const MAX_ROWS = 500;
const GAS_STALE_DAYS = 3;

export interface IhActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Industrial hygiene and exposure monitoring engine: hazardous agents with
 * ACGIH TLV / OSHA PEL / EU OEL limits, sampling plans, exposure samples with
 * server-computed indices, assessments driven by the control hierarchy,
 * engineering/administrative/PPE controls with residual indices, respirator
 * fit tests with clearance expiry, and acute exposure incidents. All reads and
 * writes are scoped to the caller's organisation.
 */
@Injectable()
export class IndustrialHygieneService {
  private readonly logger = new Logger(IndustrialHygieneService.name);

  constructor(
    @InjectRepository(IhAgent)
    private readonly agents: Repository<IhAgent>,
    @InjectRepository(IhSamplingPlan)
    private readonly plans: Repository<IhSamplingPlan>,
    @InjectRepository(IhSample)
    private readonly samples: Repository<IhSample>,
    @InjectRepository(IhExposureAssessment)
    private readonly assessments: Repository<IhExposureAssessment>,
    @InjectRepository(IhControlMeasure)
    private readonly controls: Repository<IhControlMeasure>,
    @InjectRepository(IhFitTest)
    private readonly fitTests: Repository<IhFitTest>,
    @InjectRepository(IhIncidentExposure)
    private readonly incidents: Repository<IhIncidentExposure>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Industrial hygiene event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDate(value: Date | string | null | undefined): string | null {
    if (value === null || value === undefined || value === '') return null;
    if (value instanceof Date) {
      return Number.isFinite(value.getTime())
        ? value.toISOString().slice(0, 10)
        : null;
    }
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime())
      ? parsed.toISOString().slice(0, 10)
      : String(value);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async loadAgent(
    organizationId: string,
    agentId: string,
  ): Promise<IhAgent> {
    const agent = await this.agents.findOne({
      where: { organization_id: organizationId, id: agentId },
    });
    if (!agent) throw new NotFoundException('Hazardous agent not found');
    return agent;
  }

  private async loadPlan(
    organizationId: string,
    planId: string,
  ): Promise<IhSamplingPlan> {
    const plan = await this.plans.findOne({
      where: { organization_id: organizationId, id: planId },
    });
    if (!plan) throw new NotFoundException('Sampling plan not found');
    return plan;
  }

  private async loadSample(
    organizationId: string,
    sampleId: string,
  ): Promise<IhSample> {
    const sample = await this.samples.findOne({
      where: { organization_id: organizationId, id: sampleId },
    });
    if (!sample) throw new NotFoundException('Exposure sample not found');
    return sample;
  }

  private async loadAssessment(
    organizationId: string,
    assessmentId: string,
  ): Promise<IhExposureAssessment> {
    const assessment = await this.assessments.findOne({
      where: { organization_id: organizationId, id: assessmentId },
    });
    if (!assessment) throw new NotFoundException('Exposure assessment not found');
    return assessment;
  }

  private async loadControl(
    organizationId: string,
    controlId: string,
  ): Promise<IhControlMeasure> {
    const control = await this.controls.findOne({
      where: { organization_id: organizationId, id: controlId },
    });
    if (!control) throw new NotFoundException('Control measure not found');
    return control;
  }

  private async loadFitTest(
    organizationId: string,
    fitTestId: string,
  ): Promise<IhFitTest> {
    const row = await this.fitTests.findOne({
      where: { organization_id: organizationId, id: fitTestId },
    });
    if (!row) throw new NotFoundException('Fit test not found');
    return row;
  }

  private async loadIncident(
    organizationId: string,
    incidentId: string,
  ): Promise<IhIncidentExposure> {
    const row = await this.incidents.findOne({
      where: { organization_id: organizationId, id: incidentId },
    });
    if (!row) throw new NotFoundException('Exposure incident not found');
    return row;
  }

  // ------------------------------------------------------------------
  // Agents
  // ------------------------------------------------------------------

  async listAgents(
    organizationId: string,
    filters: {
      status?: IhAgentStatus;
      agentType?: IhAgentType;
      source?: IhAgentSource;
      exposureRoute?: IhExposureRoute;
      carcinogen?: string;
      sensitizer?: string;
    } = {},
  ): Promise<IhAgent[]> {
    const qb = this.agents
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId })
      .orderBy('a.name', 'ASC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.agentType) {
      qb.andWhere('a.agent_type = :agentType', { agentType: filters.agentType });
    }
    if (filters.source) {
      qb.andWhere('a.source = :source', { source: filters.source });
    }
    if (filters.exposureRoute) {
      qb.andWhere('a.exposure_route = :route', { route: filters.exposureRoute });
    }
    if (filters.carcinogen === 'true' || filters.carcinogen === '1') {
      qb.andWhere('a.is_carcinogen = TRUE');
    }
    if (filters.sensitizer === 'true' || filters.sensitizer === '1') {
      qb.andWhere('a.is_sensitizer = TRUE');
    }
    return qb.getMany();
  }

  async getAgent(organizationId: string, agentId: string): Promise<IhAgent> {
    return this.loadAgent(organizationId, agentId);
  }

  async createAgent(actor: IhActor, body: LooseBody): Promise<IhAgent> {
    requireFields(body, ['code', 'name', 'agent_type'], 'agent');
    const code = requireString(body.code, 'code', {
      min: 2,
      max: 40,
      required: true,
    })!;
    const existing = await this.agents.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (existing) {
      throw new ConflictException(`Agent ${code} already exists`);
    }
    const tlvTwa = requireNumber(body.tlv_twa, 'tlv_twa', { min: 0 }) ?? 0;
    if (tlvTwa <= 0) {
      throw new BadRequestException(
        'A TLV-TWA limit is required to compute exposure indices',
      );
    }
    const agent = this.agents.create({
      organization_id: actor.organization_id,
      code,
      name: requireString(body.name, 'name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      cas_number: requireString(body.cas_number, 'cas_number', { max: 40 }),
      agent_type: requireEnum(body.agent_type, 'agent_type', IH_AGENT_TYPES) as IhAgentType,
      exposure_route: requireEnum(
        body.exposure_route ?? 'inhalation',
        'exposure_route',
        IH_EXPOSURE_ROUTES,
      ),
      tlv_twa: tlvTwa,
      tlv_stel: requireNumber(body.tlv_stel, 'tlv_stel', { min: 0 }) ?? 0,
      tlv_ceiling: requireNumber(body.tlv_ceiling, 'tlv_ceiling', { min: 0 }) ?? 0,
      oel_limit: requireNumber(body.oel_limit, 'oel_limit', { min: 0 }) ?? tlvTwa,
      unit: requireEnum(body.unit ?? 'mg_m3', 'unit', IH_UNITS),
      is_carcinogen: requireBoolean(body.is_carcinogen, false),
      is_sensitizer: requireBoolean(body.is_sensitizer, false),
      skin_notation: requireBoolean(body.skin_notation, false),
      source: requireEnum(body.source ?? 'ACGIH', 'source', IH_AGENT_SOURCES) as IhAgentSource,
      synopsis: requireString(body.synopsis, 'synopsis', { max: 4000 }),
      status: 'active',
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.agents.save(agent);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.agent.created',
      resource_type: 'ih_agent',
      resource_id: saved.id,
      metadata: { code, agent_type: saved.agent_type },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.agent.created', {
      agent_id: saved.id,
      code,
    });
    return saved;
  }

  async updateAgent(
    actor: IhActor,
    agentId: string,
    body: LooseBody,
  ): Promise<IhAgent> {
    const agent = await this.loadAgent(actor.organization_id, agentId);
    if (body.tlv_twa !== undefined) {
      requireNumber(body.tlv_twa, 'tlv_twa', { min: 0 });
    }
    const patch = pickDefined<IhAgent>(body, [
      'name',
      'cas_number',
      'agent_type',
      'exposure_route',
      'tlv_twa',
      'tlv_stel',
      'tlv_ceiling',
      'oel_limit',
      'unit',
      'is_carcinogen',
      'is_sensitizer',
      'skin_notation',
      'source',
      'synopsis',
      'notes',
    ]);
    if (
      patch.tlv_twa !== undefined &&
      (Number(patch.tlv_twa) || 0) <= 0
    ) {
      throw new BadRequestException('tlv_twa must be greater than zero');
    }
    Object.assign(agent, patch);
    const saved = await this.agents.save(agent);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.agent.updated',
      resource_type: 'ih_agent',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.agent.updated', {
      agent_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async transitionAgent(
    actor: IhActor,
    agentId: string,
    status: string,
  ): Promise<IhAgent> {
    const agent = await this.loadAgent(actor.organization_id, agentId);
    const next = requireEnum(status, 'status', IH_AGENT_STATUSES) as IhAgentStatus;
    const allowed: Record<string, string[]> = {
      active: ['under_review', 'archived'],
      under_review: ['active', 'archived'],
      archived: [],
    };
    if (!(allowed[agent.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move an agent from ${agent.status} to ${next}`,
      );
    }
    agent.status = next;
    const saved = await this.agents.save(agent);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.agent.transitioned',
      resource_type: 'ih_agent',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.agent.transitioned', {
      agent_id: saved.id,
      to: next,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Sampling plans
  // ------------------------------------------------------------------

  async listPlans(
    organizationId: string,
    filters: {
      status?: IhPlanStatus;
      agentId?: string;
      assignedTo?: string;
      area?: string;
      department?: string;
      overdueOnly?: boolean;
    } = {},
  ): Promise<IhSamplingPlan[]> {
    const qb = this.plans
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId })
      .orderBy('p.next_due_date', 'ASC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.agentId) {
      qb.andWhere('p.agent_id = :agentId', { agentId: filters.agentId });
    }
    if (filters.assignedTo) {
      qb.andWhere('p.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    if (filters.area) {
      qb.andWhere('p.area ILIKE :area', { area: `%${filters.area}%` });
    }
    if (filters.department) {
      qb.andWhere('p.department ILIKE :department', {
        department: `%${filters.department}%`,
      });
    }
    if (filters.overdueOnly) {
      qb.andWhere('p.status = :overdue', { overdue: 'overdue' });
    }
    return qb.getMany();
  }

  async listOverduePlans(organizationId: string): Promise<IhSamplingPlan[]> {
    const now = new Date();
    const rows = await this.plans.find({
      where: { organization_id: organizationId, status: 'active' as IhPlanStatus },
      take: MAX_ROWS,
    });
    return rows.filter((plan) => planOverdue(plan.next_due_date, now));
  }

  async getPlan(organizationId: string, planId: string): Promise<IhSamplingPlan> {
    return this.loadPlan(organizationId, planId);
  }

  /** Re-schedule the next sampling round from today and reset the cadence. */
  async resamplePlan(actor: IhActor, planId: string): Promise<IhSamplingPlan> {
    const plan = await this.loadPlan(actor.organization_id, planId);
    if (plan.status === ('suspended' as IhPlanStatus)) {
      throw new ConflictException('A suspended plan cannot be resampled');
    }
    const frequency = Math.max(1, Number(plan.required_frequency_days) || 90);
    plan.next_due_date = this.isoDate(new Date(Date.now() + frequency * 86_400_000))!;
    plan.status = 'active' as IhPlanStatus;
    const saved = await this.plans.save(plan);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.plan.resampled',
      resource_type: 'ih_plan',
      resource_id: saved.id,
      metadata: { next_due_date: saved.next_due_date },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.plan.resampled', {
      plan_id: saved.id,
      next_due_date: saved.next_due_date,
    });
    return saved;
  }

  async createPlan(actor: IhActor, body: LooseBody): Promise<IhSamplingPlan> {
    requireFields(body, ['name', 'agent_id'], 'sampling plan');
    const agent = await this.loadAgent(actor.organization_id, body.agent_id);
    const plan = this.plans.create({
      organization_id: actor.organization_id,
      plan_number: await this.nextNumber(
        this.plans,
        actor.organization_id,
        'plan_number',
        'PLN',
      ),
      name: requireString(body.name, 'name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      agent_id: agent.id,
      agent_code: agent.code,
      agent_name: agent.name,
      area: requireString(body.area, 'area', { max: 120 }),
      department: requireString(body.department, 'department', { max: 120 }),
      job_roles: Array.isArray(body.job_roles)
        ? (body.job_roles as unknown[]).map((value) => String(value)).join(', ')
        : '',
      required_frequency_days:
        requireNumber(body.required_frequency_days, 'required_frequency_days', {
          min: 1,
          max: 3650,
        }) ?? 90,
      method: requireString(body.method, 'method', { max: 120 }),
      regulatory_driver: requireString(body.regulatory_driver, 'regulatory_driver', {
        max: 200,
      }),
      next_due_date:
        this.isoDate(optionalDate(body.next_due_date, 'next_due_date')) ??
        this.today(),
      status: 'active',
      assigned_to: (body.assigned_to as string) ?? null,
      assigned_name: requireString(body.assigned_name, 'assigned_name', {
        max: 200,
      }),
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.plans.save(plan);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.plan.created',
      resource_type: 'ih_plan',
      resource_id: saved.id,
      metadata: { plan_number: saved.plan_number, agent_code: agent.code },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.plan.created', {
      plan_id: saved.id,
      plan_number: saved.plan_number,
    });
    return saved;
  }

  async updatePlan(
    actor: IhActor,
    planId: string,
    body: LooseBody,
  ): Promise<IhSamplingPlan> {
    const plan = await this.loadPlan(actor.organization_id, planId);
    if (body.required_frequency_days !== undefined) {
      requireNumber(body.required_frequency_days, 'required_frequency_days', {
        min: 1,
        max: 3650,
      });
    }
    const patch = pickDefined<IhSamplingPlan>(body, [
      'name',
      'area',
      'department',
      'job_roles',
      'required_frequency_days',
      'method',
      'regulatory_driver',
      'next_due_date',
      'assigned_to',
      'assigned_name',
      'notes',
    ]);
    Object.assign(plan, patch);
    const saved = await this.plans.save(plan);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.plan.updated',
      resource_type: 'ih_plan',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.plan.updated', {
      plan_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async transitionPlan(
    actor: IhActor,
    planId: string,
    status: string,
  ): Promise<IhSamplingPlan> {
    const plan = await this.loadPlan(actor.organization_id, planId);
    const next = requireEnum(status, 'status', IH_PLAN_STATUSES) as IhPlanStatus;
    const allowed: Record<string, string[]> = {
      active: ['suspended'],
      overdue: ['active', 'suspended'],
      suspended: ['active'],
    };
    if (!(allowed[plan.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move a plan from ${plan.status} to ${next}`,
      );
    }
    plan.status = next;
    const saved = await this.plans.save(plan);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.plan.transitioned',
      resource_type: 'ih_plan',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.plan.transitioned', {
      plan_id: saved.id,
      to: next,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Samples
  // ------------------------------------------------------------------

  async listSamples(
    organizationId: string,
    filters: {
      planId?: string;
      agentId?: string;
      status?: IhSampleStatus;
      workerId?: string;
      from?: string;
      to?: string;
      exceeded?: string;
    } = {},
  ): Promise<IhSample[]> {
    const qb = this.samples
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .orderBy('s.sampling_start', 'DESC')
      .take(MAX_ROWS);
    if (filters.planId) {
      qb.andWhere('s.plan_id = :planId', { planId: filters.planId });
    }
    if (filters.agentId) {
      qb.andWhere('s.agent_id = :agentId', { agentId: filters.agentId });
    }
    if (filters.status) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.workerId) {
      qb.andWhere('s.worker_id = :workerId', { workerId: filters.workerId });
    }
    if (filters.from) {
      qb.andWhere('s.sampling_start >= :from', { from: filters.from });
    }
    if (filters.to) {
      qb.andWhere('s.sampling_start <= :to', { to: filters.to });
    }
    if (filters.exceeded === 'true' || filters.exceeded === '1') {
      qb.andWhere('s.exposure_index >= 100');
    }
    return qb.getMany();
  }

  async getSample(organizationId: string, sampleId: string): Promise<IhSample> {
    return this.loadSample(organizationId, sampleId);
  }

  /** Samples at or above the TLV within a trailing window. */
  async listExceedances(
    organizationId: string,
    windowDays?: string,
  ): Promise<IhSample[]> {
    const days = Math.max(1, Math.min(730, Number(windowDays) || 90));
    const from = this.isoDate(new Date(Date.now() - days * 86_400_000))!;
    const qb = this.samples
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.sampling_start >= :from', { from })
      .andWhere('s.exposure_index >= 100')
      .orderBy('s.exposure_index', 'DESC')
      .take(MAX_ROWS);
    return qb.getMany();
  }

  /**
   * Batch (same-day SEG) sample submission against a single plan. Each entry
   * runs through the same validation and derived-index computation as the
   * single-sample path.
   */
  async createSampleBatch(actor: IhActor, body: LooseBody): Promise<IhSample[]> {
    const rows = Array.isArray(body?.samples) ? body.samples : [];
    if (rows.length === 0) {
      throw new BadRequestException('samples must be a non-empty array');
    }
    if (rows.length > 100) {
      throw new BadRequestException('A batch may contain at most 100 samples');
    }
    const plan = await this.loadPlan(actor.organization_id, body.plan_id);
    const created: IhSample[] = [];
    for (const row of rows) {
      created.push(
        await this.createSample(actor, {
          ...(row as Record<string, unknown>),
          plan_id: plan.id,
        }),
      );
    }
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.sample.batch_created',
      resource_type: 'ih_sample',
      resource_id: plan.id,
      metadata: { plan_id: plan.id, count: created.length },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.sample.batch_created', {
      plan_id: plan.id,
      count: created.length,
    });
    return created;
  }

  /** Move a sample through its validity lifecycle. */
  async transitionSample(
    actor: IhActor,
    sampleId: string,
    status: string,
  ): Promise<IhSample> {
    const sample = await this.loadSample(actor.organization_id, sampleId);
    const next = requireEnum(status, 'status', IH_SAMPLE_STATUSES) as IhSampleStatus;
    const allowed: Record<string, string[]> = {
      valid: ['invalid_flow', 'invalid_duration', 'voided'],
      invalid_flow: ['valid', 'voided'],
      invalid_duration: ['valid', 'voided'],
      voided: [],
    };
    if (!(allowed[sample.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move a sample from ${sample.status} to ${next}`,
      );
    }
    sample.status = next;
    const saved = await this.samples.save(sample);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.sample.transitioned',
      resource_type: 'ih_sample',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.sample.transitioned', {
      sample_id: saved.id,
      to: next,
    });
    return saved;
  }

  async createSample(actor: IhActor, body: LooseBody): Promise<IhSample> {
    requireFields(body, ['plan_id', 'worker_name', 'sampling_start', 'sampling_end', 'result_value'], 'sample');
    const plan = await this.loadPlan(actor.organization_id, body.plan_id);
    const agent = await this.loadAgent(actor.organization_id, plan.agent_id);
    const samplingStart = this.isoDate(
      optionalDate(body.sampling_start, 'sampling_start'),
    )!;
    const samplingEnd = this.isoDate(
      optionalDate(body.sampling_end, 'sampling_end'),
    )!;
    const resultValue = requireNumber(body.result_value, 'result_value', {
      min: 0,
      required: true,
    })!;
    const window = {
      start: samplingStart,
      end: samplingEnd,
    };
    const duration = durationFromWindow({
      sampling_start: samplingStart,
      sampling_end: samplingEnd,
    });
    const flowRate =
      requireNumber(body.flow_rate_l_min, 'flow_rate_l_min', { min: 0 }) ?? 0;
    const targetVolume =
      requireNumber(body.target_volume_l, 'target_volume_l', { min: 0 }) ?? 0;
    const validity = sampleValidity(duration, flowRate, targetVolume);
    const status = requireEnum(
      body.status ?? (validity.valid ? 'valid' : validity.status),
      'status',
      IH_SAMPLE_STATUSES,
    );

    const sample = this.samples.create({
      organization_id: actor.organization_id,
      sample_number: await this.nextNumber(
        this.samples,
        actor.organization_id,
        'sample_number',
        'SMP',
      ),
      plan_id: plan.id,
      plan_number: plan.plan_number,
      worker_id: (body.worker_id as string) ?? null,
      worker_name: requireString(body.worker_name, 'worker_name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      role: requireString(body.role, 'role', { max: 120 }),
      area: requireString(body.area, 'area', { max: 120 }) ?? plan.area,
      agent_id: agent.id,
      agent_code: agent.code,
      agent_name: agent.name,
      tlv_twa: agent.tlv_twa,
      tlv_stel: agent.tlv_stel,
      tlv_ceiling: agent.tlv_ceiling,
      sampling_start: samplingStart,
      sampling_end: samplingEnd,
      duration_minutes: duration,
      flow_rate_l_min: flowRate,
      target_volume_l: targetVolume,
      result_value: resultValue,
      result_unit: requireEnum(body.result_unit ?? agent.unit, 'result_unit', IH_UNITS),
      exposure_index: exposureIndex(resultValue, agent.tlv_twa),
      stel_exceeded:
        agent.tlv_stel > 0 ? stelExceeded(resultValue, agent.tlv_stel) : false,
      ceiling_exceeded:
        agent.tlv_ceiling > 0
          ? ceilingExceeded(resultValue, agent.tlv_ceiling)
          : false,
      status: status as IhSampleStatus,
      laboratory: requireString(body.laboratory, 'laboratory', { max: 200 }),
      lab_reference: requireString(body.lab_reference, 'lab_reference', {
        max: 120,
      }),
      method_blank: requireBoolean(body.method_blank, false),
      parent_sample_id: (body.parent_sample_id as string) ?? null,
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.samples.save(sample);

    if (saved.status === 'valid' && saved.exposure_index >= 100) {
      await this.emit(actor.organization_id, 'industrial_hygiene.sample.exceedance', {
        sample_id: saved.id,
        agent_code: saved.agent_code,
        exposure_index: saved.exposure_index,
      });
    }
    plan.last_sample_date = samplingStart;
    plan.sample_count = (Number(plan.sample_count) || 0) + 1;
    plan.next_due_date = this.isoDate(
      new Date(
        new Date(samplingStart).getTime() +
          (Number(plan.required_frequency_days) || 90) * 86_400_000,
      ),
    )!;
    await this.plans.save(plan);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.sample.created',
      resource_type: 'ih_sample',
      resource_id: saved.id,
      metadata: {
        plan_id: plan.id,
        agent_code: saved.agent_code,
        exposure_index: saved.exposure_index,
      },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.sample.created', {
      sample_id: saved.id,
      plan_id: plan.id,
      exposure_index: saved.exposure_index,
    });
    return saved;
  }

  async updateSample(
    actor: IhActor,
    sampleId: string,
    body: LooseBody,
  ): Promise<IhSample> {
    const sample = await this.loadSample(actor.organization_id, sampleId);
    const patch = pickDefined<IhSample>(body, [
      'result_value',
      'sampling_start',
      'sampling_end',
      'flow_rate_l_min',
      'target_volume_l',
      'laboratory',
      'lab_reference',
      'method_blank',
      'status',
      'reviewed_by',
      'reviewed_at',
      'notes',
    ]);
    Object.assign(sample, patch);
    if (patch.status) {
      requireEnum(patch.status, 'status', IH_SAMPLE_STATUSES);
    }
    const saved = await this.samples.save(sample);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.sample.updated',
      resource_type: 'ih_sample',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.sample.updated', {
      sample_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  /** Review a sample: marks it reviewed, voids invalid results, or accepts. */
  async reviewSample(
    actor: IhActor,
    sampleId: string,
    body: LooseBody,
  ): Promise<IhSample> {
    const sample = await this.loadSample(actor.organization_id, sampleId);
    const decision = requireEnum(body.decision, 'decision', [
      'accept',
      'void',
    ] as const);
    if (decision === 'void') {
      sample.status = 'voided' as IhSampleStatus;
    } else if (!sample.status.startsWith('invalid')) {
      sample.status = 'valid' as IhSampleStatus;
    }
    sample.reviewed_by = actor.id;
    sample.reviewed_at = new Date();
    const saved = await this.samples.save(sample);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.sample.reviewed',
      resource_type: 'ih_sample',
      resource_id: saved.id,
      metadata: { decision },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.sample.reviewed', {
      sample_id: saved.id,
      decision,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Assessments
  // ------------------------------------------------------------------

  async listAssessments(
    organizationId: string,
    filters: {
      status?: 'draft' | 'in_review' | 'approved' | 'closed';
      agentId?: string;
      riskRating?: IhRiskRating;
      area?: string;
      department?: string;
    } = {},
  ): Promise<IhExposureAssessment[]> {
    const qb = this.assessments
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.agentId) {
      qb.andWhere('a.agent_id = :agentId', { agentId: filters.agentId });
    }
    if (filters.riskRating) {
      qb.andWhere('a.risk_rating = :riskRating', {
        riskRating: filters.riskRating,
      });
    }
    if (filters.area) {
      qb.andWhere('a.area ILIKE :area', { area: `%${filters.area}%` });
    }
    if (filters.department) {
      qb.andWhere('a.department ILIKE :department', {
        department: `%${filters.department}%`,
      });
    }
    return qb.getMany();
  }

  async getAssessment(
    organizationId: string,
    assessmentId: string,
  ): Promise<IhExposureAssessment> {
    return this.loadAssessment(organizationId, assessmentId);
  }

  async createAssessment(
    actor: IhActor,
    body: LooseBody,
  ): Promise<IhExposureAssessment> {
    requireFields(body, ['area', 'agent_id', 'worker_count'], 'assessment');
    const agent = await this.loadAgent(actor.organization_id, body.agent_id);
    const samples = await this.samples.find({
      where: {
        organization_id: actor.organization_id,
        agent_id: agent.id,
        status: 'valid' as IhSampleStatus,
      },
      take: MAX_ROWS,
      order: { sampling_start: 'DESC' },
    });
    const group = segGroupAverage(
      samples.map((sample) => ({
        value: Number(sample.result_value) || 0,
        duration_minutes: Number(sample.duration_minutes) || 0,
      })),
      agent.tlv_twa,
    );
    const highest = samples[0] ?? null;
    const index = group.count > 0 ? group.exposure_index : 0;
    const rating = riskBand(index) as IhRiskRating;
    const assessment = this.assessments.create({
      organization_id: actor.organization_id,
      assessment_number: await this.nextNumber(
        this.assessments,
        actor.organization_id,
        'assessment_number',
        'ASM',
      ),
      area: requireString(body.area, 'area', {
        min: 2,
        max: 120,
        required: true,
      })!,
      department: requireString(body.department, 'department', { max: 120 }),
      agent_group: requireString(body.agent_group, 'agent_group', { max: 200 }),
      agent_id: agent.id,
      agent_code: agent.code,
      worker_count: requireNumber(body.worker_count, 'worker_count', {
        min: 0,
        required: true,
      })!,
      highest_sample_id: highest?.id ?? null,
      highest_sample_number: highest?.sample_number ?? '',
      highest_result: highest ? Number(highest.result_value) || 0 : 0,
      result_unit: agent.unit,
      exposure_index: index,
      risk_rating: rating,
      control_hierarchy: requireEnum(
        body.control_hierarchy ?? 'administrative',
        'control_hierarchy',
        IH_CONTROL_HIERARCHY,
      ),
      recommended_controls: requireString(
        body.recommended_controls,
        'recommended_controls',
        { max: 4000 },
      ),
      review_due_date:
        this.isoDate(optionalDate(body.review_due_date, 'review_due_date')) ??
        this.today(),
      status: 'draft',
      assessed_by: (body.assessed_by as string) ?? actor.id,
      assessed_by_name: requireString(body.assessed_by_name, 'assessed_by_name', {
        max: 200,
      }),
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.assessments.save(assessment);
    if (index >= 100) {
      await this.emit(actor.organization_id, 'industrial_hygiene.assessment.exceedance', {
        assessment_id: saved.id,
        agent_code: agent.code,
        exposure_index: index,
        risk_rating: rating,
      });
    }
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.assessment.created',
      resource_type: 'ih_assessment',
      resource_id: saved.id,
      metadata: { assessment_number: saved.assessment_number, risk_rating: rating },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.assessment.created', {
      assessment_id: saved.id,
      agent_code: agent.code,
      risk_rating: rating,
    });
    return saved;
  }

  async updateAssessment(
    actor: IhActor,
    assessmentId: string,
    body: LooseBody,
  ): Promise<IhExposureAssessment> {
    const assessment = await this.loadAssessment(
      actor.organization_id,
      assessmentId,
    );
    const patch = pickDefined<IhExposureAssessment>(body, [
      'area',
      'department',
      'agent_group',
      'worker_count',
      'control_hierarchy',
      'recommended_controls',
      'review_due_date',
      'assessed_by',
      'assessed_by_name',
      'notes',
    ]);
    Object.assign(assessment, patch);
    const saved = await this.assessments.save(assessment);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.assessment.updated',
      resource_type: 'ih_assessment',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.assessment.updated', {
      assessment_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async transitionAssessment(
    actor: IhActor,
    assessmentId: string,
    status: string,
  ): Promise<IhExposureAssessment> {
    const assessment = await this.loadAssessment(
      actor.organization_id,
      assessmentId,
    );
    const next = requireEnum(status, 'status', IH_ASSESSMENT_STATUSES);
    const allowed: Record<string, string[]> = {
      draft: ['in_review', 'closed'],
      in_review: ['approved', 'draft', 'closed'],
      approved: ['closed'],
      closed: [],
    };
    if (!(allowed[assessment.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move an assessment from ${assessment.status} to ${next}`,
      );
    }
    assessment.status = next;
    const saved = await this.assessments.save(assessment);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.assessment.transitioned',
      resource_type: 'ih_assessment',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(
      actor.organization_id,
      'industrial_hygiene.assessment.transitioned',
      { assessment_id: saved.id, to: next },
    );
    return saved;
  }

  // ------------------------------------------------------------------
  // Controls
  // ------------------------------------------------------------------

  async listControls(
    organizationId: string,
    filters: {
      assessmentId?: string;
      status?: string;
      hierarchyLevel?: string;
    } = {},
  ): Promise<IhControlMeasure[]> {
    const qb = this.controls
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .orderBy('c.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.assessmentId) {
      qb.andWhere('c.assessment_id = :assessmentId', {
        assessmentId: filters.assessmentId,
      });
    }
    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.hierarchyLevel) {
      qb.andWhere('c.hierarchy_level = :level', {
        level: filters.hierarchyLevel,
      });
    }
    return qb.getMany();
  }

  async getControl(
    organizationId: string,
    controlId: string,
  ): Promise<IhControlMeasure> {
    return this.loadControl(organizationId, controlId);
  }

  /** Verification: stamp the residual index, mark verified and date it. */
  async verifyControl(
    actor: IhActor,
    controlId: string,
    body: LooseBody,
  ): Promise<IhControlMeasure> {
    const control = await this.loadControl(actor.organization_id, controlId);
    if (control.status !== ('implemented' as string)) {
      throw new ConflictException('Only implemented controls can be verified');
    }
    const assessment = await this.loadAssessment(
      actor.organization_id,
      control.assessment_id,
    );
    control.residual_index =
      requireNumber(body.residual_index, 'residual_index', { min: 0 }) ??
      control.residual_index;
    control.effectiveness_rating = controlEffectiveness(
      Number(assessment.exposure_index) || 0,
      Number(control.residual_index) || 0,
    );
    control.status = 'verified';
    control.verification_date = this.today();
    const saved = await this.controls.save(control);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.control.verified',
      resource_type: 'ih_control',
      resource_id: saved.id,
      metadata: { residual_index: saved.residual_index },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.control.verified', {
      control_id: saved.id,
      residual_index: saved.residual_index,
    });
    return saved;
  }

  async createControl(
    actor: IhActor,
    body: LooseBody,
  ): Promise<IhControlMeasure> {
    requireFields(body, ['assessment_id', 'hierarchy_level', 'description'], 'control');
    const assessment = await this.loadAssessment(
      actor.organization_id,
      body.assessment_id,
    );
    const before = Number(assessment.exposure_index) || 0;
    const after =
      requireNumber(body.residual_index, 'residual_index', { min: 0 }) ??
      round2(before * 0.5);
    const control = this.controls.create({
      organization_id: actor.organization_id,
      control_number: await this.nextNumber(
        this.controls,
        actor.organization_id,
        'control_number',
        'CTL',
      ),
      assessment_id: assessment.id,
      assessment_number: assessment.assessment_number,
      hierarchy_level: requireEnum(
        body.hierarchy_level,
        'hierarchy_level',
        IH_CONTROL_HIERARCHY,
      ),
      description: requireString(body.description, 'description', {
        min: 3,
        max: 2000,
        required: true,
      })!,
      implemented_date: this.isoDate(
        optionalDate(body.implemented_date, 'implemented_date'),
      ),
      effectiveness_rating: controlEffectiveness(before, after),
      verification_date: this.isoDate(
        optionalDate(body.verification_date, 'verification_date'),
      ),
      residual_index: after,
      owner_id: (body.owner_id as string) ?? null,
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }),
      status: 'planned',
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.controls.save(control);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.control.created',
      resource_type: 'ih_control',
      resource_id: saved.id,
      metadata: {
        assessment_id: assessment.id,
        hierarchy_level: saved.hierarchy_level,
      },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.control.created', {
      control_id: saved.id,
      assessment_id: assessment.id,
      hierarchy_level: saved.hierarchy_level,
    });
    return saved;
  }

  async updateControl(
    actor: IhActor,
    controlId: string,
    body: LooseBody,
  ): Promise<IhControlMeasure> {
    const control = await this.loadControl(actor.organization_id, controlId);
    const patch = pickDefined<IhControlMeasure>(body, [
      'description',
      'implemented_date',
      'verification_date',
      'residual_index',
      'owner_id',
      'owner_name',
      'notes',
    ]);
    Object.assign(control, patch);
    const assessment = await this.loadAssessment(
      actor.organization_id,
      control.assessment_id,
    );
    control.effectiveness_rating = controlEffectiveness(
      Number(assessment.exposure_index) || 0,
      Number(control.residual_index) || 0,
    );
    const saved = await this.controls.save(control);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.control.updated',
      resource_type: 'ih_control',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.control.updated', {
      control_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async transitionControl(
    actor: IhActor,
    controlId: string,
    status: string,
  ): Promise<IhControlMeasure> {
    const control = await this.loadControl(actor.organization_id, controlId);
    const next = requireEnum(status, 'status', IH_CONTROL_STATUSES);
    const allowed: Record<string, string[]> = {
      planned: ['implemented', 'superseded'],
      implemented: ['verified', 'ineffective', 'superseded'],
      verified: ['ineffective', 'superseded'],
      ineffective: ['implemented', 'superseded'],
      superseded: [],
    };
    if (!(allowed[control.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move a control from ${control.status} to ${next}`,
      );
    }
    control.status = next;
    if (next === 'implemented') {
      control.implemented_date = control.implemented_date ?? this.today();
    }
    if (next === 'verified') {
      control.verification_date = control.verification_date ?? this.today();
    }
    const saved = await this.controls.save(control);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.control.transitioned',
      resource_type: 'ih_control',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.control.transitioned', {
      control_id: saved.id,
      to: next,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Fit tests
  // ------------------------------------------------------------------

  async listFitTests(
    organizationId: string,
    filters: {
      workerId?: string;
      status?: IhFitTestStatus;
      testType?: IhFitTestType;
    } = {},
  ): Promise<IhFitTest[]> {
    const qb = this.fitTests
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId })
      .orderBy('f.test_date', 'DESC')
      .take(MAX_ROWS);
    if (filters.workerId) {
      qb.andWhere('f.worker_id = :workerId', { workerId: filters.workerId });
    }
    if (filters.status) {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    if (filters.testType) {
      qb.andWhere('f.test_type = :testType', { testType: filters.testType });
    }
    return qb.getMany();
  }

  async listExpiringFitTests(
    organizationId: string,
    windowDays?: string,
  ): Promise<IhFitTest[]> {
    const days = Math.max(1, Math.min(730, Number(windowDays) || 60));
    const horizon = Date.now() + days * 86_400_000;
    const rows = await this.fitTests.find({
      where: {
        organization_id: organizationId,
        status: 'valid' as IhFitTestStatus,
      },
      take: MAX_ROWS,
    });
    return rows.filter((row) => {
      if (!row.clearance_expiry) return false;
      const expiry = new Date(row.clearance_expiry).getTime();
      return Number.isFinite(expiry) && expiry <= horizon;
    });
  }

  async getFitTest(organizationId: string, fitTestId: string): Promise<IhFitTest> {
    return this.loadFitTest(organizationId, fitTestId);
  }

  /** Expire or reinstate a fit test (e.g. failed re-test, revoked clearance). */
  async transitionFitTest(
    actor: IhActor,
    fitTestId: string,
    status: string,
  ): Promise<IhFitTest> {
    const fitTest = await this.loadFitTest(actor.organization_id, fitTestId);
    const next = requireEnum(status, 'status', IH_FIT_TEST_STATUSES) as IhFitTestStatus;
    const allowed: Record<string, string[]> = {
      valid: ['failed', 'expired'],
      failed: ['valid'],
      expired: ['valid'],
    };
    if (!(allowed[fitTest.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move a fit test from ${fitTest.status} to ${next}`,
      );
    }
    fitTest.status = next;
    const saved = await this.fitTests.save(fitTest);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.fit_test.transitioned',
      resource_type: 'ih_fit_test',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.fit_test.transitioned', {
      fit_test_id: saved.id,
      to: next,
    });
    return saved;
  }

  async createFitTest(actor: IhActor, body: LooseBody): Promise<IhFitTest> {
    requireFields(
      body,
      ['worker_name', 'respirator_make', 'test_type', 'test_date'],
      'fit test',
    );
    const testDate = this.isoDate(
      optionalDate(body.test_date, 'test_date'),
    )!;
    const passed = requireBoolean(body.passed, true);
    const clearanceExpiry = this.isoDate(
      optionalDate(body.clearance_expiry, 'clearance_expiry'),
    );
    const status: IhFitTestStatus = !passed
      ? 'failed'
      : clearanceExpiry && fitTestExpiry(clearanceExpiry, new Date(testDate))
        ? 'expired'
        : 'valid';
    const fitTest = this.fitTests.create({
      organization_id: actor.organization_id,
      fit_test_number: await this.nextNumber(
        this.fitTests,
        actor.organization_id,
        'fit_test_number',
        'FIT',
      ),
      worker_id: (body.worker_id as string) ?? null,
      worker_name: requireString(body.worker_name, 'worker_name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      respirator_make: requireString(body.respirator_make, 'respirator_make', {
        min: 2,
        max: 120,
        required: true,
      })!,
      respirator_model: requireString(body.respirator_model, 'respirator_model', {
        max: 120,
      }),
      respirator_size: requireString(body.respirator_size, 'respirator_size', {
        max: 40,
      }),
      test_type: requireEnum(body.test_type, 'test_type', IH_FIT_TEST_TYPES) as IhFitTestType,
      test_date: testDate,
      passed,
      exercised_factor:
        requireNumber(body.exercised_factor, 'exercised_factor', { min: 0 }) ??
        0,
      medical_clearance: requireBoolean(body.medical_clearance, false),
      clearance_expiry: clearanceExpiry,
      next_due_date:
        this.isoDate(optionalDate(body.next_due_date, 'next_due_date')) ??
        clearanceExpiry,
      status,
      performed_by: requireString(body.performed_by, 'performed_by', {
        max: 200,
      }),
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.fitTests.save(fitTest);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.fit_test.created',
      resource_type: 'ih_fit_test',
      resource_id: saved.id,
      metadata: { worker_name: saved.worker_name, passed, status },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.fit_test.created', {
      fit_test_id: saved.id,
      worker_name: saved.worker_name,
      status,
    });
    return saved;
  }

  async updateFitTest(
    actor: IhActor,
    fitTestId: string,
    body: LooseBody,
  ): Promise<IhFitTest> {
    const fitTest = await this.loadFitTest(actor.organization_id, fitTestId);
    const patch = pickDefined<IhFitTest>(body, [
      'worker_name',
      'respirator_make',
      'respirator_model',
      'respirator_size',
      'test_type',
      'test_date',
      'passed',
      'exercised_factor',
      'medical_clearance',
      'clearance_expiry',
      'next_due_date',
      'performed_by',
      'notes',
    ]);
    Object.assign(fitTest, patch);
    const cleared = fitTest.medical_clearance;
    fitTest.status = !fitTest.passed
      ? ('failed' as IhFitTestStatus)
      : fitTestExpiry(fitTest.clearance_expiry ?? null, new Date())
        ? ('expired' as IhFitTestStatus)
        : ('valid' as IhFitTestStatus);
    if (!cleared) {
      fitTest.status = 'valid' as IhFitTestStatus;
    }
    const saved = await this.fitTests.save(fitTest);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.fit_test.updated',
      resource_type: 'ih_fit_test',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.fit_test.updated', {
      fit_test_id: saved.id,
      status: saved.status,
    });
    return saved;
  }

  // ------------------------------------------------------------------
  // Incidents
  // ------------------------------------------------------------------

  async listIncidents(
    organizationId: string,
    filters: {
      status?: IhIncidentStatus;
      eventType?: IhIncidentType;
      agentId?: string;
      workerId?: string;
    } = {},
  ): Promise<IhIncidentExposure[]> {
    const qb = this.incidents
      .createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId })
      .orderBy('i.occurred_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.eventType) {
      qb.andWhere('i.event_type = :eventType', { eventType: filters.eventType });
    }
    if (filters.agentId) {
      qb.andWhere('i.agent_id = :agentId', { agentId: filters.agentId });
    }
    if (filters.workerId) {
      qb.andWhere('i.worker_id = :workerId', { workerId: filters.workerId });
    }
    return qb.getMany();
  }

  async getIncident(
    organizationId: string,
    incidentId: string,
  ): Promise<IhIncidentExposure> {
    return this.loadIncident(organizationId, incidentId);
  }

  async createIncident(
    actor: IhActor,
    body: LooseBody,
  ): Promise<IhIncidentExposure> {
    requireFields(
      body,
      ['worker_name', 'agent_id', 'event_type', 'occurred_at'],
      'incident',
    );
    const agent = await this.loadAgent(actor.organization_id, body.agent_id);
    const incident = this.incidents.create({
      organization_id: actor.organization_id,
      incident_number: await this.nextNumber(
        this.incidents,
        actor.organization_id,
        'incident_number',
        'INC',
      ),
      worker_id: (body.worker_id as string) ?? null,
      worker_name: requireString(body.worker_name, 'worker_name', {
        min: 2,
        max: 200,
        required: true,
      })!,
      agent_id: agent.id,
      agent_code: agent.code,
      agent_name: agent.name,
      event_type: requireEnum(body.event_type, 'event_type', IH_INCIDENT_TYPES) as IhIncidentType,
      occurred_at:
        this.isoDate(optionalDate(body.occurred_at, 'occurred_at')) ??
        this.today(),
      reported_at: this.today(),
      estimated_dose:
        requireNumber(body.estimated_dose, 'estimated_dose', { min: 0 }) ?? 0,
      dose_unit: requireString(body.dose_unit, 'dose_unit', { max: 40 }),
      medical_followup: requireBoolean(body.medical_followup, false),
      investigation_ref: requireString(body.investigation_ref, 'investigation_ref', {
        max: 120,
      }),
      location: requireString(body.location, 'location', { max: 200 }),
      status: 'reported',
      notes: requireString(body.notes, 'notes', { max: 4000 }),
      created_by: actor.id,
    });
    const saved = await this.incidents.save(incident);
    await this.emit(actor.organization_id, 'industrial_hygiene.incident.reported', {
      incident_id: saved.id,
      agent_code: saved.agent_code,
      event_type: saved.event_type,
    });
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.incident.created',
      resource_type: 'ih_incident',
      resource_id: saved.id,
      metadata: { incident_number: saved.incident_number },
    });
    return saved;
  }

  async updateIncident(
    actor: IhActor,
    incidentId: string,
    body: LooseBody,
  ): Promise<IhIncidentExposure> {
    const incident = await this.loadIncident(actor.organization_id, incidentId);
    const patch = pickDefined<IhIncidentExposure>(body, [
      'estimated_dose',
      'dose_unit',
      'medical_followup',
      'investigation_ref',
      'location',
      'notes',
    ]);
    Object.assign(incident, patch);
    const saved = await this.incidents.save(incident);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.incident.updated',
      resource_type: 'ih_incident',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.emit(actor.organization_id, 'industrial_hygiene.incident.updated', {
      incident_id: saved.id,
      fields: Object.keys(patch),
    });
    return saved;
  }

  async transitionIncident(
    actor: IhActor,
    incidentId: string,
    status: string,
  ): Promise<IhIncidentExposure> {
    const incident = await this.loadIncident(actor.organization_id, incidentId);
    const next = requireEnum(status, 'status', IH_INCIDENT_STATUSES) as IhIncidentStatus;
    const allowed: Record<string, string[]> = {
      reported: ['under_investigation', 'medical_review', 'closed'],
      under_investigation: ['medical_review', 'closed'],
      medical_review: ['closed'],
      closed: [],
    };
    if (!(allowed[incident.status] || []).includes(next)) {
      throw new ConflictException(
        `Cannot move an incident from ${incident.status} to ${next}`,
      );
    }
    incident.status = next as IhIncidentStatus;
    const saved = await this.incidents.save(incident);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'industrial_hygiene.incident.transitioned',
      resource_type: 'ih_incident',
      resource_id: saved.id,
      metadata: { to: next },
    });
    await this.emit(
      actor.organization_id,
      'industrial_hygiene.incident.transitioned',
      { incident_id: saved.id, to: next },
    );
    return saved;
  }

  // ------------------------------------------------------------------
  // Analytics
  // ------------------------------------------------------------------

  async summary(
    organizationId: string,
    windowDays?: string,
  ): Promise<Record<string, unknown>> {
    const days = Math.max(1, Math.min(730, Number(windowDays) || 90));
    const since = new Date(Date.now() - days * 86_400_000);
    const agents = await this.agents.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const plans = await this.plans.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const samples = await this.samples.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
      order: { sampling_start: 'DESC' },
    });
    const assessments = await this.assessments.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const controls = await this.controls.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const fitTests = await this.fitTests.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const incidents = await this.incidents.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });

    const now = new Date();
    const validSamples = samples.filter(
      (sample) => sample.status === 'valid' as IhSampleStatus,
    );
    const overduePlans = plans.filter((plan) =>
      planOverdue(plan.next_due_date, now),
    );
    const expiringFitTests = fitTests.filter(
      (fit) =>
        fit.status === 'valid' as IhFitTestStatus &&
        fit.clearance_expiry &&
        new Date(fit.clearance_expiry).getTime() - now.getTime() <=
          60 * 86_400_000,
    );

    const exceedanceByAgent = agents
      .map((agent) => {
        const agentSamples = validSamples.filter(
          (sample) => sample.agent_id === agent.id,
        );
        const group = segGroupAverage(
          agentSamples.map((sample) => ({
            value: Number(sample.result_value) || 0,
            duration_minutes: Number(sample.duration_minutes) || 0,
          })),
          agent.tlv_twa,
        );
        return {
          agent_id: agent.id,
          agent_code: agent.code,
          agent_name: agent.name,
          tlv_twa: agent.tlv_twa,
          unit: agent.unit,
          samples: group.count,
          mean_exposure: group.mean,
          exposure_index: group.exposure_index,
          exceeded: group.exceeded,
        };
      })
      .filter((row) => row.samples > 0)
      .sort((a, b) => b.exposure_index - a.exposure_index);

    const riskDistribution = IH_RISK_RATINGS.reduce<Record<string, number>>(
      (acc, rating) => {
        acc[rating] = assessments.filter(
          (assessment) => assessment.risk_rating === rating,
        ).length;
        return acc;
      },
      {},
    );

    return {
      totals: {
        agents: agents.length,
        active_plans: plans.filter((plan) => plan.status === ('active' as IhPlanStatus))
          .length,
        overdue_plans: overduePlans.length,
        samples: samples.length,
        valid_samples: validSamples.length,
        assessments: assessments.length,
        controls: controls.length,
        fit_tests: fitTests.length,
        incidents: incidents.length,
      },
      exceedances: {
        stel: validSamples.filter((sample) => sample.stel_exceeded).length,
        ceiling: validSamples.filter((sample) => sample.ceiling_exceeded).length,
        above_tlv: validSamples.filter(
          (sample) => (Number(sample.exposure_index) || 0) >= 100,
        ).length,
      },
      exceedance_by_agent: exceedanceByAgent,
      risk_distribution: riskDistribution,
      controls_pending_verification: controls.filter(
        (control) => control.status === ('implemented' as string),
      ).length,
      fit_tests_expiring_60d: expiringFitTests.length,
      open_incidents: incidents.filter(
        (incident) => incident.status !== ('closed' as IhIncidentStatus),
      ).length,
      window_days: days,
      time_weighted_average: timeWeightedAverage(
        validSamples.map((sample) => ({
          value: Number(sample.result_value) || 0,
          duration_minutes: Number(sample.duration_minutes) || 0,
        })),
      ),
    };
  }

  /** Units of measure available for agent limits and sample results. */
  listUnits(): Array<{ value: string; label: string }> {
    const labels: Record<string, string> = {
      ppm: 'ppm (parts per million)',
      mg_m3: 'mg/m³ (milligrams per cubic metre)',
      ug_m3: 'µg/m³ (micrograms per cubic metre)',
      db_a: 'dB(A) (A-weighted decibels)',
      m_s2: 'm/s² (vibration acceleration)',
    };
    return IH_UNITS.map((unit) => ({ value: unit, label: labels[unit] ?? unit }));
  }
}
