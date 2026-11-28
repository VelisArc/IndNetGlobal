import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum RetentionAction {
  ARCHIVE = 'archive',
  DELETE = 'delete',
  ANONYMIZE = 'anonymize',
  MASK = 'mask',
  ENCRYPT = 'encrypt',
  MOVE_TO_COLD_STORAGE = 'move_to_cold_storage',
  LEGAL_HOLD = 'legal_hold',
  REVIEW = 'review',
}

export enum RetentionTrigger {
  CREATION_DATE = 'creation_date',
  LAST_MODIFIED = 'last_modified',
  LAST_ACCESSED = 'last_accessed',
  BUSINESS_EVENT = 'business_event',
  CONTRACT_END = 'contract_end',
  EMPLOYEE_TERMINATION = 'employee_termination',
  CUSTOM_DATE_FIELD = 'custom_date_field',
}

export enum RetentionPolicyStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  ARCHIVED = 'archived',
}

@Entity('dg_data_retention_policies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'entity_name'])
@Index(['organization_id', 'trigger_type'])
export class DataRetentionPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'policy_code', length: 50 })
  policy_code: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RetentionPolicyStatus, default: RetentionPolicyStatus.DRAFT })
  status: RetentionPolicyStatus;

  @Column({ name: 'entity_name', length: 255 })
  entity_name: string;

  @Column({ name: 'system_name', length: 255 })
  system_name: string;

  @Column({ name: 'data_classification_id', nullable: true })
  data_classification_id: string;

  @Column({ name: 'filter_conditions', type: 'jsonb', nullable: true })
  filter_conditions: Record<string, any>;

  @Column({ type: 'enum', enum: RetentionTrigger })
  trigger_type: RetentionTrigger;

  @Column({ name: 'trigger_date_field', length: 100, nullable: true })
  trigger_date_field: string;

  @Column({ name: 'trigger_business_event', length: 255, nullable: true })
  trigger_business_event: string;

  @Column({ name: 'retention_period_days' })
  retention_period_days: number;

  @Column({ name: 'grace_period_days', default: 0 })
  grace_period_days: number;

  @Column({ type: 'enum', enum: RetentionAction, default: RetentionAction.DELETE })
  action: RetentionAction;

  @Column({ name: 'action_parameters', type: 'jsonb', nullable: true })
  action_parameters: {
    archive_location?: string;
    encryption_key_id?: string;
    masking_rules?: Record<string, any>;
    anonymization_method?: string;
    fields?: string[];
    hard_delete?: boolean;
    legal_hold_check?: boolean;
    notification_recipients?: string[];
    approval_required?: boolean;
    approval_workflow_id?: string;
  };

  @Column({ name: 'schedule', type: 'jsonb', nullable: true })
  schedule: {
    type: 'continuous' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'on_demand';
    cron_expression?: string;
    timezone?: string;
    batch_size?: number;
    batch_window?: { start: string; end: string };
  };

  @Column({ name: 'last_run_at', nullable: true })
  last_run_at: Date;

  @Column({ name: 'last_run_status', length: 20, nullable: true })
  last_run_status: string;

  @Column({ name: 'last_run_results', type: 'jsonb', nullable: true })
  last_run_results: {
    total_records_evaluated: number;
    records_actioned: number;
    records_skipped: number;
    records_failed: number;
    errors: Array<{ record_id: string; error: string }>;
    execution_time_ms: number;
  };

  @Column({ name: 'next_run_at', nullable: true })
  next_run_at: Date;

  @Column({ name: 'legal_hold_exempt', default: false })
  legal_hold_exempt: boolean;

  @Column({ name: 'compliance_frameworks', type: 'simple-array', nullable: true })
  compliance_frameworks: string[];

  @Column({ name: 'regulatory_citations', type: 'jsonb', nullable: true })
  regulatory_citations: Array<{
    framework: string;
    section: string;
    description: string;
    url?: string;
  }>;

  @Column({ name: 'business_justification', type: 'text', nullable: true })
  business_justification: string;

  @Column({ name: 'risk_assessment', type: 'jsonb', nullable: true })
  risk_assessment: {
    data_loss_risk: 'low' | 'medium' | 'high';
    compliance_risk: 'low' | 'medium' | 'high';
    operational_impact: 'low' | 'medium' | 'high';
    mitigation_measures: string[];
  };

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'review_frequency_days', default: 365 })
  review_frequency_days: number;

  @Column({ name: 'last_reviewed_at', nullable: true })
  last_reviewed_at: Date;

  @Column({ name: 'next_review_due_at', nullable: true })
  next_review_due_at: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
