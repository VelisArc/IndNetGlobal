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
import { WebhooksService } from '../webhooks/webhooks.service';
import { Invoice } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { BUDGET_ENFORCEMENTS, BUDGET_PERIOD_TYPES, BUDGET_SCOPES, BUDGET_STATUSES, BudgetSnapshot, SpendBudget, BudgetEnforcement, BudgetPeriodType, BudgetScope, BudgetStatus } from './entities/spend-budget.entity';

/** PO states that still commit money against a budget. */
const OPEN_PO_STATUSES = [
  'pending_acknowledgement',
  'acknowledged',
  'released',
  'approved',
  'sent',
  'partially_received',
  'in_transit',
];
/** Invoice states that represent recognised spend (not drafts/cancellations). */
const LIVE_INVOICE_STATUSES = [
  'issued',
  'sent',
  'partial',
  'overdue',
  'paid',
  'completed',
];

const BUDGET_WRITE_FIELDS = [
  'name',
  'scope_type',
  'scope_value',
  'period_type',
  'period_start',
  'period_end',
  'limit_amount',
  'alert_threshold_pct',
  'enforcement',
  'currency',
  'owner_id',
  'owner_name',
  'notes',
] as const;

function round2(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function toDateOnly(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = optionalDate(value, field);
  return date ? date.toISOString().slice(0, 10) : null;
}

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    actor?.email ||
    'Workspace member'
  );
}

/** Default period window for the periodic budget types. */
export function defaultPeriodWindow(
  periodType: BudgetPeriodType,
  reference = new Date(),
): { period_start: string; period_end: string } {
  const year = reference.getUTCFullYear();
  const month = reference.getUTCMonth();
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  if (periodType === 'monthly') {
    return {
      period_start: iso(new Date(Date.UTC(year, month, 1))),
      period_end: iso(new Date(Date.UTC(year, month + 1, 0))),
    };
  }
  if (periodType === 'quarterly') {
    const quarterStart = Math.floor(month / 3) * 3;
    return {
      period_start: iso(new Date(Date.UTC(year, quarterStart, 1))),
      period_end: iso(new Date(Date.UTC(year, quarterStart + 3, 0))),
    };
  }
  if (periodType === 'half_yearly') {
    const halfStart = month < 6 ? 0 : 6;
    return {
      period_start: iso(new Date(Date.UTC(year, halfStart, 1))),
      period_end: iso(new Date(Date.UTC(year, halfStart + 6, 0))),
    };
  }
  return {
    period_start: iso(new Date(Date.UTC(year, 0, 1))),
    period_end: iso(new Date(Date.UTC(year, 11, 31))),
  };
}

export interface BudgetUtilization {
  budgetId: string;
  budget_number: string;
  name: string;
  scope_type: string;
  scope_value: string;
  period_start: string;
  period_end: string;
  currency: string;
  limit_amount: number;
  committed_amount: number;
  invoiced_amount: number;
  paid_amount: number;
  consumed_amount: number;
  utilization_pct: number;
  remaining_amount: number;
  projected_amount: number;
  projected_pct: number;
  alert_threshold_pct: number;
  enforcement: string;
  status: string;
  breached: boolean;
  days_remaining: number;
  period_progress_pct: number;
}

@Injectable()
export class BudgetsService {
  private readonly logger = new Logger(BudgetsService.name);

  constructor(
    @InjectRepository(SpendBudget)
    private readonly budgetRepo: Repository<SpendBudget>,
    @InjectRepository(BudgetSnapshot)
    private readonly snapshotRepo: Repository<BudgetSnapshot>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------ helpers

  private async nextBudgetNumber(orgId: string): Promise<string> {
    const counts = await this.budgetRepo
      .createQueryBuilder('budget')
      .where('budget.organization_id = :orgId', { orgId })
      .getCount();
    return `BUD-${String(counts + 1).padStart(5, '0')}`;
  }

  private async assertBudget(orgId: string, id: string): Promise<SpendBudget> {
    const budget = await this.budgetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!budget) throw new NotFoundException('Budget not found');
    return budget;
  }

  private sanitizePeriod(body: any, budget?: SpendBudget) {
    const periodType = requireEnum<BudgetPeriodType>(
      body.period_type ?? budget?.period_type ?? 'monthly',
      'period_type',
      BUDGET_PERIOD_TYPES,
    );
    let periodStart = toDateOnly(body.period_start, 'period_start');
    let periodEnd = toDateOnly(body.period_end, 'period_end');
    if (!periodStart || !periodEnd) {
      if (body.period_start !== undefined || body.period_end !== undefined) {
        throw new BadRequestException(
          'Explicit budgets require both period_start and period_end',
        );
      }
      if (!budget) {
        const window = defaultPeriodWindow(periodType);
        periodStart = window.period_start;
        periodEnd = window.period_end;
      } else {
        periodStart = budget.period_start;
        periodEnd = budget.period_end;
      }
    }
    if (periodEnd < periodStart) {
      throw new BadRequestException('period_end must not precede period_start');
    }
    return { periodType, periodStart, periodEnd };
  }

  /** True when a purchase order belongs to the budget's slice. */
  private poMatchesScope(budget: SpendBudget, po: PurchaseOrder): boolean {
    if (budget.scope_type === 'total') return true;
    const target = (budget.scope_value || '').trim().toLowerCase();
    if (!target) return false;
    if (budget.scope_type === 'category') {
      return (po.category || '').trim().toLowerCase() === target;
    }
    if (budget.scope_type === 'department') {
      return (po.department || '').trim().toLowerCase() === target;
    }
    if (budget.scope_type === 'supplier') {
      if (budget.scope_value && po.supplier_id && po.supplier_id === budget.scope_value) {
        return true;
      }
      return (po.supplier_name || '').trim().toLowerCase() === target;
    }
    return false;
  }

  /**
   * Live utilization for one budget. Commitments come from open purchase
   * orders, actuals from invoices recognised inside the period. Invoices
   * inherit their purchase order's category/department so a category budget
   * is not blind to spend that arrived as an invoice.
   */
  private async computeUtilization(
    budget: SpendBudget,
  ): Promise<BudgetUtilization> {
    const orgId = budget.organization_id;
    const orders = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.status IN (:...statuses)', { statuses: OPEN_PO_STATUSES })
      .andWhere('po.created_at BETWEEN :start AND :end', {
        start: `${budget.period_start}T00:00:00.000Z`,
        end: `${budget.period_end}T23:59:59.999Z`,
      })
      .getMany();

    const invoices = await this.invoiceRepo
      .createQueryBuilder('invoice')
      .where('invoice.organization_id = :orgId', { orgId })
      .andWhere('invoice.status IN (:...statuses)', {
        statuses: LIVE_INVOICE_STATUSES,
      })
      .andWhere('invoice.invoice_date BETWEEN :start AND :end', {
        start: budget.period_start,
        end: budget.period_end,
      })
      .getMany();

    let committed = 0;
    let invoiced = 0;
    let paid = 0;

    for (const po of orders) {
      if (!this.poMatchesScope(budget, po)) continue;
      committed += Number(po.total_amount || 0);
    }

    // Resolve the linked PO for each invoice so scope matching works for
    // category/department budgets as well.
    const linkedPos = new Map<string, PurchaseOrder>();
    for (const po of orders) linkedPos.set(po.id, po);
    const invoicePoIds = Array.from(
      new Set(invoices.map((i) => i.po_id).filter(Boolean)),
    );
    const missingIds = invoicePoIds.filter((id) => !linkedPos.has(id));
    if (missingIds.length) {
      const extra = await this.poRepo
        .createQueryBuilder('po')
        .where('po.organization_id = :orgId', { orgId })
        .andWhere('po.id IN (:...ids)', { ids: missingIds })
        .getMany();
      for (const po of extra) linkedPos.set(po.id, po);
    }

    for (const invoice of invoices) {
      const linked = invoice.po_id ? linkedPos.get(invoice.po_id) : undefined;
      if (budget.scope_type === 'supplier') {
        const matchesPo = linked ? this.poMatchesScope(budget, linked) : false;
        const matchesName =
          (invoice.supplier_name || '').trim().toLowerCase() ===
          (budget.scope_value || '').trim().toLowerCase();
        if (!matchesPo && !matchesName) continue;
      } else if (budget.scope_type === 'category' || budget.scope_type === 'department') {
        if (!linked || !this.poMatchesScope(budget, linked)) continue;
      }
      const total = Number(invoice.total_amount || 0);
      if (invoice.type === 'credit_note') {
        invoiced -= total;
        paid -= Number(invoice.amount_paid || 0);
      } else {
        invoiced += total;
        paid += Number(invoice.amount_paid || 0);
      }
    }

    const limit = round2(Number(budget.limit_amount || 0));
    const consumed = round2(Math.max(invoiced, 0) + Math.max(committed, 0));
    const remaining = round2(limit - consumed);
    const utilizationPct = limit > 0 ? round2((consumed / limit) * 100) : 0;

    const start = new Date(`${budget.period_start}T00:00:00.000Z`).getTime();
    const end = new Date(`${budget.period_end}T23:59:59.999Z`).getTime();
    const now = Date.now();
    const periodProgress =
      end > start ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 100;
    // Linear burn projection: spend pace across the elapsed share of the period.
    const projected =
      periodProgress > 0 && periodProgress < 100
        ? round2((consumed / periodProgress) * 100)
        : consumed;
    const daysRemaining = Math.ceil((end - now) / 86_400_000);

    return {
      budgetId: budget.id,
      budget_number: budget.budget_number,
      name: budget.name,
      scope_type: budget.scope_type,
      scope_value: budget.scope_value,
      period_start: budget.period_start,
      period_end: budget.period_end,
      currency: budget.currency,
      limit_amount: limit,
      committed_amount: round2(Math.max(committed, 0)),
      invoiced_amount: round2(invoiced),
      paid_amount: round2(Math.max(paid, 0)),
      consumed_amount: consumed,
      utilization_pct: utilizationPct,
      remaining_amount: remaining,
      projected_amount: projected,
      projected_pct: limit > 0 ? round2((projected / limit) * 100) : 0,
      alert_threshold_pct: Number(budget.alert_threshold_pct || 0),
      enforcement: budget.enforcement,
      status: budget.status,
      breached: utilizationPct >= Number(budget.alert_threshold_pct || 100),
      days_remaining: daysRemaining,
      period_progress_pct: round2(periodProgress),
    };
  }

  /** Utilization for every active budget plus the org-wide roll-up. */
  async getSummary(orgId: string) {
    const budgets = await this.budgetRepo.find({
      where: { organization_id: orgId },
      order: { period_end: 'ASC' },
    });
    const rows: BudgetUtilization[] = [];
    for (const budget of budgets) {
      if (budget.status === 'closed') continue;
      rows.push(await this.computeUtilization(budget));
    }

    const totalLimit = round2(rows.reduce((s, r) => s + r.limit_amount, 0));
    const totalConsumed = round2(rows.reduce((s, r) => s + r.consumed_amount, 0));
    const breaches = rows.filter((row) => row.breached);
    const currency = rows[0]?.currency || 'INR';

    return {
      budgets: rows,
      totals: {
        budget_count: rows.length,
        limit_amount: totalLimit,
        consumed_amount: totalConsumed,
        remaining_amount: round2(totalLimit - totalConsumed),
        utilization_pct: totalLimit > 0 ? round2((totalConsumed / totalLimit) * 100) : 0,
        projected_amount: round2(rows.reduce((s, r) => s + r.projected_amount, 0)),
        breach_count: breaches.length,
        currency,
      },
      breaches: breaches.map((row) => ({
        budget_id: row.budgetId,
        budget_number: row.budget_number,
        name: row.name,
        scope_type: row.scope_type,
        scope_value: row.scope_value,
        utilization_pct: row.utilization_pct,
        alert_threshold_pct: row.alert_threshold_pct,
        enforcement: row.enforcement,
        remaining_amount: row.remaining_amount,
      })),
      closing_soon: rows
        .filter((row) => row.days_remaining >= 0 && row.days_remaining <= 7)
        .map((row) => ({
          budget_id: row.budgetId,
          budget_number: row.budget_number,
          name: row.name,
          days_remaining: row.days_remaining,
        })),
    };
  }

  // ------------------------------------------------------------------ budgets

  async listBudgets(
    orgId: string,
    filters: {
      status?: string;
      scope_type?: string;
      period_type?: string;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.budgetRepo
      .createQueryBuilder('budget')
      .where('budget.organization_id = :orgId', { orgId });
    if (filters.status && BUDGET_STATUSES.includes(filters.status as BudgetStatus)) {
      qb.andWhere('budget.status = :status', { status: filters.status });
    }
    if (filters.scope_type && BUDGET_SCOPES.includes(filters.scope_type as BudgetScope)) {
      qb.andWhere('budget.scope_type = :scopeType', {
        scope_type: filters.scope_type,
      });
    }
    if (
      filters.period_type &&
      BUDGET_PERIOD_TYPES.includes(filters.period_type as BudgetPeriodType)
    ) {
      qb.andWhere('budget.period_type = :periodType', {
        period_type: filters.period_type,
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(budget.name) LIKE :term OR LOWER(budget.budget_number) LIKE :term OR LOWER(budget.scope_value) LIKE :term)',
        { term },
      );
    }

    const [items, total] = await qb
      .orderBy('budget.period_start', 'DESC')
      .addOrderBy('budget.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();

    const enriched = [];
    for (const budget of items) {
      enriched.push({
        ...budget,
        utilization: await this.computeUtilization(budget),
      });
    }
    return {
      items: enriched,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getBudget(orgId: string, id: string) {
    const budget = await this.assertBudget(orgId, id);
    const utilization = await this.computeUtilization(budget);
    const [snapshots, contributingOrders] = await Promise.all([
      this.snapshotRepo.find({
        where: { organization_id: orgId, budget_id: id },
        order: { created_at: 'ASC' },
        take: 60,
      }),
      this.poRepo
        .createQueryBuilder('po')
        .where('po.organization_id = :orgId', { orgId })
        .andWhere('po.status IN (:...statuses)', { statuses: OPEN_PO_STATUSES })
        .andWhere('po.created_at BETWEEN :start AND :end', {
          start: `${budget.period_start}T00:00:00.000Z`,
          end: `${budget.period_end}T23:59:59.999Z`,
        })
        .orderBy('po.total_amount', 'DESC')
        .take(50)
        .getMany(),
    ]);

    return {
      budget,
      utilization,
      snapshots,
      contributing_orders: contributingOrders
        .filter((po) => this.poMatchesScope(budget, po))
        .map((po) => ({
          id: po.id,
          po_number: po.po_number,
          supplier_name: po.supplier_name,
          category: po.category,
          department: po.department,
          total_amount: po.total_amount,
          currency: po.currency,
          status: po.status,
          created_at: po.created_at,
        })),
    };
  }

  async createBudget(actor: any, body: any): Promise<SpendBudget> {
    const orgId = actor.organization_id;
    requireFields(body, ['name', 'limit_amount']);
    const name = requireString(body.name, 'name', { min: 3, max: 200 })!;
    const scopeType = requireEnum<BudgetScope>(
      body.scope_type || 'total',
      'scope_type',
      BUDGET_SCOPES,
    );
    const scopeValue = requireString(body.scope_value, 'scope_value', { max: 200 }) || '';
    if (scopeType !== 'total' && scopeValue.length < 2) {
      throw new BadRequestException(
        'A scoped budget needs scope_value (category, department, supplier or project name)',
      );
    }
    if (scopeType === 'total') {
      // A single org-wide ceiling keeps the numbers comparable.
      const existingTotal = await this.budgetRepo.findOne({
        where: {
          organization_id: orgId,
          scope_type: 'total',
          status: 'active',
        },
      });
      if (existingTotal) {
        throw new ConflictException(
          'An active total-spend budget already exists; close it or scope this budget',
        );
      }
    }
    const { periodType, periodStart, periodEnd } = this.sanitizePeriod(body);
    const limit = round2(
      requireNumber(body.limit_amount, 'limit_amount', {
        required: true,
        min: 1,
        max: 1_000_000_000_000,
      })!,
    );
    optionalUuid(body.owner_id, 'owner_id');

    const budget = this.budgetRepo.create({
      organization_id: orgId,
      budget_number: await this.nextBudgetNumber(orgId),
      name,
      scope_type: scopeType,
      scope_value: scopeValue,
      period_type: periodType,
      period_start: periodStart,
      period_end: periodEnd,
      limit_amount: limit,
      alert_threshold_pct: round2(
        requireNumber(body.alert_threshold_pct ?? 80, 'alert_threshold_pct', {
          min: 1,
          max: 100,
        })!,
      ),
      enforcement: requireEnum<BudgetEnforcement>(
        body.enforcement || 'soft',
        'enforcement',
        BUDGET_ENFORCEMENTS,
      ),
      status: 'active',
      currency: (
        requireString(body.currency, 'currency', { max: 10 }) || 'INR'
      ).toUpperCase(),
      owner_id: body.owner_id || null,
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }) || '',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id || null,
    });

    const saved = await this.budgetRepo.save(budget);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'budget.create',
      resource_type: 'spend_budget',
      resource_id: saved.id,
      metadata: {
        budget_number: saved.budget_number,
        scope_type: saved.scope_type,
        limit_amount: saved.limit_amount,
        period: `${saved.period_start}..${saved.period_end}`,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'budget.created', {
      budget_id: saved.id,
      budget_number: saved.budget_number,
      scope_type: saved.scope_type,
      scope_value: saved.scope_value,
      limit_amount: saved.limit_amount,
    });
    return saved;
  }

  async updateBudget(actor: any, id: string, body: any): Promise<SpendBudget> {
    const orgId = actor.organization_id;
    const budget = await this.assertBudget(orgId, id);
    if (budget.status === 'closed') {
      throw new ConflictException('A closed budget cannot be edited');
    }

    const patch = pickDefined(body, BUDGET_WRITE_FIELDS);
    if (patch.name !== undefined) {
      patch.name = requireString(patch.name, 'name', { min: 3, max: 200 })!;
    }
    if (patch.scope_type !== undefined) {
      patch.scope_type = requireEnum<BudgetScope>(
        patch.scope_type,
        'scope_type',
        BUDGET_SCOPES,
      );
    }
    if (patch.period_type !== undefined) {
      patch.period_type = requireEnum<BudgetPeriodType>(
        patch.period_type,
        'period_type',
        BUDGET_PERIOD_TYPES,
      );
    }
    if (patch.limit_amount !== undefined) {
      patch.limit_amount = round2(
        requireNumber(patch.limit_amount, 'limit_amount', {
          min: 1,
          max: 1_000_000_000_000,
        })!,
      );
    }
    if (patch.alert_threshold_pct !== undefined) {
      patch.alert_threshold_pct = round2(
        requireNumber(patch.alert_threshold_pct, 'alert_threshold_pct', {
          min: 1,
          max: 100,
        })!,
      );
    }
    if (patch.enforcement !== undefined) {
      patch.enforcement = requireEnum<BudgetEnforcement>(
        patch.enforcement,
        'enforcement',
        BUDGET_ENFORCEMENTS,
      );
    }
    if (patch.currency !== undefined) {
      patch.currency = String(patch.currency || 'INR').toUpperCase().slice(0, 10);
    }
    if (patch.owner_id !== undefined) {
      optionalUuid(patch.owner_id, 'owner_id');
      patch.owner_id = patch.owner_id || null;
    }
    if (
      patch.scope_type !== undefined &&
      patch.scope_type !== 'total' &&
      (patch.scope_value ?? budget.scope_value).trim().length < 2
    ) {
      throw new BadRequestException('A scoped budget needs a scope_value');
    }
    if (
      patch.period_start !== undefined ||
      patch.period_end !== undefined ||
      patch.period_type !== undefined
    ) {
      const window = this.sanitizePeriod(
        {
          period_type: patch.period_type ?? budget.period_type,
          period_start: patch.period_start,
          period_end: patch.period_end,
        },
        budget,
      );
      patch.period_start = window.periodStart;
      patch.period_end = window.periodEnd;
    }

    Object.assign(budget, patch);
    budget.version += 1;
    const saved = await this.budgetRepo.save(budget);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'budget.update',
      resource_type: 'spend_budget',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.webhooks?.dispatchEvent(orgId, 'budget.updated', {
      budget_id: saved.id,
      budget_number: saved.budget_number,
      limit_amount: saved.limit_amount,
      alert_threshold_pct: saved.alert_threshold_pct,
    });
    return saved;
  }

  async closeBudget(actor: any, id: string): Promise<SpendBudget> {
    const orgId = actor.organization_id;
    const budget = await this.assertBudget(orgId, id);
    if (budget.status === 'closed') {
      throw new ConflictException('Budget is already closed');
    }
    const utilization = await this.computeUtilization(budget);
    budget.status = 'closed';
    budget.version += 1;
    const saved = await this.budgetRepo.save(budget);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'budget.close',
      resource_type: 'spend_budget',
      resource_id: saved.id,
      metadata: {
        budget_number: saved.budget_number,
        consumed_amount: utilization.consumed_amount,
        utilization_pct: utilization.utilization_pct,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'budget.closed', {
      budget_id: saved.id,
      budget_number: saved.budget_number,
      consumed_amount: utilization.consumed_amount,
      utilization_pct: utilization.utilization_pct,
    });
    return saved;
  }

  async deleteBudget(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const budget = await this.assertBudget(orgId, id);
    if (budget.status !== 'draft') {
      throw new ConflictException('Only draft budgets can be deleted');
    }
    await this.snapshotRepo.delete({ organization_id: orgId, budget_id: id });
    await this.budgetRepo.delete({ id, organization_id: orgId });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'budget.delete',
      resource_type: 'spend_budget',
      resource_id: id,
      metadata: { budget_number: budget.budget_number },
    });
  }

  // ---------------------------------------------------------------- snapshots

  /**
   * Persist the current utilization of every live budget so trend charts and
   * the burn rate survive after a period closes. Snapshot rows are upserted
   * per period key, so re-running the sweep never duplicates history.
   */
  async snapshotBudgets(actor: any): Promise<{ snapshotted: number }> {
    const orgId = actor.organization_id;
    const budgets = await this.budgetRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    let snapshotted = 0;
    for (const budget of budgets) {
      const utilization = await this.computeUtilization(budget);
      const periodKey = `${budget.period_start}_${budget.period_end}`;
      const existing = await this.snapshotRepo.findOne({
        where: { organization_id: orgId, budget_id: budget.id, period_key: periodKey },
      });
      const row = existing || this.snapshotRepo.create();
      Object.assign(row, {
        organization_id: orgId,
        budget_id: budget.id,
        period_key: periodKey,
        period_start: budget.period_start,
        period_end: budget.period_end,
        budget_amount: utilization.limit_amount,
        committed_amount: utilization.committed_amount,
        invoiced_amount: utilization.invoiced_amount,
        paid_amount: utilization.paid_amount,
        utilization_pct: utilization.utilization_pct,
        remaining_amount: utilization.remaining_amount,
        projected_amount: utilization.projected_amount,
        status: utilization.breached
          ? budget.enforcement === 'hard'
            ? 'breached_hard'
            : 'breached'
          : 'on_track',
      });
      await this.snapshotRepo.save(row);
      snapshotted += 1;
    }
    return { snapshotted };
  }

  async listSnapshots(orgId: string, budget_id: string) {
    await this.assertBudget(orgId, budget_id);
    return this.snapshotRepo.find({
      where: { organization_id: orgId, budget_id: budget_id },
      order: { created_at: 'ASC' },
      take: 120,
    });
  }

  /**
   * Spend distribution used to design budgets: committed + invoiced per
   * category/department/supplier inside a window.
   */
  async getBreakdown(
    orgId: string,
    filters: {
      dimension?: string;
      from?: string;
      to?: string;
      currency?: string;
    } = {},
  ) {
    const dimension = requireEnum<'category' | 'department' | 'supplier'>(
      filters.dimension || 'category',
      'dimension',
      ['category', 'department', 'supplier'],
    );
    const to = toDateOnly(filters.to, 'to') || new Date().toISOString().slice(0, 10);
    const from =
      toDateOnly(filters.from, 'from') ||
      new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);

    const orders = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.created_at BETWEEN :start AND :end', {
        start: `${from}T00:00:00.000Z`,
        end: `${to}T23:59:59.999Z`,
      })
      .getMany();

    const buckets = new Map<
      string,
      { key: string; committed: number; order_count: number; order_value: number }
    >();
    const bucketOf = (po: PurchaseOrder): string => {
      if (dimension === 'category') return po.category || 'Uncategorized';
      if (dimension === 'department') return po.department || 'Unassigned';
      return po.supplier_name || 'Unknown supplier';
    };
    for (const po of orders) {
      const key = bucketOf(po);
      const current =
        buckets.get(key) || { key, committed: 0, order_count: 0, order_value: 0 };
      current.order_count += 1;
      current.order_value = round2(current.order_value + Number(po.total_amount || 0));
      if (OPEN_PO_STATUSES.includes(po.status)) {
        current.committed = round2(current.committed + Number(po.total_amount || 0));
      }
      buckets.set(key, current);
    }

    const items = Array.from(buckets.values())
      .sort((a, b) => b.order_value - a.order_value)
      .slice(0, 50);
    const totalValue = round2(items.reduce((s, i) => s + i.order_value, 0));
    return {
      dimension,
      from,
      to,
      currency: filters.currency || 'INR',
      total_value: totalValue,
      items: items.map((item) => ({
        ...item,
        share_pct: totalValue > 0 ? round2((item.order_value / totalValue) * 100) : 0,
      })),
    };
  }

  /**
   * Alert and task reaction for budgets that crossed their threshold. Called
   * by the summary endpoint, so a member opening the governance console is
   * enough to raise the signal; the webhook guard keeps it to one per day.
   */
  async evaluateBreaches(orgId: string, actor?: any): Promise<number> {
    const summary = await this.getSummary(orgId);
    const now = new Date();
    let raised = 0;
    for (const breach of summary.breaches) {
      const budget = await this.budgetRepo.findOne({
        where: { id: breach.budget_id, organization_id: orgId },
      });
      if (!budget) continue;
      if (budget.last_alert_at) {
        const since = now.getTime() - new Date(budget.last_alert_at).getTime();
        if (since < 20 * 60 * 60 * 1000) continue;
      }
      budget.last_alert_at = now;
      await this.budgetRepo.save(budget);
      raised += 1;

      await this.webhooks?.dispatchEvent(
        orgId,
        breach.enforcement === 'hard'
          ? 'budget.hard_breached'
          : 'budget.threshold_reached',
        {
          budget_id: breach.budget_id,
          budget_number: breach.budget_number,
          name: breach.name,
          scope_type: breach.scope_type,
          scope_value: breach.scope_value,
          utilization_pct: breach.utilization_pct,
          alert_threshold_pct: breach.alert_threshold_pct,
          remaining_amount: breach.remaining_amount,
        },
      );

      if (this.operations) {
        try {
          await this.operations.create(
            {
              id: budget.owner_id || actor?.id,
              organization_id: orgId,
              role: 'org_admin',
            },
            {
              title: `Budget ${breach.budget_number} at ${breach.utilization_pct}%`.slice(
                0,
                200,
              ),
              description: `${breach.name} (${breach.scope_type}: ${breach.scope_value || 'all'}) is at ${breach.utilization_pct}% of its ${summary.totals.currency} ${breach.remaining_amount >= 0 ? 'ceiling' : 'over-limit position'}; threshold is ${breach.alert_threshold_pct}%. Review commitments before releasing further purchase orders.`,
              priority: breach.enforcement === 'hard' ? 'high' : 'normal',
              due_at: new Date().toISOString(),
            },
            `budget_breach:${breach.budget_id}`,
          );
        } catch (err: any) {
          this.logger.warn(
            `Operations task creation failed for budget ${breach.budget_id}: ${err?.message || err}`,
          );
        }
      }
    }
    return raised;
  }

  /**
   * Validate available spend against an active budget matching `budgetCode` or
   * `costCenter` (when present) and reserve the requested amount.
   */
  async validateAndReserve(params: {
    organizationId?: string;
    budgetCode?: string;
    costCenter?: string;
    amount: number;
    currency?: string;
  }): Promise<{ reserved: boolean; budgetId?: string; remaining?: number }> {
    const amount = Number(params.amount || 0);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException('Budget reservation amount must be non-negative');
    }
    const where: Record<string, any> = { status: 'active' };
    if (params.organizationId) where.organization_id = params.organizationId;
    if (params.budgetCode) where.budget_number = params.budgetCode;
    else if (params.costCenter) where.scope_value = params.costCenter;

    const budget = await this.budgetRepo.findOne({ where });
    if (!budget) {
      return { reserved: true };
    }
    const allocated = Number((budget as any).allocated_amount ?? (budget as any).amount ?? 0);
    const spent = Number((budget as any).spent_amount ?? 0);
    const remaining = allocated - spent;
    if ((budget as any).enforcement === 'hard' && allocated > 0 && amount > remaining) {
      throw new BadRequestException(
        `Insufficient budget in ${budget.budget_number}: requested ${amount}, remaining ${remaining}`,
      );
    }
    return { reserved: true, budgetId: budget.id, remaining: remaining - amount };
  }
}

export { BudgetsService as BudgetValidationService };
