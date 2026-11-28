import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { EventSubscription } from './event-subscription.entity';
import { EventSchema } from './event-schema.entity';
import { EventProcessingLog } from './event-processing-log.entity';

export enum EventStreamStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  MAINTENANCE = 'maintenance',
}

export enum EventStreamType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS_STREAMS = 'redis_streams',
  AWS_KINESIS = 'aws_kinesis',
  AWS_SQS = 'aws_sqs',
  AZURE_EVENT_HUBS = 'azure_event_hubs',
  GOOGLE_PUBSUB = 'google_pubsub',
  RABBITMQ = 'rabbitmq',
  NATS = 'nats',
  HTTP_WEBHOOK = 'http_webhook',
  WEBSOCKET = 'websocket',
  SERVER_SENT_EVENTS = 'server_sent_events',
  IN_MEMORY = 'in_memory',
}

export enum EventDeliveryGuarantee {
  AT_MOST_ONCE = 'at_most_once',
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
}

@Entity('event_streams')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['key', 'organization_id'], { unique: true })
export class EventStream {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: EventStreamType,
  })
  type: EventStreamType;

  @Column({
    type: 'enum',
    enum: EventStreamStatus,
    default: EventStreamStatus.ACTIVE,
  })
  status: EventStreamStatus;

  @Column('simple-json')
  connection_config: {
    brokers?: string[];
    topic?: string;
    consumer_group?: string;
    client_id?: string;
    sasl?: {
      mechanism: string;
      username: string;
      password: string;
    };
    ssl?: {
      enabled: boolean;
      ca_cert?: string;
      client_cert?: string;
      client_key?: string;
    };
    aws?: {
      region: string;
      access_key_id: string;
      secret_access_key: string;
      stream_name: string;
    };
    azure?: {
      namespace: string;
      event_hub_name: string;
      connection_string: string;
    };
    gcp?: {
      project_id: string;
      topic_name: string;
      credentials: string;
    };
    rabbitmq?: {
      host: string;
      port: number;
      username: string;
      password: string;
      vhost: string;
      exchange: string;
    };
    nats?: {
      servers: string[];
      token?: string;
      credentials?: string;
    };
    webhook?: {
      url: string;
      headers?: Record<string, string>;
      secret?: string;
      timeout_ms?: number;
      retry_policy?: {
        max_attempts: number;
        backoff_ms: number;
        backoff_multiplier: number;
      };
    };
    websocket?: {
      url: string;
      protocols?: string[];
      headers?: Record<string, string>;
    };
    sse?: {
      url: string;
      headers?: Record<string, string>;
      reconnect_interval_ms?: number;
    };
    custom?: Record<string, any>;
  };

  @Column({
    type: 'enum',
    enum: EventDeliveryGuarantee,
    default: EventDeliveryGuarantee.AT_LEAST_ONCE,
  })
  delivery_guarantee: EventDeliveryGuarantee;

  @Column({ type: 'int', default: 1 })
  partitions: number;

  @Column({ type: 'int', default: 1 })
  replication_factor: number;

  @Column('simple-json', { nullable: true })
  retention_config: {
    retention_hours?: number;
    retention_bytes?: number;
    cleanup_policy?: 'delete' | 'compact' | 'compact,delete';
    min_cleanable_dirty_ratio?: number;
  };

  @Column('simple-json', { nullable: true })
  producer_config: {
    acks?: 'all' | '1' | '0';
    retries?: number;
    retry_backoff_ms?: number;
    batch_size?: number;
    linger_ms?: number;
    buffer_memory?: number;
    compression_type?: 'none' | 'gzip' | 'snappy' | 'lz4' | 'zstd';
    max_in_flight_requests?: number;
    enable_idempotence?: boolean;
    transactional_id?: string;
    transaction_timeout_ms?: number;
  };

  @Column('simple-json', { nullable: true })
  consumer_config: {
    auto_offset_reset?: 'earliest' | 'latest' | 'none';
    enable_auto_commit?: boolean;
    auto_commit_interval_ms?: number;
    max_poll_records?: number;
    max_poll_interval_ms?: number;
    session_timeout_ms?: number;
    heartbeat_interval_ms?: number;
    max_bytes_per_partition?: number;
    fetch_min_bytes?: number;
    fetch_max_wait_ms?: number;
  };

  @Column('simple-json', { nullable: true })
  schema_config: {
    registry_url?: string;
    subject_name_strategy?: 'topic' | 'topic-record' | 'record';
    compatibility_level?: 'BACKWARD' | 'FORWARD' | 'FULL' | 'NONE' | 'BACKWARD_TRANSITIVE' | 'FORWARD_TRANSITIVE' | 'FULL_TRANSITIVE';
    validate_schemas?: boolean;
    normalize_schemas?: boolean;
  };

  @Column('simple-json', { nullable: true })
  monitoring_config: {
    metrics_enabled?: boolean;
    metrics_port?: number;
    health_check_interval_ms?: number;
    lag_alert_threshold?: number;
    lag_alert_interval_ms?: number;
    throughput_alert_threshold?: number;
    error_rate_alert_threshold?: number;
  };

  @Column('simple-json', { nullable: true })
  dead_letter_config: {
    enabled: boolean;
    topic?: string;
    max_retries?: number;
    retry_backoff_ms?: number;
    include_original_message?: boolean;
    include_error_context?: boolean;
  };

  @Column('simple-json', { nullable: true })
  transformation_config: {
    enabled: boolean;
    transformations: Array<{
      id: string;
      type: 'filter' | 'map' | 'flatmap' | 'aggregate' | 'join' | 'window' | 'custom';
      config: Record<string, any>;
      order: number;
    }>;
  };

  @Column('simple-json', { nullable: true })
  access_control: {
    produce_roles?: string[];
    consume_roles?: string[];
    admin_roles?: string[];
    ip_whitelist?: string[];
    ip_blacklist?: string[];
  };

  @Column('simple-json', { nullable: true })
  tags: Record<string, string>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => EventSubscription, (s) => s.event_stream)
  subscriptions: EventSubscription[];

  @OneToMany(() => EventSchema, (s) => s.event_stream)
  schemas: EventSchema[];

  @OneToMany(() => EventProcessingLog, (l) => l.event_stream)
  processing_logs: EventProcessingLog[];

  @Column({ type: 'bigint', default: 0 })
  total_events_produced: number;

  @Column({ type: 'bigint', default: 0 })
  total_events_consumed: number;

  @Column({ type: 'bigint', default: 0 })
  total_events_failed: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p99_latency_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  current_throughput_eps: number; // events per second

  @Column({ nullable: true })
  last_event_at: Date;

  @Column({ nullable: true })
  last_error_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}