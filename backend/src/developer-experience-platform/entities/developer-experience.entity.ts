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
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiKey } from '../../auth/entities/api-key.entity';

export enum APICategory {
  CATALOG = 'catalog',
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SHIPMENT = 'shipment',
  PAYMENT = 'payment',
  ANALYTICS = 'analytics',
  QUALITY = 'quality',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  FINANCIAL = 'financial',
  SUSTAINABILITY = 'sustainability',
  COMPLIANCE = 'compliance',
  INTEGRATION = 'integration',
  AI_ML = 'ai_ml',
  WORKFLOW = 'workflow',
  NOTIFICATION = 'notification',
  DOCUMENT = 'document',
  SEARCH = 'search',
  REALTIME = 'realtime',
  OTHER = 'other',
}

export enum APIStatus {
  DESIGN = 'design',
  DEVELOPMENT = 'development',
  TESTING = 'testing',
  STAGING = 'staging',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  PRIVATE = 'private',
}

export enum APIVersionStatus {
  DRAFT = 'draft',
  BETA = 'beta',
  STABLE = 'stable',
  DEPRECATED = 'deprecated',
  SUNSET = 'sunset',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  BEARER_TOKEN = 'bearer_token',
  OAUTH2 = 'oauth2',
  JWT = 'jwt',
  BASIC_AUTH = 'basic_auth',
  MUTUAL_TLS = 'mutual_tls',
  CUSTOM = 'custom',
}

export enum SDKLanguage {
  TYPESCRIPT = 'typescript',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  GO = 'go',
  JAVA = 'java',
  CSHARP = 'csharp',
  RUBY = 'ruby',
  PHP = 'php',
  RUST = 'rust',
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  DART = 'dart',
  CPP = 'cpp',
}

export enum SDKStatus {
  GENERATING = 'generating',
  READY = 'ready',
  FAILED = 'failed',
  OUTDATED = 'outdated',
}

export enum DocStatus {
  DRAFT = 'draft',
  REVIEW = 'review',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum DocType {
  GETTING_STARTED = 'getting_started',
  API_REFERENCE = 'api_reference',
  TUTORIAL = 'tutorial',
  GUIDE = 'guide',
  CHANGELOG = 'changelog',
  FAQ = 'faq',
  BEST_PRACTICES = 'best_practices',
  MIGRATION = 'migration',
  SDK_REFERENCE = 'sdk_reference',
  WEBHOOK_REFERENCE = 'webhook_reference',
  ERROR_CODES = 'error_codes',
  RATE_LIMITS = 'rate_limits',
  AUTHENTICATION = 'authentication',
  EXAMPLES = 'examples',
}

export enum DeveloperTier {
  FREE = 'free',
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  TRIALING = 'trialing',
  PAUSED = 'paused',
}

export enum WebhookEventCategory {
  CATALOG = 'catalog',
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SHIPMENT = 'shipment',
  PAYMENT = 'payment',
  QUALITY = 'quality',
  USER = 'user',
  ORGANIZATION = 'organization',
  SYSTEM = 'system',
  CUSTOM = 'custom',
}

@Entity('developer_apis')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'category'])
@Index(['organization_id', 'status'])
@Index(['slug'], { unique: true })
export class DeveloperAPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({
    type: 'simple-enum',
    enum: APICategory,
  })
  category: APICategory;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({
    type: 'simple-enum',
    enum: APIStatus,
    default: APIStatus.DESIGN,
  })
  status: APIStatus;

  @Column({ type: 'simple-json' })
  openapi_spec: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  asyncapi_spec: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  graphql_schema: string;

  @Column({ type: 'simple-json', nullable: true })
  grpc_proto: string;

  @Column({ type: 'simple-json' })
  authentication: {
    type: AuthType;
    config: Record<string, any>;
    scopes: Array<{
      name: string;
      description: string;
      required: boolean;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  rate_limits: {
    default: {
      requests_per_minute: number;
      requests_per_hour: number;
      requests_per_day: number;
      burst_allowance: number;
    };
    tiers: Record<string, {
      requests_per_minute: number;
      requests_per_hour: number;
      requests_per_day: number;
      burst_allowance: number;
    }>;
    custom_rules?: Array<{
      path_pattern: string;
      method?: string;
      limits: {
        requests_per_minute: number;
        requests_per_hour: number;
        requests_per_day: number;
      };
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  pricing: {
    model: 'free' | 'freemium' | 'tiered' | 'usage' | 'custom';
    free_tier?: {
      requests_per_month: number;
      features: string[];
    };
    tiers?: Array<{
      name: string;
      price_monthly_usd: number;
      price_yearly_usd: number;
      requests_per_month: number;
      features: string[];
      overage_price_per_1k: number;
    }>;
    usage_pricing?: {
      price_per_request: number;
      price_per_1k_requests: number;
      minimum_monthly: number;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  sla: {
    uptime_percentage: number;
    response_time_ms: { p50: number; p95: number; p99: number };
    support_tiers: Record<string, {
      response_time_hours: number;
      channels: string[];
    }>;
    credits: Array<{
      condition: string;
      credit_percentage: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  server_info: {
    base_url: string;
    staging_url?: string;
    regions: Array<{
      code: string;
      name: string;
      url: string;
      is_default: boolean;
    }>;
    cdn_enabled: boolean;
    waf_enabled: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: {
    webhooks: boolean;
    streaming: boolean;
    batch_operations: boolean;
    field_selection: boolean;
    pagination: boolean;
    filtering: boolean;
    sorting: boolean;
    compression: boolean;
    caching: boolean;
    etags: boolean;
    conditional_requests: boolean;
    request_id: boolean;
    idempotency_keys: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  deprecation: {
    deprecated: boolean;
    deprecated_at?: Date;
    sunset_date?: Date;
    replacement_api_id?: string;
    migration_guide_url?: string;
    notice_period_days: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    owner_team: string;
    maintainers: string[];
    repository_url?: string;
    documentation_url?: string;
    status_page_url?: string;
    support_email?: string;
    slack_channel?: string;
    changelog_url?: string;
  };

  @Column({ type: 'int', default: 0 })
  subscriber_count: number;

  @Column({ type: 'int', default: 0 })
  active_subscriber_count: number;

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  total_errors: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  uptime_percentage: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ nullable: true })
  deprecated_at: Date;

  @Column({ nullable: true })
  sunset_at: Date;
}

@Entity('api_versions')
@Index(['organization_id', 'api_id'])
@Index(['organization_id', 'version', 'status'])
export class APIVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: APIVersionStatus,
    default: APIVersionStatus.DRAFT,
  })
  status: APIVersionStatus;

  @Column({ type: 'simple-json' })
  openapi_spec: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  changelog: Array<{
    type: 'added' | 'changed' | 'deprecated' | 'removed' | 'fixed' | 'security';
    description: string;
    breaking_change: boolean;
    related_issue?: string;
    pr_number?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  migration_guide: {
    from_version: string;
    steps: Array<{
      step: number;
      title: string;
      description: string;
      code_before?: string;
      code_after?: string;
      automated: boolean;
    }>;
    estimated_effort_hours: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  compatibility: {
    backward_compatible: boolean;
    forward_compatible: boolean;
    breaking_changes: string[];
    deprecated_features: string[];
  };

  @Column({ nullable: true })
  released_at: Date;

  @Column({ nullable: true })
  deprecated_at: Date;

  @Column({ nullable: true })
  sunset_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_subscriptions')
@Index(['organization_id', 'api_id'])
@Index(['organization_id', 'subscriber_organization_id'])
@Index(['organization_id', 'status'])
@Index(['api_key_id'])
export class APISubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: 'uuid' })
  subscriber_organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'subscriber_organization_id' })
  subscriber_organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  api_version_id: string;

  @ManyToOne(() => APIVersion)
  @JoinColumn({ name: 'api_version_id' })
  api_version: APIVersion;

  @Column({ type: 'uuid', nullable: true })
  api_key_id: string;

  @ManyToOne(() => ApiKey)
  @JoinColumn({ name: 'api_key_id' })
  api_key: ApiKey;

  @Column({
    type: 'simple-enum',
    enum: DeveloperTier,
    default: DeveloperTier.FREE,
  })
  tier: DeveloperTier;

  @Column({
    type: 'simple-enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.ACTIVE,
  })
  status: SubscriptionStatus;

  @Column({ type: 'simple-json', nullable: true })
  tier_config: {
    requests_per_month: number;
    requests_used_this_month: number;
    features_enabled: string[];
    overage_charges_usd: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  billing: {
    billing_cycle: 'monthly' | 'yearly';
    next_billing_date: Date;
    payment_method_id?: string;
    invoice_prefix?: string;
    tax_exempt: boolean;
    tax_id?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  usage: {
    current_month: {
      requests: number;
      errors: number;
      avg_latency_ms: number;
      data_transfer_mb: number;
    };
    previous_months: Array<{
      month: string;
      requests: number;
      errors: number;
      avg_latency_ms: number;
      data_transfer_mb: number;
      overage_charges_usd: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  custom_limits: {
    requests_per_minute?: number;
    requests_per_hour?: number;
    requests_per_day?: number;
    allowed_ips?: string[];
    blocked_ips?: string[];
    allowed_domains?: string[];
    webhook_urls?: string[];
  };

  @Column({ nullable: true })
  trial_ends_at: Date;

  @Column({ nullable: true })
  cancelled_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_usage_logs')
@Index(['organization_id', 'api_id'])
@Index(['organization_id', 'subscriber_organization_id'])
@Index(['timestamp'])
@Index(['api_key_id'])
@Index(['status_code'])
export class APIUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: 'uuid' })
  subscriber_organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'subscriber_organization_id' })
  subscriber_organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  subscription_id: string;

  @ManyToOne(() => APISubscription)
  @JoinColumn({ name: 'subscription_id' })
  subscription: APISubscription;

  @Column({ type: 'uuid', nullable: true })
  api_key_id: string;

  @ManyToOne(() => ApiKey)
  @JoinColumn({ name: 'api_key_id' })
  api_key: ApiKey;

  @Column({ length: 10 })
  method: string;

  @Column({ length: 500 })
  path: string;

  @Column({ type: 'int' })
  status_code: number;

  @Column({ type: 'bigint' })
  request_size_bytes: number;

  @Column({ type: 'bigint' })
  response_size_bytes: number;

  @Column({ type: 'int' })
  latency_ms: number;

  @Column({ type: 'simple-json', nullable: true })
  request_headers: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  response_headers: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  query_params: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
  };

  @Column({ length: 100, nullable: true })
  user_agent: string;

  @Column({ length: 45, nullable: true })
  ip_address: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column()
  timestamp: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('sdks')
@Index(['organization_id', 'api_id'])
@Index(['organization_id', 'language'])
@Index(['organization_id', 'status'])
export class SDK {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: 'uuid', nullable: true })
  api_version_id: string;

  @ManyToOne(() => APIVersion)
  @JoinColumn({ name: 'api_version_id' })
  api_version: APIVersion;

  @Column({
    type: 'simple-enum',
    enum: SDKLanguage,
  })
  language: SDKLanguage;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: SDKStatus,
    default: SDKStatus.GENERATING,
  })
  status: SDKStatus;

  @Column({ type: 'simple-json' })
  generation_config: {
    generator: string;
    generator_version: string;
    options: Record<string, any>;
    template_overrides?: Record<string, string>;
    post_processing?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  package_info: {
    name: string;
    description: string;
    repository_url?: string;
    homepage_url?: string;
    license: string;
    keywords: string[];
    author: string;
    author_email: string;
    dependencies: Record<string, string>;
    dev_dependencies: Record<string, string>;
    peer_dependencies: Record<string, string>;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: {
    typescript_types: boolean;
    async_await: boolean;
    retry_logic: boolean;
    pagination_helpers: boolean;
    webhook_helpers: boolean;
    streaming_support: boolean;
    batch_operations: boolean;
    validation: boolean;
    logging: boolean;
    metrics: boolean;
    testing_helpers: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  build_artifacts: {
    source_archive_url?: string;
    npm_package_url?: string;
    pypi_package_url?: string;
    maven_package_url?: string;
    nuget_package_url?: string;
    github_release_url?: string;
    docker_image_url?: string;
    checksum_sha256?: string;
    size_bytes: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  documentation: {
    readme_url?: string;
    api_docs_url?: string;
    examples_url?: string;
    migration_guide_url?: string;
    changelog_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  installation: {
    package_manager: string;
    install_command: string;
    peer_dependencies_command?: string;
    setup_instructions: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  usage_examples: Array<{
    title: string;
    description: string;
    code: string;
    language: string;
  }>;

  @Column({ type: 'int', default: 0 })
  download_count: number;

  @Column({ type: 'uuid', nullable: true })
  generated_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'generated_by_id' })
  generated_by: User;

  @Column({ type: 'text', nullable: true })
  generation_error: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  published_at: Date;
}

@Entity('api_documentation')
@Index(['organization_id', 'api_id'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['slug'], { unique: true })
export class APIDocumentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ length: 200 })
  title: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DocType,
  })
  type: DocType;

  @Column({
    type: 'simple-enum',
    enum: DocStatus,
    default: DocStatus.DRAFT,
  })
  status: DocStatus;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  frontmatter: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    version?: string;
    api_version_id?: string;
    audience?: string[];
    prerequisites?: string[];
    estimated_read_time_minutes?: number;
    difficulty?: 'beginner' | 'intermediate' | 'advanced';
    tags?: string[];
    related_docs?: string[];
    last_reviewed_at?: Date;
    reviewer?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  seo: {
    meta_title?: string;
    meta_description?: string;
    meta_keywords?: string[];
    canonical_url?: string;
    og_image?: string;
    structured_data?: Record<string, any>;
  };

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  helpfulness_rating: number;

  @Column({ type: 'int', default: 0 })
  helpful_votes: number;

  @Column({ type: 'int', default: 0 })
  unhelpful_votes: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  published_at: Date;
}

@Entity('developer_portal_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'api_id', 'date'])
export class DeveloperPortalAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'simple-json' })
  api_metrics: {
    total_requests: number;
    unique_consumers: number;
    successful_requests: number;
    failed_requests: number;
    error_rate: number;
    avg_latency_ms: number;
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    data_transfer_gb: number;
    bandwidth_mbps: number;
    by_endpoint: Record<string, {
      requests: number;
      errors: number;
      avg_latency_ms: number;
    }>;
    by_status_code: Record<string, number>;
    by_region: Record<string, number>;
    by_tier: Record<string, number>;
  };

  @Column({ type: 'simple-json' })
  subscription_metrics: {
    total_subscriptions: number;
    active_subscriptions: number;
    new_subscriptions: number;
    cancelled_subscriptions: number;
    churned_subscriptions: number;
    trial_conversions: number;
    tier_distribution: Record<string, number>;
    revenue_usd: number;
    mrr_usd: number;
    arr_usd: number;
  };

  @Column({ type: 'simple-json' })
  developer_metrics: {
    unique_developers: number;
    new_developers: number;
    active_developers: number;
    returning_developers: number;
    api_keys_created: number;
    api_keys_revoked: number;
    sdk_downloads: number;
    doc_page_views: number;
    doc_search_queries: number;
    support_tickets: number;
    avg_time_to_first_call_hours: number;
  };

  @Column({ type: 'simple-json' })
  webhook_metrics: {
    total_deliveries: number;
    successful_deliveries: number;
    failed_deliveries: number;
    retry_rate: number;
    avg_delivery_latency_ms: number;
    by_event_type: Record<string, number>;
  };

  @CreateDateColumn()
  created_at: Date;
}

@Entity('webhook_endpoints')
@Index(['organization_id', 'subscriber_organization_id'])
@Index(['organization_id', 'api_id'])
@Index(['subscriber_organization_id', 'status'])
export class WebhookEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: 'uuid' })
  subscriber_organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'subscriber_organization_id' })
  subscriber_organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  subscription_id: string;

  @ManyToOne(() => APISubscription)
  @JoinColumn({ name: 'subscription_id' })
  subscription: APISubscription;

  @Column({ length: 500 })
  url: string;

  @Column({ type: 'simple-json' })
  events: Array<{
    category: WebhookEventCategory;
    event_type: string;
    description?: string;
    version: string;
  }>;
  @Column({ type: 'simple-json' })
  secret: {
    signing_secret: string;
    algorithm: 'hmac_sha256' | 'hmac_sha512' | 'rsa_sha256';
    header_name: string;
    timestamp_header?: string;
    tolerance_seconds: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  retry_policy: {
    max_attempts: number;
    initial_delay_ms: number;
    max_delay_ms: number;
    backoff_multiplier: number;
    retry_on_status_codes: number[];
  };

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  filters: {
    include_events?: string[];
    exclude_events?: string[];
    custom_filter?: string;
  };

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'paused' | 'disabled' | 'failing';
  @Column({ type: 'simple-json', nullable: true })
  health: {
    last_delivery_at?: Date;
    last_success_at?: Date;
    last_failure_at?: Date;
    consecutive_failures: number;
    success_rate_24h: number;
    avg_latency_ms: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  delivery_stats: {
    total_deliveries: number;
    successful_deliveries: number;
    failed_deliveries: number;
    avg_latency_ms: number;
    last_24h: {
      deliveries: number;
      successes: number;
      failures: number;
    };
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('webhook_deliveries')
@Index(['organization_id', 'webhook_endpoint_id'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'status'])
@Index(['timestamp'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  webhook_endpoint_id: string;

  @ManyToOne(() => WebhookEndpoint)
  @JoinColumn({ name: 'webhook_endpoint_id' })
  webhook_endpoint: WebhookEndpoint;

  @Column({ length: 100 })
  event_type: string;

  @Column({ type: 'simple-json' })
  payload: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'int', nullable: true })
  response_status_code: number;

  @Column({ type: 'simple-json', nullable: true })
  response_body: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  response_headers: Record<string, string>;

  @Column({ type: 'int' })
  attempt: number;

  @Column({ type: 'int' })
  latency_ms: number;

  @Column({ type: 'varchar', default: 'pending' })
  status: 'pending' | 'delivered' | 'failed' | 'retrying' | 'abandoned';
  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any>;

  @Column({ nullable: true })
  next_retry_at: Date;

  @Column({ nullable: true })
  delivered_at: Date;

  @Column({ nullable: true })
  created_at: Date;
}

@Entity('developer_tiers')
@Index(['organization_id', 'name'], { unique: true })
export class DeveloperTierConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DeveloperTier,
  })
  tier: DeveloperTier;

  @Column({ type: 'simple-json' })
  limits: {
    max_apis: number;
    max_subscriptions_per_api: number;
    max_api_keys: number;
    max_webhook_endpoints: number;
    max_sdk_generations_per_month: number;
    rate_limit_multiplier: number;
    custom_domains: boolean;
    white_label: boolean;
    dedicated_support: boolean;
    sla_uptime_percentage: number;
    support_channels: string[];
    response_time_hours: number;
  };

  @Column({ type: 'simple-json' })
  pricing: {
    monthly_price_usd: number;
    yearly_price_usd: number;
    setup_fee_usd: number;
    overage_price_per_1k_requests: number;
    minimum_commitment_months: number;
    trial_days: number;
    currency: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  features: {
    analytics_retention_days: number;
    api_versions_retained: number;
    custom_rate_limits: boolean;
    ip_whitelisting: boolean;
    audit_logs: boolean;
    advanced_analytics: boolean;
    api_gateway_access: boolean;
    custom_contracts: boolean;
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_marketplace_listings')
@Index(['organization_id', 'status'])
@Index(['category'])
@Index(['publisher_organization_id'])
export class APIMarketplaceListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  api_id: string;

  @ManyToOne(() => DeveloperAPI)
  @JoinColumn({ name: 'api_id' })
  api: DeveloperAPI;

  @Column({ type: 'uuid' })
  publisher_organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'publisher_organization_id' })
  publisher_organization: Organization;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({ type: 'simple-json', nullable: true })
  media: {
    logo_url?: string;
    banner_url?: string;
    screenshots: string[];
    video_url?: string;
    demo_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  categories: string[];

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  pricing_summary: {
    model: string;
    starting_price_usd: number;
    free_tier_available: boolean;
    trial_available: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  publisher_info: {
    name: string;
    website: string;
    support_email: string;
    verified: boolean;
    trust_badges: string[];
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'pending_review' | 'published' | 'rejected' | 'suspended' | 'archived';
  @Column({ type: 'simple-json', nullable: true })
  review: {
    reviewed_by: string;
    reviewed_at: Date;
    status: 'approved' | 'rejected' | 'changes_requested';
    notes?: string;
    rejection_reasons?: string[];
  };

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'int', default: 0 })
  install_count: number;

  @Column({ type: 'int', default: 0 })
  active_install_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  review_count: number;

  @Column({ type: 'simple-json', nullable: true })
  featured: {
    is_featured: boolean;
    featured_at?: Date;
    featured_until?: Date;
    category?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ nullable: true })
  published_at: Date;
}

export const DeveloperExperienceEntities = [
  DeveloperAPI,
  APIVersion,
  APISubscription,
  APIUsageLog,
  SDK,
  APIDocumentation,
  DeveloperPortalAnalytics,
  WebhookEndpoint,
  WebhookDelivery,
  DeveloperTierConfig,
  APIMarketplaceListing,
];
