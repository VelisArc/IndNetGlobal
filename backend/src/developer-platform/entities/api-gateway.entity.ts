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
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Project } from './developer-platform.entity';

export enum APIGatewayType {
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

export enum APIGatewayStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
  DEPROVISIONING = 'deprovisioning',
  DELETED = 'deleted',
}

export enum APIProtocol {
  REST = 'rest',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  WEBSOCKET = 'websocket',
  GRAPHQL_SUBSCRIPTION = 'graphql_subscription',
  SOAP = 'soap',
  ASYNCAPI = 'asyncapi',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  JWT = 'jwt',
  OAUTH2 = 'oauth2',
  OIDC = 'oidc',
  MUTUAL_TLS = 'mutual_tls',
  HMAC = 'hmac',
  BASIC = 'basic',
  CUSTOM = 'custom',
}

export enum RateLimitStrategy {
  FIXED_WINDOW = 'fixed_window',
  SLIDING_WINDOW = 'sliding_window',
  SLIDING_WINDOW_LOG = 'sliding_window_log',
  TOKEN_BUCKET = 'token_bucket',
  LEAKY_BUCKET = 'leaky_bucket',
  ADAPTIVE = 'adaptive',
}

export enum TransformationType {
  REQUEST = 'request',
  RESPONSE = 'response',
  BOTH = 'both',
}

@Entity('developer_api_gateways')
@Index(['organization_id', 'status'])
@Index(['gateway_code', 'organization_id'], { unique: true })
export class APIGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  project_id: string;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ name: 'gateway_code', length: 50 })
  gateway_code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: APIGatewayType,
    default: APIGatewayType.KONG,
  })
  gateway_type: APIGatewayType;

  @Column({
    type: 'enum',
    enum: APIGatewayStatus,
    default: APIGatewayStatus.PROVISIONING,
  })
  status: APIGatewayStatus;

  @Column({ type: 'jsonb', nullable: true })
  connection_config: {
    host: string;
    port: number;
    admin_port?: number;
    tls_enabled: boolean;
    ca_cert?: string;
    client_cert?: string;
    client_key?: string;
    control_plane_url?: string;
    data_plane_url?: string;
    cluster_name?: string;
    region?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    worker_processes: number;
    proxy_cache: boolean;
    proxy_cache_ttl: number;
    ssl_termination: boolean;
    http2_enabled: boolean;
    grpc_enabled: boolean;
    websocket_enabled: boolean;
    max_request_size: number;
    request_timeout_ms: number;
    upstream_timeout_ms: number;
    keepalive_timeout: number;
    dns_resolver: string;
    trusted_ips: string[];
    cors_config: {
      enabled: boolean;
      allow_origins: string[];
      allow_methods: string[];
      allow_headers: string[];
      expose_headers: string[];
      max_age: number;
      credentials: boolean;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  plugins: Array<{
    id: string;
    name: string;
    version: string;
    config: Record<string, any>;
    enabled: boolean;
    priority: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  global_plugins: Array<{
    name: string;
    config: Record<string, any>;
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    requests_per_second: number;
    latency_p50_ms: number;
    latency_p95_ms: number;
    latency_p99_ms: number;
    error_rate: number;
    bandwidth_mbps: number;
    active_connections: number;
    cpu_usage: number;
    memory_usage: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  health_checks: Array<{
    endpoint: string;
    interval_seconds: number;
    timeout_seconds: number;
    healthy_threshold: number;
    unhealthy_threshold: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;

  @OneToMany(() => APIRoute, route => route.gateway)
  routes: APIRoute[];

  @OneToMany(() => APIConsumer, consumer => consumer.gateway)
  consumers: APIConsumer[];
}

export enum RouteMatchType {
  PATH = 'path',
  HEADER = 'header',
  QUERY = 'query',
  METHOD = 'method',
  HOST = 'host',
  SNI = 'sni',
  COMBINED = 'combined',
}

export enum LoadBalancingAlgorithm {
  ROUND_ROBIN = 'round_robin',
  LEAST_CONNECTIONS = 'least_connections',
  IP_HASH = 'ip_hash',
  LEAST_TIME = 'least_time',
  RANDOM = 'random',
  CONSISTENT_HASH = 'consistent_hash',
}

@Entity('api_routes')
@Index(['gateway_id', 'is_active'])
@Index(['route_code', 'organization_id'], { unique: true })
@Index(['paths'])
export class APIRoute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'gateway_id', type: 'uuid' })
  gateway_id: string;

  @ManyToOne(() => APIGateway, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: APIGateway;

  @Column({ name: 'route_code', length: 100 })
  route_code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  match_conditions: {
    type: RouteMatchType;
    conditions: Array<{
      field: string;
      operator: 'exact' | 'prefix' | 'regex' | 'contains' | 'exists';
      value: string;
      case_sensitive: boolean;
    }>;
  };

  @Column({ name: 'paths', type: 'text', array: true, default: [] })
  paths: string[];

  @Column({ name: 'methods', type: 'text', array: true, default: [] })
  methods: string[];

  @Column({ name: 'hosts', type: 'text', array: true, default: [] })
  hosts: string[];

  @Column({ name: 'snis', type: 'text', array: true, default: [] })
  snis: string[];

  @Column({ name: 'strip_path', type: 'boolean', default: true })
  strip_path: boolean;

  @Column({ name: 'preserve_host', type: 'boolean', default: false })
  preserve_host: boolean;

  @Column({ type: 'jsonb', nullable: true })
  upstream: {
    type: 'service' | 'upstream' | 'static';
    targets: Array<{
      target: string;
      weight: number;
      max_fails: number;
      fail_timeout: number;
      backup: boolean;
    }>;
    algorithm: LoadBalancingAlgorithm;
    health_checks: {
      active: {
        enabled: boolean;
        healthy_threshold: number;
        unhealthy_threshold: number;
        interval: number;
        path: string;
        timeout: number;
        concurrency: number;
      };
      passive: {
        enabled: boolean;
        healthy: {
          successes: number;
          http_statuses: number[];
        };
        unhealthy: {
          tcp_failures: number;
          timeouts: number;
          http_failures: number;
          http_statuses: number[];
        };
      };
    };
    tls: {
      enabled: boolean;
      verify: boolean;
      ca_cert?: string;
      client_cert?: string;
      client_key?: string;
      sni?: string;
    };
    keepalive: {
      enabled: boolean;
      idle_timeout: number;
      requests: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  plugins: Array<{
    name: string;
    config: Record<string, any>;
    enabled: boolean;
    priority: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  transformations: Array<{
    id: string;
    type: TransformationType;
    phase: 'access' | 'header_filter' | 'body_filter' | 'log';
    config: {
      add?: Record<string, string>;
      remove?: string[];
      rename?: Record<string, string>;
      replace?: Record<string, string>;
      template?: string;
    };
  }>;

  @Column({ type: 'jsonb', nullable: true })
  rate_limiting: {
    enabled: boolean;
    strategy: RateLimitStrategy;
    limit: number;
    window_seconds: number;
    key_type: 'consumer' | 'credential' | 'ip' | 'header' | 'path' | 'custom';
    key_header?: string;
    policy: 'local' | 'redis' | 'cluster';
    redis_config?: {
      host: string;
      port: number;
      password?: string;
      db: number;
      timeout: number;
    };
    hide_client_headers: boolean;
    draft_polli_ratelimit_headers: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  authentication: {
    enabled: boolean;
    type: AuthType;
    config: Record<string, any>;
    anonymous_access: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  cors: {
    enabled: boolean;
    allow_origins: string[];
    allow_methods: string[];
    allow_headers: string[];
    expose_headers: string[];
    max_age: number;
    credentials: boolean;
    preflight_continue: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  circuit_breaker: {
    enabled: boolean;
    failure_threshold: number;
    success_threshold: number;
    timeout_seconds: number;
    half_open_requests: number;
    excluded_status_codes: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  retry: {
    enabled: boolean;
    attempts: number;
    backoff_seconds: number;
    per_try_timeout_seconds: number;
    retry_on: string[];
    excluded_status_codes: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  timeout: {
    connect_seconds: number;
    send_seconds: number;
    read_seconds: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  buffering: {
    enabled: boolean;
    proxy_buffer_size: number;
    proxy_buffers_number: number;
    proxy_busy_buffers_size: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  compression: {
    enabled: boolean;
    types: string[];
    level: number;
    min_length: number;
  };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @Column({ name: 'priority', type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export enum ConsumerStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BLOCKED = 'blocked',
  PENDING_VERIFICATION = 'pending_verification',
  SUSPENDED = 'suspended',
}

@Entity('api_consumers')
@Index(['organization_id', 'status'])
@Index(['consumer_code', 'organization_id'], { unique: true })
@Index(['custom_id', 'organization_id'], { unique: true })
@Unique(['username', 'organization_id'])
export class APIConsumer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'gateway_id', type: 'uuid', nullable: true })
  gateway_id: string;

  @ManyToOne(() => APIGateway, { nullable: true })
  @JoinColumn({ name: 'gateway_id' })
  gateway: APIGateway;

  @Column({ name: 'consumer_code', length: 100 })
  consumer_code: string;

  @Column({ length: 255 })
  username: string;

  @Column({ name: 'custom_id', length: 255, nullable: true })
  custom_id: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ConsumerStatus,
    default: ConsumerStatus.ACTIVE,
  })
  status: ConsumerStatus;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Array<{
    type: 'api_key' | 'jwt' | 'oauth2' | 'basic' | 'hmac' | 'mtls';
    value: string;
    tags: string[];
    created_at: Date;
    expires_at?: Date;
    revoked_at?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  acls: Array<{
    group: string;
    permission: 'allow' | 'deny';
    resources: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  plugins: Array<{
    name: string;
    config: Record<string, any>;
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  rate_limiting: {
    tier: 'free' | 'basic' | 'premium' | 'enterprise' | 'custom';
    custom_limits?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  quotas: Array<{
    id: string;
    name: string;
    limit: number;
    window: 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year';
    window_start: Date;
    window_end: Date;
    current_usage: number;
    status: 'active' | 'exceeded' | 'expired';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export enum APIProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  PRIVATE = 'private',
}

export enum APIProductVisibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
  INTERNAL = 'internal',
  PARTNER = 'partner',
}

@Entity('developer_platform_api_products')
@Index(['organization_id', 'status'])
@Index(['product_code', 'organization_id'], { unique: true })
export class APIProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'product_code', length: 100 })
  product_code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({
    type: 'enum',
    enum: APIProductStatus,
    default: APIProductStatus.DRAFT,
  })
  status: APIProductStatus;

  @Column({
    type: 'enum',
    enum: APIProductVisibility,
    default: APIProductVisibility.PRIVATE,
  })
  visibility: APIProductVisibility;

  @Column({ type: 'jsonb', nullable: true })
  categories: string[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  apis: Array<{
    route_id: string;
    gateway_id: string;
    path: string;
    methods: string[];
    version: string;
    required: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  plans: Array<{
    id: string;
    name: string;
    description: string;
    pricing_model: 'free' | 'freemium' | 'pay_per_use' | 'subscription' | 'revenue_share';
    price: number;
    currency: string;
    billing_period: 'monthly' | 'quarterly' | 'yearly' | 'custom';
    rate_limits: {
      requests_per_second: number;
      requests_per_minute: number;
      requests_per_hour: number;
      requests_per_day: number;
      requests_per_month: number;
      burst_allowance: number;
    };
    quotas: {
      requests_per_month: number;
      bandwidth_gb_per_month: number;
      compute_units_per_month: number;
    };
    features: string[];
    trial_days: number;
    setup_fee: number;
    overage_charges: Record<string, number>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    markdown: string;
    openapi_spec: Record<string, any>;
    postman_collection: Record<string, any>;
    tutorials: Array<{
      title: string;
      content: string;
      order: number;
    }>;
    faqs: Array<{
      question: string;
      answer: string;
    }>;
    changelog: Array<{
      version: string;
      date: Date;
      changes: string[];
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  legal: {
    terms_of_service_url: string;
    privacy_policy_url: string;
    sla_url: string;
    data_processing_addendum: boolean;
    export_control: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  support: {
    email: string;
    slack_channel: string;
    response_time_sla_hours: number;
    support_tiers: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  analytics: {
    total_subscriptions: number;
    active_subscriptions: number;
    total_revenue: number;
    avg_monthly_revenue: number;
    churn_rate: number;
    nps_score: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ name: 'deprecated_at', type: 'timestamp', nullable: true })
  deprecated_at: Date;

  @Column({ name: 'retired_at', type: 'timestamp', nullable: true })
  retired_at: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export enum SubscriptionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  TRIALING = 'trialing',
  PAUSED = 'paused',
  BLOCKED = 'blocked',
}

@Entity('developer_platform_api_subscriptions')
@Index(['organization_id', 'status'])
@Index(['consumer_id', 'product_id'], { unique: true })
@Index(['product_id', 'status'])
export class APISubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'consumer_id', type: 'uuid' })
  consumer_id: string;

  @ManyToOne(() => APIConsumer, { nullable: true })
  @JoinColumn({ name: 'consumer_id' })
  consumer: APIConsumer;

  @Column({ name: 'product_id', type: 'uuid' })
  product_id: string;

  @ManyToOne(() => APIProduct, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: APIProduct;

  @Column({ name: 'plan_id', length: 100 })
  plan_id: string;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.PENDING,
  })
  status: SubscriptionStatus;

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    model: 'free' | 'freemium' | 'pay_per_use' | 'subscription' | 'revenue_share';
    price: number;
    currency: string;
    billing_period: 'monthly' | 'quarterly' | 'yearly' | 'custom';
    trial_ends_at?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  rate_limits: {
    requests_per_second: number;
    requests_per_minute: number;
    requests_per_hour: number;
    requests_per_day: number;
    requests_per_month: number;
    burst_allowance: number;
    current_usage: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  quotas: {
    requests_per_month: number;
    bandwidth_gb_per_month: number;
    compute_units_per_month: number;
    current_usage: Record<string, number>;
  };

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ name: 'trial_ends_at', type: 'timestamp', nullable: true })
  trial_ends_at: Date;

  @Column({ name: 'current_period_start', type: 'timestamp', nullable: true })
  current_period_start: Date;

  @Column({ name: 'current_period_end', type: 'timestamp', nullable: true })
  current_period_end: Date;

  @Column({ name: 'cancelled_at', type: 'timestamp', nullable: true })
  cancelled_at: Date;

  @Column({ name: 'cancel_at_period_end', type: 'boolean', default: false })
  cancel_at_period_end: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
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
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  RUST = 'rust',
  DART = 'dart',
  CPP = 'cpp',
}

export enum SDKStatus {
  GENERATING = 'generating',
  READY = 'ready',
  FAILED = 'failed',
  OUTDATED = 'outdated',
}

@Entity('api_sdks')
@Index(['organization_id', 'product_id', 'language'])
@Index(['product_id', 'language', 'version'], { unique: true })
export class APISDK {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'product_id', type: 'uuid' })
  product_id: string;

  @ManyToOne(() => APIProduct, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: APIProduct;

  @Column({
    type: 'enum',
    enum: SDKLanguage,
  })
  language: SDKLanguage;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'enum',
    enum: SDKStatus,
    default: SDKStatus.GENERATING,
  })
  status: SDKStatus;

  @Column({ type: 'jsonb', nullable: true })
  generation_config: {
    package_name: string;
    package_version: string;
    author: string;
    license: string;
    repository_url: string;
    documentation_url: string;
    include_tests: boolean;
    include_examples: boolean;
    http_client: 'fetch' | 'axios' | 'requests' | 'httpx' | 'okhttp' | 'retrofit' | 'net_http' | 'urllib' | 'custom';
    async_support: boolean;
    typescript_types: boolean;
    python_type_hints: boolean;
    go_modules: boolean;
    java_package: string;
    csharp_namespace: string;
    custom_templates: Record<string, string>;
  };

  @Column({ type: 'text', nullable: true })
  source_code: string;

  @Column({ type: 'jsonb', nullable: true })
  build_artifacts: {
    npm_package_url?: string;
    pypi_package_url?: string;
    maven_package_url?: string;
    nuget_package_url?: string;
    github_release_url?: string;
    docker_image?: string;
    checksums: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  validation_results: {
    tests_passed: boolean;
    lint_passed: boolean;
    compile_passed: boolean;
    test_coverage: number;
    errors: string[];
    warnings: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  download_stats: {
    total_downloads: number;
    downloads_this_month: number;
    unique_users: number;
    last_downloaded_at: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'generated_by', type: 'uuid', nullable: true })
  generated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'generated_by' })
  generator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export enum WebhookEventType {
  API_REQUEST = 'api_request',
  API_RESPONSE = 'api_response',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  QUOTA_EXCEEDED = 'quota_exceeded',
  AUTHENTICATION_FAILED = 'authentication_failed',
  CONSUMER_CREATED = 'consumer_created',
  CONSUMER_UPDATED = 'consumer_updated',
  CONSUMER_DELETED = 'consumer_deleted',
  SUBSCRIPTION_CREATED = 'subscription_created',
  SUBSCRIPTION_UPDATED = 'subscription_updated',
  SUBSCRIPTION_CANCELLED = 'subscription_cancelled',
  PLAN_CHANGED = 'plan_changed',
  PAYMENT_FAILED = 'payment_failed',
  PAYMENT_SUCCEEDED = 'payment_succeeded',
  INVOICE_GENERATED = 'invoice_generated',
  SDK_GENERATED = 'sdk_generated',
  DEPLOYMENT_STARTED = 'deployment_started',
  DEPLOYMENT_COMPLETED = 'deployment_completed',
  DEPLOYMENT_FAILED = 'deployment_failed',
  ALERT_TRIGGERED = 'alert_triggered',
  ANOMALY_DETECTED = 'anomaly_detected',
}

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILING = 'failing',
  DISABLED = 'disabled',
}

@Entity('api_webhooks')
@Index(['organization_id', 'status'])
@Index(['consumer_id', 'event_types'])
export class APIWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'consumer_id', type: 'uuid', nullable: true })
  consumer_id: string;

  @ManyToOne(() => APIConsumer, { nullable: true })
  @JoinColumn({ name: 'consumer_id' })
  consumer: APIConsumer;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'target_url', length: 500 })
  target_url: string;

  @Column({ name: 'event_types', type: 'text', array: true, default: [] })
  event_types: WebhookEventType[];

  @Column({
    type: 'enum',
    enum: WebhookStatus,
    default: WebhookStatus.ACTIVE,
  })
  status: WebhookStatus;

  @Column({ type: 'jsonb', nullable: true })
  secret: string;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  retry_policy: {
    max_attempts: number;
    initial_delay_seconds: number;
    max_delay_seconds: number;
    multiplier: number;
    retry_on_status_codes: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  filter: {
    conditions: Array<{
      field: string;
      operator: 'eq' | 'neq' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in';
      value: any;
    }>;
    logic: 'and' | 'or';
  };

  @Column({ type: 'jsonb', nullable: true })
  transformation: {
    template: string;
    content_type: 'json' | 'form' | 'xml' | 'text';
  };

  @Column({ name: 'timeout_seconds', type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    total_deliveries: number;
    successful_deliveries: number;
    failed_deliveries: number;
    avg_latency_ms: number;
    last_delivery_at: Date;
    last_success_at: Date;
    last_failure_at: Date;
    consecutive_failures: number;
  };

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deleted_at: Date;
}

export enum WebhookDeliveryStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  RETRYING = 'retrying',
  DEAD_LETTER = 'dead_letter',
}

@Entity('api_webhook_deliveries')
@Index(['webhook_id', 'status'])
@Index(['event_type', 'created_at'])
export class APIWebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'webhook_id', type: 'uuid' })
  webhook_id: string;

  @ManyToOne(() => APIWebhook, { nullable: true })
  @JoinColumn({ name: 'webhook_id' })
  webhook: APIWebhook;

  @Column({ name: 'event_type', length: 100 })
  event_type: WebhookEventType;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  request_headers: Record<string, string>;

  @Column({ name: 'response_status', type: 'int', nullable: true })
  response_status: number;

  @Column({ type: 'jsonb', nullable: true })
  response_headers: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  response_body: string;

  @Column({
    type: 'enum',
    enum: WebhookDeliveryStatus,
    default: WebhookDeliveryStatus.PENDING,
  })
  status: WebhookDeliveryStatus;

  @Column({ name: 'attempt', type: 'int', default: 1 })
  attempt: number;

  @Column({ name: 'next_retry_at', type: 'timestamp', nullable: true })
  next_retry_at: Date;

  @Column({ name: 'delivered_at', type: 'timestamp', nullable: true })
  delivered_at: Date;

  @Column({ name: 'latency_ms', type: 'int', nullable: true })
  latency_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
