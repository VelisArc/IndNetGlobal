import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { isDateString, isUUID } from 'class-validator';
import { coordinatedTransaction } from '../utils/database-transaction';
import { InboundPlanImport } from './entities/inbound-plan-import.entity';
import { createHash } from 'crypto';
import { ReceiptLotAllocation } from './entities/receipt-lot-allocation.entity';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from './entities/inbound.entity';
import {
  ACTIVE_RETURN_STATUSES,
  InboundReturn,
} from './entities/inbound-return.entity';
import {
  BulkImportPayloadDto,
  InboundPlanImportDto,
  CancelInboundDto,
  CreateInboundDto,
  InboundQueryDto,
  ItemQueryDto,
  ReceiveInboundDto,
  SourceQueryDto,
  UpdateInboundDto,
} from './dto';
import { csvFilename, parseCsv, serializeCsv } from '../utils/csv.util';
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
    lock = true,
  ) {
    const po = await this.po(actor, poId, manager, lock);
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
    return { po, line, available };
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
    const result = await coordinatedTransaction(this.db.manager, manager => this.createPlan(actor, dto, manager));
    return this.detail(actor, result.id);
  }
  private async createPlan(actor: Actor, dto: CreateInboundDto, manager: EntityManager) {
    if (!!dto.purchase_order_id !== !!dto.order_line_id)
      throw new BadRequestException(
        'Purchase order and line must be supplied together',
      );
    if (dto.order_line_id && !Number.isInteger(dto.expected_quantity))
      throw new BadRequestException(
        'Linked PO lines use whole units. Quantity conversion is not automatic.',
      );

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
    const returnedByReceipt = new Map<string, number>();
    const allocationByReceipt = new Map<string, ReceiptLotAllocation>();
    const lotById = new Map<string, InventoryLot>();
    if (items.length) {
      const allocations = await this.db.getRepository(ReceiptLotAllocation).createQueryBuilder('a')
        .where('a.organization_id = :org AND a.receipt_id IN (:...ids) AND a.revoked_at IS NULL', {
          org: this.org(actor), ids: items.map(r => r.id),
        }).getMany();
      for (const allocation of allocations) allocationByReceipt.set(allocation.receipt_id, allocation);
      if (allocations.length) {
        const lots = await this.db.getRepository(InventoryLot).findBy({ id: In(allocations.map(a => a.lot_id)) });
        for (const lot of lots) lotById.set(lot.id, lot);
      }
      const returnRows = await this.db
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .select('ret.receipt_id', 'receipt_id')
        .addSelect('COALESCE(SUM(ret.returned_quantity - ret.recovered_quantity), 0)', 'returned')
        .where(
          'ret.organization_id = :org AND ret.receipt_id IN (:...ids) AND ret.status IN (:...statuses)',
          {
            org: this.org(actor),
            ids: items.map((r) => r.id),
            statuses: ACTIVE_RETURN_STATUSES,
          },
        )
        .groupBy('ret.receipt_id')
        .getRawMany();
      for (const row of returnRows) {
        returnedByReceipt.set(String(row.receipt_id), stockUnits(row.returned));
      }
    }
    return {
      items: items.map((receipt) => {
        const returnedUnits = returnedByReceipt.get(receipt.id) || 0;
        const acceptedUnits = stockUnits(receipt.accepted_quantity);
        return {
          ...receipt,
          lot_allocation: allocationByReceipt.has(receipt.id)
            ? { ...allocationByReceipt.get(receipt.id), lot: lotById.get(allocationByReceipt.get(receipt.id).lot_id) || null }
            : null,
          returned_quantity: stockQuantity(returnedUnits),
          net_accepted_quantity: stockQuantity(
            Math.max(0, acceptedUnits - returnedUnits),
          ),
          returnable_quantity: stockQuantity(
            Math.max(0, acceptedUnits - returnedUnits),
          ),
        };
      }),
      total,
      page,
      pages: Math.ceil(total / 25),
    };
  }
  async exportPlansCsv(actor: Actor, q: InboundQueryDto) {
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
    const limit = 10_000;
    const rows = await query
      .orderBy('plan.created_at', 'DESC')
      .addOrderBy('plan.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const truncated = rows.length > limit;
    const today = new Date().toISOString().slice(0, 10);
    const data = rows.slice(0, limit).map((plan) => ({
      ...plan,
      remaining_quantity: OPEN_INBOUND_STATUSES.includes(plan.status)
        ? stockQuantity(this.remaining(plan))
        : 0,
      overdue:
        OPEN_INBOUND_STATUSES.includes(plan.status) &&
        plan.expected_date < today,
    }));
    const content = serializeCsv(
      [
        { header: 'Reference', key: 'reference' },
        { header: 'Status', key: 'status' },
        { header: 'Warehouse', key: 'warehouse_name' },
        { header: 'SKU', key: 'sku' },
        { header: 'Item', key: 'item_name' },
        { header: 'Supplier', key: 'supplier_name' },
        { header: 'PO Number', key: 'po_number' },
        { header: 'Expected Qty', key: 'expected_quantity' },
        { header: 'Accepted Qty', key: 'accepted_quantity' },
        { header: 'Rejected Qty', key: 'rejected_quantity' },
        { header: 'Remaining Qty', key: 'remaining_quantity' },
        { header: 'Unit', key: 'unit' },
        { header: 'Expected Date', key: 'expected_date' },
        { header: 'Overdue', key: (r) => (r.overdue ? 'Yes' : 'No') },
        { header: 'Notes', key: 'notes' },
        { header: 'Created At', key: 'created_at' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.db.getRepository(AuditLog).save({
      organization_id: this.org(actor),
      actor_user_id: actor.id,
      action: 'inbound.plans_exported',
      resource_type: 'inbound_plan',
      resource_id: 'export',
      metadata: { count: data.length, truncated },
    });
    return { filename: csvFilename('inbound-plans'), content, count: data.length, truncated };
  }
  private parseImportRows(dto: BulkImportPayloadDto): Record<string, string>[] {
    if (dto.csv && dto.rows) {
      throw new BadRequestException('Provide either csv or rows, not both');
    }
    if (dto.csv) {
      try {
        return parseCsv(dto.csv, { maxRows: 500 }).rows;
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Invalid CSV content',
        );
      }
    }
    if (Array.isArray(dto.rows) && dto.rows.length > 0) {
      return dto.rows.map((row) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(row || {})) {
          out[k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')] =
            v === null || v === undefined ? '' : String(v).trim();
        }
        return out;
      });
    }
    throw new BadRequestException('Provide CSV text or a non-empty rows array');
  }
  async validatePlansImport(actor: Actor, dto: BulkImportPayloadDto, manager = this.db.manager) {
    if (!dto.warehouse_id) {
      throw new BadRequestException('warehouse_id is required for inbound plan import');
    }
    const warehouse = await this.warehouse(actor, dto.warehouse_id, manager);
    const rawRows = this.parseImportRows(dto);
    const items = await manager.getRepository(InventoryItem).find({
      where: { warehouse_id: warehouse.id, is_active: true },
    });
    const bySku = new Map(items.map((item) => [item.sku.trim().toLowerCase(), item]));
    const results: Array<{
      row: number;
      valid: boolean;
      errors: string[];
      parsed?: CreateInboundDto;
      sku?: string;
    }> = [];
    const sources = new Map<string, { available: number; used: number }>();
    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const errors: string[] = [];
      const sku = r.sku || '';
      const matched = sku ? bySku.get(sku.toLowerCase()) : undefined;
      if (!sku) errors.push('sku is required');
      else if (!matched) errors.push(`Active SKU "${sku}" not found in ${warehouse.name}`);
      const reference = r.reference || r.ref || '';
      if (!reference) errors.push('reference is required');
      else if (reference.length > 200) errors.push('reference exceeds 200 characters');
      const quantityText = r.expected_quantity || r.quantity || r.qty || '';
      const qty = Number(quantityText);
      if (!/^(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/.test(quantityText) || !Number.isFinite(qty) || qty <= 0 || qty > MAX_STOCK_QUANTITY)
        errors.push('expected_quantity must be positive with at most four decimal places');
      const dateStr = r.expected_date || r.eta || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !isDateString(dateStr, { strict: true }))
        errors.push('expected_date must be a valid YYYY-MM-DD date');
      const supplierName = r.supplier_name || r.supplier || '';
      const notes = r.notes || '';
      if (supplierName.length > 300) errors.push('supplier_name exceeds 300 characters');
      if (notes.length > 4000) errors.push('notes exceeds 4000 characters');
      const poId = r.purchase_order_id || '';
      const lineId = r.order_line_id || '';
      if (!!poId !== !!lineId) errors.push('purchase_order_id and order_line_id must be supplied together');
      else if (poId && (!isUUID(poId) || !isUUID(lineId))) errors.push('Purchase order and line IDs must be UUIDs');
      else if (poId && !Number.isInteger(qty)) errors.push('Linked PO lines use whole units');
      if (poId && lineId && !errors.length) {
        const key = poId + ':' + lineId;
        try {
          let source = sources.get(key);
          if (!source) {
            const result = await this.validateAllocation(actor, poId, lineId, 0, manager, undefined, false);
            source = { available: result.available, used: 0 };
            sources.set(key, source);
          }
          const requested = stockUnits(qty);
          if (requested + source.used > source.available) errors.push('Quantity exceeds the available PO line balance');
          else source.used += requested;
        } catch (error) {
          if (error instanceof NotFoundException || error instanceof ConflictException) errors.push(error.message);
          else throw error;
        }
      }
      results.push({
        row: i + 1,
        valid: errors.length === 0,
        errors,
        sku,
        ...(errors.length === 0 && matched
          ? {
              parsed: {
                warehouse_id: warehouse.id,
                item_id: matched.id,
                reference,
                supplier_name: supplierName,
                expected_quantity: qty,
                ...(poId ? { purchase_order_id: poId, order_line_id: lineId } : {}),
                expected_date: dateStr,
                notes,
              },
            }
          : {}),
      });
    }
    const validCount = results.filter((r) => r.valid).length;
    return {
      warehouse: { id: warehouse.id, name: warehouse.name, code: warehouse.code },
      total: results.length,
      valid_count: validCount,
      invalid_count: results.length - validCount,
      rows: results,
    };
  }
  async commitPlansImport(actor: Actor, dto: InboundPlanImportDto) {
    if (dto.client_request_id) return this.commitRequestedPlansImport(actor, dto);
    const preview = await this.validatePlansImport(actor, dto);
    const atomic = dto.atomic !== false;
    if (atomic && preview.invalid_count > 0) {
      throw new BadRequestException({
        message: `Import aborted: ${preview.invalid_count} invalid row(s) found`,
        preview,
      });
    }
    const created: Array<{ row: number; id: string; reference: string; sku: string }> = [];
    const failed: Array<{ row: number; errors: string[] }> = [];
    if (atomic) {
      await this.db.transaction(async (manager) => {
        await this.warehouse(actor, preview.warehouse.id, manager);
        for (const row of preview.rows) {
          if (!row.parsed) continue;
          const source = row.parsed.purchase_order_id
            ? await this.validateAllocation(actor, row.parsed.purchase_order_id, row.parsed.order_line_id, stockUnits(row.parsed.expected_quantity), manager)
            : null;
          const item = await this.item(
            actor,
            row.parsed.item_id,
            row.parsed.warehouse_id,
            manager,
            true,
          );
          await this.onOrder(manager, item, stockUnits(row.parsed.expected_quantity));
          const repo = manager.getRepository(InboundPlan);
          const plan = await repo.save(
            repo.create({
              organization_id: this.org(actor),
              warehouse_id: preview.warehouse.id,
              warehouse_name: preview.warehouse.name,
              item_id: item.id,
              sku: item.sku,
              item_name: item.name,
              unit: item.unit_of_measure,
              reference: row.parsed.reference,
              supplier_name: source?.po.supplier_name || row.parsed.supplier_name || '',
              purchase_order_id: source?.po.id || null,
              order_line_id: source?.line.id || null,
              po_number: source?.po.po_number || null,
              expected_quantity: row.parsed.expected_quantity,
              expected_date: row.parsed.expected_date,
              notes: row.parsed.notes || '',
              created_by: actor.id,
            }),
          );
          await this.event(
            manager,
            actor,
            plan,
            'created',
            'Created via bulk inbound plan import',
            { expected_quantity: row.parsed.expected_quantity },
          );
          created.push({
            row: row.row,
            id: plan.id,
            reference: plan.reference,
            sku: plan.sku,
          });
        }
        await manager.getRepository(AuditLog).save({
          organization_id: this.org(actor),
          actor_user_id: actor.id,
          action: 'inbound.plans_imported',
          resource_type: 'inbound_plan',
          resource_id: 'bulk',
          metadata: { warehouse_id: preview.warehouse.id, created: created.length },
        });
      });
    } else {
      for (const row of preview.rows) {
        if (!row.valid || !row.parsed) {
          failed.push({ row: row.row, errors: row.errors });
          continue;
        }
        try {
          const plan = await this.create(actor, row.parsed);
          created.push({
            row: row.row,
            id: plan.id,
            reference: plan.reference,
            sku: plan.sku,
          });
        } catch (err) {
          failed.push({
            row: row.row,
            errors: [err instanceof Error ? err.message : 'Failed to create plan'],
          });
        }
      }
    }
    return {
      created_count: created.length,
      failed_count: failed.length,
      created,
      failed,
    };
  }
  /** Store the response in the same transaction as the imported plans. */
  private async commitRequestedPlansImport(actor: Actor, dto: InboundPlanImportDto) {
    if (!isUUID(dto.client_request_id)) throw new BadRequestException('A valid import request ID is required');
    const atomic = dto.atomic !== false;
    const rows = this.parseImportRows(dto).map(row => Object.entries(row).sort(([a], [b]) => a.localeCompare(b)));
    const fingerprint = createHash('sha256').update(JSON.stringify({ warehouse_id: dto.warehouse_id, atomic, rows })).digest('hex');
    return coordinatedTransaction(this.db.manager, async manager => {
      const repo = manager.getRepository(InboundPlanImport);
      await manager.createQueryBuilder().insert().into(InboundPlanImport).values({
        organization_id: this.org(actor), client_request_id: dto.client_request_id,
        request_fingerprint: fingerprint, created_by: actor.id,
      }).orIgnore().execute();
      const query = repo.createQueryBuilder('request').where('request.organization_id = :org AND request.client_request_id = :id',
        { org: this.org(actor), id: dto.client_request_id });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const request = await query.getOne();
      if (!request || request.created_by !== actor.id || request.request_fingerprint !== fingerprint)
        throw new ConflictException('This import request ID was already used with different details');
      if (request.result) return { ...request.result, idempotent_replay: true };
      const preview = await this.validatePlansImport(actor, dto, manager);
      if (atomic && preview.invalid_count > 0)
        throw new BadRequestException({ message: 'Import aborted: ' + preview.invalid_count + ' invalid row(s) found', preview });
      const result: NonNullable<InboundPlanImport['result']> = { created_count: 0, failed_count: 0, created: [], failed: [] };
      for (const row of preview.rows) {
        if (!row.parsed) { result.failed.push({ row: row.row, errors: row.errors }); continue; }
        try {
          // Savepoints isolate a failed row in partial mode, including on PostgreSQL.
          const plan = atomic ? await this.createPlan(actor, row.parsed, manager)
            : await manager.transaction(nested => this.createPlan(actor, row.parsed, nested));
          result.created.push({ row: row.row, id: plan.id, reference: plan.reference, sku: plan.sku });
        } catch (error) {
          if (atomic) throw error;
          result.failed.push({ row: row.row, errors: [error instanceof Error ? error.message : 'Failed to create plan'] });
        }
      }
      result.created_count = result.created.length;
      result.failed_count = result.failed.length;
      await manager.getRepository(AuditLog).save({ organization_id: this.org(actor), actor_user_id: actor.id,
        action: 'inbound.plans_imported', resource_type: 'inbound_plan', resource_id: 'bulk',
        metadata: { warehouse_id: preview.warehouse.id, created: result.created_count, failed: result.failed_count, request_id: dto.client_request_id } });
      request.result = result;
      await repo.save(request);
      return { ...result, idempotent_replay: false };
    });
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
}
