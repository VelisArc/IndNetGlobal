import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Subscription } from '../../subscription/entities/subscription.entity';

export enum FeatureCategory {
  CORE = 'core',
  ANALYTICS = 'analytics',
  AI_ML = 'ai_ml',
  INTEGRATIONS = 'integrations',
  ADVANCED_WORKFLOW = 'advanced_workflow',
  BLOCKCHAIN = 'blockchain',
  COLLABORATION = 'collaboration',
  SECURITY = 'security',
  COMPLIANCE = 'compliance',
  FINOPS = 'finops',
  DEVELOPER_PLATFORM = 'developer_platform',
  MARKETPLACE = 'marketplace',
  SUPPLY_CHAIN = 'supply_chain',
  ESG = 'esg',
  CUSTOM = 'custom',
}

export enum FeatureAccessLevel {
  NONE = 'none',
  READ = 'read',
  WRITE = 'write',
  ADMIN = 'admin',
  FULL = 'full',
}

export enum MeteringType {
  NONE = 'none',
  PER_REQUEST = 'per_request',
  PER_SEAT = 'per_seat',
  PER_GB_STORAGE = 'per_gb_storage',
  PER_GB_BANDWIDTH = 'per_gb_bandwidth',
  PER_TRANSACTION = 'per_transaction',
  PER_API_CALL = 'per_api_call',
  PER_DOCUMENT = 'per_document',
  PER_AI_INFERENCE = 'per_ai_inference',
  CUSTOM = 'custom',
}

@Entity('feature_entitlements')
@Index(['organization_id', 'feature_key'], { unique: true })
@Unique(['organization_id', 'feature_key'])
export class FeatureEntitlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  feature_key: string;

  @Column({ length: 200, nullable: true })
  feature_name: string;

  @Column({
    type: 'enum',
    enum: FeatureCategory,
    default: FeatureCategory.CORE,
  })
  category: FeatureCategory;

  @Column({
    type: 'enum',
    enum: FeatureAccessLevel,
    default: FeatureAccessLevel.NONE,
  })
  access_level: FeatureAccessLevel;

  @Column({ type: 'boolean', default: false })
  is_enabled: boolean;

  @Column({ type: 'boolean', default: false })
  is_trial: boolean;

  @Column({ type: 'timestamp', nullable: true })
  trial_ends_at: Date;

  @Column({ type: 'boolean', default: false })
  is_custom: boolean;

  @Column({ type: 'jsonb', nullable: true })
  custom_limits: Record<string, any>;

  @Column({
    type: 'enum',
    enum: MeteringType,
    default: MeteringType.NONE,
  })
  metering_type: MeteringType;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  metering_rate: number;

  @Column({ type: 'bigint', default: 0 })
  metering_limit: number;

  @Column({ type: 'bigint', default: 0 })
  current_usage: number;

  @Column({ type: 'timestamp', nullable: true })
  usage_reset_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  granted_by: string;

  @Column({ type: 'uuid', nullable: true })
  subscription_id: string;

  @ManyToOne(() => Subscription, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subscription_id' })
  subscription: Subscription;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expires_at: Date;
}

export interface FeatureDefinition {
  key: string;
  name: string;
  description: string;
  category: FeatureCategory;
  default_access_level: FeatureAccessLevel;
  metering_type: MeteringType;
  default_metering_rate: number;
  default_metering_limit: number;
  dependencies: string[];
  conflicts: string[];
  tags: string[];
  is_beta: boolean;
  is_deprecated: boolean;
  replacement_key?: string;
  documentation_url?: string;
}