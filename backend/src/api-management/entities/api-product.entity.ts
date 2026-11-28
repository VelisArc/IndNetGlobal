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
import { ApiSubscription } from './api-subscription.entity';
import { ApiKey } from './api-key.entity';
import { ApiDocumentation } from './api-documentation.entity';
import { ApiAnalytics } from './api-analytics.entity';

export enum ApiProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  PRIVATE = 'private',
}

export enum ApiProductVisibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
  PARTNER = 'partner',
  INTERNAL = 'internal',
}

export enum ApiProductType {
  REST = 'rest',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  WEBSOCKET = 'websocket',
  GRAPHQL_FEDERATION = 'graphql_federation',
  ASYNCAPI = 'asyncapi',
  CUSTOM = 'custom',
}

@Entity('api_products')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'visibility'])
@Index(['slug'], { unique: true })
export class ApiProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 100, unique: true })
  slug: string; // URL-friendly identifier

  @Column({ length: 255, nullable: true })
  display_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({
    type: 'enum',
    enum: ApiProductType,
    default: ApiProductType.REST,
  })
  type: ApiProductType;

  @Column({
    type: 'enum',
    enum: ApiProductStatus,
    default: ApiProductStatus.DRAFT,
  })
  status: ApiProductStatus;

  @Column({
    type: 'enum',
    enum: ApiProductVisibility,
    default: ApiProductVisibility.PRIVATE,
  })
  visibility: ApiProductVisibility;

  @Column({ length: 20, default: 'v1' })
  version: string;

  @Column({ length: 50, nullable: true })
  previous_version: string;

  @Column({ nullable: true })
  deprecated_at: Date;

  @Column({ type: 'text', nullable: true })
  deprecation_message: string;

  @Column({ length: 255, nullable: true })
  base_url: string; // Base URL for the API

  @Column('simple-json', { nullable: true })
  servers: Array<{
    url: string;
    description: string;
    variables?: Record<string, { default: string; enum?: string[]; description?: string }>;
  }>;

  @Column('simple-json', { nullable: true })
  security_schemes: Array<{
    type: 'apiKey' | 'http' | 'oauth2' | 'openIdConnect' | 'mutualTLS';
    name: string;
    in?: 'header' | 'query' | 'cookie';
    scheme?: string;
    bearerFormat?: string;
    flows?: Record<string, any>;
    openIdConnectUrl?: string;
  }>;

  @Column('simple-json', { nullable: true })
  tags: Array<{
    name: string;
    description: string;
    external_docs?: { url: string; description: string };
  }>;

  @Column('simple-json', { nullable: true })
  contact: {
    name?: string;
    url?: string;
    email?: string;
  };

  @Column('simple-json', { nullable: true })
  license: {
    name: string;
    url?: string;
  };

  @Column('simple-json', { nullable: true })
  terms_of_service: string;

  @Column('simple-json', { nullable: true })
  pricing: {
    model: 'free' | 'freemium' | 'subscription' | 'usage_based' | 'tiered' | 'custom';
    currency: string;
    plans: Array<{
      id: string;
      name: string;
      description: string;
      price: number;
      billing_period: 'monthly' | 'annually' | 'per_request';
      included_requests: number;
      overage_rate: number;
      rate_limit: number;
      features: string[];
      quota_limits: Record<string, number>;
    }>;
  };

  @Column('simple-json', { nullable: true })
  rate_limits: {
    default: { requests: number; window_seconds: number };
    per_plan: Record<string, { requests: number; window_seconds: number }>;
    per_endpoint: Record<string, { requests: number; window_seconds: number }>;
    burst_allowance: number;
  };

  @Column('simple-json', { nullable: true })
  quotas: {
    daily?: number;
    monthly?: number;
    concurrent?: number;
    bandwidth_mbps?: number;
  };

  @Column('simple-json', { nullable: true })
  features: string[]; // Feature flags

  @Column('simple-json', { nullable: true })
  categories: string[];

  @Column({ nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column('simple-json', { nullable: true })
  team_member_ids: string[];

  @Column('simple-json', { nullable: true })
  lifecycle: {
    created_at: Date;
    published_at?: Date;
    deprecated_at?: Date;
    retired_at?: Date;
    last_updated_at: Date;
  };

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => ApiSubscription, (s) => s.api_product)
  subscriptions: ApiSubscription[];

  @OneToMany(() => ApiKey, (k) => k.api_product)
  api_keys: ApiKey[];

  @OneToMany(() => ApiDocumentation, (d) => d.api_product)
  documentation: ApiDocumentation[];

  @OneToMany(() => ApiAnalytics, (a) => a.api_product)
  analytics: ApiAnalytics[];

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  total_errors: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  uptime_percentage: number;

  @Column({ nullable: true })
  last_activity_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}