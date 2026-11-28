import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { InboundReceipt } from '../../inbound/entities/inbound.entity';

export enum InspectionType {
  INCOMING = 'incoming',
  IN_PROCESS = 'in_process',
  FINAL = 'final',
  SUPPLIER_AUDIT = 'supplier_audit',
  FIRST_ARTICLE = 'first_article',
  CALIBRATION = 'calibration',
  MAINTENANCE = 'maintenance',
  CUSTOM = 'custom',
}

export enum InspectionStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum InspectionResult {
  PASS = 'pass',
  CONDITIONAL_PASS = 'conditional_pass',
  FAIL = 'fail',
  REWORK = 'rework',
  SCRAP = 'scrap',
  PENDING = 'pending',
}

export enum NonConformanceSeverity {
  MINOR = 'minor',
  MAJOR = 'major',
  CRITICAL = 'critical',
}

export enum NonConformanceStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  CORRECTIVE_ACTION = 'corrective_action',
  VERIFICATION = 'verification',
  CLOSED = 'closed',
  REJECTED = 'rejected',
}

@Entity('qm_inspections')
@Index(['organization_id', 'inspection_type'])
@Index(['organization_id', 'status'])
@Index(['supplier_id'])
@Index(['purchase_order_id'])
@Index(['inbound_receipt_id'])
@Index(['scheduled_date'])
export class Inspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: InspectionType,
  })
  inspection_type: InspectionType;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: InspectionStatus,
    default: InspectionStatus.SCHEDULED,
  })
  status: InspectionStatus;

  @Column({ nullable: true })
  supplier_id: string;

  @ManyToOne(() => Supplier, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ nullable: true })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchaseOrder: PurchaseOrder;

  @Column({ nullable: true })
  inbound_receipt_id: string;

  @ManyToOne(() => InboundReceipt, { nullable: true })
  @JoinColumn({ name: 'inbound_receipt_id' })
  inboundReceipt: InboundReceipt;

  @Column({ nullable: true })
  product_id: string;

  @Column({ length: 100, nullable: true })
  product_sku: string;

  @Column({ length: 300, nullable: true })
  product_name: string;

  @Column({ type: 'int', nullable: true })
  lot_size: number;

  @Column({ type: 'int', nullable: true })
  sample_size: number;

  @Column({ type: 'int', default: 1 })
  inspection_level: number;

  @Column({ length: 100, nullable: true })
  aql_level: string;

  @Column({ nullable: true })
  inspector_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspector_id' })
  inspector: User;

  @Column({ nullable: true })
  scheduled_date: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({
    type: 'enum',
    enum: InspectionResult,
    default: InspectionResult.PENDING,
  })
  result: InspectionResult;

  @Column({ type: 'int', default: 0 })
  passed_count: number;

  @Column({ type: 'int', default: 0 })
  failed_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  defect_rate: number;

  @Column('simple-json', { nullable: true })
  checkpoints: Array<{
    id: string;
    name: string;
    description: string;
    specification: string;
    tolerance: string;
    method: string;
    result: 'pass' | 'fail' | 'na';
    measured_value?: string;
    notes?: string;
  }>;

  @Column('simple-json', { nullable: true })
  measurements: Array<{
    checkpoint_id: string;
    value: number;
    unit: string;
    within_tolerance: boolean;
    min_spec?: number;
    max_spec?: number;
  }>;

  @Column('simple-json', { nullable: true })
  non_conformances: string[]; // References to NC IDs

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  corrective_actions: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface InspectionCreateRequest {
  organization_id: string;
  inspection_type: InspectionType;
  name: string;
  description?: string;
  supplier_id?: string;
  purchase_order_id?: string;
  inbound_receipt_id?: string;
  product_id?: string;
  lot_size?: number;
  sample_size?: number;
  inspection_level?: number;
  aql_level?: string;
  inspector_id?: string;
  scheduled_date?: Date;
  checkpoints: Inspection['checkpoints'];
}

export interface InspectionResultRequest {
  inspection_id: string;
  result: InspectionResult;
  checkpoints: Inspection['checkpoints'];
  measurements: Inspection['measurements'];
  non_conformances?: Array<{
    description: string;
    severity: NonConformanceSeverity;
    root_cause?: string;
    checkpoint_id?: string;
  }>;
  notes?: string;
}

export interface InspectionStats {
  total: number;
  by_type: Record<string, number>;
  by_status: Record<string, number>;
  by_result: Record<string, number>;
  avg_defect_rate: number;
  first_pass_yield: number;
}

@Entity('qm_non_conformances')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['supplier_id'])
@Index(['inspection_id'])
@Index(['identified_date'])
export class NonConformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  nc_number: string;

  @Column({ nullable: true })
  inspection_id: string;

  @ManyToOne(() => Inspection, { nullable: true })
  @JoinColumn({ name: 'inspection_id' })
  inspection: Inspection;

  @Column({ nullable: true })
  supplier_id: string;

  @ManyToOne(() => Supplier, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ nullable: true })
  product_id: string;

  @Column({ length: 100, nullable: true })
  product_sku: string;

  @Column({ length: 300, nullable: true })
  product_name: string;

  @Column({
    type: 'enum',
    enum: NonConformanceSeverity,
  })
  severity: NonConformanceSeverity;

  @Column({
    type: 'enum',
    enum: NonConformanceStatus,
    default: NonConformanceStatus.OPEN,
  })
  status: NonConformanceStatus;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ nullable: true })
  checkpoint_id: string;

  @Column({ type: 'text', nullable: true })
  root_cause: string;

  @Column({ type: 'date' })
  identified_date: Date;

  @Column({ nullable: true })
  identified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'identified_by' })
  identifier: User;

  @Column({ nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ nullable: true })
  target_resolution_date: Date;

  @Column({ nullable: true })
  actual_resolution_date: Date;

  @Column({ type: 'text', nullable: true })
  containment_action: string;

  @Column({ type: 'text', nullable: true })
  root_cause_analysis: string;

  @Column({ type: 'text', nullable: true })
  corrective_action: string;

  @Column({ type: 'text', nullable: true })
  preventive_action: string;

  @Column({ type: 'text', nullable: true })
  verification_method: string;

  @Column({ type: 'text', nullable: true })
  verification_result: string;

  @Column({ nullable: true })
  verified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by' })
  verifier: User;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  cost_impact: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  cost_of_poor_quality: number;

  @Column('simple-json', { nullable: true })
  related_documents: string[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface NonConformanceCreateRequest {
  organization_id: string;
  inspection_id?: string;
  supplier_id?: string;
  product_id?: string;
  severity: NonConformanceSeverity;
  title: string;
  description: string;
  checkpoint_id?: string;
  root_cause?: string;
  identified_by?: string;
  assigned_to?: string;
  target_resolution_date?: Date;
  cost_impact?: number;
}

export interface CAPARequest {
  nc_id: string;
  containment_action: string;
  root_cause_analysis: string;
  corrective_action: string;
  preventive_action: string;
  verification_method: string;
}

@Entity('qm_corrective_actions')
@Index(['organization_id', 'due_date'])
@Index(['nc_id'])
export class CorrectiveAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  nc_id: string;

  @ManyToOne(() => NonConformance)
  @JoinColumn({ name: 'nc_id' })
  nonConformance: NonConformance;

  @Column({ type: 'text' })
  containment_action: string;

  @Column({ type: 'text' })
  root_cause_analysis: string;

  @Column({ type: 'text' })
  corrective_action: string;

  @Column({ type: 'text', nullable: true })
  preventive_action: string;

  @Column({ type: 'text' })
  verification_method: string;

  @Column({ type: 'text', nullable: true })
  verification_result: string;

  @Column({ nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  effectiveness_review: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface CorrectiveActionCreateRequest {
  organization_id: string;
  nc_id: string;
  containment_action: string;
  root_cause_analysis: string;
  corrective_action: string;
  preventive_action?: string;
  verification_method: string;
  owner_id?: string;
  due_date?: Date;
}
