import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export type SalesOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'partially_shipped'
  | 'shipped'
  | 'delivered'
  | 'invoiced'
  | 'closed'
  | 'cancelled'
  | 'on_hold';

export type SalesOrderItemStatus =
  | 'pending'
  | 'allocated'
  | 'shipped'
  | 'returned'
  | 'cancelled';

export type SalesReturnStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'received'
  | 'refunded'
  | 'closed'
  | 'cancelled';

export type ReturnCondition = 'resellable' | 'quarantine' | 'damaged' | 'scrap';

/**
 * Order-to-cash: a customer sales order with stock reservation on confirm,
 * outbound stock movement on ship, invoicing and AR tracking.
 */
@Entity('sales_orders')
@Index(['organization_id', 'status', 'created_at'])
@Index(['organization_id', 'so_number'], { unique: true })
@Index(['organization_id', 'customer_name'])
export class SalesOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 40 })
  so_number: string;

  @Column({ length: 300 })
  customer_name: string;

  @Column({ length: 100, nullable: true })
  customer_id: string;

  @Column({ length: 200, nullable: true })
  customer_email: string;

  @Column({ length: 30, nullable: true })
  customer_phone: string;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: SalesOrderStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  discount_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  shipping_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 30, default: 'net_30' })
  payment_terms: string;

  @Column({ type: Date, nullable: true })
  due_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  billing_address: Record<string, any>;

  @Column({ type: Date, nullable: true })
  expected_delivery_date: string;

  @Column({ type: Date, nullable: true })
  confirmed_at: Date;

  @Column({ type: Date, nullable: true })
  shipped_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  invoiced_at: Date;

  @Column({ length: 100, nullable: true })
  invoice_number: string;

  @Column({ length: 100, nullable: true })
  tracking_number: string;

  @Column({ length: 100, nullable: true })
  carrier: string;

  @Column({ length: 30, default: 'manual' })
  source: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @OneToMany(() => SalesOrderItem, (item) => item.sales_order, { cascade: true })
  items: SalesOrderItem[];

  @OneToMany(() => SalesOrderEvent, (event) => event.sales_order)
  events: SalesOrderEvent[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sales_order_items')
@Index(['sales_order_id'])
export class SalesOrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sales_order_id: string;

  @Column({ length: 100, nullable: true })
  product_id: string;

  @Column({ length: 100, nullable: true })
  variant_id: string;

  @Column({ type: 'uuid', nullable: true })
  item_id: string; // inventory item used for reservation / outbound movement

  @Column({ length: 100, nullable: true })
  sku: string;

  @Column({ length: 300 })
  description: string;

  @Column('decimal', { precision: 15, scale: 4 })
  quantity: number;

  @Column('decimal', { precision: 15, scale: 2 })
  unit_price: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  discount_percent: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  tax_percent: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_price: number;

  @Column('decimal', { precision: 15, scale: 4, default: 0 })
  quantity_allocated: number;

  @Column('decimal', { precision: 15, scale: 4, default: 0 })
  quantity_shipped: number;

  @Column('decimal', { precision: 15, scale: 4, default: 0 })
  quantity_returned: number;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: SalesOrderItemStatus;

  @ManyToOne(() => SalesOrder, (so) => so.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sales_order_id' })
  sales_order: SalesOrder;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** Append-only timeline for a sales order (status changes, shipments, notes). */
@Entity('sales_order_events')
@Index(['sales_order_id', 'created_at'])
@Index(['organization_id', 'type'])
export class SalesOrderEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  sales_order_id: string;

  @Column({ length: 60 })
  type: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'uuid', nullable: true })
  actor_id: string;

  @Column({ length: 200, nullable: true })
  actor_name: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => SalesOrder, (so) => so.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sales_order_id' })
  sales_order: SalesOrder;

  @CreateDateColumn()
  created_at: Date;
}

/** Customer return (RMA) against a shipped/delivered sales order. */
@Entity('sales_returns')
@Index(['organization_id', 'status', 'created_at'])
@Index(['organization_id', 'return_number'], { unique: true })
@Index(['sales_order_id'])
export class SalesReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 40 })
  return_number: string;

  @Column({ type: 'uuid' })
  sales_order_id: string;

  @Column({ length: 300 })
  customer_name: string;

  @Column({ type: 'varchar', length: 30, default: 'requested' })
  status: SalesReturnStatus;

  @Column({ length: 60 })
  reason: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ length: 30, nullable: true })
  refund_method: string;

  @Column({ type: 'uuid', nullable: true })
  requested_by: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: Date, nullable: true })
  received_at: Date;

  @Column({ type: Date, nullable: true })
  refunded_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @OneToMany(() => SalesReturnItem, (item) => item.sales_return, { cascade: true })
  items: SalesReturnItem[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sales_return_items')
@Index(['return_id'])
export class SalesReturnItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @Column({ type: 'uuid' })
  sales_order_item_id: string;

  @Column({ length: 100, nullable: true })
  sku: string;

  @Column({ length: 300 })
  description: string;

  @Column('decimal', { precision: 15, scale: 4 })
  quantity: number;

  @Column({ type: 'varchar', length: 20 })
  condition: ReturnCondition;

  @Column({ default: false })
  restocked: boolean;

  @ManyToOne(() => SalesReturn, (ret) => ret.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'return_id' })
  sales_return: SalesReturn;

  @CreateDateColumn()
  created_at: Date;
}
