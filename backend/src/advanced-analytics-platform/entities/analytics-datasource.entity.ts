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
import { AnalyticsPlatform } from './analytics-platform.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DataSourceType {
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  SQL_SERVER = 'sql_server',
  ORACLE = 'oracle',
  SNOWFLAKE = 'snowflake',
  BIGQUERY = 'bigquery',
  REDSHIFT = 'redshift',
  CLICKHOUSE = 'clickhouse',
  DATABRICKS = 'databricks',
  SYNAPSE = 'synapse',
  ATHENA = 'athena',
  PRESTO = 'presto',
  TRINO = 'trino',
  MONGODB = 'mongodb',
  CASSANDRA = 'cassandra',
  DYNAMODB = 'dynamodb',
  ELASTICSEARCH = 'elasticsearch',
  OPEN_SEARCH = 'open_search',
  SPLUNK = 'splunk',
  KAFKA = 'kafka',
  KINESIS = 'kinesis',
  PULSAR = 'pulsar',
  HTTP_API = 'http_api',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  ODATA = 'odata',
  SOAP = 'soap',
  FILE_CSV = 'file_csv',
  FILE_PARQUET = 'file_parquet',
  FILE_AVRO = 'file_avro',
  FILE_ORC = 'file_orc',
  FILE_JSON = 'file_json',
  FILE_EXCEL = 'file_excel',
  S3 = 's3',
  GCS = 'gcs',
  AZURE_BLOB = 'azure_blob',
  HDFS = 'hdfs',
  CUSTOM = 'custom',
  CSV = 'csv',
  PARQUET = 'parquet',
  API = 'api',
}

export enum DataSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  TESTING = 'testing',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

@Entity('analytics_data_sources')
@Index(['platformId', 'status'])
@Index(['organizationId', 'type'])
export class AnalyticsDataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  platformId: string;

  @ManyToOne(() => AnalyticsPlatform, (p) => p.dataSources, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: AnalyticsPlatform;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DataSourceType,
    default: DataSourceType.POSTGRESQL,
  })
  type: DataSourceType;

  @Column({
    type: 'simple-enum',
    enum: DataSourceStatus,
    default: DataSourceStatus.TESTING,
  })
  status: DataSourceStatus;

  @Column({ type: 'simple-json', default: '{}' })
  connection: {
    host: string;
    port: number;
    database: string;
    schema: string;
    username: string;
    password: string; // encrypted
    ssl: boolean;
    sslMode: 'disable' | 'allow' | 'prefer' | 'require' | 'verify-ca' | 'verify-full';
    connectionString: string | null;
    poolSize: number;
    idleTimeoutMs: number;
    connectionTimeoutMs: number;
    statementTimeoutMs: number;
    extraParams: Record<string, string>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  authentication: {
    type: 'basic' | 'oauth' | 'jwt' | 'api_key' | 'certificate' | 'iam' | 'kerberos' | 'none';
    config: Record<string, unknown>;
    tokenRefresh: { enabled: boolean; intervalMinutes: number } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  capabilities: {
    read: boolean;
    write: boolean;
    streaming: boolean;
    transactions: boolean;
    ddl: boolean;
    storedProcedures: boolean;
    functions: boolean;
    views: boolean;
    materializedViews: boolean;
    partitioning: boolean;
    clustering: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    autoDiscover: boolean;
    refreshIntervalMinutes: number;
    tables: Array<{
      name: string;
      schema: string;
      type: 'table' | 'view' | 'materialized_view' | 'function';
      columns: Array<{
        name: string;
        type: string;
        nullable: boolean;
        primaryKey: boolean;
        defaultValue: string | null;
        comment: string | null;
      }>;
      indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
      foreignKeys: Array<{ name: string; columns: string[]; referencedTable: string; referencedColumns: string[] }>;
      rowCount: number | null;
      sizeBytes: number | null;
      lastAnalyzed: string | null;
    }>;
    relationships: Array<{
      name: string;
      type: 'one_to_one' | 'one_to_many' | 'many_to_one' | 'many_to_many';
      fromTable: string;
      fromColumns: string[];
      toTable: string;
      toColumns: string[];
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    averageQueryTimeMs: number;
    queriesPerSecond: number;
    activeConnections: number;
    maxConnections: number;
    cacheHitRate: number;
    errorRate: number;
    lastHealthCheck: string | null;
    healthStatus: 'healthy' | 'degraded' | 'unhealthy';
    metrics: {
      cpuUsage: number;
      memoryUsage: number;
      diskUsage: number;
      networkIO: number;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  security: {
    encryptionAtRest: boolean;
    encryptionInTransit: boolean;
    rowLevelSecurity: boolean;
    columnLevelSecurity: boolean;
    dataMasking: boolean;
    auditLogging: boolean;
    compliance: string[];
    allowedRoles: string[];
    allowedUsers: string[];
    blockedQueries: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    logQueries: boolean;
    logSlowQueries: boolean;
    slowQueryThresholdMs: number;
    alertOnError: boolean;
    alertOnSlowQuery: boolean;
    alertOnConnectionFailure: boolean;
    customMetrics: Array<{ name: string; query: string; intervalMinutes: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    totalQueries: number;
    totalDataScannedBytes: number;
    totalDataReturnedBytes: number;
    uniqueUsers: number;
    lastQueriedAt: string | null;
    topQueries: Array<{ query: string; count: number; avgTimeMs: number }>;
  };

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
  @Column({ type: 'simple-json', default: '{}', name: 'connection_config' })
  connectionConfig: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'access_control' })
  accessControl: {
    isShared: boolean;
    allowedRoles: string[];
    allowedUsers: string[];
    blockedUsers: string[];
    requiresApproval: boolean;
  };

  @Column({ type: 'int', name: 'query_timeout_seconds', default: 30 })
  queryTimeoutSeconds: number;

  @Column({ type: 'int', name: 'max_rows_limit', default: 10000 })
  maxRowsLimit: number;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: Date, nullable: true, name: 'last_tested_at' })
  lastTestedAt: Date | null;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'last_test_status' })
  lastTestStatus: string | null;

  @Column({ type: 'text', nullable: true, name: 'last_test_error' })
  lastTestError: string | null;
}
