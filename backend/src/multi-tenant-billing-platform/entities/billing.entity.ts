import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum TenantStatus {
  ACTIVE = 'active',
  TRIAL = 'trial',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  PAST_DUE = 'past_due',
}

export enum BillingModel {
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  HYBRID = 'hybrid',
  FREEMIUM = 'freemium',
  ONE_TIME = 'one_time',
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  SENT = 'sent',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  OVERDUE = 'overdue',
  VOIDED = 'voided',
  REFUNDED = 'refunded',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  DISPUTED = 'disputed',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  TRIALING = 'trialing',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
  INCOMPLETE = 'incomplete',
}

export enum PlanInterval {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
  WEEKLY = 'weekly',
  DAILY = 'daily',
  CUSTOM = 'custom',
}

@Entity('mtbp_tenants')
@Index(['slug'], { unique: true })
@Index(['status'])
@Index(['billingModel'])
export class TenantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TenantStatus,
    default: TenantStatus.TRIAL,
  })
  status: TenantStatus;

  @Column({
    type: 'enum',
    enum: BillingModel,
    default: BillingModel.SUBSCRIPTION,
  })
  billingModel: BillingModel;

  @Column({ type: 'jsonb', nullable: true })
  settings: {
    timezone: string;
    currency: string;
    language: string;
    dateFormat: string;
    numberFormat: string;
    features: string[];
    limits: Record<string, number>;
    customDomain?: string;
    ssoEnabled: boolean;
    mfaRequired: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  branding: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    faviconUrl?: string;
    emailTemplate?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    industry?: string;
    size?: string;
    region?: string;
    tags?: string[];
    salesRep?: string;
    referralCode?: string;
    suspensionReason?: string;
    cancellationReason?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  billingContact: {
    name: string;
    email: string;
    phone?: string;
    address?: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    taxId?: string;
    taxExempt?: boolean;
  };

  @Column({ nullable: true })
  trialEndsAt: Date;

  @Column({ nullable: true })
  cancelledAt: Date;

  @Column({ nullable: true })
  suspendedAt: Date;

  @Column({ nullable: true })
  lastPaymentAt: Date;

  @Column({ nullable: true })
  nextBillingAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => SubscriptionEntity, (sub) => sub.tenant)
  subscriptions: SubscriptionEntity[];

  @OneToMany(() => InvoiceEntity, (inv) => inv.tenant)
  invoices: InvoiceEntity[];

  @OneToMany(() => PaymentEntity, (pay) => pay.tenant)
  payments: PaymentEntity[];

  @OneToMany(() => UsageRecordEntity, (usage) => usage.tenant)
  usageRecords: UsageRecordEntity[];

  @OneToMany(() => CreditEntity, (credit) => credit.tenant)
  credits: CreditEntity[];
}

@Entity('mtbp_plans')
@Index(['slug'], { unique: true })
@Index(['status'])
@Index(['interval'])
export class PlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['active', 'archived', 'draft'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb' })
  pricing: {
    model: BillingModel;
    basePrice: number;
    currency: string;
    interval: PlanInterval;
    intervalCount: number;
    trialDays?: number;
    setupFee?: number;
    tiers?: Array<{
      name: string;
      minUnits: number;
      maxUnits?: number;
      pricePerUnit: number;
      flatFee?: number;
    }>;
    usageBased?: {
      metric: string;
      pricePerUnit: number;
      includedUnits?: number;
      overagePrice?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  features: {
    included: string[];
    limits: Record<string, number>;
    addOns: Array<{
      name: string;
      price: number;
      description: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    targetAudience?: string;
    competitorComparison?: string;
    internalNotes?: string;
  };

  @Column({ default: 0 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('mtbp_subscriptions')
@Index(['tenantId', 'status'])
@Index(['planId', 'status'])
@Index(['currentPeriodEnd'])
export class SubscriptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId' })
  tenantId: string;

  @Column({ name: 'planId' })
  planId: string;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.INCOMPLETE,
  })
  status: SubscriptionStatus;

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    basePrice: number;
    currency: string;
    interval: PlanInterval;
    intervalCount: number;
    discounts: Array<{
      type: 'percentage' | 'fixed' | 'trial';
      value: number;
      duration?: number;
      description: string;
    }>;
    taxes: Array<{
      name: string;
      rate: number;
      inclusive: boolean;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    currentPeriod: Record<string, number>;
    previousPeriod: Record<string, number>;
    lifetime: Record<string, number>;
  };

  @Column({ nullable: true })
  trialStart: Date;

  @Column({ nullable: true })
  trialEnd: Date;

  @Column({ name: 'currentPeriodStart' })
  currentPeriodStart: Date;

  @Column({ name: 'currentPeriodEnd' })
  currentPeriodEnd: Date;

  @Column({ nullable: true })
  cancelAtPeriodEnd: boolean;

  @Column({ nullable: true })
  cancelledAt: Date;

  @Column({ nullable: true })
  pausedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    quantity?: number;
    customFields?: Record<string, any>;
    upgradeDowngradeHistory?: Array<{
      fromPlanId: string;
      toPlanId: string;
      effectiveDate: Date;
      proration: boolean;
    }>;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => TenantEntity, (tenant) => tenant.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: TenantEntity;

  @ManyToOne(() => PlanEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'planId' })
  plan: PlanEntity;

  @OneToMany(() => InvoiceEntity, (inv) => inv.subscription)
  invoices: InvoiceEntity[];
}

@Entity('mtbp_invoices')
@Index(['tenantId', 'status'])
@Index(['tenantId', 'invoiceNumber'], { unique: true })
@Index(['subscriptionId', 'status'])
@Index(['dueDate', 'status'])
export class InvoiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId' })
  tenantId: string;

  @Column({ name: 'subscriptionId', nullable: true })
  subscriptionId: string;

  @Column({ length: 50, unique: true })
  invoiceNumber: string;

  @Column({
    type: 'enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.DRAFT,
  })
  status: InvoiceStatus;

  @Column({ type: 'jsonb' })
  lineItems: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    taxRate: number;
    taxAmount: number;
    metadata?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb' })
  totals: {
    subtotal: number;
    taxTotal: number;
    discountTotal: number;
    total: number;
    currency: string;
  };

  @Column({ nullable: true })
  dueDate: Date;

  @Column({ nullable: true })
  paidAt: Date;

  @Column({ nullable: true })
  voidedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  billingPeriod: {
    start: Date;
    end: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    notes?: string;
    terms?: string;
    purchaseOrderNumber?: string;
    customFields?: Record<string, any>;
    voidReason?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => TenantEntity, (tenant) => tenant.invoices, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: TenantEntity;

  @ManyToOne(() => SubscriptionEntity, (sub) => sub.invoices, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subscriptionId' })
  subscription: SubscriptionEntity;

  @OneToMany(() => PaymentEntity, (pay) => pay.invoice)
  payments: PaymentEntity[];
}

@Entity('mtbp_payments')
@Index(['tenantId', 'status'])
@Index(['invoiceId', 'status'])
@Index(['provider', 'providerPaymentId'])
@Index(['createdAt'])
export class PaymentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId' })
  tenantId: string;

  @Column({ name: 'invoiceId', nullable: true })
  invoiceId: string;

  @Column({ length: 100 })
  provider: string; // stripe, paypal, adyen, etc.

  @Column({ length: 255 })
  providerPaymentId: string;

  @Column({ length: 100 })
  providerPaymentMethodId: string;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Column({ type: 'jsonb' })
  amount: {
    amount: number;
    currency: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    description?: string;
    receiptUrl?: string;
    failureReason?: string;
    failureCode?: string;
    disputeId?: string;
    refundId?: string;
    refundAmount?: number;
    refundReason?: string;
  };

  @Column({ nullable: true })
  processedAt: Date;

  @Column({ nullable: true })
  refundedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => TenantEntity, (tenant) => tenant.payments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: TenantEntity;

  @ManyToOne(() => InvoiceEntity, (inv) => inv.payments, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invoiceId' })
  invoice: InvoiceEntity;
}

@Entity('mtbp_usage_records')
@Index(['tenantId', 'metric', 'periodStart'])
@Index(['subscriptionId', 'metric', 'periodStart'])
export class UsageRecordEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId' })
  tenantId: string;

  @Column({ name: 'subscriptionId', nullable: true })
  subscriptionId: string;

  @Column({ length: 100 })
  metric: string; // e.g., 'api_calls', 'storage_gb', 'seats', 'transactions'

  @Column()
  quantity: number;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>; // Additional dimensions like region, endpoint, etc.

  @Column({ name: 'periodStart' })
  periodStart: Date;

  @Column({ name: 'periodEnd' })
  periodEnd: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    source?: string;
    batchId?: string;
    rawData?: Record<string, any>;
  };

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => TenantEntity, (tenant) => tenant.usageRecords, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: TenantEntity;

  @ManyToOne(() => SubscriptionEntity, (sub) => sub, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subscriptionId' })
  subscription: SubscriptionEntity;
}

@Entity('mtbp_credits')
@Index(['tenantId', 'status'])
@Index(['tenantId', 'expiresAt'])
export class CreditEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId' })
  tenantId: string;

  @Column({ type: 'jsonb' })
  amount: {
    amount: number;
    currency: string;
  };

  @Column({
    type: 'enum',
    enum: ['promotional', 'refund', 'goodwill', 'referral', 'downgrade', 'migration'],
  })
  type: string;

  @Column({ length: 500, nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['available', 'consumed', 'expired', 'voided'],
    default: 'available',
  })
  status: string;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    consumed: number;
    history: Array<{
      invoiceId: string;
      amount: number;
      date: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    issuedBy?: string;
    reason?: string;
    campaignId?: string;
    referralCode?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => TenantEntity, (tenant) => tenant.credits, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: TenantEntity;
}

@Entity('mtbp_webhooks')
@Index(['tenantId', 'status'])
@Index(['url'])
export class WebhookEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId', nullable: true })
  tenantId: string;

  @Column({ length: 500 })
  url: string;

  @Column({ type: 'jsonb' })
  events: string[];

  @Column({ length: 255, nullable: true })
  secret: string;

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'disabled'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  retryPolicy: {
    maxRetries: number;
    backoffMultiplier: number;
    maxBackoffSeconds: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    description?: string;
    createdBy?: string;
  };

  @Column({ nullable: true })
  lastTriggeredAt: Date;

  @Column({ nullable: true })
  lastSuccessAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('mtbp_dunning_policies')
@Index(['tenantId'])
export class DunningPolicyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenantId', nullable: true })
  tenantId: string; // null = global policy

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'jsonb' })
  rules: Array<{
    daysPastDue: number;
    action: 'email' | 'sms' | 'webhook' | 'suspend' | 'cancel';
    templateId?: string;
    webhookUrl?: string;
    retryPayment: boolean;
  }>;

  @Column({ default: true })
  isDefault: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}