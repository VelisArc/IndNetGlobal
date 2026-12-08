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

export enum ProjectionStatus {
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REBUILDING = 'rebuilding',
}

@Entity('realtime_stream_projections')
@Index(['streamId', 'status'])
@Index(['organizationId', 'status'])
export class StreamProjectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.projections, { onDelete: 'CASCADE' })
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

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProjectionStatus,
    default: ProjectionStatus.INITIALIZING,
  })
  @Index()
  status: ProjectionStatus;

  @Column({ type: 'jsonb', nullable: true })
  definition: {
    type: 'materialized_view' | 'aggregated_table' | 'lookup_table' | 'index' | 'custom';
    query: string;
    language: 'sql' | 'flink_sql' | 'ksql' | 'custom';
    partitionBy: string[];
    orderBy: Array<{ field: string; direction: 'asc' | 'desc' }>;
    ttl?: string;
    refreshIntervalMs: number;
    incrementalUpdate: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    fields: Array<{
      name: string;
      type: string;
      nullable: boolean;
      primaryKey: boolean;
    }>;
    indexes: Array<{
      name: string;
      fields: string[];
      unique: boolean;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  state: {
    rowCount: number;
    byteSize: number;
    lastEventTime: Date | null;
    lastProcessedOffset: string | null;
    checkpoint: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    type: 'postgresql' | 'clickhouse' | 'druid' | 'pinot' | 'redis' | 'cassandra' | 'custom';
    connectionString: string;
    tableName: string;
    partitionConfig?: Record<string, any>;
    compression?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    eventsProcessed: number;
    rowsInserted: number;
    rowsUpdated: number;
    rowsDeleted: number;
    rebuildsCount: number;
    avgRefreshTimeMs: number;
    queryLatencyP50Ms: number;
    queryLatencyP95Ms: number;
    queryLatencyP99Ms: number;
    storageSizeBytes: number;
    lastRefreshedAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  queries: Array<{
    id: string;
    name: string;
    sql: string;
    parameters: Record<string, any>;
    cacheTtlMs: number;
    avgLatencyMs: number;
    executionCount: number;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}