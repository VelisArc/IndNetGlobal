import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RateLimitScope {
  USER = 'user',
  IP = 'ip',
  ORGANIZATION = 'organization',
  GLOBAL = 'global',
  ENDPOINT = 'endpoint',
}

export interface RateLimitLimits {
  requests_per_minute: number;
  requests_per_hour?: number;
  requests_per_day?: number;
  window_type: 'fixed' | 'sliding' | 'exponential_backoff' | string;
  burst_capacity?: number;
}

@Entity('api_rate_limits')
@Index(['organization_id', 'service_name'])
@Index(['organization_id', 'endpoint_path', 'http_method'])
export class RateLimit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 120 })
  service_name: string;

  @Column({ length: 500, nullable: true })
  endpoint_path: string;

  @Column({ length: 10, nullable: true })
  http_method: string;

  @Column({ type: 'varchar', length: 30, default: RateLimitScope.ENDPOINT })
  scope: RateLimitScope;

  @Column({ type: 'simple-json', default: '{}' })
  limits: RateLimitLimits;

  @Column({ default: true })
  active: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
