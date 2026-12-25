import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntitySubscriberInterface, UpdateEvent } from 'typeorm';
import { InventoryItem, InventoryLot, InventoryMovement } from './entities';
import { stockUnits } from '../utils/quantity.util';
import {
  InboundPlan,
  OPEN_INBOUND_STATUSES,
} from '../inbound/entities/inbound.entity';

/** TypeORM's VersionColumn increments versions but save() does not compare them.
 * Lock and compare before entity saves, preventing stale movement/reservation
 * writers from overwriting a reconciled physical count or a newer stock update.
 */
@Injectable()
export class InventoryConsistencySubscriber implements EntitySubscriberInterface<InventoryItem> {
  constructor(private readonly db: DataSource) {
    db.subscribers.push(this);
  }
  listenTo() {
    return InventoryItem;
  }
  async beforeUpdate(event: UpdateEvent<InventoryItem>) {
    // QueryBuilder updates have no databaseEntity and must carry their own
    // conditional version predicate (as the stocktake apply operation does).
    if (
      !event.databaseEntity ||
      !event.entity?.id ||
      event.entity.version === undefined
    )
      return;
    const query = event.manager
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.id = :id', { id: event.entity.id });
    if (this.db.options.type === 'postgres') {
      if (!event.queryRunner.isTransactionActive)
        throw new ConflictException(
          'Inventory entity saves must run inside a transaction',
        );
      query.setLock('pessimistic_write');
    }
    const current = await query.getOne();
    if (!current || Number(current.version) !== Number(event.entity.version))
      throw new ConflictException(
        'Stock changed concurrently. Refresh the item and retry.',
      );
    if (event.entity.quantity_on_hand !== undefined &&
        stockUnits(event.entity.quantity_on_hand) < stockUnits(current.quantity_on_hand)) {
      const row = await event.manager.getRepository(InventoryLot).createQueryBuilder('lot')
        .select('COALESCE(SUM(lot.quantity), 0)', 'quantity').where('lot.item_id = :id', { id: current.id }).getRawOne();
      if (stockUnits(row.quantity) > stockUnits(event.entity.quantity_on_hand)) {
        throw new ConflictException('Stock reduction would consume tracked lots. Issue stock from its lot first.');
      }
    }
    if (
      event.entity.is_active === false &&
      current.is_active
    ) {
      if (stockUnits(current.quantity_reserved) > 0) {
        throw new ConflictException('Release reserved stock before deactivating this item');
      }
      const transfers = await event.manager.getRepository(InventoryMovement).count({
        where: { item_id: current.id, reference_type: 'transfer_order', status: 'in_transit' },
      });
      if (transfers) throw new ConflictException('Receive open transfers before deactivating this item');
      if (!this.db.hasMetadata(InboundPlan)) return;
      const open = await event.manager
        .getRepository(InboundPlan)
        .createQueryBuilder('plan')
        .where('plan.item_id = :id AND plan.status IN (:...statuses)', {
          id: current.id,
          statuses: OPEN_INBOUND_STATUSES,
        })
        .getCount();
      if (open)
        throw new ConflictException(
          'Cancel or receive open incoming stock plans before deactivating this item',
        );
    }
  }
}
