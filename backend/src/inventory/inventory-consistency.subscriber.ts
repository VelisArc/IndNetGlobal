import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntitySubscriberInterface, UpdateEvent } from 'typeorm';
import { InventoryItem } from './entities';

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
  }
}
