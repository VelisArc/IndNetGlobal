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

export enum ApiGatewayType {
  KONG = 'kong',
  APIGEE = 'apigee',
  AWS_API_GATEWAY = 'aws_api_gateway',
  AZURE_API_MANAGEMENT = 'azure_api_management',
  GCP_API_GATEWAY = 'gcp_api_gateway',
  TRAEFIK = 'traefik',
  NGINX = 'nginx',
  ENVOY = 'envoy',
  CUSTOM = 'custom',
}

export enum ApiLifecycleStage {
  DESIGN = 'design',
  DEVELOPMENT = 'development',
  TESTING = 'testing',
  STAGING = 'staging',
  PRODUCTION = 'production',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
}

export enum ApiVisibility {
  PRIVATE = 'private',
  INTERNAL = 'internal',
  PARTNER = 'partner',
  PUBLIC = 'public',
}

export enum RateLimitStrategy {
  FIXED_WINDOW = 'fixed_window',
  SLIDING_WINDOW = 'sliding_window',
  TOKEN_BUCKET = 'token_bucket',
  LEAKY_BUCKET = 'leaky_bucket',
  ADAPTIVE = 'adaptive',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  JWT = 'jwt',
  OAUTH2 = 'oauth2',
  BASIC = 'basic',
  MUTUAL_TLS = 'mutual_tls',
  CUSTOM = 'custom',
}

export enum PolicyType {
  RATE_LIMIT = 'rate_limit',
  QUOTA = 'quota',
  AUTHENTICATION = 'authentication',
  AUTHORIZATION = 'authorization',
  TRANSFORMATION = 'transformation',
  VALIDATION = 'validation',
  CACHING = 'caching',
  LOGGING = 'logging',
  CORS = 'cors',
  IP_FILTER = 'ip_filter',
  BOT_DETECTION = 'bot_detection',
  THREAT_PROTECTION = 'threat_protection',
  CUSTOM = 'custom',
}

export enum DeploymentStatus {
  PENDING = 'pending',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
}

@Entity('api_gateways')
@Index(['organization_id', 'status'])
export class ApiGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: ApiGatewayType })
  type: ApiGatewayType;

  @Column({ type: 'varchar', length: 500 })
  admin_url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  proxy_url: string;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>; // Encrypted

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'enum', enum: ['connected', 'disconnected', 'error'], default: 'disconnected' })
  status: string;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'timestamp', nullable: true })
  last_sync_at: Date;

  @Column({ type: 'boolean', default: true })
  is_default: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_definitions')
@Index(['organization_id', 'lifecycle_stage'])
@Index(['organization_id', 'visibility'])
@Index(['organization_id', 'name', 'version'])
@Index(['slug', 'organization_id'], { unique: true })
export class ApiDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  @Index()
  slug: string;

  @Column({ type: 'varchar', length: 20 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({ type: 'enum', enum: ApiLifecycleStage, default: ApiLifecycleStage.DESIGN })
  lifecycle_stage: ApiLifecycleStage;

  @Column({ type: 'enum', enum: ApiVisibility, default: ApiVisibility.PRIVATE })
  visibility: ApiVisibility;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'jsonb', nullable: true })
  contact: {
    name: string;
    email: string;
    url?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  license: {
    name: string;
    url?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  terms_of_service: string;

  // OpenAPI Specification
  @Column({ type: 'jsonb', nullable: true })
  openapi_spec: Record<string, any>;

  // AsyncAPI Specification
  @Column({ type: 'jsonb', nullable: true })
  asyncapi_spec: Record<string, any>;

  // GraphQL Schema
  @Column({ type: 'text', nullable: true })
  graphql_schema: string;

  // gRPC Protobuf
  @Column({ type: 'text', nullable: true })
  grpc_proto: string;

  // Base URL
  @Column({ type: 'varchar', length: 500 })
  base_url: string;

  // Server configurations
  @Column({ type: 'jsonb', nullable: true })
  servers: {
    url: string;
    description: string;
    variables?: Record<string, { default: string; enum?: string[] }>;
  }[];

  // Security schemes
  @Column({ type: 'jsonb', nullable: true })
  security_schemes: Record<string, {
    type: AuthType;
    description?: string;
    flows?: Record<string, any>;
    bearer_format?: string;
  }>;

  // Default security requirements
  @Column({ type: 'jsonb', nullable: true })
  security_requirements: Record<string, string[]>[];

  // Rate limiting
  @Column({ type: 'jsonb', nullable: true })
  rate_limits: {
    strategy: RateLimitStrategy;
    requests_per_second?: number;
    requests_per_minute?: number;
    requests_per_hour?: number;
    requests_per_day?: number;
    burst?: number;
    key_generator?: string; // ip, user, api_key, custom
    custom_rules?: {
      condition: string;
      limit: number;
      window: string;
    }[];
  };

  // Quotas
  @Column({ type: 'jsonb', nullable: true })
  quotas: {
    daily: number;
    monthly: number;
    per_consumer: boolean;
  };

  // CORS
  @Column({ type: 'jsonb', nullable: true })
  cors: {
    enabled: boolean;
    allowed_origins: string[];
    allowed_methods: string[];
    allowed_headers: string[];
    exposed_headers: string[];
    allow_credentials: boolean;
    max_age: number;
  };

  // Policies
  @Column({ type: 'jsonb', nullable: true })
  policies: {
    id: string;
    type: PolicyType;
    name: string;
    configuration: Record<string, any>;
    enabled: boolean;
    order: number;
    conditions?: string[];
  }[];

  // Documentation
  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    auto_generate: boolean;
    custom_pages: { title: string; content: string; slug: string }[];
    external_docs_url?: string;
  };

  // Deployment
  @Column({ type: 'uuid', nullable: true })
  @Index()
  gateway_id: string;

  @ManyToOne(() => ApiGateway, { nullable: true })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ type: 'enum', enum: DeploymentStatus, default: DeploymentStatus.PENDING })
  deployment_status: DeploymentStatus;

  @Column({ type: 'jsonb', nullable: true })
  deployment_config: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  deployed_at: Date;

  @Column({ type: 'text', nullable: true })
  deployment_error: string;

  // Analytics (denormalized)
  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  requests_last_24h: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  uptime_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  error_rate: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ApiSubscription, (s) => s.apiDefinition)
  subscriptions: ApiSubscription[];

  @OneToMany(() => ApiPolicy, (p) => p.apiDefinition)
  policies_rel: ApiPolicy[];

  @OneToMany(() => ApiAnalytics, (a) => a.apiDefinition)
  analytics: ApiAnalytics[];

  @OneToMany(() => ApiDeployment, (d) => d.apiDefinition)
  deployments: ApiDeployment[];
}

@Entity('api_subscriptions')
@Index(['api_definition_id', 'status'])
@Index(['consumer_id', 'status'])
@Index(['api_key_id'], { unique: true })
export class ApiSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, (a) => a.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  apiDefinition: ApiDefinition;

  @Column({ type: 'uuid' })
  @Index()
  consumer_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  api_key_id: string;

  @Column({ type: 'enum', enum: ['pending', 'active', 'suspended', 'cancelled', 'expired'], default: 'pending' })
  status: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  plan_name: string;

  @Column({ type: 'jsonb', nullable: true })
  plan_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_limits: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  trial_ends_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  current_period_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  current_period_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  cancelled_at: Date;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_policies')
@Index(['api_definition_id', 'type'])
@Index(['organization_id', 'type'])
export class ApiPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, (a) => a.policies_rel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  apiDefinition: ApiDefinition;

  @Column({ type: 'enum', enum: PolicyType })
  type: PolicyType;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  configuration: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ type: 'jsonb', nullable: true })
  conditions: string[];

  @Column({ type: 'boolean', default: false })
  is_global: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_analytics')
@Index(['api_definition_id', 'timestamp'])
@Index(['organization_id', 'timestamp'])
export class ApiAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, (a) => a.analytics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  apiDefinition: ApiDefinition;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  successful_requests: number;

  @Column({ type: 'bigint', default: 0 })
  failed_requests: number;

  @Column({ type: 'bigint', default: 0 })
  rate_limited_requests: number;

  @Column({ type: 'bigint', default: 0 })
  unauthorized_requests: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p50_latency_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p95_latency_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p99_latency_ms: number;

  @Column({ type: 'bigint', default: 0 })
  bandwidth_in_bytes: number;

  @Column({ type: 'bigint', default: 0 })
  bandwidth_out_bytes: number;

  @Column({ type: 'bigint', default: 0 })
  unique_consumers: number;

  @Column({ type: 'jsonb', nullable: true })
  by_endpoint: Record<string, { requests: number; avg_latency: number; errors: number }>;

  @Column({ type: 'jsonb', nullable: true })
  by_status_code: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  by_consumer: Record<string, { requests: number; latency: number }>;

  @Column({ type: 'jsonb', nullable: true })
  by_region: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  by_http_method: Record<string, number>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('api_deployments')
@Index(['api_definition_id', 'status'])
@Index(['organization_id', 'created_at'])
export class ApiDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, (a) => a.deployments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  apiDefinition: ApiDefinition;

  @Column({ type: 'uuid' })
  @Index()
  gateway_id: string;

  @ManyToOne(() => ApiGateway, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ type: 'enum', enum: DeploymentStatus, default: DeploymentStatus.PENDING })
  status: DeploymentStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  deployed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'deployed_by_id' })
  deployedBy: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_versions')
@Index(['api_definition_id', 'version'])
@Index(['organization_id', 'status'])
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  apiDefinition: ApiDefinition;

  @Column({ type: 'varchar', length: 20 })
  version: string;

  @Column({ type: 'enum', enum: ['alpha', 'beta', 'release_candidate', 'stable', 'deprecated', 'sunset'], default: 'beta' })
  status: string;

  @Column({ type: 'text', nullable: true })
  release_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  openapi_spec: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  breaking_changes: string[];

  @Column({ type: 'jsonb', nullable: true })
  migration_guide: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  released_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  sunset_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_consumers')
@Index(['organization_id', 'status'])
@Index(['email', 'organization_id'], { unique: true })
export class ApiConsumer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 200 })
  email: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  company: string;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'suspended', 'pending_verification'], default: 'pending_verification' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  custom_attributes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  preferences: {
    notification_email: boolean;
    notification_webhook: boolean;
    webhook_url?: string;
    preferred_language: string;
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ApiConsumerCredential, (c) => c.consumer)
  credentials: ApiConsumerCredential[];
}

@Entity('api_consumer_credentials')
@Index(['consumer_id', 'type'])
@Index(['key_hash'], { unique: true })
export class ApiConsumerCredential {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  consumer_id: string;

  @ManyToOne(() => ApiConsumer, (c) => c.credentials, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'consumer_id' })
  consumer: ApiConsumer;

  @Column({ type: 'enum', enum: ['api_key', 'jwt', 'oauth2', 'basic', 'mutual_tls'] })
  type: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  key_prefix: string;

  @Column({ type: 'varchar', length: 500 })
  key_hash: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  key_suffix: string;

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({ type: 'jsonb', nullable: true })
  allowed_ips: string[];

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_used_at: Date;

  @Column({ type: 'bigint', default: 0 })
  usage_count: number;

  @Column({ type: 'enum', enum: ['active', 'revoked', 'expired'], default: 'active' })
  status: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_products')
@Index(['organization_id', 'status'])
export class ApiProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  apis: {
    api_definition_id: string;
    version?: string;
    required: boolean;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  plans: {
    name: string;
    description: string;
    price: number;
    currency: string;
    billing_cycle: 'monthly' | 'yearly' | 'usage';
    limits: Record<string, any>;
    features: string[];
  }[];

  @Column({ type: 'enum', enum: ['draft', 'published', 'deprecated', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  visibility: {
    type: 'public' | 'private' | 'partner';
    partner_organizations?: string[];
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}