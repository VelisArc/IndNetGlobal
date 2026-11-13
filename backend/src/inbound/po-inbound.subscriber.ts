import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntitySubscriberInterface, UpdateEvent } from 'typeorm';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InboundPlan, OPEN_INBOUND_STATUSES } from './entities/inbound.entity';

/** Prevent existing single-order workflows from abandoning incoming stock. */
@Injectable()
export class PoInboundSubscriber implements EntitySubscriberInterface<PurchaseOrder> {
  constructor(private readonly db: DataSource) {
    db.subscribers.push(this);
  }
  listenTo() {
    return PurchaseOrder;
  }
  async beforeUpdate(event: UpdateEvent<PurchaseOrder>) {
    if (!event.databaseEntity || !event.entity?.id || !event.entity.status)
      return;
    const query = event.manager
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.id = :id', { id: event.entity.id });
    if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    const current = await query.getOne();
    if (!current)
      throw new ConflictException('Purchase order no longer exists');
    const terminal = ['received', 'closed', 'cancelled', 'rejected'];
    if (
      terminal.includes(current.status) &&
      event.entity.status !== current.status
    ) {
      // Receiving -> closed is a legitimate existing transition.
      if (!(current.status === 'received' && event.entity.status === 'closed'))
        throw new ConflictException(
          'Purchase-order status changed. Refresh before saving.',
        );
    }
    if (
      terminal.includes(event.entity.status) &&
      current.status !== event.entity.status
    ) {
      const pending = await event.manager
        .getRepository(InboundPlan)
        .createQueryBuilder('plan')
        .where('plan.purchase_order_id = :id AND plan.status IN (:...open)', {
          id: current.id,
          open: OPEN_INBOUND_STATUSES,
        })
        .getCount();
      if (pending)
        throw new ConflictException(
          'Receive or cancel open incoming stock plans before closing, cancelling or directly receiving this purchase order',
        );
    }
  }
}
