import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ApiGatewayStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
}

@Entity('api_gateways')
@Index(['organization_id'])
export class ApiGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  domain_name: string;

  @Column({ type: 'enum', enum: ApiGatewayStatus })
  status: ApiGatewayStatus;

  @Column({ type: 'jsonb' })
  routes: Array<{
    path: string;
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';
    target: string;
    strip_prefix?: string;
    rewrite?: (params: Record<string, string>) => Record<string, string>;
    headers?: Record<string, string>;
    timeout_seconds: number;
    retries: number;
    circuit_breaker?: {
      enabled: boolean;
      failure_threshold: number;
      reset_timeout_seconds: number;
    };
    rate_limit?: {
      requests_per_minute: number;
      requests_per_hour: number;
      requests_per_day: number;
    };
    cors?: {
      allowed_origins: string[];
      allowed_methods: string[];
      allowed_headers: string[];
      exposed_headers: string[];
      max_age_seconds: number;
    };
    authentication?: {
      required: boolean;
      providers: string[];
    };
    caching?: {
      enabled: boolean;
      ttl_seconds: number;
      vary_by?: string[];
    };
  }>;

  @Column({ type: 'jsonb' })
  upstreams: Array<{
    name: string;
    targets: Array<{
      host: string;
      port: number;
      weight: number;
      healthy: boolean;
      last_check: Date;
    }>;
    load_balancing: 'round_robin' | 'least_conn' | 'ip_hash';
    health_check?: {
      enabled: boolean;
      interval_seconds: number;
      timeout_seconds: number;
      healthy_threshold: number;
      unhealthy_threshold: number;
      path: string;
    };
  }>;

  @Column({ type: 'jsonb' })
  caching: {
    enabled: boolean;
    default_ttl_seconds: number;
    max_ttl_seconds: number;
    backends: Array<{
      type: 'memory' | 'redis' | 'memcached';
      connection_string?: string;
      namespace: string;
    }>;
  };

  @Column({ type: 'jsonb' })
  security: {
    tls: {
      enabled: boolean;
      min_version: 'TLSv1.2' | 'TLSv1.3';
      certificates: Array<{
        domain: string;
        certificate_path: string;
        key_path: string;
      }>;
    };
    waf: {
      enabled: boolean;
      rules: Array<{
        id: string;
        action: 'allow' | 'block' | 'challenge';
        conditions: any[];
      }>;
    };
    ddos_protection: {
      enabled: boolean;
      rate_limiting: {
        queries_per_second: number;
        burst_size: number;
      };
    };
  };

  @Column({ type: 'jsonb' })
  monitoring: {
    metrics: {
      enabled: boolean;
      endpoints: string[];
      granularity: string;
    };
    logging: {
      level: 'debug' | 'info' | 'warn' | 'error';
      format: 'json' | 'text';
      retention_days: number;
    };
    tracing: {
      enabled: boolean;
      sampling_rate: number;
      exporters: string[];
    };
  };

  @Column({ type: 'jsonb' })
  analytics: {
    enabled: boolean;
    dashboards: Array<{
      name: string;
      widgets: string[];
    }>;
    alerts: Array<{
      condition: string;
      recipients: string[];
      frequency: string;
    }>;
  };

  @Column({ type: 'timestamp', nullable: true })
  deployed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_deployed: Date;

  @Column({ type: 'text', nullable: true })
  deployment_error: string;

  @Column({ default: 0 })
  deployment_version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}