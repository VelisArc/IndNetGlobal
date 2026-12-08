import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { ConnectorEntity } from './connector.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { IntegrationFlowEntity } from './integration-flow.entity';
import { ConnectorHealthEntity } from './connector-health.entity';
import { SyncScheduleEntity } from './sync-schedule.entity';

export enum InstanceStatus {
  DRAFT = 'draft',
  CONFIGURING = 'configuring',
  TESTING = 'testing',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum InstanceEnvironment {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
  TEST = 'test',
  SANDBOX = 'sandbox',
}

@Entity('integration_connector_instances')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'environment'])
@Index(['connectorId', 'status'])
export class ConnectorInstanceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  connectorId: string;

  @ManyToOne(() => ConnectorEntity, connector => connector.instances, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connectorId' })
  connector: ConnectorEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: InstanceEnvironment,
    default: InstanceEnvironment.DEVELOPMENT,
  })
  @Index()
  environment: InstanceEnvironment;

  @Column({
    type: 'enum',
    enum: InstanceStatus,
    default: InstanceStatus.DRAFT,
  })
  @Index()
  status: InstanceStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    baseUrl: string;
    apiVersion: string;
    timeoutMs: number;
    retryPolicy: {
      maxRetries: number;
      backoffMs: number;
      retryableStatusCodes: number[];
    };
    rateLimiting: {
      requestsPerSecond: number;
      burstLimit: number;
      windowMs: number;
    };
    customHeaders: Record<string, string>;
    customQueryParams: Record<string, string>;
    proxy?: {
      enabled: boolean;
      host: string;
      port: number;
      username: string;
      password: string;
    };
    tls?: {
      enabled: boolean;
      caCert: string;
      clientCert: string;
      clientKey: string;
      verifyHostname: boolean;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  authCredentials: {
    type: string;
    credentials: Record<string, string>;
    token?: {
      accessToken: string;
      refreshToken: string;
      expiresAt: Date;
      tokenType: string;
      scope: string;
    };
    certificate?: {
      cert: string;
      key: string;
      passphrase: string;
    };
    encrypted: boolean;
    lastRefreshedAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  featureFlags: {
    enableTriggers: boolean;
    enableActions: boolean;
    enableQueries: boolean;
    enableStreaming: boolean;
    enableBatch: boolean;
    enableCaching: boolean;
    cacheTtlMs: number;
    enableMetrics: boolean;
    enableTracing: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  connectionPool: {
    minConnections: number;
    maxConnections: number;
    acquireTimeoutMs: number;
    idleTimeoutMs: number;
    reapIntervalMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    avgResponseTimeMs: number;
    p50ResponseTimeMs: number;
    p95ResponseTimeMs: number;
    p99ResponseTimeMs: number;
    totalDataTransferredBytes: number;
    lastRequestAt: Date | null;
    uptimePercent: number;
    errorRate: number;
    throughputPerSecond?: number;
    rateLimitHits: number;
    cacheHitRate: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  health: {
    status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
    lastCheck: Date | null;
    checks: Array<{
      name: string;
      status: 'pass' | 'warn' | 'fail';
      message: string;
      timestamp: Date;
      durationMs: number;
    }>;
    consecutiveFailures: number;
    lastSuccessAt: Date | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  caching: {
    enabled: boolean;
    backend: 'memory' | 'redis' | 'database';
    ttlMs: number;
    maxSize: number;
    invalidationStrategy: 'ttl' | 'event' | 'manual';
    stats: {
      hits: number;
      misses: number;
      size: number;
      evictions: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  webhookRegistration: {
    registered: boolean;
    url: string;
    secret: string;
    events: string[];
    registeredAt: Date | null;
    lastDeliveryAt: Date | null;
    deliveryFailures: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: {
    deadLetterQueue: {
      enabled: boolean;
      maxSize: number;
      retentionDays: number;
    };
    retryQueue: {
      enabled: boolean;
      maxRetries: number;
      initialDelayMs: number;
      maxDelayMs: number;
      backoffMultiplier: number;
    };
    circuitBreaker: {
      enabled: boolean;
      failureThreshold: number;
      successThreshold: number;
      timeoutMs: number;
    };
    fallbackResponses: Record<string, any>;
  };

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deactivatedAt: Date;

  @Column({ type: 'text', nullable: true })
  deactivationReason: string;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'jsonb', nullable: true })
  lastErrorDetails: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => IntegrationFlowEntity, flow => flow.sourceInstance)
  sourceFlows: IntegrationFlowEntity[];

  @OneToMany(() => IntegrationFlowEntity, flow => flow.targetInstance)
  targetFlows: IntegrationFlowEntity[];

  @OneToMany(() => ConnectorHealthEntity, health => health.instance)
  healthChecks: ConnectorHealthEntity[];

  @OneToMany(() => SyncScheduleEntity, schedule => schedule.instance)
  syncSchedules: SyncScheduleEntity[];
}