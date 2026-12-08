import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ConnectorTemplate } from './connector-template.entity';

export enum MarketplaceListingStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
  UNLISTED = 'unlisted',
  DEPRECATED = 'deprecated',
}

export enum PricingModel {
  FREE = 'free',
  FREEMIUM = 'freemium',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  TIERED = 'tiered',
  CUSTOM = 'custom',
}

@Entity('connector_marketplace_listings')
@Index(['templateId'], { unique: true })
@Index(['status'])
@Index(['category'])
@Index(['tags'])
@Index(['authorId', 'status'])
@Index(['isFeatured', 'status'])
@Index(['pricingModel', 'status'])
export class ConnectorMarketplaceListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => ConnectorTemplate, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'template_id' })
  template: ConnectorTemplate;

  @Column({
    type: 'enum',
    enum: MarketplaceListingStatus,
    default: MarketplaceListingStatus.DRAFT,
  })
  status: MarketplaceListingStatus;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  shortDescription: string;

  @Column({ type: 'text' })
  longDescription: string;

  @Column({ type: 'jsonb', default: [] })
  screenshots: Array<{
    url: string;
    caption?: string;
    order: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  videoUrl: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: [] })
  categories: string[];

  @Column({ type: 'jsonb', nullable: true })
  useCases: Array<{
    title: string;
    description: string;
    industry?: string;
    complexity: 'simple' | 'moderate' | 'complex';
    estimatedSetupTime: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  requirements: {
    minimumVersion?: string;
    requiredPermissions?: string[];
    requiredScopes?: string[];
    networkAccess?: string[];
    dependencies?: string[];
  };

  @Column({
    type: 'enum',
    enum: PricingModel,
    default: PricingModel.FREE,
  })
  pricingModel: PricingModel;

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    currency: string;
    freeTier?: {
      limits: Record<string, number>;
      features: string[];
    };
    tiers?: Array<{
      name: string;
      price: number;
      interval: 'monthly' | 'yearly';
      limits: Record<string, number>;
      features: string[];
      trialDays?: number;
    }>;
    usagePricing?: {
      unit: string;
      pricePerUnit: number;
      minimumMonthly?: number;
    };
    customQuoteRequired: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  license: {
    type: 'MIT' | 'Apache-2.0' | 'GPL-3.0' | 'BSD-3-Clause' | 'Proprietary' | 'Custom';
    customText?: string;
    url?: string;
    allowsCommercialUse: boolean;
    allowsModification: boolean;
    allowsDistribution: boolean;
    requiresAttribution: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  support: {
    level: 'community' | 'standard' | 'premium' | 'enterprise';
    sla?: {
      responseTimeHours: number;
      resolutionTimeHours: number;
      uptime: string;
    };
    channels: Array<'email' | 'chat' | 'phone' | 'slack' | 'forum' | 'dedicated'>;
    documentationUrl?: string;
    supportUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  securityCompliance: {
    certifications: string[];
    compliance: string[];
    dataEncryption: boolean;
    dataResidency: string[];
    penetrationTested: boolean;
    lastAuditDate?: Date;
    vulnerabilityDisclosureUrl?: string;
  };

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', default: false })
  isOfficial: boolean;

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'int', default: 0 })
  downloadCount: number;

  @Column({ type: 'int', default: 0 })
  installCount: number;

  @Column({ type: 'int', default: 0 })
  activeInstallCount: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'jsonb', nullable: true })
  ratingDistribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  reviews: Array<{
    id: string;
    userId: string;
    rating: number;
    title: string;
    content: string;
    version: string;
    verifiedUser: boolean;
    helpfulCount: number;
    createdAt: Date;
    response?: {
      authorId: string;
      content: string;
      createdAt: Date;
    };
  }>;

  @Column({ type: 'jsonb', nullable: true })
  qaChecklist: Array<{
    id: string;
    check: string;
    category: 'security' | 'functionality' | 'performance' | 'documentation' | 'usability';
    status: 'passed' | 'failed' | 'warning' | 'skipped';
    notes?: string;
    checkedAt: Date;
    checkedBy: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  securityScan: {
    status: 'pending' | 'passed' | 'failed' | 'warning';
    scannedAt: Date;
    findings: Array<{
      severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
      category: string;
      description: string;
      remediation?: string;
    }>;
    score: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  performanceBenchmark: {
    avgLatencyMs: number;
    maxThroughputPerSec: number;
    memoryUsageMb: number;
    cpuUsagePercent: number;
    testedAt: Date;
    testEnvironment: string;
    testConfig: Record<string, any>;
  };

  @Column({ type: 'timestamp', nullable: true })
  submittedForReviewAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'text', nullable: true })
  deprecationReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('connector_installations')
@Index(['listingId', 'status'])
@Index(['installerId', 'status'])
@Index(['organizationId', 'status'])
@Index(['credentialId'])
export class ConnectorInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => ConnectorMarketplaceListing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: ConnectorMarketplaceListing;

  @Column({ type: 'uuid' })
  installerId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  workspaceId: string;

  @Column({ type: 'varchar', length: 50 })
  status: 'pending' | 'installing' | 'installed' | 'failed' | 'uninstalling' | 'uninstalled' | 'updating';

  @Column({ type: 'varchar', length: 50, nullable: true })
  installedVersion: string;

  @Column({ type: 'jsonb', nullable: true })
  installationConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  credentialId: string;

  @Column({ type: 'jsonb', nullable: true })
  connectorInstance: {
    id: string;
    name: string;
    config: Record<string, any>;
    status: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  subscription: {
    tier?: string;
    status: 'active' | 'cancelled' | 'past_due' | 'trialing' | 'paused';
    currentPeriodStart?: Date;
    currentPeriodEnd?: Date;
    cancelAtPeriodEnd?: boolean;
    paymentMethodId?: string;
    trialEndsAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    executionsThisPeriod: number;
    executionsTotal: number;
    lastExecutionAt?: Date;
    dataTransferredThisPeriod: number;
    dataTransferredTotal: number;
    apiCallsThisPeriod: number;
    errorsThisPeriod: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  installedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  uninstalledAt: Date;

  @Column({ type: 'text', nullable: true })
  uninstallReason: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('connector_reviews')
@Index(['listingId', 'status'])
@Index(['userId', 'createdAt'])
export class ConnectorReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => ConnectorMarketplaceListing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: ConnectorMarketplaceListing;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  installationId: string;

  @Column({ type: 'int' })
  rating: number;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'boolean', default: false })
  verifiedUser: boolean;

  @Column({ type: 'jsonb', nullable: true })
  pros: string[];

  @Column({ type: 'jsonb', nullable: true })
  cons: string[];

  @Column({ type: 'int', default: 0 })
  helpfulCount: number;

  @Column({ type: 'jsonb', default: [] })
  helpfulVotes: string[];

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'approved' | 'rejected' | 'flagged';

  @Column({ type: 'uuid', nullable: true })
  moderatedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  moderatedAt: Date;

  @Column({ type: 'text', nullable: true })
  moderationNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}