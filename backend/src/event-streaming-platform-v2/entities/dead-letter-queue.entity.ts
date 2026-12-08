import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventStream } from './event-stream.entity';
import { StreamProcessor } from './stream-processor.entity';

export enum DeadLetterStatus {
  NEW = 'new',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  RETRYING = 'retrying',
  RETRIED = 'retried',
  DISCARDED = 'discarded',
  ARCHIVED = 'archived',
}

export enum DeadLetterReason {
  SCHEMA_VALIDATION_FAILED = 'schema_validation_failed',
  PROCESSING_ERROR = 'processing_error',
  TRANSFORM_ERROR = 'transform_error',
  ENRICHMENT_FAILED = 'enrichment_failed',
  ROUTING_FAILED = 'routing_failed',
  TIMEOUT = 'timeout',
  RATE_LIMITED = 'rate_limited',
  UNAUTHORIZED = 'unauthorized',
  DOWNSTREAM_UNAVAILABLE = 'downstream_unavailable',
  CUSTOM = 'custom',
}

@Entity('dead_letter_queues')
@Index(['streamId', 'status'])
@Index(['processorId', 'status'])
@Index(['reason', 'status'])
@Index(['receivedAt', 'status'])
@Index(['eventId'])
export class DeadLetterQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ type: 'uuid', nullable: true })
  processorId: string;

  @ManyToOne(() => StreamProcessor, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ length: 255 })
  eventId: string;

  @Column({ type: 'int' })
  partition: number;

  @Column({ type: 'bigint' })
  offset: number;

  @Column({ type: 'timestamp' })
  eventTimestamp: Date;

  @Column({ type: 'jsonb' })
  eventHeaders: Record<string, string>;

  @Column({ type: 'jsonb' })
  eventPayload: any;

  @Column({
    type: 'enum',
    enum: DeadLetterReason,
  })
  reason: DeadLetterReason;

  @Column({ type: 'text', nullable: true })
  reasonDetail: string;

  @Column({ type: 'jsonb', nullable: true })
  errorContext: {
    errorMessage: string;
    errorCode?: string;
    stackTrace?: string;
    processorConfig?: any;
    inputEvent?: any;
    retryCount: number;
    lastRetryAt?: Date;
  };

  @Column({
    type: 'enum',
    enum: DeadLetterStatus,
    default: DeadLetterStatus.NEW,
  })
  status: DeadLetterStatus;

  @Column({ type: 'uuid', nullable: true })
  assignedTo: string;

  @Column({ type: 'timestamp', nullable: true })
  assignedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  resolution: {
    action: 'RETRY' | 'RETRY_WITH_FIX' | 'DISCARD' | 'TRANSFORM_AND_RETRY' | 'ROUTE_TO_ALTERNATE' | 'MANUAL_INTERVENTION';
    details: string;
    transformedPayload?: any;
    targetStreamId?: string;
    resolvedBy: string;
    resolvedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  investigation: {
    notes: string;
    tags: string[];
    relatedEvents: string[];
    rootCause?: string;
    preventionSteps?: string[];
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRetryAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRetryAt: Date;

  @Column({ type: 'timestamp' })
  receivedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('dead_letter_retry_policies')
@Index(['streamId', 'isActive'])
@Index(['processorId', 'isActive'])
export class DeadLetterRetryPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ type: 'uuid', nullable: true })
  processorId: string;

  @ManyToOne(() => StreamProcessor, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'processor_id' })
  processor: StreamProcessor;

  @Column({ type: 'jsonb', default: [] })
  applicableReasons: DeadLetterReason[];

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'int', default: 5000 })
  initialDelayMs: number;

  @Column({ type: 'int', default: 300000 })
  maxDelayMs: number;

  @Column({ type: 'decimal', precision: 3, scale: 1, default: 2.0 })
  backoffMultiplier: number;

  @Column({ type: 'jsonb', nullable: true })
  retryConditions: {
    timeWindow?: { start: string; end: string; timezone: string };
    maxRetriesPerWindow?: number;
    excludeErrors?: string[];
    includeErrors?: string[];
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}