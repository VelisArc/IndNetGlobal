import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Product } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { VariantStockEvent } from '../catalog/entities/variant-stock-event.entity';
import { recordVariantStockEvent } from '../catalog/variant-stock-history';
import { coordinatedTransaction } from '../utils/database-transaction';
import { requireString, requireUuid } from '../utils/validation.util';
import { MarketplaceOrder } from './entities/marketplace-order.entity';
import { MarketplaceVariantReturn } from './entities/marketplace-variant-return.entity';

@Injectable()
export class MarketplaceVariantReturnsService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private async order(manager: EntityManager, org: string, id: string, lock = false) {
    if (!org) throw new NotFoundException('Order not found');
    const order = await manager.getRepository(MarketplaceOrder).findOne({
      where: { id, seller_org_id: org },
      ...(lock && manager.connection.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  private async balance(manager: EntityManager, order: MarketplaceOrder) {
    const receipts = manager.getRepository(MarketplaceVariantReturn);
    const { total } = await receipts.createQueryBuilder('r').select('COALESCE(SUM(r.quantity), 0)', 'total')
      .where('r.order_id = :id', { id: order.id }).getRawOne();
    const returned = Number(total);
    const events = order.variant_id ? await manager.getRepository(VariantStockEvent).find({
      where: { order_id: order.id, variant_id: order.variant_id, product_id: order.product_id },
      select: ['type', 'quantity_change'],
    }) : [];
    const reserved = events.filter(e => e.type === 'reservation');
    const eligible = ['shipped', 'delivered', 'refunded'].includes(order.status) &&
      !!order.variant_id && reserved.length === 1 && Number(reserved[0].quantity_change) === -Number(order.quantity) &&
      !events.some(e => e.type === 'release') &&
      events.filter(e => e.type === 'return').reduce((sum, e) => sum + Number(e.quantity_change), 0) === returned;
    return { returned, remaining: Math.max(0, Number(order.quantity) - returned), eligible };
  }

  async history(org: string, id: string, page: number) {
    const manager = this.db.manager;
    const order = await this.order(manager, org, id);
    const balance = await this.balance(manager, order);
    const [items, total] = await manager.getRepository(MarketplaceVariantReturn).findAndCount({
      where: { order_id: id, seller_org_id: org }, order: { created_at: 'DESC', id: 'DESC' },
      take: 50, skip: (page - 1) * 50,
    });
    return { ...balance, items, total, page, pages: Math.max(1, Math.ceil(total / 50)) };
  }

  async receive(org: string, actor: string, id: string, input: {
    request_id?: string; quantity?: number; reason?: string;
  }) {
    if (!actor) throw new BadRequestException('Actor required');
    const rawRequestId = input?.request_id;
    requireUuid(rawRequestId, 'request_id');
    const requestId = rawRequestId.toLowerCase();
    const reason = requireString(input?.reason, 'reason', { required: true, min: 1, max: 2000 })!;
    const quantity = input?.quantity;
    if (!Number.isSafeInteger(quantity) || quantity! < 1 || quantity! > 2147483647)
      throw new BadRequestException('Quantity must be a positive integer');
    return coordinatedTransaction(this.db.manager, async manager => {
      const order = await this.order(manager, org, id, true);
      const receipts = manager.getRepository(MarketplaceVariantReturn);
      const existing = await receipts.findOneBy({ order_id: id, request_id: requestId });
      if (existing) {
        if (existing.quantity !== quantity || existing.reason !== reason)
          throw new ConflictException('Return request ID was used with different details');
        return { receipt: existing, replay: true };
      }
      const balance = await this.balance(manager, order);
      if (!balance.eligible) throw new ConflictException('This order has no eligible outstanding variant reservation');
      if (quantity! > balance.remaining) throw new ConflictException('Return exceeds the outstanding order quantity');
      const product = await manager.getRepository(Product).findOne({
        where: { id: order.product_id, organization_id: org },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      const variants = manager.getRepository(ProductVariant);
      const variant = product && await variants.findOneBy({ id: order.variant_id!, product_id: order.product_id });
      if (!variant) throw new ConflictException('The ordered variant is unavailable');
      const before = Number(variant.stock_quantity);
      if (!Number.isSafeInteger(before) || before < 0 || before + quantity! > 2147483647)
        throw new ConflictException('Variant stock balance is invalid');
      variant.stock_quantity = before + quantity!;
      await variants.save(variant);
      const receipt = await receipts.save(receipts.create({
        order_id: id, seller_org_id: org, product_id: order.product_id, variant_id: variant.id,
        request_id: requestId, quantity: quantity!, reason, actor_user_id: actor,
      }));
      await recordVariantStockEvent(manager, {
        organization_id: org, product_id: order.product_id, variant_id: variant.id, type: 'return',
        quantity_before: before, quantity_after: variant.stock_quantity, order_id: id, actor_user_id: actor,
      });
      await this.audit.log({ organization_id: org, actor_user_id: actor,
        action: 'marketplace.variant_return_received', resource_type: 'marketplace_order', resource_id: id,
        metadata: { receipt_id: receipt.id, quantity, variant_id: variant.id } }, manager);
      return { receipt, replay: false };
    });
  }
}
