import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PaymentTransaction } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalUuid,
  parseBoundedInt,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ESCROW_MILESTONE_STATUSES, ESCROW_RELEASE_RULES, OPEN_ESCROW_MILESTONE_STATUSES, TERMINAL_PO_STATUSES_FOR_ESCROW, EscrowMilestoneStatus, EscrowReleaseRule } from './entities/escrow-milestone.entity';
import { ESCROW_MOVEMENT_TYPES, EscrowMovementType } from './entities/escrow-movement.entity';
// `EscrowMilestone` / `EscrowMovement` are imported as *values*, not types:
// they are decorator arguments (@InjectRepository) and arguments to
// `manager.getRepository(...)`, so a `type`-only import leaves them undefined
// at runtime under `isolatedModules`.
import {
  EscrowMilestone,
} from './entities/escrow-milestone.entity';
import {
  EscrowMovement,
} from './entities/escrow-movement.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Statuses that still hold money inside the escrow ledger. */
const ESCROWED_STATUSES: readonly EscrowMilestoneStatus[] = ['funded', 'held'];

/** Release rules that cannot fire without documentary evidence. */
const EVIDENCE_REQUIRED_RULES: readonly EscrowReleaseRule[] = [
  'on_receipt',
  'on_invoice',
];

/** Statuses that already paid money out or gave it back. */
const SETTLED_STATUSES: readonly EscrowMilestoneStatus[] = [
  'released',
  'refunded',
];

const MAX_SCHEDULE_ITEMS = 25;

export interface EscrowScheduleItemInput {
  name: string;
  description?: string;
  amount?: number;
  percent?: number;
  release_rule: EscrowReleaseRule;
  due_date?: string;
  /** Receipt / invoice reference captured up-front for documentary releases. */
  evidence?: string;
  /** Accepted alias for `evidence`. */
  evidence_reference?: string;
}

export interface EscrowScheduleFilters {
  poId?: string;
  status?: EscrowMilestoneStatus | string;
  page?: number | string;
  limit?: number | string;
}

export interface EscrowMovementFilters {
  milestoneId?: string;
  poId?: string;
  type?: EscrowMovementType | string;
  limit?: number | string;
}

export interface EscrowLedgerRow extends EscrowMovement {
  milestone_name: string;
  milestone_sequence: number | null;
  po_number: string;
  purchase_order_id: string | null;
  payment: {
    id: string;
    transaction_reference: string;
    status: string;
    payment_date: Date | null;
  } | null;
}

/** ISO date (YYYY-MM-DD) used for date comparisons on `date` columns. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Normalise a `date` column value (Date | string) to YYYY-MM-DD. */
function dateKey(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  return text ? text.slice(0, 10) : null;
}

/** Short, human-recognisable slice of a milestone UUID for references. */
function shortReference(id: string): string {
  return String(id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
}

/** `YYYY-MM-DD` for an optional `date` column payload. */
function optionalDateKey(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = new Date(value as string);
  if (!Number.isFinite(parsed.getTime())) {
    throw new BadRequestException(`${field} must be a valid date`);
  }
  return parsed.toISOString().slice(0, 10);
}

/**
 * Milestone escrow & supplier settlement.
 *
 * Money sits in a per-purchase-order schedule of milestones. Each milestone
 * moves `pending → funded → released/refunded`, with `held` as a dispute-aware
 * park between funded and terminal states. Every monetary transition writes one
 * `escrow_movements` ledger row plus one `payment_transactions` row so finance
 * reconciles escrow from the module it already owns.
 */
@Injectable()
export class EscrowService {
  constructor(
    @InjectRepository(EscrowMilestone)
    public readonly milestoneRepo: Repository<EscrowMilestone>,
    @InjectRepository(EscrowMovement)
    public readonly movementRepo: Repository<EscrowMovement>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(PaymentTransaction)
    private readonly paymentRepo: Repository<PaymentTransaction>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Reads
  // ============================================================

  /**
   * Portfolio rollup: what is sitting in escrow, per purchase order, plus the
   * two queues finance actually works — funded-but-unreleased and overdue.
   */
  async getSummary(orgId: string) {
    const milestones = await this.milestoneRepo.find({
      where: { organization_id: orgId },
    });
    const todayKey = today();

    let funded = 0;
    let held = 0;
    let released = 0;
    let refunded = 0;
    let pendingCount = 0;
    let awaitingRelease = 0;
    let overdueCount = 0;
    let overdueAmount = 0;

    const exposureByPo = new Map<
      string,
      {
        purchase_order_id: string;
        po_number: string;
        supplier_name: string;
        currency: string;
        amount: number;
        milestone_count: number;
      }
    >();

    for (const m of milestones) {
      const amount = round2(Number(m.amount || 0));
      if (m.status === 'funded') {
        funded += amount;
        awaitingRelease += 1;
        const due = dateKey(m.due_date);
        if (due && due < todayKey) {
          overdueCount += 1;
          overdueAmount += amount;
        }
      } else if (m.status === 'held') {
        held += amount;
      } else if (m.status === 'released') {
        released += amount;
      } else if (m.status === 'refunded') {
        refunded += amount;
      } else if (m.status === 'pending') {
        pendingCount += 1;
      }

      if (ESCROWED_STATUSES.includes(m.status)) {
        const key = m.purchase_order_id;
        const bucket = exposureByPo.get(key) || {
          purchase_order_id: key,
          po_number: m.po_number,
          supplier_name: m.supplier_name,
          currency: m.currency,
          amount: 0,
          milestone_count: 0,
        };
        bucket.amount = round2(bucket.amount + amount);
        bucket.milestone_count += 1;
        exposureByPo.set(key, bucket);
      }
    }

    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const releasedRecent = milestones.filter(
      (m) =>
        m.status === 'released' &&
        m.released_at &&
        new Date(m.released_at) >= since30d,
    );

    return {
      totals: {
        funded: round2(funded),
        held: round2(held),
        released: round2(released),
        refunded: round2(refunded),
        pending_count: pendingCount,
        awaiting_release_count: awaitingRelease,
      },
      exposure_by_po: Array.from(exposureByPo.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10)
        .map((b) => ({ ...b, amount: round2(b.amount) })),
      overdue_release: {
        count: overdueCount,
        amount: round2(overdueAmount),
      },
      milestones_released_30d: {
        count: releasedRecent.length,
        amount: round2(
          releasedRecent.reduce((sum, m) => sum + Number(m.amount || 0), 0),
        ),
      },
    };
  }

  /** Full schedule + ledger for one purchase order. */
  async getSchedule(orgId: string, po_id: string) {
    optionalUuid(po_id, 'po_id');
    const po = await this.poRepo.findOne({
      where: { id: po_id, organization_id: orgId },
    });
    if (!po) {
      throw new NotFoundException('Purchase order not found in this organization');
    }

    const milestones = await this.milestoneRepo.find({
      where: { organization_id: orgId, purchase_order_id: po_id },
      order: { sequence: 'ASC' },
    });
    const milestoneIds = milestones.map((m) => m.id);
    const movements: EscrowMovement[] = milestoneIds.length
      ? await this.movementRepo.find({
          where: { organization_id: orgId, milestone_id: In(milestoneIds) },
          order: { created_at: 'ASC' },
        })
      : [];

    const totals = milestones.reduce(
      (acc, m) => {
        const amount = Number(m.amount || 0);
        acc.count += 1;
        acc.scheduled = round2(acc.scheduled + amount);
        if (m.status === 'funded') acc.funded = round2(acc.funded + amount);
        if (m.status === 'held') acc.held = round2(acc.held + amount);
        if (m.status === 'released') acc.released = round2(acc.released + amount);
        if (m.status === 'refunded') acc.refunded = round2(acc.refunded + amount);
        if (m.status === 'pending') acc.pending = round2(acc.pending + amount);
        return acc;
      },
      {
        count: 0,
        scheduled: 0,
        funded: 0,
        held: 0,
        released: 0,
        refunded: 0,
        pending: 0,
      },
    );

    return {
      po: {
        id: po.id,
        po_number: po.po_number,
        supplier_name: po.supplier_name || '',
        total_amount: round2(Number(po.total_amount || 0)),
        currency: po.currency || 'INR',
        status: po.status,
      },
      milestones,
      movements,
      totals,
    };
  }

  /**
   * Paginated milestone list. Flags are computed rather than stored so a backlog
   * that ages overnight shows up without a reconciliation job.
   */
  async listMilestones(orgId: string, filters: EscrowScheduleFilters = {}): Promise<{
    data: Array<EscrowMilestone & { is_overdue: boolean; is_breach: boolean }>;
    meta: { total: number; page: number; limit: number; total_pages: number };
  }> {
    const page = parsePagination(filters, { defaultLimit: 50, maxLimit: 200 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (filters.poId) {
      optionalUuid(filters.poId, 'po_id');
      where.purchase_order_id = filters.poId;
    }
    if (filters.status) {
      requireEnum(filters.status, 'status', ESCROW_MILESTONE_STATUSES);
      where.status = filters.status;
    }

    const [rows, total] = await this.milestoneRepo.findAndCount({
      where,
      order: { due_date: 'ASC', created_at: 'ASC' },
      skip: page.skip,
      take: page.take,
    });

    const todayKey = today();
    const data = rows.map((m) => {
      const due = dateKey(m.due_date);
      const pastDue = !!due && due < todayKey;
      return {
        ...m,
        // Funded and still unpaid after the promised date.
        is_overdue: pastDue && m.status === 'funded',
        // Money never made it into escrow by the promised date.
        is_breach: pastDue && (m.status === 'pending' || m.status === 'held'),
      };
    });

    return {
      data,
      meta: {
        total,
        page: page.page,
        limit: page.limit,
        total_pages: Math.max(Math.ceil(total / page.limit), 1),
      },
    };
  }

  /** Escrow ledger across milestones / POs, most recent first. */
  async listMovements(
    orgId: string,
    filters: EscrowMovementFilters = {},
  ): Promise<EscrowLedgerRow[]> {
    const where: Record<string, unknown> = { organization_id: orgId };

    const milestoneFilterId = filters.milestoneId || (filters as any).milestone_id;
    const poFilterId = filters.poId || (filters as any).po_id;
    if (milestoneFilterId) {
      optionalUuid(milestoneFilterId, 'milestone_id');
      where.milestone_id = milestoneFilterId;
    }
    if (filters.type) {
      requireEnum(filters.type, 'type', ESCROW_MOVEMENT_TYPES);
      where.movement_type = filters.type;
    }
    if (poFilterId) {
      optionalUuid(poFilterId, 'po_id');
      const poMilestones = await this.milestoneRepo.find({
        where: { organization_id: orgId, purchase_order_id: poFilterId },
        select: ['id'],
      });
      const ids = poMilestones.map((m) => m.id);
      if (!ids.length) return [];
      where.milestone_id = In(ids);
    }

    const limit = parseBoundedInt(filters.limit, 200, 1, 1000);
    const movements = await this.movementRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
    });
    if (!movements.length) return [];

    const milestoneIds = Array.from(new Set(movements.map((m) => m.milestone_id)));
    const milestones = await this.milestoneRepo.find({
      where: { organization_id: orgId, id: In(milestoneIds) },
    });
    const milestoneById = new Map(milestones.map((m) => [m.id, m]));

    const txIds = Array.from(
      new Set(
        movements
          .map((m) => m.payment_transaction_id)
          .filter((id): id is string => !!id),
      ),
    );
    const paymentById = new Map<
      string,
      { transaction_reference: string; status: string; payment_date: Date | null }
    >();
    if (txIds.length) {
      const transactions = await this.paymentRepo.find({
        where: { organization_id: orgId, id: In(txIds) },
      });
      for (const tx of transactions) {
        paymentById.set(tx.id, {
          transaction_reference: tx.transaction_reference,
          status: tx.status,
          payment_date: tx.payment_date,
        });
      }
    }

    return movements.map((movement) => {
      const milestone = milestoneById.get(movement.milestone_id);
      const payment = movement.payment_transaction_id
        ? paymentById.get(movement.payment_transaction_id)
        : undefined;
      return {
        ...movement,
        milestone_name: milestone?.name || '',
        milestone_sequence: milestone?.sequence ?? null,
        po_number: milestone?.po_number || '',
        purchase_order_id: milestone?.purchase_order_id || null,
        payment: payment
          ? {
              id: movement.payment_transaction_id as string,
              transaction_reference: payment.transaction_reference,
              status: payment.status,
              payment_date: payment.payment_date,
            }
          : null,
      };
    });
  }

  // ============================================================
  // Schedule creation
  // ============================================================

  /**
   * Create (or rebuild) the escrow schedule for a purchase order.
   *
   * The split is either fully expressed in absolute `amount` (sum must stay
   * within the PO total) or fully in `percent` (must total 100). Percent splits
   * are converted to amounts against the current PO total so the milestone rows
   * are always the same shape.
   */
  async createSchedule(
    actor: any,
    body: {
      purchase_order_id: string;
      currency?: string;
      replace?: boolean;
      items: EscrowScheduleItemInput[];
    },
  ): Promise<EscrowMilestone[]> {
    const orgId = actor.organization_id;
    requireFields(body, ['purchase_order_id', 'items']);
    const poId = requireString(body.purchase_order_id, 'purchase_order_id', {
      min: 6,
      max: 64,
      required: true,
    })!;
    optionalUuid(poId, 'purchase_order_id');

    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('At least one escrow milestone is required');
    }
    if (body.items.length > MAX_SCHEDULE_ITEMS) {
      throw new BadRequestException(
        `An escrow schedule supports at most ${MAX_SCHEDULE_ITEMS} milestones`,
      );
    }

    const po = await this.poRepo.findOne({
      where: { id: poId, organization_id: orgId },
    });
    if (!po) {
      throw new NotFoundException('Purchase order not found in this organization');
    }
    // The procurement state machine has no transition out of these, so new
    // escrow money would never be releasable.
    if (TERMINAL_PO_STATUSES_FOR_ESCROW.some((s) => s === po.status)) {
      throw new ConflictException(
        `Purchase order is ${po.status}; escrow cannot be scheduled`,
      );
    }

    const poTotal = round2(Number(po.total_amount || 0));
    if (poTotal <= 0) {
      throw new BadRequestException(
        'Purchase order total must be greater than zero to schedule escrow',
      );
    }

    const existing = await this.milestoneRepo.find({
      where: { organization_id: orgId, purchase_order_id: poId },
    });
    if (existing.length > 0) {
      if (body.replace !== true) {
        throw new ConflictException(
          'An escrow schedule already exists for this purchase order. ' +
            'Pass replace=true to rebuild a schedule that has not been funded yet.',
        );
      }
      if (
        existing.some((m) => ESCROWED_STATUSES.includes(m.status)) ||
        existing.some((m) => SETTLED_STATUSES.includes(m.status))
      ) {
        throw new ConflictException(
          'Cannot replace a schedule while milestones are funded, held, released or refunded',
        );
      }
      const ledger = await this.movementRepo.count({
        where: {
          organization_id: orgId,
          milestone_id: In(existing.map((m) => m.id)),
        },
      });
      if (ledger > 0) {
        throw new ConflictException(
          'Cannot replace a schedule that already has ledger movements',
        );
      }
    }

    const amounts = this.resolveSplit(body.items, poTotal);
    const currency =
      requireString(body.currency, 'currency', { max: 10, min: 3 }) ||
      po.currency ||
      'INR';

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(EscrowMilestone);
      if (existing.length > 0) {
        // Every existing row is `pending` with no ledger rows, so removing them
        // is safe and frees the (purchase_order_id, sequence) unique key.
        await repo.delete({ organization_id: orgId, purchase_order_id: poId });
      }
      const rows = body.items.map((item, index) =>
        repo.create({
          organization_id: orgId,
          purchase_order_id: poId,
          po_number: po.po_number,
          supplier_name: po.supplier_name || '',
          sequence: index + 1,
          name: requireString(item?.name, `items[${index}].name`, {
            min: 2,
            max: 200,
            required: true,
          })!,
          description:
            requireString(item?.description, `items[${index}].description`, {
              max: 500,
            }) || '',
          release_rule: requireEnum(
            item?.release_rule,
            `items[${index}].release_rule`,
            ESCROW_RELEASE_RULES,
          ),
          amount: amounts[index],
          currency: currency.toUpperCase().slice(0, 10),
          due_date: optionalDateKey(item?.due_date, `items[${index}].due_date`),
          status: 'pending',
          evidence_reference:
            requireString(
              item?.evidence ?? item?.evidence_reference,
              `items[${index}].evidence`,
              { max: 200 },
            ) || null,
          created_by: actor.id || null,
          version: 1,
        }),
      );
      return repo.save(rows);
    });

    const totalAmount = round2(amounts.reduce((s, a) => s + a, 0));
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'escrow.schedule_create',
      resource_type: 'escrow_milestone',
      resource_id: poId,
      metadata: {
        purchase_order_id: poId,
        po_number: po.po_number,
        milestone_count: saved.length,
        total_amount: totalAmount,
        replaced: existing.length > 0,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'escrow.schedule_created', {
      purchase_order_id: poId,
      po_number: po.po_number,
      supplier_name: po.supplier_name || '',
      milestone_count: saved.length,
      total_amount: totalAmount,
    });

    return saved;
  }

  /** Resolve a mixed amount/percent split into validated 2-decimal amounts. */
  private resolveSplit(
    items: EscrowScheduleItemInput[],
    poTotal: number,
  ): number[] {
    const hasAmount = items.every(
      (i) => i?.amount !== undefined && i?.amount !== null,
    );
    const hasPercent = items.every(
      (i) => i?.percent !== undefined && i?.percent !== null,
    );

    if (!hasAmount && !hasPercent) {
      throw new BadRequestException(
        'Every milestone needs either an amount or a percent',
      );
    }
    if (hasAmount && hasPercent) {
      throw new BadRequestException(
        'Provide either amount or percent for every milestone, not both',
      );
    }

    if (hasAmount) {
      const amounts = items.map((item, index) =>
        round2(
          requireNumber(item.amount, `items[${index}].amount`, {
            min: 0.01,
            required: true,
          })!,
        ),
      );
      const total = round2(amounts.reduce((s, a) => s + a, 0));
      if (total <= 0) {
        throw new BadRequestException(
          'Escrow split total must be greater than zero',
        );
      }
      if (total > poTotal) {
        throw new BadRequestException(
          `Escrow split total ${total} exceeds the purchase order total ${poTotal}`,
        );
      }
      return amounts;
    }

    const percents = items.map((item, index) =>
      round2(
        requireNumber(item.percent, `items[${index}].percent`, {
          min: 0.01,
          max: 100,
          required: true,
        })!,
      ),
    );
    const percentTotal = round2(percents.reduce((s, p) => s + p, 0));
    if (Math.abs(percentTotal - 100) > 0.01) {
      throw new BadRequestException(
        `Percent split must total 100% (received ${percentTotal}%)`,
      );
    }
    return percents.map((p) => round2((p / 100) * poTotal));
  }

  // ============================================================
  // State transitions
  // ============================================================

  /**
   * Fund a pending milestone: money enters escrow. Writes one ledger row plus a
   * completed `payment_transactions` row in the same transaction.
   *
   * Only `pending` can be funded. A `held` milestone must be unheld first — an
   * implicit re-fund of a parked milestone would double-count the exposure.
   */
  async fundMilestone(
    actor: any,
    milestoneId: string,
    body: { payment_method?: string; reference?: string; note?: string } = {},
  ) {
    const orgId = actor.organization_id;
    optionalUuid(milestoneId, 'milestone_id');
    const paymentMethod =
      requireString(body?.payment_method, 'payment_method', { max: 60 }) ||
      'escrow';
    const reference = requireString(body?.reference, 'reference', { max: 200 });
    const note =
      requireString(body?.note, 'note', { max: 300 }) || 'Escrow milestone funded';

    const result = await this.dataSource.transaction(async (manager) => {
      const milestone = await this.loadMilestone(manager, milestoneId, orgId);
      if (milestone.status !== 'pending') {
        throw new ConflictException(
          milestone.status === 'held'
            ? 'Milestone is on hold. Unhold it before funding again.'
            : `Only a pending milestone can be funded (current status: ${milestone.status})`,
        );
      }

      const short = shortReference(milestone.id);
      const transactionReference = `ESCROW-${short}`;
      const transaction = await this.writePayment(manager, {
        organization_id: orgId,
        po_id: milestone.purchase_order_id,
        amount: milestone.amount,
        currency: milestone.currency,
        transaction_type: 'payment',
        transaction_reference: transactionReference,
        reference: reference || transactionReference,
        notes: note,
      });
      const movement = await this.writeMovement(manager, {
        milestone,
        movement_type: 'fund',
        amount: milestone.amount,
        payment_method: paymentMethod,
        reference: reference || transactionReference,
        note,
        recorded_by: actor.id || null,
        payment_transaction_id: transaction.id,
      });

      milestone.status = 'funded';
      milestone.funded_at = new Date();
      milestone.version += 1;
      const saved = await manager.getRepository(EscrowMilestone).save(milestone);
      return { milestone: saved, movement, transaction };
    });

    await this.afterTransition(
      actor,
      result.milestone,
      'escrow.milestone_fund',
      'escrow.milestone_funded',
      {
        amount: result.milestone.amount,
        payment_transaction_id: result.transaction.id,
        payment_method: paymentMethod,
      },
    );
    return result;
  }

  /**
   * Release a funded milestone to the supplier. This is a payment out of escrow,
   * so it writes a `payment_transactions` row with `transaction_type: 'payment'`
   * and `payment_method: 'escrow'`.
   *
   * `on_receipt` / `on_invoice` rules are documentary releases: without
   * `evidence_reference` the caller gets a 400 rather than a silent pay-out.
   */
  async releaseMilestone(
    actor: any,
    milestoneId: string,
    body: { evidence_reference?: string; note?: string } = {},
  ) {
    const orgId = actor.organization_id;
    optionalUuid(milestoneId, 'milestone_id');
    const evidence = requireString(
      body?.evidence_reference,
      'evidence_reference',
      { max: 200 },
    );

    const result = await this.dataSource.transaction(async (manager) => {
      const milestone = await this.loadMilestone(manager, milestoneId, orgId);
      if (milestone.status !== 'funded') {
        throw new ConflictException(
          `Only a funded milestone can be released (current status: ${milestone.status})`,
        );
      }
      if (EVIDENCE_REQUIRED_RULES.includes(milestone.release_rule) && !evidence) {
        throw new BadRequestException(
          `This milestone releases on ${milestone.release_rule === 'on_receipt' ? 'receipt' : 'invoice'}: ` +
            'evidence_reference (GRN or invoice number) is required',
        );
      }

      const short = shortReference(milestone.id);
      const transactionReference = `ESCROW-REL-${short}`;
      const note =
        requireString(body?.note, 'note', { max: 300 }) ||
        'Escrow milestone released';
      const transaction = await this.writePayment(manager, {
        organization_id: orgId,
        po_id: milestone.purchase_order_id,
        amount: milestone.amount,
        currency: milestone.currency,
        transaction_type: 'payment',
        transaction_reference: transactionReference,
        reference: evidence || transactionReference,
        notes: note,
      });
      const movement = await this.writeMovement(manager, {
        milestone,
        movement_type: 'release',
        amount: milestone.amount,
        payment_method: 'escrow',
        reference: evidence || transactionReference,
        note,
        recorded_by: actor.id || null,
        payment_transaction_id: transaction.id,
      });

      milestone.status = 'released';
      milestone.released_at = new Date();
      milestone.released_by = actor.id || null;
      milestone.release_note = note;
      if (evidence) milestone.evidence_reference = evidence;
      milestone.version += 1;
      const saved = await manager.getRepository(EscrowMilestone).save(milestone);
      return { milestone: saved, movement, transaction };
    });

    await this.afterTransition(
      actor,
      result.milestone,
      'escrow.milestone_release',
      'escrow.milestone_released',
      {
        amount: result.milestone.amount,
        evidence_reference: evidence || null,
        payment_transaction_id: result.transaction.id,
      },
    );
    return result;
  }

  /**
   * Park a funded (or still pending) milestone when a dispute or quality hold
   * appears. No money moves, so the ledger row records `amount = 0`.
   */
  async holdMilestone(
    actor: any,
    milestoneId: string,
    body: { reason?: string } = {},
  ) {
    const orgId = actor.organization_id;
    optionalUuid(milestoneId, 'milestone_id');
    const reason = requireString(body?.reason, 'reason', {
      min: 3,
      max: 500,
      required: true,
    })!;

    const result = await this.dataSource.transaction(async (manager) => {
      const milestone = await this.loadMilestone(manager, milestoneId, orgId);
      if (!OPEN_ESCROW_MILESTONE_STATUSES.some((s) => s === milestone.status)) {
        throw new ConflictException(
          `Milestone in status '${milestone.status}' cannot be put on hold`,
        );
      }
      if (milestone.status === 'held') {
        throw new ConflictException('Milestone is already on hold');
      }
      const movement = await this.writeMovement(manager, {
        milestone,
        movement_type: 'hold',
        amount: 0,
        payment_method: 'escrow',
        reference: null,
        note: reason,
        recorded_by: actor.id || null,
        payment_transaction_id: null,
      });
      milestone.status = 'held';
      milestone.version += 1;
      const saved = await manager.getRepository(EscrowMilestone).save(milestone);
      return { milestone: saved, movement };
    });

    await this.afterTransition(
      actor,
      result.milestone,
      'escrow.milestone_hold',
      'escrow.milestone_held',
      { reason },
    );
    return result;
  }

  /**
   * Lift a hold. The milestone returns to `funded` when money is actually in
   * escrow, and back to `pending` when the hold was placed before funding —
   * unholding must never invent funds that were never deposited.
   */
  async unholdMilestone(actor: any, milestone_id: string) {
    const orgId = actor.organization_id;
    optionalUuid(milestone_id, 'milestone_id');

    const result = await this.dataSource.transaction(async (manager) => {
      const milestone = await this.loadMilestone(manager, milestone_id, orgId);
      if (milestone.status !== 'held') {
        throw new ConflictException(
          `Only a held milestone can be unheld (current status: ${milestone.status})`,
        );
      }
      const restored: EscrowMilestoneStatus = milestone.funded_at
        ? 'funded'
        : 'pending';
      const movement = await this.writeMovement(manager, {
        milestone,
        movement_type: 'unhold',
        amount: 0,
        payment_method: 'escrow',
        reference: null,
        note: `Escrow hold released; milestone restored to ${restored}`,
        recorded_by: actor.id || null,
        payment_transaction_id: null,
      });
      milestone.status = restored;
      milestone.version += 1;
      const saved = await manager.getRepository(EscrowMilestone).save(milestone);
      return { milestone: saved, movement };
    });

    await this.afterTransition(
      actor,
      result.milestone,
      'escrow.milestone_unhold',
      'escrow.milestone_unheld',
      { status: result.milestone.status },
    );
    return result;
  }

  /**
   * Refund escrowed money back to the buyer and reverse the settlement. Only
   * `funded` / `held` escrow can be refunded — a milestone that never entered
   * escrow, or one already paid out, has nothing to give back.
   */
  async refundMilestone(
    actor: any,
    milestoneId: string,
    body: { reason?: string; reference?: string } = {},
  ) {
    const orgId = actor.organization_id;
    optionalUuid(milestoneId, 'milestone_id');
    const reason = requireString(body?.reason, 'reason', {
      min: 3,
      max: 500,
      required: true,
    })!;
    const reference = requireString(body?.reference, 'reference', { max: 200 });

    const result = await this.dataSource.transaction(async (manager) => {
      const milestone = await this.loadMilestone(manager, milestoneId, orgId);
      if (!ESCROWED_STATUSES.includes(milestone.status)) {
        throw new BadRequestException(
          `A milestone in status '${milestone.status}' cannot be refunded. ` +
            'Only funded or held escrow can be refunded to the buyer.',
        );
      }

      const short = shortReference(milestone.id);
      const transactionReference = `ESCROW-REF-${short}`;
      const transaction = await this.writePayment(manager, {
        organization_id: orgId,
        po_id: milestone.purchase_order_id,
        amount: milestone.amount,
        currency: milestone.currency,
        transaction_type: 'refund',
        transaction_reference: transactionReference,
        reference: reference || transactionReference,
        notes: reason,
      });
      const movement = await this.writeMovement(manager, {
        milestone,
        movement_type: 'refund',
        amount: milestone.amount,
        payment_method: 'escrow',
        reference: reference || transactionReference,
        note: reason,
        recorded_by: actor.id || null,
        payment_transaction_id: transaction.id,
      });

      milestone.status = 'refunded';
      milestone.release_note = reason;
      milestone.version += 1;
      const saved = await manager.getRepository(EscrowMilestone).save(milestone);
      return { milestone: saved, movement, transaction };
    });

    await this.afterTransition(
      actor,
      result.milestone,
      'escrow.milestone_refund',
      'escrow.milestone_refunded',
      {
        amount: result.milestone.amount,
        reason,
        payment_transaction_id: result.transaction.id,
      },
    );
    return result;
  }

  // ============================================================
  // Internals
  // ============================================================

  private async loadMilestone(
    manager: EntityManager,
    milestoneId: string,
    orgId: string,
  ): Promise<EscrowMilestone> {
    const milestone = await manager
      .getRepository(EscrowMilestone)
      .findOne({ where: { id: milestoneId, organization_id: orgId } });
    if (!milestone) throw new NotFoundException('Escrow milestone not found');
    return milestone;
  }

  private async writeMovement(
    manager: EntityManager,
    input: {
      milestone: EscrowMilestone;
      movement_type: EscrowMovementType;
      amount: number;
      payment_method: string;
      reference: string | null;
      note: string | null;
      recorded_by: string | null;
      payment_transaction_id: string | null;
    },
  ): Promise<EscrowMovement> {
    const repo = manager.getRepository(EscrowMovement);
    return repo.save(
      repo.create({
        organization_id: input.milestone.organization_id,
        milestone_id: input.milestone.id,
        movement_type: input.movement_type,
        amount: round2(input.amount),
        currency: input.milestone.currency,
        payment_method: input.payment_method,
        reference: input.reference,
        note: input.note,
        recorded_by: input.recorded_by,
        payment_transaction_id: input.payment_transaction_id,
      }),
    );
  }

  private async writePayment(
    manager: EntityManager,
    input: {
      organization_id: string;
      po_id: string | null;
      amount: number;
      currency: string;
      transaction_type: string;
      transaction_reference: string;
      reference: string | null;
      notes: string | null;
    },
  ): Promise<PaymentTransaction> {
    const repo = manager.getRepository(PaymentTransaction);
    return repo.save(
      repo.create({
        organization_id: input.organization_id,
        po_id: input.po_id,
        amount: round2(input.amount),
        currency: input.currency,
        payment_method: 'escrow',
        transaction_type: input.transaction_type,
        transaction_reference: input.transaction_reference.slice(0, 100),
        reference: input.reference ? input.reference.slice(0, 100) : null,
        status: 'completed',
        payment_date: new Date(),
        notes: input.notes,
      }),
    );
  }

  /**
   * Audit + webhook after a committed transition. Both are best-effort side
   * effects: a failing audit write must not undo money that already moved.
   */
  private async afterTransition(
    actor: any,
    milestone: EscrowMilestone,
    action: string,
    event: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: milestone.organization_id,
      actor_user_id: actor.id,
      action,
      resource_type: 'escrow_milestone',
      resource_id: milestone.id,
      metadata: {
        purchase_order_id: milestone.purchase_order_id,
        po_number: milestone.po_number,
        sequence: milestone.sequence,
        status: milestone.status,
        ...metadata,
      },
    });
    await this.webhooks?.dispatchEvent(
      milestone.organization_id,
      event,
      {
        milestone_id: milestone.id,
        purchase_order_id: milestone.purchase_order_id,
        po_number: milestone.po_number,
        supplier_name: milestone.supplier_name,
        sequence: milestone.sequence,
        name: milestone.name,
        release_rule: milestone.release_rule,
        status: milestone.status,
        amount: milestone.amount,
        currency: milestone.currency,
        ...metadata,
      },
    );
  }
}
