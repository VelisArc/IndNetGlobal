import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../procurement/entities/shipment.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';
import { Invoice } from '../../payment/entities';

export enum RMAType {
  CUSTOMER_RETURN = 'customer_return',
  SUPPLIER_RETURN = 'supplier_return',
  WARRANTY_CLAIM = 'warranty_claim',
  REPAIR = 'repair',
  REPLACEMENT = 'replacement',
  RECALL = 'recall',
  QUALITY_HOLD = 'quality_hold',
  DEMO_RETURN = 'demo_return',
  RENTAL_RETURN = 'rental_return',
  END_OF_LIFE = 'end_of_life',
}

export enum RMAStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  AUTHORIZED = 'authorized',
  RECEIVED = 'received',
  INSPECTION = 'inspection',
  DISPOSITIONED = 'dispositioned',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum ReturnReason {
  DEFECTIVE = 'defective',
  WRONG_ITEM = 'wrong_item',
  DAMAGED_IN_TRANSIT = 'damaged_in_transit',
  NOT_AS_DESCRIBED = 'not_as_described',
  CHANGED_MIND = 'changed_mind',
  NO_LONGER_NEEDED = 'no_longer_needed',
  WARRANTY_CLAIM = 'warranty_claim',
  RECALL = 'recall',
  EXPIRED = 'expired',
  OVER_SHIPMENT = 'over_shipment',
  DUPLICATE_ORDER = 'duplicate_order',
  PRICING_ERROR = 'pricing_error',
  QUALITY_ISSUE = 'quality_issue',
  COMPLIANCE_ISSUE = 'compliance_issue',
  OTHER = 'other',
}

export enum DispositionAction {
  RETURN_TO_STOCK = 'return_to_stock',
  REPAIR = 'repair',
  REFURBISH = 'refurbish',
  REPLACE = 'replace',
  SCRAP = 'scrap',
  RETURN_TO_SUPPLIER = 'return_to_supplier',
  DONATE = 'donate',
  RECYCLE = 'recycle',
  DESTROY = 'destroy',
  HOLD_FOR_REVIEW = 'hold_for_review',
  REWORK = 'rework',
}

export enum RefundType {
  FULL = 'full',
  PARTIAL = 'partial',
  STORE_CREDIT = 'store_credit',
  EXCHANGE = 'exchange',
  REPAIR = 'repair',
  REPLACEMENT = 'replacement',
  NO_REFUND = 'no_refund',
}

@Entity('rma_rmas')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'rma_type'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['rma_number', 'organization_id'], { unique: true })
@Index(['original_order_id'])
@Index(['original_shipment_id'])
@Index(['product_id', 'status'])
@Index(['created_date'])
export class RMA {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  rma_number: string;

  @Column({ type: 'enum', enum: RMAType })
  rma_type: RMAType;

  @Column({ type: 'enum', enum: RMAStatus, default: RMAStatus.DRAFT })
  status: RMAStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'text', nullable: true })
  customer_address: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  original_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'original_order_id' })
  original_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  original_shipment_id: string;

  @ManyToOne(() => Shipment, { nullable: true })
  @JoinColumn({ name: 'original_shipment_id' })
  original_shipment: Shipment;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  original_invoice_id: string;

  @ManyToOne(() => Invoice, { nullable: true })
  @JoinColumn({ name: 'original_invoice_id' })
  original_invoice: Invoice;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ type: 'enum', enum: ReturnReason })
  return_reason: ReturnReason;

  @Column({ type: 'text', nullable: true })
  reason_description: string;

  @Column({ type: 'jsonb', nullable: true })
  reason_details: Record<string, any>;

  @Column({ type: 'enum', enum: DispositionAction, nullable: true })
  disposition_action: DispositionAction;

  @Column({ type: 'text', nullable: true })
  disposition_notes: string;

  @Column({ type: 'enum', enum: RefundType, nullable: true })
  refund_type: RefundType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  refund_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  restocking_fee: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shipping_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  handling_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  return_warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'return_warehouse_id' })
  return_warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  repair_warehouse_id: string;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'repair_warehouse_id' })
  repair_warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  received_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  inspected_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  closed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'date' })
  @Index()
  created_date: Date;

  @Column({ type: 'date', nullable: true })
  expected_return_date: Date;

  @Column({ type: 'jsonb', nullable: true })
  customer_communication: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supplier_communication: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inspection_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  repair_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  replacement_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RMALine, (line) => line.rma)
  lines: RMALine[];

  @OneToMany(() => RMAInspection, (insp) => insp.rma)
  inspections: RMAInspection[];

  @OneToMany(() => RMAShipment, (ship) => ship.rma)
  shipments: RMAShipment[];

  @OneToMany(() => RMACredit, (credit) => credit.rma)
  credits: RMACredit[];

  get is_overdue(): boolean {
    if (!this.expected_return_date || [RMAStatus.COMPLETED, RMAStatus.CLOSED, RMAStatus.CANCELLED].includes(this.status)) return false;
    return new Date() > new Date(this.expected_return_date);
  }

  get cycle_time_days(): number | null {
    if (!this.completed_at || !this.created_at) return null;
    const diffTime = this.completed_at.getTime() - this.created_at.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}

@Entity('rma_rma_lines')
@Index(['rma_id', 'line_number'])
export class RMALine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  rma_id: string;

  @ManyToOne(() => RMA, (r) => r.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rma_id' })
  rma: RMA;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ type: 'enum', enum: ReturnReason })
  return_reason: ReturnReason;

  @Column({ type: 'enum', enum: DispositionAction, nullable: true })
  disposition_action: DispositionAction;

  @Column({ type: 'enum', enum: RefundType, nullable: true })
  refund_type: RefundType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  refund_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_rma_inspections')
@Index(['rma_id', 'inspection_date'])
export class RMAInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  rma_id: string;

  @ManyToOne(() => RMA, (r) => r.inspections, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rma_id' })
  rma: RMA;

  @Column({ type: 'date' })
  inspection_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inspector_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspector_id' })
  inspector: User;

  @Column({ type: 'enum', enum: ['PASS', 'FAIL', 'CONDITIONAL', 'PENDING'], default: 'PENDING' })
  result: string;

  @Column({ type: 'text', nullable: true })
  findings: string;

  @Column({ type: 'jsonb', nullable: true })
  measurements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  photos: string[];

  @Column({ type: 'jsonb', nullable: true })
  recommended_action: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum RMAShipmentType {
  RETURN = 'return',
  REPLACEMENT = 'replacement',
  REPAIR_SEND = 'repair_send',
  REPAIR_RETURN = 'repair_return',
  SUPPLIER_RETURN = 'supplier_return',
}

export enum RMAShipmentStatus {
  PENDING = 'pending',
  SHIPPED = 'shipped',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  EXCEPTION = 'exception',
  CANCELLED = 'cancelled',
}

@Entity('rma_rma_shipments')
@Index(['rma_id', 'shipment_type'])
@Index(['shipment_id'])
export class RMAShipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  rma_id: string;

  @ManyToOne(() => RMA, (r) => r.shipments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rma_id' })
  rma: RMA;

  @Column({ type: 'enum', enum: RMAShipmentType })
  shipment_type: RMAShipmentType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  shipment_id: string;

  @Column({ type: 'enum', enum: RMAShipmentStatus, default: RMAShipmentStatus.PENDING })
  status: RMAShipmentStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  tracking_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  carrier: string;

  @Column({ type: 'date', nullable: true })
  ship_date: Date;

  @Column({ type: 'date', nullable: true })
  expected_delivery_date: Date;

  @Column({ type: 'date', nullable: true })
  actual_delivery_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shipping_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rma_rma_credits')
@Index(['rma_id', 'status'])
export class RMACredit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  rma_id: string;

  @ManyToOne(() => RMA, (r) => r.credits, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rma_id' })
  rma: RMA;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  credit_number: string;

  @Column({ type: 'enum', enum: ['PENDING', 'APPROVED', 'ISSUED', 'APPLIED', 'EXPIRED', 'CANCELLED'], default: 'PENDING' })
  status: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'date', nullable: true })
  issue_date: Date;

  @Column({ type: 'date', nullable: true })
  expiry_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  applied_to_invoice_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum WarrantyType {
  STANDARD = 'standard',
  EXTENDED = 'extended',
  PREMIUM = 'premium',
  CUSTOM = 'custom',
}

export enum WarrantyStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CLAIMED = 'claimed',
  VOIDED = 'voided',
  TRANSFERRED = 'transferred',
}

@Entity('rma_warranties')
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'customer_id', 'status'])
@Index(['warranty_number', 'organization_id'], { unique: true })
@Index(['serial_number'])
export class Warranty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  warranty_number: string;

  @Column({ type: 'enum', enum: WarrantyType })
  warranty_type: WarrantyType;

  @Column({ type: 'enum', enum: WarrantyStatus, default: WarrantyStatus.ACTIVE })
  status: WarrantyStatus;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  original_order_id: string;

  @Column({ type: 'date' })
  start_date: Date;

  @Column({ type: 'date' })
  end_date: Date;

  @Column({ type: 'int', default: 0 })
  duration_months: number;

  @Column({ type: 'jsonb', nullable: true })
  coverage_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exclusions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terms_conditions: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  price: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  is_transferable: boolean;

  @Column({ type: 'int', default: 0 })
  claims_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_claims_amount: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum RecallStatus {
  DRAFT = 'draft',
  ANNOUNCED = 'announced',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
}

export enum RecallClass {
  CLASS_I = 'class_i', // Dangerous - health hazard
  CLASS_II = 'class_ii', // Potential health hazard
  CLASS_III = 'class_iii', // Unlikely health hazard
}

@Entity('rma_recalls')
@Index(['organization_id', 'status'])
@Index(['recall_number', 'organization_id'], { unique: true })
@Index(['product_id', 'status'])
export class Recall {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  recall_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RecallStatus, default: RecallStatus.DRAFT })
  status: RecallStatus;

  @Column({ type: 'enum', enum: RecallClass })
  recall_class: RecallClass;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'jsonb', nullable: true })
  affected_serial_numbers: string[];

  @Column({ type: 'jsonb', nullable: true })
  affected_lot_numbers: string[];

  @Column({ type: 'date' })
  announcement_date: Date;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  completion_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_units_affected: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  units_recovered: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  units_repaired: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  units_replaced: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  units_scrapped: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  root_cause: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  corrective_action: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  communication_plan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  regulatory_notifications: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  initiated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by_id' })
  initiated_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get recovery_rate(): number {
    if (this.total_units_affected === 0) return 0;
    return Math.round((this.units_recovered / this.total_units_affected) * 100 * 100) / 100;
  }
}