import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToOne } from 'typeorm';

export enum GatewayStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEGRADED = 'degraded',
}

export enum GatewayType {
  APOLLO = 'apollo',
  GRAPHQL_HELIX = 'graphql_helix',
  MERCURIUS = 'mercurius',
  YOGA = 'yoga',
  CUSTOM = 'custom',
}

@Entity('graphql_federation_gateways')
@Index(['name'], { unique: true })
@Index(['status'])
export class FederationGatewayEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: GatewayType,
    default: GatewayType.APOLLO,
  })
  type: GatewayType;

  @Column({
    type: 'enum',
    enum: GatewayStatus,
    default: GatewayStatus.ACTIVE,
  })
  status: GatewayStatus;

  @Column({ length: 500 })
  endpoint: string; // The gateway's public endpoint

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    supergraphSdl?: string; // The composed supergraph SDL
    introspection?: boolean;
    playground?: boolean;
    cors?: {
      origin: string | string[];
      credentials: boolean;
    };
    rateLimiting?: {
      enabled: boolean;
      points: number;
      duration: number;
      blockDuration?: number;
    };
    cache?: {
      enabled: boolean;
      ttl?: number;
      maxSize?: number;
    };
    compression?: boolean;
    persistedQueries?: {
      enabled: boolean;
      ttl?: number;
    };
    telemetry?: {
      enabled: boolean;
      samplingRate?: number;
      endpoint?: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    version?: string;
    environment?: string;
    region?: string;
    owner?: string;
    team?: string;
    tags?: string[];
    documentationUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  healthCheck: {
    enabled: boolean;
    intervalSeconds?: number;
    timeoutSeconds?: number;
    healthyThreshold?: number;
    unhealthyThreshold?: number;
    path?: string;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  lastCompositionAt: Date;

  @Column({ nullable: true })
  lastHealthCheckAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => SubgraphEntity, (subgraph) => subgraph.gateway)
  subgraphs: SubgraphEntity[];

  @OneToMany(() => FederationPolicyEntity, (policy) => policy.gateway)
  policies: FederationPolicyEntity[];

  @OneToMany(() => GatewayMetricsEntity, (metrics) => metrics.gateway)
  metrics: GatewayMetricsEntity[];
}

@Entity('graphql_subgraphs')
@Index(['gatewayId', 'name'], { unique: true })
@Index(['routingUrl'])
@Index(['status'])
export class SubgraphEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 500 })
  routingUrl: string; // The subgraph's GraphQL endpoint

  @Column({ type: 'text', nullable: true })
  schemaSdl: string; // The subgraph's SDL

  @Column({ type: 'jsonb', nullable: true })
  schemaHash: string; // Hash of the schema for change detection

  @Column({
    type: 'enum',
    enum: ['active', 'inactive', 'degraded', 'composing'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    retryPolicy?: {
      maxRetries: number;
      backoffMs: number;
    };
    circuitBreaker?: {
      enabled: boolean;
      threshold: number;
      timeoutMs: number;
    };
    batching?: {
      enabled: boolean;
      maxBatchSize?: number;
      maxWaitMs?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    version?: string;
    team?: string;
    repository?: string;
    documentationUrl?: string;
    tags?: string[];
    complianceLabels?: string[];
  };

  @Column({ nullable: true })
  lastComposedAt: Date;

  @Column({ nullable: true })
  lastHealthCheckAt: Date;

  @Column({ nullable: true })
  lastSchemaUpdateAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  healthStatus: {
    healthy: boolean;
    latencyMs?: number;
    errorRate?: number;
    lastError?: string;
    checkedAt: Date;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FederationGatewayEntity, (gateway) => gateway.subgraphs, { onDelete: 'CASCADE' })
  gateway: FederationGatewayEntity;

  @Column({ name: 'gatewayId' })
  gatewayId: string;
}

@Entity('graphql_federation_policies')
@Index(['gatewayId', 'name'], { unique: true })
@Index(['type'])
export class FederationPolicyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: [
      'rate_limit',
      'auth',
      'cache',
      'validation',
      'transformation',
      'observability',
      'security',
      'cost_control',
    ],
  })
  type: string;

  @Column({ type: 'jsonb' })
  configuration: Record<string, any>;

  @Column({ default: true })
  enabled: boolean;

  @Column({ default: 0 })
  priority: number; // Higher priority policies are applied first

  @Column({ type: 'jsonb', nullable: true })
  matchConditions: {
    operations?: string[]; // Query, Mutation, Subscription
    types?: string[]; // Type names
    fields?: string[]; // Field names
    roles?: string[]; // User roles
    clients?: string[]; // Client IDs
    ipRanges?: string[]; // CIDR ranges
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    documentationUrl?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => FederationGatewayEntity, (gateway) => gateway.policies, { onDelete: 'CASCADE' })
  gateway: FederationGatewayEntity;

  @Column({ name: 'gatewayId' })
  gatewayId: string;
}

@Entity('graphql_gateway_metrics')
@Index(['gatewayId', 'timestamp'])
@Index(['operationName'])
export class GatewayMetricsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'gatewayId' })
  gatewayId: string;

  @Column({ length: 255, name: 'operationName' })
  operationName: string;

  @Column({ length: 100, name: 'operationType' })
  operationType: 'query' | 'mutation' | 'subscription';

  @Column({ name: 'durationMs' })
  durationMs: number;

  @Column({ name: 'responseSize' })
  responseSize: number;

  @Column({ name: 'requestSize', nullable: true })
  requestSize: number;

  @Column({ default: 200 })
  statusCode: number;

  @Column({ name: 'errorMessage', nullable: true })
  errorMessage: string;

  @Column({ name: 'clientId', nullable: true })
  clientId: string;

  @Column({ name: 'userId', nullable: true })
  userId: string;

  @Column({ name: 'traceId', nullable: true })
  traceId: string;

  @Column({ name: 'spanId', nullable: true })
  spanId: string;

  @Column({ type: 'jsonb', nullable: true })
  subgraphTimings: Record<string, number>; // subgraphName -> durationMs

  @Column({ type: 'jsonb', nullable: true })
  cacheInfo: {
    hit: boolean;
    key?: string;
    ttl?: number;
  };

  @Column({ type: 'timestamp with time zone', name: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  timestamp: Date;

  // Relations
  @ManyToOne(() => FederationGatewayEntity, (gateway) => gateway.metrics, { onDelete: 'CASCADE' })
  gateway: FederationGatewayEntity;
}