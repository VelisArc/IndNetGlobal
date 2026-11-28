import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ApiProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  PRIVATE = 'private',
}

export enum ApiProductVisibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
  PARTNER = 'partner',
  INTERNAL = 'internal',
}

export enum SubscriptionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  PAST_DUE = 'past_due',
  TRIAL = 'trial',
}

export enum BillingInterval {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  PER_CALL = 'per_call',
  PER_TRANSACTION = 'per_transaction',
  CUSTOM = 'custom',
}

export enum DeveloperStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REJECTED = 'rejected',
  INACTIVE = 'inactive',
}

export enum ApplicationStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
}

export enum ApiVersionStatus {
  DRAFT = 'draft',
  BETA = 'beta',
  STABLE = 'stable',
  DEPRECATED = 'deprecated',
  SUNSET = 'sunset',
}

export enum MonetizationModel {
  FREE = 'free',
  FREEMIUM = 'freemium',
  TIERED = 'tiered',
  USAGE_BASED = 'usage_based',
  SUBSCRIPTION = 'subscription',
  REVENUE_SHARE = 'revenue_share',
  CUSTOM = 'custom',
}

@Entity('api_marketplace_products')
@Index(['organizationId', 'key'])
@Index(['status', 'visibility'])
export class ApiProductEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string;

  @Column({ type: 'enum', enum: ApiProductStatus, default: ApiProductStatus.DRAFT })
  status: ApiProductStatus;

  @Column({ type: 'enum', enum: ApiProductVisibility, default: ApiProductVisibility.PRIVATE })
  visibility: ApiProductVisibility;

  @Column({ type: 'enum', enum: MonetizationModel, default: MonetizationModel.FREE })
  monetizationModel: MonetizationModel;

  @Column({ type: 'jsonb', nullable: true })
  categories: string[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  logoUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  documentationUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  termsOfServiceUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  privacyPolicyUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  supportEmail: string;

  @Column({ type: 'jsonb', nullable: true })
  supportUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    model: MonetizationModel;
    currency: string;
    plans: Array<{
      id: string;
      name: string;
      description: string;
      price: number;
      billingInterval: BillingInterval;
      features: string[];
      limits: {
        callsPerPeriod?: number;
        rateLimitPerMinute?: number;
        rateLimitPerHour?: number;
        rateLimitPerDay?: number;
        bandwidthMbPerMonth?: number;
        customLimits?: Record<string, number>;
      };
      trialDays?: number;
      setupFee?: number;
      overageCharges?: {
        metric: string;
        pricePerUnit: number;
        unit: string;
      };
    }>;
    customPricingEnabled: boolean;
    volumeDiscounts?: Array<{
      threshold: number;
      discountPercentage: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  technicalSpecs: {
    baseUrl: string;
    protocols: string[];
    authenticationMethods: string[];
    rateLimits: {
      default: { requests: number; window: string };
      byPlan: Record<string, { requests: number; window: string }>;
      burstAllowance?: number;
    };
    dataFormats: string[];
    compression: string[];
    sslRequired: boolean;
    corsEnabled: boolean;
    webhookSupport: boolean;
    webhookEvents?: string[];
    sdkLanguages?: string[];
    apiSpecification: 'openapi3' | 'openapi2' | 'graphql' | 'grpc' | 'asyncapi';
    specUrl?: string;
    specContent?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    uptimePercentage: number;
    responseTimeMs: number;
    supportResponseTimeHours: number;
    creditsOnBreach: boolean;
    creditPercentage: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  governance: {
    approvalRequired: boolean;
    approvers: string[];
    complianceRequirements: string[];
    dataResidency: string[];
    encryptionRequirements: string[];
    auditLogging: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  publishedAt: Date;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => ApiProductVersionEntity, v => v.product)
  versions: ApiProductVersionEntity[];

  @OneToMany(() => ApiSubscriptionEntity, s => s.product)
  subscriptions: ApiSubscriptionEntity[];

  @OneToMany(() => ApiApplicationEntity, a => a.product)
  applications: ApiApplicationEntity[];
}

@Entity('api_product_versions')
@Index(['productId', 'version'])
@Index(['status'])
export class ApiProductVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'enum', enum: ApiVersionStatus, default: ApiVersionStatus.DRAFT })
  status: ApiVersionStatus;

  @Column({ type: 'jsonb' })
  changelog: Array<{
    type: 'added' | 'changed' | 'deprecated' | 'removed' | 'fixed' | 'security';
    description: string;
    breakingChange: boolean;
    relatedIssue?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  specification: string;

  @Column({ type: 'jsonb', nullable: true })
  deprecatedEndpoints: string[];

  @Column({ type: 'jsonb', nullable: true })
  migrationGuide: string;

  @Column({ type: 'date', nullable: true })
  releaseDate: Date;

  @Column({ type: 'date', nullable: true })
  deprecationDate: Date;

  @Column({ type: 'date', nullable: true })
  sunsetDate: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => ApiProductEntity, p => p.versions)
  @JoinColumn({ name: 'product_id' })
  product: ApiProductEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;
}

@Entity('api_developers')
@Index(['organizationId', 'email'])
@Index(['organizationId', 'status'])
export class ApiDeveloperEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 255 })
  email: string;

  @Column({ length: 255, nullable: true })
  firstName: string;

  @Column({ length: 255, nullable: true })
  lastName: string;

  @Column({ length: 255, nullable: true })
  companyName: string;

  @Column({ length: 100, nullable: true })
  website: string;

  @Column({ type: 'text', nullable: true })
  bio: string;

  @Column({ type: 'enum', enum: DeveloperStatus, default: DeveloperStatus.PENDING })
  status: DeveloperStatus;

  @Column({ type: 'jsonb', nullable: true })
  profile: {
    avatarUrl?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    twitterUrl?: string;
    location?: string;
    skills?: string[];
    interests?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  preferences: {
    newsletter: boolean;
    productUpdates: boolean;
    marketingEmails: boolean;
    language: string;
    timezone: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  invitedById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  lastLoginAt: Date;

  @Column({ nullable: true })
  approvedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'invited_by' })
  invitedBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approvedBy: User;

  @OneToMany(() => ApiApplicationEntity, a => a.developer)
  applications: ApiApplicationEntity[];

  @OneToMany(() => ApiKeyEntity, k => k.developer)
  apiKeys: ApiKeyEntity[];
}

@Entity('api_applications')
@Index(['organizationId', 'status'])
@Index(['developerId', 'status'])
@Index(['productId', 'status'])
export class ApiApplicationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  useCase: string;

  @Column({ type: 'jsonb', nullable: true })
  intendedUse: {
    environments: string[];
    expectedVolume: string;
    targetAudience: string;
    dataTypes: string[];
    complianceRequirements: string[];
  };

  @Column({ type: 'enum', enum: ApplicationStatus, default: ApplicationStatus.DRAFT })
  status: ApplicationStatus;

  @Column({ type: 'jsonb', nullable: true })
  review: {
    reviewedBy: string;
    reviewedAt: string;
    decision: 'approved' | 'rejected' | 'request_changes';
    notes: string;
    conditions?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  submittedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiDeveloperEntity, d => d.applications)
  @JoinColumn({ name: 'developer_id' })
  developer: ApiDeveloperEntity;

  @ManyToOne(() => ApiProductEntity, p => p.applications)
  @JoinColumn({ name: 'product_id' })
  product: ApiProductEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => ApiKeyEntity, k => k.application)
  apiKeys: ApiKeyEntity[];

  @OneToMany(() => ApiSubscriptionEntity, s => s.application)
  subscriptions: ApiSubscriptionEntity[];
}

@Entity('api_marketplace_keys')
@Index(['organizationId', 'keyHash'])
@Index(['developerId', 'isActive'])
@Index(['applicationId', 'isActive'])
export class ApiKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'uuid', nullable: true })
  applicationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 64 })
  keyHash: string;

  @Column({ length: 20, nullable: true })
  keyPrefix: string;

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({ type: 'jsonb', nullable: true })
  rateLimits: {
    requestsPerMinute: number;
    requestsPerHour: number;
    requestsPerDay: number;
    customLimits?: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  allowedIps: string[];

  @Column({ type: 'jsonb', nullable: true })
  allowedReferrers: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  lastUsedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  lastUsedAt: Date;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ nullable: true })
  revokedAt: Date;

  @Column({ type: 'text', nullable: true })
  revocationReason: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiDeveloperEntity, d => d.apiKeys)
  @JoinColumn({ name: 'developer_id' })
  developer: ApiDeveloperEntity;

  @ManyToOne(() => ApiApplicationEntity, a => a.apiKeys)
  @JoinColumn({ name: 'application_id' })
  application: ApiApplicationEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'last_used_by' })
  lastUsedBy: User;
}

@Entity('api_marketplace_subscriptions')
@Index(['organizationId', 'status'])
@Index(['developerId', 'status'])
@Index(['productId', 'status'])
@Index(['applicationId', 'status'])
export class ApiSubscriptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ type: 'uuid', nullable: true })
  applicationId: string;

  @Column({ type: 'uuid', nullable: true })
  planId: string;

  @Column({ type: 'enum', enum: SubscriptionStatus, default: SubscriptionStatus.PENDING })
  status: SubscriptionStatus;

  @Column({ type: 'jsonb', nullable: true })
  currentPeriod: {
    start: string;
    end: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  trial: {
    start: string;
    end: string;
    isActive: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    currentPeriod: Record<string, number>;
    lifetime: Record<string, number>;
    overage: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  billing: {
    paymentMethodId?: string;
    billingEmail?: string;
    billingAddress?: Record<string, string>;
    taxId?: string;
    currency: string;
    autoRenew: boolean;
    nextBillingDate: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  cancelledAt: Date;

  @Column({ nullable: true })
  expiresAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiDeveloperEntity, d => d.applications)
  @JoinColumn({ name: 'developer_id' })
  developer: ApiDeveloperEntity;

  @ManyToOne(() => ApiProductEntity, p => p.subscriptions)
  @JoinColumn({ name: 'product_id' })
  product: ApiProductEntity;

  @ManyToOne(() => ApiApplicationEntity, a => a.subscriptions)
  @JoinColumn({ name: 'application_id' })
  application: ApiApplicationEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => ApiUsageRecordEntity, u => u.subscription)
  usageRecords: ApiUsageRecordEntity[];

  @OneToMany(() => ApiInvoiceEntity, i => i.subscription)
  invoices: ApiInvoiceEntity[];
}

@Entity('api_usage_records')
@Index(['subscriptionId', 'timestamp'])
@Index(['endpoint', 'timestamp'])
export class ApiUsageRecordEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  subscriptionId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  apiKeyId: string;

  @Column({ length: 255 })
  endpoint: string;

  @Column({ length: 10 })
  method: string;

  @Column({ type: 'int' })
  statusCode: number;

  @Column({ type: 'bigint' })
  responseTimeMs: number;

  @Column({ type: 'bigint' })
  requestSizeBytes: number;

  @Column({ type: 'bigint' })
  responseSizeBytes: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    userAgent?: string;
    ipAddress?: string;
    region?: string;
    cacheHit?: boolean;
    errorCode?: string;
  };

  @CreateDateColumn({ name: 'timestamp' })
  timestamp: Date;

  @ManyToOne(() => ApiSubscriptionEntity, s => s.usageRecords)
  @JoinColumn({ name: 'subscription_id' })
  subscription: ApiSubscriptionEntity;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiKeyEntity)
  @JoinColumn({ name: 'api_key_id' })
  apiKey: ApiKeyEntity;
}

@Entity('api_invoices')
@Index(['organizationId', 'status'])
@Index(['subscriptionId', 'status'])
export class ApiInvoiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  subscriptionId: string;

  @Column({ length: 100 })
  invoiceNumber: string;

  @Column({ type: 'enum', enum: ['draft', 'pending', 'paid', 'failed', 'refunded', 'cancelled'], default: 'draft' })
  status: string;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  tax: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  total: number;

  @Column({ length: 3 })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
    periodStart: string;
    periodEnd: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  usageSummary: Record<string, number>;

  @Column({ type: 'date' })
  periodStart: Date;

  @Column({ type: 'date' })
  periodEnd: Date;

  @Column({ type: 'date' })
  dueDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  payment: {
    paymentMethodId: string;
    transactionId: string;
    paidAt: string;
    amount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  paidAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiSubscriptionEntity, s => s.invoices)
  @JoinColumn({ name: 'subscription_id' })
  subscription: ApiSubscriptionEntity;
}

@Entity('api_marketplace_analytics')
@Index(['organizationId', 'productId', 'date'])
@Index(['organizationId', 'developerId', 'date'])
export class ApiAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  productId: string;

  @Column({ type: 'uuid', nullable: true })
  developerId: string;

  @Column({ type: 'uuid', nullable: true })
  subscriptionId: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'bigint', default: 0 })
  totalRequests: number;

  @Column({ type: 'bigint', default: 0 })
  successfulRequests: number;

  @Column({ type: 'bigint', default: 0 })
  failedRequests: number;

  @Column({ type: 'bigint', default: 0 })
  uniqueConsumers: number;

  @Column({ type: 'bigint', default: 0 })
  totalBandwidthBytes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgResponseTimeMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p50ResponseTimeMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p95ResponseTimeMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p99ResponseTimeMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  errorRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  availability: number;

  @Column({ type: 'jsonb', nullable: true })
  byEndpoint: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  byStatusCode: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  byRegion: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  byPlan: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 2, default: 0 })
  revenue: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}

@Entity('api_marketplace_categories')
@Index(['organizationId', 'parentId'])
export class ApiMarketplaceCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ length: 500, nullable: true })
  iconUrl: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiMarketplaceCategoryEntity)
  @JoinColumn({ name: 'parent_id' })
  parent: ApiMarketplaceCategoryEntity;

  @OneToMany(() => ApiMarketplaceCategoryEntity, c => c.parent)
  children: ApiMarketplaceCategoryEntity[];
}

@Entity('api_reviews')
@Index(['organizationId', 'productId'])
@Index(['developerId', 'productId'])
export class ApiReviewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  pros: string[];

  @Column({ type: 'jsonb', nullable: true })
  cons: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  isVerified: boolean;

  @Column({ default: false })
  isFlagged: boolean;

  @Column({ type: 'uuid', nullable: true })
  flaggedById: string;

  @Column({ type: 'text', nullable: true })
  flaggedReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => ApiProductEntity)
  @JoinColumn({ name: 'product_id' })
  product: ApiProductEntity;

  @ManyToOne(() => ApiDeveloperEntity)
  @JoinColumn({ name: 'developer_id' })
  developer: ApiDeveloperEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'flagged_by' })
  flaggedBy: User;
}
