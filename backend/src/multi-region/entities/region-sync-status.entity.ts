import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Region } from './region.entity';
import { DataPartition } from './data-partition.entity';
import { ReplicationRule } from './replication-rule.entity';

export enum SyncStatus {
  SYNCED = 'synced',
  SYNCING = 'syncing',
  LAGGING = 'lagging',
  OUT_OF_SYNC = 'out_of_sync',
  ERROR = 'error',
  PAUSED = 'paused',
  INITIALIZING = 'initializing',
  RECOVERING = 'recovering',
}

export enum SyncDirection {
  UNIDIRECTIONAL = 'unidirectional',
  BIDIRECTIONAL = 'bidirectional',
  MULTI_MASTER = 'multi_master',
}

export enum ConflictStatus {
  NONE = 'none',
  PENDING = 'pending',
  RESOLVED = 'resolved',
  ESCALATED = 'escalated',
  IGNORED = 'ignored',
}

@Entity('region_sync_status')
@Index(['sourceRegionId', 'targetRegionId', 'partitionId'], { unique: true })
@Index(['status'])
@Index(['lastSyncAt'])
export class RegionSyncStatus {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sourceRegionId: string;

  @ManyToOne(() => Region)
  @JoinColumn({ name: 'sourceRegionId' })
  sourceRegion: Region;

  @Column('uuid')
  targetRegionId: string;

  @ManyToOne(() => Region)
  @JoinColumn({ name: 'targetRegionId' })
  targetRegion: Region;

  @Column('uuid', { nullable: true })
  partitionId: string;

  @ManyToOne(() => DataPartition)
  @JoinColumn({ name: 'partitionId' })
  partition: DataPartition;

  @Column('uuid', { nullable: true })
  replicationRuleId: string;

  @ManyToOne(() => ReplicationRule)
  @JoinColumn({ name: 'replicationRuleId' })
  replicationRule: ReplicationRule;

  @Column({ type: 'enum', enum: SyncStatus, default: SyncStatus.INITIALIZING })
  status: SyncStatus;

  @Column({ type: 'enum', enum: SyncDirection, default: SyncDirection.UNIDIRECTIONAL })
  direction: SyncDirection;

  @Column('bigint', { default: 0 })
  lagSeconds: string;

  @Column('bigint', { default: 0 })
  lagBytes: string;

  @Column('bigint', { default: 0 })
  lagRecords: string;

  @Column('timestamp', { nullable: true })
  lastSyncAt: Date;

  @Column('timestamp', { nullable: true })
  lastSuccessfulSyncAt: Date;

  @Column('timestamp', { nullable: true })
  lastErrorAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @Column('bigint', { default: 0 })
  totalSyncedRecords: string;

  @Column('bigint', { default: 0 })
  totalSyncedBytes: string;

  @Column('bigint', { default: 0 })
  totalFailedRecords: string;

  @Column('bigint', { default: 0 })
  totalConflicts: string;

  @Column('bigint', { default: 0 })
  resolvedConflicts: string;

  @Column('bigint', { default: 0 })
  pendingConflicts: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  conflictRate: string;

  @Column('bigint', { default: 0 })
  avgSyncLatencyMs: string;

  @Column('bigint', { default: 0 })
  maxSyncLatencyMs: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  throughputRecordsPerSec: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  throughputBytesPerSec: string;

  @Column('jsonb', { nullable: true })
  tableStatuses: TableSyncStatus[];

  @Column('jsonb', { nullable: true })
  conflictDetails: ConflictDetail[];

  @Column('jsonb', { nullable: true })
  errorDetails: SyncErrorDetail[];

  @Column('jsonb', { nullable: true })
  performanceMetrics: PerformanceMetrics;

  @Column('jsonb', { nullable: true })
  healthChecks: SyncHealthCheck[];

  @Column('timestamp', { nullable: true })
  lastFullSyncAt: Date;

  @Column('timestamp', { nullable: true })
  lastIncrementalSyncAt: Date;

  @Column('timestamp', { nullable: true })
  nextScheduledSyncAt: Date;

  @Column('jsonb', { nullable: true })
  scheduleConfig: ScheduleConfig;

  @Column('jsonb', { nullable: true })
  alertConfig: AlertConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TableSyncStatus {
  tableName: string;
  status: 'synced' | 'syncing' | 'lagging' | 'out_of_sync' | 'error' | 'paused';
  lagSeconds: number;
  lagRecords: number;
  lastSyncAt: Date | null;
  rowsSynced: number;
  bytesSynced: number;
  errors: number;
  conflicts: number;
  throughputRps: number;
  throughputBps: number;
}

export interface ConflictDetail {
  id: string;
  tableName: string;
  primaryKey: string;
  sourceValues: Record<string, any>;
  targetValues: Record<string, any>;
  conflictType: 'insert_insert' | 'update_update' | 'update_delete' | 'delete_update' | 'schema_mismatch' | 'constraint_violation' | 'data_type_mismatch';
  detectedAt: Date;
  resolvedAt?: Date;
  resolution?: 'source_wins' | 'target_wins' | 'timestamp' | 'version' | 'custom' | 'manual';
  resolvedBy?: string;
  customResolution?: Record<string, any>;
}

export interface SyncErrorDetail {
  id: string;
  tableName?: string;
  errorType: 'connection' | 'authentication' | 'permission' | 'schema' | 'data' | 'timeout' | 'network' | 'resource' | 'unknown';
  errorCode: string;
  message: string;
  stackTrace?: string;
  occurredAt: Date;
  resolvedAt?: Date;
  retryCount: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  recoverable: boolean;
  suggestedAction: string;
  affectedTables: string[];
  affectedRecords: number;
}

export interface PerformanceMetrics {
  avgLatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  throughputRecordsPerSec: number;
  throughputBytesPerSec: number;
  cpuUtilization: number;
  memoryUtilization: number;
  networkUtilization: number;
  diskUtilization: number;
  errorRate: number;
  retryRate: number;
}

export interface SyncHealthCheck {
  checkId: string;
  name: string;
  type: 'connectivity' | 'authentication' | 'schema' | 'data_integrity' | 'performance' | 'capacity' | 'lag' | 'custom';
  status: 'pass' | 'fail' | 'warning' | 'unknown';
  lastRunAt: Date;
  nextRunAt: Date;
  interval: string;
  threshold?: number;
  actualValue?: number;
  message?: string;
  details: Record<string, any>;
}

export interface ScheduleConfig {
  enabled: boolean;
  mode: 'continuous' | 'scheduled' | 'event_driven' | 'manual';
  cronExpression?: string;
  interval?: string;
  batchSize: number;
  maxParallelism: number;
  priority: 'low' | 'normal' | 'high' | 'critical';
  retryPolicy: RetryPolicy;
  windowStart?: string;
  windowEnd?: string;
  timezone: string;
  catchUp: boolean;
  maxCatchUpDuration: string;
}

export interface RetryPolicy {
  maxAttempts: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  jitter: boolean;
  retryableErrors: string[];
}

export interface AlertConfig {
  enabled: boolean;
  channels: AlertChannel[];
  rules: AlertRule[];
  suppression: SuppressionConfig;
}

export interface AlertChannel {
  type: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'opsgenie' | 'sms' | 'custom';
  config: Record<string, any>;
  severityFilter: ('info' | 'warning' | 'critical')[];
}

export interface AlertRule {
  id: string;
  name: string;
  metric: 'lag_seconds' | 'lag_bytes' | 'lag_records' | 'error_rate' | 'throughput' | 'latency' | 'conflict_rate' | 'custom';
  condition: 'greater_than' | 'less_than' | 'equals' | 'not_equals' | 'rate_of_change';
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical';
  enabled: boolean;
  tags: Record<string, string>;
}

export interface SuppressionConfig {
  enabled: boolean;
  rules: SuppressionRule[];
  defaultDuration: string;
}

export interface SuppressionRule {
  name: string;
  condition: string;
  duration: string;
  reason: string;
}