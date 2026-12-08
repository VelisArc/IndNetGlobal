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

export enum CheckpointStatus {
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  EXPIRED = 'expired',
  CLEANED_UP = 'cleaned_up',
}

@Entity('realtime_stream_checkpoints')
@Index(['streamId', 'status'])
@Index(['streamId', 'completedAt'])
@Index(['organizationId', 'status'])
export class StreamCheckpointEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.checkpoints, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'bigint', nullable: false })
  checkpointId: string;

  @Column({
    type: 'enum',
    enum: CheckpointStatus,
    default: CheckpointStatus.IN_PROGRESS,
  })
  @Index()
  status: CheckpointStatus;

  @Column({ type: 'jsonb', nullable: true })
  state: {
    operatorStates: Array<{
      operatorId: string;
      operatorName: string;
      stateSize: number;
      stateHandle: string;
      metadata: Record<string, any>;
    }>;
    keyedStates: Array<{
      key: string;
      namespace: string;
      stateSize: number;
      stateHandle: string;
    }>;
    broadcastStates: Array<{
      name: string;
      stateSize: number;
      stateHandle: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    triggeredBy: 'periodic' | 'manual' | 'savepoint' | 'recovery' | 'shutdown';
    alignmentTimeout: boolean;
    unalignedCheckpoint: boolean;
    checkpointOptions: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    durationMs: number;
    stateSizeBytes: number;
    bufferedBytes: number;
    numOperators: number;
    numKeyedStates: number;
    numBroadcastStates: number;
    alignmentDurationMs: number;
    syncDurationMs: number;
    asyncDurationMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    type: 'filesystem' | 's3' | 'gcs' | 'azure' | 'rocksdb' | 'custom';
    path: string;
    encryption: boolean;
    compression: boolean;
  };

  @Column({ type: 'timestamp', nullable: false })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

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