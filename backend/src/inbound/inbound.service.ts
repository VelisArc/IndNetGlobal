import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { createHash, randomBytes } from 'crypto';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from './entities/inbound.entity';
import { InboundReturn } from './entities/supplier-return.entity';
import type { InboundReturnStatus } from './entities/supplier-return.entity';
import { InboundLandedCost } from './entities/landed-cost.entity';
import {
  AcknowledgeSupplierReturnDto,
  ApproveInboundReturnDto,
  CancelInboundDto,
  CancelInboundReturnDto,
  CompleteInboundReturnDto,
  CreateInboundDto,
  CreateInboundReturnDto,
  CreateLandedCostDto,
  CreateReturnReplacementPlanDto,
  DisputeSupplierReturnDto,
  InboundQueryDto,
  InboundReturnQueryDto,
  ItemQueryDto,
  LandedCostQueryDto,
  ReceiveInboundDto,
  ReconcileReturnCreditDto,
  SourceQueryDto,
  UpdateInboundDto,
} from './dto';
import {
  allocateLandedCostPerUnit,
  canAcknowledgeReturnRecovery,
  canCreateReplacementPlan,
  canReconcileReturnCredit,
  canTransitionReturn,
  computeMovingAverageCost,
  returnableUnits,
} from './supplier-return.util';
import {
  InventoryItem,
  InventoryLot,
  InventoryMovement,
  Warehouse,
} from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { Invoice } from '../payment/entities';
import { OperationTask } from '../operations/entities/operation-task.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { OperationsService } from '../operations/operations.service';
import {
  MAX_STOCK_QUANTITY,
  stockQuantity,
  stockUnits,
} from '../utils/quantity.util';

interface Actor {
  id: string;
  organizationId: string;
  first_name?: string;
  last_name?: string;
  role: string;
}
const RECEIVABLE_PO = ['acknowledged', 'in_transit', 'released'];

@Injectable()
export class InboundService {
  private readonly logger = new Logger(InboundService.name);

  constructor(
    private readonly db: DataSource,
    private readonly operations: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}
  private org(actor: Actor) {
    if (!actor.organizationId)
      throw new BadRequestException('Workspace required');
    return actor.organizationId;
  }
  private actorName(actor: Actor) {
    return (
      `${actor.first_name || ''} ${actor.last_name || ''}`
        .trim()
        .slice(0, 200) || 'Workspace member'
    );
  }
  private async plan(
    actor: Actor,
    id: string,
    manager = this.db.manager,
    lock = false,
  ) {
    const query = manager
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where('plan.id = :id AND plan.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const plan = await query.getOne();
    if (!plan) throw new NotFoundException('Incoming stock plan not found');
    return plan;
  }
  private async warehouse(actor: Actor, id: string, manager = this.db.manager) {
    const warehouse = await manager.getRepository(Warehouse).findOne({
      where: { id, organization_id: this.org(actor), status: 'active' },
    });
    if (!warehouse) throw new NotFoundException('Active warehouse not found');
    return warehouse;
  }
  private async item(
    actor: Actor,
    id: string,
    warehouseId?: string,
    manager = this.db.manager,
    lock = false,
  ) {
    // Resolve ownership through the existing relation. Avoid mixed UUID/varchar
    // ad-hoc joins against legacy identifier columns.
    const ownership = await manager
      .getRepository(InventoryItem)
      .findOne({ where: { id }, relations: ['warehouse'] });
    if (
      !ownership?.warehouse ||
      ownership.warehouse.organization_id !== this.org(actor) ||
      (warehouseId && ownership.warehouse_id !== warehouseId)
    )
      throw new NotFoundException('Inventory item not found');
    const query = manager
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.id = :id', { id });
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const item = await query.getOne();
    if (!item?.is_active)
      throw new ConflictException('This inventory item is inactive');
    return item;
  }
  private version(plan: InboundPlan, version: number) {
    if (plan.version !== version)
      throw new ConflictException(
        'This incoming plan changed. Refresh it before saving.',
      );
  }
  private open(plan: InboundPlan) {
    if (!OPEN_INBOUND_STATUSES.includes(plan.status))
      throw new ConflictException('Only open incoming plans may be changed');
  }
  private remaining(plan: InboundPlan) {
    return (
      stockUnits(plan.expected_quantity) - stockUnits(plan.accepted_quantity)
    );
  }
  private async event(
    manager: EntityManager,
    actor: Actor,
    plan: InboundPlan,
    kind: string,
    message: string,
    metadata?: Record<string, unknown>,
  ) {
    await manager.getRepository(InboundEvent).save({
      organization_id: plan.organization_id,
      plan_id: plan.id,
      actor_id: actor.id,
      actor_name: this.actorName(actor),
      kind,
      message,
      metadata: metadata || null,
    });
  }
  private async save(
    manager: EntityManager,
    plan: InboundPlan,
    fields: Partial<InboundPlan>,
  ) {
    const result = await manager.getRepository(InboundPlan).update(
      {
        id: plan.id,
        organization_id: plan.organization_id,
        version: plan.version,
      },
      { ...fields, version: plan.version + 1 },
    );
    if (result.affected !== 1)
      throw new ConflictException(
        'This incoming plan changed. No changes were applied.',
      );
  }
  private async returnRow(
    actor: Actor,
    planId: string,
    returnId: string,
    manager = this.db.manager,
    lock = false,
  ) {
    const query = manager
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .where(
        'ret.id = :id AND ret.plan_id = :plan AND ret.organization_id = :org',
        { id: returnId, plan: planId, org: this.org(actor) },
      );
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const row = await query.getOne();
    if (!row) throw new NotFoundException('Supplier return not found');
    return row;
  }
  private returnVersion(row: InboundReturn, version: number) {
    if (row.version !== version)
      throw new ConflictException(
        'This supplier return changed. Refresh it before saving.',
      );
  }
  private returnTransition(row: InboundReturn, to: InboundReturnStatus) {
    if (!canTransitionReturn(row.status, to))
      throw new ConflictException(
        `A ${row.status} return cannot move to ${to}`,
      );
  }
  private async receiptRow(
    plan: InboundPlan,
    receiptId: string,
    manager: EntityManager,
    lock = false,
  ) {
    const query = manager
      .getRepository(InboundReceipt)
      .createQueryBuilder('receipt')
      .where(
        'receipt.id = :id AND receipt.plan_id = :plan AND receipt.organization_id = :org',
        { id: receiptId, plan: plan.id, org: plan.organization_id },
      );
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const receipt = await query.getOne();
    if (!receipt)
      throw new NotFoundException('Receipt not found for this incoming plan');
    return receipt;
  }
  private async committedReturnUnits(
    manager: EntityManager,
    organizationId: string,
    receiptId: string,
    excludeId?: string,
  ) {
    const query = manager
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .select('COALESCE(SUM(ret.quantity), 0)', 'committed')
      .where(
        'ret.organization_id = :org AND ret.receipt_id = :receipt AND ret.status != :cancelled',
        {
          org: organizationId,
          receipt: receiptId,
          cancelled: 'cancelled',
        },
      );
    if (excludeId) query.andWhere('ret.id != :exclude', { exclude: excludeId });
    return stockUnits((await query.getRawOne())?.committed);
  }
  private async saveReturn(
    manager: EntityManager,
    row: InboundReturn,
    fields: Partial<InboundReturn>,
  ) {
    const result = await manager.getRepository(InboundReturn).update(
      {
        id: row.id,
        organization_id: row.organization_id,
        version: row.version,
      },
      { ...fields, version: row.version + 1 },
    );
    if (result.affected !== 1)
      throw new ConflictException(
        'This supplier return changed. No changes were applied.',
      );
  }
  private async returnAudit(
    manager: EntityManager,
    actor: Actor,
    plan: InboundPlan,
    row: InboundReturn,
    action: string,
    metadata?: Record<string, unknown>,
  ) {
    await manager.getRepository(AuditLog).save({
      organization_id: plan.organization_id,
      actor_user_id: actor.id,
      action,
      resource_type: 'inbound_return',
      resource_id: row.id,
      metadata: {
        plan_id: plan.id,
        receipt_id: row.receipt_id,
        quantity: row.quantity,
        reason: row.reason,
        disposition: row.disposition,
        ...(metadata || {}),
      },
    });
  }
  private returnReference(plan: InboundPlan) {
    const stem = (plan.reference || 'return')
      .replace(/[^A-Za-z0-9_-]+/g, '')
      .slice(0, 40);
    return `RET-${stem || 'STOCK'}-${randomBytes(3).toString('hex').toUpperCase()}`;
  }

  private async onOrder(
    manager: EntityManager,
    item: InventoryItem,
    deltaUnits: number,
    acceptedUnits = 0,
    costUpdate?: {
      unitCost?: number | null;
      averageCost?: number | null;
    },
  ) {
    if (!deltaUnits && !acceptedUnits && !costUpdate) return;
    const onOrder = stockUnits(item.quantity_on_order) + deltaUnits;
    const onHand = stockUnits(item.quantity_on_hand) + acceptedUnits;
    if (
      ![onOrder, onHand, deltaUnits, acceptedUnits].every(Number.isSafeInteger)
    )
      throw new BadRequestException(
        'Stock quantities must be finite supported values',
      );
    if (onOrder < 0)
      throw new ConflictException(
        'Recorded incoming balance is below this commitment. Resolve the balance before receiving or cancelling.',
      );
    if (
      onOrder > stockUnits(MAX_STOCK_QUANTITY) ||
      onHand > stockUnits(MAX_STOCK_QUANTITY)
    )
      throw new BadRequestException(
        'Inventory quantity exceeds supported capacity',
      );
    const fields: Partial<InventoryItem> = {
      quantity_on_order: stockQuantity(onOrder),
    };
    if (acceptedUnits) {
      const available = onHand - stockUnits(item.quantity_reserved);
      Object.assign(fields, {
        quantity_on_hand: stockQuantity(onHand),
        quantity_available: stockQuantity(available),
        status:
          onHand <= 0
            ? 'out_of_stock'
            : available <= stockUnits(item.reorder_point)
              ? 'low_stock'
              : 'in_stock',
      });
    }
    if (costUpdate?.averageCost != null) {
      fields.average_cost = Number(costUpdate.averageCost.toFixed(2));
    }
    if (
      costUpdate?.unitCost != null &&
      (item.unit_cost == null || Number(item.unit_cost) <= 0)
    ) {
      fields.unit_cost = Number(costUpdate.unitCost.toFixed(2));
    }
    const result = await manager
      .getRepository(InventoryItem)
      .update(
        { id: item.id, warehouse_id: item.warehouse_id, version: item.version },
        fields,
      );
    if (result.affected !== 1)
      throw new ConflictException(
        'Inventory changed concurrently. Retry with a refreshed plan.',
      );
  }
  private async po(
    actor: Actor,
    id: string,
    manager = this.db.manager,
    lock = false,
  ) {
    const query = manager
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.id = :id AND po.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (lock && this.db.options.type === 'postgres')
      query.setLock('pessimistic_write');
    const order = await query.getOne();
    if (!order) throw new NotFoundException('Purchase order not found');
    return order;
  }
  private async validateAllocation(
    actor: Actor,
    poId: string,
    lineId: string,
    outstandingUnits: number,
    manager: EntityManager,
    excludePlan?: string,
  ) {
    const po = await this.po(actor, poId, manager, true);
    if (!RECEIVABLE_PO.includes(po.status))
      throw new ConflictException(
        `Purchase order '${po.status}' is not open for receiving`,
      );
    const line = await manager
      .getRepository(OrderItem)
      .findOne({ where: { id: lineId, purchase_order_id: po.id } });
    if (!line || Number(line.quantity) <= 0)
      throw new NotFoundException('Receivable purchase-order line not found');
    const query = manager
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .select(
        'COALESCE(SUM(plan.expected_quantity - plan.accepted_quantity), 0)',
        'open_quantity',
      )
      .where(
        'plan.order_line_id = :line AND plan.organization_id = :org AND plan.status IN (:...open)',
        { line: line.id, org: this.org(actor), open: OPEN_INBOUND_STATUSES },
      );
    if (excludePlan)
      query.andWhere('plan.id != :exclude', { exclude: excludePlan });
    const allocated = stockUnits((await query.getRawOne()).open_quantity);
    const available =
      stockUnits(line.quantity) -
      stockUnits(line.received_quantity || 0) -
      allocated;
    if (outstandingUnits > available)
      throw new ConflictException(
        `PO line has only ${stockQuantity(Math.max(available, 0))} units available for a new incoming commitment`,
      );
    return { po, line };
  }
  async warehouses(actor: Actor) {
    return this.db.getRepository(Warehouse).find({
      where: { organization_id: this.org(actor), status: 'active' },
      select: ['id', 'name', 'code'],
      order: { name: 'ASC' },
    });
  }
  async items(actor: Actor, q: ItemQueryDto) {
    await this.warehouse(actor, q.warehouse_id);
    const query = this.db
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.warehouse_id = :warehouse AND item.is_active = :active', {
        warehouse: q.warehouse_id,
        active: true,
      });
    if (q.q?.trim())
      query.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(item.sku) LIKE :q')
            .orWhere('LOWER(item.name) LIKE :q'),
        ),
        { q: `%${q.q.trim().toLowerCase()}%` },
      );
    const [items, total] = await query
      .select([
        'item.id',
        'item.warehouse_id',
        'item.sku',
        'item.name',
        'item.unit_of_measure',
        'item.quantity_on_order',
        'item.quantity_available',
      ])
      .orderBy('item.sku', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .skip((q.page - 1) * 25)
      .take(25)
      .getManyAndCount();
    return { items, total, page: q.page, pages: Math.ceil(total / 25) };
  }
  async itemReference(actor: Actor, id: string) {
    const item = await this.item(actor, id);
    return {
      id: item.id,
      warehouse_id: item.warehouse_id,
      sku: item.sku,
      name: item.name,
      unit_of_measure: item.unit_of_measure,
      quantity_on_order: item.quantity_on_order,
      quantity_available: item.quantity_available,
    };
  }
  async purchaseOrders(actor: Actor, q: SourceQueryDto) {
    const query = this.db
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.organization_id = :org AND po.status IN (:...statuses)', {
        org: this.org(actor),
        statuses: RECEIVABLE_PO,
      });
    if (q.q?.trim())
      query.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(po.po_number) LIKE :q')
            .orWhere('LOWER(po.supplier_name) LIKE :q'),
        ),
        { q: `%${q.q.trim().toLowerCase()}%` },
      );
    const [items, total] = await query
      .select(['po.id', 'po.po_number', 'po.supplier_name', 'po.status'])
      .orderBy('po.created_at', 'DESC')
      .addOrderBy('po.id', 'DESC')
      .skip((q.page - 1) * 25)
      .take(25)
      .getManyAndCount();
    return { items, total, page: q.page, pages: Math.ceil(total / 25) };
  }
  async orderLines(actor: Actor, id: string) {
    const po = await this.po(actor, id);
    if (!RECEIVABLE_PO.includes(po.status))
      throw new ConflictException('Purchase order is not open for receiving');
    const lines = await this.db.getRepository(OrderItem).find({
      where: { purchase_order_id: po.id },
      select: ['id', 'component_name', 'quantity', 'received_quantity'],
      order: { id: 'ASC' },
    });
    const rows = await this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .select('plan.order_line_id', 'line_id')
      .addSelect(
        'SUM(plan.expected_quantity - plan.accepted_quantity)',
        'quantity',
      )
      .where(
        'plan.purchase_order_id = :po AND plan.organization_id = :org AND plan.status IN (:...open)',
        { po: po.id, org: this.org(actor), open: OPEN_INBOUND_STATUSES },
      )
      .groupBy('plan.order_line_id')
      .getRawMany();
    const allocations = new Map(
      rows.map((row) => [String(row.line_id), Number(row.quantity)]),
    );
    return lines.map((line) => ({
      ...line,
      allocated_open_quantity: allocations.get(line.id) || 0,
      available_to_plan: stockQuantity(
        Math.max(
          0,
          stockUnits(line.quantity) -
            stockUnits(line.received_quantity || 0) -
            stockUnits(allocations.get(line.id) || 0),
        ),
      ),
    }));
  }
  async create(actor: Actor, dto: CreateInboundDto) {
    if (!!dto.purchase_order_id !== !!dto.order_line_id)
      throw new BadRequestException(
        'Purchase order and line must be supplied together',
      );
    if (dto.order_line_id && !Number.isInteger(dto.expected_quantity))
      throw new BadRequestException(
        'Linked PO lines use whole units. Quantity conversion is not automatic.',
      );
    const result = await this.db.transaction(async (manager) => {
      const warehouse = await this.warehouse(actor, dto.warehouse_id, manager);
      const source = dto.purchase_order_id
        ? await this.validateAllocation(
            actor,
            dto.purchase_order_id,
            dto.order_line_id,
            stockUnits(dto.expected_quantity),
            manager,
          )
        : null;
      const item = await this.item(
        actor,
        dto.item_id,
        warehouse.id,
        manager,
        true,
      );
      await this.onOrder(manager, item, stockUnits(dto.expected_quantity));
      const repo = manager.getRepository(InboundPlan);
      const plan = await repo.save(
        repo.create({
          organization_id: this.org(actor),
          warehouse_id: warehouse.id,
          warehouse_name: warehouse.name,
          item_id: item.id,
          sku: item.sku,
          item_name: item.name,
          unit: item.unit_of_measure,
          reference: dto.reference,
          supplier_name: source?.po.supplier_name || dto.supplier_name || '',
          purchase_order_id: source?.po.id || null,
          order_line_id: source?.line.id || null,
          po_number: source?.po.po_number || null,
          expected_quantity: dto.expected_quantity,
          expected_date: dto.expected_date,
          notes: dto.notes || '',
          created_by: actor.id,
        }),
      );
      await this.event(
        manager,
        actor,
        plan,
        'created',
        'Incoming stock committed; recorded on-order balance increased',
        {
          expected_quantity: dto.expected_quantity,
          expected_date: dto.expected_date,
          purchase_order_id: plan.purchase_order_id,
        },
      );
      return plan;
    });
    return this.detail(actor, result.id);
  }
  async detail(actor: Actor, id: string) {
    const plan = await this.plan(actor, id);
    return {
      ...plan,
      remaining_quantity: OPEN_INBOUND_STATUSES.includes(plan.status)
        ? stockQuantity(this.remaining(plan))
        : 0,
      unreceived_quantity: stockQuantity(this.remaining(plan)),
      overdue:
        OPEN_INBOUND_STATUSES.includes(plan.status) &&
        plan.expected_date < new Date().toISOString().slice(0, 10),
    };
  }
  async list(actor: Actor, q: InboundQueryDto) {
    const query = this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where('plan.organization_id = :org', { org: this.org(actor) });
    if (q.status) query.andWhere('plan.status = :status', { status: q.status });
    if (q.warehouse_id)
      query.andWhere('plan.warehouse_id = :warehouse', {
        warehouse: q.warehouse_id,
      });
    if (q.item_id) query.andWhere('plan.item_id = :item', { item: q.item_id });
    if (q.overdue === 'true')
      query.andWhere(
        'plan.status IN (:...open) AND plan.expected_date < :today',
        {
          open: OPEN_INBOUND_STATUSES,
          today: new Date().toISOString().slice(0, 10),
        },
      );
    if (q.q?.trim())
      query.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(plan.reference) LIKE :search')
            .orWhere('LOWER(plan.sku) LIKE :search')
            .orWhere('LOWER(plan.supplier_name) LIKE :search'),
        ),
        { search: `%${q.q.trim().toLowerCase()}%` },
      );
    const [items, total] = await query
      .orderBy('plan.created_at', 'DESC')
      .addOrderBy('plan.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return {
      items: items.map((plan) => ({
        ...plan,
        remaining_quantity: OPEN_INBOUND_STATUSES.includes(plan.status)
          ? stockQuantity(this.remaining(plan))
          : 0,
        unreceived_quantity: stockQuantity(this.remaining(plan)),
        overdue:
          OPEN_INBOUND_STATUSES.includes(plan.status) &&
          plan.expected_date < new Date().toISOString().slice(0, 10),
      })),
      total,
      page: q.page,
      pages: Math.ceil(total / q.limit),
    };
  }
  async summary(actor: Actor) {
    const counts = await this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .select('plan.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('plan.organization_id = :org', { org: this.org(actor) })
      .groupBy('plan.status')
      .getRawMany();
    const overdue = await this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where(
        'plan.organization_id = :org AND plan.status IN (:...open) AND plan.expected_date < :today',
        {
          org: this.org(actor),
          open: OPEN_INBOUND_STATUSES,
          today: new Date().toISOString().slice(0, 10),
        },
      )
      .getCount();
    const rejectedDeliveries = await this.db
      .getRepository(InboundReceipt)
      .createQueryBuilder('receipt')
      .where(
        'receipt.organization_id = :org AND receipt.rejected_quantity > 0',
        { org: this.org(actor) },
      )
      .getCount();
    return {
      statuses: Object.fromEntries(
        counts.map((row) => [row.status, Number(row.count)]),
      ),
      overdue,
      rejected_deliveries: rejectedDeliveries,
      returns: await this.returnSummary(actor),
    };
  }
  async returnSummary(actor: Actor) {
    const counts = await this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .select('ret.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('ret.organization_id = :org', { org: this.org(actor) })
      .groupBy('ret.status')
      .getRawMany();
    const recoveryCounts = await this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .select('ret.recovery_status', 'recovery_status')
      .addSelect('COUNT(*)', 'count')
      .where('ret.organization_id = :org AND ret.status = :completed', {
        org: this.org(actor),
        completed: 'completed',
      })
      .groupBy('ret.recovery_status')
      .getRawMany();
    const statuses: Record<string, number> = {};
    for (const row of counts) statuses[row.status] = Number(row.count);
    const recovery_statuses: Record<string, number> = {};
    for (const row of recoveryCounts)
      recovery_statuses[row.recovery_status] = Number(row.count);
    return {
      statuses,
      recovery_statuses,
      open: (statuses.pending || 0) + (statuses.approved || 0),
      awaiting_recovery:
        (recovery_statuses.awaiting_supplier || 0) +
        (recovery_statuses.acknowledged || 0) +
        (recovery_statuses.in_replacement || 0) +
        (recovery_statuses.disputed || 0),
      total: Object.values(statuses).reduce((sum, value) => sum + value, 0),
    };
  }
  async update(actor: Actor, id: string, dto: UpdateInboundDto) {
    for (const field of [
      'reference',
      'supplier_name',
      'expected_date',
      'expected_quantity',
      'notes',
    ])
      if (dto[field] === null)
        throw new BadRequestException(`${field} cannot be null`);
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, id, manager, true);
      this.version(plan, dto.version);
      this.open(plan);
      const expected = dto.expected_quantity ?? Number(plan.expected_quantity);
      if (stockUnits(expected) < stockUnits(plan.accepted_quantity))
        throw new BadRequestException(
          'Expected quantity cannot be lower than already accepted stock',
        );
      if (plan.order_line_id && !Number.isInteger(expected))
        throw new BadRequestException(
          'Linked PO quantities must be whole units',
        );
      if (plan.purchase_order_id)
        await this.validateAllocation(
          actor,
          plan.purchase_order_id,
          plan.order_line_id,
          stockUnits(expected) - stockUnits(plan.accepted_quantity),
          manager,
          plan.id,
        );
      const delta = stockUnits(expected) - stockUnits(plan.expected_quantity);
      let stockItem: InventoryItem = null;
      if (delta) {
        stockItem = await this.item(
          actor,
          plan.item_id,
          plan.warehouse_id,
          manager,
          true,
        );
      }
      const fields: Partial<InboundPlan> = {};
      for (const field of [
        'reference',
        'supplier_name',
        'expected_date',
        'notes',
      ] as const)
        if (dto[field] !== undefined) fields[field] = dto[field];
      fields.expected_quantity = expected;
      fields.status =
        stockUnits(expected) === stockUnits(plan.accepted_quantity)
          ? 'received'
          : stockUnits(plan.accepted_quantity) > 0
            ? 'partial'
            : 'expected';
      if (fields.status === 'received') fields.completed_at = new Date();
      await this.save(manager, plan, fields);
      if (stockItem) await this.onOrder(manager, stockItem, delta);
      await this.event(
        manager,
        actor,
        plan,
        'updated',
        'Updated incoming plan and adjusted only its outstanding commitment',
        {
          before: {
            expected_quantity: plan.expected_quantity,
            expected_date: plan.expected_date,
          },
          after: fields,
        },
      );
    });
    return this.detail(actor, id);
  }
  async receive(actor: Actor, id: string, dto: ReceiveInboundDto) {
    const accepted = stockUnits(dto.accepted_quantity),
      rejected = stockUnits(dto.rejected_quantity);
    if (
      !Number.isSafeInteger(accepted) ||
      !Number.isSafeInteger(rejected) ||
      accepted < 0 ||
      rejected < 0
    )
      throw new BadRequestException(
        'Receipt quantities must be finite non-negative values',
      );
    if (accepted + rejected <= 0)
      throw new BadRequestException(
        'Record at least one accepted or rejected unit',
      );
    if (rejected && (dto.notes || '').trim().length < 3)
      throw new BadRequestException(
        'Rejected quantities require a quality/rejection note',
      );
    const lotInput = {
      lot_number: dto.lot_number || null,
      batch_number: dto.batch_number || null,
      manufacturing_date: dto.manufacturing_date || null,
      expiry_date: dto.expiry_date || null,
    };
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          plan_id: id,
          accepted,
          rejected,
          delivery_reference: dto.delivery_reference || '',
          notes: dto.notes || '',
          lot: lotInput,
          ...(dto.unit_cost !== undefined ? { unit_cost: dto.unit_cost } : {}),
        }),
      )
      .digest('hex');
    let receipt: InboundReceipt;
    let replayed = false;
    try {
      await this.db.transaction(async (manager) => {
        const plan = await this.plan(actor, id, manager, true);
        const existing = await manager.getRepository(InboundReceipt).findOne({
          where: {
            organization_id: this.org(actor),
            client_request_id: dto.client_request_id,
          },
        });
        if (existing) {
          if (
            existing.plan_id !== plan.id ||
            existing.request_fingerprint !== fingerprint
          )
            throw new ConflictException(
              'Request id was already used for a different receipt',
            );
          receipt = existing;
          replayed = true;
          return;
        }
        this.version(plan, dto.version);
        this.open(plan);
        if (
          !dto.lot_number &&
          (dto.batch_number || dto.manufacturing_date || dto.expiry_date)
        )
          throw new BadRequestException(
            'Lot number is required for batch and expiry details',
          );
        if (dto.lot_number && accepted) {
          const today = new Date().toISOString().slice(0, 10);
          if (dto.manufacturing_date && dto.manufacturing_date > today)
            throw new BadRequestException(
              'Manufacturing date cannot be in the future',
            );
          if (dto.expiry_date && dto.expiry_date < today)
            throw new BadRequestException(
              'Expired stock cannot be accepted. Record a rejection instead.',
            );
          if (
            dto.expiry_date &&
            dto.manufacturing_date &&
            dto.expiry_date < dto.manufacturing_date
          )
            throw new BadRequestException(
              'Expiry cannot precede manufacturing date',
            );
        }
        if (accepted + rejected > this.remaining(plan))
          throw new BadRequestException(
            'Delivered quantities exceed the outstanding incoming quantity',
          );
        if (
          stockUnits(plan.rejected_quantity) + rejected >
          stockUnits(MAX_STOCK_QUANTITY)
        )
          throw new BadRequestException(
            'Cumulative rejected quantity exceeds supported capacity',
          );
        let po: PurchaseOrder = null;
        let line: OrderItem = null;
        if (plan.purchase_order_id) {
          if (
            !Number.isInteger(dto.accepted_quantity) ||
            !Number.isInteger(dto.rejected_quantity)
          )
            throw new BadRequestException('Linked PO lines use whole units');
          po = await this.po(actor, plan.purchase_order_id, manager, true);
          if (!RECEIVABLE_PO.includes(po.status))
            throw new ConflictException(
              'Purchase order is no longer open for receiving',
            );
          line = await manager.getRepository(OrderItem).findOne({
            where: { id: plan.order_line_id, purchase_order_id: po.id },
          });
          if (
            !line ||
            stockUnits(line.received_quantity || 0) + accepted >
              stockUnits(line.quantity)
          )
            throw new ConflictException(
              'Accepted quantity exceeds the purchase-order line balance',
            );
        }
        const item = await this.item(
          actor,
          plan.item_id,
          plan.warehouse_id,
          manager,
          true,
        );
        const resolvedUnitCost =
          dto.unit_cost !== undefined
            ? Number(dto.unit_cost)
            : line?.unit_price != null
              ? Number(line.unit_price)
              : item.unit_cost != null
                ? Number(item.unit_cost)
                : null;
        const nextAverageCost =
          accepted && resolvedUnitCost != null
            ? computeMovingAverageCost(
                Number(item.quantity_on_hand),
                item.average_cost ?? item.unit_cost,
                dto.accepted_quantity,
                resolvedUnitCost,
              )
            : null;
        const totalAccepted = stockUnits(plan.accepted_quantity) + accepted;
        await this.save(manager, plan, {
          accepted_quantity: stockQuantity(totalAccepted),
          rejected_quantity: stockQuantity(
            stockUnits(plan.rejected_quantity) + rejected,
          ),
          status:
            totalAccepted === stockUnits(plan.expected_quantity)
              ? 'received'
              : totalAccepted > 0
                ? 'partial'
                : 'expected',
          completed_at:
            totalAccepted === stockUnits(plan.expected_quantity)
              ? new Date()
              : null,
        });
        await this.onOrder(
          manager,
          item,
          -accepted,
          accepted,
          accepted && resolvedUnitCost != null
            ? {
                unitCost: resolvedUnitCost,
                averageCost: nextAverageCost,
              }
            : undefined,
        );
        let movementId: string = null;
        if (accepted) {
          const movement = await manager.getRepository(InventoryMovement).save({
            item_id: item.id,
            warehouse_id: item.warehouse_id,
            movement_type: 'in',
            quantity: dto.accepted_quantity,
            reference: plan.id,
            reference_type: 'inbound_receipt',
            notes: dto.notes || '',
            performed_by: actor.id,
            status: 'completed',
          });
          movementId = movement.id;
        }
        let lotId: string = null;
        if (dto.lot_number && accepted) {
          // Aggregate stock was incremented above. Do not call createLot(),
          // which would add the accepted quantity to on-hand a second time.
          const lot = await manager.getRepository(InventoryLot).save({
            item_id: item.id,
            lot_number: dto.lot_number,
            batch_number: dto.batch_number || null,
            quantity: dto.accepted_quantity,
            manufacturing_date: dto.manufacturing_date
              ? new Date(dto.manufacturing_date)
              : null,
            expiry_date: dto.expiry_date ? new Date(dto.expiry_date) : null,
          });
          lotId = lot.id;
        }
        const repo = manager.getRepository(InboundReceipt);
        receipt = await repo.save(
          repo.create({
            organization_id: this.org(actor),
            plan_id: plan.id,
            client_request_id: dto.client_request_id,
            request_fingerprint: fingerprint,
            accepted_quantity: dto.accepted_quantity,
            rejected_quantity: dto.rejected_quantity,
            unit_purchase_cost: resolvedUnitCost,
            landed_cost_per_unit: 0,
            effective_unit_cost: resolvedUnitCost,
            delivery_reference: dto.delivery_reference || '',
            notes: dto.notes || '',
            received_by: actor.id,
            receiver_name: this.actorName(actor),
            movement_id: movementId,
            lot_id: lotId,
            lot_details: dto.lot_number
              ? { ...lotInput, lot_number: dto.lot_number }
              : null,
          }),
        );
        if (line) {
          const received =
            Number(line.received_quantity || 0) + dto.accepted_quantity;
          await manager.getRepository(OrderItem).update(line.id, {
            received_quantity: received,
            status:
              received >= Number(line.quantity)
                ? 'received'
                : received > 0
                  ? 'partially_received'
                  : line.status,
          });
          const outstanding = await manager
            .getRepository(OrderItem)
            .createQueryBuilder('line')
            .where(
              'line.purchase_order_id = :po AND COALESCE(line.received_quantity, 0) < line.quantity',
              { po: po.id },
            )
            .getCount();
          if (!outstanding && accepted) {
            await manager.getRepository(PurchaseOrder).update(po.id, {
              status: 'received',
              actual_delivery_date: po.actual_delivery_date || new Date(),
            });
            await manager.getRepository(AuditLog).save({
              organization_id: this.org(actor),
              actor_user_id: actor.id,
              action: 'po.received',
              resource_type: 'purchase_order',
              resource_id: po.id,
              metadata: { inbound_plan_id: plan.id, receipt_id: receipt.id },
            });
          }
        }
        await this.event(
          manager,
          actor,
          plan,
          'received',
          `Accepted ${dto.accepted_quantity}; rejected ${dto.rejected_quantity}. Rejected units remain outstanding for replacement.`,
          {
            receipt_id: receipt.id,
            accepted_quantity: dto.accepted_quantity,
            rejected_quantity: dto.rejected_quantity,
            movement_id: movementId,
            lot_id: lotId,
            unit_purchase_cost: resolvedUnitCost,
          },
        );
        if (
          plan.replacement_for_return_id &&
          totalAccepted === stockUnits(plan.expected_quantity)
        ) {
          const linkedReturn = await manager
            .getRepository(InboundReturn)
            .findOne({
              where: {
                id: plan.replacement_for_return_id,
                organization_id: plan.organization_id,
              },
            });
          if (linkedReturn && linkedReturn.status === 'completed') {
            await manager.getRepository(InboundReturn).update(
              {
                id: linkedReturn.id,
                organization_id: plan.organization_id,
                version: linkedReturn.version,
              },
              {
                recovery_status: 'settled',
                settled_by: actor.id,
                settler_name: this.actorName(actor),
                settled_at: new Date(),
                version: linkedReturn.version + 1,
              },
            );
            await this.resolveReturnRecoveryTask(
              manager,
              plan.organization_id,
              linkedReturn.id,
              'done',
              `Replacement delivery ${plan.reference} received in full.`,
            );
            await this.returnAudit(
              manager,
              actor,
              plan,
              linkedReturn,
              'inbound.return.replacement_settled',
              { replacement_plan_id: plan.id, receipt_id: receipt.id },
            );
          }
        }
      });
    } catch (error) {
      if (
        error?.code === '23505' ||
        String((error as Error)?.message).includes('UQ_inbound_receipt_request')
      )
        throw new ConflictException(
          'Receipt request id already used. Reload before retrying.',
        );
      throw error;
    }
    if (!replayed && receipt) {
      await this.webhooks?.dispatchEvent(
        this.org(actor),
        'inbound.received',
        {
          plan_id: id,
          receipt_id: receipt.id,
          accepted_quantity: receipt.accepted_quantity,
          rejected_quantity: receipt.rejected_quantity,
        },
      );
    }
    return {
      plan: await this.detail(actor, id),
      receipt,
      idempotent_replay: replayed,
    };
  }
  async cancel(actor: Actor, id: string, dto: CancelInboundDto) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, id, manager, true);
      if (plan.status === 'cancelled') return;
      this.version(plan, dto.version);
      this.open(plan);
      // Serialize allocation changes with other plans for the same PO.
      if (plan.purchase_order_id)
        await this.po(actor, plan.purchase_order_id, manager, true);
      const item = await this.item(
        actor,
        plan.item_id,
        plan.warehouse_id,
        manager,
        true,
      );
      await this.save(manager, plan, {
        status: 'cancelled',
        cancellation_reason: dto.reason,
        completed_at: new Date(),
      });
      await this.onOrder(manager, item, -this.remaining(plan));
      await this.event(
        manager,
        actor,
        plan,
        'cancelled',
        'Cancelled remaining incoming stock without reversing accepted receipts',
        {
          reason: dto.reason,
          released_quantity: stockQuantity(this.remaining(plan)),
        },
      );
    });
    return this.detail(actor, id);
  }
  // Pending and approved returns already reserve their units; only cancelled
  // returns release a receipt's returnable balance.
  private async committedReturnsByReceipt(
    organizationId: string,
    planId: string,
    receiptIds?: string[],
  ) {
    const query = this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .select('ret.receipt_id', 'receipt_id')
      .addSelect('SUM(ret.quantity)', 'quantity')
      .where(
        'ret.plan_id = :plan AND ret.organization_id = :org AND ret.status != :cancelled',
        {
          plan: planId,
          org: organizationId,
          cancelled: 'cancelled',
        },
      )
      .groupBy('ret.receipt_id');
    if (receiptIds?.length)
      query.andWhere('ret.receipt_id IN (:...receiptIds)', { receiptIds });
    const rows = await query.getRawMany();
    return new Map(
      rows.map((row) => [String(row.receipt_id), stockUnits(row.quantity)]),
    );
  }
  private decorateReceipt(
    receipt: InboundReceipt,
    committedByReceipt: Map<string, number>,
  ) {
    const committedUnits = committedByReceipt.get(receipt.id) || 0;
    return {
      ...receipt,
      returned_quantity: stockQuantity(committedUnits),
      returnable_quantity: stockQuantity(
        returnableUnits(stockUnits(receipt.accepted_quantity), committedUnits),
      ),
    };
  }
  async receipts(actor: Actor, id: string, page = 1, limit = 25) {
    const plan = await this.plan(actor, id);
    const [items, total] = await this.db
      .getRepository(InboundReceipt)
      .findAndCount({
        where: { plan_id: plan.id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        take: limit,
        skip: (page - 1) * limit,
      });
    const committedByReceipt = await this.committedReturnsByReceipt(
      plan.organization_id,
      plan.id,
    );
    return {
      items: items.map((receipt) =>
        this.decorateReceipt(receipt, committedByReceipt),
      ),
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }
  /** Every receipt on a plan that still has unreserved accepted units. */
  async returnableReceipts(actor: Actor, id: string) {
    const plan = await this.plan(actor, id);
    const items = await this.db.getRepository(InboundReceipt).find({
      where: { plan_id: plan.id, organization_id: this.org(actor) },
      order: { created_at: 'DESC', id: 'DESC' },
    });
    const committedByReceipt = await this.committedReturnsByReceipt(
      plan.organization_id,
      plan.id,
      items.map((receipt) => receipt.id),
    );
    return items
      .map((receipt) => this.decorateReceipt(receipt, committedByReceipt))
      .filter((receipt) => stockUnits(receipt.returnable_quantity) > 0);
  }
  async events(actor: Actor, id: string, page = 1) {
    const plan = await this.plan(actor, id);
    const [items, total] = await this.db
      .getRepository(InboundEvent)
      .findAndCount({
        where: { plan_id: plan.id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        take: 30,
        skip: (page - 1) * 30,
      });
    return { items, total, page, pages: Math.ceil(total / 30) };
  }
  async qualityTask(actor: Actor, id: string) {
    const plan = await this.plan(actor, id);
    if (Number(plan.rejected_quantity) <= 0)
      throw new BadRequestException(
        'No rejected deliveries recorded for this plan',
      );
    return this.operations.create(
      actor as any,
      {
        title: `Investigate rejected incoming stock: ${plan.sku}`.slice(0, 200),
        description: `${plan.reference}: ${plan.rejected_quantity} ${plan.unit || 'units'} rejected across recorded deliveries from ${plan.supplier_name || 'the supplier'}. Review receipt notes and agree a replacement or cancellation. Accepted stock is unchanged by this task.`,
        priority: 'high',
        resource_type: 'inbound_plan',
        resource_id: plan.id,
      },
      `inbound_quality:${plan.id}`,
    );
  }
  async returns(actor: Actor, planId: string, page = 1) {
    const plan = await this.plan(actor, planId);
    const [items, total] = await this.db
      .getRepository(InboundReturn)
      .findAndCount({
        where: { plan_id: plan.id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        take: 25,
        skip: (page - 1) * 25,
      });
    return { items, total, page, pages: Math.ceil(total / 25) };
  }
  async allReturns(actor: Actor, q: InboundReturnQueryDto) {
    const query = this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .where('ret.organization_id = :org', { org: this.org(actor) });
    if (q.status) query.andWhere('ret.status = :status', { status: q.status });
    if (q.disposition)
      query.andWhere('ret.disposition = :disposition', {
        disposition: q.disposition,
      });
    if (q.recovery_status)
      query.andWhere('ret.recovery_status = :recoveryStatus', {
        recovery_status: q.recovery_status,
      });
    if (q.q?.trim())
      query.andWhere(
        new Brackets((builder) =>
          builder
            .where('LOWER(ret.reference) LIKE :search')
            .orWhere('LOWER(ret.sku) LIKE :search')
            .orWhere('LOWER(ret.item_name) LIKE :search')
            .orWhere('LOWER(ret.requester_name) LIKE :search'),
        ),
        { search: `%${q.q.trim().toLowerCase()}%` },
      );
    const [items, total] = await query
      .orderBy('ret.created_at', 'DESC')
      .addOrderBy('ret.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return { items, total, page: q.page, pages: Math.ceil(total / q.limit) };
  }
  async createReturn(
    actor: Actor,
    planId: string,
    dto: CreateInboundReturnDto,
  ) {
    const units = stockUnits(dto.quantity);
    if (!Number.isSafeInteger(units) || units <= 0)
      throw new BadRequestException(
        'Return quantity must be a positive supported value',
      );
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          plan_id: planId,
          receipt_id: dto.receipt_id,
          units,
          reason: dto.reason,
          disposition: dto.disposition,
          notes: dto.notes,
        }),
      )
      .digest('hex');
    let created: InboundReturn;
    let replayed = false;
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const existing = await manager.getRepository(InboundReturn).findOne({
        where: {
          organization_id: this.org(actor),
          client_request_id: dto.client_request_id,
        },
      });
      if (existing) {
        if (
          existing.plan_id !== plan.id ||
          existing.request_fingerprint !== fingerprint
        )
          throw new ConflictException(
            'Request id was already used for a different supplier return',
          );
        created = existing;
        replayed = true;
        return;
      }
      const receipt = await this.receiptRow(
        plan,
        dto.receipt_id,
        manager,
        true,
      );
      const committed = await this.committedReturnUnits(
        manager,
        plan.organization_id,
        receipt.id,
      );
      const available = returnableUnits(
        stockUnits(receipt.accepted_quantity),
        committed,
      );
      if (units > available)
        throw new ConflictException(
          `This receipt has only ${stockQuantity(available)} ${plan.unit || 'units'} available to return`,
        );
      if (receipt.lot_id) {
        const lot = await manager
          .getRepository(InventoryLot)
          .findOne({ where: { id: receipt.lot_id, item_id: plan.item_id } });
        if (!lot)
          throw new ConflictException(
            'The receipt lot no longer exists for this inventory item',
          );
      }
      const repo = manager.getRepository(InboundReturn);
      created = await repo.save(
        repo.create({
          organization_id: plan.organization_id,
          plan_id: plan.id,
          receipt_id: receipt.id,
          purchase_order_id: plan.purchase_order_id,
          order_line_id: plan.order_line_id,
          item_id: plan.item_id,
          warehouse_id: plan.warehouse_id,
          lot_id: receipt.lot_id,
          sku: plan.sku,
          item_name: plan.item_name,
          unit: plan.unit,
          reference: this.returnReference(plan),
          quantity: dto.quantity,
          reason: dto.reason,
          disposition: dto.disposition,
          notes: dto.notes,
          requested_by: actor.id,
          requester_name: this.actorName(actor),
          client_request_id: dto.client_request_id,
          request_fingerprint: fingerprint,
        }),
      );
      await this.event(
        manager,
        actor,
        plan,
        'return_requested',
        `Return requested for ${dto.quantity} ${plan.unit || 'units'} (${dto.reason}); stock has not moved yet`,
        {
          return_id: created.id,
          receipt_id: receipt.id,
          reason: dto.reason,
          disposition: dto.disposition,
        },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        created,
        'inbound.return.requested',
      );
    });
    const returnDetail = await this.returnRow(actor, planId, created.id);
    if (!replayed) {
      void this.webhooks?.dispatchEvent(this.org(actor), 'return.requested', {
        plan_id: planId,
        return_id: returnDetail.id,
        reference: returnDetail.reference,
        sku: returnDetail.sku,
        quantity: returnDetail.quantity,
        disposition: returnDetail.disposition,
      });
    }
    return {
      return: returnDetail,
      idempotent_replay: replayed,
    };
  }
  async approveReturn(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: ApproveInboundReturnDto,
  ) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      this.returnTransition(row, 'approved');
      if (row.requested_by === actor.id)
        throw new ForbiddenException(
          'A different workspace member must approve this supplier return',
        );
      await this.saveReturn(manager, row, {
        status: 'approved',
        approved_by: actor.id,
        approver_name: this.actorName(actor),
        approved_at: new Date(),
        resolution_notes: dto.notes || row.resolution_notes || '',
      });
      await this.event(
        manager,
        actor,
        plan,
        'return_approved',
        `Return approved for ${row.quantity} ${row.unit || 'units'} (${row.disposition}); stock still unchanged`,
        { return_id: row.id },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.approved',
      );
    });
    const approvedReturn = await this.returnRow(actor, planId, returnId);
    await this.webhooks?.dispatchEvent(this.org(actor), 'return.approved', {
      plan_id: planId,
      return_id: approvedReturn.id,
      reference: approvedReturn.reference,
      sku: approvedReturn.sku,
      quantity: approvedReturn.quantity,
    });
    return approvedReturn;
  }
  async completeReturn(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: CompleteInboundReturnDto,
  ) {
    const completed = await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      this.returnTransition(row, 'completed');
      await this.receiptRow(plan, row.receipt_id, manager, true);
      const item = await this.item(
        actor,
        row.item_id,
        row.warehouse_id,
        manager,
        true,
      );
      const units = stockUnits(row.quantity);
      const onHand = stockUnits(item.quantity_on_hand);
      const reserved = stockUnits(item.quantity_reserved);
      if (units > onHand)
        throw new ConflictException(
          'Return quantity exceeds on-hand stock. Reconcile inventory before completing this return.',
        );
      if (units > onHand - reserved)
        throw new ConflictException(
          'This return would consume reserved stock. Release the reservation or reduce the return quantity.',
        );
      const onHandAfter = onHand - units;
      const availableAfter = onHandAfter - reserved;
      if (row.lot_id) {
        const lot = await manager
          .getRepository(InventoryLot)
          .findOne({ where: { id: row.lot_id, item_id: item.id } });
        if (!lot)
          throw new ConflictException(
            'The linked lot no longer exists for this inventory item',
          );
        const lotUnits = stockUnits(lot.quantity);
        if (lotUnits < units)
          throw new ConflictException(
            'Return quantity exceeds the linked lot balance',
          );
        await manager
          .getRepository(InventoryLot)
          .update(lot.id, { quantity: stockQuantity(lotUnits - units) });
      }
      const result = await manager.getRepository(InventoryItem).update(
        { id: item.id, warehouse_id: item.warehouse_id, version: item.version },
        {
          quantity_on_hand: stockQuantity(onHandAfter),
          quantity_available: stockQuantity(availableAfter),
          status:
            onHandAfter <= 0
              ? 'out_of_stock'
              : availableAfter <= stockUnits(item.reorder_point)
                ? 'low_stock'
                : 'in_stock',
        },
      );
      if (result.affected !== 1)
        throw new ConflictException(
          'Inventory changed concurrently. Retry with a refreshed return.',
        );
      const movement = await manager.getRepository(InventoryMovement).save({
        item_id: item.id,
        warehouse_id: item.warehouse_id,
        movement_type: 'out',
        quantity: row.quantity,
        reference: row.id,
        reference_type: 'supplier_return',
        notes:
          `Supplier return (${row.reason}/${row.disposition}): ${row.notes}`.slice(
            0,
            2000,
          ),
        performed_by: actor.id,
        status: 'completed',
      });
      await this.saveReturn(manager, row, {
        status: 'completed',
        recovery_status:
          row.disposition === 'scrap' ? 'not_required' : 'awaiting_supplier',
        completed_by: actor.id,
        completer_name: this.actorName(actor),
        completed_at: new Date(),
        movement_id: movement.id,
        resolution_notes: dto.notes
          ? [row.resolution_notes, dto.notes]
              .filter(Boolean)
              .join('\n')
              .slice(0, 2000)
          : row.resolution_notes || '',
      });
      await this.event(
        manager,
        actor,
        plan,
        'return_completed',
        `Returned ${row.quantity} ${row.unit || 'units'} to the supplier (${row.disposition}); stock reduced by ${row.quantity}`,
        {
          return_id: row.id,
          movement_id: movement.id,
          lot_id: row.lot_id,
        },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.completed',
        { movement_id: movement.id },
      );
      return { row, plan };
    });
    if (completed.row.disposition !== 'scrap') {
      const recovery =
        completed.row.disposition === 'replacement'
          ? 'replacement'
          : 'credit note';
      try {
        await this.operations.create(
          actor as any,
          {
            title: `Recover supplier ${recovery}: ${completed.row.sku}`.slice(
              0,
              200,
            ),
            description: `${completed.row.reference}: ${completed.row.quantity} ${completed.row.unit || 'units'} returned from ${completed.plan.supplier_name || 'the supplier'} (${completed.row.reason}). Confirm the supplier ${recovery} against receipt ${completed.row.receipt_id}.`,
            priority: 'high',
            resource_type: 'inbound_plan',
            resource_id: completed.plan.id,
          },
          `inbound_return:${completed.row.id}`,
        );
      } catch (error) {
        this.logger.warn(
          `Supplier recovery task failed for return ${completed.row.id}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
    await this.webhooks?.dispatchEvent(this.org(actor), 'return.completed', {
      plan_id: planId,
      return_id: completed.row.id,
      reference: completed.row.reference,
      sku: completed.row.sku,
      quantity: completed.row.quantity,
      disposition: completed.row.disposition,
    });
    return this.returnRow(actor, planId, returnId);
  }
  async cancelReturn(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: CancelInboundReturnDto,
  ) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      this.returnTransition(row, 'cancelled');
      await this.saveReturn(manager, row, {
        status: 'cancelled',
        cancelled_by: actor.id,
        canceller_name: this.actorName(actor),
        cancelled_at: new Date(),
        resolution_notes: dto.reason,
      });
      await this.event(
        manager,
        actor,
        plan,
        'return_cancelled',
        `Return cancelled; ${row.quantity} ${row.unit || 'units'} released back to returnable stock`,
        { return_id: row.id, reason: dto.reason },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.cancelled',
        { reason: dto.reason },
      );
    });
    return this.returnRow(actor, planId, returnId);
  }

  private async resolveReturnRecoveryTask(
    manager: EntityManager,
    organizationId: string,
    returnId: string,
    status: 'done' | 'critical',
    note: string,
  ) {
    const task = await manager.getRepository(OperationTask).findOne({
      where: {
        organization_id: organizationId,
        source_key: `inbound_return:${returnId}`,
      },
    });
    if (!task) return;
    if (status === 'done' && task.status !== 'done' && task.status !== 'cancelled') {
      await manager.getRepository(OperationTask).update(task.id, {
        status: 'done',
        completed_at: new Date(),
        description: `${task.description}\n${note}`.slice(0, 4000),
      });
    } else if (status === 'critical' && task.status !== 'done' && task.status !== 'cancelled') {
      await manager.getRepository(OperationTask).update(task.id, {
        priority: 'critical',
        description: `${task.description}\nDisputed: ${note}`.slice(0, 4000),
      });
    }
  }

  async acknowledgeReturnSupplier(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: AcknowledgeSupplierReturnDto,
  ) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      if (
        !canAcknowledgeReturnRecovery(
          row.status,
          row.disposition,
          row.recovery_status,
        )
      ) {
        throw new ConflictException(
          'Supplier acknowledgement applies only to completed replacement or credit returns awaiting recovery',
        );
      }
      await this.saveReturn(manager, row, {
        recovery_status: 'acknowledged',
        supplier_rma_number: dto.supplier_rma_number,
        supplier_acknowledged_at: new Date(),
        supplier_reference_notes: dto.notes || row.supplier_reference_notes || '',
      });
      await this.event(
        manager,
        actor,
        plan,
        'return_supplier_acknowledged',
        `Supplier acknowledged return ${row.reference} with RMA ${dto.supplier_rma_number}`,
        {
          return_id: row.id,
          supplier_rma_number: dto.supplier_rma_number,
        },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.supplier_acknowledged',
        { supplier_rma_number: dto.supplier_rma_number },
      );
    });
    return this.returnRow(actor, planId, returnId);
  }

  async createReplacementPlanForReturn(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: CreateReturnReplacementPlanDto,
  ) {
    let createdPlanId = '';
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      if (
        !canCreateReplacementPlan(
          row.status,
          row.disposition,
          row.recovery_status,
          row.replacement_plan_id,
        )
      ) {
        throw new ConflictException(
          'Replacement plan can only be created once for a completed replacement return',
        );
      }
      const warehouse = await this.warehouse(actor, row.warehouse_id, manager);
      const item = await this.item(
        actor,
        row.item_id,
        row.warehouse_id,
        manager,
        true,
      );
      const replacementRepo = manager.getRepository(InboundPlan);
      const replacementPlan = await replacementRepo.save(
        replacementRepo.create({
          organization_id: plan.organization_id,
          warehouse_id: warehouse.id,
          warehouse_name: warehouse.name,
          item_id: item.id,
          sku: item.sku,
          item_name: item.name,
          unit: item.unit_of_measure || plan.unit || null,
          reference: `RMA Replacement: ${row.reference}`.slice(0, 200),
          supplier_name: plan.supplier_name || '',
          purchase_order_id: null,
          order_line_id: null,
          replacement_for_return_id: row.id,
          po_number: plan.po_number || null,
          expected_quantity: Number(row.quantity),
          expected_date: dto.expected_date,
          notes:
            dto.notes ||
            `Replacement expected for return ${row.reference}${row.supplier_rma_number ? ` (RMA ${row.supplier_rma_number})` : ''}`,
          created_by: actor.id,
        }),
      );
      createdPlanId = replacementPlan.id;
      await this.onOrder(manager, item, stockUnits(row.quantity));
      await this.saveReturn(manager, row, {
        recovery_status: 'in_replacement',
        replacement_plan_id: replacementPlan.id,
        supplier_reference_notes: dto.notes
          ? [row.supplier_reference_notes, dto.notes]
              .filter(Boolean)
              .join('\n')
              .slice(0, 2000)
          : row.supplier_reference_notes || '',
      });
      await this.event(
        manager,
        actor,
        plan,
        'return_replacement_planned',
        `Scheduled replacement inbound plan (${replacementPlan.reference}) for ${row.quantity} ${row.unit || 'units'}`,
        {
          return_id: row.id,
          replacement_plan_id: replacementPlan.id,
        },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.replacement_planned',
        { replacement_plan_id: replacementPlan.id },
      );
    });
    return {
      return: await this.returnRow(actor, planId, returnId),
      replacement_plan: await this.detail(actor, createdPlanId),
    };
  }

  async reconcileReturnCredit(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: ReconcileReturnCreditDto,
  ) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      if (
        !canReconcileReturnCredit(
          row.status,
          row.disposition,
          row.recovery_status,
          row.credit_note_invoice_id,
        )
      ) {
        throw new ConflictException(
          'Credit reconciliation applies only once to a completed credit return',
        );
      }
      const invoiceRepo = manager.getRepository(Invoice);
      const receipt = await this.receiptRow(plan, row.receipt_id, manager, false);
      let creditInvoice: Invoice | null = null;
      let creditAmount = dto.credit_amount != null ? Number(dto.credit_amount) : 0;
      let creditCurrency = dto.currency || 'INR';

      if (dto.credit_note_invoice_id) {
        creditInvoice = await invoiceRepo.findOne({
          where: {
            id: dto.credit_note_invoice_id,
            organization_id: plan.organization_id,
          },
        });
        if (!creditInvoice || creditInvoice.type !== 'credit_note') {
          throw new NotFoundException(
            'Credit note invoice not found in this workspace',
          );
        }
        if (creditAmount <= 0) {
          creditAmount = Math.abs(Number(creditInvoice.total_amount || 0));
        }
        creditCurrency = creditInvoice.currency || creditCurrency;
      } else {
        if (creditAmount <= 0) {
          const unitCost =
            receipt.unit_purchase_cost != null
              ? Number(receipt.unit_purchase_cost)
              : 0;
          if (unitCost > 0) {
            creditAmount = Number((unitCost * Number(row.quantity)).toFixed(2));
          }
        }
        if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
          throw new BadRequestException(
            'Specify a positive credit amount when creating a supplier credit note',
          );
        }
        let originalInvoice: Invoice | null = null;
        if (plan.purchase_order_id) {
          const poInvoices = await invoiceRepo.find({
            where: {
              organization_id: plan.organization_id,
              po_id: plan.purchase_order_id,
            },
            order: { created_at: 'DESC' },
          });
          originalInvoice =
            poInvoices.find(
              (inv) =>
                inv.type === 'standard' &&
                !['cancelled', 'draft'].includes(inv.status),
            ) ||
            poInvoices.find((inv) => inv.type === 'standard') ||
            null;
          if (originalInvoice?.currency) {
            creditCurrency = originalInvoice.currency;
          }
        }
        const invoiceNumber = `CN-RET-${row.id.slice(0, 8).toUpperCase()}-${Date.now().toString().slice(-5)}`;
        const draftCreditInvoice = invoiceRepo.create({
          organization_id: plan.organization_id,
          po_id: plan.purchase_order_id || null,
          invoice_number: invoiceNumber,
          type: 'credit_note',
          original_invoice_id: originalInvoice?.id || null,
          supplier_name:
            plan.supplier_name || originalInvoice?.supplier_name || null,
          subtotal: -Math.abs(creditAmount),
          tax_amount: 0,
          shipping_amount: 0,
          discount_amount: 0,
          total_amount: -Math.abs(creditAmount),
          amount_paid: 0,
          amount_remaining: -Math.abs(creditAmount),
          currency: creditCurrency,
          status: 'issued',
          invoice_date: new Date().toISOString().slice(0, 10),
          due_date: new Date().toISOString().slice(0, 10),
          reason:
            dto.reason ||
            `Supplier return credit (${row.reference}: ${row.quantity} ${row.unit || 'units'})`,
          notes: dto.notes || row.notes,
          line_items: [
            {
              order_item_id: row.order_line_id || undefined,
              sku: row.sku,
              description: `Return credit: ${row.item_name} (${row.reference})`,
              quantity: -Number(row.quantity),
              unit_price: Number(
                (
                  creditAmount / Math.max(Number(row.quantity), 0.0001)
                ).toFixed(4),
              ),
              total: -Math.abs(creditAmount),
            },
          ],
        } as any) as unknown as Invoice;
        creditInvoice = await invoiceRepo.save(draftCreditInvoice);
        if (originalInvoice && !['cancelled'].includes(originalInvoice.status)) {
          const nextPaid =
            (Number(originalInvoice.amount_paid) || 0) + creditAmount;
          const nextRemaining = Math.max(
            0,
            (Number(originalInvoice.total_amount) || 0) - nextPaid,
          );
          await invoiceRepo.update(originalInvoice.id, {
            amount_paid: nextPaid,
            amount_remaining: nextRemaining,
            status: nextRemaining <= 0 ? 'paid' : 'partial',
            paid_at:
              nextRemaining <= 0
                ? originalInvoice.paid_at || new Date()
                : originalInvoice.paid_at,
          });
        }
      }

      await this.saveReturn(manager, row, {
        recovery_status: 'credited',
        credit_note_invoice_id: creditInvoice.id,
        credit_amount: creditAmount,
        credit_currency: creditCurrency,
        settled_by: actor.id,
        settler_name: this.actorName(actor),
        settled_at: new Date(),
        supplier_reference_notes: dto.notes
          ? [row.supplier_reference_notes, dto.notes]
              .filter(Boolean)
              .join('\n')
              .slice(0, 2000)
          : row.supplier_reference_notes || '',
      });
      await this.resolveReturnRecoveryTask(
        manager,
        plan.organization_id,
        row.id,
        'done',
        `Reconciled with supplier credit note ${creditInvoice.invoice_number} (${creditCurrency} ${creditAmount.toFixed(2)}).`,
      );
      await this.event(
        manager,
        actor,
        plan,
        'return_credit_reconciled',
        `Reconciled return ${row.reference} with credit note ${creditInvoice.invoice_number} (${creditCurrency} ${creditAmount.toFixed(2)})`,
        {
          return_id: row.id,
          credit_note_invoice_id: creditInvoice.id,
          credit_amount: creditAmount,
          credit_currency: creditCurrency,
        },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.credit_reconciled',
        {
          credit_note_invoice_id: creditInvoice.id,
          credit_amount: creditAmount,
        },
      );
    });
    const updatedReturn = await this.returnRow(actor, planId, returnId);
    void this.webhooks?.dispatchEvent(
      this.org(actor),
      'return.credit_reconciled',
      {
        plan_id: planId,
        return_id: updatedReturn.id,
        reference: updatedReturn.reference,
        credit_amount: updatedReturn.credit_amount,
        credit_currency: updatedReturn.credit_currency,
        credit_note_invoice_id: updatedReturn.credit_note_invoice_id,
      },
    );
    return updatedReturn;
  }

  async disputeReturnRecovery(
    actor: Actor,
    planId: string,
    returnId: string,
    dto: DisputeSupplierReturnDto,
  ) {
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const row = await this.returnRow(actor, planId, returnId, manager, true);
      this.returnVersion(row, dto.version);
      if (
        row.status !== 'completed' ||
        row.disposition === 'scrap' ||
        ['credited', 'settled'].includes(row.recovery_status)
      ) {
        throw new ConflictException(
          'Only open completed supplier recovery claims can be disputed',
        );
      }
      await this.saveReturn(manager, row, {
        recovery_status: 'disputed',
        supplier_reference_notes: [row.supplier_reference_notes, `Dispute: ${dto.reason}`]
          .filter(Boolean)
          .join('\n')
          .slice(0, 2000),
      });
      await this.resolveReturnRecoveryTask(
        manager,
        plan.organization_id,
        row.id,
        'critical',
        dto.reason,
      );
      await this.event(
        manager,
        actor,
        plan,
        'return_disputed',
        `Marked supplier recovery for ${row.reference} as disputed: ${dto.reason}`,
        { return_id: row.id, reason: dto.reason },
      );
      await this.returnAudit(
        manager,
        actor,
        plan,
        row,
        'inbound.return.disputed',
        { reason: dto.reason },
      );
    });
    return this.returnRow(actor, planId, returnId);
  }

  async landedCosts(actor: Actor, planId: string) {
    const plan = await this.plan(actor, planId);
    const items = await this.db.getRepository(InboundLandedCost).find({
      where: { organization_id: plan.organization_id, plan_id: plan.id },
      order: { created_at: 'DESC', id: 'DESC' },
    });
    const totalAmount = Number(
      items.reduce((sum, entry) => sum + Number(entry.amount || 0), 0).toFixed(2),
    );
    return { items, total_amount: totalAmount };
  }

  async addLandedCost(
    actor: Actor,
    planId: string,
    dto: CreateLandedCostDto,
  ) {
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          plan_id: planId,
          receipt_id: dto.receipt_id,
          cost_type: dto.cost_type,
          description: dto.description,
          amount: Number(dto.amount),
          currency: dto.currency || 'INR',
          invoice_id: dto.invoice_id || null,
        }),
      )
      .digest('hex');

    let entry: InboundLandedCost;
    let replayed = false;
    await this.db.transaction(async (manager) => {
      const plan = await this.plan(actor, planId, manager, true);
      const repo = manager.getRepository(InboundLandedCost);
      const existing = await repo.findOne({
        where: {
          organization_id: plan.organization_id,
          client_request_id: dto.client_request_id,
        },
      });
      if (existing) {
        if (
          existing.plan_id !== plan.id ||
          existing.request_fingerprint !== fingerprint
        ) {
          throw new ConflictException(
            'Request id was already used for a different landed cost charge',
          );
        }
        entry = existing;
        replayed = true;
        return;
      }

      const receipt = await this.receiptRow(plan, dto.receipt_id, manager, true);
      const acceptedQty = Number(receipt.accepted_quantity || 0);
      if (acceptedQty <= 0) {
        throw new BadRequestException(
          'Landed cost can only be allocated to receipts with accepted stock',
        );
      }
      if (dto.invoice_id) {
        const inv = await manager.getRepository(Invoice).findOne({
          where: { id: dto.invoice_id, organization_id: plan.organization_id },
        });
        if (!inv) {
          throw new NotFoundException('Linked invoice not found');
        }
      }

      const unitDelta = allocateLandedCostPerUnit(dto.amount, acceptedQty);
      const prevLanded = Number(receipt.landed_cost_per_unit || 0);
      const nextLanded = Number((prevLanded + unitDelta).toFixed(4));
      const baseCost =
        receipt.unit_purchase_cost != null
          ? Number(receipt.unit_purchase_cost)
          : 0;
      const nextEffective = Number((baseCost + nextLanded).toFixed(4));

      await manager.getRepository(InboundReceipt).update(receipt.id, {
        landed_cost_per_unit: nextLanded,
        effective_unit_cost: nextEffective,
      });

      const item = await this.item(
        actor,
        plan.item_id,
        plan.warehouse_id,
        manager,
        true,
      );
      const onHand = Math.max(Number(item.quantity_on_hand || 0), acceptedQty);
      const currentAvg = Number(item.average_cost ?? item.unit_cost ?? baseCost);
      const avgDelta = (Number(dto.amount) || 0) / Math.max(onHand, 0.0001);
      const nextAvg = Number((currentAvg + avgDelta).toFixed(2));
      await manager.getRepository(InventoryItem).update(
        { id: item.id, warehouse_id: item.warehouse_id, version: item.version },
        {
          average_cost: nextAvg,
          version: item.version + 1,
          ...(item.unit_cost == null && baseCost > 0
            ? { unit_cost: Number(baseCost.toFixed(2)) }
            : {}),
        },
      );

      entry = await repo.save(
        repo.create({
          organization_id: plan.organization_id,
          plan_id: plan.id,
          receipt_id: receipt.id,
          purchase_order_id: plan.purchase_order_id || null,
          invoice_id: dto.invoice_id || null,
          cost_type: dto.cost_type,
          description: dto.description,
          amount: Number(dto.amount),
          currency: dto.currency || 'INR',
          allocated_unit_cost: unitDelta,
          applied_to_inventory: true,
          created_by: actor.id,
          creator_name: this.actorName(actor),
          client_request_id: dto.client_request_id,
          request_fingerprint: fingerprint,
        }),
      );

      await this.event(
        manager,
        actor,
        plan,
        'landed_cost_allocated',
        `Allocated ${dto.cost_type.replace('_', ' ')} (${entry.currency} ${Number(dto.amount).toFixed(2)}) onto receipt (${unitDelta}/unit)`,
        {
          landed_cost_id: entry.id,
          receipt_id: receipt.id,
          allocated_unit_cost: unitDelta,
          new_average_cost: nextAvg,
        },
      );
      await manager.getRepository(AuditLog).save({
        organization_id: plan.organization_id,
        actor_user_id: actor.id,
        action: 'inbound.landed_cost.allocated',
        resource_type: 'inbound_plan',
        resource_id: plan.id,
        metadata: {
          landed_cost_id: entry.id,
          receipt_id: receipt.id,
          cost_type: dto.cost_type,
          amount: dto.amount,
          allocated_unit_cost: unitDelta,
        },
      });
    });
    if (!replayed && entry) {
      await this.webhooks?.dispatchEvent(
        this.org(actor),
        'inbound.landed_cost_allocated',
        {
          plan_id: planId,
          landed_cost_id: entry.id,
          receipt_id: entry.receipt_id,
          cost_type: entry.cost_type,
          amount: entry.amount,
          currency: entry.currency,
        },
      );
    }
    return { landed_cost: entry!, idempotent_replay: replayed };
  }

  async availableCreditNotes(actor: Actor) {
    const orgId = this.org(actor);
    const notes = await this.db.getRepository(Invoice).find({
      where: { organization_id: orgId, type: 'credit_note' },
      order: { created_at: 'DESC' },
      take: 100,
    });
    return notes
      .filter((inv) => inv.status !== 'cancelled')
      .map((inv) => ({
        id: inv.id,
        invoice_number: inv.invoice_number,
        po_id: inv.po_id,
        supplier_name: inv.supplier_name,
        total_amount: Math.abs(Number(inv.total_amount || 0)),
        currency: inv.currency || 'INR',
        invoice_date: inv.invoice_date,
        status: inv.status,
      }));
  }

  async landedCostSummary(actor: Actor) {
    const orgId = this.org(actor);
    const rows = await this.db
      .getRepository(InboundLandedCost)
      .createQueryBuilder('lc')
      .select('lc.cost_type', 'cost_type')
      .addSelect('lc.currency', 'currency')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(lc.amount), 0)', 'total_amount')
      .where('lc.organization_id = :org', { org: orgId })
      .groupBy('lc.cost_type')
      .addGroupBy('lc.currency')
      .getRawMany();
    const by_type: Record<string, number> = {};
    const by_currency: Record<string, number> = {};
    let total_entries = 0;
    let total_amount = 0;
    for (const row of rows) {
      const count = Number(row.count || 0);
      const amt = Number(row.total_amount || 0);
      total_entries += count;
      total_amount += amt;
      by_type[row.cost_type] = Number(
        ((by_type[row.cost_type] || 0) + amt).toFixed(2),
      );
      by_currency[row.currency || 'INR'] = Number(
        ((by_currency[row.currency || 'INR'] || 0) + amt).toFixed(2),
      );
    }
    return {
      total_entries,
      total_amount: Number(total_amount.toFixed(2)),
      by_type,
      by_currency,
    };
  }

  async allLandedCosts(actor: Actor, q: LandedCostQueryDto) {
    const orgId = this.org(actor);
    const query = this.db
      .getRepository(InboundLandedCost)
      .createQueryBuilder('lc')
      .where('lc.organization_id = :org', { org: orgId });
    if (q.cost_type) {
      query.andWhere('lc.cost_type = :costType', { costType: q.cost_type });
    }
    if (q.q?.trim()) {
      query.andWhere(
        new Brackets((builder) =>
          builder
            .where('LOWER(lc.description) LIKE :search')
            .orWhere('LOWER(lc.creator_name) LIKE :search'),
        ),
        { search: `%${q.q.trim().toLowerCase()}%` },
      );
    }
    const [items, total] = await query
      .orderBy('lc.created_at', 'DESC')
      .addOrderBy('lc.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    const planIds = Array.from(new Set(items.map((item) => item.plan_id)));
    const plans = planIds.length
      ? await this.db.getRepository(InboundPlan).find({
          where: { id: In(planIds), organization_id: orgId },
          select: ['id', 'reference', 'sku', 'item_name', 'supplier_name', 'po_number'],
        })
      : [];
    const planById = new Map(plans.map((p) => [p.id, p]));
    return {
      items: items.map((entry) => {
        const plan = planById.get(entry.plan_id);
        return {
          ...entry,
          plan_reference: plan?.reference || null,
          sku: plan?.sku || null,
          item_name: plan?.item_name || null,
          supplier_name: plan?.supplier_name || null,
          po_number: plan?.po_number || null,
        };
      }),
      total,
      page: q.page,
      pages: Math.ceil(total / q.limit),
    };
  }
}
