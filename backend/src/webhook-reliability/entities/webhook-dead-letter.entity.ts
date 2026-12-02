import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DEAD_LETTER_STATUS = ['pending_review', 'replayed', 'discarded'] as const;

export type DeadLetterStatus = (typeof DEAD_LETTER_STATUS)[number];

@Entity('webhook_dead_letters')
@Index('IDX_webhook_dlq_org', ['organization_id'])
@Index('IDX_webhook_dlq_status', ['status'])
@Index('IDX_webhook_dlq_endpoint', ['endpoint_url'])
@Index('IDX_webhook_dlq_created', ['created_at'])
export class WebhookDeadLetter {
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
  attempts: number;

  @Column({ type: 'text', default: '' })
  last_error: string;

  @Column({ type: 'int', default: 0 })
  last_response_status: number;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending_review',
  })
  status: DeadLetterStatus;

  @Column({ type: 'timestamp with time zone', nullable: true })
  replayed_at: Date | null;

  @Column('uuid', { nullable: true })
  replayed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
