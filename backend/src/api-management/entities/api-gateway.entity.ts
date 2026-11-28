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
import { ApiPolicy } from './api-policy.entity';

export enum ApiGatewayStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEGRADED = 'degraded',
}

export enum ApiGatewayType {
  EDGE = 'edge', // External facing
  INTERNAL = 'internal', // Service mesh/internal
  PARTNER = 'partner', // Partner-specific
  HYBRID = 'hybrid', // Mixed
}

@Entity('api_gateways')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['host'], { unique: true })
export class ApiGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 255, nullable: true })
  description: string;

  @Column({ length: 255 })
  host: string; // e.g., 'api.example.com', 'internal-api.company.com'

  @Column({ length: 50, default: '443' })
  port: string;

  @Column({ default: true })
  tls_enabled: boolean;

  @Column('simple-json', { nullable: true })
  tls_config: {
    cert_source: 'managed' | 'custom' | 'acme';
    cert_arn?: string;
    custom_cert?: string;
    custom_key?: string;
    min_version: '1.0' | '1.1' | '1.2' | '1.3';
    cipher_suites?: string[];
  };

  @Column({
    type: 'enum',
    enum: ApiGatewayType,
    default: ApiGatewayType.EDGE,
  })
  type: ApiGatewayType;

  @Column({
    type: 'enum',
    enum: ApiGatewayStatus,
    default: ApiGatewayStatus.ACTIVE,
  })
  status: ApiGatewayStatus;

  @Column('simple-json', { nullable: true })
  cors_config: {
    enabled: boolean;
    allowed_origins: string[];
    allowed_methods: string[];
    allowed_headers: string[];
    exposed_headers: string[];
    allow_credentials: boolean;
    max_age: number;
  };

  @Column('simple-json', { nullable: true })
  rate_limiting: {
    enabled: boolean;
    default_limit: number;
    window_seconds: number;
    key_generator: 'ip' | 'api_key' | 'user_id' | 'custom';
    custom_header?: string;
    storage: 'memory' | 'redis' | 'database';
    redis_url?: string;
  };

  @Column('simple-json', { nullable: true })
  authentication: {
    required: boolean;
    methods: Array<'api_key' | 'jwt' | 'oauth2' | 'mutual_tls' | 'basic' | 'custom'>;
    jwt_config?: {
      issuer: string;
      audience: string;
      jwks_uri: string;
      claims_validation?: Record<string, any>;
    };
    oauth2_config?: {
      authorization_server: string;
      token_introspection_url: string;
      required_scopes: string[];
    };
    mutual_tls_config?: {
      ca_cert: string;
      verify_client: boolean;
    };
  };

  @Column('simple-json', { nullable: true })
  request_transformations: Array<{
    id: string;
    type: 'header_add' | 'header_remove' | 'header_rename' | 'query_add' | 'query_remove' | 'path_rewrite' | 'body_transform';
    condition?: string; // CEL expression
    config: Record<string, any>;
  }>;

  @Column('simple-json', { nullable: true })
  response_transformations: Array<{
    id: string;
    type: 'header_add' | 'header_remove' | 'header_rename' | 'body_transform' | 'status_code_override';
    condition?: string;
    config: Record<string, any>;
  }>;

  @Column('simple-json', { nullable: true })
  routing_rules: Array<{
    id: string;
    name: string;
    priority: number;
    match: {
      path?: string;
      path_prefix?: string;
      path_regex?: string;
      method?: string[];
      headers?: Record<string, string>;
      query_params?: Record<string, string>;
      host?: string;
    };
    action: {
      type: 'proxy' | 'redirect' | 'static_response' | 'service' | 'function';
      target: string; // Upstream service URL, service name, or function ARN
      timeout_ms: number;
      retries: number;
      retry_conditions: string[];
      load_balancer: 'round_robin' | 'least_connections' | 'ip_hash' | 'random';
      health_check?: {
        path: string;
        interval_seconds: number;
        timeout_seconds: number;
        healthy_threshold: number;
        unhealthy_threshold: number;
      };
    };
    plugins?: string[]; // Policy IDs to apply
  }>;

  @Column('simple-json', { nullable: true })
  plugins: Array<{
    id: string;
    name: string;
    version: string;
    config: Record<string, any>;
    enabled: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  observability: {
    logging: {
      enabled: boolean;
      level: 'debug' | 'info' | 'warn' | 'error';
      format: 'json' | 'text';
      output: 'stdout' | 'file' | 'syslog' | 'elasticsearch' | 'datadog' | 'custom';
      sampling_rate: number;
    };
    metrics: {
      enabled: boolean;
      interval_seconds: number;
      exporters: Array<'prometheus' | 'datadog' | 'cloudwatch' | 'custom'>;
    };
    tracing: {
      enabled: boolean;
      sampling_rate: number;
      exporter: 'jaeger' | 'zipkin' | 'otel' | 'custom';
      endpoint: string;
    };
    access_log: {
      enabled: boolean;
      format: 'common' | 'combined' | 'json' | 'custom';
      fields?: string[];
    };
  };

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => ApiPolicy, (p) => p.gateway)
  policies: ApiPolicy[];

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  total_errors: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  p99_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  uptime_percentage: number;

  @Column({ nullable: true })
  last_health_check: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}