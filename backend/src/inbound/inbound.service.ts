import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { createHash, randomBytes } from 'crypto';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from './entities/inbound.entity';
import { InboundReturn } from './entities/supplier-return.entity';
import type { InboundReturnStatus } from './entities/supplier-return.entity';
import {
  ApproveInboundReturnDto,
  CancelInboundDto,
  CancelInboundReturnDto,
  CompleteInboundReturnDto,
  CreateInboundDto,
  CreateInboundReturnDto,
  InboundQueryDto,
  InboundReturnQueryDto,
  ItemQueryDto,
  ReceiveInboundDto,
  SourceQueryDto,
  UpdateInboundDto,
} from './dto';
import { canTransitionReturn, returnableUnits } from './supplier-return.util';
import {
  InventoryItem,
  InventoryLot,
  InventoryMovement,
  Warehouse,
} from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { OperationsService } from '../operations/operations.service';
import {
  MAX_STOCK_QUANTITY,
  stockQuantity,
  stockUnits,
} from '../utils/quantity.util';

interface Actor {
  id: string;
  organization_id: string;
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
  ) {}
  private org(actor: Actor) {
    if (!actor.organization_id)
      throw new BadRequestException('Workspace required');
    return actor.organization_id;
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
  ) {
    if (!deltaUnits && !acceptedUnits) return;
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
    const statuses: Record<string, number> = {};
    for (const row of counts) statuses[row.status] = Number(row.count);
    return {
      statuses,
      open: (statuses.pending || 0) + (statuses.approved || 0),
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
        await this.onOrder(manager, item, -accepted, accepted);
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
          },
        );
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
  async receipts(actor: Actor, id: string, page = 1) {
    const plan = await this.plan(actor, id);
    const [items, total] = await this.db
      .getRepository(InboundReceipt)
      .findAndCount({
        where: { plan_id: plan.id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        take: 25,
        skip: (page - 1) * 25,
      });
    // Pending and approved returns already reserve their units; only cancelled
    // returns release a receipt's returnable balance.
    const committed = await this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .select('ret.receipt_id', 'receipt_id')
      .addSelect('SUM(ret.quantity)', 'quantity')
      .where(
        'ret.plan_id = :plan AND ret.organization_id = :org AND ret.status != :cancelled',
        {
          plan: plan.id,
          org: this.org(actor),
          cancelled: 'cancelled',
        },
      )
      .groupBy('ret.receipt_id')
      .getRawMany();
    const committedByReceipt = new Map(
      committed.map((row) => [
        String(row.receipt_id),
        stockUnits(row.quantity),
      ]),
    );
    return {
      items: items.map((receipt) => {
        const committedUnits = committedByReceipt.get(receipt.id) || 0;
        return {
          ...receipt,
          returned_quantity: stockQuantity(committedUnits),
          returnable_quantity: stockQuantity(
            returnableUnits(
              stockUnits(receipt.accepted_quantity),
              committedUnits,
            ),
          ),
        };
      }),
      total,
      page,
      pages: Math.ceil(total / 25),
    };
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
      actor,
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
      if (plan.order_line_id && !Number.isInteger(dto.quantity))
        throw new BadRequestException(
          'Linked PO receipts use whole units. Quantity conversion is not automatic.',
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
    return {
      return: await this.returnRow(actor, planId, created.id),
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
    return this.returnRow(actor, planId, returnId);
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
          actor,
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
}
