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

export enum ReplayStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
}

export enum ReplayMode {
  FULL = 'full',
  TIME_RANGE = 'time_range',
  OFFSET_RANGE = 'offset_range',
  SELECTIVE = 'selective',
  TRANSACTION_REPLAY = 'transaction_replay',
}

@Entity('event_replays')
@Index(['streamId', 'status'])
@Index(['createdBy', 'createdAt'])
@Index(['status', 'createdAt'])
export class EventReplay {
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

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ReplayMode,
    default: ReplayMode.TIME_RANGE,
  })
  mode: ReplayMode;

  @Column({
    type: 'enum',
    enum: ReplayStatus,
    default: ReplayStatus.PENDING,
  })
  status: ReplayStatus;

  @Column({ type: 'jsonb', nullable: true })
  timeRange: {
    from: Date;
    to: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  offsetRange: {
    from: number;
    to: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  selectiveFilter: {
    eventTypes?: string[];
    partitionKeys?: string[];
    customFilter?: string;
    filterLanguage?: 'SQL' | 'JAVASCRIPT' | 'JMESPATH';
  };

  @Column({ type: 'jsonb', nullable: true })
  transactionReplay: {
    transactionIds: string[];
    includeCompensatingEvents: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  targetConfig: {
    targetStreamId?: string;
    targetTopic?: string;
    transformScript?: string;
    transformLanguage?: 'JAVASCRIPT' | 'TYPESCRIPT' | 'PYTHON';
    preserveTimestamps: boolean;
    preserveHeaders: boolean;
    batchSize: number;
    throttlePerSec: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  replayOptions: {
    skipProcessedEvents: boolean;
    reprocessFailedOnly: boolean;
    includeDeadLetters: boolean;
    validateSchema: boolean;
    dryRun: boolean;
  };

  @Column({ type: 'bigint', default: 0 })
  totalEventsToReplay: number;

  @Column({ type: 'bigint', default: 0 })
  replayedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  failedEvents: number;

  @Column({ type: 'bigint', default: 0 })
  skippedEvents: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  throughputPerSec: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgLatencyMs: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: {
    failedEvents: Array<{
      offset: number;
      partition: number;
      error: string;
      timestamp: Date;
    }>;
    lastErrorAt: Date;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('replay_checkpoints')
@Index(['replayId', 'partition'])
export class ReplayCheckpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  replayId: string;

  @ManyToOne(() => EventReplay, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'replay_id' })
  replay: EventReplay;

  @Column({ type: 'int' })
  partition: number;

  @Column({ type: 'bigint' })
  offset: number;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'bigint', default: 0 })
  eventsReplayed: number;

  @CreateDateColumn()
  createdAt: Date;
}