import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MessageStatus =
  | 'pending'
  | 'delivered'
  | 'consumed'
  | 'failed'
  | 'dead_lettered'
  | 'replayed'
  | 'superseded';

export type MessageType =
  | 'command'
  | 'event'
  | 'query'
  | 'reply'
  | 'integration_event';

/**
 * A single message on the Enterprise Integration Bus.
 *
 * Every message is tenant-scoped (`organization_id`) and carries an opaque
 * payload plus structured headers so consumers can route, transform and
 * replay without coupling to the producer's domain model.
 */
@Entity('eib_integration_messages')
@Index(['organization_id', 'topic'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'message_type'])
@Index(['correlation_id'])
@Index(['causation_id'])
@Index(['next_retry_at'])
@Index(['created_at'])
export class IntegrationMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_user_id: string;

  @Column({ length: 200 })
  topic: string;

  @Column({ length: 200, nullable: true })
  subject: string;

  @Column('simple-json')
  payload: Record<string, any>;

  @Column({ length: 100, nullable: true })
  correlation_id: string;

  @Column({ length: 100, nullable: true })
  causation_id: string;

  @Column({ length: 40, default: 'event' })
  message_type: MessageType;

  @Column({ length: 20, default: 'pending' })
  status: MessageStatus;

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'int', default: 3 })
  max_retries: number;

  @Column({ type: Date, nullable: true })
  next_retry_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  consumed_at: Date;

  @Column({ length: 100, nullable: true })
  consumed_by: string;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
