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

export enum ApiProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
}

export enum ApiSubscriptionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum ApiKeyStatus {
  ACTIVE = 'active',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

export enum WebhookEventStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  RETRYING = 'retrying',
}

export enum SandboxEnvironmentStatus {
  PROVISIONING = 'provisioning',
  READY = 'ready',
  ERROR = 'error',
  TERMINATED = 'terminated',
}

@Entity('api_products')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'visibility'])
export class ApiProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  version: string;

  @Column({ type: 'simple-enum', enum: ApiProductStatus, default: ApiProductStatus.DRAFT })
  status: ApiProductStatus;

  @Column({ type: 'simple-enum', enum: ['private', 'public', 'partner'], default: 'private' })
  visibility: string;

  @Column({ type: 'simple-json' })
  apis: Array<{
    path: string;
    method: string;
    summary: string;
    description?: string;
    parameters?: Record<string, any>;
    responses?: Record<string, any>;
    security?: string[];
    tags?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  authentication: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  rate_limits: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  quotas: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  terms_of_service: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @Column({ type: Date, nullable: true })
  deprecated_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ApiSubscription, (s) => s.apiProduct)
  subscriptions: ApiSubscription[];

  @OneToMany(() => ApiDocumentation, (d) => d.apiProduct)
  documentation: ApiDocumentation[];
}

@Entity('api_subscriptions')
@Index(['organization_id', 'status'])
@Index(['api_product_id', 'status'])
@Index(['subscriber_id', 'status'])
export class ApiSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_product_id: string;

  @ManyToOne(() => ApiProduct)
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'uuid' })
  subscriber_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'subscriber_id' })
  subscriber: Organization;

  @Column({ type: 'simple-enum', enum: ApiSubscriptionStatus, default: ApiSubscriptionStatus.PENDING })
  status: ApiSubscriptionStatus;

  @Column({ type: 'simple-json', nullable: true })
  approved_scopes: string[];

  @Column({ type: 'simple-json', nullable: true })
  custom_quotas: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  cancelled_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ApiKey, (k) => k.subscription)
  keys: ApiKey[];
}

@Entity('api_keys')
@Index(['subscription_id', 'status'])
@Index(['key_hash', 'status'])
@Index(['organization_id', 'status'])
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  subscription_id: string;

  @ManyToOne(() => ApiSubscription)
  @JoinColumn({ name: 'subscription_id' })
  subscription: ApiSubscription;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 64 })
  key_prefix: string;

  @Column({ type: 'varchar', length: 128 })
  key_hash: string;

  @Column({ type: 'simple-enum', enum: ApiKeyStatus, default: ApiKeyStatus.ACTIVE })
  status: ApiKeyStatus;

  @Column({ type: 'simple-json', nullable: true })
  scopes: string[];

  @Column({ type: 'simple-json', nullable: true })
  rate_limits: Record<string, any>;

  @Column({ type: Date, nullable: true })
  last_used_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  revoked_at: Date;

  @Column({ type: 'uuid', nullable: true })
  revoked_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'revoked_by' })
  revoker: User;

  @Column({ type: 'text', nullable: true })
  revocation_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ApiUsageLog, (l) => l.apiKey)
  usageLogs: ApiUsageLog[];
}

@Entity('api_usage_logs')
@Index(['api_key_id', 'created_at'])
@Index(['organization_id', 'api_product_id', 'created_at'])
@Index(['endpoint', 'method', 'created_at'])
export class ApiUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  api_key_id: string;

  @ManyToOne(() => ApiKey)
  @JoinColumn({ name: 'api_key_id' })
  apiKey: ApiKey;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  api_product_id: string;

  @ManyToOne(() => ApiProduct, { nullable: true })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ length: 500 })
  endpoint: string;

  @Column({ length: 10 })
  method: string;

  @Column({ type: 'int' })
  status_code: number;

  @Column({ type: 'bigint' })
  response_time_ms: number;

  @Column({ type: 'bigint', nullable: true })
  request_size_bytes: number;

  @Column({ type: 'bigint', nullable: true })
  response_size_bytes: number

  @Column({ type: 'varchar', length: 45, nullable: true })
  client_ip: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @Column({ type: 'simple-json', nullable: true })
  request_headers: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  response_headers: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_error: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('api_documentation')
@Index(['api_product_id', 'type'])
export class ApiDocumentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  api_product_id: string;

  @ManyToOne(() => ApiProduct)
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({
    type: 'simple-enum',
    enum: ['openapi', 'postman', 'markdown', 'html', 'tutorial', 'guide', 'reference'],
  })
  type: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'text', nullable: true })
  file_path: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ type: 'boolean', default: true })
  is_published: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('developer_applications')
@Index(['organization_id', 'status'])
@Index(['owner_id', 'status'])
export class DeveloperApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  website: string;

  @Column({ type: 'text', nullable: true })
  logo_url: string;

  @Column({ type: 'simple-json', nullable: true })
  redirect_uris: string[];

  @Column({ type: 'simple-enum', enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'pending' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  scopes: string[];

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => DeveloperApplicationCredential, (c) => c.application)
  credentials: DeveloperApplicationCredential[];
}

@Entity('developer_application_credentials')
@Index(['application_id', 'type'])
export class DeveloperApplicationCredential {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  application_id: string;

  @ManyToOne(() => DeveloperApplication)
  @JoinColumn({ name: 'application_id' })
  application: DeveloperApplication;

  @Column({ type: 'simple-enum', enum: ['oauth2_client', 'api_key', 'jwt', 'saml'] })
  type: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  client_id: string;

  @Column({ type: 'varchar', length: 256, nullable: true })
  client_secret_hash: string;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('sandbox_environments')
@Index(['organization_id', 'status'])
@Index(['owner_id', 'status'])
export class SandboxEnvironment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: SandboxEnvironmentStatus, default: SandboxEnvironmentStatus.PROVISIONING })
  status: SandboxEnvironmentStatus;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  endpoints: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  test_data: Record<string, any>;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  last_accessed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('webhook_endpoints')
@Index(['organization_id', 'status'])
@Index(['subscriber_id', 'status'])
export class WebhookEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  subscriber_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'subscriber_id' })
  subscriber: Organization;

  @Column({ length: 500 })
  url: string;

  @Column({ type: 'simple-json' })
  events: string[];

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  secret: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['active', 'inactive', 'failed'], default: 'active' })
  status: string;

  @Column({ type: 'int', default: 0 })
  consecutive_failures: number;

  @Column({ type: Date, nullable: true })
  last_triggered_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'simple-json', nullable: true })
  filter: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => WebhookDelivery, (d) => d.endpoint)
  deliveries: WebhookDelivery[];
}

@Entity('webhook_deliveries')
@Index(['endpoint_id', 'status'])
@Index(['endpoint_id', 'event_type', 'created_at'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  endpoint_id: string;

  @ManyToOne(() => WebhookEndpoint)
  @JoinColumn({ name: 'endpoint_id' })
  endpoint: WebhookEndpoint;

  @Column({ length: 200 })
  event_type: string;

  @Column({ type: 'simple-json' })
  payload: Record<string, any>;

  @Column({ type: 'simple-enum', enum: WebhookEventStatus, default: WebhookEventStatus.PENDING })
  status: WebhookEventStatus;

  @Column({ type: 'int', nullable: true })
  http_status: number;

  @Column({ type: 'text', nullable: true })
  response_body: string;

  @Column({ type: 'int', default: 0 })
  attempt: number;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  next_retry_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('api_analytics')
@Index(['organization_id', 'date'])
@Index(['api_product_id', 'date'])
export class ApiAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  api_product_id: string;

  @ManyToOne(() => ApiProduct, { nullable: true })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  successful_requests: number;

  @Column({ type: 'bigint', default: 0 })
  failed_requests: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p50_response_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p95_response_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p99_response_time_ms: number;

  @Column({ type: 'bigint', default: 0 })
  total_bandwidth_bytes: number;

  @Column({ type: 'simple-json', nullable: true })
  by_endpoint: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  by_status_code: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  by_consumer: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  error_breakdown: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @Column({ name: 'usage_count', type: 'jsonb', nullable: true })
  usage_count: any;
  @Column({ name: 'rate_limit', type: 'jsonb', nullable: true })
  rate_limit: any;
  @Column({ name: 'deny_ips', type: 'jsonb', nullable: true })
  deny_ips: any;
  @Column({ name: 'allow_ips', type: 'jsonb', nullable: true })
  allow_ips: any;
}
