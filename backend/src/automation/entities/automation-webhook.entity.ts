import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum WebhookEvent {
  AUTOMATION_STARTED = 'automation_started',
  AUTOMATION_COMPLETED = 'automation_completed',
  AUTOMATION_FAILED = 'automation_failed',
  STEP_STARTED = 'step_started',
  STEP_COMPLETED = 'step_completed',
  STEP_FAILED = 'step_failed',
  APPROVAL_REQUIRED = 'approval_required',
  HUMAN_TASK_ASSIGNED = 'human_task_assigned',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILED = 'failed',
}

@Entity('automation_webhooks')
@Index(['organization_id', 'status'])
@Index(['url', 'status'])
export class AutomationWebhookEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 500 })
  url: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', array: true, default: [] })
  events: WebhookEvent[];

  @Column({ type: 'jsonb', default: {} })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  retry_policy: Record<string, any>;

  @Column({
    type: 'enum',
    enum: WebhookStatus,
    default: WebhookStatus.ACTIVE,
  })
  status: WebhookStatus;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_triggered_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_success_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_failure_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'boolean', default: true })
  verify_ssl: boolean;

  @Column({ type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
