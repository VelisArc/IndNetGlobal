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

export enum DataQualityDimension {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  TIMELINESS = 'timeliness',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
  INTEGRITY = 'integrity',
}

export enum DataQualityRuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum DataQualityExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  PASSED = 'passed',
  FAILED = 'failed',
  ERROR = 'error',
}

@Entity('data_quality_rules')
@Index(['organization_id', 'status'])
@Index(['dimension'])
@Index(['created_at'])
export class DataQualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataQualityDimension })
  dimension: DataQualityDimension;

  @Column({ type: 'enum', enum: DataQualityRuleStatus, default: DataQualityRuleStatus.DRAFT })
  status: DataQualityRuleStatus;

  @Column({ type: 'text', nullable: true })
  target_dataset: string;

  @Column({ type: 'text', nullable: true })
  target_column: string;

  @Column({ type: 'jsonb', default: {} })
  rule_definition: any;

  @Column({ type: 'jsonb', default: {} })
  threshold_config: any;

  @Column({ type: 'jsonb', default: {} })
  schedule_config: any;

  @Column({ type: 'jsonb', default: [] })
  notification_channels: string[];

  @Column({ type: 'integer', default: 0 })
  execution_count: number;

  @Column({ type: 'integer', default: 0 })
  pass_count: number;

  @Column({ type: 'integer', default: 0 })
  fail_count: number;

  @Column({ type: 'integer', default: 0 })
  error_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  pass_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  last_score: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_executed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('data_quality_executions')
@Index(['organization_id', 'rule_id'])
@Index(['execution_status'])
@Index(['started_at'])
export class DataQualityExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  rule_id: string;

  @Column({ type: 'enum', enum: DataQualityExecutionStatus, default: DataQualityExecutionStatus.PENDING })
  execution_status: DataQualityExecutionStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  score: number;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'jsonb', default: [] })
  failed_records: any[];

  @Column({ type: 'integer', default: 0 })
  total_records: number;

  @Column({ type: 'integer', default: 0 })
  passed_records: number;

  @Column({ type: 'integer', default: 0 })
  failed_records_count: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
