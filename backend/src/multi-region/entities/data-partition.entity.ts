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

export enum PartitionStrategy {
  GEOGRAPHIC = 'geographic',
  HASH = 'hash',
  RANGE = 'range',
  LIST = 'list',
  COMPOSITE = 'composite',
  CUSTOM = 'custom',
}

export enum PartitionStatus {
  ACTIVE = 'active',
  REBALANCING = 'rebalancing',
  SPLITTING = 'splitting',
  MERGING = 'merging',
  INACTIVE = 'inactive',
  DEGRADED = 'degraded',
}

export enum ConsistencyLevel {
  STRONG = 'strong',
  EVENTUAL = 'eventual',
  SESSION = 'session',
  BOUNDED_STALENESS = 'bounded_staleness',
}

@Entity('data_partitions')
@Index(['organizationId', 'regionId', 'entityType', 'partitionKey'], { unique: true })
@Index(['status'])
@Index(['strategy'])
export class DataPartition {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('uuid')
  regionId: string;

  @ManyToOne(() => Region, r => r.partitions)
  @JoinColumn({ name: 'regionId' })
  region: Region;

  @Column('varchar', { length: 100 })
  entityType: string;

  @Column('varchar', { length: 255 })
  partitionKey: string;

  @Column({ type: 'enum', enum: PartitionStrategy })
  strategy: PartitionStrategy;

  @Column({ type: 'enum', enum: PartitionStatus, default: PartitionStatus.ACTIVE })
  status: PartitionStatus;

  @Column({ type: 'enum', enum: ConsistencyLevel, default: ConsistencyLevel.EVENTUAL })
  consistencyLevel: ConsistencyLevel;

  @Column('jsonb', { nullable: true })
  boundaries: PartitionBoundaries;

  @Column('jsonb', { nullable: true })
  hashConfig: HashConfig;

  @Column('jsonb', { nullable: true })
  rangeConfig: RangeConfig;

  @Column('jsonb', { nullable: true })
  listConfig: ListConfig;

  @Column('jsonb', { nullable: true })
  compositeConfig: CompositeConfig;

  @Column('bigint', { default: 0 })
  estimatedSizeBytes: string;

  @Column('bigint', { default: 0 })
  estimatedRowCount: string;

  @Column('jsonb', { nullable: true })
  replicaRegions: ReplicaRegion[];

  @Column('jsonb', { nullable: true })
  accessPatterns: AccessPattern[];

  @Column('jsonb', { nullable: true })
  migrationConfig: MigrationConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  lastRebalancedAt: Date;

  @Column('timestamp', { nullable: true })
  lastSplitAt: Date;

  @Column('timestamp', { nullable: true })
  lastMergedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface PartitionBoundaries {
  minKey?: string;
  maxKey?: string;
  minValue?: any;
  maxValue?: any;
  hashRange?: { min: number; max: number };
  geographicBounds?: GeographicBounds;
}

export interface GeographicBounds {
  north: number;
  south: number;
  east: number;
  west: number;
  precision: number;
}

export interface HashConfig {
  algorithm: 'md5' | 'sha1' | 'sha256' | 'murmur3' | 'xxhash';
  seed: number;
  partitions: number;
  virtualNodes: number;
}

export interface RangeConfig {
  column: string;
  ranges: RangeBoundary[];
  defaultRange: string;
}

export interface RangeBoundary {
  minValue: any;
  maxValue: any;
  inclusiveMin: boolean;
  inclusiveMax: boolean;
  partitionId: string;
}

export interface ListConfig {
  column: string;
  values: ListValue[];
  defaultPartition: string;
}

export interface ListValue {
  values: any[];
  partitionId: string;
}

export interface CompositeConfig {
  strategies: CompositeStrategy[];
  primaryStrategy: string;
}

export interface CompositeStrategy {
  strategy: 'geographic' | 'hash' | 'range' | 'list';
  weight: number;
  config: any;
}

export interface ReplicaRegion {
  regionId: string;
  role: 'primary' | 'secondary' | 'tertiary';
  replicationLagThreshold: number;
  readOnly: boolean;
  priority: number;
}

export interface AccessPattern {
  operation: 'read' | 'write' | 'scan' | 'query';
  frequency: 'high' | 'medium' | 'low' | 'ad-hoc';
  latencyRequirement: number;
  consistencyRequirement: ConsistencyLevel;
  typicalRegions: string[];
  peakHours: string[];
  seasonalVariation: number;
}

export interface MigrationConfig {
  enabled: boolean;
  trigger: 'size' | 'access' | 'schedule' | 'manual' | 'custom';
  threshold: MigrationThreshold;
  targetRegion?: string;
  strategy: 'online' | 'offline' | 'hybrid';
  batchSize: number;
  maxDuration: string;
  validation: ValidationConfig;
  rollback: RollbackConfig;
}

export interface MigrationThreshold {
  metric: 'size' | 'latency' | 'access' | 'cost' | 'custom';
  operator: 'greater_than' | 'less_than' | 'equals';
  value: number;
  duration: string;
}

export interface ValidationConfig {
  enabled: boolean;
  sampleRate: number;
  checks: ('row_count' | 'checksum' | 'schema' | 'data_quality' | 'referential_integrity')[];
  threshold: number;
  actionOnFailure: 'pause' | 'rollback' | 'alert';
}

export interface RollbackConfig {
  enabled: boolean;
  trigger: 'error_rate' | 'latency' | 'data_loss' | 'manual';
  threshold: number;
  autoRollback: boolean;
  maxRollbackDuration: string;
}
