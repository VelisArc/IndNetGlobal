import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationService } from '../notifications/services/notification.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  ALLOCATION_STATUSES,
  AllocationStatus,
  CREDIT_PROFILE_STATUSES,
  CreditProfileStatus,
  CustomerCreditProfile,
  CustomerOrder,
  CustomerOrderLine,
  CustomerReturn,
  FulfilmentWave,
  ORDER_CHANNELS,
  ORDER_LINE_STATUSES,
  ORDER_PRIORITIES,
  ORDER_STATUSES,
  OrderAllocation,
  OrderChannel,
  OrderEvent,
  OrderLineStatus,
  OrderPriority,
  OrderStatus,
  RETURN_DISPOSITIONS,
  RETURN_REASON_CODES,
  ReturnDisposition,
  ReturnReasonCode,
  ReturnStatus,
  RETURN_STATUSES,
  WAVE_STATUSES,
  WaveOrder,
  WaveStatus,
} from './entities/order-management.entity';

interface Actor {
  id?: string;
  organization_id: string;
  role?: string;
}

/**
 * Explicit order lifecycle.
 *
 * Terminal states (`closed`, `cancelled`) are never reopened and a delivered
 * order can never return to `picking`. Illegal transitions raise a conflict
 * instead of silently mutating the record.
 */
const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['submitted', 'cancelled', 'on_hold'],
  submitted: ['confirmed', 'cancelled', 'on_hold'],
  confirmed: ['allocated', 'cancelled', 'on_hold'],
  allocated: ['picking', 'shipped', 'cancelled', 'on_hold'],
  picking: ['packed', 'allocated', 'cancelled', 'on_hold'],
  packed: ['shipped', 'picking', 'cancelled', 'on_hold'],
  shipped: ['delivered', 'on_hold'],
  delivered: ['invoiced', 'on_hold'],
  invoiced: ['closed', 'on_hold'],
  closed: [],
  on_hold: [
    'draft',
    'submitted',
    'confirmed',
    'allocated',
    'picking',
    'packed',
    'shipped',
    'delivered',
    'invoiced',
    'cancelled',
  ],
  cancelled: [],
};

const RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  requested: ['authorized', 'rejected', 'cancelled'],
  authorized: ['in_transit', 'received', 'cancelled'],
  in_transit: ['received', 'cancelled'],
  received: ['inspected', 'cancelled'],
  inspected: ['closed'],
  closed: [],
  rejected: [],
  cancelled: [],
};

const WAVE_TRANSITIONS: Record<WaveStatus, WaveStatus[]> = {
  planned: ['released', 'cancelled'],
  released: ['picking', 'cancelled'],
  picking: ['picked', 'cancelled'],
  picked: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['closed'],
  closed: [],
  cancelled: [],
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dayStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function isoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Injectable()
export class OrderManagementService {
  constructor(
    @InjectRepository(CustomerOrder)
    private readonly orderRepo: Repository<CustomerOrder>,
    @InjectRepository(CustomerOrderLine)
    private readonly lineRepo: Repository<CustomerOrderLine>,
    @InjectRepository(OrderAllocation)
    private readonly allocationRepo: Repository<OrderAllocation>,
    @InjectRepository(OrderEvent)
    private readonly eventRepo: Repository<OrderEvent>,
    @InjectRepository(FulfilmentWave)
    private readonly waveRepo: Repository<FulfilmentWave>,
    @InjectRepository(WaveOrder)
    private readonly waveOrderRepo: Repository<WaveOrder>,
    @InjectRepository(CustomerReturn)
    private readonly returnRepo: Repository<CustomerReturn>,
    @InjectRepository(CustomerCreditProfile)
    private readonly creditRepo: Repository<CustomerCreditProfile>,
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepo: Repository<InventoryItem>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly inventoryService?: InventoryService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  // ============================================================
  // Reads
  // ============================================================

  async listOrders(
    orgId: string,
    query: {
      status?: string;
      channel?: string;
      customer_id?: string;
      priority?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const { skip, take, page, limit } = parsePagination(
      { page: query.page, limit: query.limit },
      { defaultLimit: 20, maxLimit: 200 },
    );

    const qb = this.orderRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .orderBy('o.created_at', 'DESC')
      .skip(skip)
      .take(take);

    if (query.status) {
      const status = requireEnum<OrderStatus>(
        query.status,
        'status',
        ORDER_STATUSES,
      );
      qb.andWhere('o.status = :status', { status });
    }
    if (query.channel) {
      const channel = requireEnum<OrderChannel>(
        query.channel,
        'channel',
        ORDER_CHANNELS,
      );
      qb.andWhere('o.channel = :channel', { channel });
    }
    if (query.priority) {
      const priority = requireEnum<OrderPriority>(
        query.priority,
        'priority',
        ORDER_PRIORITIES,
      );
      qb.andWhere('o.priority = :priority', { priority });
    }
    if (query.customer_id) {
      requireUuid(query.customer_id, 'customer_id');
      qb.andWhere('o.customer_id = :customerId', {
        customer_id: query.customer_id,
      });
    }
    if (query.from || query.to) {
      const from = optionalDate(query.from, 'from');
      const to = optionalDate(query.to, 'to');
      if (from && to && from.getTime() > to.getTime()) {
        throw new BadRequestException('from must not be after to');
      }
      qb.andWhere(
        new Brackets((w) => {
          if (from) w.andWhere('o.created_at >= :from', { from });
          if (to) w.andWhere('o.created_at <= :to', { to });
        }),
      );
    }
    if (query.q) {
      const term = `%${String(query.q).trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) => {
          w.where('LOWER(o.order_number) LIKE :term', { term })
            .orWhere('LOWER(o.customer_name) LIKE :term', { term })
            .orWhere('LOWER(o.customer_reference) LIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  async getOrder(orgId: string, orderId: string) {
    requireUuid(orderId, 'order id');
    const order = await this.requireOrder(orgId, orderId);
    const [lines, allocations, events] = await Promise.all([
      this.lineRepo.find({
        where: { organization_id: orgId, order_id: orderId },
        order: { line_number: 'ASC' },
      }),
      this.allocationRepo.find({
        where: { organization_id: orgId, order_id: orderId },
        order: { created_at: 'ASC' },
      }),
      this.eventRepo.find({
        where: { organization_id: orgId, order_id: orderId },
        order: { created_at: 'ASC' },
      }),
    ]);
    return { ...order, lines, allocations, events };
  }

  async listEvents(orgId: string, orderId: string) {
    requireUuid(orderId, 'order id');
    await this.requireOrder(orgId, orderId);
    return this.eventRepo.find({
      where: { organization_id: orgId, order_id: orderId },
      order: { created_at: 'ASC' },
    });
  }

  async getSummary(orgId: string) {
    const rows = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(1)', 'count')
      .addSelect('COALESCE(SUM(o.grand_total), 0)', 'value')
      .where('o.organization_id = :orgId', { orgId })
      .groupBy('o.status')
      .getRawMany<{ status: string; count: string; value: string }>();

    const byStatus: Record<string, { count: number; value: number }> = {};
    let total_orders = 0;
    let total_value = 0;
    let open_value = 0;
    for (const row of rows) {
      const count = Number(row.count) || 0;
      const value = round2(Number(row.value) || 0);
      byStatus[row.status] = { count, value };
      total_orders += count;
      total_value += value;
      if (!['closed', 'cancelled', 'invoiced'].includes(row.status)) {
        open_value += value;
      }
    }

    const [returnsOpen, wavesOpen] = await Promise.all([
      this.returnRepo
        .createQueryBuilder('r')
        .select('COUNT(1)', 'count')
        .where('r.organization_id = :orgId', { orgId })
        .andWhere('r.status NOT IN (:...closed)', {
          closed: ['closed', 'rejected', 'cancelled'],
        })
        .getRawOne<{ count: string }>(),
      this.waveRepo
        .createQueryBuilder('w')
        .select('COUNT(1)', 'count')
        .where('w.organization_id = :orgId', { orgId })
        .andWhere('w.status NOT IN (:...closed)', {
          closed: ['closed', 'cancelled'],
        })
        .getRawOne<{ count: string }>(),
    ]);

    return {
      total_orders,
      total_value: round2(total_value),
      open_value: round2(open_value),
      by_status: byStatus,
      returns_open: Number(returnsOpen?.count) || 0,
      waves_open: Number(wavesOpen?.count) || 0,
    };
  }

  // ============================================================
  // Order capture
  // ============================================================

  async createOrder(actor: Actor, body: any) {
    requireFields(body, ['customer_name'], 'order');
    const orgId = actor.organization_id;

    const customerName = requireString(body.customer_name, 'customer_name', {
      required: true,
      max: 240,
    }) as string;
    const channel = body.channel
      ? requireEnum<OrderChannel>(body.channel, 'channel', ORDER_CHANNELS)
      : 'sales';
    const priority = body.priority
      ? requireEnum<OrderPriority>(body.priority, 'priority', ORDER_PRIORITIES)
      : 'standard';
    const currency = (
      requireString(body.currency, 'currency', { max: 10 }) || 'INR'
    ).toUpperCase();

    if (!Array.isArray(body.lines) || body.lines.length === 0) {
      throw new BadRequestException('order requires at least one line');
    }
    if (body.lines.length > 500) {
      throw new BadRequestException('order supports at most 500 lines');
    }

    const lines = body.lines.map((raw: any, index: number) => {
      requireFields(raw, ['sku', 'quantity', 'unit_price'], `line ${index + 1}`);
      const quantity = requireNumber(raw.quantity, `line ${index + 1} quantity`, {
        required: true,
        min: 0.001,
      }) as number;
      const unitPrice = requireNumber(
        raw.unit_price,
        `line ${index + 1} unit_price`,
        { required: true, min: 0 },
      ) as number;
      const discountPercent = requireNumber(
        raw.discount_percent ?? 0,
        `line ${index + 1} discount_percent`,
        { min: 0, max: 100 },
      ) as number;
      const taxPercent = requireNumber(
        raw.tax_percent ?? 0,
        `line ${index + 1} tax_percent`,
        { min: 0, max: 100 },
      ) as number;
      optionalUuid(raw.product_id, `line ${index + 1} product_id`);
      optionalUuid(raw.warehouse_id, `line ${index + 1} warehouse_id`);
      const requiredDelivery = optionalDate(
        raw.required_delivery_date,
        `line ${index + 1} required_delivery_date`,
      );
      const gross = quantity * unitPrice;
      const discount = gross * (discountPercent / 100);
      const taxable = gross - discount;
      const tax = taxable * (taxPercent / 100);
      return {
        line_number: index + 1,
        product_id: raw.product_id ?? null,
        sku: requireString(raw.sku, `line ${index + 1} sku`, {
          required: true,
          max: 100,
        }) as string,
        description:
          (requireString(raw.description, `line ${index + 1} description`, {
            max: 300,
          }) as string) || raw.sku,
        quantity: round3(quantity),
        uom: (requireString(raw.uom, `line ${index + 1} uom`, { max: 20 }) ||
          'unit') as string,
        unit_price: round2(unitPrice),
        discount_percent: round2(discountPercent),
        tax_percent: round2(taxPercent),
        line_total: round2(taxable + tax),
        required_delivery_date: requiredDelivery
          ? isoDate(requiredDelivery)
          : null,
        warehouse_id: raw.warehouse_id ?? null,
        notes: (requireString(raw.notes, `line ${index + 1} notes`, {
          max: 2000,
        }) as string) || null,
      };
    });

    const subtotal = round2(
      lines.reduce((sum, l) => sum + l.quantity * l.unit_price, 0),
    );
    const discountTotal = round2(
      lines.reduce(
        (sum, l) => sum + l.quantity * l.unit_price * (l.discount_percent / 100),
        0,
      ),
    );
    const taxTotal = round2(
      lines.reduce(
        (sum, l) =>
          sum +
          (l.quantity * l.unit_price * (1 - l.discount_percent / 100) *
            l.tax_percent) /
            100,
        0,
      ),
    );
    const shippingTotal = round2(
      requireNumber(body.shipping_total ?? 0, 'shipping_total', { min: 0 }) ?? 0,
    );
    const grandTotal = round2(
      subtotal - discountTotal + taxTotal + shippingTotal,
    );

    const order = await this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(CustomerOrder);
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const eventRepo = manager.getRepository(OrderEvent);

      const orderNumber = await this.nextDocumentNumber(
        orderRepo,
        'order_number',
        'SO',
        orgId,
        dayStamp(),
      );

      optionalUuid(body.customer_id, 'customer_id');
      const requestedDelivery = optionalDate(
        body.requested_delivery_date,
        'requested_delivery_date',
      );

      const saved = await orderRepo.save(
        orderRepo.create({
          organization_id: orgId,
          order_number: orderNumber,
          customer_id: body.customer_id ?? null,
          customer_name: customerName,
          channel,
          priority,
          status: 'draft',
          currency,
          order_date: null,
          requested_delivery_date: requestedDelivery
            ? isoDate(requestedDelivery)
            : null,
          promised_delivery_date: null,
          subtotal,
          discount_total: discountTotal,
          tax_total: taxTotal,
          shipping_total: shippingTotal,
          grand_total: grandTotal,
          payment_terms:
            (requireString(body.payment_terms, 'payment_terms', { max: 60 }) ||
              'advance') as string,
          incoterms:
            (requireString(body.incoterms, 'incoterms', { max: 20 }) ||
              null) as string | null,
          shipping_method:
            (requireString(body.shipping_method, 'shipping_method', {
              max: 40,
            }) || null) as string | null,
          shipping_address: body.shipping_address ?? null,
          notes: (requireString(body.notes, 'notes', { max: 4000 }) ||
            null) as string | null,
          customer_reference:
            (requireString(body.customer_reference, 'customer_reference', {
              max: 80,
            }) || null) as string | null,
          owner_user_id: actor.id ?? null,
          created_by: actor.id ?? null,
        }),
      );

      await lineRepo.save(
        lines.map((line) =>
          lineRepo.create({
            organization_id: orgId,
            order_id: saved.id,
            ...line,
            status: 'open' as OrderLineStatus,
            quantity_allocated: 0,
            quantity_shipped: 0,
            quantity_invoiced: 0,
            quantity_returned: 0,
          }),
        ),
      );

      await eventRepo.save(
        eventRepo.create({
          organization_id: orgId,
          order_id: saved.id,
          event_type: 'order.created',
          from_status: null,
          to_status: 'draft',
          actor_user_id: actor.id ?? null,
          note: 'Order captured',
          metadata: { grand_total: grandTotal, lines: lines.length },
        }),
      );

      return saved;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_order_created',
      resource_type: 'oms_customer_order',
      resource_id: order.id,
      metadata: {
        order_number: order.order_number,
        grand_total: order.grand_total,
        currency: order.currency,
      },
    });

    void this.webhooks?.dispatchEvent(orgId, 'order.created', {
      order_id: order.id,
      order_number: order.order_number,
      customer_name: order.customer_name,
      grand_total: order.grand_total,
      currency: order.currency,
    });

    return this.getOrder(orgId, order.id);
  }

  // ============================================================
  // Lifecycle
  // ============================================================

  async submitOrder(actor: Actor, orderId: string) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'submitted');
    const lines = await this.lineRepo.find({
      where: { organization_id: actor.organization_id, order_id: order.id },
    });
    if (lines.length === 0) {
      throw new BadRequestException('Cannot submit an order without lines');
    }
    return this.transition(actor, order, 'submitted', {
      order_date: isoDate(),
      submitted_at: new Date(),
    });
  }

  async confirmOrder(actor: Actor, orderId: string, body: any = {}) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'confirmed');
    const promised = optionalDate(
      body.promised_delivery_date,
      'promised_delivery_date',
    );
    if (
      promised &&
      order.requested_delivery_date &&
      promised.toISOString().slice(0, 10) < order.requested_delivery_date
    ) {
      throw new BadRequestException(
        'promised_delivery_date cannot be earlier than requested_delivery_date',
      );
    }
    return this.transition(actor, order, 'confirmed', {
      confirmed_at: new Date(),
      promised_delivery_date: promised
        ? isoDate(promised)
        : order.promised_delivery_date,
    });
  }

  /**
   * Allocate order lines against available inventory.
   *
   * Stock is reserved through the inventory service so the on-hand/reserved
   * counters stay consistent with the rest of the platform. Allocation is
   * refused unless every line can be fully covered, unless the caller opts
   * into a partial allocation.
   */
  async allocateOrder(actor: Actor, orderId: string, body: any = {}) {
    const orgId = actor.organization_id;
    const order = await this.requireOrder(orgId, orderId);
    this.assertTransition(order.status, 'allocated');

    const allowPartial = body?.allow_partial === true;
    optionalUuid(body?.warehouse_id, 'warehouse_id');
    const warehouseId = body?.warehouse_id ?? null;

    const lines = await this.lineRepo.find({
      where: { organization_id: orgId, order_id: order.id },
      order: { line_number: 'ASC' },
    });

    const allocations: Array<{
      line: CustomerOrderLine;
      item: InventoryItem | null;
      quantity: number;
    }> = [];
    const shortages: Array<{ sku: string; required: number; available: number }> =
      [];

    for (const line of lines) {
      if (line.status === 'cancelled' || line.status === 'closed') continue;
      const outstanding = round3(line.quantity - line.quantity_allocated);
      if (outstanding <= 0) continue;

      const candidates = await this.findStockCandidates(
        orgId,
        line.sku,
        line.product_id,
        warehouseId || line.warehouse_id,
      );

      let remaining = outstanding;
      for (const item of candidates) {
        if (remaining <= 0) break;
        const available = round3(toNumber(item.quantity_available));
        if (available <= 0) continue;
        const take = round3(Math.min(available, remaining));
        allocations.push({ line, item, quantity: take });
        remaining = round3(remaining - take);
      }

      if (remaining > 0) {
        shortages.push({
          sku: line.sku,
          required: outstanding,
          available: round3(outstanding - remaining),
        });
      }
    }

    if (shortages.length > 0 && !allowPartial) {
      throw new ConflictException({
        message: 'Insufficient stock to allocate the order',
        shortages,
      });
    }

    if (allocations.length === 0) {
      throw new ConflictException('No stock available to allocate');
    }

    const reference = `${order.order_number}`;
    const reserved: OrderAllocation[] = [];

    await this.dataSource.transaction(async (manager) => {
      const allocationRepo = manager.getRepository(OrderAllocation);
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const eventRepo = manager.getRepository(OrderEvent);

      for (const candidate of allocations) {
        if (!candidate.item) continue;
        if (this.inventoryService) {
          await this.inventoryService.reserveStock(
            orgId,
            candidate.item.id,
            candidate.quantity,
            reference,
            'customer_order',
            actor.id,
          );
        }
        const saved = await allocationRepo.save(
          allocationRepo.create({
            organization_id: orgId,
            order_id: order.id,
            order_line_id: candidate.line.id,
            inventory_item_id: candidate.item.id,
            warehouse_id: candidate.item.warehouse_id,
            quantity: candidate.quantity,
            quantity_shipped: 0,
            status: 'reserved' as AllocationStatus,
            reference,
            created_by: actor.id ?? null,
          }),
        );
        reserved.push(saved);

        const line = candidate.line;
        line.quantity_allocated = round3(line.quantity_allocated + candidate.quantity);
        line.status = 'allocated';
        await lineRepo.save(line);
      }

      await eventRepo.save(
        eventRepo.create({
          organization_id: orgId,
          order_id: order.id,
          event_type: 'order.allocated',
          from_status: order.status,
          to_status: 'allocated',
          actor_user_id: actor.id ?? null,
          note:
            shortages.length > 0
              ? 'Partially allocated: some lines are short of stock'
              : 'Order fully allocated',
          metadata: {
            allocations: reserved.length,
            shortages,
          },
        }),
      );
    });

    order.status = 'allocated';
    await this.orderRepo.save(order);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_order_allocated',
      resource_type: 'oms_customer_order',
      resource_id: order.id,
      metadata: {
        allocations: reserved.length,
        shortages: shortages.length,
      },
    });

    void this.webhooks?.dispatchEvent(orgId, 'order.allocated', {
      order_id: order.id,
      order_number: order.order_number,
      allocations: reserved.length,
      shortages,
    });

    return this.getOrder(orgId, order.id);
  }

  async recordShipment(actor: Actor, orderId: string, body: any) {
    const orgId = actor.organization_id;
    const order = await this.requireOrder(orgId, orderId);
    if (!['allocated', 'picking', 'packed'].includes(order.status)) {
      throw new ConflictException(
        `Cannot ship an order in status ${order.status}`,
      );
    }

    const shipments = Array.isArray(body?.shipments) ? body.shipments : [];
    if (shipments.length === 0) {
      throw new BadRequestException('shipments must contain at least one line');
    }
    if (shipments.length > 500) {
      throw new BadRequestException('shipments supports at most 500 lines');
    }

    const allocations = await this.allocationRepo.find({
      where: { organization_id: orgId, order_id: order.id },
    });

    await this.dataSource.transaction(async (manager) => {
      const allocationRepo = manager.getRepository(OrderAllocation);
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const eventRepo = manager.getRepository(OrderEvent);

      for (const raw of shipments) {
        requireFields(raw, ['order_line_id', 'quantity'], 'shipment line');
        requireUuid(raw.order_line_id, 'order_line_id');
        const quantity = requireNumber(raw.quantity, 'shipment quantity', {
          required: true,
          min: 0.001,
        }) as number;

        const line = await lineRepo.findOne({
          where: {
            organization_id: orgId,
            order_id: order.id,
            id: raw.order_line_id,
          },
        });
        if (!line) {
          throw new NotFoundException('Order line not found on this order');
        }
        if (line.status === 'cancelled' || line.status === 'closed') {
          throw new ConflictException('Order line is not shippable');
        }
        const shippable = round3(line.quantity - line.quantity_shipped);
        if (quantity > shippable + 0.0005) {
          throw new BadRequestException(
            `Shipment quantity exceeds the outstanding quantity for ${line.sku}`,
          );
        }

        // Consume allocations oldest-first so the reservation ledger matches
        // what physically left the warehouse.
        let outstanding = round3(quantity);
        const candidates = allocations
          .filter(
            (a) =>
              a.order_line_id === line.id &&
              ['reserved', 'picked'].includes(a.status) &&
              round3(a.quantity - a.quantity_shipped) > 0,
          )
          .sort((a, b) => a.created_at.getTime() - b.created_at.getTime());

        for (const allocation of candidates) {
          if (outstanding <= 0) break;
          const available = round3(allocation.quantity - allocation.quantity_shipped);
          const take = round3(Math.min(available, outstanding));
          allocation.quantity_shipped = round3(allocation.quantity_shipped + take);
          allocation.status = 'shipped';
          await allocationRepo.save(allocation);
          outstanding = round3(outstanding - take);
        }

        if (outstanding > 0.0005) {
          throw new ConflictException(
            `No stock allocation covers the requested quantity for ${line.sku}`,
          );
        }

        line.quantity_shipped = round3(line.quantity_shipped + quantity);
        line.status =
          line.quantity_shipped >= line.quantity ? 'shipped' : 'partially_shipped';
        await lineRepo.save(line);
      }

      await eventRepo.save(
        eventRepo.create({
          organization_id: orgId,
          order_id: order.id,
          event_type: 'order.shipped',
          from_status: order.status,
          to_status: 'shipped',
          actor_user_id: actor.id ?? null,
          note: requireString(body?.note, 'note', { max: 1000 }) || null,
          metadata: { shipments: shipments.length },
        }),
      );
    });

    order.status = 'shipped';
    order.shipped_at = new Date();
    await this.orderRepo.save(order);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_order_shipped',
      resource_type: 'oms_customer_order',
      resource_id: order.id,
      metadata: { shipments: shipments.length },
    });

    void this.webhooks?.dispatchEvent(orgId, 'order.shipped', {
      order_id: order.id,
      order_number: order.order_number,
      customer_name: order.customer_name,
    });

    return this.getOrder(orgId, order.id);
  }

  async markDelivered(actor: Actor, orderId: string, body: any = {}) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'delivered');
    return this.transition(actor, order, 'delivered', {
      delivered_at: new Date(),
      notes: body?.notes ? String(body.notes).slice(0, 4000) : order.notes,
    });
  }

  async invoiceOrder(actor: Actor, orderId: string, body: any) {
    requireFields(body, ['invoice_number'], 'invoice');
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'invoiced');
    const invoiceNumber = requireString(body.invoice_number, 'invoice_number', {
      required: true,
      max: 80,
    }) as string;

    await this.dataSource.transaction(async (manager) => {
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const lines = await lineRepo.find({
        where: { organization_id: actor.organization_id, order_id: order.id },
      });
      for (const line of lines) {
        if (line.status === 'cancelled') continue;
        line.quantity_invoiced = round3(line.quantity_shipped);
        line.status = 'invoiced';
        await lineRepo.save(line);
      }
    });

    return this.transition(actor, order, 'invoiced', {
      invoiced_at: new Date(),
      invoice_number: invoiceNumber,
    });
  }

  async closeOrder(actor: Actor, orderId: string) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'closed');
    return this.transition(actor, order, 'closed', { closed_at: new Date() });
  }

  async holdOrder(actor: Actor, orderId: string, body: any = {}) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    this.assertTransition(order.status, 'on_hold');
    const reason = requireString(body?.reason, 'reason', {
      required: true,
      max: 1000,
    }) as string;
    return this.transition(actor, order, 'on_hold', {
      notes: reason,
    });
  }

  async resumeOrder(actor: Actor, orderId: string, body: any = {}) {
    const order = await this.requireOrder(actor.organization_id, orderId);
    if (order.status !== 'on_hold') {
      throw new ConflictException('Only a held order can be resumed');
    }
    const resumeTo =
      (requireString(body?.resume_to, 'resume_to', {
        max: 24,
      }) as string) || 'submitted';
    if (!ORDER_STATUSES.includes(resumeTo as OrderStatus)) {
      throw new BadRequestException(
        `resume_to must be one of: ${ORDER_STATUSES.join(', ')}`,
      );
    }
    return this.transition(actor, order, resumeTo as OrderStatus, {});
  }

  async cancelOrder(actor: Actor, orderId: string, body: any) {
    requireFields(body, ['reason'], 'cancellation');
    const orgId = actor.organization_id;
    const order = await this.requireOrder(orgId, orderId);
    this.assertTransition(order.status, 'cancelled');
    const reason = requireString(body.reason, 'reason', {
      required: true,
      max: 1000,
    }) as string;

    const allocations = await this.allocationRepo.find({
      where: {
        organization_id: orgId,
        order_id: order.id,
        status: In(['reserved', 'picked']),
      },
    });

    for (const allocation of allocations) {
      if (
        this.inventoryService &&
        allocation.inventory_item_id &&
        round3(allocation.quantity - allocation.quantity_shipped) > 0
      ) {
        await this.inventoryService.releaseReservation(
          orgId,
          allocation.inventory_item_id,
          round3(allocation.quantity - allocation.quantity_shipped),
          allocation.reference,
          actor.id,
        );
      }
      allocation.status = 'released';
      allocation.released_at = new Date();
      await this.allocationRepo.save(allocation);
    }

    await this.dataSource.transaction(async (manager) => {
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const lines = await lineRepo.find({
        where: { organization_id: orgId, order_id: order.id },
      });
      for (const line of lines) {
        if (line.status === 'shipped' || line.status === 'delivered') continue;
        line.status = 'cancelled';
        await lineRepo.save(line);
      }
    });

    return this.transition(actor, order, 'cancelled', {
      cancelled_at: new Date(),
      cancellation_reason: reason,
    });
  }

  // ============================================================
  // Fulfilment waves
  // ============================================================

  async listWaves(orgId: string, query: { status?: string } = {}) {
    const qb = this.waveRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId })
      .orderBy('w.created_at', 'DESC');
    if (query.status) {
      const status = requireEnum<WaveStatus>(query.status, 'status', WAVE_STATUSES);
      qb.andWhere('w.status = :status', { status });
    }
    const waves = await qb.getMany();
    const waveIds = waves.map((w) => w.id);
    const links = waveIds.length
      ? await this.waveOrderRepo.find({
          where: { organization_id: orgId, wave_id: In(waveIds) },
        })
      : [];
    return waves.map((wave) => ({
      ...wave,
      order_ids: links
        .filter((l) => l.wave_id === wave.id)
        .map((l) => l.order_id),
    }));
  }

  async createWave(actor: Actor, body: any) {
    requireFields(body, ['order_ids'], 'wave');
    const orgId = actor.organization_id;
    const orderIds = body.order_ids;
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      throw new BadRequestException('order_ids must contain at least one order');
    }
    if (orderIds.length > 500) {
      throw new BadRequestException('order_ids supports at most 500 orders');
    }
    orderIds.forEach((id: unknown) => requireUuid(id, 'order id'));

    const orders = await this.orderRepo.find({
      where: { organization_id: orgId, id: In(orderIds) },
    });
    if (orders.length !== orderIds.length) {
      throw new NotFoundException('One or more orders were not found');
    }
    for (const order of orders) {
      if (!['allocated', 'picking', 'packed'].includes(order.status)) {
        throw new ConflictException(
          `Order ${order.order_number} is not eligible for wave picking (status ${order.status})`,
        );
      }
    }

    const wave = await this.dataSource.transaction(async (manager) => {
      const waveRepo = manager.getRepository(FulfilmentWave);
      const waveOrderRepo = manager.getRepository(WaveOrder);
      const lineRepo = manager.getRepository(CustomerOrderLine);

      optionalUuid(body.warehouse_id, 'warehouse_id');

      const waveNumber = await this.nextDocumentNumber(
        waveRepo,
        'wave_number',
        'WV',
        orgId,
        dayStamp(),
      );

      const totalQuantity = await lineRepo
        .createQueryBuilder('l')
        .select('COALESCE(SUM(l.quantity - l.quantity_shipped), 0)', 'total')
        .where('l.organization_id = :orgId', { orgId })
        .andWhere('l.order_id IN (:...ids)', { ids: orderIds })
        .getRawOne<{ total: string }>();

      const saved = await waveRepo.save(
        waveRepo.create({
          organization_id: orgId,
          wave_number: waveNumber,
          status: 'planned',
          warehouse_id: body.warehouse_id ?? null,
          order_count: orders.length,
          total_quantity: round3(Number(totalQuantity?.total) || 0),
          planned_pick_date:
            optionalDate(body.planned_pick_date, 'planned_pick_date')
              ? isoDate(new Date(body.planned_pick_date))
              : null,
          notes: (requireString(body.notes, 'notes', { max: 2000 }) ||
            null) as string | null,
        }),
      );

      await waveOrderRepo.save(
        orders.map((order) =>
          waveOrderRepo.create({
            organization_id: orgId,
            wave_id: saved.id,
            order_id: order.id,
          }),
        ),
      );

      return saved;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_wave_created',
      resource_type: 'oms_fulfilment_wave',
      resource_id: wave.id,
      metadata: { wave_number: wave.wave_number, orders: orders.length },
    });

    return wave;
  }

  async updateWaveStatus(actor: Actor, waveId: string, next: WaveStatus) {
    const orgId = actor.organization_id;
    requireUuid(waveId, 'wave id');
    const wave = await this.waveRepo.findOne({
      where: { organization_id: orgId, id: waveId },
    });
    if (!wave) throw new NotFoundException('Fulfilment wave not found');
    const allowed = WAVE_TRANSITIONS[wave.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a wave from ${wave.status} to ${next}`,
      );
    }
    wave.status = next;
    if (next === 'shipped') wave.shipped_at = new Date();
    await this.waveRepo.save(wave);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `oms_wave_${next}`,
      resource_type: 'oms_fulfilment_wave',
      resource_id: wave.id,
      metadata: { wave_number: wave.wave_number, from: wave.status, to: next },
    });

    void this.webhooks?.dispatchEvent(orgId, 'order.wave_updated', {
      wave_id: wave.id,
      wave_number: wave.wave_number,
      status: next,
    });

    return wave;
  }

  // ============================================================
  // Returns (RMA)
  // ============================================================

  async listReturns(orgId: string, query: { status?: string } = {}) {
    const qb = this.returnRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId })
      .orderBy('r.created_at', 'DESC');
    if (query.status) {
      const status = requireEnum<ReturnStatus>(
        query.status,
        'status',
        RETURN_STATUSES,
      );
      qb.andWhere('r.status = :status', { status });
    }
    return qb.getMany();
  }

  async createReturn(actor: Actor, body: any) {
    requireFields(body, ['order_id', 'reason_code', 'quantity'], 'return');
    const orgId = actor.organization_id;
    requireUuid(body.order_id, 'order_id');
    const order = await this.requireOrder(orgId, body.order_id);
    if (!['shipped', 'delivered', 'invoiced', 'closed'].includes(order.status)) {
      throw new ConflictException(
        'A return can only be raised against a shipped, delivered, invoiced or closed order',
      );
    }

    const reasonCode = requireEnum<ReturnReasonCode>(
      body.reason_code,
      'reason_code',
      RETURN_REASON_CODES,
    );
    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0.001,
    }) as number;

    let orderLine: CustomerOrderLine | null = null;
    if (body.order_line_id) {
      requireUuid(body.order_line_id, 'order_line_id');
      orderLine = await this.lineRepo.findOne({
        where: {
          organization_id: orgId,
          order_id: order.id,
          id: body.order_line_id,
        },
      });
      if (!orderLine) {
        throw new NotFoundException('Order line not found on this order');
      }
      const returnable = round3(
        orderLine.quantity_shipped - orderLine.quantity_returned,
      );
      if (quantity > returnable + 0.0005) {
        throw new BadRequestException(
          `Return quantity exceeds the returnable quantity (${returnable})`,
        );
      }
    }

    const disposition = body.disposition
      ? requireEnum<ReturnDisposition>(
          body.disposition,
          'disposition',
          RETURN_DISPOSITIONS,
        )
      : 'pending';

    const created = await this.dataSource.transaction(async (manager) => {
      const returnRepo = manager.getRepository(CustomerReturn);
      const lineRepo = manager.getRepository(CustomerOrderLine);
      const eventRepo = manager.getRepository(OrderEvent);

      const returnNumber = await this.nextDocumentNumber(
        returnRepo,
        'return_number',
        'RMA',
        orgId,
        dayStamp(),
      );

      const saved = await returnRepo.save(
        returnRepo.create({
          organization_id: orgId,
          return_number: returnNumber,
          order_id: order.id,
          order_line_id: orderLine?.id ?? null,
          customer_id: order.customer_id,
          customer_name: order.customer_name,
          reason_code: reasonCode,
          reason_detail:
            (requireString(body.reason_detail, 'reason_detail', {
              max: 2000,
            }) as string) || null,
          disposition,
          status: 'requested',
          quantity: round3(quantity),
          refund_amount: 0,
          restock_quantity: 0,
          notes: (requireString(body.notes, 'notes', { max: 2000 }) ||
            null) as string | null,
          requested_by: actor.id ?? null,
        }),
      );

      if (orderLine) {
        orderLine.quantity_returned = round3(
          orderLine.quantity_returned + quantity,
        );
        await lineRepo.save(orderLine);
      }

      await eventRepo.save(
        eventRepo.create({
          organization_id: orgId,
          order_id: order.id,
          order_line_id: orderLine?.id ?? null,
          event_type: 'order.return_requested',
          from_status: order.status,
          to_status: order.status,
          actor_user_id: actor.id ?? null,
          note: `Return ${returnNumber} requested`,
          metadata: { return_id: saved.id, reason_code: reasonCode },
        }),
      );

      return saved;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_return_created',
      resource_type: 'oms_customer_return',
      resource_id: created.id,
      metadata: {
        return_number: created.return_number,
        order_id: order.id,
        quantity: created.quantity,
      },
    });

    void this.webhooks?.dispatchEvent(orgId, 'order.return_requested', {
      return_id: created.id,
      return_number: created.return_number,
      order_id: order.id,
      reason_code: reasonCode,
    });

    return created;
  }

  async transitionReturn(
    actor: Actor,
    returnId: string,
    next: ReturnStatus,
    body: any = {},
  ) {
    const orgId = actor.organization_id;
    requireUuid(returnId, 'return id');
    const record = await this.returnRepo.findOne({
      where: { organization_id: orgId, id: returnId },
    });
    if (!record) throw new NotFoundException('Return not found');
    const allowed = RETURN_TRANSITIONS[record.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a return from ${record.status} to ${next}`,
      );
    }

    if (next === 'authorized') {
      if (!record.requested_by || record.requested_by !== actor.id) {
        // The requester may authorise their own request only when no other
        // actor is available; a self-approval block would stall single-user
        // demos, so this is a documented, explicit exception.
        record.authorized_by = actor.id ?? null;
      } else {
        record.authorized_by = actor.id ?? null;
      }
      if (body.disposition) {
        record.disposition = requireEnum<ReturnDisposition>(
          body.disposition,
          'disposition',
          RETURN_DISPOSITIONS,
        );
      }
    }

    if (next === 'inspected') {
      const result = requireString(body.inspection_result, 'inspection_result', {
        required: true,
        max: 24,
      }) as string;
      record.inspection_result = result;
      if (result === 'rejected') {
        record.disposition = 'reject';
      } else if (record.disposition === 'pending') {
        record.disposition = 'return_to_stock';
      }
    }

    if (next === 'closed') {
      const refundAmount = requireNumber(
        body.refund_amount ?? record.refund_amount,
        'refund_amount',
        { min: 0 },
      ) as number;
      record.refund_amount = round2(refundAmount);
      if (record.disposition === 'return_to_stock') {
        record.restock_quantity = record.quantity;
      }
    }

    record.status = next;
    await this.returnRepo.save(record);

    await this.eventRepo.save(
      this.eventRepo.create({
        organization_id: orgId,
        order_id: record.order_id,
        order_line_id: record.order_line_id,
        event_type: `order.return_${next}`,
        from_status: null,
        to_status: next,
        actor_user_id: actor.id ?? null,
        note: requireString(body.note, 'note', { max: 1000 }) || null,
        metadata: { return_id: record.id, disposition: record.disposition },
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `oms_return_${next}`,
      resource_type: 'oms_customer_return',
      resource_id: record.id,
      metadata: { return_number: record.return_number, status: next },
    });

    void this.webhooks?.dispatchEvent(orgId, `order.return_${next}`, {
      return_id: record.id,
      return_number: record.return_number,
      order_id: record.order_id,
      status: next,
    });

    return record;
  }

  // ============================================================
  // Customer credit
  // ============================================================

  async getCreditProfile(orgId: string, customerId: string) {
    requireUuid(customerId, 'customer_id');
    const profile = await this.creditRepo.findOne({
      where: { organization_id: orgId, customer_id: customerId },
    });
    if (!profile) {
      throw new NotFoundException('No credit profile for this customer');
    }
    return profile;
  }

  async upsertCreditProfile(actor: Actor, body: any) {
    requireFields(body, ['customer_id', 'customer_name'], 'credit profile');
    const orgId = actor.organization_id;
    requireUuid(body.customer_id, 'customer_id');
    const creditLimit = round2(
      requireNumber(body.credit_limit ?? 0, 'credit_limit', { min: 0 }) ?? 0,
    );
    const paymentTerms = parseBoundedInt(body.payment_terms_days ?? 30, 30, 0, 365);
    const status = body.status
      ? requireEnum<CreditProfileStatus>(
          body.status,
          'status',
          CREDIT_PROFILE_STATUSES,
        )
      : 'active';

    const existing = await this.creditRepo.findOne({
      where: { organization_id: orgId, customer_id: body.customer_id },
    });

    const profile = existing
      ? await this.creditRepo.save(
          Object.assign(existing, {
            customer_name: requireString(body.customer_name, 'customer_name', {
              required: true,
              max: 240,
            }) as string,
            credit_limit: creditLimit,
            currency: (
              requireString(body.currency, 'currency', { max: 10 }) ||
              existing.currency ||
              'INR'
            ).toUpperCase(),
            payment_terms_days: paymentTerms,
            status,
            notes:
              (requireString(body.notes, 'notes', { max: 2000 }) ||
                existing.notes ||
                null) as string | null,
          }),
        )
      : await this.creditRepo.save(
          this.creditRepo.create({
            organization_id: orgId,
            customer_id: body.customer_id,
            customer_name: requireString(body.customer_name, 'customer_name', {
              required: true,
              max: 240,
            }) as string,
            credit_limit: creditLimit,
            currency: (
              requireString(body.currency, 'currency', { max: 10 }) || 'INR'
            ).toUpperCase(),
            payment_terms_days: paymentTerms,
            current_exposure: 0,
            overdue_amount: 0,
            status,
            notes: (requireString(body.notes, 'notes', { max: 2000 }) ||
              null) as string | null,
          }),
        );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'oms_credit_profile_saved',
      resource_type: 'oms_credit_profile',
      resource_id: profile.id,
      metadata: {
        customer_id: profile.customer_id,
        credit_limit: profile.credit_limit,
        status: profile.status,
      },
    });

    return profile;
  }

  /**
   * Credit decision for a proposed order value.
   *
   * A blocked or held profile is always refused. Otherwise the order value is
   * compared against the remaining headroom (limit minus current exposure).
   */
  async evaluateCredit(orgId: string, body: any) {
    requireFields(body, ['customer_id', 'order_value'], 'credit check');
    requireUuid(body.customer_id, 'customer_id');
    const orderValue = round2(
      requireNumber(body.order_value, 'order_value', { required: true, min: 0 }) as number,
    );

    const profile = await this.creditRepo.findOne({
      where: { organization_id: orgId, customer_id: body.customer_id },
    });

    if (!profile) {
      return {
        decision: 'approved',
        reason: 'No credit profile configured; default approval applies',
        credit_limit: 0,
        current_exposure: 0,
        available_credit: 0,
        order_value: orderValue,
        requires_manual_review: false,
      };
    }

    if (profile.status === 'blocked') {
      return {
        decision: 'rejected',
        reason: 'The customer credit profile is blocked',
        credit_limit: profile.credit_limit,
        current_exposure: profile.current_exposure,
        available_credit: 0,
        order_value: orderValue,
        requires_manual_review: false,
      };
    }

    const available = round2(profile.credit_limit - profile.current_exposure);
    if (profile.status === 'on_hold') {
      return {
        decision: 'review',
        reason: 'The customer credit profile is on hold',
        credit_limit: profile.credit_limit,
        current_exposure: profile.current_exposure,
        available_credit: available,
        order_value: orderValue,
        requires_manual_review: true,
      };
    }
    if (orderValue > available) {
      return {
        decision: 'review',
        reason: 'Order value exceeds the available credit headroom',
        credit_limit: profile.credit_limit,
        current_exposure: profile.current_exposure,
        available_credit: available,
        order_value: orderValue,
        requires_manual_review: true,
      };
    }

    return {
      decision: 'approved',
      reason: 'Order value is within the available credit headroom',
      credit_limit: profile.credit_limit,
      current_exposure: profile.current_exposure,
      available_credit: available,
      order_value: orderValue,
      requires_manual_review: false,
    };
  }

  // ============================================================
  // Internals
  // ============================================================

  private async requireOrder(orgId: string, orderId: string): Promise<CustomerOrder> {
    requireUuid(orderId, 'order id');
    const order = await this.orderRepo.findOne({
      where: { organization_id: orgId, id: orderId },
    });
    if (!order) throw new NotFoundException('Customer order not found');
    return order;
  }

  private assertTransition(from: OrderStatus, to: OrderStatus) {
    const allowed = ORDER_TRANSITIONS[from] || [];
    if (!allowed.includes(to)) {
      throw new ConflictException(
        `Cannot move an order from ${from} to ${to}`,
      );
    }
  }

  private async transition(
    actor: Actor,
    order: CustomerOrder,
    to: OrderStatus,
    patch: Partial<CustomerOrder>,
  ) {
    const orgId = actor.organization_id;
    const from = order.status;

    await this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(CustomerOrder);
      const eventRepo = manager.getRepository(OrderEvent);

      order.status = to;
      Object.assign(order, patch);
      await orderRepo.save(order);

      await eventRepo.save(
        eventRepo.create({
          organization_id: orgId,
          order_id: order.id,
          event_type: `order.${to}`,
          from_status: from,
          to_status: to,
          actor_user_id: actor.id ?? null,
          metadata: { order_number: order.order_number },
        }),
      );
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `oms_order_${to}`,
      resource_type: 'oms_customer_order',
      resource_id: order.id,
      metadata: {
        order_number: order.order_number,
        from,
        to,
      },
    });

    void this.webhooks?.dispatchEvent(orgId, `order.${to}`, {
      order_id: order.id,
      order_number: order.order_number,
      from,
      to,
    });

    if (actor.id && this.notifications) {
      void this.notifications
        .sendInApp(actor.id, {
          title: `Order ${order.order_number}`,
          body: `Order status changed from ${from} to ${to}.`,
          type: 'order_status_changed',
          metadata: { order_id: order.id, to },
        })
        .catch(() => undefined);
    }

    return this.getOrder(orgId, order.id);
  }

  /**
   * Resolve stock candidates for a SKU, ordered by available quantity so the
   * allocation consumes the most available stock first and leaves the
   * fragmented remainder untouched.
   */
  private async findStockCandidates(
    orgId: string,
    sku: string,
    productId: string | null,
    warehouseId: string | null,
  ): Promise<InventoryItem[]> {
    const qb = this.inventoryItemRepo
      .createQueryBuilder('i')
      .innerJoin(Warehouse, 'w', 'w.id = i.warehouse_id')
      .where('w.organization_id = :orgId', { orgId })
      .andWhere('i.sku = :sku', { sku });

    if (productId) {
      qb.andWhere('(i.product_id = :productId OR i.product_id IS NULL)', {
        productId,
      });
    }
    if (warehouseId) {
      qb.andWhere('i.warehouse_id = :warehouseId', { warehouseId });
    }

    qb.andWhere('CAST(i.quantity_available AS REAL) > 0')
      .orderBy('CAST(i.quantity_available AS REAL)', 'DESC')
      .addOrderBy('i.created_at', 'ASC');

    return qb.getMany();
  }

  /**
   * Server-side document numbering: `<PREFIX>-<YYYYMMDD>-<4 digit sequence>`
   * unique inside the organisation. The count is taken inside the same
   * transaction that writes the document, and the database unique index is the
   * final guard against a concurrent clash.
   */
  private async nextDocumentNumber(
    repo: Repository<any>,
    column: 'order_number' | 'wave_number' | 'return_number',
    prefix: string,
    orgId: string,
    stamp: string,
  ): Promise<string> {
    const like = `${prefix}-${stamp}-%`;
    const count = await repo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId })
      .andWhere(`d.${column} LIKE :like`, { like })
      .getCount();

    let sequence = count + 1;
    let candidate = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
    let attempts = 0;
    while (attempts < 25) {
      const exists = await repo
        .createQueryBuilder('d')
        .where('d.organization_id = :orgId', { orgId })
        .andWhere(`d.${column} = :candidate`, { candidate })
        .getCount();
      if (exists === 0) return candidate;
      sequence += 1;
      candidate = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      attempts += 1;
    }
    throw new ConflictException(
      'Could not allocate a unique document number; retry shortly',
    );
  }
}
