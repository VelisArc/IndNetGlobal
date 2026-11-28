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

export enum ReplicationMode {
  SYNCHRONOUS = 'synchronous',
  ASYNCHRONOUS = 'asynchronous',
  SEMI_SYNCHRONOUS = 'semi_synchronous',
  EVENTUAL = 'eventual',
}

export enum ReplicationStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  LAGGING = 'lagging',
  CATCHING_UP = 'catching_up',
  DEGRADED = 'degraded',
}

export enum ConflictResolution {
  LAST_WRITE_WINS = 'last_write_wins',
  FIRST_WRITE_WINS = 'first_write_wins',
  SOURCE_WINS = 'source_wins',
  TARGET_WINS = 'target_wins',
  MERGE = 'merge',
  CUSTOM = 'custom',
  MANUAL = 'manual',
}

export enum ReplicationTrigger {
  IMMEDIATE = 'immediate',
  SCHEDULED = 'scheduled',
  BATCH = 'batch',
  EVENT = 'event',
  MANUAL = 'manual',
}

@Entity('replication_rules')
@Index(['sourceRegionId', 'targetRegionId', 'entityType'], { unique: true })
@Index(['status'])
@Index(['mode'])
export class ReplicationRule {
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

  @Column('varchar', { length: 100 })
  entityType: string;

  @Column('varchar', { length: 255, nullable: true })
  entityFilter: string;

  @Column({ type: 'enum', enum: ReplicationMode })
  mode: ReplicationMode;

  @Column({ type: 'enum', enum: ReplicationStatus, default: ReplicationStatus.ACTIVE })
  status: ReplicationStatus;

  @Column({ type: 'enum', enum: ConflictResolution, default: ConflictResolution.LAST_WRITE_WINS })
  conflictResolution: ConflictResolution;

  @Column('jsonb', { nullable: true })
  conflictResolutionConfig: ConflictResolutionConfig;

  @Column({ type: 'enum', enum: ReplicationTrigger, default: ReplicationTrigger.IMMEDIATE })
  trigger: ReplicationTrigger;

  @Column('varchar', { length: 100, nullable: true })
  schedule: string;

  @Column('jsonb', { nullable: true })
  filter: ReplicationFilter;

  @Column('jsonb', { nullable: true })
  transform: ReplicationTransform;

  @Column('int', { default: 0 })
  maxLagSeconds: number;

  @Column('int', { default: 0 })
  maxLagBytes: number;

  @Column('int', { default: 3 })
  retryAttempts: number;

  @Column('int', { default: 30000 })
  retryIntervalMs: number;

  @Column('int', { default: 30000 })
  timeoutMs: number;

  @Column('jsonb', { nullable: true })
  bandwidthThrottle: BandwidthThrottle;

  @Column('jsonb', { nullable: true })
  monitoring: ReplicationMonitoring;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  lastReplicationAt: Date;

  @Column('bigint', { default: 0 })
  replicatedCount: string;

  @Column('bigint', { default: 0 })
  failedCount: string;

  @Column('bigint', { default: 0 })
  lagSeconds: string;

  @Column('timestamp', { nullable: true })
  lastErrorAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ConflictResolutionConfig {
  strategy: 'timestamp' | 'version' | 'hash' | 'custom_field' | 'application_defined';
  timestampField?: string;
  versionField?: string;
  customField?: string;
  customFunction?: string;
  ignoreFields: string[];
  mergeRules: MergeRule[];
}

export interface MergeRule {
  field: string;
  strategy: 'source' | 'target' | 'max' | 'min' | 'concat' | 'custom';
  customFunction?: string;
}

export interface ReplicationFilter {
  includeFields: string[];
  excludeFields: string[];
  whereClause?: string;
  transformationRules: TransformationRule[];
}

export interface TransformationRule {
  field: string;
  operation: 'copy' | 'rename' | 'transform' | 'drop' | 'compute';
  expression?: string;
  targetField?: string;
}

export interface ReplicationTransform {
  enabled: boolean;
  rules: TransformationRule[];
  sourceVersionField?: string;
  targetVersionField?: string;
}

export interface BandwidthThrottle {
  enabled: boolean;
  maxBandwidthMbps: number;
  burstAllowance: number;
  priority: 'low' | 'normal' | 'high';
  schedule: ThrottleSchedule[];
}

export interface ThrottleSchedule {
  days: number[];
  startTime: string;
  endTime: string;
  maxBandwidthMbps: number;
}

export interface ReplicationMonitoring {
  enabled: boolean;
  metricsInterval: number;
  alertThresholds: AlertThreshold[];
  dashboards: string[];
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export interface AlertThreshold {
  metric: 'lag_seconds' | 'lag_bytes' | 'error_rate' | 'throughput' | 'latency';
  warning: number;
  critical: number;
  duration: string;
}
