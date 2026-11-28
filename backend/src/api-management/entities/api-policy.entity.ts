import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ApiGateway } from './api-gateway.entity';

export enum ApiPolicyType {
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
  CIRCUIT_BREAKER = 'circuit_breaker',
  RETRY = 'retry',
  TIMEOUT = 'timeout',
  LOAD_BALANCING = 'load_balancing',
  CUSTOM = 'custom',
}

export enum ApiPolicyPhase {
  REQUEST = 'request',
  RESPONSE = 'response',
  ERROR = 'error',
  PRE_ROUTING = 'pre_routing',
  POST_ROUTING = 'post_routing',
}

export enum ApiPolicyScope {
  GLOBAL = 'global',
  GATEWAY = 'gateway',
  PRODUCT = 'product',
  SUBSCRIPTION = 'subscription',
  ENDPOINT = 'endpoint',
  CUSTOM = 'custom',
}

@Entity('api_policies')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['organization_id', 'enabled'])
@Index(['gateway_id', 'priority'])
export class ApiPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  gateway_id: string;

  @ManyToOne(() => ApiGateway, { nullable: true })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 255, nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ApiPolicyType,
  })
  type: ApiPolicyType;

  @Column({
    type: 'enum',
    enum: ApiPolicyPhase,
    default: ApiPolicyPhase.REQUEST,
  })
  phase: ApiPolicyPhase;

  @Column({
    type: 'enum',
    enum: ApiPolicyScope,
    default: ApiPolicyScope.GLOBAL,
  })
  scope: ApiPolicyScope;

  @Column({ type: 'int', default: 0 })
  priority: number; // Lower = higher priority

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column('simple-json', { nullable: true })
  condition: {
    expression: string; // CEL expression
    variables?: Record<string, any>;
  };

  @Column('simple-json')
  config: Record<string, any>; // Policy-specific configuration

  @Column('simple-json', { nullable: true })
  match: {
    paths?: string[];
    path_prefixes?: string[];
    path_patterns?: string[];
    methods?: string[];
    headers?: Record<string, string>;
    query_params?: Record<string, string>;
    hosts?: string[];
    ips?: string[];
    user_agents?: string[];
    countries?: string[];
    custom?: Record<string, any>;
  };

  @Column('simple-json', { nullable: true })
  exclude: {
    paths?: string[];
    ips?: string[];
    user_agents?: string[];
  };

  @Column('simple-json', { nullable: true })
  actions: Array<{
    type: 'allow' | 'deny' | 'rate_limit' | 'quota_check' | 'transform' | 'redirect' | 'custom_response' | 'log' | 'header' | 'cache';
    config: Record<string, any>;
    on_match?: boolean; // true = on match, false = on no match
  }>;

  @Column('simple-json', { nullable: true })
  error_handling: {
    on_error: 'fail_open' | 'fail_closed' | 'continue';
    fallback_response?: {
      status_code: number;
      body: string;
      headers: Record<string, string>;
    };
    retry: {
      enabled: boolean;
      max_attempts: number;
      backoff_ms: number;
    };
  };

  @Column({ nullable: true })
  created_by: string;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}