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
import { Tenant } from './tenant.entity';

export enum TenantFeatureType {
  MODULE = 'module',
  INTEGRATION = 'integration',
  API = 'api',
  UI_COMPONENT = 'ui_component',
  PERMISSION = 'permission',
  LIMIT = 'limit',
  CUSTOM = 'custom',
}

export enum TenantFeatureStatus {
  ENABLED = 'enabled',
  DISABLED = 'disabled',
  TRIAL = 'trial',
  DEPRECATED = 'deprecated',
}

@Entity('tenant_features')
@Index(['tenant_id', 'feature_key'], { unique: true })
@Index(['tenant_id', 'status'])
@Index(['feature_key'])
export class TenantFeature {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ length: 100 })
  feature_key: string; // e.g., 'advanced_analytics', 'api_access', 'sso', 'custom_branding'

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TenantFeatureType,
    default: TenantFeatureType.MODULE,
  })
  type: TenantFeatureType;

  @Column({
    type: 'enum',
    enum: TenantFeatureStatus,
    default: TenantFeatureStatus.DISABLED,
  })
  status: TenantFeatureStatus;

  @Column('simple-json', { nullable: true })
  config: Record<string, any>; // Feature-specific configuration

  @Column('simple-json', { nullable: true })
  limits: Record<string, any>; // Feature-specific limits

  @Column({ nullable: true })
  enabled_at: Date;

  @Column({ nullable: true })
  enabled_by: string;

  @Column({ nullable: true })
  expires_at: Date; // For trial features

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ nullable: true })
  last_used_at: Date;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}