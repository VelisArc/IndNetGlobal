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
import { IntegrationFlowEntity } from './integration-flow.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  RETRYING = 'retrying',
  PARTIAL = 'partial',
}

export enum ExecutionPhase {
  INITIALIZATION = 'initialization',
  SOURCE_FETCH = 'source_fetch',
  TRANSFORMATION = 'transformation',
  MAPPING = 'mapping',
  TARGET_WRITE = 'target_write',
  VALIDATION = 'validation',
  CLEANUP = 'cleanup',
  FINALIZATION = 'finalization',
}

@Entity('integration_executions')
@Index(['flowId', 'status'])
@Index(['organizationId', 'status'])
@Index(['triggeredById', 'status'])
@Index(['startedAt'])
export class IntegrationExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  flowId: string;

  @ManyToOne(() => IntegrationFlowEntity, flow => flow.executions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flowId' })
  flow: IntegrationFlowEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  triggeredById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggeredById' })
  triggeredBy: User;

  @Column({
    type: 'enum',
    enum: ExecutionStatus,
    default: ExecutionStatus.PENDING,
  })
  @Index()
  status: ExecutionStatus;

  @Column({
    type: 'enum',
    enum: ExecutionPhase,
    default: ExecutionPhase.INITIALIZATION,
  })
  currentPhase: ExecutionPhase;

  @Column({ type: 'jsonb', nullable: true })
  trigger: {
    type: 'manual' | 'scheduled' | 'webhook' | 'event' | 'retry';
    payload: Record<string, any>;
    metadata: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    batchSize: number;
    maxParallelism: number;
    timeoutMs: number;
    checkpointing: boolean;
    checkpointIntervalMs: number;
    validationEnabled: boolean;
    dryRun: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  phaseProgress: Record<string, {
    startedAt: Date;
    completedAt: Date | null;
    durationMs: number;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    progress: number;
    recordsProcessed: number;
    recordsSucceeded: number;
    recordsFailed: number;
    details: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    totalRecords: number;
    created: number;
    updated: number;
    deleted: number;
    failed: number;
    skipped: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  sourceMetrics: {
    query: string;
    recordsFetched: number;
    recordsFiltered: number;
    fetchTimeMs: number;
    errors: Array<{
      recordId: string;
      error: string;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  transformationMetrics: {
    transformationsApplied: number;
    recordsTransformed: number;
    recordsFailed: number;
    transformationTimeMs: number;
    errors: Array<{
      transformationId: string;
      recordId: string;
      error: string;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  mappingMetrics: {
    mappingsApplied: number;
    recordsMapped: number;
    recordsFailed: number;
    mappingTimeMs: number;
    errors: Array<{
      mappingId: string;
      recordId: string;
      error: string;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  targetMetrics: {
    operation: string;
    recordsWritten: number;
    recordsCreated: number;
    recordsUpdated: number;
    recordsDeleted: number;
    recordsFailed: number;
    writeTimeMs: number;
    errors: Array<{
      recordId: string;
      error: string;
      operation: string;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  validationMetrics: {
    rulesChecked: number;
    recordsValidated: number;
    recordsPassed: number;
    recordsFailed: number;
    validationTimeMs: number;
    errors: Array<{
      ruleId: string;
      recordId: string;
      error: string;
      timestamp: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  output: {
    summary: {
      totalRecords: number;
      created: number;
      updated: number;
      deleted: number;
      failed: number;
      skipped: number;
    };
    records: Array<{
      id: string;
      operation: 'create' | 'update' | 'delete' | 'skip' | 'error';
      sourceId: string;
      targetId: string | null;
      status: 'success' | 'failed';
      error: string | null;
      timestamp: Date;
    }>;
    statistics: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  checkpoints: Array<{
    id: string;
    phase: ExecutionPhase;
    timestamp: Date;
    state: Record<string, any>;
    recordsProcessed: number;
    sizeBytes: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  resourceUsage: {
    cpuTimeMs: number;
    memoryPeakMB: number;
    networkInBytes: number;
    networkOutBytes: number;
    diskReadBytes: number;
    diskWriteBytes: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  queuedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  attemptNumber: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  parentExecutionId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  correlationId: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}