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
import { IntegrationEntity } from './integration.entity';

export enum WebhookEvent {
  INTEGRATION_SYNC_STARTED = 'integration_sync_started',
  INTEGRATION_SYNC_COMPLETED = 'integration_sync_completed',
  INTEGRATION_SYNC_FAILED = 'integration_sync_failed',
  RECORD_CREATED = 'record_created',
  RECORD_UPDATED = 'record_updated',
  RECORD_DELETED = 'record_deleted',
  DATA_CHANGED = 'data_changed',
  ERROR_OCCURRED = 'error_occurred',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  AUTHENTICATION_FAILED = 'authentication_failed',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILED = 'failed',
  PAUSED = 'paused',
}

@Entity('integration_webhooks')
@Index(['integration_id', 'status'])
@Index(['url', 'status'])
@Index(['organization_id', 'status'])
export class WebhookEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  integration_id: string;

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

  @ManyToOne(() => IntegrationEntity, (integration) => integration.webhooks)
  @JoinColumn({ name: 'integration_id' })
  integration: IntegrationEntity;
}
