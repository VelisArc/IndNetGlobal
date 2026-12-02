import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SaaSTenantStatus {
  TRIAL = 'trial',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

export enum SaaSTenantTier {
  FREE = 'free',
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom',
}

@Entity('saas_tenants')
@Index(['organizationId'], { unique: true })
@Index(['status'])
@Index(['tier'])
@Index(['domain'], { unique: true, where: '"domain" IS NOT NULL' })
export class SaaSTenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255, nullable: true, unique: true })
  domain: string;

  @Column({ length: 255, nullable: true, unique: true })
  subdomain: string;

  @Column({ type: 'enum', enum: SaaSTenantStatus, default: SaaSTenantStatus.TRIAL })
  status: SaaSTenantStatus;

  @Column({ type: 'enum', enum: SaaSTenantTier, default: SaaSTenantTier.FREE })
  tier: SaaSTenantTier;

  @Column({ type: 'jsonb', nullable: true })
  customTierConfig: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  trialEndsAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  subscriptionStartsAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  subscriptionEndsAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  cancelledAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  suspendedAt: Date;

  @Column({ type: 'text', nullable: true })
  suspensionReason: string;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, boolean>;

  @Column({ type: 'jsonb', nullable: true })
  limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  usage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  billingInfo: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  billingAccountId: string;

  @Column({ type: 'jsonb', nullable: true })
  paymentMethod: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  taxInfo: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  branding: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  customDomain: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  ssoConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  integrations: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => SaaSSubscription, (sub) => sub.tenant)
  subscriptions: SaaSSubscription[];

  @OneToMany(() => SaaSUsageRecord, (usage) => usage.tenant)
  usageRecords: SaaSUsageRecord[];

  @OneToMany(() => SaaSInvoice, (invoice) => invoice.tenant)
  invoices: SaaSInvoice[];

  @OneToMany(() => SaaSFeatureFlag, (ff) => ff.tenant)
  featureFlags: SaaSFeatureFlag[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum SaaSSubscriptionStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  TRIALING = 'trialing',
  PAUSED = 'paused',
}

export enum SaaSBillingInterval {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUALLY = 'annually',
  USAGE_BASED = 'usage_based',
}

@Entity('saas_subscriptions')
@Index(['tenantId', 'status'])
@Index(['planId', 'status'])
@Index(['stripeSubscriptionId'], { unique: true, where: '"stripeSubscriptionId" IS NOT NULL' })
export class SaaSSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => SaaSTenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: SaaSTenant;

  @Column({ type: 'uuid' })
  planId: string;

  @ManyToOne(() => SaaSPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SaaSPlan;

  @Column({ type: 'enum', enum: SaaSSubscriptionStatus, default: SaaSSubscriptionStatus.TRIALING })
  status: SaaSSubscriptionStatus;

  @Column({ type: 'enum', enum: SaaSBillingInterval })
  billingInterval: SaaSBillingInterval;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'jsonb', nullable: true })
  trialConfig: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  trialEndsAt: Date;

  @Column({ type: 'timestamp with time zone' })
  currentPeriodStart: Date;

  @Column({ type: 'timestamp with time zone' })
  currentPeriodEnd: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  cancelledAt: Date;

  @Column({ type: 'boolean', default: false })
  cancelAtPeriodEnd: boolean;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string;

  @Column({ type: 'text', nullable: true })
  stripeSubscriptionId: string;

  @Column({ type: 'text', nullable: true })
  stripeCustomerId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  customFields: Record<string, any>;

  @OneToMany(() => SaaSInvoice, (invoice) => invoice.subscription)
  invoices: SaaSInvoice[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_plans')
@Index(['tier'], { unique: true })
@Index(['isActive'])
export class SaaSPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SaaSTenantTier })
  tier: SaaSTenantTier;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  monthlyPrice: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  annualPrice: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  usagePricing: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isPopular: boolean;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'text', nullable: true })
  stripePriceIdMonthly: string;

  @Column({ type: 'text', nullable: true })
  stripePriceIdAnnual: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => SaaSSubscription, (sub) => sub.plan)
  subscriptions: SaaSSubscription[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_usage_records')
@Index(['tenantId', 'metric', 'periodStart', 'periodEnd'])
@Index(['subscriptionId', 'metric', 'periodStart'])
export class SaaSUsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => SaaSTenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: SaaSTenant;

  @Column({ type: 'uuid', nullable: true })
  subscriptionId: string;

  @ManyToOne(() => SaaSSubscription, { nullable: true })
  @JoinColumn({ name: 'subscription_id' })
  subscription: SaaSSubscription;

  @Column({ length: 100 })
  metric: string;

  @Column({ type: 'bigint', default: 0 })
  quantity: number;

  @Column({ type: 'timestamp with time zone' })
  periodStart: Date;

  @Column({ type: 'timestamp with time zone' })
  periodEnd: Date;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_invoices')
@Index(['tenantId', 'status'])
@Index(['subscriptionId', 'status'])
@Index(['stripeInvoiceId'], { unique: true, where: '"stripeInvoiceId" IS NOT NULL' })
@Index(['invoiceNumber'], { unique: true })
export class SaaSInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => SaaSTenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: SaaSTenant;

  @Column({ type: 'uuid', nullable: true })
  subscriptionId: string;

  @ManyToOne(() => SaaSSubscription, { nullable: true })
  @JoinColumn({ name: 'subscription_id' })
  subscription: SaaSSubscription;

  @Column({ length: 50 })
  invoiceNumber: string;

  @Column({ type: 'enum', enum: ['draft', 'open', 'paid', 'void', 'uncollectible'], default: 'draft' })
  status: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  discount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'timestamp with time zone' })
  periodStart: Date;

  @Column({ type: 'timestamp with time zone' })
  periodEnd: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  dueDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  paidAt: Date;

  @Column({ type: 'text', nullable: true })
  stripeInvoiceId: string;

  @Column({ type: 'text', nullable: true })
  hostedInvoiceUrl: string;

  @Column({ type: 'text', nullable: true })
  invoicePdfUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  lineItems: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_feature_flags')
@Index(['tenantId', 'flagKey'], { unique: true })
@Index(['tenantId', 'isEnabled'])
export class SaaSFeatureFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => SaaSTenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: SaaSTenant;

  @Column({ length: 100 })
  flagKey: string;

  @Column({ length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  isEnabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  targetingRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variants: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultVariant: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_webhooks')
@Index(['organizationId', 'url'])
@Index(['organizationId', 'isActive'])
export class SaaSWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'text' })
  url: string;

  @Column({ type: 'jsonb', nullable: true })
  events: string[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  secret: string;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastSuccessAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastFailureAt: Date;

  @Column({ type: 'text', nullable: true })
  lastFailureReason: string;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('saas_webhook_deliveries')
@Index(['webhookId', 'status'])
@Index(['webhookId', 'createdAt'])
export class SaaSWebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  webhookId: string;

  @ManyToOne(() => SaaSWebhook, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'webhook_id' })
  webhook: SaaSWebhook;

  @Column({ type: 'text' })
  event: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ type: 'enum', enum: ['pending', 'delivered', 'failed', 'retrying'], default: 'pending' })
  status: string;

  @Column({ type: 'int', default: 0 })
  attempt: number;

  @Column({ type: 'int', nullable: true })
  responseStatus: number;

  @Column({ type: 'text', nullable: true })
  responseBody: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deliveredAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextRetryAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('saas_api_keys')
@Index(['tenantId', 'keyPrefix'], { unique: true })
@Index(['tenantId', 'isActive'])
export class SaaSApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => SaaSTenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant: SaaSTenant;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 20 })
  keyPrefix: string;

  @Column({ type: 'text' })
  keyHash: string;

  @Column({ type: 'text', nullable: true })
  lastFourChars: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  permissions: string[];

  @Column({ type: 'jsonb', nullable: true })
  rateLimit: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiresAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}