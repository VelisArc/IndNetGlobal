import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum StreamProcessorType {
  KAFKA_CONNECT = 'kafka_connect',
  KINESIS = 'kinesis',
  PULSAR = 'pulsar',
  NATS = 'nats',
  REDIS_STREAMS = 'redis_streams',
  RABBITMQ = 'rabbitmq',
  CUSTOM = 'custom',
}

export enum ProcessorStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
}

@Entity('stream_processors')
@Index(['organization_id'])
@Index(['processor_type', 'status'])
export class StreamProcessor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'enum', enum: StreamProcessorType })
  processor_type: StreamProcessorType;

  @Column({ type: 'enum', enum: ProcessorStatus })
  status: ProcessorStatus;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  connection_config: {
    endpoint: string;
    port?: number;
    tls_enabled: boolean;
    authentication: {
      type: 'none' | 'api_key' | 'oauth' | 'mutual_tls';
      credentials: Record<string, string>;
    };
    buffer_settings?: {
      batch_size: number;
      linger_ms: number;
      compression?: 'none' | 'gzip' | 'snappy' | 'lz4';
    };
  };

  @Column({ type: 'jsonb' })
  topics: Array<{
    name: string;
    partitions?: number;
    replication_factor?: number;
    retention_hours?: number;
    consumer_group?: string;
  }>;

  @Column({ type: 'jsonb' })
  stream_processors: Array<{
    name: string;
    type: 'filter' | 'transform' | 'join' | 'aggregate' | 'window' | 'enrichment' | 'enrich';
    input_topic: string;
    output_topic: string;
    config: Record<string, any>;
    parallelism?: number;
  }>;

  @Column({ type: 'jsonb' })
  event_time_config: {
    source_field: string;
    timestamp_format: 'epoch' | 'iso8601' | 'regex';
    out_of_orderness_tolerance_ms: number;
    allowed_lateness_ms: number;
  };

  @Column({ type: 'jsonb' })
  windowing: Array<{
    window_type: 'tumbling' | 'sliding' | 'session' | 'skip';
    window_size_ms: number;
    slide_interval_ms?: number;
    key_field?: string;
    allowed_lateness_ms?: number;
  }>;

  @Column({ type: 'jsonb' })
  alert_rules: Array<{
    name: string;
    condition: string;
    severity: 'info' | 'warning' | 'critical';
    actions: Array<{
      type: 'notification' | 'webhook' | 'dead_letter_queue' | 'correction';
      target: string;
      payload?: any;
    }>;
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb' })
  metrics: {
    consumer_lag?: number;
    producer_lag?: number;
    message_rate_per_sec: number;
    avg_processing_time_ms: number;
    error_rate: number;
    throughput_bytes_per_sec: number;
  };

  @Column({ type: 'jsonb' })
  schema_validation: {
    enabled: boolean;
    schema_id?: string;
    strict_mode: boolean;
  };

  @Column({ type: 'jsonb' })
  dead_letter_config: {
    enabled: boolean;
    topic?: string;
    max_retries: number;
    retry_backoff_ms: number;
  };

  @Column({ type: 'jsonb' })
  security: {
    encryption_at_rest: boolean;
    encryption_in_transit: boolean;
    access_control: Array<{
      principal: string;
      permissions: string[];
    }>;
  };

  @Column({ nullable: true })
  current_lag: number;

  @Column({ nullable: true })
  last_processed_offset: number;

  @Column({ nullable: true })
  last_error: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_heartbeat: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'consumers', type: 'jsonb', nullable: true })
  consumers: any;
  @Column({ name: 'producers', type: 'jsonb', nullable: true })
  producers: any;
}