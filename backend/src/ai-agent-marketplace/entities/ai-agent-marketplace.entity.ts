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

export enum MarketplaceItemType {
  AGENT_TEMPLATE = 'agent_template',
  WORKFLOW_TEMPLATE = 'workflow_template',
  TOOL_PLUGIN = 'tool_plugin',
  PROMPT_TEMPLATE = 'prompt_template',
  KNOWLEDGE_BASE = 'knowledge_base',
  MODEL_CONFIG = 'model_config',
  INTEGRATION_CONNECTOR = 'integration_connector',
  SWARM_TEMPLATE = 'swarm_template',
}

export enum MarketplaceItemStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum LicenseType {
  FREE = 'free',
  FREEMIUM = 'freemium',
  PAID = 'paid',
  SUBSCRIPTION = 'subscription',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom',
}

export enum ReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FLAGGED = 'flagged',
}

@Entity('ai_agent_marketplace_items')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['authorId', 'status'])
@Index(['category', 'status'])
@Index(['isPublic', 'status'])
export class AiAgentMarketplaceItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string;

  @Column({
    type: 'enum',
    enum: MarketplaceItemType,
  })
  type: MarketplaceItemType;

  @Column({
    type: 'enum',
    enum: MarketplaceItemStatus,
    default: MarketplaceItemStatus.DRAFT,
  })
  status: MarketplaceItemStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ type: 'varchar', length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exampleInput: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  exampleOutput: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: Record<string, any>;

  @Column({
    type: 'enum',
    enum: LicenseType,
    default: LicenseType.FREE,
  })
  licenseType: LicenseType;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  subscriptionPriceMonthly: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  subscriptionPriceYearly: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  pricingTiers: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  iconUrl: string;

  @Column({ type: 'simple-array', nullable: true })
  screenshotUrls: string[];

  @Column({ type: 'simple-array', nullable: true })
  videoUrls: string[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  documentationUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  sourceUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  changelogUrl: string;

  @Column({ type: 'int', default: 0 })
  downloadCount: number;

  @Column({ type: 'int', default: 0 })
  installCount: number;

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'int', default: 0 })
  favoriteCount: number;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'boolean', default: true })
  allowReviews: boolean;

  @Column({ type: 'boolean', default: true })
  allowForking: boolean;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastUpdatedAt: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  moderationFlags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  analytics: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => AiAgentMarketplaceReview, (review) => review.item)
  reviews: AiAgentMarketplaceReview[];

  @OneToMany(() => AiAgentMarketplaceInstallation, (installation) => installation.item)
  installations: AiAgentMarketplaceInstallation[];

  @OneToMany(() => AiAgentMarketplaceVersion, (version) => version.item)
  versions: AiAgentMarketplaceVersion[];
}

@Entity('ai_agent_marketplace_versions')
@Index(['itemId', 'version'])
@Index(['itemId', 'isLatest'])
export class AiAgentMarketplaceVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, (item) => item.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isLatest: boolean;

  @Column({ type: 'boolean', default: false })
  isStable: boolean;

  @Column({ type: 'timestamp', nullable: true })
  deprecatedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_marketplace_reviews')
@Index(['itemId', 'status'])
@Index(['userId', 'itemId'])
export class AiAgentMarketplaceReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, (item) => item.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'uuid' })
  userId: string;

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

  @Column({
    type: 'enum',
    enum: ReviewStatus,
    default: ReviewStatus.PENDING,
  })
  status: ReviewStatus;

  @Column({ type: 'boolean', default: false })
  isVerifiedPurchase: boolean;

  @Column({ type: 'int', default: 0 })
  helpfulCount: number;

  @Column({ type: 'int', default: 0 })
  unhelpfulCount: number;

  @Column({ type: 'uuid', nullable: true })
  moderatorId: string;

  @Column({ type: 'text', nullable: true })
  moderationNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  moderatedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_marketplace_installations')
@Index(['itemId', 'organizationId'])
@Index(['userId', 'itemId'])
@Index(['organizationId', 'status'])
export class AiAgentMarketplaceInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, (item) => item.installations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  customizations: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['active', 'inactive', 'uninstalled', 'error'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  installedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  uninstalledAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  errorInfo: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalCost: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_marketplace_favorites')
@Index(['userId', 'itemId'], { unique: true })
@Index(['itemId'])
export class AiAgentMarketplaceFavorite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_marketplace_collections')
@Index(['organizationId'])
@Index(['userId'])
export class AiAgentMarketplaceCollection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  iconUrl: string;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => AiAgentMarketplaceCollectionItem, (ci) => ci.collection)
  items: AiAgentMarketplaceCollectionItem[];
}

@Entity('ai_agent_marketplace_collection_items')
@Index(['collectionId', 'itemId'], { unique: true })
export class AiAgentMarketplaceCollectionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  collectionId: string;

  @ManyToOne(() => AiAgentMarketplaceCollection, (c) => c.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'collection_id' })
  collection: AiAgentMarketplaceCollection;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_marketplace_purchases')
@Index(['itemId', 'organizationId'])
@Index(['userId', 'itemId'])
@Index(['organizationId', 'status'])
export class AiAgentMarketplacePurchase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @ManyToOne(() => AiAgentMarketplaceItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item: AiAgentMarketplaceItem;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({
    type: 'enum',
    enum: LicenseType,
  })
  licenseType: LicenseType;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  pricingTier: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  subscriptionStartsAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  subscriptionEndsAt: Date;

  @Column({ type: 'boolean', default: false })
  autoRenew: boolean;

  @Column({
    type: 'enum',
    enum: ['pending', 'completed', 'failed', 'refunded', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  transactionId: string;

  @Column({ type: 'jsonb', nullable: true })
  paymentDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_marketplace_analytics_events')
@Index(['itemId', 'eventType', 'createdAt'])
@Index(['organizationId', 'eventType', 'createdAt'])
export class AiAgentMarketplaceAnalyticsEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  itemId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'varchar', length: 50 })
  eventType: string;

  @Column({ type: 'jsonb', nullable: true })
  eventData: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sessionId: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  referrer: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}