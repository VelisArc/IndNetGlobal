import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum StreamSourceType {
  KAFKA = 'kafka',
  KINESIS = 'kinesis',
  MQTT = 'mqtt',
  WEBSOCKET = 'websocket',
  HTTP = 'http',
  DATABASE_CDC = 'database_cdc',
  FILE_WATCHER = 'file_watcher',
  API_WEBHOOK = 'api_webhook',
}

export enum StreamProcessorType {
  FILTER = 'filter',
  MAP = 'map',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  WINDOW = 'window',
  ENRICH = 'enrich',
  VALIDATE = 'validate',
  ROUTE = 'route',
}

export enum PipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  MAINTENANCE = 'maintenance',
}

export enum StreamStatus {
  RUNNING = 'running',
  STOPPED = 'stopped',
  BACKPRESSURE = 'backpressure',
  THROTTLED = 'throttled',
}

@Entity('stream_pipelines')
@Index(['organization_id', 'status'])
@Index(['stream_source_type'])
@Index(['created_at'])
export class StreamPipeline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  pipeline_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: StreamSourceType })
  stream_source_type: StreamSourceType;

  @Column({ type: 'jsonb', default: {} })
  source_config: any;

  @Column({ type: 'jsonb', default: [] })
  processors: any[];

  @Column({ type: 'jsonb', default: {} })
  sink_config: any;

  @Column({ type: 'jsonb', default: {} })
  window_config: any;

  @Column({ type: 'jsonb', default: {} })
  scaling_config: any;

  @Column({ type: 'jsonb', default: {} })
  fault_tolerance_config: any;

  @Column({ type: 'enum', enum: PipelineStatus, default: PipelineStatus.DRAFT })
  status: PipelineStatus;

  @Column({ type: 'integer', default: 0 })
  max_parallelism: number;

  @Column({ type: 'integer', default: 0 })
  current_parallelism: number;

  @Column({ type: 'integer', default: 0 })
  total_events_processed: number;

  @Column({ type: 'integer', default: 0 })
  total_events_failed: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  events_per_second: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_event_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  stopped_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('stream_metrics')
@Index(['organization_id', 'pipeline_id'])
@Index(['timestamp'])
export class StreamMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  pipeline_id: string;

  @Column({ type: 'varchar' })
  metric_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  metric_value: number;

  @Column({ type: 'jsonb', default: {} })
  dimensions: any;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;

  @Column({ type: 'jsonb', default: {} })
  tags: any;

  @CreateDateColumn()
  created_at: Date;
}
