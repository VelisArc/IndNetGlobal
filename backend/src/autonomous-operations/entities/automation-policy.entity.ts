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

export enum AutomationPolicyType {
  SCALE_RESOURCES = 'scale_resources',
  RESTART_SERVICE = 'restart_service',
  FAILOVER = 'failover',
  PATCH_APPLY = 'patch_apply',
  CLEANUP = 'cleanup',
  ALERT_ROUTE = 'alert_route',
  CUSTOM_SCRIPT = 'custom_script',
}

export enum AutomationPolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  PAUSED = 'paused',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
}

@Entity('automation_policies')
@Index(['organization_id', 'status'])
@Index(['policy_type'])
@Index(['created_at'])
export class AutomationPolicy {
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

  @Column({ type: 'enum', enum: AutomationPolicyType })
  policy_type: AutomationPolicyType;

  @Column({ type: 'enum', enum: AutomationPolicyStatus, default: AutomationPolicyStatus.DRAFT })
  status: AutomationPolicyStatus;

  @Column({ type: 'jsonb', default: {} })
  trigger_conditions: any;

  @Column({ type: 'jsonb', default: {} })
  actions: any;

  @Column({ type: 'jsonb', default: {} })
  parameters: any;

  @Column({ type: 'jsonb', default: {} })
  approval_config: any;

  @Column({ type: 'integer', default: 0 })
  max_retries: number;

  @Column({ type: 'integer', default: 300 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: false })
  require_approval: boolean;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  execution_count: number;

  @Column({ type: 'integer', default: 0 })
  success_count: number;

  @Column({ type: 'integer', default: 0 })
  failure_count: number;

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

@Entity('automation_executions')
@Index(['organization_id', 'policy_id'])
@Index(['status'])
@Index(['started_at'])
export class AutomationExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  status: ExecutionStatus;

  @Column({ type: 'jsonb', default: {} })
  input_parameters: any;

  @Column({ type: 'jsonb', default: {} })
  output_result: any;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'integer', default: 0 })
  retry_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
