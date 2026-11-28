import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Inspection } from './inspection.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { CorrectiveAction } from './corrective-action.entity';

export enum NonConformanceType {
  PRODUCT = 'product',
  PROCESS = 'process',
  SUPPLIER = 'supplier',
  CUSTOMER_COMPLAINT = 'customer_complaint',
  INTERNAL_AUDIT = 'internal_audit',
  EXTERNAL_AUDIT = 'external_audit',
  CALIBRATION = 'calibration',
  DOCUMENTATION = 'documentation',
  SAFETY = 'safety',
  ENVIRONMENTAL = 'environmental',
}

export enum NonConformanceStatus {
  OPEN = 'open',
  UNDER_INVESTIGATION = 'under_investigation',
  ROOT_CAUSE_ANALYSIS = 'root_cause_analysis',
  CORRECTIVE_ACTION_PLANNED = 'corrective_action_planned',
  CORRECTIVE_ACTION_IN_PROGRESS = 'corrective_action_in_progress',
  CORRECTIVE_ACTION_COMPLETED = 'corrective_action_completed',
  VERIFICATION_PENDING = 'verification_pending',
  VERIFIED = 'verified',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum NonConformanceSeverity {
  CRITICAL = 'critical',
  MAJOR = 'major',
  MINOR = 'minor',
  OBSERVATION = 'observation',
}

export enum Disposition {
  REWORK = 'rework',
  REPAIR = 'repair',
  SCRAP = 'scrap',
  USE_AS_IS = 'use_as_is',
  RETURN_TO_SUPPLIER = 'return_to_supplier',
  DOWNGRADE = 'downgrade',
  OTHER = 'other',
}

@Entity('non_conformances')
@Index(['organization_id', 'nc_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['organization_id', 'reported_date'])
export class NonConformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  nc_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: NonConformanceType,
  })
  type: NonConformanceType;

  @Column({
    type: 'enum',
    enum: NonConformanceStatus,
    default: NonConformanceStatus.OPEN,
  })
  status: NonConformanceStatus;

  @Column({
    type: 'enum',
    enum: NonConformanceSeverity,
    default: NonConformanceSeverity.MINOR,
  })
  severity: NonConformanceSeverity;

  @Column({ type: 'date' })
  @Index()
  reported_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inspection_id: string;

  @ManyToOne(() => Inspection, (inspection) => inspection.non_conformances, { nullable: true })
  @JoinColumn({ name: 'inspection_id' })
  inspection: Inspection;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'int', default: 1 })
  quantity_affected: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reported_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reported_by_id' })
  reported_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'text', nullable: true })
  immediate_action: string;

  @Column({ type: 'text', nullable: true })
  root_cause: string;

  @Column({ type: 'text', nullable: true })
  root_cause_analysis_method: string;

  @Column({
    type: 'enum',
    enum: Disposition,
    nullable: true,
  })
  disposition: Disposition;

  @Column({ type: 'text', nullable: true })
  disposition_notes: string;

  @Column({ type: 'int', default: 0 })
  quantity_reworked: number;

  @Column({ type: 'int', default: 0 })
  quantity_repaired: number;

  @Column({ type: 'int', default: 0 })
  quantity_scrapped: number;

  @Column({ type: 'int', default: 0 })
  quantity_returned: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost_of_nc: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost_of_corrective_action: number;

  @Column({ type: 'timestamp', nullable: true })
  target_closure_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_closure_date: Date;

  @Column({ type: 'uuid', nullable: true })
  closed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'closed_by_id' })
  closed_by: User;

  @Column({ type: 'text', nullable: true })
  closure_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  attachments: Array<{
    url: string;
    filename: string;
    size: number;
    mime_type: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CorrectiveAction, (ca) => ca.non_conformance)
  corrective_actions: CorrectiveAction[];
}