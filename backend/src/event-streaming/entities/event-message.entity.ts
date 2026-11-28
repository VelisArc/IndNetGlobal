import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventTopic } from './event-topic.entity';

export enum MessageStatus {
  PENDING = 'pending',
  PRODUCED = 'produced',
  CONSUMED = 'consumed',
  FAILED = 'failed',
  DEAD_LETTER = 'dead_letter',
  EXPIRED = 'expired',
}

export enum DeliveryGuarantee {
  AT_MOST_ONCE = 'at_most_once',
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
}

@Entity('event_messages')
@Index(['topicId', 'producedAt'])
@Index(['subscriptionId', 'status'])
@Index(['correlationId'])
@Index(['status', 'producedAt'])
export class EventMessage {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  topicId: string;

  @ManyToOne(() => EventTopic)
  @JoinColumn({ name: 'topicId' })
  topic: EventTopic;

  @Column('uuid', { nullable: true })
  subscriptionId: string;

  @Column('int', { nullable: true })
  partition: number;

  @Column('bigint', { nullable: true })
  offset: string;

  @Column('varchar', { length: 255, nullable: true })
  key: string;

  @Column('jsonb')
  headers: Record<string, string>;

  @Column('jsonb')
  payload: any;

  @Column('varchar', { length: 255, nullable: true })
  correlationId: string;

  @Column('varchar', { length: 255, nullable: true })
  causationId: string;

  @Column({ type: 'enum', enum: MessageStatus, default: MessageStatus.PENDING })
  status: MessageStatus;

  @Column({ type: 'enum', enum: DeliveryGuarantee, default: DeliveryGuarantee.AT_LEAST_ONCE })
  deliveryGuarantee: DeliveryGuarantee;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column('int', { default: 3 })
  maxRetries: number;

  @Column('timestamp', { nullable: true })
  producedAt: Date;

  @Column('timestamp', { nullable: true })
  consumedAt: Date;

  @Column('timestamp', { nullable: true })
  expiresAt: Date;

  @Column('bigint', { nullable: true })
  latencyMs: string;

  @Column('text', { nullable: true })
  error: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tracing: TracingContext;

  @CreateDateColumn()
  createdAt: Date;
}

export interface TracingContext {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  sampled: boolean;
  baggage?: Record<string, string>;
}
