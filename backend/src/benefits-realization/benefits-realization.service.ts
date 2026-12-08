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
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  BENEFIT_CADENCE,
  BENEFIT_CATEGORY,
  BENEFIT_CONFIDENCE,
  BENEFIT_STATUS,
  BENEFIT_MILESTONE_STATUS,
  BenefitInitiative,
  BenefitMeasurement,
  BenefitMilestone,
  BenefitStatus,
} from './entities';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Linear regression slope/intercept used by the realisation forecast. */
function linearFit(points: Array<{ x: number; y: number }>) {
  const n = points.length;
  if (n < 2) return null;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

@Injectable()
export class BenefitsRealizationService {
  private readonly logger = new Logger(BenefitsRealizationService.name);

  constructor(
    @InjectRepository(BenefitInitiative)
    private readonly initiativeRepo: Repository<BenefitInitiative>,
    @InjectRepository(BenefitMeasurement)
    private readonly measurementRepo: Repository<BenefitMeasurement>,
    @InjectRepository(BenefitMilestone)
    private readonly milestoneRepo: Repository<BenefitMilestone>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  // ---------------------------------------------------------------- initiatives

  async listInitiatives(
    orgId: string,
    filters: {
      status?: string;
      category?: string;
      owner_user_id?: string;
      portfolio?: string;
      at_risk_only?: boolean;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.initiativeRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.category) qb.andWhere('i.category = :category', { category: filters.category });
    if (filters.owner_user_id) {
      qb.andWhere('i.owner_user_id = :owner', { owner: filters.owner_user_id });
    }
    if (filters.portfolio) qb.andWhere('i.portfolio = :portfolio', { portfolio: filters.portfolio });
    if (filters.at_risk_only) qb.andWhere('i.status = :atRisk', { atRisk: 'at_risk' });

    const [initiatives, total] = await qb
      .orderBy('i.target_date', 'ASC', 'NULLS LAST')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      initiatives,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async getInitiative(orgId: string, id: string) {
    const initiative = await this.assertInitiative(orgId, id);
    const [measurements, milestones] = await Promise.all([
      this.measurementRepo.find({
        where: { organization_id: orgId, initiative_id: id },
        order: { measured_at: 'DESC' },
      }),
      this.milestoneRepo.find({
        where: { organization_id: orgId, initiative_id: id },
        order: { target_date: 'ASC' },
      }),
    ]);
    return {
      ...initiative,
      measurement_records: measurements,
      milestone_records: milestones,
      forecast: this.forecastRealization(initiative, measurements),
    };
  }

  async createInitiative(actor: any, body: any) {
    requireFields(body, ['name']);
    const orgId = actor.organization_id;
    const name = requireString(body.name, 'name', { required: true, min: 3, max: 200 });
    const category = requireEnum(body.category || 'cost_reduction', 'category', BENEFIT_CATEGORY);
    const cadence = requireEnum(
      body.measurement_cadence || 'quarterly',
      'measurement_cadence',
      BENEFIT_CADENCE,
    );
    const existing = await this.initiativeRepo.findOne({
      where: { organization_id: orgId, name },
    });
    if (existing) {
      throw new BadRequestException('An initiative with this name already exists');
    }

    const saved = await this.initiativeRepo.save(
      this.initiativeRepo.create({
        organization_id: orgId,
        name,
        description: requireString(body.description, 'description', { max: 4000 }) || null,
        category,
        status: 'planned',
        owner_user_id: requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null,
        sponsor_user_id: requireString(body.sponsor_user_id, 'sponsor_user_id', { max: 120 }) || null,
        portfolio: requireString(body.portfolio, 'portfolio', { max: 120 }) || null,
        value_categories: Array.isArray(body.value_categories)
          ? body.value_categories.filter((v: unknown) => typeof v === 'string')
          : [],
        start_date: optionalDate(body.start_date, 'start_date') || null,
        target_date: optionalDate(body.target_date, 'target_date') || null,
        baseline_value: requireNumber(body.baseline_value, 'baseline_value') ?? 0,
        target_value: requireNumber(body.target_value, 'target_value') ?? 0,
        current_value: requireNumber(body.baseline_value, 'baseline_value') ?? 0,
        realized_value: 0,
        realization_percentage: 0,
        realization_target_percentage:
          requireNumber(body.realization_target_percentage, 'realization_target_percentage') ?? 100,
        currency: requireString(body.currency, 'currency', { max: 3 }) || 'USD',
        measurement_unit: requireString(body.measurement_unit, 'measurement_unit', { max: 60 }) || 'usd',
        measurement_cadence: cadence,
        investment_case_ref: requireString(body.investment_case_ref, 'investment_case_ref', { max: 200 }) || null,
        tags: Array.isArray(body.tags)
          ? body.tags.filter((tag: unknown) => typeof tag === 'string').slice(0, 30)
          : [],
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        created_by: actor?.id || null,
      }),
    );

    await this.audit(actor, orgId, 'benefit.initiative_create', saved.id, { name: saved.name });
    await this.dispatch(orgId, 'benefit.initiative_created', { initiative_id: saved.id, name });
    return saved;
  }

  async updateInitiative(orgId: string, id: string, actor: any, body: any) {
    const initiative = await this.assertInitiative(orgId, id);
    const changes: Record<string, unknown> = {};
    if (body.name !== undefined) {
      changes.name = requireString(body.name, 'name', { required: true, min: 3, max: 200 });
    }
    if (body.description !== undefined) {
      changes.description = requireString(body.description, 'description', { max: 4000 }) || null;
    }
    if (body.category !== undefined) {
      changes.category = requireEnum(body.category, 'category', BENEFIT_CATEGORY);
    }
    if (body.status !== undefined) {
      changes.status = requireEnum(body.status, 'status', BENEFIT_STATUS);
    }
    if (body.owner_user_id !== undefined) {
      changes.owner_user_id = requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null;
    }
    if (body.sponsor_user_id !== undefined) {
      changes.sponsor_user_id =
        requireString(body.sponsor_user_id, 'sponsor_user_id', { max: 120 }) || null;
    }
    if (body.portfolio !== undefined) {
      changes.portfolio = requireString(body.portfolio, 'portfolio', { max: 120 }) || null;
    }
    if (body.baseline_value !== undefined) {
      changes.baseline_value = requireNumber(body.baseline_value, 'baseline_value') ?? 0;
    }
    if (body.target_value !== undefined) {
      changes.target_value = requireNumber(body.target_value, 'target_value') ?? 0;
    }
    if (body.realization_target_percentage !== undefined) {
      changes.realization_target_percentage =
        requireNumber(body.realization_target_percentage, 'realization_target_percentage') ?? 100;
    }
    if (body.target_date !== undefined) {
      changes.target_date = optionalDate(body.target_date, 'target_date') || null;
    }
    if (body.start_date !== undefined) {
      changes.start_date = optionalDate(body.start_date, 'start_date') || null;
    }
    if (body.measurement_cadence !== undefined) {
      changes.measurement_cadence = requireEnum(
        body.measurement_cadence,
        'measurement_cadence',
        BENEFIT_CADENCE,
      );
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No updatable fields supplied');
    }
    Object.assign(initiative, changes);
    const saved = await this.initiativeRepo.save(initiative);
    await this.audit(actor, orgId, 'benefit.initiative_update', id, {
      fields: Object.keys(changes),
    });
    return saved;
  }

  async archiveInitiative(orgId: string, id: string, actor: any) {
    const initiative = await this.assertInitiative(orgId, id);
    initiative.status = 'archived';
    const saved = await this.initiativeRepo.save(initiative);
    await this.audit(actor, orgId, 'benefit.initiative_archive', id, {});
    return saved;
  }

  // ---------------------------------------------------------------- measurements

  async recordMeasurement(orgId: string, id: string, actor: any, body: any) {
    const initiative = await this.assertInitiative(orgId, id);
    requireFields(body, ['period', 'period_value']);
    const period = requireString(body.period, 'period', { required: true, min: 4, max: 20 });
    const periodValue = requireNumber(body.period_value, 'period_value', { required: true }) ?? 0;

    const periodStart = optionalDate(body.period_start, 'period_start') || null;
    const periodEnd = optionalDate(body.period_end, 'period_end') || null;
    const existing = await this.measurementRepo.findOne({
      where: { organization_id: orgId, initiative_id: id, period },
    });
    if (existing) {
      throw new BadRequestException(`A measurement for period ${period} already exists`);
    }

    const avoidedCost = requireNumber(body.avoided_cost, 'avoided_cost') ?? 0;
    const investment = requireNumber(body.investment, 'investment') ?? 0;
    const cumulative = round2(initiative.realized_value + periodValue);
    const measurement = await this.measurementRepo.save(
      this.measurementRepo.create({
        organization_id: orgId,
        initiative_id: id,
        period,
        period_start: periodStart,
        period_end: periodEnd,
        period_value: round2(periodValue),
        cumulative_value: cumulative,
        variant_value: round2(cumulative - initiative.target_value),
        realization_percentage: this.realizationPercentage(cumulative, initiative.target_value),
        avoided_cost: round2(avoidedCost),
        investment: round2(investment),
        confidence: requireEnum(
          body.confidence || 'medium',
          'confidence',
          BENEFIT_CONFIDENCE,
        ),
        evidence_reference: requireString(body.evidence_reference, 'evidence_reference', {
          max: 500,
        }) || null,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        recorded_by: actor?.id || null,
        measured_at: periodEnd || new Date(),
      }),
    );

    initiative.realized_value = cumulative;
    initiative.current_value = round2(initiative.current_value + periodValue);
    initiative.realization_percentage = this.realizationPercentage(
      cumulative,
      initiative.target_value,
    );
    initiative.status = this.deriveStatus(initiative);
    await this.initiativeRepo.save(initiative);

    await this.audit(actor, orgId, 'benefit.measurement_record', id, {
      period,
      period_value: periodValue,
    });
    await this.dispatch(orgId, 'benefit.measurement_recorded', {
      initiative_id: id,
      period,
      cumulative_value: cumulative,
    });
    return measurement;
  }

  async listMeasurements(orgId: string, initiativeId: string) {
    await this.assertInitiative(orgId, initiativeId);
    return this.measurementRepo.find({
      where: { organization_id: orgId, initiative_id: initiativeId },
      order: { measured_at: 'ASC' },
    });
  }

  // ----------------------------------------------------------------- milestones

  async addMilestone(orgId: string, id: string, actor: any, body: any) {
    await this.assertInitiative(orgId, id);
    requireFields(body, ['name']);
    const milestone = await this.milestoneRepo.save(
      this.milestoneRepo.create({
        organization_id: orgId,
        initiative_id: id,
        name: requireString(body.name, 'name', { required: true, min: 2, max: 200 }),
        deliverable: requireString(body.deliverable, 'deliverable', { max: 200 }) || null,
        target_date: optionalDate(body.target_date, 'target_date') || null,
        status: 'pending',
        owner_user_id: requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null,
        dependencies: Array.isArray(body.dependencies)
          ? body.dependencies.filter((d: unknown) => typeof d === 'string')
          : [],
        completed_at: null,
        notes: requireString(body.notes, 'notes', { max: 2000 }) || null,
      }),
    );
    await this.audit(actor, orgId, 'benefit.milestone_add', id, { milestone_id: milestone.id });
    return milestone;
  }

  async updateMilestone(
    orgId: string,
    initiativeId: string,
    milestoneId: string,
    actor: any,
    body: any,
  ) {
    const milestone = await this.milestoneRepo.findOne({
      where: { id: milestoneId, organization_id: orgId, initiative_id: initiativeId },
    });
    if (!milestone) throw new NotFoundException(`Milestone ${milestoneId} not found`);
    if (body.name !== undefined) {
      milestone.name = requireString(body.name, 'name', { required: true, min: 2, max: 200 });
    }
    if (body.target_date !== undefined) {
      milestone.target_date = optionalDate(body.target_date, 'target_date') || null;
    }
    if (body.owner_user_id !== undefined) {
      milestone.owner_user_id =
        requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null;
    }
    if (body.status !== undefined) {
      const next = requireEnum(body.status, 'status', BENEFIT_MILESTONE_STATUS);
      milestone.status = next;
      milestone.completed_at = next === 'completed' ? new Date() : null;
    }
    const saved = await this.milestoneRepo.save(milestone);
    await this.audit(actor, orgId, 'benefit.milestone_update', initiativeId, {
      milestone_id: milestoneId,
    });
    return saved;
  }

  async listMilestones(orgId: string, initiativeId: string) {
    await this.assertInitiative(orgId, initiativeId);
    return this.milestoneRepo.find({
      where: { organization_id: orgId, initiative_id: initiativeId },
      order: { target_date: 'ASC' },
    });
  }

  // ------------------------------------------------------------------ analytics

  async getPortfolioSummary(orgId: string) {
    const initiatives = await this.initiativeRepo.find({
      where: { organization_id: orgId },
    });
    const now = new Date();
    const byStatus: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let target = 0;
    let realized = 0;
    let avoided = 0;
    let investment = 0;
    let atRisk = 0;

    for (const item of initiatives) {
      byStatus[item.status] = (byStatus[item.status] || 0) + 1;
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
      target += Number(item.target_value) || 0;
      realized += Number(item.realized_value) || 0;
      if (item.status === 'at_risk' || item.status === 'on_hold') atRisk += 1;
      // Milestones and avoided cost are cheap enough to fold into the same scan.
      const milestones = await this.milestoneRepo.find({
        where: { organization_id: orgId, initiative_id: item.id },
      });
      const slipped = milestones.filter(
        (m) => m.status === 'slipped' || (m.target_date && m.target_date < now && m.status !== 'completed'),
      ).length;
      if (slipped > 0 && item.status !== 'at_risk') atRisk += 1;
    }

    const measurements = await this.measurementRepo.find({
      where: { organization_id: orgId },
    });
    for (const m of measurements) {
      avoided += Number(m.avoided_cost) || 0;
      investment += Number(m.investment) || 0;
    }

    return {
      total: initiatives.length,
      by_status: byStatus,
      by_category: byCategory,
      target_value: round2(target),
      realized_value: round2(realized),
      avoided_cost: round2(avoided),
      investment_to_date: round2(investment),
      portfolio_realization_rate: target ? round2((realized / target) * 100) : 0,
      net_value: round2(realized + avoided - investment),
      at_risk: atRisk,
    };
  }

  async listAtRisk(orgId: string) {
    const initiatives = await this.initiativeRepo.find({
      where: { organization_id: orgId, status: 'at_risk' },
    });
    const result: Array<{ id: string; name: string; reason: string; realization_percentage: number }> = [];
    const now = new Date();
    for (const item of initiatives) {
      const forecast = this.forecastRealization(item, await this.measurementRepo.find({
        where: { organization_id: orgId, initiative_id: item.id },
        order: { measured_at: 'ASC' },
      }));
      result.push({
        id: item.id,
        name: item.name,
        realization_percentage: Number(item.realization_percentage) || 0,
        reason: forecast.reason,
      });
    }
    return { at_risk: result, generated_at: now.toISOString() };
  }

  /**
   * Sweep active/planned initiatives and open milestones for schedule slippage,
   * transition overdue items to `slipped` / `at_risk`, and raise an idempotent
   * governance decision in DecisionRegister for recovery planning.
   */
  async sweepPortfolioSlippage(orgId: string): Promise<{
    scanned: number;
    slipped_milestones: number;
    flagged_at_risk: number;
  }> {
    const initiatives = await this.initiativeRepo.find({
      where: { organization_id: orgId },
    });
    const now = new Date();
    let scanned = 0;
    let slippedMilestones = 0;
    let flaggedAtRisk = 0;

    for (const item of initiatives) {
      if (
        ['realized', 'cancelled', 'archived', 'on_hold'].includes(item.status)
      ) {
        continue;
      }
      scanned += 1;
      const milestones = await this.milestoneRepo.find({
        where: { organization_id: orgId, initiative_id: item.id },
      });
      let itemSlipped = false;
      for (const m of milestones) {
        if (
          m.target_date &&
          m.target_date < now &&
          m.status !== 'completed' &&
          m.status !== 'slipped'
        ) {
          m.status = 'slipped';
          await this.milestoneRepo.save(m);
          slippedMilestones += 1;
          itemSlipped = true;
        }
      }

      const targetOverdue = Boolean(item.target_date && item.target_date < now);
      if ((targetOverdue || itemSlipped) && item.status !== 'at_risk') {
        item.status = 'at_risk';
        await this.initiativeRepo.save(item);
        flaggedAtRisk += 1;

        await this.dispatch(orgId, 'benefit.at_risk', {
          initiative_id: item.id,
          name: item.name,
          realization_percentage: item.realization_percentage,
        });

        if (this.decisions) {
          try {
            await this.decisions.createDecision(
              { organization_id: orgId, id: item.owner_user_id || null },
              {
                reference: `BEN-${item.id.slice(0, 32)}`,
                title: `Recover at-risk benefit initiative: ${item.name}`,
                category: 'financial',
                impact: 'high',
                question: `How should "${item.name}" recover value realization (${item.realization_percentage}% of ${item.target_value})?`,
                context: targetOverdue
                  ? `Initiative passed target date ${item.target_date?.toISOString().slice(0, 10)}.`
                  : `One or more delivery milestones slipped past target date.`,
                linked_records: [{ type: 'benefit_initiative', id: item.id }],
                metadata: {
                  initiative_id: item.id,
                  target_value: item.target_value,
                  realized_value: item.realized_value,
                  realization_percentage: item.realization_percentage,
                },
              },
            );
          } catch (err) {
            this.logger.warn(
              `Decision record for benefit initiative ${item.id} was not created: ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }
        }
      }
    }

    return {
      scanned,
      slipped_milestones: slippedMilestones,
      flagged_at_risk: flaggedAtRisk,
    };
  }

  /**
   * Linear extrapolation of realised value to the target date. Falls back to
   * "insufficient data" when fewer than two measurements exist.
   */
  private forecastRealization(initiative: BenefitInitiative, measurements: BenefitMeasurement[]) {
    if (measurements.length < 2) {
      return {
        projected_realization_percentage: Number(initiative.realization_percentage) || 0,
        confidence: 'low',
        projected_value: Number(initiative.realized_value) || 0,
        reason: 'Insufficient measurement history to forecast (need at least 2 periods)',
      } as any;
    }
    const points = measurements.map((m, index) => ({
      x: index,
      y: Number(m.cumulative_value) || 0,
    }));
    const fit = linearFit(points);
    if (!fit) {
      return {
        projected_realization_percentage: Number(initiative.realization_percentage) || 0,
        confidence: 'low',
        projected_value: Number(initiative.realized_value) || 0,
        reason: 'Realisation trend is flat; no projection available',
      } as any;
    }
    const periodsToTarget = initiative.target_date
      ? Math.max(0, this.periodsBetween(measurements[0].measured_at || initiative.created_at, initiative.target_date))
      : 0;
    const projected = Math.max(0, fit.slope * (measurements.length + periodsToTarget) + fit.intercept);
    const projectedPct = this.realizationPercentage(projected, initiative.target_value);
    const targetPct = Number(initiative.realization_target_percentage) || 100;
    const reason =
      projectedPct >= targetPct
        ? 'On track to meet the realisation target'
        : `Projected to reach ${projectedPct}% against a ${targetPct}% target`;
    return {
      projected_realization_percentage: projectedPct,
      confidence: measurements.length >= 4 ? 'high' : 'medium',
      projected_value: round2(projected),
      reason,
    } as any;
  }

  private periodsBetween(from: Date, to: Date): number {
    const months =
      (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
      (to.getUTCMonth() - from.getUTCMonth());
    return Math.max(0, months || 1);
  }

  private deriveStatus(initiative: BenefitInitiative): BenefitStatus {
    if (initiative.status === 'cancelled' || initiative.status === 'archived') {
      return initiative.status;
    }
    if (initiative.status === 'on_hold') return 'on_hold';
    const pct = Number(initiative.realization_percentage) || 0;
    const targetPct = Number(initiative.realization_target_percentage) || 100;
    if (pct >= targetPct) return 'realized';
    if (initiative.target_date && initiative.target_date < new Date()) return 'at_risk';
    return initiative.status === 'planned' ? 'active' : initiative.status;
  }

  private realizationPercentage(value: number, target: number): number {
    if (!target) return 0;
    return round2((value / target) * 100);
  }

  private async assertInitiative(orgId: string, id: string): Promise<BenefitInitiative> {
    const initiative = await this.initiativeRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!initiative) throw new NotFoundException(`Initiative ${id} not found`);
    return initiative;
  }

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'benefit_initiative',
      resource_id: resourceId,
      metadata,
    });
  }

  private async dispatch(orgId: string, event: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(orgId, event, data);
    } catch (error) {
      this.logger.warn(`Webhook ${event} failed: ${error}`);
    }
  }
}