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

export enum QualityRuleType {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
  TIMELINESS = 'timeliness',
  INTEGRITY = 'integrity',
  CONFORMITY = 'conformity',
}

export enum QualityRuleSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum QualityRuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
}

@Entity('dg_data_quality_rules')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'entity_name'])
export class DataQualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'rule_code', length: 50 })
  rule_code: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: QualityRuleType })
  type: QualityRuleType;

  @Column({ type: 'enum', enum: QualityRuleSeverity, default: QualityRuleSeverity.MEDIUM })
  severity: QualityRuleSeverity;

  @Column({ type: 'enum', enum: QualityRuleStatus, default: QualityRuleStatus.DRAFT })
  status: QualityRuleStatus;

  @Column({ name: 'entity_name', length: 255 })
  entity_name: string;

  @Column({ name: 'field_name', length: 255, nullable: true })
  field_name: string;

  @Column({ name: 'rule_definition', type: 'jsonb' })
  rule_definition: {
    condition: {
      type: 'sql' | 'javascript' | 'regex' | 'range' | 'enum' | 'custom_function' | 'cross_field' | 'referential';
      expression: string;
      parameters?: Record<string, any>;
    };
    threshold: {
      type: 'percentage' | 'count' | 'absolute';
      value: number;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
    };
    sampling?: {
      enabled: boolean;
      rate: number;
      method: 'random' | 'systematic' | 'stratified';
    };
  };

  @Column({ name: 'dimensions', type: 'simple-array' })
  dimensions: string[];

  @Column({ name: 'applicable_systems', type: 'simple-array', nullable: true })
  applicable_systems: string[];

  @Column({ name: 'schedule', type: 'jsonb', nullable: true })
  schedule: {
    type: 'continuous' | 'scheduled' | 'on_demand' | 'batch';
    cron_expression?: string;
    timezone?: string;
    batch_window?: { start: string; end: string };
  };

  @Column({ name: 'remediation', type: 'jsonb', nullable: true })
  remediation: {
    auto_remediate: boolean;
    remediation_action: 'reject' | 'quarantine' | 'correct' | 'flag' | 'notify' | 'default_value';
    correction_rules?: Array<{
      condition: string;
      action: string;
      parameters: Record<string, any>;
    }>;
    notification_recipients?: string[];
    escalation_policy_id?: string;
  };

  @Column({ name: 'last_run_at', nullable: true })
  last_run_at: Date;

  @Column({ name: 'last_run_status', length: 20, nullable: true })
  last_run_status: string;

  @Column({ name: 'last_run_results', type: 'jsonb', nullable: true })
  last_run_results: {
    total_records: number;
    passed_records: number;
    failed_records: number;
    error_rate: number;
    execution_time_ms: number;
    sample_details?: Array<{
      record_id: string;
      status: 'pass' | 'fail';
      value: any;
      expected: any;
    }>;
  };

  @Column({ name: 'consecutive_failures', default: 0 })
  consecutive_failures: number;

  @Column({ name: 'max_consecutive_failures', default: 5 })
  max_consecutive_failures: number;

  @Column({ name: 'alert_threshold', type: 'decimal', precision: 5, scale: 2, default: 5 })
  alert_threshold: number;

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

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}