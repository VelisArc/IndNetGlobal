import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SchemaStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ERROR = 'error',
}

@Entity('federated_schemas')
@Index(['organization_id'])
@Index(['status', 'version'])
export class FederatedSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column()
  name: string;

  @Column()
  version: string;

  @Column({ type: 'enum', enum: SchemaStatus })
  status: SchemaStatus;

  @Column({ type: 'jsonb' })
  definition: {
    type_definitions: any[];
    resolvers: Array<{
      name: string;
      type: 'query' | 'mutation' | 'subscription';
      resolver_path: string;
      authentication_required: boolean;
      authorization_policy?: string;
      rate_limit?: {
        requests_per_minute: number;
        burst_size?: number;
      };
      caching?: {
        ttl_seconds: number;
        cache_key?: string;
      };
    }>;
    type_extensions: Array<{
      type: string;
      fields: string[];
    }>;
  };

  @Column({ type: 'jsonb' })
  federation_config: {
    node_modules: Array<{
      name: string;
      url: string;
      schema: string;
      introspection_enabled: boolean;
      health_check_interval: number;
    }>;
    composition_rules: Array<{
      when: string;
      apply_to: string[];
      transform?: any;
    }>;
    override_defaults: Record<string, any>;
  };

  @Column({ type: 'jsonb' })
  stitching_config: {
    endpoints: Array<{
      source: string;
      target: string;
      pattern: string;
      transform?: any;
      authentication?: {
        type: 'api_key' | 'oauth' | 'jwt' | 'bearer';
        credentials: any;
      };
    }>;
    cache_strategy: 'aggressive' | 'balanced' | 'conservative';
  };

  @Column({ type: 'jsonb', nullable: true })
  deprecation_info?: {
    deprecated_at: Date;
    sunset_date: Date;
    migration_guide: string;
    replacement_schema: string;
  };

  @Column({ type: 'jsonb' })
  performance_tuning: {
    query_complexity_limit: number;
    depth_limit: number;
    max_response_size_kb: number;
    timeout_seconds: number;
    batching_enabled: boolean;
    dataloader_enabled: boolean;
  };

  @Column({ type: 'jsonb' })
  monitoring: {
    metrics_enabled: boolean;
    tracing_enabled: boolean;
    alert_thresholds: {
      avg_response_time_ms: number;
      error_rate_percent: number;
      throughput_threshold: number;
    };
    retention_days: number;
  };

  @Column({ default: 0 })
  last_composition_attempt: number;

  @Column({ nullable: true })
  last_success_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ default: false })
  schema_validated: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}