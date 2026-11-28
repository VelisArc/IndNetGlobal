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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ApiProductStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  REJECTED = 'rejected',
}

export enum ApiProductVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PARTNER = 'partner',
  PUBLIC = 'public',
}

export enum ApiProtocol {
  REST = 'REST',
  GRAPHQL = 'GraphQL',
  GRPC = 'gRPC',
  WEBSOCKET = 'WebSocket',
  ASYNC_API = 'AsyncAPI',
}

@Entity('developer_api_products')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'visibility'])
@Index(['slug', 'organization_id'], { unique: true })
@Index(['category', 'status'])
export class ApiProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  @Index()
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({ type: 'enum', enum: ApiProtocol, default: ApiProtocol.REST })
  protocol: ApiProtocol;

  @Column({ type: 'varchar', length: 500 })
  base_url: string;

  @Column({ type: 'enum', enum: ApiProductStatus, default: ApiProductStatus.DRAFT })
  status: ApiProductStatus;

  @Column({ type: 'enum', enum: ApiProductVisibility, default: ApiProductVisibility.PRIVATE })
  visibility: ApiProductVisibility;

  @Column({ type: 'varchar', length: 50, nullable: true })
  version: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  logo_url: string;

  @Column({ type: 'jsonb', nullable: true })
  hero_image_url: string;

  @Column({ type: 'jsonb', nullable: true })
  documentation_url: string;

  @Column({ type: 'jsonb', nullable: true })
  terms_of_service_url: string;

  @Column({ type: 'jsonb', nullable: true })
  privacy_policy_url: string;

  // OpenAPI/Swagger specification
  @Column({ type: 'jsonb', nullable: true })
  openapi_spec: Record<string, any>;

  // AsyncAPI specification for event-driven APIs
  @Column({ type: 'jsonb', nullable: true })
  asyncapi_spec: Record<string, any>;

  // GraphQL schema
  @Column({ type: 'text', nullable: true })
  graphql_schema: string;

  // gRPC protobuf definitions
  @Column({ type: 'text', nullable: true })
  grpc_proto: string;

  // Authentication configuration
  @Column({ type: 'jsonb', nullable: true })
  auth_config: {
    type: 'api_key' | 'oauth2' | 'jwt' | 'basic' | 'mutual_tls' | 'custom';
    config: Record<string, any>;
  };

  // Rate limiting
  @Column({ type: 'jsonb', nullable: true })
  rate_limits: {
    requests_per_minute: number;
    requests_per_hour: number;
    requests_per_day: number;
    burst_allowance: number;
    custom_rules: Record<string, any>[];
  };

  // Quotas
  @Column({ type: 'jsonb', nullable: true })
  quotas: {
    monthly_requests: number;
    daily_requests: number;
    concurrent_connections: number;
    bandwidth_mbps: number;
  };

  // Pricing
  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    model: 'free' | 'freemium' | 'tiered' | 'usage_based' | 'subscription' | 'custom';
    currency: string;
    tiers: {
      name: string;
      price: number;
      interval: 'monthly' | 'yearly' | 'per_request';
      included_requests: number;
      overage_price: number;
      features: string[];
      limits: Record<string, any>;
    }[];
    free_tier?: {
      requests_per_month: number;
      features: string[];
    };
  };

  // SLA
  @Column({ type: 'jsonb', nullable: true })
  sla: {
    uptime_percentage: number;
    response_time_ms: number;
    support_level: 'community' | 'standard' | 'premium' | 'enterprise';
    penalty_clauses: Record<string, any>[];
  };

  // Lifecycle
  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  retired_at: Date;

  @Column({ type: 'text', nullable: true })
  deprecation_notice: string;

  @Column({ type: 'text', nullable: true })
  migration_guide_url: string;

  // Ownership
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

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'product_manager_id' })
  productManager: User;

  // Metrics (denormalized for dashboard performance)
  @Column({ type: 'bigint', default: 0 })
  total_subscriptions: number;

  @Column({ type: 'bigint', default: 0 })
  active_subscriptions: number;

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  requests_last_30_days: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  uptime_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  error_rate_percentage: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ApiSubscription, (s) => s.apiProduct)
  subscriptions: ApiSubscription[];

  @OneToMany(() => ApiVersion, (v) => v.apiProduct)
  versions: ApiVersion[];

  @OneToMany(() => ApiKey, (k) => k.apiProduct)
  apiKeys: ApiKey[];

  @OneToMany(() => ApiDocumentation, (d) => d.apiProduct)
  documentation: ApiDocumentation[];

  @OneToMany(() => ApiReview, (r) => r.apiProduct)
  reviews: ApiReview[];

  @OneToMany(() => ApiChangelog, (c) => c.apiProduct)
  changelog: ApiChangelog[];
}

@Entity('developer_api_versions')
@Index(['api_product_id', 'version'])
@Index(['api_product_id', 'status'])
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'enum', enum: ['alpha', 'beta', 'stable', 'deprecated', 'sunset'], default: 'beta' })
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

@Entity('developer_api_subscriptions')
@Index(['api_product_id', 'status'])
@Index(['subscriber_id', 'status'])
@Index(['api_key_id'], { unique: true })
export class ApiSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'uuid' })
  @Index()
  subscriber_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'subscriber_id' })
  subscriber: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  api_key_id: string;

  @OneToOne(() => ApiKey, (k) => k.subscription)
  @JoinColumn({ name: 'api_key_id' })
  // ApiKey is declared below; prevent emitted design:type metadata from accessing it early.
  apiKey: any;

  @Column({ type: 'enum', enum: ['pending', 'active', 'paused', 'cancelled', 'expired', 'rejected'], default: 'pending' })
  status: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  tier_name: string;

  @Column({ type: 'jsonb', nullable: true })
  tier_config: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'enum', enum: ['monthly', 'yearly', 'usage_based', 'one_time'], default: 'monthly' })
  billing_interval: string;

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

  @Column({ type: 'jsonb', nullable: true })
  custom_limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('developer_product_api_keys')
@Index(['key_hash'], { unique: true })
@Index(['api_product_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['subscription_id'], { unique: true })
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  key_prefix: string;

  @Column({ type: 'varchar', length: 500 })
  key_hash: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  key_suffix: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.apiKeys, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  subscription_id: string;

  @OneToOne(() => ApiSubscription, (s) => s.apiKey)
  @JoinColumn({ name: 'subscription_id' })
  subscription: ApiSubscription;

  @Column({ type: 'enum', enum: ['active', 'revoked', 'expired', 'compromised'], default: 'active' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({ type: 'jsonb', nullable: true })
  allowed_ips: string[];

  @Column({ type: 'jsonb', nullable: true })
  allowed_referrers: string[];

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_used_at: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  last_used_ip: string;

  @Column({ type: 'bigint', default: 0 })
  usage_count: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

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

@Entity('developer_api_documentation')
@Index(['api_product_id', 'type'])
@Index(['api_product_id', 'slug'], { unique: true })
export class ApiDocumentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.documentation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'enum', enum: ['getting_started', 'reference', 'tutorial', 'guide', 'changelog', 'faq', 'custom'] })
  type: string;

  @Column({ type: 'varchar', length: 100 })
  title: string;

  @Column({ type: 'varchar', length: 100 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  order_index: number;

  @Column({ type: 'boolean', default: true })
  is_published: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  author_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('developer_api_reviews')
@Index(['api_product_id', 'status'])
@Index(['reviewer_id', 'api_product_id'], { unique: true })
export class ApiReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'uuid' })
  @Index()
  reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'int' })
  rating: number; // 1-5

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  pros: string[];

  @Column({ type: 'jsonb', nullable: true })
  cons: string[];

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected', 'flagged'], default: 'pending' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  moderated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'moderated_by_id' })
  moderatedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  moderated_at: Date;

  @Column({ type: 'text', nullable: true })
  moderation_notes: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('developer_api_changelog')
@Index(['api_product_id', 'published_at'])
export class ApiChangelog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  api_product_id: string;

  @ManyToOne(() => ApiProduct, (p) => p.changelog, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: ApiProduct;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'enum', enum: ['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'] })
  type: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_breaking: boolean;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
