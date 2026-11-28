import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventTopic } from './event-topic.entity';
import { EventStream } from './event-stream.entity';

export enum SubscriptionType {
  CONSUMER_GROUP = 'consumer_group',
  EXACTLY_ONCE = 'exactly_once',
  AT_LEAST_ONCE = 'at_least_once',
  AT_MOST_ONCE = 'at_most_once',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  STOPPED = 'stopped',
  ERROR = 'error',
  REBALANCING = 'rebalancing',
}

export enum OffsetResetStrategy {
  EARLIEST = 'earliest',
  LATEST = 'latest',
  NONE = 'none',
}

export enum EventProcessingMode {
  REAL_TIME = 'real_time',
  BATCH = 'batch',
}

export const EventSubscriptionStatus = SubscriptionStatus;
export type EventSubscriptionStatus = SubscriptionStatus;
export const EventSubscriptionType = SubscriptionType;
export type EventSubscriptionType = SubscriptionType;

@Entity('event_subscriptions')
@Index(['topicId', 'consumerGroup'])
@Index(['status'])
@Index(['organizationId'])
export class EventSubscription {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  topicId: string;

  @ManyToOne(() => EventTopic, topic => topic.subscriptions, { nullable: true })
  @JoinColumn({ name: 'topicId' })
  topic: EventTopic;

  @Column('uuid', { nullable: true })
  event_stream_id: string;

  @ManyToOne(() => EventStream, stream => stream.subscriptions, { nullable: true })
  @JoinColumn({ name: 'event_stream_id' })
  event_stream: EventStream;

  @Column('varchar', { length: 255, nullable: true })
  consumerGroup: string;

  @Column('varchar', { length: 100, nullable: true })
  subscriberId: string;

  @Column('varchar', { length: 255, nullable: true })
  subscriberName: string;

  @Column({ type: 'enum', enum: SubscriptionType, default: SubscriptionType.CONSUMER_GROUP })
  type: SubscriptionType;

  @Column('varchar', { length: 40, nullable: true })
  subscription_type: SubscriptionType;

  @Column('varchar', { length: 255, nullable: true })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('varchar', { length: 255, nullable: true })
  client_id: string;

  @Column('varchar', { length: 40, default: EventProcessingMode.REAL_TIME })
  processing_mode: EventProcessingMode;

  @Column({ type: 'enum', enum: SubscriptionStatus, default: SubscriptionStatus.ACTIVE })
  status: SubscriptionStatus;

  @Column({ type: 'enum', enum: OffsetResetStrategy, default: OffsetResetStrategy.LATEST })
  offsetReset: OffsetResetStrategy;

  @Column('boolean', { default: true })
  enableAutoCommit: boolean;

  @Column('int', { default: 5000 })
  autoCommitIntervalMs: number;

  @Column('int', { default: 500 })
  maxPollRecords: number;

  @Column('int', { default: 300000 })
  maxPollIntervalMs: number;

  @Column('int', { default: 10000 })
  sessionTimeoutMs: number;

  @Column('int', { default: 3000 })
  heartbeatIntervalMs: number;

  @Column('jsonb', { nullable: true })
  filter: SubscriptionFilter;

  @Column('jsonb', { nullable: true })
  filter_config: {
    topics?: string[];
    topic_patterns?: string[];
    headers?: Record<string, string>;
    key_pattern?: string;
  };

  @Column('jsonb', { nullable: true })
  handler_config: {
    timeout_ms?: number;
    fallback_handler?: string;
    retry_policy?: {
      max_attempts?: number;
      initial_backoff_ms?: number;
      backoff_multiplier?: number;
      max_backoff_ms?: number;
    };
  };

  @Column('jsonb', { nullable: true })
  processing_config: Record<string, any>;

  @Column('jsonb', { nullable: true })
  output_config: Record<string, any>;

  @Column('jsonb', { nullable: true })
  scaling_config: Record<string, any>;

  @Column('jsonb', { nullable: true })
  monitoring_config: Record<string, any>;

  @Column('bigint', { default: 0 })
  events_processed: string;

  @Column('bigint', { default: 0 })
  events_failed: string;

  @Column('bigint', { default: 0 })
  events_retried: string;

  @Column('bigint', { default: 0 })
  events_dead_lettered: string;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  avg_processing_time_ms: string;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  p99_processing_time_ms: string;

  @Column('bigint', { default: 0 })
  current_lag: string;

  @Column('bigint', { default: 0 })
  max_lag: string;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  current_throughput_eps: string;

  @Column('timestamp', { nullable: true })
  last_event_at: Date;

  @Column('timestamp', { nullable: true })
  last_checkpoint_at: Date;

  @Column('text', { nullable: true })
  last_error_message: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  deadLetterConfig: DeadLetterConfig;

  @Column('timestamp', { nullable: true })
  lastProcessedAt: Date;

  @Column('bigint', { default: 0 })
  processedCount: string;

  @Column('bigint', { default: 0 })
  errorCount: string;

  @Column('timestamp', { nullable: true })
  lastErrorAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface SubscriptionFilter {
  type: 'predicate' | 'topic' | 'header' | 'key' | 'custom';
  expression?: string;
  headers?: Record<string, string>;
  keyPattern?: string;
  customFunction?: string;
}

export interface DeadLetterConfig {
  enabled: boolean;
  maxRetries: number;
  retryDelayMs: number;
  backoffMultiplier: number;
  deadLetterTopic?: string;
  includeHeaders: boolean;
}
