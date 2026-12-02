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
import { IntegrationHub } from './integration.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ConnectionType {
  DATABASE = 'database',
  API_REST = 'api_rest',
  API_GRAPHQL = 'api_graphql',
  API_SOAP = 'api_soap',
  MESSAGE_QUEUE = 'message_queue',
  EVENT_STREAM = 'event_stream',
  FILE_STORAGE = 'file_storage',
  FTP_SFTP = 'ftp_sftp',
  EMAIL = 'email',
  CRM = 'crm',
  ERP = 'erp',
  MARKETING = 'marketing',
  PAYMENT = 'payment',
  SHIPPING = 'shipping',
  COMMUNICATION = 'communication',
  ANALYTICS = 'analytics',
  AI_ML = 'ai_ml',
  BLOCKCHAIN = 'blockchain',
  IOT = 'iot',
  CUSTOM = 'custom',
}

export enum ConnectionProtocol {
  HTTP = 'http',
  HTTPS = 'https',
  TCP = 'tcp',
  UDP = 'udp',
  WEBSOCKET = 'websocket',
  GRPC = 'grpc',
  AMQP = 'amqp',
  MQTT = 'mqtt',
  KAFKA = 'kafka',
  PULSAR = 'pulsar',
  REDIS = 'redis',
  JDBC = 'jdbc',
  ODBC = 'odbc',
  FTP = 'ftp',
  SFTP = 'sftp',
  SMB = 'smb',
  NFS = 'nfs',
  S3 = 's3',
  GCS = 'gcs',
  AZURE_BLOB = 'azure_blob',
  CUSTOM = 'custom',
}

export enum ConnectionStatus {
  DRAFT = 'draft',
  TESTING = 'testing',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

export enum AuthenticationType {
  NONE = 'none',
  BASIC = 'basic',
  API_KEY = 'api_key',
  BEARER_TOKEN = 'bearer_token',
  OAUTH1 = 'oauth1',
  OAUTH2 = 'oauth2',
  JWT = 'jwt',
  CLIENT_CERTIFICATE = 'client_certificate',
  AWS_SIGV4 = 'aws_sigv4',
  GCP_OIDC = 'gcp_oidc',
  AZURE_AD = 'azure_ad',
  CUSTOM = 'custom',
}

@Entity('integration_hub_connections')
@Index(['hubId', 'status'])
@Index(['organizationId', 'type'])
@Index(['name', 'hubId'], { unique: true })
export class IntegrationConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  hubId: string;

  @ManyToOne(() => IntegrationHub, (h) => h.connections, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'hub_id' })
  hub: IntegrationHub;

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
    enum: ConnectionType,
    default: ConnectionType.CUSTOM,
  })
  type: ConnectionType;

  @Column({
    type: 'simple-enum',
    enum: ConnectionProtocol,
    default: ConnectionProtocol.HTTPS,
  })
  protocol: ConnectionProtocol;

  @Column({
    type: 'simple-enum',
    enum: ConnectionStatus,
    default: ConnectionStatus.DRAFT,
  })
  status: ConnectionStatus;

  @Column({
    type: 'simple-enum',
    enum: AuthenticationType,
    default: AuthenticationType.NONE,
  })
  authentication: AuthenticationType;

  @Column({ type: 'simple-json', default: '{}' })
  authConfig: {
    username: string | null;
    password: string | null; // encrypted
    apiKey: string | null; // encrypted
    apiKeyHeader: string | null;
    bearerToken: string | null; // encrypted
    oauth2: {
      clientId: string | null;
      clientSecret: string | null; // encrypted
      tokenUrl: string | null;
      authorizationUrl: string | null;
      scopes: string[];
      refreshToken: string | null; // encrypted
    } | null;
    jwt: {
      issuer: string | null;
      audience: string | null;
      privateKey: string | null; // encrypted
      algorithm: string | null;
    } | null;
    certificate: {
      cert: string | null; // encrypted
      key: string | null; // encrypted
      ca: string | null; // encrypted
    } | null;
    custom: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  endpoint: {
    host: string;
    port: number | null;
    path: string | null;
    baseUrl: string | null;
    region: string | null;
    database: string | null;
    schema: string | null;
    bucket: string | null;
    topic: string | null;
    queue: string | null;
    exchange: string | null;
    custom: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  connectionPool: {
    enabled: boolean;
    minConnections: number;
    maxConnections: number;
    acquireTimeoutMs: number;
    idleTimeoutMs: number;
    maxLifetimeMs: number;
    validationQuery: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  retryPolicy: {
    enabled: boolean;
    maxRetries: number;
    backoffMs: number;
    backoffMultiplier: number;
    maxBackoffMs: number;
    retryableErrors: string[];
    circuitBreaker: { enabled: boolean; threshold: number; timeoutMs: number; resetTimeoutMs: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  rateLimiting: {
    enabled: boolean;
    requestsPerSecond: number;
    burstLimit: number;
    queueLimit: number;
    strategy: 'fixed' | 'sliding' | 'token_bucket';
  };

  @Column({ type: 'simple-json', default: '{}' })
  ssl: {
    enabled: boolean;
    verifyHostname: boolean;
    verifyPeer: boolean;
    caCert: string | null; // encrypted
    clientCert: string | null; // encrypted
    clientKey: string | null; // encrypted
    ciphers: string | null;
    minVersion: string | null;
    maxVersion: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  proxy: {
    enabled: boolean;
    host: string | null;
    port: number | null;
    username: string | null;
    password: string | null; // encrypted
    bypassHosts: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  capabilities: {
    read: boolean;
    write: boolean;
    stream: boolean;
    batch: boolean;
    transaction: boolean;
    schemaDiscovery: boolean;
    cdc: boolean;
    realtime: boolean;
    webhooks: boolean;
    polling: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    autoDiscover: boolean;
    lastDiscoveredAt: string | null;
    tables: Array<{
      name: string;
      columns: Array<{ name: string; type: string; nullable: boolean; primaryKey: boolean }>;
      primaryKeys: string[];
      indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
      rowCount: number | null;
    }>;
    operations: Array<{ name: string; type: string; input: Record<string, unknown>; output: Record<string, unknown> }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    healthCheckIntervalMs: number;
    healthCheckEndpoint: string | null;
    healthCheckQuery: string | null;
    metricsCollection: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
    alertOnError: boolean;
    alertOnLatency: { enabled: boolean; thresholdMs: number };
    alertOnRateLimit: { enabled: boolean; threshold: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    throughputRps: number;
    errorRate: number;
    lastError: string | null;
    lastErrorAt: string | null;
    uptime: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    currentMonthRequests: number;
    currentMonthDataGb: number;
    quotaRequests: number;
    quotaDataGb: number;
  };

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}