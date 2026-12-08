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
import { WorkflowTemplate } from './workflow-template.entity';

export enum MarketplaceListingStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
  UNLISTED = 'unlisted',
  DEPRECATED = 'deprecated',
  REMOVED = 'removed',
}

export enum MarketplaceListingType {
  TEMPLATE = 'template',
  WORKFLOW = 'workflow',
  COMPONENT = 'component',
  INTEGRATION = 'integration',
  CONNECTOR = 'connector',
}

export enum PricingModel {
  FREE = 'free',
  ONE_TIME = 'one_time',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  TIERED = 'tiered',
  FREEMIUM = 'freemium',
}

export enum ReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FLAGGED = 'flagged',
}

@Entity('marketplace_listings')
@Index(['status', 'listingType'])
@Index(['authorId', 'status'])
@Index(['category', 'status'])
@Index(['tags'])
@Index(['isFeatured', 'status'])
@Index(['averageRating', 'reviewCount'])
@Index(['createdAt'])
export class MarketplaceListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  templateId: string;

  @ManyToOne(() => WorkflowTemplate, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'template_id' })
  template: WorkflowTemplate;

  @Column({
    type: 'enum',
    enum: MarketplaceListingType,
    default: MarketplaceListingType.TEMPLATE,
  })
  listingType: MarketplaceListingType;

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
  requirements: {
    minimumVersion?: string;
    requiredModules?: string[];
    requiredIntegrations?: string[];
    requiredPermissions?: string[];
    compatibleEnvironments?: string[];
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
    oneTimePrice?: number;
    subscriptionPrice?: number;
    subscriptionInterval?: 'monthly' | 'yearly';
    usagePricePerExecution?: number;
    tiers?: Array<{
      name: string;
      price: number;
      interval?: 'monthly' | 'yearly';
      features: string[];
      limits: Record<string, number>;
    }>;
    freeTierLimits?: Record<string, number>;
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

  @Column({ type: 'jsonb', default: {} })
  metadata: {
    estimatedSetupTime?: string;
    difficulty?: 'beginner' | 'intermediate' | 'advanced';
    useCases?: string[];
    industries?: string[];
    integrations?: string[];
    languages?: string[];
    supportedVersions?: string[];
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
    verifiedPurchase: boolean;
    helpfulCount: number;
    createdAt: Date;
    updatedAt?: Date;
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
    avgExecutionTimeMs: number;
    avgMemoryMb: number;
    throughputPerMinute: number;
    testedAt: Date;
    testEnvironment: string;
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

@Entity('marketplace_installations')
@Index(['listingId', 'status'])
@Index(['installerId', 'status'])
@Index(['organizationId', 'status'])
export class MarketplaceInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => MarketplaceListing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: MarketplaceListing;

  @Column({ type: 'uuid' })
  installerId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'varchar', length: 50 })
  status: 'pending' | 'installing' | 'installed' | 'failed' | 'uninstalling' | 'uninstalled' | 'updating';

  @Column({ type: 'varchar', length: 50, nullable: true })
  installedVersion: string;

  @Column({ type: 'jsonb', nullable: true })
  installationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  installedResources: {
    workflowDefinitions?: string[];
    templates?: string[];
    integrations?: string[];
    connectors?: string[];
    customNodes?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  subscription: {
    tier?: string;
    status: 'active' | 'cancelled' | 'past_due' | 'trialing';
    currentPeriodStart?: Date;
    currentPeriodEnd?: Date;
    cancelAtPeriodEnd?: boolean;
    paymentMethodId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    executionsThisPeriod: number;
    executionsTotal: number;
    lastExecutionAt?: Date;
    apiCallsThisPeriod: number;
    storageUsedMb: number;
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

@Entity('marketplace_reviews')
@Index(['listingId', 'status'])
@Index(['userId', 'createdAt'])
@Index(['status', 'createdAt'])
export class MarketplaceReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => MarketplaceListing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: MarketplaceListing;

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
  verifiedPurchase: boolean;

  @Column({
    type: 'enum',
    enum: ReviewStatus,
    default: ReviewStatus.PENDING,
  })
  status: ReviewStatus;

  @Column({ type: 'int', default: 0 })
  helpfulCount: number;

  @Column({ type: 'jsonb', default: [] })
  helpfulVotes: string[];

  @Column({ type: 'jsonb', nullable: true })
  pros: string[];

  @Column({ type: 'jsonb', nullable: true })
  cons: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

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

@Entity('marketplace_collections')
@Index(['authorId'])
@Index(['isPublic', 'status'])
export class MarketplaceCollection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: [] })
  listingIds: string[];

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'boolean', default: true })
  isPublic: boolean;

  @Column({ type: 'varchar', length: 50, default: 'active' })
  status: 'active' | 'archived' | 'deleted';

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}