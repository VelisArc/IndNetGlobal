import { EntityManager } from 'typeorm';
import { VariantStockEvent, VariantStockEventType } from './entities/variant-stock-event.entity';

/** Call in the same transaction as the stock write, after locking the product. */
export async function recordVariantStockEvent(manager: EntityManager, event: {
  organization_id: string; product_id: string; variant_id: string;
  type: VariantStockEventType; quantity_before: number; quantity_after: number;
  order_id?: string | null; actor_user_id?: string | null;
}) {
  const repo = manager.getRepository(VariantStockEvent);
  const last = await repo.findOne({ where: { variant_id: event.variant_id }, order: { sequence: 'DESC' } });
  return repo.save(repo.create({ ...event, sequence: (last?.sequence || 0) + 1,
    quantity_change: event.quantity_after - event.quantity_before,
    order_id: event.order_id || null, actor_user_id: event.actor_user_id || null }));
}
