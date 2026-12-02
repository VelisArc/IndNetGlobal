import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { InventoryService } from '../inventory/inventory.service';
import {
  SalesOrder,
  SalesOrderItem,
  SalesOrderEvent,
  SalesReturn,
  SalesReturnItem,
  SalesOrderStatus,
  SalesReturnStatus,
  ReturnCondition,
} from './entities/sales-order.entity';
import { SO_TRANSITIONS, computeLineTotal, computeOrderTotals, buildSoNumber, buildRmaNumber, canSoTransition, computeDueDate, fillRate, returnableQuantity, arBucket, AR_BUCKETS, ArBucket } from './sales-order-math.util';

export interface OrderActor {
  id: string;
  organization_id: string;
  role?: string;
  name?: string;
}

export interface CreateOrderInput {
  customer_name: string;
  customer_id?: string;
  customer_email?: string;
  customer_phone?: string;
  currency?: string;
  payment_terms?: string;
  shipping_amount?: number;
  shipping_address?: Record<string, any>;
  billing_address?: Record<string, any>;
  expected_delivery_date?: string;
  notes?: string;
  source?: string;
  items: Array<{
    product_id?: string;
    variant_id?: string;
    item_id?: string;
    sku?: string;
    description: string;
    quantity: number;
    unit_price: number;
    discount_percent?: number;
    tax_percent?: number;
  }>;
}

interface ListFilters {
  status?: string;
  customer?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: string;
  limit?: string;
}

function paginate(filters: { page?: string; limit?: string }, max = 200) {
  const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(filters.limit || '25', 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class SalesOrderService {
  constructor(
    @InjectRepository(SalesOrder)
    private readonly orderRepo: Repository<SalesOrder>,
    @InjectRepository(SalesOrderItem)
    private readonly itemRepo: Repository<SalesOrderItem>,
    @InjectRepository(SalesOrderEvent)
    private readonly eventRepo: Repository<SalesOrderEvent>,
    @InjectRepository(SalesReturn)
    private readonly returnRepo: Repository<SalesReturn>,
    @InjectRepository(SalesReturnItem)
    private readonly returnItemRepo: Repository<SalesReturnItem>,
    private readonly inventory: InventoryService,
  ) {}

  // --------------------------------------------------------------- order reads
  async list(organizationId: string, filters: ListFilters = {}) {
    const { page, limit, skip } = paginate(filters);
    const qb = this.orderRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :org', { org: organizationId });
    if (filters.status) qb.andWhere('o.status = :status', { status: filters.status });
    if (filters.customer)
      qb.andWhere('o.customer_name LIKE :customer', { customer: `%${filters.customer}%` });
    if (filters.q)
      qb.andWhere('(o.so_number LIKE :q OR o.customer_name LIKE :q)', {
        q: `%${filters.q}%`,
      });
    if (filters.from)
      qb.andWhere('o.created_at >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('o.created_at <= :to', { to: new Date(filters.to) });
    qb.skip(skip).take(limit).orderBy('o.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async get(organizationId: string, id: string) {
    const order = await this.orderRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: { items: true, events: true },
    });
    if (!order) throw new NotFoundException('Sales order not found');
    return order;
  }

  private async requireOrder(
    organizationId: string,
    id: string,
  ): Promise<SalesOrder> {
    const order = await this.orderRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: { items: true },
    });
    if (!order) throw new NotFoundException('Sales order not found');
    return order;
  }

  async summary(organizationId: string) {
    const orders = await this.orderRepo.find({
      where: { organization_id: organizationId },
      relations: { items: true },
    });

    const open: SalesOrder[] = orders.filter(
      (o) => !['closed', 'cancelled'].includes(o.status),
    );
    const overdue = open.filter(
      (o) => o.due_date && new Date(o.due_date).getTime() < Date.now(),
    );
    const receivables = open.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const overdueReceivables = overdue.reduce(
      (sum, o) => sum + Number(o.total_amount || 0),
      0,
    );

    const buckets: Record<ArBucket, { orders: number; amount: number }> = {
      current: { orders: 0, amount: 0 },
      '1_30': { orders: 0, amount: 0 },
      '31_60': { orders: 0, amount: 0 },
      '61_90': { orders: 0, amount: 0 },
      '90_plus': { orders: 0, amount: 0 },
    };
    for (const order of open) {
      const bucket = arBucket(order.due_date);
      buckets[bucket].orders += 1;
      buckets[bucket].amount += Number(order.total_amount || 0);
    }

    const byStatus = orders.reduce<Record<string, number>>((acc, o) => {
      acc[o.status] = (acc[o.status] || 0) + 1;
      return acc;
    }, {});

    const shippedLines = orders.flatMap((o) => o.items || []);
    const fill = fillRate(
      shippedLines.map((l) => ({
        quantity: Number(l.quantity),
        quantity_shipped: Number(l.quantity_shipped),
      })),
    );

    return {
      totals: {
        orders: orders.length,
        open: open.length,
        overdue: overdue.length,
        receivables,
        overdueReceivables,
        averageOrderValue:
          orders.length > 0
            ? Number(
                (
                  orders.reduce((s, o) => s + Number(o.total_amount || 0), 0) /
                  orders.length
                ).toFixed(2),
              )
            : 0,
        fillRate: fill,
      },
      byStatus,
      aging: AR_BUCKETS.map((bucket) => ({
        bucket,
        orders: buckets[bucket].orders,
        amount: Number(buckets[bucket].amount.toFixed(2)),
      })),
    };
  }

  // -------------------------------------------------------------- order writes
  async create(actor: OrderActor, input: CreateOrderInput) {
    if (!input?.customer_name)
      throw new BadRequestException('customer_name is required');
    if (!Array.isArray(input.items) || input.items.length === 0)
      throw new BadRequestException('At least one order line is required');

    const lines = input.items.map((line) => {
      const parsed = {
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price),
        discount_percent: Number(line.discount_percent || 0),
        tax_percent: Number(line.tax_percent || 0),
      };
      if (!(parsed.quantity > 0))
        throw new BadRequestException('Every line needs a quantity greater than zero');
      return { line, parsed, total: computeLineTotal(parsed) };
    });

    const totals = computeOrderTotals(
      lines.map((l) => l.parsed),
      Number(input.shipping_amount || 0),
    );
    const sequence = (await this.orderRepo.count()) + 1;
    const now = new Date();

    const order = this.orderRepo.create({
      organization_id: actor.organization_id,
      so_number: buildSoNumber(now, sequence),
      customer_name: input.customer_name,
      customer_id: input.customer_id ?? null,
      customer_email: input.customer_email ?? null,
      customer_phone: input.customer_phone ?? null,
      currency: input.currency || 'INR',
      subtotal: totals.subtotal,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      shipping_amount: totals.shipping_amount,
      total_amount: totals.total_amount,
      payment_terms: input.payment_terms || 'net_30',
      due_date: computeDueDate(now, input.payment_terms || 'net_30'),
      shipping_address: input.shipping_address ?? null,
      billing_address: input.billing_address ?? null,
      expected_delivery_date: input.expected_delivery_date ?? null,
      notes: input.notes ?? null,
      source: input.source || 'manual',
      status: 'draft',
      created_by: actor.id,
      items: lines.map((l) =>
        this.itemRepo.create({
          product_id: l.line.product_id ?? null,
          variant_id: l.line.variant_id ?? null,
          item_id: l.line.item_id ?? null,
          sku: l.line.sku ?? null,
          description: l.line.description,
          quantity: l.parsed.quantity,
          unit_price: l.parsed.unit_price,
          discount_percent: l.parsed.discount_percent,
          tax_percent: l.parsed.tax_percent,
          total_price: l.total,
          quantity_allocated: 0,
          quantity_shipped: 0,
          quantity_returned: 0,
          status: 'pending',
        }),
      ),
    } as any);

    const saved = await this.orderRepo.save(order as any);
    await this.recordEvent(saved.id, actor, 'created', `Order ${saved.so_number} created`);
    return this.get(actor.organization_id, saved.id);
  }

  async update(actor: OrderActor, id: string, input: Partial<CreateOrderInput>) {
    const order = await this.requireOrder(actor.organization_id, id);
    if (order.status !== 'draft')
      throw new BadRequestException('Only draft orders can be edited');

    if (input.items && input.items.length) {
      // Replace the line set: draft orders are not yet reserved against stock.
      await this.itemRepo.delete({ sales_order_id: order.id });
      const lines = input.items.map((line) => {
        const parsed = {
          quantity: Number(line.quantity),
          unit_price: Number(line.unit_price),
          discount_percent: Number(line.discount_percent || 0),
          tax_percent: Number(line.tax_percent || 0),
        };
        return { line, parsed, total: computeLineTotal(parsed) };
      });
      const totals = computeOrderTotals(
        lines.map((l) => l.parsed),
        Number(input.shipping_amount ?? order.shipping_amount ?? 0),
      );
      Object.assign(order, {
        subtotal: totals.subtotal,
        discount_amount: totals.discount_amount,
        tax_amount: totals.tax_amount,
        shipping_amount: totals.shipping_amount,
        total_amount: totals.total_amount,
      });
      order.items = lines.map((l) =>
        this.itemRepo.create({
          sales_order_id: order.id,
          product_id: l.line.product_id ?? null,
          variant_id: l.line.variant_id ?? null,
          item_id: l.line.item_id ?? null,
          sku: l.line.sku ?? null,
          description: l.line.description,
          quantity: l.parsed.quantity,
          unit_price: l.parsed.unit_price,
          discount_percent: l.parsed.discount_percent,
          tax_percent: l.parsed.tax_percent,
          total_price: l.total,
          status: 'pending',
        } as any),
      ) as any;
    }

    const contactFields = [
      'customer_name',
      'customer_id',
      'customer_email',
      'customer_phone',
      'payment_terms',
      'shipping_address',
      'billing_address',
      'expected_delivery_date',
      'notes',
    ] as const;
    for (const field of contactFields) {
      if (input[field] !== undefined) (order as any)[field] = input[field];
    }
    if (input.payment_terms)
      order.due_date = computeDueDate(new Date(), input.payment_terms);

    await this.orderRepo.save(order as any);
    await this.recordEvent(id, actor, 'updated', 'Order details updated');
    return this.get(actor.organization_id, id);
  }

  // ------------------------------------------------------------- state machine
  private async transition(
    actor: OrderActor,
    id: string,
    to: SalesOrderStatus,
    message: string,
    metadata?: Record<string, any>,
  ): Promise<SalesOrder> {
    const order = await this.requireOrder(actor.organization_id, id);
    if (!canSoTransition(order.status, to))
      throw new BadRequestException(
        `Cannot move order ${order.so_number} from ${order.status} to ${to}`,
      );
    order.status = to;
    const now = new Date();
    if (to === 'confirmed') order.confirmed_at = now;
    if (to === 'shipped' || to === 'partially_shipped') order.shipped_at = now;
    if (to === 'delivered') order.delivered_at = now;
    if (to === 'invoiced') order.invoiced_at = now;
    const saved = await this.orderRepo.save(order);
    await this.recordEvent(id, actor, `status:${to}`, message, metadata);
    return saved;
  }

  async confirm(actor: OrderActor, id: string) {
    const order = await this.requireOrder(actor.organization_id, id);
    let reserved = 0;
    for (const line of order.items || []) {
      if (!line.item_id) continue;
      try {
        await this.inventory.reserveStock(
          actor.organization_id,
          line.item_id,
          Number(line.quantity),
          order.so_number,
          'sales_order',
          actor.id,
        );
        line.quantity_allocated = Number(line.quantity);
        line.status = 'allocated';
        reserved += 1;
      } catch {
        // A line without reservable stock stays pending; the order still
        // confirms so purchasing can chase the shortage explicitly.
        line.status = 'pending';
      }
      await this.itemRepo.save(line);
    }
    const saved = await this.transition(
      actor,
      id,
      'confirmed',
      `Order confirmed${reserved ? ` with ${reserved} line(s) reserved` : ''}`,
      { reserved },
    );
    return saved;
  }

  async hold(actor: OrderActor, id: string) {
    const order = await this.requireOrder(actor.organization_id, id);
    for (const line of order.items || []) {
      if (line.item_id && Number(line.quantity_allocated) > 0) {
        await this.inventory.releaseReservation(
          actor.organization_id,
          line.item_id,
          Number(line.quantity_allocated),
          order.so_number,
          actor.id,
        );
        line.quantity_allocated = 0;
        line.status = 'pending';
        await this.itemRepo.save(line);
      }
    }
    return this.transition(actor, id, 'on_hold', 'Order placed on hold');
  }

  async resume(actor: OrderActor, id: string) {
    return this.transition(actor, id, 'confirmed', 'Order resumed from hold');
  }

  async ship(
    actor: OrderActor,
    id: string,
    body: { carrier?: string; tracking_number?: string; lines?: Array<{ item_id: string; quantity: number }> } = {},
  ) {
    const order = await this.requireOrder(actor.organization_id, id);
    const shippedLines =
      body.lines && body.lines.length
        ? body.lines
        : (order.items || []).map((line) => ({
            item_id: line.item_id as string,
            quantity: Number(line.quantity),
          }));

    for (const shipment of shippedLines) {
      if (!shipment.item_id) continue;
      const line = (order.items || []).find((l) => l.id === shipment.item_id);
      if (!line) continue;
      const quantity = Math.min(Number(shipment.quantity), Number(line.quantity));
      try {
        await this.inventory.recordStockMovement(
          {
            item_id: line.item_id,
            movement_type: 'outbound',
            quantity,
            reference: order.so_number,
            reference_type: 'sales_order',
            notes: `Shipment for sales order ${order.so_number}`,
            performed_by: actor.id,
          } as any,
          actor.id,
          actor.organization_id,
        );
      } catch {
        // Movement failures are reported on the event timeline rather than
        // aborting the whole shipment.
        await this.recordEvent(
          id,
          actor,
          'shipment_warning',
          `Stock movement failed for line ${line.sku || line.id}`,
        );
      }
      line.quantity_shipped = Number(line.quantity_shipped) + quantity;
      line.quantity_allocated = Math.max(
        0,
        Number(line.quantity_allocated) - quantity,
      );
      line.status = line.quantity_shipped >= Number(line.quantity) ? 'shipped' : 'pending';
      await this.itemRepo.save(line);
    }

    const allShipped = (order.items || []).every(
      (l) => Number(l.quantity_shipped) >= Number(l.quantity),
    );
    if (order.carrier || body.carrier) order.carrier = body.carrier ?? order.carrier;
    if (order.tracking_number || body.tracking_number)
      order.tracking_number = body.tracking_number ?? order.tracking_number;
    await this.orderRepo.save(order as any);

    return this.transition(
      actor,
      id,
      allShipped ? 'shipped' : 'partially_shipped',
      allShipped ? 'Order fully shipped' : 'Order partially shipped',
      { shippedLines },
    );
  }

  async deliver(actor: OrderActor, id: string) {
    return this.transition(actor, id, 'delivered', 'Order delivered to customer');
  }

  async invoice(
    actor: OrderActor,
    id: string,
    body: { invoice_number: string; notes?: string },
  ) {
    if (!body?.invoice_number)
      throw new BadRequestException('invoice_number is required');
    const order = await this.requireOrder(actor.organization_id, id);
    order.invoice_number = body.invoice_number;
    if (body.notes) order.notes = body.notes;
    await this.orderRepo.save(order as any);
    return this.transition(
      actor,
      id,
      'invoiced',
      `Order invoiced as ${body.invoice_number}`,
      { invoice_number: body.invoice_number },
    );
  }

  async close(actor: OrderActor, id: string) {
    return this.transition(actor, id, 'closed', 'Order closed');
  }

  async cancel(actor: OrderActor, id: string, reason?: string) {
    const order = await this.requireOrder(actor.organization_id, id);
    for (const line of order.items || []) {
      if (line.item_id && Number(line.quantity_allocated) > 0) {
        await this.inventory.releaseReservation(
          actor.organization_id,
          line.item_id,
          Number(line.quantity_allocated),
          order.so_number,
          actor.id,
        );
        line.quantity_allocated = 0;
        line.status = 'cancelled';
        await this.itemRepo.save(line);
      }
    }
    return this.transition(actor, id, 'cancelled', reason || 'Order cancelled');
  }

  async addNote(actor: OrderActor, id: string, note: string) {
    if (!note || !note.trim()) throw new BadRequestException('note is required');
    await this.requireOrder(actor.organization_id, id);
    await this.recordEvent(id, actor, 'note', note.trim());
    return this.get(actor.organization_id, id);
  }

  private async recordEvent(
    orderId: string,
    actor: OrderActor,
    type: string,
    message: string,
    metadata?: Record<string, any>,
  ) {
    await this.eventRepo.save(
      this.eventRepo.create({
        organization_id: actor.organization_id,
        sales_order_id: orderId,
        type,
        message,
        actor_id: actor.id,
        actor_name: actor.name ?? null,
        metadata: metadata ?? null,
      } as any),
    );
  }

  // ------------------------------------------------------------------- returns
  async listReturns(
    organizationId: string,
    filters: { status?: string; sales_order_id?: string; page?: string; limit?: string } = {},
  ) {
    const { page, limit, skip } = paginate(filters);
    const qb = this.returnRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org: organizationId });
    if (filters.status) qb.andWhere('r.status = :status', { status: filters.status });
    if (filters.sales_order_id)
      qb.andWhere('r.sales_order_id = :so', { so: filters.sales_order_id });
    qb.skip(skip).take(limit).orderBy('r.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getReturn(organizationId: string, id: string) {
    const ret = await this.returnRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: { items: true },
    });
    if (!ret) throw new NotFoundException('Return not found');
    return ret;
  }

  async returnSummary(organizationId: string) {
    const returns = await this.returnRepo.find({
      where: { organization_id: organizationId },
      relations: { items: true },
    });
    const byStatus = returns.reduce<Record<string, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});
    const refunded = returns
      .filter((r) => r.status === 'refunded' || Number(r.refund_amount) > 0)
      .reduce((s, r) => s + Number(r.refund_amount || 0), 0);
    const pending = returns.filter((r) =>
      ['requested', 'approved', 'received'].includes(r.status),
    );
    return {
      totals: {
        returns: returns.length,
        pending: pending.length,
        refundedAmount: refunded,
        returnUnits: returns.reduce(
          (s, r) => s + (r.items || []).reduce((q, i) => q + Number(i.quantity || 0), 0),
          0,
        ),
      },
      byStatus,
    };
  }

  async createReturn(
    actor: OrderActor,
    body: {
      sales_order_id: string;
      reason: string;
      notes?: string;
      items: Array<{
        sales_order_item_id: string;
        quantity: number;
        condition: ReturnCondition;
      }>;
    },
  ) {
    if (!body?.sales_order_id || !body?.reason)
      throw new BadRequestException('sales_order_id and reason are required');
    if (!Array.isArray(body.items) || body.items.length === 0)
      throw new BadRequestException('At least one return line is required');

    const order = await this.requireOrder(actor.organization_id, body.sales_order_id);
    const lines: SalesReturnItem[] = [];
    let refund = 0;

    for (const request of body.items) {
      const line = (order.items || []).find((l) => l.id === request.sales_order_item_id);
      if (!line) throw new BadRequestException('Order line not found');
      const available = returnableQuantity({
        quantity_shipped: Number(line.quantity_shipped),
        quantity_returned: Number(line.quantity_returned),
      });
      const quantity = Number(request.quantity);
      if (!(quantity > 0)) throw new BadRequestException('Return quantity must be positive');
      if (quantity > available)
        throw new BadRequestException(
          `Only ${available} unit(s) of ${line.sku || line.description} can be returned`,
        );
      const item = this.returnItemRepo.create({
        sales_order_item_id: line.id,
        sku: line.sku ?? null,
        description: line.description,
        quantity,
        condition: (request.condition || 'resellable') as any,
        restocked: false,
      });
      lines.push(item);
      refund += Number(line.unit_price) * quantity;
    }

    const sequence = (await this.returnRepo.count()) + 1;
    const ret = this.returnRepo.create({
      organization_id: actor.organization_id,
      return_number: buildRmaNumber(new Date(), sequence),
      sales_order_id: order.id,
      customer_name: order.customer_name,
      status: 'requested',
      reason: body.reason,
      refund_amount: Number(refund.toFixed(2)),
      requested_by: actor.id,
      notes: body.notes ?? null,
      items: lines,
    } as any);
    const saved = await this.returnRepo.save(ret as any);
    await this.recordEvent(
      order.id,
      actor,
      'return_requested',
      `Return ${saved.return_number} requested`,
      { return_id: saved.id },
    );
    return this.getReturn(actor.organization_id, saved.id);
  }

  private async moveReturn(
    actor: OrderActor,
    id: string,
    to: SalesReturnStatus,
    message: string,
    metadata?: Record<string, any>,
  ) {
    const ret = await this.getReturn(actor.organization_id, id);
    ret.status = to;
    const now = new Date();
    if (to === 'approved') {
      ret.approved_by = actor.id;
      ret.approved_at = now;
    }
    if (to === 'received') ret.received_at = now;
    if (to === 'refunded') ret.refunded_at = now;
    const saved = await this.returnRepo.save(ret);
    if (ret.sales_order_id)
      await this.recordEvent(
        ret.sales_order_id,
        actor,
        `return:${to}`,
        message,
        metadata,
      );
    return saved;
  }

  async approveReturn(actor: OrderActor, id: string) {
    return this.moveReturn(actor, id, 'approved', 'Return approved');
  }

  async rejectReturn(actor: OrderActor, id: string, reason: string) {
    if (!reason) throw new BadRequestException('A rejection reason is required');
    return this.moveReturn(actor, id, 'rejected', `Return rejected: ${reason}`, { reason });
  }

  async receiveReturn(actor: OrderActor, id: string, body: { restock?: boolean } = {}) {
    const ret = await this.getReturn(actor.organization_id, id);
    const shouldRestock = body.restock !== false;
    for (const item of ret.items || []) {
      // Resellable goods re-enter stock; everything else is quarantined by the
      // quality team and never silently counted as available.
      if (shouldRestock && item.condition === 'resellable' && !item.restocked) {
        const orderLine = await this.itemRepo.findOne({
          where: { id: item.sales_order_item_id },
        });
        if (orderLine?.item_id) {
          const reason = `Return ${ret.return_number} restocked`;
          const inventoryItem = await this.inventory.getInventoryItemById(
            orderLine.item_id,
            actor.organization_id,
          );
          if (inventoryItem?.warehouse_id) {
            await this.inventory.createStockAdjustment(
              {
                warehouse_id: inventoryItem.warehouse_id,
                adjustments: [
                  {
                    item_id: orderLine.item_id,
                    quantity_change: Number(item.quantity),
                    reason,
                  },
                ],
                reason,
                adjustment_type: 'return',
                performed_by: actor.id,
              } as any,
              actor.id,
              actor.organization_id,
            );
          }
        }
        item.restocked = true;
        await this.returnItemRepo.save(item);
      }
      // Mirror the returned quantity back onto the originating order line so
      // fill rate and returnable quantity stay correct.
      const orderLine = await this.itemRepo.findOne({
        where: { id: item.sales_order_item_id },
      });
      if (orderLine) {
        orderLine.quantity_returned =
          Number(orderLine.quantity_returned) + Number(item.quantity);
        await this.itemRepo.save(orderLine);
      }
    }
    return this.moveReturn(actor, id, 'received', 'Returned goods received');
  }

  async refundReturn(actor: OrderActor, id: string, body: { amount?: number; method?: string } = {}) {
    const ret = await this.getReturn(actor.organization_id, id);
    if (body.amount !== undefined) ret.refund_amount = Number(body.amount);
    if (body.method) ret.refund_method = body.method;
    await this.returnRepo.save(ret);
    return this.moveReturn(actor, id, 'refunded', 'Refund issued', {
      amount: body.amount,
      method: body.method,
    });
  }

  async closeReturn(actor: OrderActor, id: string) {
    return this.moveReturn(actor, id, 'closed', 'Return closed');
  }

  async cancelReturn(actor: OrderActor, id: string) {
    const ret = await this.getReturn(actor.organization_id, id);
    for (const item of ret.items || []) {
      if (item.restocked) {
        const orderLine = await this.itemRepo.findOne({
          where: { id: item.sales_order_item_id },
        });
        if (orderLine?.item_id) {
          const reason = `Return ${ret.return_number} cancelled`;
          const inventoryItem = await this.inventory.getInventoryItemById(
            orderLine.item_id,
            actor.organization_id,
          );
          if (inventoryItem?.warehouse_id) {
            await this.inventory.createStockAdjustment(
              {
                warehouse_id: inventoryItem.warehouse_id,
                adjustments: [
                  {
                    item_id: orderLine.item_id,
                    quantity_change: -Number(item.quantity),
                    reason,
                  },
                ],
                reason,
                adjustment_type: 'return',
                performed_by: actor.id,
              } as any,
              actor.id,
              actor.organization_id,
            );
          }
        }
        item.restocked = false;
        await this.returnItemRepo.save(item);
      }
    }
    return this.moveReturn(actor, id, 'cancelled', 'Return cancelled');
  }
}