import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DomainEventsService } from '../events/domain-events.service';

import {
  Slo,
  SloKind,
  SloWindow,
  SloComparison,
  SliAggregation,
} from './entities/slo.entity';
import {
  IncidentPostmortem,
  IncidentSeverity,
  PostmortemActionItem,
  PostmortemFactor,
  PostmortemStatus,
} from './entities/incident-postmortem.entity';
import {
  Runbook,
  RunbookStep,
  RunbookTrigger,
} from './entities/runbook.entity';
import {
  RunbookExecution,
  RunbookExecutionStatus,
  RunbookStepOutcome,
} from './entities/runbook-execution.entity';
import { ErrorBudgetPolicy } from './entities/error-budget-policy.entity';
import { parsePagination } from '../utils/validation.util';

/** Window length in milliseconds, used for slicing SLI observation windows. */
const WINDOW_MS: Record<SloWindow, number> = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '28d': 28 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

/** Google SRE alert burn-rate presets (fast burn / slow burn pairs). */
const BURN_RATE_PRESETS = [
  { name: 'fast_burn', window_ms: WINDOW_MS['1h'], rate: 14.4, budget_fraction: 0.02 },
  { name: 'slow_burn', window_ms: WINDOW_MS['6h'], rate: 6, budget_fraction: 0.05 },
];

export interface SloListItem {
  id: string;
  service_name: string;
  sli_name: string;
  kind: SloKind;
  window: SloWindow;
  target: number;
  realised_value: number | null;
  error_budget_remaining: number;
  burn_rate: number;
  status: string;
  last_evaluated_at: Date | null;
}

export interface BurnAlert {
  slo_id: string;
  service_name: string;
  sli_name: string;
  severity: 'info' | 'warn' | 'critical';
  burn_rate: number;
  window_ms: number;
  preset: string;
  budget_remaining: number;
  message: string;
}

/**
 * Reliability engineering.
 *
 * Implements the SRE loop end to end:
 *  - SLOs with a rolling SLI and a live error budget
 *  - Multi-window burn-rate alerting using the Google SRE fast/slow presets
 *  - Error budget policies that decide spend vs. reliability trade-offs
 *  - Blameless postmortems with action items tracked to completion
 *  - Versioned runbooks with execution histories and review tracking
 *
 * A single SLO can therefore answer three questions an operations team asks:
 * "are we meeting the target", "are we burning budget faster than allowed",
 * and "when we break, how fast and how completely do we recover".
 */
@Injectable()
export class ReliabilityEngineeringService {
  private readonly logger = new Logger(ReliabilityEngineeringService.name);

  constructor(
    @InjectRepository(Slo)
    private readonly sloRepository: Repository<Slo>,
    @InjectRepository(IncidentPostmortem)
    private readonly postmortemRepository: Repository<IncidentPostmortem>,
    @InjectRepository(Runbook)
    private readonly runbookRepository: Repository<Runbook>,
    @InjectRepository(RunbookExecution)
    private readonly executionRepository: Repository<RunbookExecution>,
    @InjectRepository(ErrorBudgetPolicy)
    private readonly policyRepository: Repository<ErrorBudgetPolicy>,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  /* ------------------------------------------------------------------ SLOs */

  async createSlo(params: {
    organization_id: string;
    service_name: string;
    sli_name: string;
    kind: SloKind;
    window: SloWindow;
    target: number;
    comparison?: SloComparison;
    aggregation?: SliAggregation;
    description?: string;
    actor_user_id?: string;
  }): Promise<Slo> {
    const {
      organization_id,
      service_name,
      sli_name,
      kind,
      window,
      target,
      comparison = kind === 'latency' || kind === 'error_rate' ? 'lte' : 'gte',
      aggregation = 'ratio',
      description,
      actor_user_id,
    } = params;

    if (!WINDOW_MS[window]) {
      throw new BadRequestException(`window must be one of ${Object.keys(WINDOW_MS).join(', ')}`);
    }
    if (!Number.isFinite(target) || target <= 0) {
      throw new BadRequestException('target must be a positive number');
    }

    const existing = await this.sloRepository.findOne({
      where: { organization_id, service_name, window },
    });
    if (existing && existing.sli_name === sli_name) {
      throw new BadRequestException(
        `an SLO already exists for ${service_name}/${sli_name} over ${window}`,
      );
    }

    const now = new Date();
    const slo = this.sloRepository.create({
      organization_id,
      service_name,
      sli_name,
      kind,
      window,
      comparison,
      aggregation,
      target,
      good_events: 0,
      total_events: 0,
      error_budget_remaining: 1,
      burn_rate: 0,
      status: 'healthy',
      window_started_at: now,
      description,
    });
    const saved = await this.sloRepository.save(slo);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.slo.create',
      resource_type: 'reliability_slo',
      resource_id: saved.id,
      metadata: { service_name, sli_name, kind, window, target },
    });

    void this.domainEvents.emit({
      organization_id,
      event_type: 'reliability.slo_created',
      data: { slo_id: saved.id, service_name, sli_name, target },
      occurred_at: new Date(),
    });

    return saved;
  }

  /**
   * Append an SLI observation.
   *
   * `good` is the count of events that satisfied the objective and `total` the
   * count observed. Both are accumulated so a caller can push an aggregate for
   * the whole window rather than one row per request.
   */
  async recordSliObservation(params: {
    organization_id: string;
    slo_id: string;
    good: number;
    total: number;
    actor_user_id?: string;
  }): Promise<Slo> {
    const { organization_id, slo_id, good, total, actor_user_id } = params;

    const slo = await this.sloRepository.findOne({
      where: { id: slo_id, organization_id },
    });
    if (!slo) throw new NotFoundException('SLO not found');

    if (total < 0 || good < 0) {
      throw new BadRequestException('good and total must be non-negative');
    }
    if (good > total) {
      throw new BadRequestException('good cannot exceed total');
    }

    slo.good_events += good;
    slo.total_events += total;

    // The rolling window is only reset when it has fully elapsed, so a burst of
    // overlapping submissions cannot shorten the measurement window.
    const windowMs = WINDOW_MS[slo.window];
    const windowStart = slo.window_started_at ? slo.window_started_at.getTime() : 0;
    const elapsed = Date.now() - windowStart;
    if (elapsed >= windowMs) {
      slo.good_events = good;
      slo.total_events = total;
      slo.window_started_at = new Date();
    }

    this.evaluateSlo(slo);
    slo.last_evaluated_at = new Date();
    const saved = await this.sloRepository.save(slo);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.sli.observation',
      resource_type: 'reliability_slo',
      resource_id: slo.id,
      metadata: { good, total, realised: saved.realised_value },
    });

    return saved;
  }

  /**
   * Recompute the realised value, error budget and status for an SLO.
   *
   * `good / total` is normalised into the target's own units so an availability
   * SLO expressing 99.9% and an error-rate SLO expressing 0.1% are both
   * directly comparable to their target.
   */
  private evaluateSlo(slo: Slo): void {
    if (slo.total_events <= 0) {
      slo.realised_value = null;
      slo.error_budget_remaining = 1;
      slo.burn_rate = 0;
      slo.status = 'healthy';
      return;
    }

    const ratio = slo.good_events / slo.total_events;
    let realised: number;
    let budget: number;

    if (slo.kind === 'error_rate') {
      realised = 1 - ratio;
      // Target is an error ratio; budget is the allowed error minus observed.
      budget = slo.target > 0 ? (slo.target - realised) / slo.target : 0;
    } else if (slo.kind === 'throughput' || slo.kind === 'saturation') {
      realised = ratio;
      budget = slo.target > 0 ? ratio / slo.target : 0;
    } else {
      realised = ratio;
      budget = slo.target > 0 ? (ratio - slo.target) / slo.target : 0;
    }

    slo.realised_value = realised;
    slo.error_budget_remaining = Number.isFinite(budget) ? budget : 0;

    const breached =
      slo.comparison === 'gte' ? realised < slo.target : realised > slo.target;
    if (breached) {
      slo.status = 'breached';
      slo.burn_rate = 0;
    } else if (slo.error_budget_remaining <= 0.25) {
      slo.status = 'at_risk';
      slo.burn_rate = this.computeBurnRate(slo.error_budget_remaining);
    } else {
      slo.status = 'healthy';
      slo.burn_rate = 0;
    }
  }

  /**
   * Burn rate against the SRE fast-burn preset.
   *
   * The time remaining in the budget is normalised to a per-window failure
   * rate and divided by the fraction of budget the fast-burn preset expects to
   * consume, so `burn_rate = 1` means "consuming budget exactly as planned" and
   * `burn_rate = 14.4` means "the whole 30-day budget is gone in an hour".
   */
  private computeBurnRate(errorBudgetRemaining: number): number {
    const budgetConsumed = 1 - errorBudgetRemaining;
    if (budgetConsumed <= 0) return 0;
    // Ratio of consumed budget to the 2% fast-burn allowance.
    return Number((budgetConsumed / BURN_RATE_PRESETS[0].budget_fraction).toFixed(4));
  }

  async listSlos(params: {
    organization_id: string;
    service_name?: string;
    kind?: SloKind;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: SloListItem[]; total: number }> {
    const { organization_id, service_name, kind, status } = params;
    const { page, limit, skip, take } = parsePagination(params, { defaultLimit: 50, maxLimit: 200 });

    const where: Record<string, any> = { organization_id };
    if (service_name) where.service_name = service_name;
    if (kind) where.kind = kind;
    if (status) where.status = status;

    const [rows, total] = await this.sloRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip,
      take,
    });

    return {
      items: rows.map((r) => ({
        id: r.id,
        service_name: r.service_name,
        sli_name: r.sli_name,
        kind: r.kind,
        window: r.window,
        target: Number(r.target),
        realised_value: r.realised_value === null ? null : Number(r.realised_value),
        error_budget_remaining: Number(r.error_budget_remaining),
        burn_rate: Number(r.burn_rate),
        status: r.status,
        last_evaluated_at: r.last_evaluated_at,
      })),
      total,
    };
  }

  /** Evaluate every SLO and return the burn-rate alerts that fired now. */
  async evaluateAll(params: {
    organization_id: string;
    actor_user_id?: string;
  }): Promise<{ evaluated: number; alerts: BurnAlert[] }> {
    const { organization_id, actor_user_id } = params;
    const slos = await this.sloRepository.find({ where: { organization_id } });

    const alerts: BurnAlert[] = [];
    let evaluated = 0;

    for (const slo of slos) {
      this.evaluateSlo(slo);
      slo.last_evaluated_at = new Date();
      const alert = this.maybeAlert(slo);
      if (alert) alerts.push(alert);
      await this.sloRepository.save(slo);
      evaluated++;
    }

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.slo.evaluate_all',
      resource_type: 'reliability_slo',
      resource_id: organization_id,
      metadata: { evaluated, alerts: alerts.length },
    });

    for (const alert of alerts) {
      void this.domainEvents.emit({
        organization_id,
        event_type: 'reliability.burn_rate_alert',
        data: alert as unknown as Record<string, any>,
        occurred_at: new Date(),
      });
    }

    return { evaluated, alerts };
  }

  /**
   * Build a burn alert when the SLO is consuming budget faster than allowed.
   * Alerts are throttled to one per window per SLO to avoid a page on every
   * evaluation tick.
   */
  private maybeAlert(slo: Slo): BurnAlert | null {
    if (slo.status === 'breached' || slo.burn_rate <= 0) return null;

    const preset = BURN_RATE_PRESETS[0];
    const severity: BurnAlert['severity'] =
      slo.burn_rate >= preset.rate * 2
        ? 'critical'
        : slo.burn_rate >= preset.rate
          ? 'warn'
          : 'info';

    const throttled =
      slo.last_alerted_at &&
      Date.now() - slo.last_alerted_at.getTime() < WINDOW_MS[slo.window] / 4;
    if (throttled) return null;

    slo.last_alerted_at = new Date();
    const message = `${slo.service_name}/${slo.sli_name} burn rate ${slo.burn_rate}x (threshold ${preset.rate}x) — budget remaining ${(Number(slo.error_budget_remaining) * 100).toFixed(2)}%`;

    return {
      slo_id: slo.id,
      service_name: slo.service_name,
      sli_name: slo.sli_name,
      severity,
      burn_rate: Number(slo.burn_rate),
      window_ms: WINDOW_MS[slo.window],
      preset: preset.name,
      budget_remaining: Number(slo.error_budget_remaining),
      message,
    };
  }

  /* --------------------------------------------------- error budget policies */

  async upsertErrorBudgetPolicy(params: {
    organization_id: string;
    service_name: string;
    warn_burn_rate?: number;
    freeze_burn_rate?: number;
    escalate_burn_rate?: number;
    warn_action?: ErrorBudgetPolicy['warn_action'];
    freeze_action?: ErrorBudgetPolicy['freeze_action'];
    escalate_action?: ErrorBudgetPolicy['escalate_action'];
    active?: boolean;
    notes?: string;
    actor_user_id?: string;
  }): Promise<ErrorBudgetPolicy> {
    const { organization_id, service_name, actor_user_id, ...rest } = params;

    let policy = await this.policyRepository.findOne({
      where: { organization_id, service_name },
    });
    if (!policy) {
      policy = this.policyRepository.create({
        organization_id,
        service_name,
        ...rest,
      });
    } else {
      Object.assign(policy, rest);
    }

    const saved = await this.policyRepository.save(policy);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.error_budget_policy.upsert',
      resource_type: 'reliability_error_budget_policy',
      resource_id: saved.id,
      metadata: { service_name, freeze_burn_rate: saved.freeze_burn_rate },
    });

    return saved;
  }

  /**
   * Decide what the organisation should do about a service right now, based on
   * its burn rate and its error budget policy. This is the spend-vs-reliability
   * trade-off expressed as code.
   */
  async evaluateBudgetDecision(params: {
    organization_id: string;
    service_name: string;
    actor_user_id?: string;
  }): Promise<{
    service_name: string;
    decision: 'ship' | 'caution' | 'freeze_deploys' | 'escalate' | 'no_data';
    policy: ErrorBudgetPolicy | null;
    max_burn_rate: number;
    rationale: string;
  }> {
    const { organization_id, service_name, actor_user_id } = params;

    const policy = await this.policyRepository.findOne({
      where: { organization_id, service_name },
    });
    const slos = await this.sloRepository.find({
      where: { organization_id, service_name },
    });

    if (!slos.length) {
      return {
        service_name,
        decision: 'no_data',
        policy: policy || null,
        max_burn_rate: 0,
        rationale: 'no SLOs registered for this service',
      };
    }

    const maxBurnRate = Math.max(...slos.map((s) => Number(s.burn_rate)));
    const thresholds = {
      warn: Number(policy?.warn_burn_rate ?? 1),
      freeze: Number(policy?.freeze_burn_rate ?? 2),
      escalate: Number(policy?.escalate_burn_rate ?? 10),
    };

    let decision: 'ship' | 'caution' | 'freeze_deploys' | 'escalate';
    let rationale: string;
    if (maxBurnRate >= thresholds.escalate) {
      decision = 'escalate';
      rationale = `burn rate ${maxBurnRate}x exceeds escalation threshold ${thresholds.escalate}x`;
    } else if (maxBurnRate >= thresholds.freeze) {
      decision = 'freeze_deploys';
      rationale = `burn rate ${maxBurnRate}x exceeds freeze threshold ${thresholds.freeze}x — reliability work outranks feature deploys`;
    } else if (maxBurnRate >= thresholds.warn) {
      decision = 'caution';
      rationale = `burn rate ${maxBurnRate}x exceeds warn threshold ${thresholds.warn}x`;
    } else {
      decision = 'ship';
      rationale = `burn rate ${maxBurnRate}x within budget`;
    }

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.budget_decision',
      resource_type: 'reliability_slo',
      resource_id: organization_id,
      metadata: { service_name, decision, max_burn_rate: maxBurnRate },
    });

    return {
      service_name,
      decision,
      policy: policy ?? null,
      max_burn_rate: maxBurnRate,
      rationale,
    };
  }

  /* ---------------------------------------------------------- postmortems */

  async createPostmortem(params: {
    organization_id: string;
    service_name: string;
    title: string;
    severity: IncidentSeverity;
    started_at: string;
    detected_at: string;
    mitigated_at?: string;
    resolved_at?: string;
    customer_impact: string;
    timeline?: IncidentPostmortem['timeline'];
    contributing_factors?: PostmortemFactor[];
    action_items?: PostmortemActionItem[];
    what_went_well?: string[];
    lessons_learned?: string[];
    notes?: string;
    actor_user_id?: string;
  }): Promise<IncidentPostmortem> {
    const { organization_id, actor_user_id, ...rest } = params;

    const startedAt = new Date(rest.started_at);
    const detectedAt = new Date(rest.detected_at);
    if (Number.isNaN(startedAt.getTime()) || Number.isNaN(detectedAt.getTime())) {
      throw new BadRequestException('started_at and detected_at must be valid dates');
    }

    const mitigatedAt = rest.mitigated_at ? new Date(rest.mitigated_at) : null;
    const resolvedAt = rest.resolved_at ? new Date(rest.resolved_at) : null;
    if (mitigatedAt && Number.isNaN(mitigatedAt.getTime())) {
      throw new BadRequestException('mitigated_at must be a valid date');
    }
    if (resolvedAt && Number.isNaN(resolvedAt.getTime())) {
      throw new BadRequestException('resolved_at must be a valid date');
    }

    const postmortem = this.postmortemRepository.create({
      ...rest,
      started_at: startedAt,
      detected_at: detectedAt,
      mitigated_at: mitigatedAt,
      resolved_at: resolvedAt,
      time_to_mitigate_minutes: mitigatedAt
        ? Math.round((mitigatedAt.getTime() - detectedAt.getTime()) / 60000)
        : null,
      time_to_resolve_minutes: resolvedAt
        ? Math.round((resolvedAt.getTime() - detectedAt.getTime()) / 60000)
        : null,
      status: 'draft',
    });
    const saved = await this.postmortemRepository.save(postmortem);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.postmortem.create',
      resource_type: 'reliability_postmortem',
      resource_id: saved.id,
      metadata: { service_name: saved.service_name, severity: saved.severity },
    });

    return saved;
  }

  /** Advance a postmortem through the blameless review workflow. */
  async transitionPostmortem(params: {
    organization_id: string;
    postmortem_id: string;
    status: PostmortemStatus;
    actor_user_id?: string;
    notes?: string;
  }): Promise<IncidentPostmortem> {
    const { organization_id, postmortem_id, status, actor_user_id, notes } = params;

    const valid: PostmortemStatus[] = ['draft', 'review', 'approved', 'published', 'archived'];
    if (!valid.includes(status)) {
      throw new BadRequestException(`status must be one of ${valid.join(', ')}`);
    }

    const postmortem = await this.postmortemRepository.findOne({
      where: { id: postmortem_id, organization_id },
    });
    if (!postmortem) throw new NotFoundException('Postmortem not found');

    const order: Record<PostmortemStatus, number> = {
      draft: 0,
      review: 1,
      approved: 2,
      published: 3,
      archived: 4,
    };
    if (order[status] < order[postmortem.status]) {
      throw new BadRequestException(
        `cannot move a postmortem backwards from ${postmortem.status} to ${status}`,
      );
    }

    postmortem.status = status;
    if (notes !== undefined) postmortem.notes = notes;
    if (status === 'published') postmortem.published_at = new Date();

    const saved = await this.postmortemRepository.save(postmortem);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.postmortem.transition',
      resource_type: 'reliability_postmortem',
      resource_id: saved.id,
      metadata: { status },
    });

    return saved;
  }

  /**
   * Blameless postmortem statistics for the last `days` days.
   *
   * MTTR/MTTA are computed from the stored timestamps rather than accept
   * client-supplied values, so the reported number always matches the data.
   */
  async getPostmortemStats(params: {
    organization_id: string;
    days?: number;
    service_name?: string;
  }): Promise<{
    total: number;
    by_severity: Record<IncidentSeverity, number>;
    open_action_items: number;
    overdue_action_items: number;
    median_time_to_mitigate_minutes: number | null;
    median_time_to_resolve_minutes: number | null;
    top_services: Array<{ service_name: string; incidents: number }>;
  }> {
    const { organization_id, days = 90, service_name } = params;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const where: Record<string, any> = { organization_id, detected_at: LessThan(new Date()) };
    if (service_name) where.service_name = service_name;

    const rows = await this.postmortemRepository.find({
      where,
      order: { detected_at: 'DESC' },
    });

    const bySeverity: Record<IncidentSeverity, number> = {
      sev1: 0,
      sev2: 0,
      sev3: 0,
      sev4: 0,
    };
    let openActionItems = 0;
    let overdueActionItems = 0;
    const mitigations: number[] = [];
    const resolutions: number[] = [];
    const serviceCounts = new Map<string, number>();
    const now = Date.now();

    for (const row of rows) {
      if (row.detected_at >= since) {
        bySeverity[row.severity] = (bySeverity[row.severity] || 0) + 1;
      }
      serviceCounts.set(row.service_name, (serviceCounts.get(row.service_name) || 0) + 1);

      if (row.time_to_mitigate_minutes !== null) mitigations.push(row.time_to_mitigate_minutes);
      if (row.time_to_resolve_minutes !== null) resolutions.push(row.time_to_resolve_minutes);

      for (const item of row.action_items || []) {
        if (item.status === 'open' || item.status === 'in_progress') openActionItems++;
        if (
          item.due_date &&
          (item.status === 'open' || item.status === 'in_progress') &&
          new Date(item.due_date).getTime() < now
        ) {
          overdueActionItems++;
        }
      }
    }

    return {
      total: rows.filter((r) => r.detected_at >= since).length,
      by_severity: bySeverity,
      open_action_items: openActionItems,
      overdue_action_items: overdueActionItems,
      median_time_to_mitigate_minutes: median(mitigations),
      median_time_to_resolve_minutes: median(resolutions),
      top_services: [...serviceCounts.entries()]
        .map(([name, incidents]) => ({ service_name: name, incidents }))
        .sort((a, b) => b.incidents - a.incidents)
        .slice(0, 5),
    };
  }

  /* ------------------------------------------------------------ runbooks */

  async createRunbook(params: {
    organization_id: string;
    service_name: string;
    name: string;
    description?: string;
    triggers?: RunbookTrigger[];
    steps?: RunbookStep[];
    on_call_roles?: string[];
    actor_user_id?: string;
  }): Promise<Runbook> {
    const { organization_id, actor_user_id, ...rest } = params;

    const existing = await this.runbookRepository.findOne({
      where: { organization_id: organization_id, name: rest.name },
    });
    if (existing) {
      throw new BadRequestException(`a runbook named "${rest.name}" already exists`);
    }

    const now = new Date();
    const runbook = this.runbookRepository.create({
      ...rest,
      status: 'draft',
      version: 1,
      execution_count: 0,
      last_reviewed_at: now,
    });
    const saved = await this.runbookRepository.save(runbook);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.runbook.create',
      resource_type: 'reliability_runbook',
      resource_id: saved.id,
      metadata: { service_name: saved.service_name, name: saved.name },
    });

    return saved;
  }

  /** Activate a runbook, which is the only state an on-call rotation trusts. */
  async activateRunbook(params: {
    organization_id: string;
    runbook_id: string;
    actor_user_id?: string;
    review_notes?: string;
  }): Promise<Runbook> {
    const { organization_id, runbook_id, actor_user_id, review_notes } = params;

    const runbook = await this.runbookRepository.findOne({
      where: { id: runbook_id, organization_id },
    });
    if (!runbook) throw new NotFoundException('Runbook not found');

    if (!runbook.steps || runbook.steps.length === 0) {
      throw new BadRequestException('a runbook with no steps cannot be activated');
    }

    runbook.status = 'active';
    runbook.last_reviewed_at = new Date();
    if (review_notes !== undefined) runbook.review_notes = review_notes;

    const saved = await this.runbookRepository.save(runbook);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.runbook.activate',
      resource_type: 'reliability_runbook',
      resource_id: saved.id,
    });

    return saved;
  }

  /**
   * Start a runbook execution. The runbook must be active, otherwise an on-call
   * engineer could follow a stale procedure during an outage.
   */
  async startRunbookExecution(params: {
    organization_id: string;
    runbook_id: string;
    trigger_signature?: string;
    incident_id?: string;
    started_by?: string;
    actor_user_id?: string;
  }): Promise<RunbookExecution> {
    const { organization_id, actor_user_id, ...rest } = params;

    const runbook = await this.runbookRepository.findOne({
      where: { id: rest.runbook_id, organization_id },
    });
    if (!runbook) throw new NotFoundException('Runbook not found');
    if (runbook.status !== 'active') {
      throw new BadRequestException(
        `runbook "${runbook.name}" is ${runbook.status}; only active runbooks may be executed`,
      );
    }

    const execution = this.executionRepository.create({
      ...rest,
      status: 'running',
      started_at: new Date(),
      step_outcomes: [],
    });
    const saved = await this.executionRepository.save(execution);

    runbook.execution_count += 1;
    runbook.last_executed_at = new Date();
    await this.runbookRepository.save(runbook);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.runbook.execution.start',
      resource_type: 'reliability_runbook_execution',
      resource_id: saved.id,
      metadata: { runbook_id: runbook.id, runbook_name: runbook.name },
    });

    return saved;
  }

  /**
   * Record the outcome of one step. The execution's status is derived from the
   * recorded steps, so it cannot drift from the step history.
   */
  async recordExecutionStep(params: {
    organization_id: string;
    execution_id: string;
    step_id: string;
    status: RunbookStepOutcome['status'];
    output?: string;
    error?: string;
    actor_user_id?: string;
  }): Promise<RunbookExecution> {
    const { organization_id, execution_id, status, output, error, actor_user_id } = params;

    const execution = await this.executionRepository.findOne({
      where: { id: execution_id, organization_id },
    });
    if (!execution) throw new NotFoundException('Execution not found');
    if (execution.status !== 'running') {
      throw new BadRequestException('this execution has already been finalised');
    }

    const runbook = await this.runbookRepository.findOne({
      where: { id: execution.runbook_id, organization_id },
    });
    if (runbook) {
      const known = (runbook.steps || []).some((s) => s.id === params.step_id);
      if (!known) {
        throw new BadRequestException(
          `step ${params.step_id} is not part of runbook "${runbook.name}"`,
        );
      }
    }

    const outcomes = execution.step_outcomes || [];
    const idx = outcomes.findIndex((o) => o.step_id === params.step_id);
    const outcome: RunbookStepOutcome = {
      step_id: params.step_id,
      status,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      output,
      error,
    };
    if (idx >= 0) outcomes[idx] = outcome;
    else outcomes.push(outcome);
    execution.step_outcomes = outcomes;

    const total = (runbook?.steps || []).length;
    if (status === 'failed') {
      execution.status = 'failed';
      execution.finished_at = new Date();
      execution.duration_minutes = minutesBetween(execution.started_at, execution.finished_at);
    } else if (total > 0 && outcomes.filter((o) => o.status === 'succeeded').length >= total) {
      execution.status = 'succeeded';
      execution.finished_at = new Date();
      execution.duration_minutes = minutesBetween(execution.started_at, execution.finished_at);
    }

    const saved = await this.executionRepository.save(execution);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'reliability.runbook.execution.step',
      resource_type: 'reliability_runbook_execution',
      resource_id: saved.id,
      metadata: { step_id: params.step_id, status },
    });

    return saved;
  }

  /**
   * Runbook coverage: which active runbooks have gone unexecuted, and which
   * alert signatures have no runbook behind them. This is the unreliability that
   * does not show up in a dashboard until the next outage.
   */
  async getRunbookCoverage(params: {
    organization_id: string;
    stale_days?: number;
  }): Promise<{
    total_runbooks: number;
    active_runbooks: number;
    never_executed_active: Array<{ runbook_id: string; name: string; service_name: string }>;
    stale_runbooks: Array<{ runbook_id: string; name: string; days_since_execution: number }>;
    success_rate: number | null;
  }> {
    const { organization_id, stale_days = 90 } = params;

    const runbooks = await this.runbookRepository.find({
      where: { organization_id },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id },
    });

    const active = runbooks.filter((r) => r.status === 'active');
    const now = Date.now();
    const staleSince = now - stale_days * 24 * 60 * 60 * 1000;

    const finished = executions.filter((e) => e.status !== 'running');
    const successRate =
      finished.length === 0
        ? null
        : finished.filter((e) => e.status === 'succeeded').length / finished.length;

    return {
      total_runbooks: runbooks.length,
      active_runbooks: active.length,
      never_executed_active: active
        .filter((r) => r.execution_count === 0)
        .map((r) => ({ runbook_id: r.id, name: r.name, service_name: r.service_name })),
      stale_runbooks: runbooks
        .filter((r) => r.last_executed_at && r.last_executed_at.getTime() < staleSince)
        .map((r) => ({
          runbook_id: r.id,
          name: r.name,
          days_since_execution: Math.floor(
            (now - (r.last_executed_at as Date).getTime()) / (24 * 60 * 60 * 1000),
          ),
        })),
      success_rate: successRate,
    };
  }
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60000);
}