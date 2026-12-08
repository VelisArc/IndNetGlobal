import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { ConnectorTemplate } from './connector-template.entity';
import { ConnectorCredential } from './connector-credential.entity';
import { ConnectorExecution } from './connector-execution.entity';

export enum ConnectorType {
  SOURCE = 'source',
  SINK = 'sink',
  BIDIRECTIONAL = 'bidirectional',
  TRANSFORM = 'transform',
  ACTION = 'action',
}

export enum ConnectorCategory {
  CRM = 'crm',
  ERP = 'erp',
  MARKETING = 'marketing',
  COMMUNICATION = 'communication',
  PAYMENT = 'payment',
  STORAGE = 'storage',
  DATABASE = 'database',
  MESSAGING = 'messaging',
  MONITORING = 'monitoring',
  ANALYTICS = 'analytics',
  DEVOPS = 'devops',
  SECURITY = 'security',
  HR = 'hr',
  FINANCE = 'finance',
  ECOMMERCE = 'ecommerce',
  CUSTOM = 'custom',
}

export enum ConnectorStatus {
  DRAFT = 'draft',
  TESTING = 'testing',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  ERROR = 'error',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  BASIC_AUTH = 'basic_auth',
  BEARER_TOKEN = 'bearer_token',
  HMAC = 'hmac',
  JWT = 'jwt',
  MUTUAL_TLS = 'mutual_tls',
  CUSTOM = 'custom',
}

@Entity('connectors')
@Index(['name', 'version'], { unique: true })
@Index(['templateId'])
@Index(['type', 'category'])
@Index(['status'])
@Index(['tags'])
@Index(['organizationId', 'status'])
export class Connector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @ManyToOne(() => ConnectorTemplate, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: ConnectorTemplate;

  @Column({
    type: 'enum',
    enum: ConnectorType,
  })
  type: ConnectorType;

  @Column({
    type: 'enum',
    enum: ConnectorCategory,
  })
  category: ConnectorCategory;

  @Column({
    type: 'enum',
    enum: ConnectorStatus,
    default: ConnectorStatus.DRAFT,
  })
  status: ConnectorStatus;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'jsonb' })
  configSchema: {
    properties: Record<string, {
      type: string;
      title: string;
      description?: string;
      default?: any;
      required?: boolean;
      enum?: any[];
      format?: string;
      pattern?: string;
      minimum?: number;
      maximum?: number;
      items?: any;
    }>;
    required: string[];
    dependencies?: Record<string, string[]>;
    uiSchema?: {
      'ui:order'?: string[];
      'ui:widget'?: Record<string, string>;
      'ui:placeholder'?: Record<string, string>;
      'ui:help'?: Record<string, string>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  defaultConfig: Record<string, any>;

  @Column({ type: 'jsonb' })
  capabilities: {
    // Source capabilities
    supportsIncremental?: boolean;
    supportsFullSync?: boolean;
    supportsCDC?: boolean;
    supportsRealtime?: boolean;
    cursorFields?: string[];
    primaryKeys?: string[];
    partitionStrategy?: 'auto' | 'manual' | 'hash' | 'range';

    // Sink capabilities
    supportsUpsert?: boolean;
    supportsDelete?: boolean;
    supportsBatch?: boolean;
    maxBatchSize?: number;
    conflictResolution?: 'error' | 'update' | 'ignore' | 'custom';

    // Transform capabilities
    supportsMapping?: boolean;
    supportsFiltering?: boolean;
    supportsAggregation?: boolean;
    supportsEnrichment?: boolean;

    // Action capabilities
    supportedActions?: Array<{
      name: string;
      description: string;
      inputSchema: any;
      outputSchema: any;
    }>;

    // General
    maxThroughputPerSec?: number;
    maxLatencyMs?: number;
    supportedRegions?: string[];
    rateLimits?: {
      requestsPerSecond?: number;
      requestsPerMinute?: number;
      requestsPerHour?: number;
      concurrentConnections?: number;
    };
  };

  @Column({ type: 'jsonb' })
  authConfig: {
    type: AuthType;
    configSchema: Record<string, any>;
    requiredFields: string[];
    optionalFields: string[];
    tokenRefreshUrl?: string;
    scopes?: string[];
    pkceEnabled?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  connectionTest: {
    testEndpoint: string;
    testMethod: 'GET' | 'POST';
    expectedStatus: number;
    expectedResponse?: any;
    timeoutMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  streamingConfig: {
    webhookUrl?: string;
    webhookEvents?: string[];
    pollingIntervalMs?: number;
    cursorField?: string;
    supportsFilters?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: {
    retryableErrors: string[];
    nonRetryableErrors: string[];
    maxRetries: number;
    retryDelayMs: number;
    backoffMultiplier: number;
    deadLetterQueue: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    healthCheckEndpoint?: string;
    healthCheckIntervalMs: number;
    metricsEnabled: boolean;
    logLevel: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    alertOnError: boolean;
    alertOnLatency: boolean;
    latencyThresholdMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    readme?: string;
    setupGuide?: string;
    troubleshooting?: string;
    changelog?: string;
    examples?: Array<{
      name: string;
      description: string;
      config: Record<string, any>;
      code?: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ConnectorCredential, (cred) => cred.connector)
  credentials: ConnectorCredential[];

  @OneToMany(() => ConnectorExecution, (exec) => exec.connector)
  executions: ConnectorExecution[];
}

@Entity('connector_versions')
@Index(['connectorId', 'version'], { unique: true })
@Index(['connectorId', 'status'])
export class ConnectorVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'jsonb' })
  configSchema: any;

  @Column({ type: 'jsonb', nullable: true })
  defaultConfig: Record<string, any>;

  @Column({ type: 'jsonb' })
  capabilities: any;

  @Column({ type: 'jsonb' })
  authConfig: any;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: 'draft' | 'testing' | 'released' | 'deprecated';

  @Column({ type: 'timestamp', nullable: true })
  releasedAt: Date;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;
}