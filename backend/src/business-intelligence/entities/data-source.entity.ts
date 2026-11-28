import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DataSourceType {
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  SQL_SERVER = 'sql_server',
  ORACLE = 'oracle',
  ELASTICSEARCH = 'elasticsearch',
  REDIS = 'redis',
  MONGODB = 'mongodb',
  CLICKHOUSE = 'clickhouse',
  SNOWFLAKE = 'snowflake',
  BIGQUERY = 'bigquery',
  REDSHIFT = 'redshift',
  DATABRICKS = 'databricks',
  REST_API = 'rest_api',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  KAFKA = 'kafka',
  FILE_CSV = 'file_csv',
  FILE_JSON = 'file_json',
  FILE_PARQUET = 'file_parquet',
  FILE_EXCEL = 'file_excel',
  S3 = 's3',
  AZURE_BLOB = 'azure_blob',
  GCS = 'gcs',
  COMPUTED = 'computed',
}

export enum DataSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  TESTING = 'testing',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

export enum AuthenticationType {
  NONE = 'none',
  BASIC = 'basic',
  BEARER_TOKEN = 'bearer_token',
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  JWT = 'jwt',
  CERTIFICATE = 'certificate',
  AWS_IAM = 'aws_iam',
  GCP_SERVICE_ACCOUNT = 'gcp_service_account',
  AZURE_AD = 'azure_ad',
}

@Entity('bi_data_sources')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'createdById'])
export class DataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataSourceType })
  type: DataSourceType;

  @Column({ type: 'enum', enum: DataSourceStatus, default: DataSourceStatus.INACTIVE })
  status: DataSourceStatus;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: {
    host?: string;
    port?: number;
    database?: string;
    schema?: string;
    username?: string;
    password?: string; // encrypted
    ssl?: boolean | { ca?: string; cert?: string; key?: string };
    connectionString?: string;
    poolSize?: number;
    connectionTimeout?: number;
    queryTimeout?: number;
    // API specific
    baseUrl?: string;
    headers?: Record<string, string>;
    auth?: {
      type: AuthenticationType;
      config: Record<string, any>;
    };
    pagination?: {
      type: 'offset' | 'cursor' | 'page' | 'link';
      config: Record<string, any>;
    };
    rateLimit?: {
      requestsPerSecond: number;
      burst?: number;
    };
    // File specific
    path?: string;
    bucket?: string;
    region?: string;
    formatOptions?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    tables?: Array<{
      name: string;
      columns: Array<{
        name: string;
        type: string;
        nullable: boolean;
        primaryKey: boolean;
        description?: string;
      }>;
      primaryKeys?: string[];
      foreignKeys?: Array<{
        column: string;
        referencedTable: string;
        referencedColumn: string;
      }>;
      indexes?: Array<{
        name: string;
        columns: string[];
        unique: boolean;
      }>;
      rowCount?: number;
      sizeBytes?: number;
    }>;
    views?: Array<{
      name: string;
      definition: string;
      columns: Array<{ name: string; type: string }>;
    }>;
    procedures?: Array<{
      name: string;
      parameters: Array<{ name: string; type: string; mode: 'IN' | 'OUT' | 'INOUT' }>;
    }>;
    lastRefreshedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    read: boolean;
    write: boolean;
    streaming: boolean;
    transactions: boolean;
    ddl: boolean;
    storedProcedures: boolean;
    materializedViews: boolean;
    partitioning: boolean;
    clustering: boolean;
    fullTextSearch: boolean;
    geospatial: boolean;
    jsonSupport: boolean;
    arraySupport: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    avgQueryTimeMs?: number;
    maxQueryTimeMs?: number;
    queriesPerSecond?: number;
    concurrentConnections?: number;
    cacheHitRatio?: number;
    lastBenchmarkAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    enabled: boolean;
    healthCheckInterval?: number;
    alertThresholds?: {
      queryTimeMs?: number;
      errorRate?: number;
      connectionUsage?: number;
    };
    lastHealthCheckAt?: Date;
    lastHealthStatus?: 'healthy' | 'degraded' | 'unhealthy';
  };

  @Column({ type: 'jsonb', nullable: true })
  accessControl: {
    roles?: string[];
    users?: string[];
    teams?: string[];
    allowedOperations?: string[];
    rowLevelSecurity?: boolean;
    columnMasking?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    owner?: string;
    documentation?: string;
    relatedDataSources?: string[];
    dataClassification?: 'public' | 'internal' | 'confidential' | 'restricted';
    complianceTags?: string[];
    lastConnectionError?: string;
  };

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'boolean', default: true })
  allowQueryBuilder: boolean;

  @Column({ type: 'boolean', default: false })
  readOnly: boolean;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
