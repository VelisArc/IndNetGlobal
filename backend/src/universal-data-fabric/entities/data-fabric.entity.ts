import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DataSourceType {
  DATABASE = 'database',
  DATA_WAREHOUSE = 'data_warehouse',
  DATA_LAKE = 'data_lake',
  API = 'api',
  FILE_SYSTEM = 'file_system',
  MESSAGE_QUEUE = 'message_queue',
  STREAMING = 'streaming',
  SAAS = 'saas',
  ERP = 'erp',
  CRM = 'crm',
  CUSTOM = 'custom',
}

export enum DataSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  SYNCING = 'syncing',
  MAINTENANCE = 'maintenance',
}

export enum ConnectionProtocol {
  JDBC = 'jdbc',
  ODBC = 'odbc',
  REST = 'rest',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  S3 = 's3',
  AZURE_BLOB = 'azure_blob',
  GCS = 'gcs',
  SFTP = 'sftp',
  CUSTOM = 'custom',
}

export enum VirtualDatasetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum DataQualityRuleType {
  COMPLETENESS = 'completeness',
  UNIQUENESS = 'uniqueness',
  VALIDITY = 'validity',
  CONSISTENCY = 'consistency',
  ACCURACY = 'accuracy',
  TIMELINESS = 'timeliness',
  CUSTOM = 'custom',
}

export enum DataQualitySeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum LineageDirection {
  UPSTREAM = 'upstream',
  DOWNSTREAM = 'downstream',
  BOTH = 'both',
}

export enum PolicyType {
  ACCESS = 'access',
  RETENTION = 'retention',
  CLASSIFICATION = 'classification',
  ENCRYPTION = 'encryption',
  MASKING = 'masking',
  COMPLIANCE = 'compliance',
  QUALITY = 'quality',
  CUSTOM = 'custom',
}

export enum SyncMode {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  CDC = 'cdc',
  SNAPSHOT = 'snapshot',
  REALTIME = 'realtime',
}

@Entity('data_sources')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'name'])
export class DataSourceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: DataSourceType })
  type: DataSourceType;

  @Column({ name: 'sub_type', length: 100, nullable: true })
  subType: string;

  @Column({ name: 'protocol', type: 'simple-enum', enum: ConnectionProtocol })
  protocol: ConnectionProtocol;

  @Column({ name: 'connection_config', type: 'simple-json' })
  connectionConfig: {
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    ssl?: boolean;
    sslConfig?: Record<string, any>;
    url?: string;
    apiKey?: string;
    headers?: Record<string, string>;
    authType?: string;
    authConfig?: Record<string, any>;
    bucket?: string;
    region?: string;
    topic?: string;
    consumerGroup?: string;
    [key: string]: any;
  };

  @Column({ name: 'driver_config', type: 'simple-json', nullable: true })
  driverConfig: Record<string, any>;

  @Column({ name: 'capabilities', type: 'simple-json', default: '[]' })
  capabilities: string[];

  @Column({ name: 'status', type: 'simple-enum', enum: DataSourceStatus, default: DataSourceStatus.INACTIVE })
  status: DataSourceStatus;

  @Column({ name: 'health_check_config', type: 'simple-json', nullable: true })
  healthCheckConfig: {
    enabled: boolean;
    intervalSeconds: number;
    timeoutSeconds: number;
    query?: string;
    expectedResult?: any;
  };

  @Column({ name: 'last_health_check_at', type: 'timestamp', nullable: true })
  lastHealthCheckAt: Date;

  @Column({ name: 'last_health_check_status', length: 50, nullable: true })
  lastHealthCheckStatus: string;

  @Column({ name: 'last_health_check_error', type: 'text', nullable: true })
  lastHealthCheckError: string;

  @Column({ name: 'sync_config', type: 'simple-json', nullable: true })
  syncConfig: {
    mode: SyncMode;
    scheduleCron?: string;
    batchSize?: number;
    parallelism?: number;
    watermarkColumn?: string;
    cdcConfig?: Record<string, any>;
    conflictResolution?: 'source_wins' | 'target_wins' | 'merge' | 'manual';
  };

  @Column({ name: 'schema_cache', type: 'simple-json', nullable: true })
  schemaCache: {
    tables: Array<{
      name: string;
      columns: Array<{
        name: string;
        type: string;
        nullable: boolean;
        primaryKey: boolean;
        defaultValue?: any;
      }>;
      rowCount?: number;
      sizeBytes?: number;
      lastAnalyzedAt?: Date;
    }>;
    cachedAt: Date;
  };

  @Column({ name: 'sample_data', type: 'simple-json', nullable: true })
  sampleData: Record<string, any[]>;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'steward_ids', type: 'simple-json', default: '[]' })
  stewardIds: string[];

  @Column({ name: 'documentation_url', type: 'text', nullable: true })
  documentationUrl: string;

  @Column({ name: 'sla_config', type: 'simple-json', nullable: true })
  slaConfig: {
    freshnessHours?: number;
    availabilityPercent?: number;
    latencyMs?: number;
  };

  @Column({ name: 'cost_config', type: 'simple-json', nullable: true })
  costConfig: {
    storageCostPerGbMonth?: number;
    computeCostPerHour?: number;
    networkCostPerGb?: number;
  };

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'last_synced_at', type: 'timestamp', nullable: true })
  lastSyncedAt: Date;

  @Column({ name: 'next_sync_at', type: 'timestamp', nullable: true })
  nextSyncAt: Date;
}

@Entity('virtual_datasets')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'sourceId'])
@Index(['organizationId', 'ownerId'])
export class VirtualDatasetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string;

  @ManyToOne(() => DataSourceEntity, { nullable: true })
  @JoinColumn({ name: 'source_id' })
  source: DataSourceEntity;

  @Column({ name: 'sql_definition', type: 'text' })
  sqlDefinition: string;

  @Column({ name: 'dialect', length: 50, default: 'ansi' })
  dialect: string;

  @Column({ name: 'status', type: 'simple-enum', enum: VirtualDatasetStatus, default: VirtualDatasetStatus.DRAFT })
  status: VirtualDatasetStatus;

  @Column({ name: 'schema', type: 'simple-json' })
  schema: {
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      description?: string;
      tags?: string[];
      pii?: boolean;
      classification?: string;
    }>;
    primaryKeys: string[];
    foreignKeys: Array<{
      columns: string[];
      referencedDataset: string;
      referencedColumns: string[];
    }>;
  };

  @Column({ name: 'partition_config', type: 'simple-json', nullable: true })
  partitionConfig: {
    strategy: 'range' | 'hash' | 'list' | 'time';
    columns: string[];
    numPartitions?: number;
  };

  @Column({ name: 'caching_config', type: 'simple-json', nullable: true })
  cachingConfig: {
    enabled: boolean;
    ttlSeconds: number;
    storageTier: 'memory' | 'ssd' | 'hdd';
    maxSizeGb: number;
  };

  @Column({ name: 'access_policy_ids', type: 'simple-json', default: '[]' })
  accessPolicyIds: string[];

  @Column({ name: 'quality_rule_ids', type: 'simple-json', default: '[]' })
  qualityRuleIds: string[];

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'steward_ids', type: 'simple-json', default: '[]' })
  stewardIds: string[];

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'is_materialized', type: 'boolean', default: false })
  isMaterialized: boolean;

  @Column({ name: 'materialization_config', type: 'simple-json', nullable: true })
  materializationConfig: {
    scheduleCron: string;
    storageLocation?: string;
    incrementalColumn?: string;
    partitionColumns?: string[];
  };

  @Column({ name: 'last_materialized_at', type: 'timestamp', nullable: true })
  lastMaterializedAt: Date;

  @Column({ name: 'row_count', type: 'bigint', nullable: true })
  rowCount: number;

  @Column({ name: 'size_bytes', type: 'bigint', nullable: true })
  sizeBytes: number;

  @Column({ name: 'query_stats', type: 'simple-json', nullable: true })
  queryStats: {
    totalQueries: number;
    avgLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    errorRate: number;
    lastQueriedAt: Date;
  };

  @Column({ name: 'documentation', type: 'text', nullable: true })
  documentation: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  publishedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by' })
  publisher: User;
}

@Entity('data_quality_rules')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'datasetId'])
export class DataQualityRuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: DataQualityRuleType })
  type: DataQualityRuleType;

  @Column({ name: 'severity', type: 'simple-enum', enum: DataQualitySeverity, default: DataQualitySeverity.WARNING })
  severity: DataQualitySeverity;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => VirtualDatasetEntity, { nullable: true })
  @JoinColumn({ name: 'dataset_id' })
  dataset: VirtualDatasetEntity;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string;

  @ManyToOne(() => DataSourceEntity, { nullable: true })
  @JoinColumn({ name: 'source_id' })
  source: DataSourceEntity;

  @Column({ name: 'rule_definition', type: 'simple-json' })
  ruleDefinition: {
    dimension: string;
    condition: string;
    threshold: number;
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'not_between' | 'in' | 'not_in' | 'is_null' | 'is_not_null' | 'regex' | 'custom';
    groupingColumns?: string[];
    filterCondition?: string;
    customSql?: string;
    parameters?: Record<string, any>;
  };

  @Column({ name: 'schedule_cron', length: 100, nullable: true })
  scheduleCron: string;

  @Column({ name: 'status', length: 50, default: 'active' })
  status: string;

  @Column({ name: 'notification_config', type: 'simple-json', nullable: true })
  notificationConfig: {
    enabled: boolean;
    channels: string[];
    recipients: string[];
    threshold?: number;
  };

  @Column({ name: 'remediation_config', type: 'simple-json', nullable: true })
  remediationConfig: {
    autoRemediate: boolean;
    action: 'quarantine' | 'correct' | 'alert' | 'drop';
    correctionLogic?: string;
  };

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'last_run_at', type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ name: 'last_run_status', length: 50, nullable: true })
  lastRunStatus: string;

  @Column({ name: 'last_run_result', type: 'simple-json', nullable: true })
  lastRunResult: {
    passed: number;
    failed: number;
    total: number;
    score: number;
    details: Array<{
      group?: string;
      passed: boolean;
      value: number;
      threshold: number;
      message?: string;
    }>;
    error?: string;
  };
}

@Entity('data_quality_results')
@Index(['organizationId', 'ruleId', 'createdAt'])
@Index(['organizationId', 'datasetId', 'createdAt'])
export class DataQualityResultEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId: string;

  @ManyToOne(() => DataQualityRuleEntity)
  @JoinColumn({ name: 'rule_id' })
  rule: DataQualityRuleEntity;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => VirtualDatasetEntity, { nullable: true })
  @JoinColumn({ name: 'dataset_id' })
  dataset: VirtualDatasetEntity;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string;

  @ManyToOne(() => DataSourceEntity, { nullable: true })
  @JoinColumn({ name: 'source_id' })
  source: DataSourceEntity;

  @Column({ name: 'passed', type: 'boolean' })
  passed: boolean;

  @Column({ name: 'score', type: 'decimal', precision: 5, scale: 2 })
  score: number;

  @Column({ name: 'records_checked', type: 'bigint' })
  recordsChecked: number;

  @Column({ name: 'records_passed', type: 'bigint' })
  recordsPassed: number;

  @Column({ name: 'records_failed', type: 'bigint' })
  recordsFailed: number;

  @Column({ name: 'details', type: 'simple-json' })
  details: Array<{
    group?: string;
    passed: boolean;
    value: number;
    threshold: number;
    message?: string;
    sampleRecords?: any[];
  }>;

  @Column({ name: 'execution_time_ms', type: 'int' })
  executionTimeMs: number;

  @Column({ name: 'triggered_by', length: 50 })
  triggeredBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('data_lineage')
@Index(['organizationId', 'sourceEntityId', 'targetEntityId'])
@Index(['organizationId', 'sourceEntityType', 'targetEntityType'])
export class DataLineageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'source_entity_id', type: 'uuid' })
  sourceEntityId: string;

  @Column({ name: 'source_entity_type', length: 100 })
  sourceEntityType: string;

  @Column({ name: 'target_entity_id', type: 'uuid' })
  targetEntityId: string;

  @Column({ name: 'target_entity_type', length: 100 })
  targetEntityType: string;

  @Column({ name: 'relationship_type', length: 50 })
  relationshipType: string;

  @Column({ name: 'transformation_logic', type: 'text', nullable: true })
  transformationLogic: string;

  @Column({ name: 'column_mappings', type: 'simple-json', default: '[]' })
  columnMappings: Array<{
    sourceColumn: string;
    targetColumn: string;
    transformation?: string;
  }>;

  @Column({ name: 'confidence', type: 'decimal', precision: 3, scale: 2, default: 1.0 })
  confidence: number;

  @Column({ name: 'is_automated', type: 'boolean', default: false })
  isAutomated: boolean;

  @Column({ name: 'discovered_at', type: 'timestamp', nullable: true })
  discoveredAt: Date;

  @Column({ name: 'validated_at', type: 'timestamp', nullable: true })
  validatedAt: Date;

  @Column({ name: 'validated_by', type: 'uuid', nullable: true })
  validatedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_policies')
@Index(['organizationId', 'type', 'status'])
@Index(['organizationId', 'scope'])
export class DataPolicyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', type: 'simple-enum', enum: PolicyType })
  type: PolicyType;

  @Column({ name: 'scope', length: 100 })
  scope: string;

  @Column({ name: 'scope_config', type: 'simple-json' })
  scopeConfig: {
    datasetIds?: string[];
    sourceIds?: string[];
    tagFilters?: Record<string, string[]>;
    classificationFilters?: string[];
    piiOnly?: boolean;
  };

  @Column({ name: 'policy_definition', type: 'simple-json' })
  policyDefinition: Record<string, any>;

  @Column({ name: 'enforcement_mode', length: 50, default: 'monitor' })
  enforcementMode: string;

  @Column({ name: 'status', length: 50, default: 'active' })
  status: string;

  @Column({ name: 'priority', type: 'int', default: 100 })
  priority: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_catalog_entries')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'type', 'status'])
export class DataCatalogEntryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'display_name', length: 255, nullable: true })
  displayName: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', length: 100 })
  type: string;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string;

  @ManyToOne(() => DataSourceEntity, { nullable: true })
  @JoinColumn({ name: 'source_id' })
  source: DataSourceEntity;

  @Column({ name: 'dataset_id', type: 'uuid', nullable: true })
  datasetId: string;

  @ManyToOne(() => VirtualDatasetEntity, { nullable: true })
  @JoinColumn({ name: 'dataset_id' })
  dataset: VirtualDatasetEntity;

  @Column({ name: 'classification', length: 100, nullable: true })
  classification: string;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'business_glossary_terms', type: 'simple-json', default: '[]' })
  businessGlossaryTerms: Array<{
    term: string;
    definition: string;
    stewards: string[];
  }>;

  @Column({ name: 'technical_metadata', type: 'simple-json', nullable: true })
  technicalMetadata: Record<string, any>;

  @Column({ name: 'usage_stats', type: 'simple-json', nullable: true })
  usageStats: {
    viewCount: number;
    queryCount: number;
    lastAccessedAt: Date;
    popularColumns: string[];
  };

  @Column({ name: 'quality_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  qualityScore: number;

  @Column({ name: 'trust_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  trustScore: number;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'steward_ids', type: 'simple-json', default: '[]' })
  stewardIds: string[];

  @Column({ name: 'status', length: 50, default: 'active' })
  status: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export const DataFabricEntities = [
  DataSourceEntity,
  VirtualDatasetEntity,
  DataQualityRuleEntity,
  DataQualityResultEntity,
  DataLineageEntity,
  DataPolicyEntity,
  DataCatalogEntryEntity,
];