import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RMA_STATUS = [
  'requested',
  'approved',
  'rejected',
  'pickup_scheduled',
  'in_transit',
  'received',
  'inspected',
  'refunded',
  'replaced',
  'restocked',
  'closed',
  'cancelled',
] as const;
export type RmaStatus = (typeof RMA_STATUS)[number];

export const RETURN_REASON = [
  'damaged',
  'defective',
  'wrong_item',
  'not_as_described',
  'late_delivery',
  'duplicate_order',
  'customer_changed_mind',
  'warranty_claim',
  'quality_issue',
  'other',
] as const;
export type ReturnReason = (typeof RETURN_REASON)[number];

export const REFUND_METHOD = [
  'original_payment',
  'store_credit',
  'bank_transfer',
  'wallet_credit',
  'replacement_only',
] as const;
export type RefundMethod = (typeof REFUND_METHOD)[number];

export interface ReturnLineItem {
  sku: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  reason: ReturnReason;
  condition: string;
  photos?: string[];
}

@Entity('rma_returns')
@Check(
  'CHK_rma_status',
  "status IN ('requested','approved','rejected','pickup_scheduled','in_transit','received','inspected','refunded','replaced','restocked','closed','cancelled')",
)
@Check(
  'CHK_rma_reason',
  "reason IN ('damaged','defective','wrong_item','not_as_described','late_delivery','duplicate_order','customer_changed_mind','warranty_claim','quality_issue','other')",
)
@Check(
  'CHK_rma_refund_method',
  "refund_method IN ('original_payment','store_credit','bank_transfer','wallet_credit','replacement_only')",
)
@Index('UQ_rma_return_number', ['organization_id', 'return_number'], { unique: true })
@Index('IDX_rma_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_rma_org_order', ['organization_id', 'order_ref'])
export class RmaReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  return_number: string;

  @Column({ type: 'uuid', nullable: true })
  order_id: string | null;

  @Column({ length: 160, default: '' })
  order_ref: string;

  @Column({ type: 'uuid', nullable: true })
  customer_id: string | null;

  @Column({ length: 160, default: '' })
  customer_name: string;

  @Column({ length: 160, default: '' })
  customer_email: string;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: ReturnLineItem[];

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 20, default: 'requested' })
  status: RmaStatus;

  @Column({ type: 'varchar', length: 40, default: '' })
  reason: ReturnReason;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'text', default: '' })
  admin_notes: string;

  @Column({ type: 'varchar', length: 30, default: 'original_payment' })
  refund_method: RefundMethod;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  restocking_fee: number;

  @Column({ nullable: true })
  requested_at: Date | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  rejected_at: Date | null;

  @Column({ nullable: true })
  pickup_scheduled_at: Date | null;

  @Column({ nullable: true })
  received_at: Date | null;

  @Column({ nullable: true })
  inspected_at: Date | null;

  @Column({ nullable: true })
  refunded_at: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  rejected_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  received_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  inspected_by: string | null;

  @Column({ type: 'text', default: '' })
  rejection_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_return_lines')
@Index('IDX_rma_line_org_return', ['organization_id', 'return_id'])
export class RmaReturnLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 240, default: '' })
  product_name: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  unit_price: number;

  @Column({ type: 'varchar', length: 40, default: '' })
  reason: ReturnReason;

  @Column({ length: 40, default: 'pending' })
  condition: string;

  @Column({ type: 'simple-json', default: '[]' })
  photos: string[];

  @Column({ type: 'text', default: '' })
  inspection_notes: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  restocking_fee: number;

  @Column({ type: 'boolean', default: false })
  restocked: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_pickups')
@Check(
  'CHK_rma_pickup_status',
  "status IN ('scheduled','dispatched','picked_up','completed','failed','cancelled')",
)
@Index('IDX_rma_pickup_org_return', ['organization_id', 'return_id'])
@Index('IDX_rma_pickup_org_date', ['organization_id', 'scheduled_at'])
export class RmaPickup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @Column({ length: 60 })
  pickup_number: string;

  @Column({ length: 160, default: '' })
  carrier_name: string;

  @Column({ length: 60, default: '' })
  vehicle_number: string;

  @Column({ length: 160, default: '' })
  driver_name: string;

  @Column({ type: Date })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  picked_up_at: Date | null;

  @Column({ length: 20, default: 'scheduled' })
  status: string;

  @Column({ type: 'text', default: '' })
  failure_reason: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_inspections')
@Check(
  'CHK_rma_inspection_result',
  "result IN ('pass','fail','partial','repaired','scrapped','returned_to_stock')",
)
@Index('IDX_rma_inspection_org_return', ['organization_id', 'return_id'])
export class RmaInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @Column({ length: 40, default: '' })
  result: string;

  @Column({ type: 'text', default: '' })
  findings: string;

  @Column({ type: 'text', default: '' })
  recommended_action: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  estimated_repair_cost: number;

  @Column({ type: 'boolean', default: false })
  requires_repair: boolean;

  @Column({ type: 'boolean', default: false })
  can_restock: boolean;

  @Column({ type: 'uuid', nullable: true })
  inspected_by: string | null;

  @Column({ nullable: true })
  inspected_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_refunds')
@Check(
  'CHK_rma_refund_status',
  "status IN ('pending','processing','completed','failed','reversed')",
)
@Index('IDX_rma_refund_org_return', ['organization_id', 'return_id'])
export class RmaRefund {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @Column({ length: 60 })
  refund_number: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 30, default: 'original_payment' })
  method: RefundMethod;

  @Column({ length: 20, default: 'pending' })
  status: string;

  @Column({ length: 100, default: '' })
  transaction_id: string;

  @Column({ type: 'text', default: '' })
  failure_reason: string;

  @Column({ nullable: true })
  processed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  processed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
