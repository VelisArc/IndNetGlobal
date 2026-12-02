import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { CrmDeal } from '../crm/entities/crm-deal.entity';
import {
  optionalDate,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { CommissionAdjustment } from './entities/commission-adjustment.entity';
import { CommissionClawback } from './entities/clawback.entity';
import { CommissionPayout } from './entities/commission-payout.entity';
import { CommissionPlan } from './entities/commission-plan.entity';
import { CommissionQuota } from './entities/commission-quota.entity';
import { CommissionStatement, STATEMENT_TRANSITIONS } from './entities/commission-statement.entity';
import { CommissionTier } from './entities/commission-tier.entity';
import {
  applyLadder,
  attainmentPercent,
  canTransition,
  isWithinPeriod,
  netCommission,
  periodKey,
  periodWindow,
  qualifyingAmount,
  round,
} from './commission-math.util';

const CLOSED_WON_STAGE = 'closed_won';

interface Actor {
  id?: string;
  organization_id: string;
}

export interface AttainmentRow {
  userId: string;
  user_name: string;
  period: string;
  quota_amount: number;
  qualifying_amount: number;
  attainment_percent: number;
  deals_count: number;
}

/**
 * Sales compensation engine: graduated commission ladders, per-user quotas,
 * period statements with claw-backs, and auditable payouts.
 *
 * Revenue comes from the CRM deal table, so commission stays a projection of
 * business that already exists rather than a parallel ledger that can drift.
 */
@Injectable()
export class CommissionService {
  private readonly logger = new Logger(CommissionService.name);

  constructor(
    @InjectRepository(CommissionPlan)
    private readonly planRepository: Repository<CommissionPlan>,
    @InjectRepository(CommissionTier)
    private readonly tierRepository: Repository<CommissionTier>,
    @InjectRepository(CommissionQuota)
    private readonly quotaRepository: Repository<CommissionQuota>,
    @InjectRepository(CommissionStatement)
    private readonly statementRepository: Repository<CommissionStatement>,
    @InjectRepository(CommissionAdjustment)
    private readonly adjustmentRepository: Repository<CommissionAdjustment>,
    @InjectRepository(CommissionPayout)
    private readonly payoutRepository: Repository<CommissionPayout>,
    @InjectRepository(CommissionClawback)
    private readonly clawbackRepository: Repository<CommissionClawback>,
    @InjectRepository(CrmDeal)
    private readonly dealRepository: Repository<CrmDeal>,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------- summary

  async summarize(organizationId: string, period?: string): Promise<Record<string, unknown>> {
    const key = this.resolvePeriod(period);
    const statements = await this.statementRepository.find({
      where: { organization_id: organizationId, period: key },
    });
    const gross = statements.reduce((total, row) => total + Number(row.gross_amount || 0), 0);
    const net = statements.reduce((total, row) => total + Number(row.net_amount || 0), 0);
    const paid = await this.payoutRepository.find({
      where: { organization_id: organizationId, period: key },
    });
    const paidTotal = paid.reduce((total, row) => total + Number(row.amount || 0), 0);

    const attainment = await this.attainment(organizationId, key);

    return {
      period: key,
      statements: statements.length,
      draft_statements: statements.filter((row) => row.status === 'draft').length,
      approved_statements: statements.filter((row) => row.status === 'approved').length,
      paid_statements: statements.filter((row) => row.status === 'paid').length,
      gross_amount: round(gross, 2),
      net_amount: round(net, 2),
      paid_amount: round(paidTotal, 2),
      outstanding_amount: round(Math.max(net - paidTotal, 0), 2),
      average_attainment: attainment.average_attainment_percent,
      sellers_on_quota: attainment.at_quota,
      sellers_total: attainment.rows.length,
    };
  }

  // ------------------------------------------------------------------ plans

  async listPlans(organizationId: string): Promise<CommissionPlan[]> {
    return this.planRepository.find({
      where: { organization_id: organizationId },
      order: { is_default: 'DESC', name: 'ASC' },
    });
  }

  async getPlan(organizationId: string, plan_id: string): Promise<Record<string, unknown>> {
    const plan = await this.planRepository.findOne({
      where: { id: plan_id, organization_id: organizationId },
    });
    if (!plan) throw new NotFoundException('Commission plan not found');
    const tiers = await this.tierRepository.find({
      where: { organization_id: organizationId, plan_id: plan_id },
      order: { lower_bound: 'ASC' },
    });
    return { ...plan, tiers };
  }

  async createPlan(actor: Actor, body: Record<string, unknown>): Promise<CommissionPlan> {
    const name = requireString(body?.name, 'name', { required: true, min: 2, max: 200 });
    const basis = requireEnum(body?.basis, 'basis', [
      'gross_revenue',
      'weighted_revenue',
      'pipeline_value',
    ]);
    const quotaPeriod = requireEnum(body?.quota_period, 'quota_period', [
      'monthly',
      'quarterly',
      'half_yearly',
      'yearly',
    ]);
    const quotaAmount = requireNumber(body?.quota_amount, 'quota_amount', { min: 0 }) ?? 0;
    const effectiveFrom = optionalDate(body?.effective_from, 'effective_from');
    const effectiveTo = optionalDate(body?.effective_to, 'effective_to');
    if (effectiveFrom && effectiveTo && effectiveFrom.getTime() > effectiveTo.getTime()) {
      throw new BadRequestException('effective_from cannot be after effective_to');
    }
    const plan = this.planRepository.create({
      organization_id: actor.organization_id,
      name: name as string,
      description: requireString(body?.description, 'description', { max: 1000 }) ?? '',
      currency: requireString(body?.currency, 'currency', { max: 10 }) ?? 'INR',
      basis,
      quota_period: quotaPeriod,
      quota_amount: quotaAmount,
      clawback_window_days: Math.trunc(requireNumber(body?.clawback_window_days, 'clawback_window_days', { min: 0, max: 730 }) ?? 90),
      is_active: body?.is_active === undefined ? true : Boolean(body?.is_active),
      is_default: false,
      effective_from: effectiveFrom ? effectiveFrom.toISOString().slice(0, 10) : null,
      effective_to: effectiveTo ? effectiveTo.toISOString().slice(0, 10) : null,
      created_by: actor.id ?? null,
    });
    const saved = await this.planRepository.save(plan);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.plan_created',
      resource_type: 'commission_plan',
      resource_id: saved.id,
      metadata: { name: saved.name, basis: saved.basis, quota_amount: saved.quota_amount },
    });
    return saved;
  }

  /** Replace the plan's ladder. Deleting tiers that carry earned values is refused. */
  async setDefaultPlan(actor: Actor, plan_id: string, is_default: boolean): Promise<CommissionPlan> {
    const plan = await this.planRepository.findOne({
      where: { id: plan_id, organization_id: actor.organization_id },
    });
    if (!plan) throw new NotFoundException('Commission plan not found');
    if (is_default) {
      // Clear the previous default first so a plan can never be briefly marked
      // twice during the switch.
      await this.planRepository
        .createQueryBuilder()
        .update(CommissionPlan)
        .set({ is_default: false })
        .where('organization_id = :organizationId AND is_default = :flag', {
          organization_id: actor.organization_id,
          flag: true,
        })
        .execute();
    }
    plan.is_default = Boolean(is_default);
    const saved = await this.planRepository.save(plan);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.plan_default_updated',
      resource_type: 'commission_plan',
      resource_id: saved.id,
      metadata: { is_default: saved.is_default },
    });
    return saved;
  }

  async createTier(actor: Actor, plan_id: string, body: Record<string, unknown>): Promise<CommissionTier> {
    const plan = await this.planRepository.findOne({
      where: { id: plan_id, organization_id: actor.organization_id },
    });
    if (!plan) throw new NotFoundException('Commission plan not found');
    const lowerBound = requireNumber(body?.lower_bound, 'lower_bound', { required: true, min: 0, max: 1_000_000 });
    const rate = requireNumber(body?.rate_percent, 'rate_percent', { required: true, min: 0, max: 100 });
    const upperRaw = body?.upper_bound;
    let upper: number | null = null;
    if (upperRaw !== undefined && upperRaw !== null && String(upperRaw).trim() !== '') {
      upper = requireNumber(upperRaw, 'upper_bound', { min: 0, max: 1_000_000 }) as number;
      if (upper <= (lowerBound as number)) {
        throw new BadRequestException('upper_bound must be greater than lower_bound');
      }
    }

    const existing = await this.tierRepository.find({
      where: { organization_id: actor.organization_id, plan_id: plan_id },
    });
    const overlap = existing.find((tier) => {
      const from = Number(tier.lower_bound);
      const to = tier.upper_bound === null ? Number.POSITIVE_INFINITY : Number(tier.upper_bound);
      const candidateTo = upper === null ? Number.POSITIVE_INFINITY : upper;
      return (lowerBound as number) < to && candidateTo > from;
    });
    if (overlap) {
      throw new BadRequestException(
        `This band overlaps the existing tier "${overlap.label || `${overlap.lower_bound}%`}"`,
      );
    }

    const tier = this.tierRepository.create({
      organization_id: actor.organization_id,
      plan_id: plan_id,
      lower_bound: lowerBound as number,
      upper_bound: upper,
      label: requireString(body?.label, 'label', { max: 120 }) ?? '',
      rate_percent: rate as number,
      accelerator_percent:
        requireNumber(body?.accelerator_percent, 'accelerator_percent', { min: 0, max: 500 }) ?? 0,
      sort_order: Math.trunc(requireNumber(body?.sort_order, 'sort_order', { min: 0, max: 1000 }) ?? 0),
    });
    const saved = await this.tierRepository.save(tier);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.tier_created',
      resource_type: 'commission_tier',
      resource_id: saved.id,
      metadata: { plan_id: plan_id, lower_bound: saved.lower_bound, upper_bound: saved.upper_bound },
    });
    return saved;
  }

  async deleteTier(actor: Actor, tierId: string): Promise<{ deleted: true }> {
    const tier = await this.tierRepository.findOne({
      where: { id: tierId, organization_id: actor.organization_id },
    });
    if (!tier) throw new NotFoundException('Commission tier not found');
    const referenced = await this.statementRepository
      .createQueryBuilder('statement')
      .where('statement.organization_id = :organizationId', { organization_id: actor.organization_id })
      .andWhere('CAST(statement.tier_breakdown AS TEXT) LIKE :needle', { needle: `%${tier.id}%` })
      .getCount()
      .catch(() => 0);
    if (referenced > 0) {
      throw new BadRequestException(
        'This tier is referenced by a generated statement and can no longer be removed',
      );
    }
    await this.tierRepository.remove(tier);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.tier_deleted',
      resource_type: 'commission_tier',
      resource_id: tier.id,
      metadata: { plan_id: tier.plan_id },
    });
    return { deleted: true };
  }

  // ----------------------------------------------------------------- quotas

  async listQuotas(organizationId: string, period?: string): Promise<CommissionQuota[]> {
    if (period) this.resolvePeriod(period);
    return this.quotaRepository.find({
      where: period ? { organization_id: organizationId, period } : { organization_id: organizationId },
      order: { period: 'DESC', user_name: 'ASC' },
    });
  }

  async upsertQuota(actor: Actor, body: Record<string, unknown>): Promise<CommissionQuota> {
    const period = this.resolvePeriod(String(body?.period ?? ''));
    const userId = requireString(body?.user_id, 'user_id', { required: true, max: 64 });
    const quotaAmount = requireNumber(body?.quota_amount, 'quota_amount', { required: true, min: 0 });
    const planId = body?.plan_id ? String(body.plan_id) : null;

    const existing = await this.quotaRepository.findOne({
      where: { organization_id: actor.organization_id, period, user_id: userId as string },
    });
    if (existing) {
      existing.quota_amount = quotaAmount as number;
      existing.plan_id = planId;
      existing.user_name = requireString(body?.user_name, 'user_name', { max: 200 }) ?? existing.user_name;
      existing.notes = requireString(body?.notes, 'notes', { max: 1000 }) ?? '';
      const saved = await this.quotaRepository.save(existing);
      await this.auditService.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action: 'commission.quota_updated',
        resource_type: 'commission_quota',
        resource_id: saved.id,
        metadata: { period, user_id: userId, quota_amount: saved.quota_amount },
      });
      return saved;
    }

    const quota = this.quotaRepository.create({
      organization_id: actor.organization_id,
      period,
      user_id: userId as string,
      user_name: requireString(body?.user_name, 'user_name', { max: 200 }) ?? '',
      plan_id: planId,
      quota_amount: quotaAmount as number,
      notes: requireString(body?.notes, 'notes', { max: 1000 }) ?? '',
      created_by: actor.id ?? null,
    });
    const saved = await this.quotaRepository.save(quota);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.quota_created',
      resource_type: 'commission_quota',
      resource_id: saved.id,
      metadata: { period, user_id: userId, quota_amount: saved.quota_amount },
    });
    return saved;
  }

  // ------------------------------------------------------------- attainment

  /**
   * Attainment per seller for a period.
   *
   * Sellers are discovered from the deals themselves (owners plus creators), so
   * a new rep appears without a separate user roster and the view never invites
   * a rep who has no business.
   */
  async attainment(
    organizationId: string,
    period?: string,
  ): Promise<{
    period: string;
    rows: AttainmentRow[];
    average_attainment_percent: number;
    at_quota: number;
  }> {
    const key = this.resolvePeriod(period);
    const { start, end } = periodWindow(key);
    const deals = await this.dealRepository
      .createQueryBuilder('deal')
      .where('deal.organization_id = :organizationId', { organizationId })
      .andWhere('deal.owner_user_id IS NOT NULL')
      .andWhere('deal.stage = :stage', { stage: CLOSED_WON_STAGE })
      .andWhere('deal.actual_close_date >= :start', { start: this.sqlDate(start) })
      .andWhere('deal.actual_close_date < :end', { end: this.sqlDate(end) })
      .getMany()
      .catch(() => []);

    const quotas = await this.quotaRepository.find({
      where: { organization_id: organizationId, period: key },
    });
    const quotaByUser = new Map(quotas.map((row) => [row.user_id, row]));
    const defaultPlan = await this.planRepository.findOne({
      where: { organization_id: organizationId, is_default: true, is_active: true },
    });

    const byUser = new Map<string, CrmDeal[]>();
    for (const deal of deals) {
      const key2 = String(deal.owner_user_id);
      const bucket = byUser.get(key2) ?? [];
      bucket.push(deal);
      byUser.set(key2, bucket);
    }

    const userIds = new Set<string>([...byUser.keys(), ...quotaByUser.keys()]);
    const rows: AttainmentRow[] = [];
    for (const userId of userIds) {
      const userDeals = byUser.get(userId) ?? [];
      const quota = quotaByUser.get(userId);
      const plan = quota?.plan_id
        ? await this.planRepository.findOne({
            where: { id: quota.plan_id, organization_id: organizationId },
          })
        : defaultPlan;
      const basis = plan?.basis ?? 'gross_revenue';
      const quotaAmount = Number(
        quota?.quota_amount ?? plan?.quota_amount ?? 0,
      );
      const amount = qualifyingAmount(
        userDeals.map((deal) => ({
          amount: Number(deal.amount) || 0,
          stage: String(deal.stage),
          probability: Number(deal.probability) || 0,
        })),
        basis,
      );
      rows.push({
        userId: userId,
        user_name: quota?.user_name || userDeals[0]?.title || '',
        period: key,
        quota_amount: quotaAmount,
        qualifying_amount: amount,
        attainment_percent: attainmentPercent({ qualifying_amount: amount, quota_amount: quotaAmount }),
        deals_count: userDeals.length,
      });
    }

    rows.sort((left, right) => right.attainment_percent - left.attainment_percent);
    const average =
      rows.length === 0
        ? 0
        : round(rows.reduce((total, row) => total + row.attainment_percent, 0) / rows.length, 2);

    return {
      period: key,
      rows,
      average_attainment_percent: average,
      at_quota: rows.filter((row) => row.attainment_percent >= 100).length,
    };
  }

  // -------------------------------------------------------------- statements

  async listStatements(
    organizationId: string,
    filters: { period?: string; user_id?: string; status?: string } = {},
  ): Promise<CommissionStatement[]> {
    const query = this.statementRepository
      .createQueryBuilder('statement')
      .where('statement.organization_id = :organizationId', { organizationId });
    if (filters.period) {
      query.andWhere('statement.period = :period', { period: this.resolvePeriod(filters.period) });
    }
    if (filters.user_id) {
      query.andWhere('statement.user_id = :userId', { user_id: filters.user_id });
    }
    if (filters.status) {
      query.andWhere('statement.status = :status', { status: filters.status });
    }
    return query.orderBy('statement.created_at', 'DESC').take(200).getMany();
  }

  /**
   * Generate one commission statement per seller for a period.
   *
   * Statements already in `approved`/`paid`/`cancelled` are never regenerated;
   * only `draft` rows are recomputed so a payout already signed off cannot be
   * silently changed by a re-run.
   */
  async generateStatements(
    actor: Actor,
    options: { period?: string; user_id?: string } = {},
  ): Promise<{ generated: number; skipped: number; period: string }> {
    const key = this.resolvePeriod(options.period);
    const attainment = await this.attainment(actor.organization_id, key);
    const targets = options.user_id
      ? attainment.rows.filter((row) => row.userId === options.user_id)
      : attainment.rows;

    let generated = 0;
    let skipped = 0;

    for (const row of targets) {
      const existing = await this.statementRepository.findOne({
        where: {
          organization_id: actor.organization_id,
          period: key,
          user_id: row.userId,
        },
      });
      if (existing && existing.status !== 'draft') {
        skipped += 1;
        continue;
      }
      const draft = await this.buildDraft(actor, row.userId, key, row);
      if (existing) {
        // Recompute the draft in place; keep the created_at/audit trail.
        existing.gross_amount = draft.gross_amount;
        existing.net_amount = draft.net_amount;
        existing.payout_amount = draft.payout_amount;
        existing.adjustment_amount = draft.adjustment_amount;
        existing.clawback_amount = draft.clawback_amount;
        existing.qualifying_amount = draft.qualifying_amount;
        existing.attainment_percent = draft.attainment_percent;
        existing.quota_amount = draft.quota_amount;
        existing.plan_id = draft.plan_id;
        existing.plan_name = draft.plan_name;
        existing.lines = draft.lines;
        existing.tier_breakdown = draft.tier_breakdown;
        await this.statementRepository.save(existing);
      } else {
        await this.statementRepository.save(draft);
      }
      generated += 1;
    }

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.statements_generated',
      resource_type: 'commission_statement',
      resource_id: key,
      metadata: { period: key, generated, skipped },
    });

    return { generated, skipped, period: key };
  }

  private async buildDraft(
    actor: Actor,
    userId: string,
    period: string,
    attainmentRow: AttainmentRow,
  ): Promise<CommissionStatement> {
    const quota = await this.quotaRepository.findOne({
      where: { organization_id: actor.organization_id, period, user_id: userId },
    });
    const plan = quota?.plan_id
      ? await this.planRepository.findOne({
          where: { id: quota.plan_id, organization_id: actor.organization_id },
        })
      : await this.planRepository.findOne({
          where: { organization_id: actor.organization_id, is_default: true, is_active: true },
        });

    const tiers = plan
      ? await this.tierRepository.find({
          where: { organization_id: actor.organization_id, plan_id: plan.id },
          order: { lower_bound: 'ASC' },
        })
      : [];

    const breakdown = applyLadder(attainmentRow.qualifying_amount, attainmentRow.attainment_percent, tiers);
    const adjustments = await this.adjustmentRepository.find({
      where: { organization_id: actor.organization_id, period, user_id: userId },
    });
    const adjustmentTotal = adjustments.reduce(
      (total, row) => total + (row.kind === 'credit' ? Number(row.amount || 0) : -Number(row.amount || 0)),
      0,
    );
    const clawbacks = await this.clawbackRepository.find({
      where: { organization_id: actor.organization_id, period, user_id: userId, status: 'open' },
    });
    const clawbackTotal = clawbacks.reduce((total, row) => total + Number(row.amount || 0), 0);
    const nets = netCommission(breakdown.gross_amount, adjustmentTotal, clawbackTotal);

    const { start, end } = periodWindow(period);
    const lines = await this.dealLines(
      actor.organization_id,
      userId,
      start,
      end,
      plan?.basis ?? 'gross_revenue',
    );

    return this.statementRepository.create({
      organization_id: actor.organization_id,
      period,
      user_id: userId,
      user_name: attainmentRow.user_name || quota?.user_name || '',
      plan_id: plan?.id ?? '',
      plan_name: plan?.name ?? 'Uncategorised',
      qualifying_amount: breakdown.qualifying_amount,
      gross_amount: breakdown.gross_amount,
      adjustment_amount: nets.adjustment_amount,
      clawback_amount: nets.clawback_amount,
      net_amount: nets.net_amount,
      payout_amount: nets.net_amount,
      attainment_percent: breakdown.attainment_percent,
      quota_amount: Number(quota?.quota_amount ?? plan?.quota_amount ?? 0),
      lines,
      tier_breakdown: breakdown.slices.map((slice) => ({ ...slice })),
      status: 'draft',
      created_by: actor.id ?? null,
    });
  }

  private async dealLines(
    organizationId: string,
    userId: string,
    start: Date,
    end: Date,
    basis: string,
  ): Promise<Array<Record<string, unknown>>> {
    const deals = await this.dealRepository
      .createQueryBuilder('deal')
      .where('deal.organization_id = :organizationId', { organizationId })
      .andWhere('deal.owner_user_id = :userId', { userId })
      .andWhere('deal.stage = :stage', { stage: CLOSED_WON_STAGE })
      .andWhere('deal.actual_close_date >= :start', { start: this.sqlDate(start) })
      .andWhere('deal.actual_close_date < :end', { end: this.sqlDate(end) })
      .orderBy('deal.actual_close_date', 'DESC')
      .getMany()
      .catch(() => []);

    return deals
      .filter((deal) => {
        const amount = Number(deal.amount) || 0;
        if (amount <= 0) return false;
        if (basis === 'pipeline_value') return true;
        return String(deal.stage) === CLOSED_WON_STAGE;
      })
      .slice(0, 200)
      .map((deal) => ({
        deal_id: deal.id,
        deal_number: deal.deal_number,
        title: deal.title,
        stage: deal.stage,
        probability: Number(deal.probability) || 0,
        amount: round(Number(deal.amount) || 0, 2),
        closed_at: deal.actual_close_date ?? null,
      }));
  }

  async transitionStatement(
    actor: Actor,
    statementId: string,
    nextStatus: string,
    body: Record<string, unknown> = {},
  ): Promise<CommissionStatement> {
    const statement = await this.statementRepository.findOne({
      where: { id: statementId, organization_id: actor.organization_id },
    });
    if (!statement) throw new NotFoundException('Commission statement not found');
    const status = nextStatus as CommissionStatement['status'];
    if (!canTransition(statement.status, status)) {
      throw new BadRequestException(
        `A statement in "${statement.status}" cannot move to "${status}" (allowed: ${STATEMENT_TRANSITIONS[statement.status].join(', ') || 'none'})`,
      );
    }
    if (status === 'cancelled') {
      const reason = requireString(body?.reason, 'reason', { required: true, min: 3, max: 500 });
      statement.notes = reason;
    }
    statement.status = status;
    if (status === 'approved') {
      statement.approved_by = actor.id ?? null;
      statement.approved_at = new Date();
      statement.payout_amount = statement.net_amount;
    }
    const saved = await this.statementRepository.save(statement);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `commission.statement_${status}`,
      resource_type: 'commission_statement',
      resource_id: saved.id,
      metadata: { period: saved.period, user_id: saved.user_id, amount: saved.net_amount },
    });
    return saved;
  }

  // ---------------------------------------------------------------- payouts

  async createPayout(actor: Actor, statement_id: string, body: Record<string, unknown>): Promise<CommissionPayout> {
    const statement = await this.statementRepository.findOne({
      where: { id: statement_id, organization_id: actor.organization_id },
    });
    if (!statement) throw new NotFoundException('Commission statement not found');
    if (statement.status !== 'approved') {
      throw new BadRequestException('Only an approved statement can be paid');
    }
    const amount = requireNumber(body?.amount, 'amount', { required: true, min: 0.01 });
    const alreadyPaid = (await this.payoutRepository.find({
      where: { organization_id: actor.organization_id, statement_id: statement_id },
    })).reduce((total, row) => total + Number(row.amount || 0), 0);
    const outstanding = Number(statement.net_amount) - alreadyPaid;
    if ((amount as number) > outstanding + 0.001) {
      throw new BadRequestException(
        `Payout exceeds the outstanding amount (${round(outstanding, 2)})`,
      );
    }

    const payout = this.payoutRepository.create({
      organization_id: actor.organization_id,
      statement_id: statement_id,
      user_id: statement.user_id,
      period: statement.period,
      method: requireEnum(body?.method, 'method', [
        'bank_transfer',
        'payroll',
        'cheque',
        'upi',
        'other',
      ]),
      amount: amount as number,
      reference: requireString(body?.reference, 'reference', { max: 120 }) ?? '',
      notes: requireString(body?.notes, 'notes', { max: 1000 }) ?? '',
      paid_by: actor.id ?? null,
      paid_at: body?.paid_at ? (optionalDate(body.paid_at, 'paid_at') as Date) : new Date(),
    });
    const saved = await this.payoutRepository.save(payout);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.payout_created',
      resource_type: 'commission_payout',
      resource_id: saved.id,
      metadata: { statement_id: statement_id, amount: saved.amount, method: saved.method },
    });
    return saved;
  }

  async listPayouts(organizationId: string, period?: string): Promise<CommissionPayout[]> {
    const result = await this.payoutRepository.find({
      where: period
        ? { organization_id: organizationId, period: this.resolvePeriod(period) }
        : { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 200,
    });
    return result;
  }

  // -------------------------------------------------------------- adjustments

  async createAdjustment(actor: Actor, body: Record<string, unknown>): Promise<CommissionAdjustment> {
    const period = this.resolvePeriod(String(body?.period ?? ''));
    const userId = requireString(body?.user_id, 'user_id', { required: true, max: 64 });
    const kind = requireEnum(body?.kind, 'kind', ['credit', 'debit']);
    const amount = requireNumber(body?.amount, 'amount', { required: true, min: 0.01 });
    const title = requireString(body?.title, 'title', { required: true, min: 2, max: 200 });
    const adjustment = this.adjustmentRepository.create({
      organization_id: actor.organization_id,
      period,
      user_id: userId as string,
      plan_id: body?.plan_id ? String(body.plan_id) : null,
      kind,
      amount: amount as number,
      title: title as string,
      reason: requireString(body?.reason, 'reason', { max: 1000 }) ?? '',
      created_by: actor.id ?? null,
    });
    const saved = await this.adjustmentRepository.save(adjustment);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.adjustment_created',
      resource_type: 'commission_adjustment',
      resource_id: saved.id,
      metadata: { kind, amount: saved.amount, period, user_id: userId },
    });
    return saved;
  }

  async listAdjustments(organizationId: string, period?: string, userId?: string): Promise<CommissionAdjustment[]> {
    const query = this.adjustmentRepository
      .createQueryBuilder('adjustment')
      .where('adjustment.organization_id = :organizationId', { organizationId });
    if (period) query.andWhere('adjustment.period = :period', { period: this.resolvePeriod(period) });
    if (userId) query.andWhere('adjustment.user_id = :userId', { userId });
    return query.orderBy('adjustment.created_at', 'DESC').take(200).getMany();
  }

  // --------------------------------------------------------------- clawbacks

  async createClawback(actor: Actor, body: Record<string, unknown>): Promise<CommissionClawback> {
    const period = this.resolvePeriod(String(body?.period ?? ''));
    const userId = requireString(body?.user_id, 'user_id', { required: true, max: 64 });
    const amount = requireNumber(body?.amount, 'amount', { required: true, min: 0.01 });
    const reason = requireString(body?.reason, 'reason', { required: true, min: 3, max: 500 });
    const statementId = body?.statement_id ? String(body.statement_id) : null;
    const clawback = this.clawbackRepository.create({
      organization_id: actor.organization_id,
      statement_id: statementId,
      user_id: userId as string,
      period,
      amount: amount as number,
      reason: reason as string,
      status: 'open',
      created_by: actor.id ?? null,
    });
    const saved = await this.clawbackRepository.save(clawback);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'commission.clawback_created',
      resource_type: 'commission_clawback',
      resource_id: saved.id,
      metadata: { amount: saved.amount, period, user_id: userId },
    });
    return saved;
  }

  async resolveClawback(
    actor: Actor,
    clawbackId: string,
    status: 'recovered' | 'waived' | 'written_off',
  ): Promise<CommissionClawback> {
    const clawback = await this.clawbackRepository.findOne({
      where: { id: clawbackId, organization_id: actor.organization_id },
    });
    if (!clawback) throw new NotFoundException('Claw-back not found');
    if (clawback.status !== 'open') {
      throw new BadRequestException('This claw-back has already been resolved');
    }
    clawback.status = status;
    clawback.resolved_by = actor.id ?? null;
    clawback.resolved_at = new Date();
    const saved = await this.clawbackRepository.save(clawback);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `commission.clawback_${status}`,
      resource_type: 'commission_clawback',
      resource_id: saved.id,
      metadata: { amount: saved.amount },
    });
    return saved;
  }

  async listClawbacks(organizationId: string, period?: string): Promise<CommissionClawback[]> {
    return this.clawbackRepository.find({
      where: period
        ? { organization_id: organizationId, period: this.resolvePeriod(period) }
        : { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  // -------------------------------------------------------------- internals

  private resolvePeriod(period?: string): string {
    if (!period || String(period).trim() === '') return periodKey(new Date());
    const value = String(period).trim();
    if (!/^\d{4}-\d{2}$/.test(value)) {
      throw new BadRequestException('period must be formatted as YYYY-MM');
    }
    const month = Number(value.slice(5, 7));
    if (month < 1 || month > 12) throw new BadRequestException('period month must be 1-12');
    return value;
  }

  private sqlDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Deals contribute to commission on their close date, not their creation date.
 * A deal closed inside the period but edited afterwards still counts, which is
 * why the statement freezes its lines instead of recomputing them on read.
 */
export function dealClosedWithin(deal: CrmDeal, period: string): boolean {
  return isWithinPeriod(deal.actual_close_date, period);
}
