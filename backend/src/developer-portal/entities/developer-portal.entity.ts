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

export enum APISpecFormat {
  OPENAPI_3_0 = 'openapi_3_0',
  OPENAPI_3_1 = 'openapi_3_1',
  SWAGGER_2_0 = 'swagger_2_0',
  GRAPHQL = 'graphql',
  ASYNCAPI = 'asyncapi',
}

export enum APILifeCycleState {
  DESIGN = 'design',
  DEVELOPMENT = 'development',
  TESTING = 'testing',
  STAGING = 'staging',
  PRODUCTION = 'production',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
}

export enum APIVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PARTNER = 'partner',
  PUBLIC = 'public',
}

export enum SDKLanguage {
  TYPESCRIPT = 'typescript',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  JAVA = 'java',
  GO = 'go',
  CSHARP = 'csharp',
  PHP = 'php',
  RUBY = 'ruby',
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  RUST = 'rust',
}

export enum MarketplaceItemType {
  API_PRODUCT = 'api_product',
  CONNECTOR = 'connector',
  TEMPLATE = 'template',
  PLUGIN = 'plugin',
  WIDGET = 'widget',
}

export enum SubscriptionStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

@Entity('dp_api_products')
@Index(['organizationId', 'lifeCycleState'])
@Index(['organizationId', 'visibility'])
@Index(['slug'])
export class APIProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: APILifeCycleState,
    default: APILifeCycleState.DESIGN,
  })
  lifeCycleState: APILifeCycleState;

  @Column({
    type: 'simple-enum',
    enum: APIVisibility,
    default: APIVisibility.PRIVATE,
  })
  visibility: APIVisibility;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  categories: string[];

  @Column({ type: 'simple-json' })
  specification: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: APISpecFormat,
    default: APISpecFormat.OPENAPI_3_0,
  })
  specFormat: APISpecFormat;

  @Column({ type: 'simple-json', nullable: true })
  servers: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  securitySchemes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  rateLimits: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  quotas: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  termsOfService: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  license: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  logoUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  documentationUrl: string;

  @Column({ type: 'boolean', default: false })
  isMonetized: boolean;

  @Column({ type: 'simple-json', nullable: true })
  pricingPlans: Record<string, any>[];

  @Column({ type: 'int', default: 0 })
  subscriberCount: number;

  @Column({ type: 'int', default: 0 })
  apiCallCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  revenue: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  publishedAt: Date;

  @Column({ type: Date, nullable: true })
  deprecatedAt: Date;

  @OneToMany(() => APISubscription, (sub) => sub.apiProduct)
  subscriptions: APISubscription[];

  @OneToMany(() => APIDocument, (doc) => doc.apiProduct)
  documents: APIDocument[];

  @OneToMany(() => SDK, (sdk) => sdk.apiProduct)
  sdks: SDK[];
}

@Entity('api_subscriptions')
@Index(['apiProductId', 'status'])
@Index(['developerId', 'status'])
@Index(['organizationId', 'status'])
export class APISubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => APIProduct)
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: APIProduct;

  @Column({ type: 'uuid' })
  apiProductId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'simple-enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.PENDING,
  })
  status: SubscriptionStatus;

  @Column({ type: 'simple-json', nullable: true })
  selectedPlan: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  customQuotas: Record<string, any>;

  @Column({ type: Date, nullable: true })
  approvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: Date, nullable: true })
  cancelledAt: Date;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string;

  @Column({ type: 'int', default: 0 })
  apiCallsUsed: number;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => APIUsageLog, (log) => log.subscription)
  usageLogs: APIUsageLog[];
}

@Entity('api_usage_logs')
@Index(['subscriptionId', 'createdAt'])
@Index(['apiProductId', 'createdAt'])
@Index(['organizationId', 'createdAt'])
@Index(['endpoint', 'method'])
export class APIUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => APISubscription)
  @JoinColumn({ name: 'subscription_id' })
  subscription: APISubscription;

  @Column({ type: 'uuid' })
  subscriptionId: string;

  @Column({ type: 'uuid' })
  apiProductId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 255 })
  endpoint: string;

  @Column({ type: 'varchar', length: 10 })
  method: string;

  @Column({ type: 'int' })
  statusCode: number;

  @Column({ type: 'int' })
  responseTimeMs: number;

  @Column({ type: 'bigint', nullable: true })
  requestSize: number;

  @Column({ type: 'bigint', nullable: true })
  responseSize: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  ipAddress: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('api_documents')
@Index(['apiProductId', 'type'])
export class APIDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => APIProduct)
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: APIProduct;

  @Column({ type: 'uuid' })
  apiProductId: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: ['reference', 'guide', 'tutorial', 'changelog', 'faq', 'example'],
  })
  type: string;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ type: 'boolean', default: true })
  isPublished: boolean;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sdks')
@Index(['apiProductId', 'language'])
@Index(['language', 'version'])
export class SDK {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => APIProduct)
  @JoinColumn({ name: 'api_product_id' })
  apiProduct: APIProduct;

  @Column({ type: 'uuid' })
  apiProductId: string;

  @Column({
    type: 'simple-enum',
    enum: SDKLanguage,
  })
  language: SDKLanguage;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  dependencies: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  devDependencies: Record<string, string>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  packageUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  docsUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  repoUrl: string;

  @Column({ type: 'simple-json', nullable: true })
  generationConfig: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isPublished: boolean;

  @Column({ type: 'int', default: 0 })
  downloadCount: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  publishedAt: Date;
}

@Entity('marketplace_items')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['slug'])
@Index(['isFeatured'])
export class MarketplaceItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string;

  @Column({
    type: 'simple-enum',
    enum: MarketplaceItemType,
  })
  type: MarketplaceItemType;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  categories: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  screenshots: string[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  logoUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  demoUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  docsUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  repoUrl: string;

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'pending_review', 'approved', 'rejected', 'published', 'unlisted'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', default: false })
  isFree: boolean;

  @Column({ type: 'simple-json', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price: number;

  @Column({ type: 'varchar', length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'int', default: 0 })
  installCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  publishedAt: Date;

  @OneToMany(() => MarketplaceReview, (review) => review.item)
  reviews: MarketplaceReview[];

  @OneToMany(() => MarketplaceInstallation, (install) => install.item)
  installations: MarketplaceInstallation[];
}

@Entity('marketplace_reviews')
@Index(['itemId', 'createdAt'])
@Index(['developerId'])
export class MarketplaceReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MarketplaceItem)
  @JoinColumn({ name: 'item_id' })
  item: MarketplaceItem;

  @Column({ type: 'uuid' })
  itemId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ type: 'simple-json', nullable: true })
  pros: string[];

  @Column({ type: 'simple-json', nullable: true })
  cons: string[];

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('marketplace_installations')
@Index(['itemId', 'status'])
@Index(['organizationId', 'status'])
export class MarketplaceInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => MarketplaceItem)
  @JoinColumn({ name: 'item_id' })
  item: MarketplaceItem;

  @Column({ type: 'uuid' })
  itemId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  developerId: string;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'installing', 'installed', 'failed', 'uninstalled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: Date, nullable: true })
  installedAt: Date;

  @Column({ type: Date, nullable: true })
  uninstalledAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('developer_profiles')
@Index(['organizationId', 'userId'], { unique: true })
@Index(['username'], { unique: true })
export class DeveloperProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  username: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  bio: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  websiteUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  githubUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  linkedinUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  twitterUrl: string;

  @Column({ type: 'simple-json', nullable: true })
  skills: string[];

  @Column({ type: 'simple-json', nullable: true })
  preferences: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  notificationSettings: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('dp_api_keys')
@Index(['organizationId', 'developerId'])
@Index(['keyHash'], { unique: true })
export class APIKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  keyPrefix: string;

  @Column({ type: 'varchar', length: 255 })
  keyHash: string;

  @Column({ type: 'simple-json', nullable: true })
  scopes: string[];

  @Column({ type: 'simple-json', nullable: true })
  rateLimits: Record<string, any>;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: Date, nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'developer_id' })
  developer: User;

  @Column({ type: 'uuid' })
  developerId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
