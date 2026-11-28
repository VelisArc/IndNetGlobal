import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ApiDefinition } from './api-definition.entity';
import { ApiEndpoint } from './api-endpoint.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum RateLimitScope {
  GLOBAL = 'global',
  PER_KEY = 'per_key',
  PER_IP = 'per_ip',
  PER_USER = 'per_user',
  PER_ENDPOINT = 'per_endpoint',
  CUSTOM = 'custom',
}

export enum RateLimitAlgorithm {
  FIXED_WINDOW = 'fixed_window',
  SLIDING_WINDOW = 'sliding_window',
  TOKEN_BUCKET = 'token_bucket',
  LEAKY_BUCKET = 'leaky_bucket',
}

@Entity('api_rate_limits')
@Index(['organization_id', 'scope'])
@Index(['api_definition_id', 'scope'])
@Index(['endpoint_id', 'scope'])
export class ApiRateLimit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'api_definition_id', nullable: true })
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  api_definition: ApiDefinition;

  @Column({ name: 'endpoint_id', nullable: true })
  endpoint_id: string;

  @ManyToOne(() => ApiEndpoint, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'endpoint_id' })
  endpoint: ApiEndpoint;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RateLimitScope, default: RateLimitScope.PER_KEY })
  scope: RateLimitScope;

  @Column({ name: 'custom_key', length: 255, nullable: true })
  custom_key: string;

  @Column({ type: 'enum', enum: RateLimitAlgorithm, default: RateLimitAlgorithm.SLIDING_WINDOW })
  algorithm: RateLimitAlgorithm;

  @Column({ name: 'max_requests' })
  max_requests: number;

  @Column({ name: 'window_ms' })
  window_ms: number;

  @Column({ name: 'block_duration_ms', default: 0 })
  block_duration_ms: number;

  @Column({ name: 'whitelist', type: 'simple-array', nullable: true })
  whitelist: string[];

  @Column({ name: 'blacklist', type: 'simple-array', nullable: true })
  blacklist: string[];

  @Column({ name: 'response_headers', default: true })
  response_headers: boolean;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'error_status_code', default: 429 })
  error_status_code: number;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}