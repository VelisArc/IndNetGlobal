import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CrossRegionQueryStatus {
  PENDING = 'pending',
  PLANNING = 'planning',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum CrossRegionQueryType {
  SELECT = 'select',
  INSERT = 'insert',
  UPDATE = 'update',
  DELETE = 'delete',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  UNION = 'union',
  CUSTOM = 'custom',
}

export enum ExecutionStrategy {
  LOCAL_FIRST = 'local_first',
  REMOTE_FIRST = 'remote_first',
  PARALLEL = 'parallel',
  ADAPTIVE = 'adaptive',
  COORDINATED = 'coordinated',
}

@Entity('cross_region_queries')
@Index(['organizationId', 'status'])
@Index(['queryId'])
@Index(['submittedAt'])
export class CrossRegionQuery {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 100, unique: true })
  queryId: string;

  @Column({ type: 'enum', enum: CrossRegionQueryType })
  type: CrossRegionQueryType;

  @Column({ type: 'enum', enum: CrossRegionQueryStatus, default: CrossRegionQueryStatus.PENDING })
  status: CrossRegionQueryStatus;

  @Column('text')
  query: string;

  @Column('jsonb', { nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'enum', enum: ExecutionStrategy, default: ExecutionStrategy.ADAPTIVE })
  strategy: ExecutionStrategy;

  @Column('jsonb', { nullable: true })
  executionPlan: ExecutionPlan;

  @Column('jsonb', { nullable: true })
  involvedRegions: InvolvedRegion[];

  @Column('jsonb', { nullable: true })
  dataMovement: DataMovementPlan;

  @Column('jsonb', { nullable: true })
  optimization: OptimizationConfig;

  @Column('jsonb', { nullable: true })
  result: QueryResult;

  @Column('jsonb', { nullable: true })
  metrics: QueryMetrics;

  @Column('jsonb', { nullable: true })
  error: QueryError;

  @Column('jsonb', { nullable: true })
  warnings: QueryWarning[];

  @Column('uuid', { nullable: true })
  submittedBy: string;

  @Column('timestamp', { nullable: true })
  submittedAt: Date;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { default: 0 })
  durationMs: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ExecutionPlan {
  steps: ExecutionStep[];
  estimatedCost: number;
  estimatedDuration: string;
  requiredRegions: string[];
  dataTransfer: EstimatedDataTransfer;
  parallelism: number;
  fallbackPlan?: FallbackPlan;
}

export interface ExecutionStep {
  id: string;
  name: string;
  type: 'scan' | 'filter' | 'join' | 'aggregate' | 'sort' | 'limit' | 'exchange' | 'custom';
  region: string;
  inputTables: string[];
  outputTable: string;
  estimatedRows: number;
  estimatedCost: number;
  estimatedDuration: string;
  dependencies: string[];
  parallelizable: boolean;
  resources: StepResources;
}

export interface StepResources {
  cpu: string;
  memory: string;
  network: string;
  disk: string;
}

export interface EstimatedDataTransfer {
  totalBytes: number;
  interRegionBytes: number;
  intraRegionBytes: number;
  compressionRatio: number;
}

export interface FallbackPlan {
  trigger: string;
  alternativeStrategy: ExecutionStrategy;
  estimatedAdditionalCost: number;
  estimatedAdditionalDuration: string;
}

export interface InvolvedRegion {
  regionId: string;
  role: 'coordinator' | 'worker' | 'data_source' | 'data_sink' | 'aggregator';
  tables: RegionTable[];
  estimatedDataSize: string;
  computeResources: ComputeResources;
  networkConfig: NetworkConfig;
}

export interface RegionTable {
  name: string;
  schema: string;
  estimatedRows: number;
  estimatedSize: string;
  partitionKey?: string;
  indexes: string[];
}

export interface ComputeResources {
  cpu: string;
  memory: string;
  gpu?: string;
  storage: string;
  network: string;
}

export interface NetworkConfig {
  bandwidthGbps: number;
  latencyMs: number;
  jitterMs: number;
  packetLoss: number;
  mtu: number;
}

export interface DataMovementPlan {
  transfers: DataTransfer[];
  totalVolume: string;
  estimatedDuration: string;
  compression: CompressionConfig;
  encryption: EncryptionConfig;
  verification: VerificationConfig;
}

export interface DataTransfer {
  id: string;
  sourceRegion: string;
  targetRegion: string;
  sourceTable: string;
  targetTable: string;
  estimatedRows: number;
  estimatedSize: string;
  transferMode: 'full' | 'incremental' | 'cdc' | 'snapshot';
  compression: boolean;
  encryption: boolean;
  priority: number;
  schedule?: string;
}

export interface CompressionConfig {
  enabled: boolean;
  algorithm: 'gzip' | 'zstd' | 'lz4' | 'snappy' | 'zlib';
  level: number;
  thresholdBytes: number;
}

export interface EncryptionConfig {
  enabled: boolean;
  algorithm: 'aes-256-gcm' | 'aes-128-gcm' | 'chacha20-poly1305';
  keyRotation: boolean;
  keyId?: string;
}

export interface VerificationConfig {
  enabled: boolean;
  method: 'checksum' | 'row_count' | 'sampling' | 'full';
  sampleRate: number;
  hashAlgorithm: 'md5' | 'sha256' | 'sha512';
  failureAction: 'retry' | 'abort' | 'alert';
}

export interface OptimizationConfig {
  pushDownPredicates: boolean;
  pushDownProjections: boolean;
  joinReordering: boolean;
  predicatePushdown: boolean;
  partitionPruning: boolean;
  statisticsRefresh: boolean;
  adaptiveJoin: boolean;
  broadcastJoinThreshold: number;
  skewHandling: boolean;
  costModel: 'simple' | 'advanced' | 'ml';
  customRules: CustomOptimizationRule[];
}

export interface CustomOptimizationRule {
  name: string;
  condition: string;
  action: string;
  priority: number;
}

export interface QueryResult {
  rows: number;
  columns: number;
  size: string;
  truncated: boolean;
  dataSample?: any[];
  schema?: ColumnSchema[];
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  precision?: number;
  scale?: number;
}

export interface QueryMetrics {
  planningTimeMs: number;
  executionTimeMs: number;
  totalTimeMs: number;
  rowsProcessed: number;
  bytesProcessed: string;
  rowsReturned: number;
  bytesReturned: string;
  peakMemoryBytes: number;
  cpuSeconds: number;
  networkBytesSent: string;
  networkBytesReceived: string;
  diskBytesRead: string;
  diskBytesWritten: string;
  cacheHitRate: number;
  spillCount: number;
  spillBytes: string;
}

export interface QueryError {
  code: string;
  message: string;
  stepId?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  recoverable: boolean;
  retryable: boolean;
  suggestedAction: string;
}

export interface QueryWarning {
  code: string;
  message: string;
  stepId?: string;
  severity: 'info' | 'warning';
}