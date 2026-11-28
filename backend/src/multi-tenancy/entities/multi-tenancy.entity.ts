import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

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

export enum IsolationLevel {
  SHARED = 'shared',
  LOGICAL = 'logical',
  PHYSICAL = 'physical',
  HYBRID = 'hybrid',
}

export enum DomainType {
  SUBDOMAIN = 'subdomain',
  CUSTOM_DOMAIN = 'custom_domain',
  WHITELABEL = 'whitelabel',
}

@Entity('mt_tenants')
@Index(['organization_id', 'status'])
@Index(['tenant_code', 'organization_id'], { unique: true })
@Index(['subdomain'])
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  tenant_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  subdomain: string;

  @Column({ type: 'enum', enum: TenantStatus, default: TenantStatus.PROVISIONING })
  status: TenantStatus;

  @Column({ type: 'enum', enum: TenantTier, default: TenantTier.FREE })
  tier: TenantTier;

  @Column({ type: 'enum', enum: IsolationLevel, default: IsolationLevel.LOGICAL })
  isolation_level: IsolationLevel;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'parent_organization_id' })
  parent_organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  branding: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  feature_flags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resource_limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  usage_quotas: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  current_usage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  billing_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compliance_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  security_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  integration_config: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'date', nullable: true })
  trial_ends_at: Date;

  @Column({ type: 'date', nullable: true })
  subscription_ends_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => TenantDomain, (d) => d.tenant)
  domains: TenantDomain[];

  @OneToMany(() => TenantUser, (u) => u.tenant)
  users: TenantUser[];

  @OneToMany(() => TenantSubscription, (s) => s.tenant)
  subscriptions: TenantSubscription[];
}

@Entity('mt_tenant_domains')
@Index(['tenant_id', 'domain_type'])
@Index(['domain_name', 'organization_id'], { unique: true })
export class TenantDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant, (t) => t.domains, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'enum', enum: DomainType })
  domain_type: DomainType;

  @Column({ type: 'varchar', length: 255 })
  domain_name: string;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'boolean', default: false })
  is_verified: boolean;

  @Column({ type: 'boolean', default: true })
  ssl_enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  dns_records: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  ssl_certificate: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum UserRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MANAGER = 'manager',
  MEMBER = 'member',
  VIEWER = 'viewer',
  GUEST = 'guest',
}

export enum UserStatus {
  INVITED = 'invited',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REMOVED = 'removed',
}

@Entity('mt_tenant_users')
@Index(['tenant_id', 'user_id', 'status'])
@Index(['tenant_id', 'role'])
export class TenantUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant, (t) => t.users, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.MEMBER })
  role: UserRole;

  @Column({ type: 'enum', enum: UserStatus, default: UserStatus.INVITED })
  status: UserStatus;

  @Column({ type: 'jsonb', nullable: true })
  permissions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  feature_access: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  last_login_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invited_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'invited_by_id' })
  invited_by: User;

  @Column({ type: 'timestamp', nullable: true })
  invited_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  accepted_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  TRIALING = 'trialing',
  PAUSED = 'paused',
}

export enum BillingInterval {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

@Entity('mt_tenant_subscriptions')
@Index(['tenant_id', 'status'])
@Index(['subscription_id', 'organization_id'], { unique: true })
export class TenantSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant, (t) => t.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  subscription_id: string;

  @Column({ type: 'varchar', length: 100 })
  plan_code: string;

  @Column({ type: 'enum', enum: SubscriptionStatus, default: SubscriptionStatus.ACTIVE })
  status: SubscriptionStatus;

  @Column({ type: 'enum', enum: BillingInterval, default: BillingInterval.MONTHLY })
  billing_interval: BillingInterval;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  limits: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  current_period_start: Date;

  @Column({ type: 'date', nullable: true })
  current_period_end: Date;

  @Column({ type: 'date', nullable: true })
  trial_start: Date;

  @Column({ type: 'date', nullable: true })
  trial_end: Date;

  @Column({ type: 'date', nullable: true })
  cancelled_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum UsageMetricType {
  API_CALLS = 'api_calls',
  STORAGE_GB = 'storage_gb',
  BANDWIDTH_GB = 'bandwidth_gb',
  USERS = 'users',
  TRANSACTIONS = 'transactions',
  COMPUTE_HOURS = 'compute_hours',
  CUSTOM = 'custom',
}

@Entity('mt_usage_metrics')
@Index(['tenant_id', 'metric_type', 'date'])
@Index(['organization_id', 'date'])
export class UsageMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant, { nullable: true })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'enum', enum: UsageMetricType })
  metric_type: UsageMetricType;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  value: number;

  @Column({ type: 'jsonb', nullable: true })
  breakdown: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  PAID = 'paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

@Entity('mt_invoices')
@Index(['tenant_id', 'status'])
@Index(['invoice_number', 'organization_id'], { unique: true })
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant, { nullable: true })
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  invoice_number: string;

  @Column({ type: 'enum', enum: InvoiceStatus, default: InvoiceStatus.DRAFT })
  status: InvoiceStatus;

  @Column({ type: 'date' })
  issue_date: Date;

  @Column({ type: 'date' })
  due_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  line_items: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}