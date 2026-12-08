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
import { ConnectorInstanceEntity } from './connector-instance.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ScheduleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  ERROR = 'error',
  ARCHIVED = 'archived',
}

export enum SyncMode {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  CDC = 'cdc',
  BATCH = 'batch',
  REAL_TIME = 'real_time',
}

@Entity('integration_sync_schedules')
@Index(['instanceId', 'status'])
@Index(['organizationId', 'status'])
@Index(['nextRunAt'])
export class SyncScheduleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  instanceId: string;

  @ManyToOne(() => ConnectorInstanceEntity, instance => instance.syncSchedules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instanceId' })
  instance: ConnectorInstanceEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: SyncMode,
    default: SyncMode.INCREMENTAL,
  })
  syncMode: SyncMode;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    type: 'cron' | 'interval' | 'once' | 'event';
    cronExpression?: string;
    intervalMs?: number;
    intervalUnit?: 'minutes' | 'hours' | 'days' | 'weeks' | 'months';
    runOnceAt?: Date;
    timezone: string;
    startDate?: Date;
    endDate?: Date;
    businessHoursOnly: boolean;
    businessHours: {
      start: string;
      end: string;
      days: number[];
      timezone: string;
    };
    blackoutPeriods: Array<{
      id: string;
      name: string;
      start: Date;
      end: Date;
      recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
      timezone: string;
    }>;
    maxConcurrentRuns: number;
    skipIfRunning: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  syncConfig: {
    entities: Array<{
      name: string;
      enabled: boolean;
      filter?: string;
      fields?: string[];
      incrementalField?: string;
      initialSyncMode: 'full' | 'incremental';
      batchSize: number;
      maxRetries: number;
      retryDelayMs: number;
      conflictResolution: 'error' | 'update' | 'ignore' | 'custom';
      customConflictResolver?: string;
    }>;
    ordering: Array<{
      entity: string;
      dependsOn: string[];
    }>;
    parallelism: number;
    timeoutMs: number;
    checkpointing: boolean;
    validation: {
      enabled: boolean;
      rules: Array<{
        entity: string;
        rule: string;
        action: 'fail' | 'warn' | 'skip';
      }>;
    };
    transformations: Array<{
      entity: string;
      transformationId: string;
      order: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  notifications: {
    onStart: boolean;
    onSuccess: boolean;
    onFailure: boolean;
    onPartialFailure: boolean;
    recipients: string[];
    channels: Array<'email' | 'slack' | 'webhook' | 'in_app' | 'sms'>;
    template: string;
    includeSummary: boolean;
    includeErrors: boolean;
    includeMetrics: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: {
    maxRetries: number;
    retryDelayMs: number;
    backoffMultiplier: number;
    maxRetryDelayMs: number;
    deadLetterQueue: {
      enabled: boolean;
      maxSize: number;
      retentionDays: number;
    };
    circuitBreaker: {
      enabled: boolean;
      failureThreshold: number;
      successThreshold: number;
      timeoutMs: number;
    };
    alerting: {
      enabled: boolean;
      consecutiveFailuresThreshold: number;
      errorRateThreshold: number;
      recipients: string[];
    };
  };

  @Column({
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.DRAFT,
  })
  @Index()
  status: ScheduleStatus;

  @Column({ type: 'jsonb', nullable: true })
  lastRun: {
    executionId: string;
    startedAt: Date;
    completedAt: Date | null;
    status: 'success' | 'failed' | 'partial' | 'running';
    recordsProcessed: number;
    recordsCreated: number;
    recordsUpdated: number;
    recordsDeleted: number;
    recordsFailed: number;
    durationMs: number;
    errorMessage: string | null;
    metrics: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  nextRun: {
    scheduledAt: Date;
    estimatedDurationMs: number;
    entitiesToSync: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    partialRuns: number;
    totalRecordsProcessed: number;
    totalRecordsCreated: number;
    totalRecordsUpdated: number;
    totalRecordsDeleted: number;
    avgDurationMs: number;
    avgRecordsPerRun: number;
    successRate: number;
    lastRunAt: Date | null;
    lastSuccessAt: Date | null;
    lastFailureAt: Date | null;
    consecutiveFailures: number;
    uptimePercent: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'text', nullable: true })
  pauseReason: string;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'jsonb', nullable: true })
  lastErrorDetails: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}