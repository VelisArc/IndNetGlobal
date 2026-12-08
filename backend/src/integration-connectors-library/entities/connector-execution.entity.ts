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
import { Connector } from './connector.entity';
import { ConnectorCredential } from './connector-credential.entity';

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  RETRYING = 'retrying',
}

export enum ExecutionType {
  SYNC = 'sync',
  ASYNC = 'async',
  STREAMING = 'streaming',
  BATCH = 'batch',
  TEST = 'test',
  SCHEMA_DISCOVERY = 'schema_discovery',
  CDC = 'cdc',
}

export enum SyncMode {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  CDC = 'cdc',
}

@Entity('connector_executions')
@Index(['connectorId', 'status'])
@Index(['credentialId', 'status'])
@Index(['executionType', 'status'])
@Index(['startedAt', 'status'])
@Index(['correlationId'])
export class ConnectorExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ type: 'uuid', nullable: true })
  credentialId: string;

  @ManyToOne(() => ConnectorCredential, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'credential_id' })
  credential: ConnectorCredential;

  @Column({
    type: 'enum',
    enum: ExecutionType,
  })
  executionType: ExecutionType;

  @Column({
    type: 'enum',
    enum: ExecutionStatus,
    default: ExecutionStatus.PENDING,
  })
  status: ExecutionStatus;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  input: {
    records?: any[];
    query?: string;
    filters?: Record<string, any>;
    cursor?: any;
    batchSize?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  output: {
    recordsProcessed: number;
    recordsSuccessful: number;
    recordsFailed: number;
    bytesTransferred: number;
    outputLocation?: string;
    schema?: any;
    sampleRecords?: any[];
  };

  @Column({ type: 'jsonb', nullable: true })
  syncState: {
    mode: SyncMode;
    cursor?: any;
    lastSyncAt?: Date;
    nextSyncAt?: Date;
    checkpoints?: Array<{
      partition: number;
      offset: number;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  streamingState: {
    isRunning: boolean;
    eventsProcessed: number;
    eventsPerSecond: number;
    currentLagMs: number;
    lastEventAt?: Date;
    partitions: Array<{
      partition: number;
      offset: number;
      lag: number;
    }>;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'timestamp', nullable: true })
  nextRetryAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    details?: any;
    retryable: boolean;
    failedRecords?: any[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    durationMs: number;
    throughputPerSec: number;
    avgLatencyMs: number;
    peakMemoryMb: number;
    avgCpuPercent: number;
    networkBytesIn: number;
    networkBytesOut: number;
    apiCallsMade: number;
    apiErrors: number;
    rateLimitHits: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  logs: Array<{
    level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    message: string;
    timestamp: Date;
    context?: Record<string, any>;
  }>;

  @Column({ type: 'uuid', nullable: true })
  triggeredBy: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  triggerSource: 'manual' | 'schedule' | 'webhook' | 'event' | 'api' | 'retry';

  @Column({ type: 'varchar', length: 255, nullable: true })
  correlationId: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('connector_execution_steps')
@Index(['executionId', 'stepNumber'])
@Index(['executionId', 'status'])
export class ConnectorExecutionStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  executionId: string;

  @ManyToOne(() => ConnectorExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: ConnectorExecution;

  @Column({ type: 'int' })
  stepNumber: number;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

  @Column({ type: 'jsonb', nullable: true })
  input: any;

  @Column({ type: 'jsonb', nullable: true })
  output: any;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    durationMs: number;
    recordsProcessed: number;
    bytesProcessed: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}