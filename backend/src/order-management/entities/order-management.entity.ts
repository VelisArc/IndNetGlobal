import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

/**
 * Customer order management.
 *
 * The platform already covered the buy-side (requisition -> RFx -> PO ->
 * receipt -> invoice). This module closes the demand side: a customer order
 * from capture through credit check, stock allocation, shipment, invoice
 * handover, return (RMA) and closure, with an immutable event timeline.
 */

export const ORDER_STATUSES = [
  'draft',
  'submitted',
  'confirmed',
  'allocated',
  'picking',
  'packed',
  'shipped',
  'delivered',
  'invoiced',
  'closed',
  'on_hold',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_CHANNELS = [
  'portal',
  'sales',
  'api',
  'partner',
  'mobile',
] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const ORDER_PRIORITIES = ['standard', 'expedited', 'critical'] as const;
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];

export const ORDER_LINE_STATUSES = [
  'open',
  'allocated',
  'partially_shipped',
  'shipped',
  'delivered',
  'invoiced',
  'closed',
  'cancelled',
] as const;
export type OrderLineStatus = (typeof ORDER_LINE_STATUSES)[number];

export const ALLOCATION_STATUSES = [
  'reserved',
  'picked',
  'shipped',
  'released',
  'cancelled',
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const WAVE_STATUSES = [
  'planned',
  'released',
  'picking',
  'picked',
  'packed',
  'shipped',
  'closed',
  'cancelled',
] as const;
export type WaveStatus = (typeof WAVE_STATUSES)[number];

export const RETURN_STATUSES = [
  'requested',
  'authorized',
  'in_transit',
  'received',
  'inspected',
  'closed',
  'rejected',
  'cancelled',
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const RETURN_DISPOSITIONS = [
  'pending',
  'refund',
  'replace',
  'repair',
  'return_to_stock',
  'reject',
] as const;
export type ReturnDisposition = (typeof RETURN_DISPOSITIONS)[number];

export const RETURN_REASON_CODES = [
  'damaged',
  'wrong_item',
  'late_delivery',
  'quality_defect',
  'not_required',
  'other',
] as const;
export type ReturnReasonCode = (typeof RETURN_REASON_CODES)[number];

export const CREDIT_PROFILE_STATUSES = [
  'active',
  'on_hold',
  'blocked',
] as const;
export type CreditProfileStatus = (typeof CREDIT_PROFILE_STATUSES)[number];

export interface OrderAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  contact_name?: string;
  contact_phone?: string;
}

@Entity('oms_customer_orders')
@Check(
  'CHK_oms_customer_orders_status',
  "status IN ('draft','submitted','confirmed','allocated','picking','packed','shipped','delivered','invoiced','closed','on_hold','cancelled')",
)
@Check(
  'CHK_oms_customer_orders_channel',
  "channel IN ('portal','sales','api','partner','mobile')",
)
@Check(
  'CHK_oms_customer_orders_priority',
  "priority IN ('standard','expedited','critical')",
)
@Check(
  'CHK_oms_customer_orders_totals',
  'subtotal >= 0 AND tax_total >= 0 AND shipping_total >= 0 AND discount_total >= 0 AND grand_total >= 0',
)
@Index('UQ_oms_customer_orders_number', ['organization_id', 'order_number'], {
  unique: true,
})
@Index('IDX_oms_customer_orders_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_oms_customer_orders_customer', [
  'organization_id',
  'customer_id',
  'created_at',
])
export class CustomerOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  order_number: string;

  @Column({ nullable: true, length: 64 })
  customer_id: string | null;

  @Column({ length: 240 })
  customer_name: string;

  @Column({ type: 'varchar', length: 20, default: 'sales' })
  channel: OrderChannel;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: OrderStatus;

  @Column({ type: 'varchar', length: 16, default: 'standard' })
  priority: OrderPriority;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  order_date: string | null;

  @Column({ type: Date, nullable: true })
  requested_delivery_date: string | null;

  @Column({ type: Date, nullable: true })
  promised_delivery_date: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  discount_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  shipping_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  grand_total: number;

  @Column({ length: 60, default: 'advance' })
  payment_terms: string;

  @Column({ nullable: true, length: 20 })
  incoterms: string | null;

  @Column({ nullable: true, length: 40 })
  shipping_method: string | null;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: OrderAddress | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ nullable: true, length: 80 })
  customer_reference: string | null;

  @Column({ nullable: true, length: 64 })
  owner_user_id: string | null;

  @Column({ nullable: true, length: 64 })
  created_by: string | null;

  @Column({ nullable: true, type: 'text' })
  cancellation_reason: string | null;

  @Column({ nullable: true, length: 80 })
  invoice_number: string | null;

  @Column({ nullable: true, type: Date })
  submitted_at: Date | null;

  @Column({ nullable: true, type: Date })
  confirmed_at: Date | null;

  @Column({ nullable: true, type: Date })
  shipped_at: Date | null;

  @Column({ nullable: true, type: Date })
  delivered_at: Date | null;

  @Column({ nullable: true, type: Date })
  invoiced_at: Date | null;

  @Column({ nullable: true, type: Date })
  closed_at: Date | null;

  @Column({ nullable: true, type: Date })
  cancelled_at: Date | null;

  @VersionColumn()
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('oms_order_lines')
@Check(
  'CHK_oms_order_lines_status',
  "status IN ('open','allocated','partially_shipped','shipped','delivered','invoiced','closed','cancelled')",
)
@Check('CHK_oms_order_lines_quantity', 'quantity > 0')
@Check(
  'CHK_oms_order_lines_progress',
  'quantity_allocated >= 0 AND quantity_shipped >= 0 AND quantity_invoiced >= 0 AND quantity_returned >= 0',
)
@Index('IDX_oms_order_lines_order', ['organization_id', 'order_id'])
export class CustomerOrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  order_id: string;

  @Column({ type: 'int', default: 1 })
  line_number: number;

  @Column({ nullable: true, length: 64 })
  product_id: string | null;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300 })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 3 })
  quantity: number;

  @Column({ length: 20, default: 'unit' })
  uom: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  tax_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  line_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity_allocated: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity_shipped: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity_invoiced: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity_returned: number;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: OrderLineStatus;

  @Column({ nullable: true, length: 64 })
  warehouse_id: string | null;

  @Column({ type: Date, nullable: true })
  required_delivery_date: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('oms_order_allocations')
@Check(
  'CHK_oms_order_allocations_status',
  "status IN ('reserved','picked','shipped','released','cancelled')",
)
@Check('CHK_oms_order_allocations_quantity', 'quantity > 0')
@Index('IDX_oms_order_allocations_order', ['organization_id', 'order_id'])
@Index('IDX_oms_order_allocations_line', ['organization_id', 'order_line_id'])
export class OrderAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  order_id: string;

  @Column()
  order_line_id: string;

  @Column({ nullable: true, length: 64 })
  inventory_item_id: string | null;

  @Column({ nullable: true, length: 64 })
  warehouse_id: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 3 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity_shipped: number;

  @Column({ type: 'varchar', length: 24, default: 'reserved' })
  status: AllocationStatus;

  @Column({ length: 120 })
  reference: string;

  @Column({ nullable: true, length: 64 })
  created_by: string | null;

  @Column({ nullable: true, type: Date })
  released_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('oms_order_events')
@Index('IDX_oms_order_events_order', ['organization_id', 'order_id', 'created_at'])
export class OrderEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  order_id: string;

  @Column({ nullable: true, length: 64 })
  order_line_id: string | null;

  @Column({ length: 48 })
  event_type: string;

  @Column({ nullable: true, length: 24 })
  from_status: string | null;

  @Column({ nullable: true, length: 24 })
  to_status: string | null;

  @Column({ nullable: true, length: 64 })
  actor_user_id: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('oms_fulfilment_waves')
@Check(
  'CHK_oms_fulfilment_waves_status',
  "status IN ('planned','released','picking','picked','packed','shipped','closed','cancelled')",
)
@Index('UQ_oms_fulfilment_waves_number', ['organization_id', 'wave_number'], {
  unique: true,
})
@Index('IDX_oms_fulfilment_waves_org_status', [
  'organization_id',
  'status',
  'created_at',
])
export class FulfilmentWave {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  wave_number: string;

  @Column({ type: 'varchar', length: 24, default: 'planned' })
  status: WaveStatus;

  @Column({ nullable: true, length: 64 })
  warehouse_id: string | null;

  @Column({ nullable: true, length: 64 })
  picker_user_id: string | null;

  @Column({ type: 'int', default: 0 })
  order_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  total_quantity: number;

  @Column({ type: Date, nullable: true })
  planned_pick_date: string | null;

  @Column({ nullable: true, type: Date })
  shipped_at: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('oms_wave_orders')
@Index('UQ_oms_wave_orders_pair', ['organization_id', 'wave_id', 'order_id'], {
  unique: true,
})
export class WaveOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  wave_id: string;

  @Column()
  order_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('oms_customer_returns')
@Check(
  'CHK_oms_customer_returns_status',
  "status IN ('requested','authorized','in_transit','received','inspected','closed','rejected','cancelled')",
)
@Check(
  'CHK_oms_customer_returns_disposition',
  "disposition IN ('pending','refund','replace','repair','return_to_stock','reject')",
)
@Check(
  'CHK_oms_customer_returns_reason',
  "reason_code IN ('damaged','wrong_item','late_delivery','quality_defect','not_required','other')",
)
@Check('CHK_oms_customer_returns_quantity', 'quantity > 0')
@Index('UQ_oms_customer_returns_number', ['organization_id', 'return_number'], {
  unique: true,
})
@Index('IDX_oms_customer_returns_org_status', [
  'organization_id',
  'status',
  'created_at',
])
export class CustomerReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  return_number: string;

  @Column()
  order_id: string;

  @Column({ nullable: true, length: 64 })
  order_line_id: string | null;

  @Column({ nullable: true, length: 64 })
  customer_id: string | null;

  @Column({ length: 240 })
  customer_name: string;

  @Column({ type: 'varchar', length: 40, default: 'other' })
  reason_code: ReturnReasonCode;

  @Column({ type: 'text', nullable: true })
  reason_detail: string | null;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  disposition: ReturnDisposition;

  @Column({ type: 'varchar', length: 24, default: 'requested' })
  status: ReturnStatus;

  @Column({ type: 'decimal', precision: 18, scale: 3 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  restock_quantity: number;

  @Column({ nullable: true, length: 24 })
  inspection_result: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ nullable: true, length: 64 })
  requested_by: string | null;

  @Column({ nullable: true, length: 64 })
  authorized_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('oms_credit_profiles')
@Check(
  'CHK_oms_credit_profiles_status',
  "status IN ('active','on_hold','blocked')",
)
@Index('UQ_oms_credit_profiles_customer', ['organization_id', 'customer_id'], {
  unique: true,
})
export class CustomerCreditProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 64 })
  customer_id: string;

  @Column({ length: 240 })
  customer_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  credit_limit: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'int', default: 30 })
  payment_terms_days: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  current_exposure: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  overdue_amount: number;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: CreditProfileStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
