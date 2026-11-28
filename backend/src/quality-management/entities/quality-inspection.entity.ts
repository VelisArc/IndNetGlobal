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
import { Product } from '../../catalog/entities/product.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkOrder } from '../../manufacturing/entities/work-order.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { InventoryItem } from '../../inventory/entities';

export enum InspectionType {
  INCOMING = 'incoming',
  IN_PROCESS = 'in_process',
  FINAL = 'final',
  SHIPPING = 'shipping',
  REWORK = 'rework',
  SUPPLIER = 'supplier',
  CUSTOMER_RETURN = 'customer_return',
  PERIODIC = 'periodic',
  FIRST_ARTICLE = 'first_article',
}

export enum InspectionStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum InspectionResult {
  PASS = 'pass',
  FAIL = 'fail',
  CONDITIONAL_PASS = 'conditional_pass',
  REWORK_REQUIRED = 'rework_required',
  SCRAP = 'scrap',
  PENDING = 'pending',
}

export enum SamplingMethod {
  FULL = 'full',
  AQL = 'aql',
  RANDOM = 'random',
  SYSTEMATIC = 'systematic',
  STRATIFIED = 'stratified',
}

@Entity('qm_quality_inspections')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'inspection_type', 'status'])
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'scheduled_date'])
@Index(['work_order_id', 'status'])
@Index(['purchase_order_id', 'status'])
@Index(['inspector_id', 'status'])
@Index(['inspection_number', 'organization_id'], { unique: true })
export class QualityInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  inspection_number: string;

  @Column({ type: 'enum', enum: InspectionType })
  inspection_type: InspectionType;

  @Column({ type: 'enum', enum: InspectionStatus, default: InspectionStatus.DRAFT })
  status: InspectionStatus;

  @Column({ type: 'enum', enum: InspectionResult, nullable: true })
  result: InspectionResult;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lot_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  lot_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  sample_size: number;

  @Column({ type: 'enum', enum: SamplingMethod, default: SamplingMethod.AQL })
  sampling_method: SamplingMethod;

  @Column({ type: 'varchar', length: 20, nullable: true })
  aql_level: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_order_id: string;

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'work_order_id' })
  work_order: WorkOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inventory_item_id: string;

  @ManyToOne(() => InventoryItem, { nullable: true })
  @JoinColumn({ name: 'inventory_item_id' })
  inventory_item: InventoryItem;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  scheduled_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inspector_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspector_id' })
  inspector: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  pass_rate: number;

  @Column({ type: 'int', default: 0 })
  total_checks: number;

  @Column({ type: 'int', default: 0 })
  passed_checks: number;

  @Column({ type: 'int', default: 0 })
  failed_checks: number;

  @Column({ type: 'int', default: 0 })
  warning_checks: number;

  @Column({ type: 'int', default: 0 })
  na_checks: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  measured_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  accepted_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  rejected_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  rework_quantity: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  failure_analysis: string;

  @Column({ type: 'text', nullable: true })
  corrective_action: string;

  @Column({ type: 'jsonb', nullable: true })
  measurements: Record<string, any>;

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

  @OneToMany(() => InspectionCheck, (check) => check.inspection)
  checks: InspectionCheck[];

  @OneToMany(() => NonConformance, (nc) => nc.inspection)
  non_conformances: NonConformance[];

  // Computed properties
  get is_overdue(): boolean {
    if (!this.scheduled_date || this.status === InspectionStatus.COMPLETED) return false;
    return new Date() > new Date(this.scheduled_date);
  }

  get completion_percentage(): number {
    if (this.total_checks === 0) return 0;
    return Math.round(((this.passed_checks + this.failed_checks + this.warning_checks + this.na_checks) / this.total_checks) * 100);
  }
}

@Entity('qm_inspection_checks')
@Index(['inspection_id', 'sequence'])
@Index(['checklist_item_id'])
export class InspectionCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  inspection_id: string;

  @ManyToOne(() => QualityInspection, (i) => i.checks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inspection_id' })
  inspection: QualityInspection;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  checklist_item_id: string;

  @ManyToOne(() => ChecklistItem, { nullable: true })
  @JoinColumn({ name: 'checklist_item_id' })
  // Keep the type erased here: design:type would otherwise evaluate
  // ChecklistItem before its class declaration during module initialization.
  checklist_item: any;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['VARIABLE', 'ATTRIBUTE', 'VISUAL', 'DIMENSIONAL', 'FUNCTIONAL', 'DOCUMENTATION'] })
  check_type: string;

  @Column({ type: 'enum', enum: InspectionResult, default: InspectionResult.PENDING })
  result: InspectionResult;

  // For variable checks
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  target_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  measured_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_spec_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_spec_limit: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  tolerance: number;

  // For attribute checks
  @Column({ type: 'text', nullable: true })
  expected_value: string;

  @Column({ type: 'text', nullable: true })
  actual_value: string;

  @Column({ type: 'jsonb', nullable: true })
  acceptable_values: string[];

  // For visual checks
  @Column({ type: 'jsonb', nullable: true })
  reference_images: string[];

  @Column({ type: 'jsonb', nullable: true })
  captured_images: string[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  performed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'performed_by_id' })
  performed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  performed_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get is_within_spec(): boolean {
    if (this.check_type !== 'VARIABLE' || this.measured_value === null || this.measured_value === undefined) return true;
    if (this.lower_spec_limit !== null && this.measured_value < this.lower_spec_limit) return false;
    if (this.upper_spec_limit !== null && this.measured_value > this.upper_spec_limit) return false;
    return true;
  }

  get deviation(): number | null {
    if (this.check_type !== 'VARIABLE' || this.target_value === null || this.measured_value === null) return null;
    return this.measured_value - this.target_value;
  }

  get deviation_percentage(): number | null {
    if (this.target_value === 0 || this.deviation === null) return null;
    return (this.deviation / this.target_value) * 100;
  }
}

@Entity('qm_checklists')
@Index(['organization_id', 'code'])
@Index(['organization_id', 'product_id', 'inspection_type'])
export class Checklist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: InspectionType })
  inspection_type: InspectionType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_mandatory: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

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

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ChecklistItem, (item) => item.checklist)
  items: ChecklistItem[];
}

@Entity('qm_checklist_items')
@Index(['checklist_id', 'sequence'])
export class ChecklistItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  checklist_id: string;

  @ManyToOne(() => Checklist, (c) => c.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'checklist_id' })
  checklist: Checklist;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['VARIABLE', 'ATTRIBUTE', 'VISUAL', 'DIMENSIONAL', 'FUNCTIONAL', 'DOCUMENTATION'] })
  check_type: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  target_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_spec_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_spec_limit: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  tolerance: number;

  @Column({ type: 'text', nullable: true })
  expected_value: string;

  @Column({ type: 'jsonb', nullable: true })
  acceptable_values: string[];

  @Column({ type: 'jsonb', nullable: true })
  reference_images: string[];

  @Column({ type: 'boolean', default: true })
  is_mandatory: boolean;

  @Column({ type: 'boolean', default: false })
  is_critical: boolean;

  @Column({ type: 'int', default: 1 })
  severity: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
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
  REJECTED = 'rejected',
}

export enum NonConformanceSeverity {
  CRITICAL = 'critical',
  MAJOR = 'major',
  MINOR = 'minor',
  OBSERVATION = 'observation',
}

export enum NonConformanceSource {
  INSPECTION = 'inspection',
  CUSTOMER_COMPLAINT = 'customer_complaint',
  SUPPLIER_ISSUE = 'supplier_issue',
  INTERNAL_AUDIT = 'internal_audit',
  EXTERNAL_AUDIT = 'external_audit',
  PRODUCTION = 'production',
  DESIGN = 'design',
  FIELD_FAILURE = 'field_failure',
}

@Entity('qm_non_conformances')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'source'])
@Index(['organization_id', 'reported_date'])
@Index(['nc_number', 'organization_id'], { unique: true })
@Index(['product_id', 'status'])
@Index(['assigned_to_id', 'status'])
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

  @Column({ type: 'enum', enum: NonConformanceStatus, default: NonConformanceStatus.OPEN })
  status: NonConformanceStatus;

  @Column({ type: 'enum', enum: NonConformanceSeverity })
  severity: NonConformanceSeverity;

  @Column({ type: 'enum', enum: NonConformanceSource })
  source: NonConformanceSource;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inspection_id: string;

  @ManyToOne(() => QualityInspection, { nullable: true })
  @JoinColumn({ name: 'inspection_id' })
  inspection: QualityInspection;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lot_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  affected_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  detected_quantity: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_order_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @Column({ type: 'date' })
  @Index()
  reported_date: Date;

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

  @Column({ type: 'uuid', nullable: true })
  @Index()
  root_cause_analyst_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'root_cause_analyst_id' })
  root_cause_analyst: User;

  @Column({ type: 'text', nullable: true })
  root_cause: string;

  @Column({ type: 'jsonb', nullable: true })
  root_cause_analysis: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  root_cause_identified_at: Date;

  @Column({ type: 'text', nullable: true })
  corrective_action: string;

  @Column({ type: 'jsonb', nullable: true })
  corrective_action_plan: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  corrective_action_due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  corrective_action_completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  corrective_action_owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'corrective_action_owner_id' })
  corrective_action_owner: User;

  @Column({ type: 'text', nullable: true })
  preventive_action: string;

  @Column({ type: 'jsonb', nullable: true })
  preventive_action_plan: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  preventive_action_due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  preventive_action_completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  preventive_action_owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'preventive_action_owner_id' })
  preventive_action_owner: User;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  verified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @Column({ type: 'text', nullable: true })
  verification_notes: string;

  @Column({ type: 'timestamp', nullable: true })
  closed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  closed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'closed_by_id' })
  closed_by: User;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  containment_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  corrective_action_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  attachments: string[];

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

  @OneToMany(() => NonConformanceAction, (action) => action.non_conformance)
  actions: NonConformanceAction[];

  get is_overdue(): boolean {
    if (this.status === NonConformanceStatus.CLOSED || this.status === NonConformanceStatus.REJECTED) return false;
    if (this.corrective_action_due_date && new Date() > new Date(this.corrective_action_due_date)) return true;
    if (this.preventive_action_due_date && new Date() > new Date(this.preventive_action_due_date)) return true;
    return false;
  }

  get days_open(): number {
    const endDate = this.closed_at || new Date();
    const diffTime = endDate.getTime() - new Date(this.reported_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}

@Entity('qm_non_conformance_actions')
@Index(['non_conformance_id', 'action_type'])
@Index(['assigned_to_id', 'due_date'])
export class NonConformanceAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  non_conformance_id: string;

  @ManyToOne(() => NonConformance, (nc) => nc.actions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'non_conformance_id' })
  non_conformance: NonConformance;

  @Column({ type: 'enum', enum: ['CONTAINMENT', 'CORRECTIVE', 'PREVENTIVE', 'VERIFICATION', 'REVIEW'] })
  action_type: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'], default: 'PENDING' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'timestamp', nullable: true })
  due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'text', nullable: true })
  completion_notes: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
