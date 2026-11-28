import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum FeatureSetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FeatureType {
  NUMERIC = 'numeric',
  CATEGORICAL = 'categorical',
  TEXT = 'text',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  DATETIME = 'datetime',
  BOOLEAN = 'boolean',
  EMBEDDING = 'embedding',
  ARRAY = 'array',
  STRUCT = 'struct',
  GEO = 'geo',
}

export enum FeatureSource {
  RAW = 'raw',
  DERIVED = 'derived',
  AGGREGATED = 'aggregated',
  EMBEDDING = 'embedding',
  EXTERNAL = 'external',
  COMPUTED = 'computed',
}

@Entity('ml_feature_sets')
@Index(['organizationId', 'status'])
@Index(['name', 'version'])
@Index(['entityType'])
export class FeatureSet {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 50 })
  version: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: FeatureSetStatus, default: FeatureSetStatus.DRAFT })
  status: FeatureSetStatus;

  @Column('varchar', { length: 100 })
  entityType: string;

  @Column('varchar', { length: 100 })
  entityIdColumn: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  timestampColumn: string;

  @Column('jsonb')
  features: FeatureDefinition[];

  @Column('jsonb', { nullable: true })
  featureGroups: FeatureGroup[];

  @Column('jsonb', { nullable: true })
  transformations: TransformationPipeline[];

  @Column('jsonb', { nullable: true })
  aggregationConfig: AggregationConfig;

  @Column('jsonb', { nullable: true })
  storageConfig: StorageConfig;

  @Column('jsonb', { nullable: true })
  servingConfig: ServingConfig;

  @Column('jsonb', { nullable: true })
  monitoringConfig: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  lineage: LineageInfo;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('bigint', { default: 0 })
  totalFeatures: string;

  @Column('bigint', { default: 0 })
  totalEntities: string;

  @Column('bigint', { default: 0 })
  storageSizeBytes: string;

  @Column('timestamp', { nullable: true })
  lastComputedAt: Date;

  @Column('timestamp', { nullable: true })
  lastServedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface FeatureDefinition {
  name: string;
  type: FeatureType;
  source: FeatureSource;
  description?: string;
  nullable: boolean;
  defaultValue?: any;
  constraints?: FeatureConstraints;
  encoding?: EncodingConfig;
  embeddingConfig?: EmbeddingConfig;
  derivation?: DerivationConfig;
  tags?: string[];
  owner?: string;
  sensitivity?: 'public' | 'internal' | 'confidential' | 'restricted';
}

export interface FeatureConstraints {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  enum?: any[];
  unique?: boolean;
  notNull?: boolean;
  customValidation?: string;
}

export interface EncodingConfig {
  method: 'one_hot' | 'label' | 'target' | 'binary' | 'frequency' | 'hashing' | 'ordinal' | 'custom';
  parameters?: Record<string, any>;
  handleUnknown?: 'error' | 'ignore' | 'encode';
}

export interface EmbeddingConfig {
  dimension: number;
  model: string;
  pooling: 'mean' | 'max' | 'cls' | 'last';
  normalize: boolean;
  pretrainedModel?: string;
  fineTune: boolean;
}

export interface DerivationConfig {
  expression: string;
  dependencies: string[];
  language: 'sql' | 'python' | 'spark' | 'custom';
  computeEngine: 'spark' | 'flink' | 'beam' | 'pandas' | 'custom';
  schedule?: ScheduleConfig;
  incremental: boolean;
  windowSize?: string;
  watermark?: string;
}

export interface ScheduleConfig {
  cron?: string;
  interval?: string;
  trigger?: 'event' | 'manual' | 'api';
  timezone: string;
  catchUp: boolean;
}

export interface FeatureGroup {
  name: string;
  description?: string;
  features: string[];
  owner?: string;
  tags?: string[];
}

export interface TransformationPipeline {
  name: string;
  steps: TransformationStep[];
  executionMode: 'batch' | 'stream' | 'hybrid';
  dependencies: string[];
  schedule?: ScheduleConfig;
  computeResources: ComputeResources;
}

export interface TransformationStep {
  name: string;
  type: 'filter' | 'map' | 'flatmap' | 'reduce' | 'join' | 'union' | 'window' | 'aggregate' | 'custom';
  function: string;
  parameters: Record<string, any>;
  inputFeatures: string[];
  outputFeatures: string[];
  condition?: string;
  parallelism: number;
}

export interface AggregationConfig {
  windows: AggregationWindow[];
  groupBy: string[];
  allowLateArrival: boolean;
  lateArrivalThreshold: string;
}

export interface AggregationWindow {
  type: 'tumbling' | 'sliding' | 'session' | 'global';
  size: string;
  slide?: string;
  allowedLateness?: string;
  trigger?: 'watermark' | 'count' | 'time' | 'custom';
}

export interface StorageConfig {
  offlineStore: OfflineStoreConfig;
  onlineStore: OnlineStoreConfig;
  cacheStore?: CacheStoreConfig;
  registry: RegistryConfig;
}

export interface OfflineStoreConfig {
  type: 'bigquery' | 'snowflake' | 'redshift' | 'postgresql' | 's3' | 'gcs' | 'adls' | 'hdfs';
  connection: Record<string, any>;
  tablePrefix: string;
  partitioning: PartitionConfig;
  clustering: string[];
  compression: 'snappy' | 'zstd' | 'gzip' | 'none';
  retentionDays: number;
}

export interface OnlineStoreConfig {
  type: 'redis' | 'cassandra' | 'dynamodb' | 'bigtable' | 'postgresql' | 'mysql' | 'custom';
  connection: Record<string, any>;
  keyPrefix: string;
  ttl: number;
  writeThrough: boolean;
  readThrough: boolean;
}

export interface CacheStoreConfig {
  type: 'redis' | 'memcached' | 'in_memory';
  connection: Record<string, any>;
  ttl: number;
  maxSize: string;
  evictionPolicy: 'lru' | 'lfu' | 'random' | 'fifo';
}

export interface RegistryConfig {
  type: 'hive' | 'glue' | 'bigquery' | 'custom';
  connection: Record<string, any>;
  namespace: string;
}

export interface PartitionConfig {
  type: 'time' | 'hash' | 'range' | 'list';
  column: string;
  granularity: 'hour' | 'day' | 'month' | 'year';
  partitionCount?: number;
}

export interface ServingConfig {
  endpoints: ServingEndpoint[];
  batchServing: BatchServingConfig;
  realtimeServing: RealtimeServingConfig;
  featureVector: FeatureVectorConfig;
}

export interface ServingEndpoint {
  name: string;
  path: string;
  protocol: 'rest' | 'http' | 'graphql' | 'grpc' | 'thrift';
  authentication: 'none' | 'api_key' | 'jwt' | 'mtls' | 'oauth2';
  rateLimit: RateLimitConfig;
  timeout: number;
  format: 'json' | 'protobuf' | 'avro' | 'parquet' | 'msgpack';
}

export interface RateLimitConfig {
  requestsPerSecond: number;
  burst: number;
  windowSeconds: number;
}

export interface BatchServingConfig {
  enabled: boolean;
  maxBatchSize: number;
  maxLatencyMs: number;
  outputFormat: 'parquet' | 'csv' | 'json' | 'tfrecord';
  outputPath: string;
}

export interface RealtimeServingConfig {
  enabled: boolean;
  latencyBudgetMs: number;
  concurrency: number;
  warmup: boolean;
  precompute: boolean;
}

export interface FeatureVectorConfig {
  includeMetadata: boolean;
  includeTimestamps: boolean;
  format: 'dense' | 'sparse' | 'hybrid';
  missingValueHandling: 'zero' | 'mean' | 'median' | 'drop' | 'custom';
  customMissingValue?: any;
}

export interface MonitoringConfig {
  enabled: boolean;
  metrics: MonitoringMetric[];
  alerts: AlertConfig[];
  dataQuality: DataQualityConfig;
  driftDetection: DriftDetectionConfig;
}

export interface MonitoringMetric {
  name: string;
  type: 'count' | 'sum' | 'mean' | 'min' | 'max' | 'percentile' | 'rate' | 'ratio';
  field?: string;
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'p50' | 'p95' | 'p99';
  interval: string;
}

export interface AlertConfig {
  name: string;
  metric: string;
  condition: 'greater_than' | 'less_than' | 'equal' | 'not_equal' | 'rate_of_change';
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
}

export interface DataQualityConfig {
  enabled: boolean;
  checks: DataQualityCheck[];
  threshold: number;
  action: 'alert' | 'block' | 'quarantine';
}

export interface DataQualityCheck {
  name: string;
  type: 'null_check' | 'range_check' | 'uniqueness_check' | 'distribution_check' | 'custom';
  field: string;
  parameters: Record<string, any>;
  severity: 'warning' | 'error' | 'critical';
}

export interface DriftDetectionConfig {
  enabled: boolean;
  methods: ('psi' | 'ks' | 'chi_square' | 'jensen_shannon' | 'wasserstein' | 'custom')[];
  baselineWindow: string;
  detectionWindow: string;
  threshold: number;
  minimumSampleSize: number;
  alertOnDrift: boolean;
}

export interface ComputeResources {
  cpu: string;
  memory: string;
  gpu?: string;
  disk: string;
  replicas: number;
}

export interface LineageInfo {
  sourceDatasets: string[];
  upstreamFeatureSets: string[];
  downstreamModels: string[];
  transformations: string[];
  owners: string[];
}
