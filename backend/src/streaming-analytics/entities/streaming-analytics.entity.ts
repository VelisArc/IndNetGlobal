import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum StreamSourceType {
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS_STREAMS = 'redis_streams',
  HTTP_WEBHOOK = 'http_webhook',
  WEBSOCKET = 'websocket',
  MQTT = 'mqtt',
  DATABASE_CDC = 'database_cdc',
  CUSTOM = 'custom',
}

export enum StreamStatus {
  CREATED = 'created',
  STARTING = 'starting',
  RUNNING = 'running',
  PAUSED = 'paused',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  ERROR = 'error',
  DEGRADED = 'degraded',
}

export enum ProcessingMode {
  AT_LEAST_ONCE = 'at_least_once',
  EXACTLY_ONCE = 'exactly_once',
  AT_MOST_ONCE = 'at_most_once',
}

export enum WindowType {
  TUMBLING = 'tumbling',
  HOPPING = 'hopping',
  SESSION = 'session',
  SLIDING = 'sliding',
  COUNT = 'count',
  GLOBAL = 'global',
}

export enum AggregationType {
  COUNT = 'count',
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  PERCENTILE = 'percentile',
  STDDEV = 'stddev',
  VARIANCE = 'variance',
  FIRST = 'first',
  LAST = 'last',
  COLLECT = 'collect',
  CUSTOM = 'custom',
}

export enum PatternType {
  SEQUENCE = 'sequence',
  AND = 'and',
  OR = 'or',
  NOT = 'not',
  WITHIN = 'within',
  FOLLOWED_BY = 'followed_by',
  NOT_FOLLOWED_BY = 'not_followed_by',
  EVERY = 'every',
  REPEAT = 'repeat',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  EXPIRED = 'expired',
}

@Entity('stream_sources')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'source_type'])
export class StreamSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: StreamSourceType,
  })
  source_type: StreamSourceType;

  @Column({ type: 'jsonb', nullable: true })
  connection_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    fields: Array<{
      name: string;
      type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'timestamp';
      nullable: boolean;
      description?: string;
    }>;
    primary_key?: string[];
    timestamp_field?: string;
    watermark_config?: {
      strategy: 'bounded_out_of_orderness' | 'periodic' | 'punctuated';
      max_lateness_ms: number;
      idle_timeout_ms: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  processing_config: {
    parallelism: number;
    checkpoint_interval_ms: number;
    processing_mode: ProcessingMode;
    backpressure_strategy: 'buffer' | 'drop' | 'block';
    max_buffer_size: number;
  };

  @Column({
    type: 'enum',
    enum: StreamStatus,
    default: StreamStatus.CREATED,
  })
  status: StreamStatus;

  @Column({ name: 'started_by', type: 'uuid', nullable: true })
  started_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'started_by' })
  starter: User;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ name: 'stopped_at', type: 'timestamp', nullable: true })
  stopped_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    events_per_second: number;
    bytes_per_second: number;
    processing_latency_ms: number;
    backpressure_ratio: number;
    error_rate: number;
    checkpoint_duration_ms: number;
    last_checkpoint_at: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

@Entity('stream_processors')
@Index(['organization_id', 'status'])
@Index(['source_id'])
export class StreamProcessor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'source_id', type: 'uuid' })
  source_id: string;

  @ManyToOne(() => StreamSource, { nullable: true })
  @JoinColumn({ name: 'source_id' })
  source: StreamSource;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  processing_logic: {
    type: 'sql' | 'flink_sql' | 'ksql' | 'custom' | 'pattern' | 'ml_inference';
    query?: string;
    steps?: Array<{
      id: string;
      name: string;
      type: 'filter' | 'map' | 'flatmap' | 'aggregate' | 'join' | 'window' | 'pattern' | 'ml' | 'sink';
      config: Record<string, any>;
      input_streams: string[];
      output_stream: string;
    }>;
    pattern_definition?: PatternDefinition;
    ml_model_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  window_config: {
    window_type: WindowType;
    size_ms: number;
    slide_ms?: number;
    session_gap_ms?: number;
    count_size?: number;
    allowed_lateness_ms: number;
    trigger: 'count' | 'time' | 'watermark' | 'custom';
  };

  @Column({ type: 'jsonb', nullable: true })
  aggregation_config: {
    aggregations: Array<{
      id: string;
      name: string;
      type: AggregationType;
      field: string;
      output_field: string;
      parameters?: Record<string, any>;
      percentile?: number;
    }>;
    group_by: string[];
    having?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  output_config: {
    sinks: Array<{
      id: string;
      type: 'kafka' | 'pulsar' | 'redis' | 'http' | 'websocket' | 'database' | 'email' | 'slack' | 'pagerduty' | 'custom';
      config: Record<string, any>;
      format: 'json' | 'avro' | 'protobuf' | 'csv' | 'custom';
      batch_size: number;
      flush_interval_ms: number;
    }>;
    dead_letter_queue: {
      enabled: boolean;
      topic: string;
      max_retries: number;
    };
  };

  @Column({
    type: 'enum',
    enum: StreamStatus,
    default: StreamStatus.CREATED,
  })
  status: StreamStatus;

  @Column({ name: 'started_by', type: 'uuid', nullable: true })
  started_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'started_by' })
  starter: User;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ name: 'stopped_at', type: 'timestamp', nullable: true })
  stopped_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    events_processed: number;
    events_per_second: number;
    processing_latency_p50_ms: number;
    processing_latency_p99_ms: number;
    checkpoint_duration_ms: number;
    last_checkpoint_at: Date;
    backpressure_time_ms: number;
    error_count: number;
    dropped_events: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  scaling_config: {
    min_parallelism: number;
    max_parallelism: number;
    scale_up_threshold: number;
    scale_down_threshold: number;
    cooldown_period_ms: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;

  @OneToMany(() => StreamAlert, alert => alert.processor)
  alerts: StreamAlert[];
}

export interface PatternDefinition {
  name: string;
  pattern: PatternNode;
  within_ms?: number;
  strategy: 'skip_to_next' | 'skip_to_first' | 'no_skip';
}

export interface PatternNode {
  type: PatternType;
  name?: string;
  condition?: string;
  children?: PatternNode[];
  quantifier?: { min: number; max?: number };
  within_ms?: number;
}

@Entity('stream_alerts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['processor_id', 'status'])
@Index(['rule_id', 'status'])
export class StreamAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'processor_id', type: 'uuid' })
  processor_id: string;

  @ManyToOne(() => StreamProcessor, { nullable: true })
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ name: 'rule_id', type: 'uuid' })
  rule_id: string;

  @Column({ name: 'rule_name', length: 200 })
  rule_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.WARNING,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.ACTIVE,
  })
  status: AlertStatus;

  @Column({ type: 'jsonb', nullable: true })
  trigger_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ name: 'first_triggered_at', type: 'timestamp' })
  first_triggered_at: Date;

  @Column({ name: 'last_triggered_at', type: 'timestamp' })
  last_triggered_at: Date;

  @Column({ name: 'trigger_count', type: 'int', default: 1 })
  trigger_count: number;

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ name: 'acknowledged_at', type: 'timestamp', nullable: true })
  acknowledged_at: Date;

  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolved_at: Date;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ name: 'suppressed_until', type: 'timestamp', nullable: true })
  suppressed_until: Date;

  @Column({ type: 'jsonb', nullable: true })
  notifications_sent: Array<{
    channel: string;
    recipient: string;
    sent_at: Date;
    status: 'sent' | 'failed';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('stream_alert_rules')
@Index(['organization_id', 'enabled'])
@Index(['processor_id'])
export class StreamAlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'processor_id', type: 'uuid', nullable: true })
  processor_id: string;

  @ManyToOne(() => StreamProcessor, { nullable: true })
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  condition: {
    type: 'threshold' | 'anomaly' | 'pattern' | 'rate_of_change' | 'custom';
    expression: string;
    threshold?: number;
    operator?: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
    window_ms?: number;
    aggregation?: AggregationType;
    field?: string;
    group_by?: string[];
  };

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.WARNING,
  })
  severity: AlertSeverity;

  @Column({ name: 'cooldown_ms', type: 'bigint', default: 300000 })
  cooldown_ms: number;

  @Column({ name: 'auto_resolve', type: 'boolean', default: false })
  auto_resolve: boolean;

  @Column({ name: 'auto_resolve_condition', type: 'text', nullable: true })
  auto_resolve_condition: string;

  @Column({ type: 'jsonb', nullable: true })
  notification_channels: Array<{
    type: 'email' | 'slack' | 'webhook' | 'pagerduty' | 'sms' | 'push';
    config: Record<string, any>;
    template?: string;
  }>;

  @Column({ name: 'enabled', type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

@Entity('stream_dashboards')
@Index(['organization_id', 'is_public'])
export class StreamDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  layout: {
    widgets: Array<{
      id: string;
      type: 'line_chart' | 'bar_chart' | 'area_chart' | 'pie_chart' | 'gauge' | 'table' | 'metric' | 'heatmap' | 'sankey' | 'custom';
      title: string;
      position: { x: number; y: number; w: number; h: number };
      data_source: {
        processor_id: string;
        query: string;
        refresh_interval_ms: number;
      };
      visualization: Record<string, any>;
      thresholds?: Array<{
        value: number;
        color: string;
        label: string;
      }>;
    }>;
    global_filters: Array<{
      field: string;
      type: 'time_range' | 'select' | 'multi_select' | 'text' | 'number_range';
      default_value: any;
    }>;
    refresh_interval_ms: number;
    time_range: { from: string; to: string };
  };

  @Column({ name: 'is_public', type: 'boolean', default: false })
  is_public: boolean;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export interface StreamSourceDTO {
  name: string;
  description?: string;
  source_type: StreamSourceType;
  connection_config: Record<string, any>;
  schema: StreamSource['schema'];
  processing_config?: Partial<StreamSource['processing_config']>;
}

export interface StreamProcessorDTO {
  source_id: string;
  name: string;
  description?: string;
  processing_logic: StreamProcessor['processing_logic'];
  window_config?: StreamProcessor['window_config'];
  aggregation_config?: StreamProcessor['aggregation_config'];
  output_config?: StreamProcessor['output_config'];
  scaling_config?: StreamProcessor['scaling_config'];
}

export interface StreamAlertRuleDTO {
  processor_id?: string;
  name: string;
  description?: string;
  condition: StreamAlertRule['condition'];
  severity: AlertSeverity;
  cooldown_ms?: number;
  auto_resolve?: boolean;
  auto_resolve_condition?: string;
  notification_channels: StreamAlertRule['notification_channels'];
  enabled?: boolean;
}

export interface StreamDashboardDTO {
  name: string;
  description?: string;
  layout: StreamDashboard['layout'];
  is_public?: boolean;
}

export interface StreamQueryDTO {
  processor_id: string;
  query: string;
  time_range?: { from: Date; to: Date };
  limit?: number;
  offset?: number;
}
