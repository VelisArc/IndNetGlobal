import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type ReturnType = 'supplier_return' | 'customer_return';
export type ReferenceType = 'purchase_order' | 'inbound_receipt' | 'shipment' | 'invoice';
export type RmaStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'received'
  | 'inspected'
  | 'completed'
  | 'cancelled';
export type ItemCondition = 'unopened' | 'good' | 'damaged' | 'defective';
export type Disposition =
  | 'pending'
  | 'restock'
  | 'return_to_supplier'
  | 'scrap'
  | 'repair'
  | 'liquidate';

/** Configurable reason catalogue with a default disposition per reason. */
@Entity('return_reasons')
@Unique('UQ_return_reason_org_code', ['organization_id', 'code'])
@Index(['organization_id', 'is_active'])
export class ReturnReason {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  label: string;

  @Column({ type: 'varchar', length: 40, default: 'other' })
  category: string;

  @Column({ type: 'varchar', length: 30, default: 'return_to_supplier' })
  default_disposition: Disposition;

  @Column({ type: 'boolean', default: true })
  restockable: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/** Return Merchandise Authorization: the root of the reverse-logistics flow. */
@Entity('returns_authorizations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'rma_number'])
@Index(['organization_id', 'supplier_id'])
export class ReturnAuthorization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 30 })
  rma_number: string;

  @Column({ type: 'varchar', length: 30, default: 'supplier_return' })
  type: ReturnType;

  @Column({ type: 'varchar', length: 40, default: 'purchase_order' })
  reference_type: ReferenceType;

  @Column({ type: 'varchar', length: 36, nullable: true })
  reference_id: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  supplier_id: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customer_name: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customer_email: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  reason_id: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  reason_code: string | null;

  @ManyToOne(() => ReturnReason, { nullable: true })
  @JoinColumn({ name: 'reason_id' })
  reason: ReturnReason | null;

  @Column({ type: 'text', nullable: true })
  reason_details: string | null;

  @Column({ type: 'varchar', length: 20, default: 'requested' })
  status: RmaStatus;

  @Column({ type: 'varchar', length: 36 })
  requested_by: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  warehouse_id: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  carrier: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  tracking_number: string | null;

  @Column({ type: Date, nullable: true })
  expected_at: Date | null;

  @Column({ type: Date, nullable: true })
  received_at: Date | null;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  recovered_amount: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  credit_memo_reference: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/** One line on an RMA. Disposition drives recovery and inventory updates. */
@Entity('return_items')
@Index(['organization_id', 'rma_id'])
@Index(['organization_id', 'sku'])
export class ReturnItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  rma_id: string;

  @ManyToOne(() => ReturnAuthorization)
  @JoinColumn({ name: 'rma_id' })
  rma: ReturnAuthorization;

  @Column({ type: 'varchar', length: 36, nullable: true })
  product_id: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  sku: string | null;

  @Column({ type: 'varchar', length: 300 })
  description: string;

  @Column({ type: 'int', default: 1 })
  qty_requested: number;

  @Column({ type: 'int', default: 0 })
  qty_received: number;

  @Column({ type: 'int', default: 0 })
  qty_accepted: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  condition: ItemCondition | null;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  disposition: Disposition;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  line_recovery: number;

  @Column({ type: Date, nullable: true })
  restocked_at: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/** Quality inspection recorded against an RMA or a specific line item. */
@Entity('return_inspections')
@Index(['organization_id', 'rma_id'])
export class ReturnInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  rma_id: string;

  @ManyToOne(() => ReturnAuthorization)
  @JoinColumn({ name: 'rma_id' })
  rma: ReturnAuthorization;

  @Column({ type: 'varchar', length: 36, nullable: true })
  item_id: string | null;

  @Column({ type: 'varchar', length: 36 })
  inspector_id: string;

  @Column({ type: 'text', nullable: true })
  findings: string | null;

  @Column({ type: 'boolean', default: false })
  passed: boolean;

  @Column({ type: 'simple-json', default: '[]' })
  photos: string[];

  @Column({ type: Date })
  inspected_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

/** Carrier movement in either direction of the reverse-logistics flow. */
@Entity('return_shipments')
@Index(['organization_id', 'rma_id'])
export class ReturnShipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  rma_id: string;

  @ManyToOne(() => ReturnAuthorization)
  @JoinColumn({ name: 'rma_id' })
  rma: ReturnAuthorization;

  @Column({ type: 'varchar', length: 20, default: 'inbound' })
  direction: 'outbound' | 'inbound';

  @Column({ type: 'varchar', length: 120, nullable: true })
  carrier: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  tracking_number: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  label_url: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cost: number;

  @Column({ type: Date, nullable: true })
  shipped_at: Date | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

/** Daily aggregate snapshot for fast reverse-logistics dashboards. */
@Entity('returns_analytics')
@Unique('UQ_returns_analytics_org_date', ['organization_id', 'snapshot_date'])
@Index(['organization_id', 'snapshot_date'])
export class ReturnsAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  snapshot_date: string;

  @Column({ type: 'int', default: 0 })
  rmas_opened: number;

  @Column({ type: 'int', default: 0 })
  rmas_completed: number;

  @Column({ type: 'int', default: 0 })
  rmas_overdue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  recovered_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recovery_rate_pct: number;

  @Column({ type: 'varchar', length: 120, default: '' })
  top_reason: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
