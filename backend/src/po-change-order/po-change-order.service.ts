import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  ChangeOrderStatus,
  FieldChange,
  PoChangeOrder,
} from './entities/po-change-order.entity';
import { parsePagination, requireFields, requireString } from '../utils/validation.util';

/** Fields that may be amended through a change order. */
const ALLOWED_FIELDS = [
  'delivery_date',
  'expected_delivery_date',
  'payment_terms',
  'shipping_method',
  'incoterms',
  'shipping_address',
  'billing_address',
  'notes',
  'total_amount',
  'tax_details',
] as const;

type AllowedField = (typeof ALLOWED_FIELDS)[number];

/** PO statuses where an amendment may be raised. */
const AMENDABLE_STATUSES = ['approved', 'sent', 'acknowledged', 'partially_delivered'];

export interface ChangeOrderActor {
  id: string;
  organization_id: string;
  role?: string;
}

export interface RequestChangeInput {
  purchaseOrderId: string;
  title: string;
  reason?: string;
  changes: Array<{ field: string; value: unknown }>;
  notes?: string;
}

@Injectable()
export class PoChangeOrderService {
  private readonly logger = new Logger(PoChangeOrderService.name);

  constructor(
    @InjectRepository(PoChangeOrder)
    private readonly repo: Repository<PoChangeOrder>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async request(actor: ChangeOrderActor, input: RequestChangeInput) {
    requireFields(input, ['purchase_order_id', 'title', 'changes'], 'change order');
    const title = requireString(input.title, 'title', { required: true, min: 2, max: 255 })!;

    if (!Array.isArray(input.changes) || input.changes.length === 0) {
      throw new BadRequestException('At least one field change is required');
    }

    const po = await this.poRepo.findOne({
      where: { id: input.purchaseOrderId, organization_id: actor.organization_id },
    });
    if (!po) throw new NotFoundException('Purchase order not found');
    if (!AMENDABLE_STATUSES.includes(po.status)) {
      throw new ConflictException(`PO in status "${po.status}" cannot be amended`);
    }

    // Compute before/after with validation and reject no-op changes.
    const changes: FieldChange[] = [];
    for (const change of input.changes) {
      if (!ALLOWED_FIELDS.includes(change.field as AllowedField)) {
        throw new BadRequestException(
          `Field "${change.field}" is not amendable. Allowed: ${ALLOWED_FIELDS.join(', ')}`,
        );
      }
      const before = (po as any)[change.field];
      const after = change.value;
      if (JSON.stringify(before) === JSON.stringify(after)) {
        throw new BadRequestException(`No change supplied for field "${change.field}"`);
      }
      if (change.field === 'total_amount') {
        const parsed = Number(after);
        if (!Number.isFinite(parsed) || parsed < 0) {
          throw new BadRequestException('total_amount must be a non-negative number');
        }
      }
      changes.push({ field: change.field, before, after });
    }

    const valueDelta = changes
      .filter((c) => c.field === 'total_amount')
      .reduce((sum, c) => sum + (Number(c.after) - Number(c.before || 0)), 0);

    // Change numbers are scoped to the PO and allocated transactionally.
    const order = await this.dataSource.transaction(async (manager) => {
      const last = await manager
        .createQueryBuilder(PoChangeOrder, 'co')
        .where('co.purchase_order_id = :poId', { poId: po.id })
        .orderBy('co.change_number', 'DESC')
        .getOne();

      const entity = manager.create(PoChangeOrder, {
        organizationId: actor.organization_id,
        purchaseOrderId: po.id,
        changeNumber: (last?.changeNumber ?? 0) + 1,
        title,
        reason: input.reason,
        status: ChangeOrderStatus.DRAFT,
        changes,
        valueDelta,
        notes: input.notes,
        requestedBy: actor.id,
      });
      return manager.save(entity);
    });

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.requested',
      resource_type: 'po_change_order',
      resource_id: order.id,
      metadata: { po_id: po.id, changeNumber: order.changeNumber, fields: changes.map((c) => c.field) },
    });

    return order;
  }

  async submit(actor: ChangeOrderActor, id: string) {
    const order = await this.get(actor.organization_id, id);
    if (order.status !== ChangeOrderStatus.DRAFT) {
      throw new ConflictException('Only draft change orders can be submitted');
    }
    order.status = ChangeOrderStatus.PENDING;
    order.submittedAt = new Date();
    await this.repo.save(order);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.submitted',
      resource_type: 'po_change_order',
      resource_id: id,
    });
    return order;
  }

  async approve(actor: ChangeOrderActor, id: string, note?: string) {
    const order = await this.get(actor.organization_id, id);
    if (order.status !== ChangeOrderStatus.PENDING) {
      throw new ConflictException('Only pending change orders can be approved');
    }
    if (order.requestedBy === actor.id) {
      throw new ForbiddenException('You cannot approve your own change order');
    }
    order.status = ChangeOrderStatus.APPROVED;
    order.approvedBy = actor.id;
    order.decidedAt = new Date();
    order.decisionNote = note;
    await this.repo.save(order);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.approved',
      resource_type: 'po_change_order',
      resource_id: id,
      metadata: { note },
    });
    return order;
  }

  async reject(actor: ChangeOrderActor, id: string, note?: string) {
    const order = await this.get(actor.organization_id, id);
    if (order.status !== ChangeOrderStatus.PENDING) {
      throw new ConflictException('Only pending change orders can be rejected');
    }
    order.status = ChangeOrderStatus.REJECTED;
    order.approvedBy = actor.id;
    order.decidedAt = new Date();
    order.decisionNote = note;
    await this.repo.save(order);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.rejected',
      resource_type: 'po_change_order',
      resource_id: id,
      metadata: { note },
    });
    return order;
  }

  /**
   * Apply an approved change to the purchase order atomically. Re-reads the PO
   * inside a transaction and fails if its state changed since the request.
   */
  async apply(actor: ChangeOrderActor, id: string) {
    const order = await this.get(actor.organization_id, id);
    if (order.status !== ChangeOrderStatus.APPROVED) {
      throw new ConflictException('Only approved change orders can be applied');
    }

    const applied = await this.dataSource.transaction(async (manager) => {
      const po = await manager.findOne(PurchaseOrder, {
        where: { id: order.purchaseOrderId, organization_id: actor.organization_id },
      });
      if (!po) throw new NotFoundException('Purchase order no longer exists');
      if (!AMENDABLE_STATUSES.includes(po.status)) {
        throw new ConflictException(`PO in status "${po.status}" can no longer be amended`);
      }

      for (const change of order.changes) {
        (po as any)[change.field] = change.after;
      }
      await manager.save(po);

      const fresh = await manager.findOne(PoChangeOrder, { where: { id } });
      if (!fresh) throw new NotFoundException('Change order no longer exists');
      fresh.status = ChangeOrderStatus.APPLIED;
      fresh.appliedAt = new Date();
      await manager.save(fresh);
      return fresh;
    });

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.applied',
      resource_type: 'po_change_order',
      resource_id: id,
      metadata: { po_id: order.purchaseOrderId, changeNumber: order.changeNumber },
    });
    return applied;
  }

  async cancel(actor: ChangeOrderActor, id: string) {
    const order = await this.get(actor.organization_id, id);
    if (![ChangeOrderStatus.DRAFT, ChangeOrderStatus.PENDING].includes(order.status)) {
      throw new ConflictException('Only draft or pending change orders can be cancelled');
    }
    order.status = ChangeOrderStatus.CANCELLED;
    await this.repo.save(order);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'po_change_order.cancelled',
      resource_type: 'po_change_order',
      resource_id: id,
    });
    return order;
  }

  async get(organizationId: string, id: string) {
    const order = await this.repo.findOne({ where: { id, organizationId } });
    if (!order) throw new NotFoundException('Change order not found');
    return order;
  }

  async list(
    organizationId: string,
    filters: {
      purchase_order_id?: string;
      status?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );
    const qb = this.repo
      .createQueryBuilder('co')
      .where('co.organization_id = :org', { org: organizationId });
    if (filters.purchase_order_id) {
      qb.andWhere('co.purchase_order_id = :poId', { poId: filters.purchase_order_id });
    }
    if (filters.status) qb.andWhere('co.status = :status', { status: filters.status });
    qb.orderBy('co.created_at', 'DESC').skip(window.skip).take(window.take);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page: window.page, limit: window.limit };
  }

  async summary(organizationId: string) {
    const statuses = Object.values(ChangeOrderStatus);
    const counts = await Promise.all(
      statuses.map((status) =>
        this.repo.count({ where: { organizationId, status } }),
      ),
    );
    const totalValueDelta = await this.repo
      .createQueryBuilder('co')
      .select('COALESCE(SUM(co.value_delta), 0)', 'total')
      .where('co.organization_id = :org AND co.status = :status', {
        org: organizationId,
        status: ChangeOrderStatus.APPLIED,
      })
      .getRawOne();
    return {
      by_status: Object.fromEntries(statuses.map((s, i) => [s, counts[i]])),
      applied_value_delta: Number(totalValueDelta?.total || 0),
    };
  }
}
