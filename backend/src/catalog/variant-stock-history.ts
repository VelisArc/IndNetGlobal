import { EntityManager } from 'typeorm';
import { ConflictException } from '@nestjs/common';
import { VariantStockEvent, VariantStockEventType } from './entities/variant-stock-event.entity';

/** Call in the same transaction as the stock write, after locking the product. */
export async function recordVariantStockEvent(manager: EntityManager, event: {
  organization_id: string; product_id: string; variant_id: string;
  type: VariantStockEventType; quantity_before: number; quantity_after: number;
  order_id?: string | null; actor_user_id?: string | null; reason?: string | null;
}) {
  const repo = manager.getRepository(VariantStockEvent);
  let last = await repo.findOne({ where: { variant_id: event.variant_id }, order: { sequence: 'DESC' } });
  if (!last && event.type !== 'opening') {
    last = await repo.save(repo.create({ organization_id: event.organization_id, product_id: event.product_id,
      variant_id: event.variant_id, sequence: 1, type: 'opening', quantity_before: 0,
      quantity_after: event.quantity_before, quantity_change: event.quantity_before }));
  }
  if (last && Number(last.quantity_after) !== event.quantity_before)
    throw new ConflictException('Variant stock differs from its history. Reconcile the stock balance before continuing.');
  return repo.save(repo.create({ ...event, sequence: (last?.sequence || 0) + 1,
    quantity_change: event.quantity_after - event.quantity_before,
    order_id: event.order_id || null, actor_user_id: event.actor_user_id || null, reason: event.reason || null }));
}
