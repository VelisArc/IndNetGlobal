import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RETRY_STATUS = ['pending', 'sent', 'failed', 'dead_lettered'] as const;

export type WebhookRetryStatus = (typeof RETRY_STATUS)[number];

@Entity('webhook_retries')
@Index('IDX_webhook_retries_next', ['next_retry_at'])
@Index('IDX_webhook_retries_status', ['status'])
@Index('IDX_webhook_retries_endpoint', ['endpoint_url'])
export class WebhookRetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 500 })
  endpoint_url: string;

  @Column({ length: 100 })
  event_type: string;

  @Column('simple-json', { default: '{}' })
  payload: Record<string, unknown>;

  @Column({ type: 'int', default: 0 })
  attempt: number;

  @Column({ type: 'int', default: 0 })
  max_attempts: number;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: WebhookRetryStatus;

  @Column({ type: 'timestamp with time zone' })
  next_retry_at: Date;

  @Column({ type: 'text', default: '' })
  last_error: string;

  @Column({ type: 'int', default: 0 })
  response_status_code: number;

  @Column({ type: 'text', default: '' })
  response_body: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
