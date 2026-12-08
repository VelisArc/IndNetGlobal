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
import { StreamEntity } from './stream.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum EventStatus {
  RECEIVED = 'received',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  VALIDATION_FAILED = 'validation_failed',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  PROCESSING_FAILED = 'processing_failed',
  ENRICHING = 'enriching',
  ENRICHED = 'enriched',
  ENRICHMENT_FAILED = 'enrichment_failed',
  TRANSFORMING = 'transforming',
  TRANSFORMED = 'transformed',
  TRANSFORMATION_FAILED = 'transformation_failed',
  SINKING = 'sinking',
  SUNK = 'sunk',
  SINK_FAILED = 'sink_failed',
  DROPPED = 'dropped',
  LATE = 'late',
  SIDE_OUTPUT = 'side_output',
}

@Entity('realtime_stream_events')
@Index(['streamId', 'status'])
@Index(['streamId', 'eventTime'])
@Index(['streamId', 'processingTime'])
@Index(['organizationId', 'eventTime'])
export class StreamEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  key: Record<string, any>;

  @Column({ type: 'jsonb', nullable: false })
  value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  eventTime: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  processingTime: Date;

  @Column({ type: 'bigint', nullable: true })
  watermark: string;

  @Column({
    type: 'enum',
    enum: EventStatus,
    default: EventStatus.RECEIVED,
  })
  @Index()
  status: EventStatus;

  @Column({ type: 'int', nullable: true })
  partition: number;

  @Column({ type: 'bigint', nullable: true })
  offset: string;

  @Column({ type: 'bigint', nullable: true })
  timestamp: string;

  @Column({ type: 'jsonb', nullable: true })
  processingMetadata: {
    stage: string;
    startTime: Date;
    endTime: Date | null;
    durationMs: number;
    workerId: string;
    attempt: number;
    retries: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  validationResult: {
    valid: boolean;
    errors: Array<{
      field: string;
      code: string;
      message: string;
      severity: 'error' | 'warning';
    }>;
    validatedAt: Date;
    schemaVersion: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  enrichmentResults: Array<{
    enrichmentId: string;
    success: boolean;
    data: Record<string, any>;
    error: string | null;
    durationMs: number;
    cached: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  transformationResults: Array<{
    transformationId: string;
    success: boolean;
    output: Record<string, any>;
    error: string | null;
    durationMs: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sinkResults: Array<{
    sinkId: string;
    success: boolean;
    error: string | null;
    durationMs: number;
    timestamp: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  windowAssignments: Array<{
    windowId: string;
    windowType: string;
    startTime: Date;
    endTime: Date;
    key: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  patternMatches: Array<{
    patternId: string;
    matchId: string;
    confidence: number;
    matchedEvents: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  alertTriggers: Array<{
    alertId: string;
    severity: string;
    message: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  sideOutputs: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}