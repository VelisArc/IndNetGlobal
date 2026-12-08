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

export enum WindowType {
  TUMBLING = 'tumbling',
  HOPPING = 'hopping',
  SLIDING = 'sliding',
  SESSION = 'session',
  COUNT = 'count',
  GLOBAL = 'global',
  CUSTOM = 'custom',
}

export enum WindowStatus {
  OPEN = 'open',
  CLOSING = 'closing',
  CLOSED = 'closed',
  EMITTED = 'emitted',
  EXPIRED = 'expired',
  MERGED = 'merged',
}

@Entity('realtime_stream_windows')
@Index(['streamId', 'status'])
@Index(['streamId', 'windowType'])
@Index(['streamId', 'startTime', 'endTime'])
@Index(['organizationId', 'status'])
export class StreamWindowEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.windows, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'enum',
    enum: WindowType,
    default: WindowType.TUMBLING,
  })
  windowType: WindowType;

  @Column({
    type: 'enum',
    enum: WindowStatus,
    default: WindowStatus.OPEN,
  })
  @Index()
  status: WindowStatus;

  @Column({ type: 'jsonb', nullable: true })
  key: Record<string, any>;

  @Column({ type: 'timestamp', nullable: false })
  @Index()
  startTime: Date;

  @Column({ type: 'timestamp', nullable: false })
  @Index()
  endTime: Date;

  @Column({ type: 'bigint', nullable: true })
  size: number;

  @Column({ type: 'bigint', nullable: true })
  slide: number;

  @Column({ type: 'bigint', nullable: true })
  sessionGap: number;

  @Column({ type: 'jsonb', nullable: true })
  trigger: {
    type: 'time' | 'count' | 'watermark' | 'custom';
    condition: Record<string, any>;
    earlyFirings: boolean;
    lateFirings: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  allowedLateness: {
    durationMs: number;
    sideOutputTag: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  accumulationMode: 'accumulating' | 'discarding' | 'accumulating_and_retracting';

  @Column({ type: 'jsonb', nullable: true })
  state: {
    eventCount: number;
    byteSize: number;
    minEventTime: Date | null;
    maxEventTime: Date | null;
    aggregations: Record<string, any>;
    customState: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    eventsAdded: number;
    eventsRemoved: number;
    mergesCount: number;
    splitsCount: number;
    lateEventsCount: number;
    emittedCount: number;
    avgProcessingTimeMs: number;
    stateSizeBytes: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  openedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  emittedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  output: {
    events: any[];
    aggregations: Record<string, any>;
    schema: Record<string, any>;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}