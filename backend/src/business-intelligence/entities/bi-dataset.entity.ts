import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DatasetType {
  PHYSICAL = 'physical',
  VIRTUAL = 'virtual',
  CACHED = 'cached',
  STREAMING = 'streaming',
}

export enum DatasetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  ERROR = 'error',
}

export enum DataSourceConnectorType {
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  SQLSERVER = 'sqlserver',
  ORACLE = 'oracle',
  REDSHIFT = 'redshift',
  SNOWFLAKE = 'snowflake',
  BIGQUERY = 'bigquery',
  DATABRICKS = 'databricks',
  ELASTICSEARCH = 'elasticsearch',
  MONGODB = 'mongodb',
  REDIS = 'redis',
  REST_API = 'rest_api',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  S3 = 's3',
  AZURE_BLOB = 'azure_blob',
  GCS = 'gcs',
  FTP = 'ftp',
  SFTP = 'sftp',
  CUSTOM = 'custom',
}

@Entity('bi_datasets')
@Index(['organization_id', 'status'])
// The connector is stored as a JSON document; the index has to reference the
// column that exists, an index on a missing `connector_type` column makes the
// whole entity unusable.
@Index(['organization_id', 'connector'])
@Index(['organization_id', 'created_by'])
export class BiDataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  connector: BiDataConnector;

  @Column({ type: 'simple-json', default: '{}' })
  schema: BiDatasetSchema;

  @Column({ type: 'simple-json', default: '[]' })
  transformations: BiDatasetTransformation[];

  @Column({ type: 'simple-json', default: '{}' })
  partitioning: BiDatasetPartitioning;

  @Column({ type: 'simple-json', default: '{}' })
  caching: BiDatasetCaching;

  @Column({ type: 'simple-json', default: '{}' })
  incremental: BiDatasetIncremental;

  @Column({ type: 'simple-json', default: '{}' })
  quality: BiDatasetQuality;

  @Column({ type: 'simple-json', default: '{}' })
  lineage: BiDatasetLineage;

  @Column({ type: 'simple-json', default: '{}' })
  documentation: BiDatasetDocumentation;

  @Column({ default: DatasetType.PHYSICAL })
  type: DatasetType;

  @Column({ default: DatasetStatus.DRAFT })
  status: DatasetStatus;

  @Column({ default: false })
  is_certified: boolean;

  @Column({ type: 'uuid', nullable: true })
  certified_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'certified_by' })
  certifier: User;

  @Column({ type: Date, nullable: true })
  certified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    execute: string[];
    admin: string[];
  };

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  row_count: number;

  @Column({ type: 'bigint', default: 0 })
  size_bytes: number;

  @Column({ type: Date, nullable: true })
  last_refreshed_at: Date;

  @Column({ type: Date, nullable: true })
  next_refresh_at: Date;

  @Column({ type: 'int', default: 0 })
  refresh_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'simple-json', nullable: true })
  last_error: BiErrorInfo;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: BiDatasetMetrics;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface BiDataConnector {
  type: DataSourceConnectorType;
  name: string;
  config: {
    host?: string;
    port?: number;
    database?: string;
    schema?: string;
    username?: string;
    password?: string;
    ssl?: boolean;
    connectionString?: string;
    poolSize?: number;
    timeout?: number;
    endpoint?: string;
    method?: string;
    headers?: Record<string, string>;
    authentication?: BiAuthentication;
    pagination?: BiPaginationConfig;
    rateLimit?: BiRateLimitConfig;
    customOptions?: Record<string, any>;
  };
  credentialsId?: string;
  testQuery?: string;
}

export interface BiAuthentication {
  type: 'none' | 'basic' | 'bearer' | 'api_key' | 'oauth2' | 'aws_iam' | 'gcp_service_account' | 'azure_managed_identity' | 'custom';
  config: Record<string, any>;
}

export interface BiPaginationConfig {
  type: 'offset' | 'cursor' | 'page' | 'keyset';
  pageSize: number;
  maxPages?: number;
  cursorField?: string;
  offsetParam?: string;
  limitParam?: string;
  pageParam?: string;
}

export interface BiRateLimitConfig {
  requestsPerSecond?: number;
  requestsPerMinute?: number;
  concurrentRequests?: number;
  backoffStrategy?: 'fixed' | 'exponential' | 'linear';
  maxRetries?: number;
}

export interface BiDatasetSchema {
  fields: BiDatasetField[];
  primaryKey?: string[];
  foreignKeys?: BiForeignKey[];
  indexes?: BiDatasetIndex[];
  partitions?: BiDatasetPartition[];
  version: number;
  lastAnalyzed?: Date;
  sampleData?: any[];
}

export interface BiDatasetField {
  name: string;
  type: 'string' | 'text' | 'integer' | 'bigint' | 'float' | 'double' | 'decimal' | 'boolean' | 'date' | 'datetime' | 'timestamp' | 'time' | 'json' | 'jsonb' | 'uuid' | 'binary' | 'array' | 'geography' | 'geometry';
  label?: string;
  description?: string;
  nullable: boolean;
  defaultValue?: any;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  references?: { dataset: string; field: string };
  format?: string;
  precision?: number;
  scale?: number;
  enumValues?: string[];
  minValue?: number;
  maxValue?: number;
  pattern?: string;
  tags?: string[];
  sensitivity?: 'public' | 'internal' | 'confidential' | 'restricted';
  piiType?: 'none' | 'name' | 'email' | 'phone' | 'ssn' | 'credit_card' | 'address' | 'ip' | 'custom';
}

export interface BiForeignKey {
  name: string;
  fields: string[];
  referencedDataset: string;
  referencedFields: string[];
  onDelete?: 'cascade' | 'restrict' | 'set_null' | 'no_action';
  onUpdate?: 'cascade' | 'restrict' | 'set_null' | 'no_action';
}

export interface BiDatasetIndex {
  name: string;
  fields: string[];
  type: 'btree' | 'hash' | 'gin' | 'gist' | 'spgist' | 'brin';
  isUnique: boolean;
  condition?: string;
}

export interface BiDatasetPartition {
  name: string;
  type: 'range' | 'list' | 'hash' | 'time';
  field: string;
  boundaries?: any[];
  values?: any[];
  retentionDays?: number;
}

export interface BiDatasetTransformation {
  id: string;
  name: string;
  type: 'sql' | 'python' | 'javascript' | 'dbt' | 'spark' | 'flink' | 'custom';
  config: {
    code?: string;
    query?: string;
    functionName?: string;
    dependencies?: string[];
    parameters?: Record<string, any>;
    inputDatasets?: string[];
    outputDataset?: string;
    engine?: string;
    engineConfig?: Record<string, any>;
  };
  order: number;
  isEnabled: boolean;
  description?: string;
  tags?: string[];
}

export interface BiDatasetPartitioning {
  enabled: boolean;
  strategy: 'time' | 'hash' | 'range' | 'list' | 'none';
  field?: string;
  partitionCount?: number;
  partitions?: BiPartitionConfig[];
  maintenance?: BiPartitionMaintenance;
}

export interface BiPartitionConfig {
  name: string;
  bounds: { min: any; max: any };
  storageTier?: 'hot' | 'warm' | 'cold';
  compression?: 'none' | 'snappy' | 'zstd' | 'lz4' | 'gzip';
}

export interface BiPartitionMaintenance {
  autoMerge: boolean;
  mergeThreshold: number;
  autoSplit: boolean;
  splitThreshold: number;
  vacuumSchedule?: string;
  analyzeSchedule?: string;
}

export interface BiDatasetCaching {
  enabled: boolean;
  strategy: 'full' | 'partial' | 'lru' | 'lfu' | 'ttl' | 'adaptive';
  ttl: number;
  maxSize: number;
  warmupQueries?: string[];
  invalidation?: BiCacheInvalidation;
  storage?: 'memory' | 'redis' | 'disk' | 'distributed';
}

export interface BiCacheInvalidation {
  type: 'manual' | 'time' | 'event' | 'dependency' | 'hybrid';
  dependencies?: string[];
  events?: string[];
  schedule?: string;
}

export interface BiDatasetIncremental {
  enabled: boolean;
  strategy: 'append' | 'merge' | 'upsert' | 'scd1' | 'scd2' | 'scd3' | 'custom';
  keyFields: string[];
  timestampField?: string;
  deleteStrategy?: 'soft' | 'hard' | 'archive';
  batchSize: number;
  watermarkField?: string;
  watermarkValue?: any;
  conflictResolution?: 'source_wins' | 'target_wins' | 'merge' | 'custom';
}

export interface BiDatasetQuality {
  enabled: boolean;
  rules: BiQualityRule[];
  schedule?: string;
  threshold: BiQualityThreshold;
  notifications?: BiQualityNotification[];
  remediation?: BiQualityRemediation;
}

export interface BiQualityRule {
  id: string;
  name: string;
  type: 'not_null' | 'unique' | 'range' | 'format' | 'enum' | 'regex' | 'custom' | 'referential' | 'freshness' | 'volume' | 'schema' | 'anomaly';
  field: string;
  config: Record<string, any>;
  severity: 'info' | 'warning' | 'error' | 'critical';
  isActive: boolean;
  description?: string;
  tags?: string[];
}

export interface BiQualityThreshold {
  maxErrorRate: number;
  maxWarningRate: number;
  minCompleteness: number;
  minUniqueness: number;
  maxFreshnessHours: number;
  customThresholds?: Record<string, number>;
}

export interface BiQualityNotification {
  channel: 'email' | 'slack' | 'teams' | 'webhook' | 'in_app';
  config: Record<string, any>;
  severity: ('info' | 'warning' | 'error' | 'critical')[];
  frequency: 'immediate' | 'hourly' | 'daily' | 'weekly';
  recipients: string[];
}

export interface BiQualityRemediation {
  enabled: boolean;
  strategy: 'quarantine' | 'correct' | 'drop' | 'flag' | 'custom';
  autoApply: boolean;
  correctionRules?: BiCorrectionRule[];
}

export interface BiCorrectionRule {
  field: string;
  condition: Record<string, any>;
  action: 'default' | 'interpolate' | 'forward_fill' | 'backward_fill' | 'mean' | 'median' | 'mode' | 'custom';
  customValue?: any;
}

export interface BiDatasetLineage {
  upstream: BiLineageNode[];
  downstream: BiLineageNode[];
  transformations: BiLineageTransformation[];
  impactAnalysis?: BiImpactAnalysis;
}

export interface BiLineageNode {
  id: string;
  type: 'dataset' | 'report' | 'dashboard' | 'model' | 'job' | 'external';
  name: string;
  reference: string;
  connectionType: 'direct' | 'transformed' | 'aggregated' | 'joined' | 'derived';
  lastSync?: Date;
}

export interface BiLineageTransformation {
  id: string;
  type: 'sql' | 'python' | 'dbt' | 'custom';
  code: string;
  inputFields: string[];
  outputFields: string[];
  description?: string;
}

export interface BiImpactAnalysis {
  affectedNodes: BiLineageNode[];
  breakingChanges: string[];
  deprecatedFields: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface BiDatasetDocumentation {
  markdown?: string;
  businessGlossary?: BiBusinessTerm[];
  dataDictionary?: BiDataDictionaryEntry[];
  examples?: BiDatasetExample[];
  owner?: string;
  steward?: string;
  sla?: BiDatasetSLA;
  compliance?: BiDatasetCompliance;
}

export interface BiBusinessTerm {
  term: string;
  definition: string;
  synonyms?: string[];
  relatedTerms?: string[];
  owner?: string;
  lastReviewed?: Date;
}

export interface BiDataDictionaryEntry {
  field: string;
  businessName: string;
  definition: string;
  dataType: string;
  format?: string;
  validValues?: any[];
  sourceSystem?: string;
  transformationLogic?: string;
  notes?: string;
}

export interface BiDatasetExample {
  name: string;
  description: string;
  query: string;
  expectedResult?: any[];
  tags?: string[];
}

export interface BiDatasetSLA {
  freshness: number;
  availability: number;
  latency: number;
  accuracy: number;
  completeness: number;
}

export interface BiDatasetCompliance {
  regulations: string[];
  classifications: string[];
  retentionDays?: number;
  encryptionRequired: boolean;
  accessLoggingRequired: boolean;
  maskingRequired: boolean;
  approvedRegions?: string[];
}

export interface BiDatasetMetrics {
  queryCount: number;
  avgQueryTime: number;
  cacheHitRate: number;
  dataFreshness: number;
  dataQualityScore: number;
  storageUsed: number;
  computeUsed: number;
  lastCalculated: Date;
}

export interface BiErrorInfo {
  code: string;
  message: string;
  stack?: string;
  timestamp: Date;
  context?: Record<string, any>;
  recoverable: boolean;
}