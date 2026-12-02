import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { OperationsService } from '../operations/operations.service';
import { NotificationService } from '../notifications/services/notification.service';
import { QualityService } from '../quality/quality.service';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  SpcCapabilityStudy,
  SpcControlChart,
  SpcGaugeRrStudy,
  SpcObservation,
  SpcViolation,
  SPC_VIOLATION_SEVERITIES,
  SPC_VIOLATION_STATUSES,
  type SpcViolationSeverity,
  type SpcViolationStatus,
} from './entities';
import {
  ATTRIBUTE_CHART_TYPES,
  MAX_SUBGROUP_SIZE,
  MIN_CAPABILITY_SAMPLE,
  SPC_CHART_STATUSES,
  SPC_CHART_TYPES,
  SPC_RULES,
  VARIABLE_CHART_TYPES,
  computeCapability,
  computeControlLimits,
  computeGaugeRR,
  describeStats,
  detectRuleViolations,
  mean,
  percentTolerance,
  pooledWithinSigma,
  round,
  sampleStdDev,
  toSubgroups,
  type ControlLimits,
  type SpcChartStatus,
  type SpcChartType,
  type SpcRule,
} from './spc-math.util';

/**
 * Violation lifecycle. A violation is evidence of a special cause; it is
 * never silently deleted, only dismissed with a recorded reason.
 */
const VIOLATION_TRANSITIONS: Record<string, string[]> = {
  open: ['investigating', 'contained', 'dismissed', 'closed'],
  investigating: ['contained', 'dismissed', 'closed'],
  contained: ['closed', 'investigating'],
  closed: [],
  dismissed: [],
};

/** Rule 1 (a point beyond 3 sigma) is a hard signal; the rest are softer. */
const RULE_SEVERITY: Record<SpcRule, SpcViolationSeverity> = {
  rule_1: 'critical',
  rule_2: 'medium',
  rule_3: 'medium',
  rule_4: 'low',
  rule_5: 'high',
  rule_6: 'medium',
  rule_7: 'low',
};

/** Rules that on their own justify opening a non-conformance report. */
const NCR_TRIGGERING_RULES: readonly SpcRule[] = ['rule_1', 'rule_5'];

@Injectable()
export class SpcService {
  private readonly logger = new Logger(SpcService.name);

  constructor(
    @InjectRepository(SpcControlChart)
    private readonly chartRepo: Repository<SpcControlChart>,
    @InjectRepository(SpcObservation)
    private readonly observationRepo: Repository<SpcObservation>,
    @InjectRepository(SpcViolation)
    private readonly violationRepo: Repository<SpcViolation>,
    @InjectRepository(SpcCapabilityStudy)
    private readonly capabilityRepo: Repository<SpcCapabilityStudy>,
    @InjectRepository(SpcGaugeRrStudy)
    private readonly gaugeRepo: Repository<SpcGaugeRrStudy>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly quality?: QualityService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  private round6(value: number | undefined): number | null {
    return value === undefined || !Number.isFinite(value) ? null : round(value, 6);
  }

  // ------------------------------------------------------------------
  // Charts
  // ------------------------------------------------------------------

  async listCharts(
    orgId: string,
    filters: { status?: string; chart_type?: string; q?: string } = {},
  ): Promise<SpcControlChart[]> {
    const qb = this.chartRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (
      filters.status &&
      (SPC_CHART_STATUSES as readonly string[]).includes(filters.status)
    ) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (
      filters.chart_type &&
      (SPC_CHART_TYPES as readonly string[]).includes(filters.chart_type)
    ) {
      qb.andWhere('c.chart_type = :chartType', { chartType: filters.chart_type });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(c.chart_code) LIKE :term OR LOWER(c.title) LIKE :term OR LOWER(c.process_name) LIKE :term OR LOWER(c.sku) LIKE :term OR LOWER(c.characteristic) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('c.created_at', 'DESC').take(200).getMany();
  }

  async getChart(orgId: string, id: string): Promise<SpcControlChart> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!chart) throw new NotFoundException('Control chart not found');
    return chart;
  }

  async createChart(
    actor: any,
    body: {
      chart_code?: string;
      title: string;
      chart_type: string;
      process_name?: string;
      sku?: string;
      characteristic?: string;
      unit?: string;
      subgroup_size?: number;
      status?: string;
      lower_spec_limit?: number;
      upper_spec_limit?: number;
      target_value?: number;
      enabled_rules?: string[];
      notes?: string;
    },
  ): Promise<SpcControlChart> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'chart_type']);
    const chartType = requireEnum<SpcChartType>(
      body.chart_type,
      'chart_type',
      SPC_CHART_TYPES,
    );

    const title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    const lsl = requireNumber(body.lower_spec_limit, 'lower_spec_limit', {
      min: -1e12,
      max: 1e12,
    });
    const usl = requireNumber(body.upper_spec_limit, 'upper_spec_limit', {
      min: -1e12,
      max: 1e12,
    });
    if (lsl !== undefined && usl !== undefined && usl <= lsl) {
      throw new BadRequestException(
        'upper_spec_limit must be greater than lower_spec_limit',
      );
    }
    const target = requireNumber(body.target_value, 'target_value', {
      min: -1e12,
      max: 1e12,
    });
    if (
      target !== undefined &&
      lsl !== undefined &&
      usl !== undefined &&
      (target < lsl || target > usl)
    ) {
      throw new BadRequestException(
        'target_value must lie between the specification limits',
      );
    }

    const isVariable = VARIABLE_CHART_TYPES.includes(chartType);
    const requestedSubgroup = requireNumber(body.subgroup_size, 'subgroup_size', {
      min: 1,
      max: MAX_SUBGROUP_SIZE,
    });
    const subgroupSize = Math.round(requestedSubgroup ?? (isVariable ? 5 : 1));
    if (isVariable && chartType !== 'i_mr' && subgroupSize < 2) {
      throw new BadRequestException(
        'subgroup_size must be at least 2 for xbar_r and xbar_s charts',
      );
    }
    if (chartType === 'i_mr') {
      // I-MR is a chart of individuals; the subgroup size is fixed at 1.
      body.subgroup_size = 1;
    }

    const enabledRules = this.sanitizeRules(body.enabled_rules);
    const status: SpcChartStatus = body.status
      ? requireEnum<SpcChartStatus>(
          body.status,
          'status',
          SPC_CHART_STATUSES,
        )
      : 'active';

    const chartCode =
      requireString(body.chart_code, 'chart_code', { min: 3, max: 80 }) ||
      `SPC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now()
        .toString()
        .slice(-5)}`;

    const duplicate = await this.chartRepo.findOne({
      where: { organization_id: orgId, chart_code: chartCode },
    });
    if (duplicate) {
      throw new ConflictException(
        `A control chart with code ${chartCode} already exists`,
      );
    }

    const saved = await this.chartRepo.save(
      this.chartRepo.create({
        organization_id: orgId,
        chart_code: chartCode,
        title,
        chart_type: chartType,
        process_name: String(body.process_name || '').trim().slice(0, 40),
        sku: String(body.sku || '').trim().slice(0, 120),
        characteristic: String(body.characteristic || '').trim().slice(0, 250),
        unit: String(body.unit || '').trim().slice(0, 30),
        subgroup_size: chartType === 'i_mr' ? 1 : subgroupSize,
        status,
        lower_spec_limit: this.round6(lsl),
        upper_spec_limit: this.round6(usl),
        target_value: this.round6(target),
        enabled_rules: enabledRules,
        notes: String(body.notes || '').trim(),
        owner_id: actor.id || null,
        owner_name: this.actorName(actor),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.chart_create',
      resource_type: 'spc_control_chart',
      resource_id: saved.id,
      metadata: {
        chart_code: saved.chart_code,
        chart_type: saved.chart_type,
        lower_spec_limit: saved.lower_spec_limit,
        upper_spec_limit: saved.upper_spec_limit,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'spc.chart_created', {
      chart_id: saved.id,
      chart_code: saved.chart_code,
      chart_type: saved.chart_type,
      process_name: saved.process_name,
      sku: saved.sku,
    });

    return saved;
  }

  async updateChart(
    actor: any,
    id: string,
    body: {
      title?: string;
      process_name?: string;
      sku?: string;
      characteristic?: string;
      unit?: string;
      subgroup_size?: number;
      status?: string;
      lower_spec_limit?: number | null;
      upper_spec_limit?: number | null;
      target_value?: number | null;
      enabled_rules?: string[];
      notes?: string;
      version?: number;
    },
  ): Promise<SpcControlChart> {
    const orgId = actor.organization_id;
    const chart = await this.getChart(orgId, id);

    if (body.version !== undefined && Number(body.version) !== chart.version) {
      throw new ConflictException(
        'Control chart was updated by another member; refresh and retry',
      );
    }

    if (body.status !== undefined) {
      chart.status = requireEnum(body.status, 'status', SPC_CHART_STATUSES);
    }
    if (body.title !== undefined) {
      chart.title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    }
    if (body.process_name !== undefined) {
      chart.process_name = String(body.process_name).trim().slice(0, 40);
    }
    if (body.sku !== undefined) {
      chart.sku = String(body.sku).trim().slice(0, 120);
    }
    if (body.characteristic !== undefined) {
      chart.characteristic = String(body.characteristic).trim().slice(0, 250);
    }
    if (body.unit !== undefined) {
      chart.unit = String(body.unit).trim().slice(0, 30);
    }
    if (body.subgroup_size !== undefined) {
      const size = Math.round(
        requireNumber(body.subgroup_size, 'subgroup_size', {
          min: 1,
          max: MAX_SUBGROUP_SIZE,
          required: true,
        })!,
      );
      if (
        VARIABLE_CHART_TYPES.includes(chart.chart_type) &&
        chart.chart_type !== 'i_mr' &&
        size < 2
      ) {
        throw new BadRequestException(
          'subgroup_size must be at least 2 for xbar_r and xbar_s charts',
        );
      }
      chart.subgroup_size = chart.chart_type === 'i_mr' ? 1 : size;
    }
    if (body.lower_spec_limit !== undefined) {
      chart.lower_spec_limit =
        body.lower_spec_limit === null
          ? null
          : this.round6(
              requireNumber(body.lower_spec_limit, 'lower_spec_limit', {
                min: -1e12,
                max: 1e12,
                required: true,
              }),
            );
    }
    if (body.upper_spec_limit !== undefined) {
      chart.upper_spec_limit =
        body.upper_spec_limit === null
          ? null
          : this.round6(
              requireNumber(body.upper_spec_limit, 'upper_spec_limit', {
                min: -1e12,
                max: 1e12,
                required: true,
              }),
            );
    }
    if (body.target_value !== undefined) {
      chart.target_value =
        body.target_value === null
          ? null
          : this.round6(
              requireNumber(body.target_value, 'target_value', {
                min: -1e12,
                max: 1e12,
                required: true,
              }),
            );
    }
    if (
      chart.lower_spec_limit !== null &&
      chart.upper_spec_limit !== null &&
      chart.upper_spec_limit <= chart.lower_spec_limit
    ) {
      throw new BadRequestException(
        'upper_spec_limit must be greater than lower_spec_limit',
      );
    }
    if (
      chart.target_value !== null &&
      chart.lower_spec_limit !== null &&
      chart.upper_spec_limit !== null &&
      (chart.target_value < chart.lower_spec_limit ||
        chart.target_value > chart.upper_spec_limit)
    ) {
      throw new BadRequestException(
        'target_value must lie between the specification limits',
      );
    }
    if (body.enabled_rules !== undefined) {
      chart.enabled_rules = this.sanitizeRules(body.enabled_rules);
    }
    if (body.notes !== undefined) {
      chart.notes = String(body.notes).trim();
    }

    chart.version = (chart.version || 1) + 1;
    const saved = await this.chartRepo.save(chart);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.chart_update',
      resource_type: 'spc_control_chart',
      resource_id: saved.id,
      metadata: { chart_code: saved.chart_code, status: saved.status },
    });

    return saved;
  }

  private sanitizeRules(rules: unknown): string[] {
    if (!Array.isArray(rules) || !rules.length) return [...SPC_RULES];
    const selected = rules.filter(
      (rule): rule is string =>
        typeof rule === 'string' && (SPC_RULES as readonly string[]).includes(rule),
    );
    if (!selected.length) {
      throw new BadRequestException(
        `enabled_rules must contain at least one of: ${SPC_RULES.join(', ')}`,
      );
    }
    // Preserve the canonical rule order so the UI is deterministic.
    return SPC_RULES.filter((rule) => selected.includes(rule));
  }

  // ------------------------------------------------------------------
  // Observations
  // ------------------------------------------------------------------

  async listObservations(
    orgId: string,
    chartId: string,
    limit = 500,
  ): Promise<SpcObservation[]> {
    return this.observationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .andWhere('o.chart_id = :chartId', { chartId })
      .orderBy('o.sequence', 'ASC')
      .take(Math.min(Math.max(limit, 1), 2000))
      .getMany();
  }

  /**
   * Record one or more observations.
   *
   * A batch is accepted because a subgroup is the atomic unit of SPC data:
   * recording a subgroup atomically prevents a half-written subgroup from
   * corrupting the range estimator.
   */
  async recordObservations(
    actor: any,
    chartId: string,
    body: {
      values: number[];
      units_inspected?: number[];
      lot_number?: string;
      operator_name?: string;
      source?: string;
      inspection_id?: string;
      notes?: string;
      observed_at?: string;
    },
  ): Promise<{ observations: SpcObservation[]; chart: SpcControlChart }> {
    const orgId = actor.organization_id;
    const chart = await this.getChart(orgId, chartId);

    if (!Array.isArray(body.values) || !body.values.length) {
      throw new BadRequestException(
        'values must be a non-empty array of measurements',
      );
    }
    if (body.values.length > 500) {
      throw new BadRequestException('values may contain at most 500 entries');
    }

    const source = body.source
      ? requireEnum(body.source, 'source', [
          'manual',
          'inspection',
          'sensor',
          'import',
          'api',
        ])
      : 'manual';

    const isAttribute = ATTRIBUTE_CHART_TYPES.includes(chart.chart_type);
    if (!isAttribute) {
      for (const value of body.values) {
        if (!Number.isFinite(Number(value))) {
          throw new BadRequestException('values must contain finite numbers');
        }
      }
    } else {
      for (const value of body.values) {
        if (!Number.isFinite(Number(value)) || Number(value) < 0) {
          throw new BadRequestException(
            'attribute chart values must be non-negative defect counts',
          );
        }
      }
      if (chart.chart_type === 'u' || chart.chart_type === 'p') {
        if (!Array.isArray(body.units_inspected)) {
          throw new BadRequestException(
            'units_inspected is required for u and p charts',
          );
        }
        if (body.units_inspected.length !== body.values.length) {
          throw new BadRequestException(
            'units_inspected must have the same length as values',
          );
        }
        for (const units of body.units_inspected) {
          if (!Number.isFinite(Number(units)) || Number(units) <= 0) {
            throw new BadRequestException(
              'units_inspected must contain positive numbers',
            );
          }
        }
      }
    }

    optionalUuid(body.inspection_id, 'inspection_id');
    const observedAt = optionalDate(body.observed_at, 'observed_at') ?? new Date();

    const last = await this.observationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .andWhere('o.chart_id = :chartId', { chartId })
      .orderBy('o.sequence', 'DESC')
      .take(1)
      .getOne();
    let sequence = (last?.sequence ?? 0) + 1;

    const created = this.observationRepo.create(
      body.values.map((value, index) => ({
        organization_id: orgId,
        chart_id: chartId,
        sequence: sequence + index,
        value: round(Number(value), 6),
        units_inspected: Array.isArray(body.units_inspected)
          ? Math.round(Number(body.units_inspected[index]))
          : null,
        lot_number: String(body.lot_number || '').trim().slice(0, 120),
        operator_name: String(body.operator_name || '').trim().slice(0, 200),
        source,
        inspection_id: body.inspection_id || null,
        notes: String(body.notes || '').trim(),
        observed_at: observedAt,
        recorded_by: actor.id || null,
        recorded_by_name: this.actorName(actor),
      })),
    );

    const saved = await this.observationRepo.save(created);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.observations_record',
      resource_type: 'spc_control_chart',
      resource_id: chartId,
      metadata: {
        chart_code: chart.chart_code,
        count: saved.length,
        source,
        first_sequence: saved[0]?.sequence,
      },
    });

    return { observations: saved, chart };
  }

  // ------------------------------------------------------------------
  // Analysis
  // ------------------------------------------------------------------

  /**
   * Recompute control limits and rule violations for a chart.
   *
   * Violations already recorded for this chart are reconciled: newly detected
   * patterns are inserted, and patterns that no longer hold (because data was
   * removed or the limits changed) are marked dismissed with a recorded
   * reason rather than deleted, preserving the audit trail.
   */
  async analyzeChart(
    actor: any,
    chartId: string,
    options: { persist?: boolean } = {},
  ): Promise<{
    chart: SpcControlChart;
    limits: ControlLimits | null;
    plotted: number[];
    violations: SpcViolation[];
    statistics: Record<string, any>;
  }> {
    const orgId = actor.organization_id;
    const chart = await this.getChart(orgId, chartId);
    const observations = await this.listObservations(orgId, chartId, 2000);

    if (!observations.length) {
      throw new BadRequestException(
        'This control chart has no observations to analyze',
      );
    }

    const values = observations.map((o) => Number(o.value));
    const units = observations.map((o) => o.units_inspected);
    const hasUnits = units.every((u) => u !== null && u !== undefined);

    const limits = computeControlLimits(chart.chart_type, values, {
      subgroupSize: chart.subgroup_size,
      unitsInspected: hasUnits ? (units as number[]) : undefined,
    });

    const statistics: Record<string, any> = {};
    let plotted: number[] = [];

    if (chart.chart_type === 'xbar_r' || chart.chart_type === 'xbar_s') {
      const { subgroups, discardedObservations } = toSubgroups(
        values,
        chart.subgroup_size,
      );
      plotted = subgroups.map((s) => mean(s)!);
      const subgroupRanges = subgroups.map((s) => {
        const min = Math.min(...s);
        const max = Math.max(...s);
        return max - min;
      });
      statistics.subgroup_count = subgroups.length;
      statistics.discarded_observations = discardedObservations;
      statistics.average_range = round(mean(subgroupRanges) ?? 0, 6);
      statistics.average_std_dev = round(
        mean(subgroups.map((s) => sampleStdDev(s) ?? 0)) ?? 0,
        6,
      );
      statistics.pooled_within_sigma = this.round6(
        pooledWithinSigma(subgroups),
      );
    } else if (chart.chart_type === 'i_mr') {
      plotted = values;
      statistics.observation_count = values.length;
    } else {
      plotted = values;
      statistics.observation_count = values.length;
      if (chart.chart_type === 'p' || chart.chart_type === 'u') {
        statistics.total_units_inspected = units.reduce(
          (sum: number, u: number) => sum + u,
          0,
        );
        statistics.total_defects = values.reduce((sum, v) => sum + v, 0);
      }
    }

    const overallStats = describeStats(values);
    statistics.mean = this.round6(overallStats?.mean);
    statistics.std_dev = this.round6(overallStats?.stdDev);
    statistics.min = this.round6(overallStats?.min);
    statistics.max = this.round6(overallStats?.max);

    const detected = limits
      ? detectRuleViolations(plotted, limits).filter((violation) =>
          chart.enabled_rules.includes(violation.rule),
        )
      : [];

    const existing = await this.violationRepo.find({
      where: { organization_id: orgId, chart_id: chartId },
      order: { created_at: 'ASC' },
    });

    const persisted: SpcViolation[] = [];
    const persist = options.persist !== false;

    for (const violation of detected) {
      const match = existing.find(
        (candidate) =>
          candidate.rule === violation.rule &&
          candidate.start_index === violation.startIndex &&
          candidate.end_index === violation.endIndex &&
          candidate.status !== 'dismissed',
      );
      if (match) {
        persisted.push(match);
        continue;
      }

      const severity = RULE_SEVERITY[violation.rule];
      const created = this.violationRepo.create({
        organization_id: orgId,
        chart_id: chartId,
        rule: violation.rule,
        severity,
        status: 'open',
        start_index: violation.startIndex,
        end_index: violation.endIndex,
        point_count: violation.pointCount,
        description: violation.description,
        trigger_value: this.round6(
          plotted[violation.startIndex] ?? plotted[violation.endIndex],
        ),
        center_line: this.round6(limits?.centerLine),
        upper_control_limit: this.round6(limits?.ucl),
        lower_control_limit: this.round6(limits?.lcl),
        owner_id: actor.id || null,
        owner_name: this.actorName(actor),
      });

      const savedViolation = persist
        ? await this.violationRepo.save(created)
        : created;
      persisted.push(savedViolation);

      if (persist) {
        await this.auditService.log({
          organization_id: orgId,
          actor_user_id: actor.id,
          action: 'spc.violation_detected',
          resource_type: 'spc_violation',
          resource_id: savedViolation.id,
          metadata: {
            chart_code: chart.chart_code,
            rule: savedViolation.rule,
            severity: savedViolation.severity,
          },
        });

        await this.escalateViolation(actor, chart, savedViolation);
      }
    }

    // Reconcile stale violations that no longer reproduce.
    if (persist) {
      for (const candidate of existing) {
        if (
          candidate.status !== 'open' &&
          candidate.status !== 'investigating'
        ) {
          continue;
        }
        const stillDetected = detected.some(
          (violation) =>
            violation.rule === candidate.rule &&
            violation.startIndex === candidate.start_index &&
            violation.endIndex === candidate.end_index,
        );
        if (!stillDetected) {
          candidate.status = 'dismissed';
          candidate.investigation_notes = `Automatically dismissed: the pattern no longer reproduces after recomputation (${new Date().toISOString()}).`;
          candidate.version = (candidate.version || 1) + 1;
          await this.violationRepo.save(candidate);
        }
      }
    }

    if (persist && limits) {
      chart.center_line = this.round6(limits.centerLine);
      chart.upper_control_limit = this.round6(limits.ucl);
      chart.lower_control_limit = this.round6(limits.lcl);
      chart.process_sigma = this.round6(limits.sigma);
      chart.observation_count = observations.length;
      chart.violation_count = persisted.filter((v) => v.status !== 'dismissed')
        .length;
      chart.last_analyzed_at = new Date();
      chart.version = (chart.version || 1) + 1;
      await this.chartRepo.save(chart);
    }

    if (persist) {
      await this.webhooks?.dispatchEvent(orgId, 'spc.chart_analyzed', {
        chart_id: chart.id,
        chart_code: chart.chart_code,
        chart_type: chart.chart_type,
        center_line: limits?.centerLine,
        ucl: limits?.ucl,
        lcl: limits?.lcl,
        violations: detected.length,
      });
    }

    return {
      chart,
      limits: limits ?? null,
      plotted,
      violations: persisted,
      statistics,
    };
  }

  /**
   * Escalate a newly detected violation into the wider quality system.
   *
   * Rule 1 and rule 5 violations are strong enough evidence to open an NCR
   * and an Operations containment task. Failures in the downstream systems
   * are logged but never roll back the SPC analysis itself.
   */
  private async escalateViolation(
    actor: any,
    chart: SpcControlChart,
    violation: SpcViolation,
  ): Promise<void> {
    const orgId = actor.organization_id;

    if (
      this.quality &&
      NCR_TRIGGERING_RULES.includes(violation.rule as SpcRule)
    ) {
      try {
        const ncr = await this.quality.createNcr(actor, {
          title: `SPC special cause: ${chart.title}`.slice(0, 250),
          severity: violation.severity === 'critical' ? 'critical' : 'major',
          defect_category: 'dimensional',
          description: `${violation.description} Chart ${chart.chart_code} (${chart.process_name || 'unspecified process'}) triggered ${violation.rule}.`,
        });
        violation.ncr_id = ncr.id;
        await this.violationRepo.save(violation);
      } catch (err: any) {
        this.logger.warn(
          `Could not open an NCR for SPC violation ${violation.id}: ${err?.message || err}`,
        );
      }
    }

    if (
      this.operations &&
      (violation.severity === 'critical' || violation.severity === 'high')
    ) {
      try {
        const task = await this.operations.create(
          actor,
          {
            title: `Investigate SPC violation on ${chart.chart_code}`.slice(
              0,
              200,
            ),
            description: `${violation.description} Process: ${chart.process_name || 'unspecified'}.`,
            priority: violation.severity === 'critical' ? 'critical' : 'high',
          },
          `spc_violation:${violation.id}`,
        );
        violation.operation_task_id = task.id;
        await this.violationRepo.save(violation);
      } catch (err: any) {
        this.logger.warn(
          `Could not create an Operations task for SPC violation ${violation.id}: ${err?.message || err}`,
        );
      }
    }

    if (this.notifications && chart.owner_id && chart.owner_id !== actor.id) {
      try {
        await this.notifications.sendInApp(chart.owner_id, {
          title: `SPC special cause on ${chart.chart_code}`,
          body: violation.description.slice(0, 400),
          type: 'spc_violation',
          priority: violation.severity === 'critical' ? 'urgent' : 'high',
          action: `/workspace/spc?chart=${chart.id}`,
          metadata: { chart_id: chart.id, violation_id: violation.id },
        });
      } catch (err: any) {
        this.logger.warn(
          `SPC violation notification failed for ${violation.id}: ${err?.message || err}`,
        );
      }
    }

    await this.webhooks?.dispatchEvent(orgId, 'spc.violation_detected', {
      chart_id: chart.id,
      chart_code: chart.chart_code,
      violation_id: violation.id,
      rule: violation.rule,
      severity: violation.severity,
      description: violation.description,
    });
  }

  // ------------------------------------------------------------------
  // Violations
  // ------------------------------------------------------------------

  /**
   * Map chart id to chart code for a single organisation.
   *
   * The list endpoints surface the chart code alongside each row so a client
   * can label a violation or a study without an extra request per record.
   */
  private async chartCodeMap(orgId: string): Promise<Map<string, string>> {
    const charts = await this.chartRepo.find({
      where: { organization_id: orgId },
      select: { id: true, chart_code: true },
    });
    return new Map(charts.map((chart) => [chart.id, chart.chart_code]));
  }

  async listViolations(
    orgId: string,
    filters: { status?: string; severity?: string; chart_id?: string; q?: string } = {},
  ): Promise<(SpcViolation & { chart_code: string | null })[]> {
    const qb = this.violationRepo
      .createQueryBuilder('v')
      .where('v.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('v.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      qb.andWhere('v.severity = :severity', { severity: filters.severity });
    }
    if (filters.chart_id) {
      qb.andWhere('v.chart_id = :chartId', { chartId: filters.chart_id });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere('LOWER(v.description) LIKE :term', { term });
    }
    const violations = await qb
      .orderBy('v.created_at', 'DESC')
      .take(200)
      .getMany();
    const chartCodes = await this.chartCodeMap(orgId);
    return violations.map((violation) => ({
      ...violation,
      chart_code: chartCodes.get(violation.chart_id) ?? null,
    }));
  }

  async updateViolation(
    actor: any,
    id: string,
    body: {
      status?: string;
      severity?: string;
      investigation_notes?: string;
      root_cause?: string;
      corrective_action?: string;
      version?: number;
    },
  ): Promise<SpcViolation> {
    const orgId = actor.organization_id;
    const violation = await this.violationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!violation) throw new NotFoundException('SPC violation not found');

    if (body.version !== undefined && Number(body.version) !== violation.version) {
      throw new ConflictException(
        'Violation was updated by another member; refresh and retry',
      );
    }

    if (body.status !== undefined && body.status !== violation.status) {
      const allowed = VIOLATION_TRANSITIONS[violation.status] ?? [];
      if (!allowed.includes(body.status)) {
        throw new ConflictException(
          `Cannot transition violation from ${violation.status} to ${body.status}`,
        );
      }
      if (
        (body.status === 'dismissed' || body.status === 'closed') &&
        !String(body.investigation_notes || violation.investigation_notes || '').trim()
      ) {
        throw new BadRequestException(
          'A closing or dismissal note is required to close or dismiss a violation',
        );
      }
      violation.status = requireEnum<SpcViolationStatus>(
        body.status,
        'status',
        SPC_VIOLATION_STATUSES,
      );
      if (body.status === 'closed' || body.status === 'dismissed') {
        violation.closed_at = new Date();
      }
    }

    if (body.severity !== undefined) {
      violation.severity = requireEnum<SpcViolationSeverity>(
        body.severity,
        'severity',
        SPC_VIOLATION_SEVERITIES,
      );
    }
    if (body.investigation_notes !== undefined) {
      violation.investigation_notes = String(body.investigation_notes).trim();
    }
    if (body.root_cause !== undefined) {
      violation.root_cause = String(body.root_cause).trim();
    }
    if (body.corrective_action !== undefined) {
      violation.corrective_action = String(body.corrective_action).trim();
    }

    violation.version = (violation.version || 1) + 1;
    const saved = await this.violationRepo.save(violation);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.violation_update',
      resource_type: 'spc_violation',
      resource_id: saved.id,
      metadata: { status: saved.status, severity: saved.severity },
    });

    await this.webhooks?.dispatchEvent(orgId, 'spc.violation_updated', {
      violation_id: saved.id,
      chart_id: saved.chart_id,
      status: saved.status,
      severity: saved.severity,
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Capability studies
  // ------------------------------------------------------------------

  async listCapabilityStudies(
    orgId: string,
    filters: { chart_id?: string; verdict?: string } = {},
  ): Promise<(SpcCapabilityStudy & { chart_code: string | null })[]> {
    const qb = this.capabilityRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.chart_id) {
      qb.andWhere('s.chart_id = :chartId', { chartId: filters.chart_id });
    }
    if (filters.verdict) {
      qb.andWhere('s.verdict = :verdict', { verdict: filters.verdict });
    }
    const studies = await qb
      .orderBy('s.created_at', 'DESC')
      .take(100)
      .getMany();
    const chartCodes = await this.chartCodeMap(orgId);
    return studies.map((study) => ({
      ...study,
      chart_code: chartCodes.get(study.chart_id) ?? null,
    }));
  }

  /**
   * Run a capability study over a chart's observations.
   *
   * The study is immutable: re-running writes a new snapshot so a previously
   * issued capability number can always be reproduced.
   */
  async runCapabilityStudy(
    actor: any,
    chartId: string,
    body: {
      lower_spec_limit?: number | null;
      upper_spec_limit?: number | null;
      target_value?: number | null;
      notes?: string;
    } = {},
  ): Promise<SpcCapabilityStudy> {
    const orgId = actor.organization_id;
    const chart = await this.getChart(orgId, chartId);
    const observations = await this.listObservations(orgId, chartId, 2000);

    if (observations.length < MIN_CAPABILITY_SAMPLE) {
      throw new BadRequestException(
        `A capability study needs at least ${MIN_CAPABILITY_SAMPLE} observations (chart has ${observations.length})`,
      );
    }

    const lsl =
      body.lower_spec_limit === undefined
        ? chart.lower_spec_limit
        : body.lower_spec_limit === null
          ? null
          : Number(body.lower_spec_limit);
    const usl =
      body.upper_spec_limit === undefined
        ? chart.upper_spec_limit
        : body.upper_spec_limit === null
          ? null
          : Number(body.upper_spec_limit);
    const target =
      body.target_value === undefined
        ? chart.target_value
        : body.target_value === null
          ? null
          : Number(body.target_value);

    if (lsl === null && usl === null) {
      throw new BadRequestException(
        'At least one specification limit is required for a capability study',
      );
    }
    if (lsl !== null && usl !== null && usl <= lsl) {
      throw new BadRequestException(
        'upper_spec_limit must be greater than lower_spec_limit',
      );
    }

    const values = observations.map((o) => Number(o.value));
    const stats = describeStats(values)!;

    // Short-term sigma comes from within-subgroup variation when the chart is
    // a subgrouped variable chart; otherwise it equals the overall sigma.
    let withinSigma: number | undefined;
    if (
      chart.chart_type === 'xbar_r' ||
      chart.chart_type === 'xbar_s'
    ) {
      const { subgroups } = toSubgroups(values, chart.subgroup_size);
      withinSigma = pooledWithinSigma(subgroups);
    }
    if (withinSigma === undefined || !(withinSigma > 0)) {
      withinSigma = stats.stdDev;
    }

    const capability = computeCapability(values, {
      lowerSpecLimit: lsl,
      upperSpecLimit: usl,
      target,
      withinSigma,
      overallSigma: stats.stdDev,
    });

    const studyCode = `CAP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now()
      .toString()
      .slice(-5)}`;

    const saved = await this.capabilityRepo.save(
      this.capabilityRepo.create({
        organization_id: orgId,
        chart_id: chartId,
        study_code: studyCode,
        sample_size: observations.length,
        observed_mean: this.round6(stats.mean),
        observed_std_dev: this.round6(stats.stdDev),
        within_sigma: this.round6(withinSigma),
        overall_sigma: this.round6(stats.stdDev),
        lower_spec_limit: this.round6(lsl ?? undefined),
        upper_spec_limit: this.round6(usl ?? undefined),
        target_value: this.round6(target ?? undefined),
        cp: capability.cp === undefined ? null : round(capability.cp, 4),
        cpk: capability.cpk === undefined ? null : round(capability.cpk, 4),
        pp: capability.pp === undefined ? null : round(capability.pp, 4),
        ppk: capability.ppk === undefined ? null : round(capability.ppk, 4),
        ppm_above:
          capability.ppmAbove === undefined
            ? null
            : round(capability.ppmAbove, 2),
        ppm_below:
          capability.ppmBelow === undefined
            ? null
            : round(capability.ppmBelow, 2),
        ppm_out_of_spec:
          capability.ppmOutOfSpec === undefined
            ? null
            : round(capability.ppmOutOfSpec, 2),
        verdict: capability.verdict,
        rationale: capability.rationale,
        notes: String(body.notes || '').trim(),
        created_by: actor.id || null,
        created_by_name: this.actorName(actor),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.capability_study',
      resource_type: 'spc_capability_study',
      resource_id: saved.id,
      metadata: {
        chart_code: chart.chart_code,
        cp: saved.cp,
        cpk: saved.cpk,
        ppk: saved.ppk,
        verdict: saved.verdict,
        sample_size: saved.sample_size,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'spc.capability_study_completed', {
      study_id: saved.id,
      chart_id: chartId,
      chart_code: chart.chart_code,
      cp: saved.cp,
      cpk: saved.cpk,
      ppk: saved.ppk,
      verdict: saved.verdict,
      ppm_out_of_spec: saved.ppm_out_of_spec,
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Gauge R&R
  // ------------------------------------------------------------------

  async listGaugeStudies(
    orgId: string,
    filters: { chart_id?: string } = {},
  ): Promise<(SpcGaugeRrStudy & { chart_code: string | null })[]> {
    const qb = this.gaugeRepo
      .createQueryBuilder('g')
      .where('g.organization_id = :orgId', { orgId });
    if (filters.chart_id) {
      qb.andWhere('g.chart_id = :chartId', { chartId: filters.chart_id });
    }
    const studies = await qb
      .orderBy('g.created_at', 'DESC')
      .take(100)
      .getMany();
    const chartCodes = await this.chartCodeMap(orgId);
    return studies.map((study) => ({
      ...study,
      chart_code: chartCodes.get(study.chart_id) ?? null,
    }));
  }

  /**
   * Run a Gauge R&R study from a crossed measurement matrix.
   *
   * `parts` and `operators` define the grid; `measurements` holds the
   * readings in part-major order. A study without at least two parts and two
   * operators cannot separate repeatability from reproducibility.
   */
  async runGaugeStudy(
    actor: any,
    chartId: string,
    body: {
      parts: string[];
      operators: string[];
      measurements: number[];
      asset_id?: string;
      instrument_name?: string;
      measurement_method?: string;
      lower_spec_limit?: number | null;
      upper_spec_limit?: number | null;
      notes?: string;
    },
  ): Promise<SpcGaugeRrStudy> {
    const orgId = actor.organization_id;
    const chart = await this.getChart(orgId, chartId);
    optionalUuid(body.asset_id, 'asset_id');

    if (!Array.isArray(body.parts) || body.parts.length < 2) {
      throw new BadRequestException('A Gauge R&R study needs at least 2 parts');
    }
    if (!Array.isArray(body.operators) || body.operators.length < 2) {
      throw new BadRequestException(
        'A Gauge R&R study needs at least 2 operators',
      );
    }
    if (!Array.isArray(body.measurements)) {
      throw new BadRequestException('measurements must be an array');
    }
    const expected = body.parts.length * body.operators.length;
    if (body.measurements.length !== expected) {
      throw new BadRequestException(
        `measurements must contain ${expected} values (parts x operators)`,
      );
    }
    for (const value of body.measurements) {
      if (!Number.isFinite(Number(value))) {
        throw new BadRequestException('measurements must contain finite numbers');
      }
    }

    const result = computeGaugeRR(
      body.parts.map((p) => String(p)),
      body.operators.map((o) => String(o)),
      body.measurements.map((m) => Number(m)),
    );

    const lsl =
      body.lower_spec_limit === undefined
        ? chart.lower_spec_limit
        : body.lower_spec_limit === null
          ? null
          : Number(body.lower_spec_limit);
    const usl =
      body.upper_spec_limit === undefined
        ? chart.upper_spec_limit
        : body.upper_spec_limit === null
          ? null
          : Number(body.upper_spec_limit);
    const tolerance = lsl !== null && usl !== null ? usl - lsl : null;
    const percentTol = percentTolerance(result.totalStdDev, tolerance);

    const studyCode = `GRR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now()
      .toString()
      .slice(-5)}`;

    const saved = await this.gaugeRepo.save(
      this.gaugeRepo.create({
        organization_id: orgId,
        chart_id: chartId,
        study_code: studyCode,
        asset_id: body.asset_id || null,
        instrument_name: String(body.instrument_name || '').trim().slice(0, 200),
        measurement_method: String(body.measurement_method || '')
          .trim()
          .slice(0, 120),
        part_count: body.parts.length,
        operator_count: body.operators.length,
        measurement_count: body.measurements.length,
        percent_study_variation:
          result.percentStudyVariation === undefined
            ? null
            : round(result.percentStudyVariation, 4),
        percent_tolerance:
          percentTol === undefined ? null : round(percentTol, 4),
        repeatability_std_dev: this.round6(result.repeatabilityStdDev),
        reproducibility_std_dev: this.round6(result.reproducibilityStdDev),
        total_std_dev: this.round6(result.totalStdDev),
        part_to_part_std_dev: this.round6(result.partToPartStdDev),
        ndc: result.ndc ?? null,
        verdict: result.verdict,
        rationale: result.rationale,
        notes: String(body.notes || '').trim(),
        created_by: actor.id || null,
        created_by_name: this.actorName(actor),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'spc.gauge_rr_study',
      resource_type: 'spc_gauge_rr_study',
      resource_id: saved.id,
      metadata: {
        chart_code: chart.chart_code,
        percent_study_variation: saved.percent_study_variation,
        ndc: saved.ndc,
        verdict: saved.verdict,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'spc.gauge_rr_completed', {
      study_id: saved.id,
      chart_id: chartId,
      percent_study_variation: saved.percent_study_variation,
      ndc: saved.ndc,
      verdict: saved.verdict,
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------

  async getSummary(orgId: string) {
    const [charts, violations, studies, gauges] = await Promise.all([
      this.chartRepo.find({ where: { organization_id: orgId } }),
      this.violationRepo.find({ where: { organization_id: orgId } }),
      this.capabilityRepo.find({ where: { organization_id: orgId } }),
      this.gaugeRepo.find({ where: { organization_id: orgId } }),
    ]);

    const openViolations = violations.filter(
      (v) => v.status !== 'closed' && v.status !== 'dismissed',
    );
    const capable = studies.filter((s) => s.verdict === 'capable').length;
    const marginal = studies.filter((s) => s.verdict === 'marginal').length;
    const incapable = studies.filter((s) => s.verdict === 'incapable').length;
    const latestByChart = new Map<string, SpcCapabilityStudy>();
    for (const study of studies) {
      const current = latestByChart.get(study.chart_id);
      if (
        !current ||
        new Date(study.created_at).getTime() >
          new Date(current.created_at).getTime()
      ) {
        latestByChart.set(study.chart_id, study);
      }
    }

    const chartHealth = charts.map((chart) => {
      const open = openViolations.filter((v) => v.chart_id === chart.id).length;
      const latest = latestByChart.get(chart.id);
      return {
        chart_id: chart.id,
        chart_code: chart.chart_code,
        title: chart.title,
        chart_type: chart.chart_type,
        process_name: chart.process_name,
        sku: chart.sku,
        status: chart.status,
        observation_count: chart.observation_count,
        open_violations: open,
        cpk: latest?.cpk ?? null,
        verdict: latest?.verdict ?? 'undefined',
      };
    });

    return {
      charts: {
        total: charts.length,
        active: charts.filter((c) => c.status === 'active').length,
        paused: charts.filter((c) => c.status === 'paused').length,
        draft: charts.filter((c) => c.status === 'draft').length,
      },
      violations: {
        total: violations.length,
        open: openViolations.length,
        critical: openViolations.filter((v) => v.severity === 'critical').length,
        high: openViolations.filter((v) => v.severity === 'high').length,
        closed: violations.filter((v) => v.status === 'closed').length,
        dismissed: violations.filter((v) => v.status === 'dismissed').length,
      },
      capability: {
        studies: studies.length,
        capable,
        marginal,
        incapable,
        average_cpk:
          studies.length > 0
            ? round(
                studies.reduce((sum, s) => sum + Number(s.cpk || 0), 0) /
                  studies.length,
                4,
              )
            : null,
      },
      gauge: {
        studies: gauges.length,
        acceptable: gauges.filter((g) => g.verdict === 'acceptable').length,
        marginal: gauges.filter((g) => g.verdict === 'marginal').length,
        unacceptable: gauges.filter((g) => g.verdict === 'unacceptable').length,
      },
      chart_health: chartHealth.sort(
        (a, b) => b.open_violations - a.open_violations,
      ),
    };
  }

  /**
   * Export the chart's observations and computed limits as CSV rows.
   * The controller renders the header; this returns one array per point plus
   * the freshly recomputed limits, so a client can plot the same control
   * limits that the export contains.
   */
  async exportChart(
    orgId: string,
    chartId: string,
  ): Promise<{
    chart: SpcControlChart;
    rows: any[][];
    limits: ControlLimits | null;
  }> {
    const chart = await this.getChart(orgId, chartId);
    const observations = await this.listObservations(orgId, chartId, 2000);
    const values = observations.map((o) => Number(o.value));
    const units = observations.map((o) => o.units_inspected);
    const hasUnits = units.every((u) => u !== null && u !== undefined);
    const limits = computeControlLimits(chart.chart_type, values, {
      subgroupSize: chart.subgroup_size,
      unitsInspected: hasUnits ? (units as number[]) : undefined,
    });

    let plotted: number[] = values;
    if (chart.chart_type === 'xbar_r' || chart.chart_type === 'xbar_s') {
      const { subgroups } = toSubgroups(values, chart.subgroup_size);
      plotted = subgroups.map((s) => mean(s)!);
    }

    const rows = observations.map((observation, index) => [
      observation.sequence,
      observation.observed_at instanceof Date
        ? observation.observed_at.toISOString()
        : observation.observed_at,
      observation.value,
      observation.units_inspected ?? '',
      observation.lot_number,
      observation.operator_name,
      plotted[index] ?? '',
      limits ? round(limits.ucl, 6) : '',
      limits ? round(limits.centerLine, 6) : '',
      limits ? round(limits.lcl, 6) : '',
      observation.notes,
    ]);

    return { chart, rows, limits: limits ?? null };
  }
}
