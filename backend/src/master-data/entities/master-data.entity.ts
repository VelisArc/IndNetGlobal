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

export enum EntityType {
  PARTY = 'party',
  ITEM = 'item',
  LOCATION = 'location',
  ASSET = 'asset',
  EMPLOYEE = 'employee',
  CUSTOMER = 'customer',
  SUPPLIER = 'supplier',
  PRODUCT = 'product',
  SERVICE = 'service',
  CONTRACT = 'contract',
  ACCOUNT = 'account',
  HIERARCHY = 'hierarchy',
  REFERENCE = 'reference',
}

export enum RecordStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OBSOLETE = 'obsolete',
  MERGED = 'merged',
  SPLIT = 'split',
  ARCHIVED = 'archived',
}

export enum ChangeType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  MERGE = 'merge',
  SPLIT = 'split',
  HIERARCHY_CHANGE = 'hierarchy_change',
  ATTRIBUTE_CHANGE = 'attribute_change',
  RELATIONSHIP_CHANGE = 'relationship_change',
}

export enum MatchStatus {
  POTENTIAL = 'potential',
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
  AUTO_MERGED = 'auto_merged',
  MANUAL_REVIEW = 'manual_review',
}

@Entity('mdm_master_records')
@Index(['organization_id', 'entity_type', 'status'])
@Index(['organization_id', 'source_system', 'source_id'])
@Index(['organization_id', 'code'])
@Index(['organization_id', 'name'])
@Index(['source_system', 'source_id', 'organization_id'], { unique: true })
export class MasterRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: EntityType })
  entity_type: EntityType;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RecordStatus, default: RecordStatus.DRAFT })
  status: RecordStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_system: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_id: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  classifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  relationships: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  hierarchies: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validation_rules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  quality_scores: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  completeness_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  accuracy_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  consistency_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_quality_score: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  golden_record_id: string;

  @ManyToOne(() => MasterRecord, { nullable: true })
  @JoinColumn({ name: 'golden_record_id' })
  golden_record: MasterRecord;

  @OneToMany(() => MasterRecord, (mr) => mr.golden_record)
  duplicate_records: MasterRecord[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  steward_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'steward_id' })
  steward: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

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

  @OneToMany(() => MasterRecordHistory, (h) => h.record)
  history: MasterRecordHistory[];

  @OneToMany(() => MasterRecordMatch, (m) => m.record)
  matches: MasterRecordMatch[];

  get is_active(): boolean {
    return this.status === RecordStatus.ACTIVE;
  }

  get is_golden(): boolean {
    return this.golden_record_id === null || this.golden_record_id === this.id;
  }
}

@Entity('mdm_master_record_history')
@Index(['record_id', 'change_date'])
@Index(['changed_by_id', 'change_date'])
export class MasterRecordHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  record_id: string;

  @ManyToOne(() => MasterRecord, (mr) => mr.history, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'record_id' })
  record: MasterRecord;

  @Column({ type: 'enum', enum: ChangeType })
  change_type: ChangeType;

  @Column({ type: 'jsonb', nullable: true })
  old_values: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  new_values: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  change_reason: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  changed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'changed_by_id' })
  changed_by: User;

  @Column({ type: 'timestamp' })
  change_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  workflow_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('mdm_master_record_matches')
@Index(['record_id', 'matched_record_id'])
@Index(['match_status'])
export class MasterRecordMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  record_id: string;

  @ManyToOne(() => MasterRecord, (mr) => mr.matches, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'record_id' })
  record: MasterRecord;

  @Column({ type: 'uuid' })
  @Index()
  matched_record_id: string;

  @ManyToOne(() => MasterRecord, { nullable: true })
  @JoinColumn({ name: 'matched_record_id' })
  matched_record: MasterRecord;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  match_score: number;

  @Column({ type: 'enum', enum: MatchStatus, default: MatchStatus.POTENTIAL })
  match_status: MatchStatus;

  @Column({ type: 'jsonb', nullable: true })
  match_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  attribute_scores: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum HierarchyType {
  ORGANIZATIONAL = 'organizational',
  PRODUCT = 'product',
  GEOGRAPHIC = 'geographic',
  ACCOUNT = 'account',
  COST_CENTER = 'cost_center',
  PROFIT_CENTER = 'profit_center',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  ASSET = 'asset',
  CUSTOM = 'custom',
}

@Entity('mdm_hierarchies')
@Index(['organization_id', 'hierarchy_type'])
@Index(['organization_id', 'code'])
export class Hierarchy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: HierarchyType })
  hierarchy_type: HierarchyType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  root_node_id: string;

  @ManyToOne(() => HierarchyNode, { nullable: true })
  @JoinColumn({ name: 'root_node_id' })
  // Avoid emitted design:type metadata referencing HierarchyNode before its declaration.
  root_node: any;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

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

  @OneToMany(() => HierarchyNode, (n) => n.hierarchy)
  nodes: HierarchyNode[];
}

@Entity('mdm_hierarchy_nodes')
@Index(['hierarchy_id', 'parent_node_id'])
@Index(['master_record_id'])
export class HierarchyNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  hierarchy_id: string;

  @ManyToOne(() => Hierarchy, (h) => h.nodes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hierarchy_id' })
  hierarchy: Hierarchy;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_node_id: string;

  @ManyToOne(() => HierarchyNode, { nullable: true })
  @JoinColumn({ name: 'parent_node_id' })
  parent_node: HierarchyNode;

  @OneToMany(() => HierarchyNode, (n) => n.parent_node)
  child_nodes: HierarchyNode[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  master_record_id: string;

  @ManyToOne(() => MasterRecord, { nullable: true })
  @JoinColumn({ name: 'master_record_id' })
  master_record: MasterRecord;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get path(): string {
    // Would be computed from parent hierarchy
    return '';
  }
}

export enum DataQualityRuleType {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
  TIMELINESS = 'timeliness',
  INTEGRITY = 'integrity',
}

export enum DataQualitySeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

@Entity('mdm_data_quality_rules')
@Index(['organization_id', 'entity_type', 'rule_type'])
@Index(['organization_id', 'is_active'])
export class DataQualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: EntityType })
  entity_type: EntityType;

  @Column({ type: 'enum', enum: DataQualityRuleType })
  rule_type: DataQualityRuleType;

  @Column({ type: 'enum', enum: DataQualitySeverity, default: DataQualitySeverity.ERROR })
  severity: DataQualitySeverity;

  @Column({ type: 'jsonb', nullable: true })
  condition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  remediation: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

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

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mdm_data_quality_results')
@Index(['organization_id', 'rule_id', 'run_date'])
@Index(['organization_id', 'entity_type', 'run_date'])
export class DataQualityResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  rule_id: string;

  @ManyToOne(() => DataQualityRule)
  @JoinColumn({ name: 'rule_id' })
  rule: DataQualityRule;

  @Column({ type: 'enum', enum: EntityType })
  entity_type: EntityType;

  @Column({ type: 'date' })
  run_date: Date;

  @Column({ type: 'int', default: 0 })
  total_records: number;

  @Column({ type: 'int', default: 0 })
  passed_records: number;

  @Column({ type: 'int', default: 0 })
  failed_records: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  pass_rate: number;

  @Column({ type: 'jsonb', nullable: true })
  failed_record_ids: string[];

  @Column({ type: 'jsonb', nullable: true })
  failure_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

export enum StewardshipRole {
  DATA_OWNER = 'data_owner',
  DATA_STEWARD = 'data_steward',
  DATA_CUSTODIAN = 'data_custodian',
  DATA_CONSUMER = 'data_consumer',
}

export enum StewardshipStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING = 'pending',
}

@Entity('mdm_stewardships')
@Index(['organization_id', 'entity_type', 'steward_id'])
@Index(['organization_id', 'role', 'status'])
export class Stewardship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: EntityType })
  entity_type: EntityType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  hierarchy_id: string;

  @ManyToOne(() => Hierarchy, { nullable: true })
  @JoinColumn({ name: 'hierarchy_id' })
  hierarchy: Hierarchy;

  @Column({ type: 'enum', enum: StewardshipRole })
  role: StewardshipRole;

  @Column({ type: 'enum', enum: StewardshipStatus, default: StewardshipStatus.ACTIVE })
  status: StewardshipStatus;

  @Column({ type: 'uuid' })
  @Index()
  steward_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'steward_id' })
  steward: User;

  @Column({ type: 'jsonb', nullable: true })
  responsibilities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  scope: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  delegated_from_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'delegated_from_id' })
  delegated_from: User;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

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

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum WorkflowInstanceStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

@Entity('mdm_workflows')
@Index(['organization_id', 'entity_type', 'status'])
export class Workflow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: EntityType })
  entity_type: EntityType;

  @Column({ type: 'enum', enum: WorkflowStatus, default: WorkflowStatus.DRAFT })
  status: WorkflowStatus;

  @Column({ type: 'jsonb', nullable: true })
  steps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rules: Record<string, any>;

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

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkflowInstance, (i) => i.workflow)
  instances: WorkflowInstance[];
}

@Entity('mdm_workflow_instances')
@Index(['workflow_id', 'status'])
@Index(['record_id', 'status'])
@Index(['current_assignee_id', 'status'])
export class WorkflowInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  workflow_id: string;

  @ManyToOne(() => Workflow, (w) => w.instances, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  @Column({ type: 'uuid' })
  @Index()
  record_id: string;

  @ManyToOne(() => MasterRecord, { nullable: true })
  @JoinColumn({ name: 'record_id' })
  record: MasterRecord;

  @Column({ type: 'enum', enum: WorkflowInstanceStatus, default: WorkflowInstanceStatus.PENDING })
  status: WorkflowInstanceStatus;

  @Column({ type: 'int', default: 0 })
  current_step: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  current_assignee_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'current_assignee_id' })
  current_assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  step_history: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  form_data: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
