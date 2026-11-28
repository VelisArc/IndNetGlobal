import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Region } from './region.entity';

export enum ConfigScope {
  GLOBAL = 'global',
  REGION = 'region',
  SERVICE = 'service',
  FEATURE = 'feature',
}

export enum ConfigType {
  FEATURE_FLAG = 'feature_flag',
  RATE_LIMIT = 'rate_limit',
  CACHE_TTL = 'cache_ttl',
  TIMEOUT = 'timeout',
  RETRY = 'retry',
  CIRCUIT_BREAKER = 'circuit_breaker',
  AUTH = 'auth',
  LOGGING = 'logging',
  MONITORING = 'monitoring',
  SECURITY = 'security',
  CUSTOM = 'custom',
}

@Entity('region_configurations')
@Index(['regionId', 'scope', 'key'], { unique: true })
@Index(['scope', 'key'])
@Index(['enabled'])
export class RegionConfiguration {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  regionId: string;

  @ManyToOne(() => Region, r => r.configurations)
  @JoinColumn({ name: 'regionId' })
  region: Region;

  @Column({ type: 'enum', enum: ConfigScope, default: ConfigScope.REGION })
  scope: ConfigScope;

  @Column({ type: 'enum', enum: ConfigType })
  type: ConfigType;

  @Column('varchar', { length: 255 })
  key: string;

  @Column('jsonb')
  value: any;

  @Column('text', { nullable: true })
  description: string;

  @Column('boolean', { default: true })
  enabled: boolean;

  @Column('boolean', { default: false })
  overridable: boolean;

  @Column('jsonb', { nullable: true })
  conditions: ConfigCondition[];

  @Column('jsonb', { nullable: true })
  rollout: RolloutConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('uuid', { nullable: true })
  createdBy: string;

  @Column('uuid', { nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ConfigCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'in' | 'not_in' | 'greater_than' | 'less_than' | 'regex' | 'exists';
  value: any;
  negate?: boolean;
}

export interface RolloutConfig {
  strategy: 'immediate' | 'canary' | 'blue_green' | 'progressive';
  percentage: number;
  steps: RolloutStep[];
  duration: string;
  autoPromote: boolean;
  rollbackOnError: boolean;
  errorThreshold: number;
}

export interface RolloutStep {
  percentage: number;
  duration: string;
  metrics?: RolloutMetric[];
  autoAdvance: boolean;
}

export interface RolloutMetric {
  name: string;
  threshold: number;
  operator: 'greater_than' | 'less_than' | 'equals';
  action: 'pause' | 'rollback' | 'continue';
}