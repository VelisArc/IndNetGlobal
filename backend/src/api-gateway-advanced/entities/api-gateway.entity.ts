import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { ApiRouteEntity } from '../../api-gateway/entities/api-route.entity';
import { ApiPolicyEntity } from '../../api-governance/entities/api-policy.entity';

export enum GatewayType {
  REST = 'rest',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  WEBSOCKET = 'websocket',
  ASYNC = 'async',
}

export enum GatewayStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
}

@Entity('api_gateways')
@Index(['organizationId', 'name'], { unique: true })
export class ApiGatewayEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: GatewayType,
    default: GatewayType.REST,
  })
  type: GatewayType;

  @Column({
    type: 'simple-enum',
    enum: GatewayStatus,
    default: GatewayStatus.ACTIVE,
  })
  status: GatewayStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  security: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  rateLimiting: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  cors: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  ssl: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  loadBalancing: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  circuitBreaker: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  retryPolicy: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  timeout: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  transformation: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  logging: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ default: 0 })
  requestCount: number;

  @Column({ default: 0 })
  errorCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  avgLatencyMs: number;

  @Column({ type: Date, nullable: true })
  lastRequestAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => ApiRouteEntity, (route) => route.gateway)
  routes: ApiRouteEntity[];

  @OneToMany(() => ApiPolicyEntity, (policy) => policy.gateway)
  policies: ApiPolicyEntity[];

  @OneToMany(() => ApiConsumerEntity, (consumer) => consumer.gateway)
  consumers: ApiConsumerEntity[];

  @OneToMany(() => ApiKeyEntity, (key) => key.gateway)
  apiKeys: ApiKeyEntity[];

  @OneToMany(() => ApiAnalyticsEntity, (analytics) => analytics.gateway)
  analytics: ApiAnalyticsEntity[];

  @OneToMany(() => ApiLogEntity, (log) => log.gateway)
  logs: ApiLogEntity[];
}

@Entity('api_routes')
@Index(['gatewayId', 'path'], { unique: true })
@Index(['organizationId', 'path'])
export class ApiRouteEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 500 })
  path: string;

  @Column({ type: 'simple-array' })
  methods: string[];

  @Column({ length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  upstream: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  matching: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  plugins: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  requestValidation: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  responseValidation: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  transformation: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  rateLimiting: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  authentication: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  authorization: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  cors: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  timeout: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  retryPolicy: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  circuitBreaker: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  loadBalancing: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  requestCount: number;

  @Column({ default: 0 })
  errorCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  avgLatencyMs: number;

  @Column({ type: Date, nullable: true })
  lastRequestAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.routes)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;

  @OneToMany(() => ApiPolicyEntity, (policy) => policy.route)
  policies: ApiPolicyEntity[];

  @OneToMany(() => ApiAnalyticsEntity, (analytics) => analytics.route)
  analytics: ApiAnalyticsEntity[];

  @OneToMany(() => ApiLogEntity, (log) => log.route)
  logs: ApiLogEntity[];
}

@Entity('api_policies')
@Index(['gatewayId', 'name'], { unique: true })
@Index(['routeId', 'name'], { unique: true })
export class ApiPolicyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  gatewayId: string;

  @Column({ type: 'uuid', nullable: true })
  routeId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: [
      'rate_limit',
      'authentication',
      'authorization',
      'cors',
      'transformation',
      'validation',
      'caching',
      'logging',
      'monitoring',
      'security',
      'traffic_control',
      'custom',
    ],
  })
  type: string;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  conditions: Record<string, any>;

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.policies)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;

  @ManyToOne(() => ApiRouteEntity, (route) => route.policies)
  @JoinColumn({ name: 'routeId' })
  route: ApiRouteEntity;
}

@Entity('api_consumers')
@Index(['organizationId', 'username'], { unique: true })
@Index(['organizationId', 'email'], { unique: true })
export class ApiConsumerEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  gatewayId: string;

  @Column({ length: 255 })
  username: string;

  @Column({ length: 255, nullable: true })
  email: string;

  @Column({ length: 255, nullable: true })
  fullName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  customId: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: Date, nullable: true })
  lastSeenAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.consumers)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;

  @OneToMany(() => ApiSubscriptionEntity, (subscription) => subscription.consumer)
  subscriptions: ApiSubscriptionEntity[];

  @OneToMany(() => ApiKeyEntity, (key) => key.consumer)
  apiKeys: ApiKeyEntity[];
}

@Entity('api_subscriptions')
@Index(['consumerId', 'routeId'], { unique: true })
export class ApiSubscriptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consumerId: string;

  @Column({ type: 'uuid' })
  routeId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  plan: string;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'active', 'suspended', 'cancelled', 'expired'],
    default: 'pending',
  })
  status: string;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: Date, nullable: true })
  cancelledAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ApiConsumerEntity, (consumer) => consumer.subscriptions)
  @JoinColumn({ name: 'consumerId' })
  consumer: ApiConsumerEntity;

  @ManyToOne(() => ApiRouteEntity)
  @JoinColumn({ name: 'routeId' })
  route: ApiRouteEntity;
}

@Entity('api_keys')
@Index(['consumerId', 'keyHash'], { unique: true })
@Index(['keyPrefix'], { unique: true })
export class ApiKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  consumerId: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  keyPrefix: string;

  @Column({ length: 255 })
  keyHash: string;

  @Column({ type: 'simple-json', default: '{}' })
  scopes: string[];

  @Column({ type: 'simple-json', default: '{}' })
  rateLimiting: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  ipWhitelist: string[];

  @Column({ type: 'simple-json', default: '{}' })
  ipBlacklist: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @Column({ default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => ApiConsumerEntity, (consumer) => consumer.apiKeys)
  @JoinColumn({ name: 'consumerId' })
  consumer: ApiConsumerEntity;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.apiKeys)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;
}

@Entity('api_analytics')
@Index(['gatewayId', 'date'])
@Index(['routeId', 'date'])
@Index(['organizationId', 'date'])
export class ApiAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @Column({ type: 'uuid', nullable: true })
  routeId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: Date })
  date: Date;

  @Column({ default: 0 })
  totalRequests: number;

  @Column({ default: 0 })
  successfulRequests: number;

  @Column({ default: 0 })
  failedRequests: number;

  @Column({ default: 0 })
  rateLimitedRequests: number;

  @Column({ default: 0 })
  unauthorizedRequests: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  avgLatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  p50LatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  p95LatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  p99LatencyMs: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalBandwidthIn: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  totalBandwidthOut: number;

  @Column({ type: 'simple-json', default: '{}' })
  statusCodes: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  methods: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  endpoints: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  consumers: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  errors: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.analytics)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;

  @ManyToOne(() => ApiRouteEntity, (route) => route.analytics)
  @JoinColumn({ name: 'routeId' })
  route: ApiRouteEntity;
}

@Entity('api_logs')
@Index(['gatewayId', 'timestamp'])
@Index(['routeId', 'timestamp'])
@Index(['organizationId', 'timestamp'])
@Index(['consumerId', 'timestamp'])
export class ApiLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @Column({ type: 'uuid', nullable: true })
  routeId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  consumerId: string;

  @Column({ type: 'uuid', nullable: true })
  apiKeyId: string;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ length: 10 })
  method: string;

  @Column({ length: 500 })
  path: string;

  @Column({ type: 'int' })
  statusCode: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  latencyMs: number;

  @Column({ type: 'bigint', default: 0 })
  requestSize: number;

  @Column({ type: 'bigint', default: 0 })
  responseSize: number;

  @Column({ length: 45, nullable: true })
  clientIp: string;

  @Column({ type: 'text', nullable: true })
  userAgent: string;

  @Column({ type: 'simple-json', default: '{}' })
  requestHeaders: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  responseHeaders: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  requestBody: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  responseBody: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  matchedRoute: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  appliedPolicies: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  error: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => ApiGatewayEntity, (gateway) => gateway.logs)
  @JoinColumn({ name: 'gatewayId' })
  gateway: ApiGatewayEntity;

  @ManyToOne(() => ApiRouteEntity, (route) => route.logs)
  @JoinColumn({ name: 'routeId' })
  route: ApiRouteEntity;
}

export { ApiRouteEntity } from '../../api-gateway/entities/api-route.entity';
export { ApiPolicyEntity } from '../../api-governance/entities/api-policy.entity';
export { ApiSubscriptionEntity } from '../../api-monetization/entities/api-subscription.entity';
