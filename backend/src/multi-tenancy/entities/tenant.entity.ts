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
import { TenantFeature } from './tenant-feature.entity';
import { TenantDomain } from './tenant-domain.entity';
import { TenantUsage } from './tenant-usage.entity';
import { TenantInvitation } from './tenant-invitation.entity';

export enum TenantStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DEPROVISIONING = 'deprovisioning',
  DELETED = 'deleted',
  TRIAL = 'trial',
  EXPIRED = 'expired',
}

export enum TenantTier {
  FREE = 'free',
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom',
}

export enum TenantIsolationLevel {
  SHARED = 'shared', // Shared database, schema isolation
  SCHEMA = 'schema', // Separate schemas
  DATABASE = 'database', // Separate databases
  CLUSTER = 'cluster', // Separate clusters
}

@Entity('tenants')
@Index(['organization_id', 'subdomain'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'tier'])
@Index(['custom_domain'], { unique: true, where: '"custom_domain" IS NOT NULL' })
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string; // Parent organization that owns this tenant

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string; // Display name

  @Column({ length: 100 })
  subdomain: string; // Unique subdomain for shared hosting

  @Column({ length: 255, nullable: true })
  custom_domain: string; // Custom domain (optional)

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TenantStatus,
    default: TenantStatus.PROVISIONING,
  })
  status: TenantStatus;

  @Column({
    type: 'enum',
    enum: TenantTier,
    default: TenantTier.FREE,
  })
  tier: TenantTier;

  @Column({
    type: 'enum',
    enum: TenantIsolationLevel,
    default: TenantIsolationLevel.SHARED,
  })
  isolation_level: TenantIsolationLevel;

  @Column({ nullable: true })
  owner_user_id: string; // Primary admin user

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_user_id' })
  owner: User;

  @Column('simple-json', { nullable: true })
  branding: {
    logo_url?: string;
    favicon_url?: string;
    primary_color?: string;
    secondary_color?: string;
    font_family?: string;
    custom_css?: string;
    login_page_html?: string;
    email_header_html?: string;
    email_footer_html?: string;
  };

  @Column('simple-json', { nullable: true })
  settings: {
    timezone?: string;
    locale?: string;
    date_format?: string;
    currency?: string;
    maintenance_window?: {
      day_of_week: number;
      start_hour: number;
      duration_hours: number;
      timezone: string;
    };
    session_timeout_minutes?: number;
    max_login_attempts?: number;
    password_policy?: {
      min_length: number;
      require_uppercase: boolean;
      require_lowercase: boolean;
      require_numbers: boolean;
      require_symbols: boolean;
      expiry_days: number;
    };
    mfa_required?: boolean;
    sso_enabled?: boolean;
    sso_config?: Record<string, any>;
    data_retention_days?: number;
    backup_enabled?: boolean;
    backup_schedule?: string;
    api_rate_limit?: number;
    webhook_retry_policy?: Record<string, any>;
  };

  @Column('simple-json', { nullable: true })
  limits: {
    max_users?: number;
    max_storage_gb?: number;
    max_api_calls_per_month?: number;
    max_webhooks?: number;
    max_integrations?: number;
    max_custom_domains?: number;
    max_teams?: number;
    max_projects?: number;
    max_file_size_mb?: number;
    max_concurrent_jobs?: number;
  };

  @Column('simple-json', { nullable: true })
  feature_flags: Record<string, boolean>; // Runtime feature toggles

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  trial_ends_at: Date;

  @Column({ nullable: true })
  subscription_id: string; // Reference to subscription

  @Column({ nullable: true })
  billing_email: string;

  @Column({ nullable: true })
  billing_address: string;

  @Column('simple-json', { nullable: true })
  payment_method: {
    type: 'card' | 'bank_transfer' | 'invoice' | 'wallet';
    provider?: string;
    token?: string;
    last_four?: string;
    expiry_month?: number;
    expiry_year?: number;
  };

  @Column({ type: 'bigint', default: 0 })
  current_users: number;

  @Column({ type: 'bigint', default: 0 })
  current_storage_bytes: number;

  @Column({ type: 'bigint', default: 0 })
  current_api_calls_this_month: number;

  @Column({ nullable: true })
  last_activity_at: Date;

  @Column({ nullable: true })
  suspended_at: Date;

  @Column({ type: 'text', nullable: true })
  suspension_reason: string;

  @Column({ nullable: true })
  deactivated_at: Date;

  @Column({ nullable: true })
  deleted_at: Date;

  @OneToMany(() => TenantFeature, (f) => f.tenant)
  features: TenantFeature[];

  @OneToMany(() => TenantDomain, (d) => d.tenant)
  domains: TenantDomain[];

  @OneToMany(() => TenantUsage, (u) => u.tenant)
  usage_records: TenantUsage[];

  @OneToMany(() => TenantInvitation, (i) => i.tenant)
  invitations: TenantInvitation[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}