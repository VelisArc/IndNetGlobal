import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { EventStream } from './event-stream.entity';
import { EventSubscription } from './event-subscription.entity';

export enum EventProcessingStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
  RETRYING = 'retrying',
  DEAD_LETTERED = 'dead_lettered',
  FILTERED = 'filtered',
  TRANSFORMED = 'transformed',
  PARTIAL = 'partial',
}

export enum EventProcessingStage {
  RECEIVED = 'received',
  DESERIALIZED = 'deserialized',
  VALIDATED = 'validated',
  TRANSFORMED = 'transformed',
  ROUTED = 'routed',
  PROCESSED = 'processed',
  ACKNOWLEDGED = 'acknowledged',
  OUTPUT = 'output',
  COMPLETED = 'completed',
}

@Entity('event_processing_logs')
@Index(['organization_id', 'event_stream_id'])
@Index(['organization_id', 'subscription_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'stage'])
@Index(['organization_id', 'timestamp'])
@Index(['correlation_id'])
@Index(['causation_id'])
@Index(['event_id'])
export class EventProcessingLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  event_stream_id: string;

  @ManyToOne(() => EventStream)
  @JoinColumn({ name: 'event_stream_id' })
  event_stream: EventStream;

  @Column({ nullable: true })
  subscription_id: string;

  @ManyToOne(() => EventSubscription, { nullable: true })
  @JoinColumn({ name: 'subscription_id' })
  subscription: EventSubscription;

  @Column({ length: 255 })
  event_id: string; // Original event ID from source

  @Column({ length: 100, nullable: true })
  correlation_id: string;

  @Column({ length: 100, nullable: true })
  causation_id: string;

  @Column({ length: 255, nullable: true })
  topic: string;

  @Column({ type: 'int', nullable: true })
  partition: number;

  @Column({ type: 'bigint', nullable: true })
  offset: string;

  @Column({ length: 100, nullable: true })
  event_key: string;

  @Column('simple-json', { nullable: true })
  event_headers: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  event_payload: string; // Raw payload

  @Column('simple-json', { nullable: true })
  parsed_payload: Record<string, any>;

  @Column({ length: 100, nullable: true })
  schema_id: string;

  @Column({ type: 'int', nullable: true })
  schema_version: number;

  @Column({
    type: 'enum',
    enum: EventProcessingStatus,
    default: EventProcessingStatus.SUCCESS,
  })
  status: EventProcessingStatus;

  @Column({
    type: 'enum',
    enum: EventProcessingStage,
  })
  stage: EventProcessingStage;

  @Column({ type: 'int', default: 0 })
  attempt_number: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  processing_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  stage_time_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column('simple-json', { nullable: true })
  error_details: {
    code?: string;
    type?: string;
    stack?: string;
    context?: Record<string, any>;
    retryable?: boolean;
  };

  @Column({ nullable: true })
  retry_after_ms: number;

  @Column('simple-json', { nullable: true })
  transformation_applied: Array<{
    transformation_id: string;
    type: string;
    input_schema?: string;
    output_schema?: string;
    duration_ms: number;
    status: 'success' | 'failed';
    error?: string;
  }>;

  @Column('simple-json', { nullable: true })
  routing_decision: {
    matched_rules: string[];
    output_sinks: string[];
    filtered: boolean;
    filter_reason?: string;
  };

  @Column('simple-json', { nullable: true })
  output_results: Array<{
    sink_id: string;
    sink_type: string;
    status: 'success' | 'failed';
    duration_ms: number;
    error?: string;
    records_written?: number;
  }>;

  @Column('simple-json', { nullable: true })
  metrics: {
    queue_time_ms?: number;
    deserialize_time_ms?: number;
    validate_time_ms?: number;
    transform_time_ms?: number;
    route_time_ms?: number;
    process_time_ms?: number;
    output_time_ms?: number;
    total_time_ms?: number;
    memory_usage_mb?: number;
    cpu_time_ms?: number;
  };

  @Column('simple-json', { nullable: true })
  context: Record<string, any>;

  @CreateDateColumn()
  timestamp: Date;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;
}
