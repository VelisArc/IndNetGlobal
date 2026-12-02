// Backwards-compatible name for the procurement order line entity.
//
// Several newer modules (autonomous procurement, spend intelligence) refer to
// the line entity as `PurchaseOrderItem` while the procurement module models it
// as `OrderItem`. They are the same table and the same TypeORM metadata, so
// this module re-exports the class under the alternate name instead of
// declaring a second entity over `procurement_order_items`.
export { OrderItem as PurchaseOrderItem } from './order-item.entity';
