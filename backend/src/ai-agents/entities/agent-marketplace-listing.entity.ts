import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ListingStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
  UNLISTED = 'unlisted',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum PricingModel {
  FREE = 'free',
  ONE_TIME = 'one_time',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  TIERED = 'tiered',
  FREEMIUM = 'freemium',
  CUSTOM = 'custom',
}

@Entity('agent_marketplace_listings')
@Index(['status', 'category'])
@Index(['publisherId', 'status'])
@Index(['featured'])
export class AgentMarketplaceListing {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  publisherId: string;

  @Column('uuid', { nullable: true })
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 50 })
  version: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('text', { nullable: true })
  shortDescription: string;

  @Column('varchar', { length: 100 })
  category: string;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column({ type: 'enum', enum: ListingStatus, default: ListingStatus.DRAFT })
  status: ListingStatus;

  @Column({ type: 'enum', enum: PricingModel, default: PricingModel.FREE })
  pricingModel: PricingModel;

  @Column('jsonb', { nullable: true })
  pricing: PricingConfig;

  @Column('jsonb', { nullable: true })
  agentTemplateId: string;

  @Column('jsonb', { nullable: true })
  agentConfig: any;

  @Column('jsonb', { nullable: true })
  requirements: Requirements;

  @Column('jsonb', { nullable: true })
  compatibility: CompatibilityInfo;

  @Column('jsonb', { nullable: true })
  screenshots: Screenshot[];

  @Column('jsonb', { nullable: true })
  videos: Video[];

  @Column('jsonb', { nullable: true })
  documentation: DocumentationLink[];

  @Column('jsonb', { nullable: true })
  changelog: ChangelogEntry[];

  @Column('jsonb', { nullable: true })
  reviews: Review[];

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: string;

  @Column('int', { default: 0 })
  reviewCount: number;

  @Column('int', { default: 0 })
  downloadCount: number;

  @Column('int', { default: 0 })
  activeInstallations: number;

  @Column('boolean', { default: false })
  featured: boolean;

  @Column('boolean', { default: false })
  verified: boolean;

  @Column('boolean', { default: false })
  official: boolean;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  publishedAt: Date;

  @Column('timestamp', { nullable: true })
  lastUpdatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface PricingConfig {
  basePrice: number;
  currency: string;
  billingCycle: 'monthly' | 'quarterly' | 'yearly' | 'one_time';
  tiers: PricingTier[];
  freeTrial: FreeTrialConfig;
  discounts: DiscountConfig[];
  paymentMethods: ('credit_card' | 'bank_transfer' | 'crypto' | 'invoice' | 'wallet')[];
  taxIncluded: boolean;
  refundPolicy: RefundPolicy;
}

export interface PricingTier {
  name: string;
  description: string;
  price: number;
  features: string[];
  limits: UsageLimits;
  popular: boolean;
}

export interface UsageLimits {
  executionsPerMonth: number;
  tokensPerMonth: number;
  storageGB: number;
  apiCallsPerDay: number;
  concurrentExecutions: number;
  customMetrics: Record<string, number>;
}

export interface FreeTrialConfig {
  enabled: boolean;
  durationDays: number;
  features: string[];
  requiresPaymentMethod: boolean;
  autoConvert: boolean;
}

export interface DiscountConfig {
  code: string;
  type: 'percentage' | 'fixed' | 'free_trial_extension';
  value: number;
  validFrom: Date;
  validUntil: Date;
  maxUses: number;
  restrictions: string[];
}

export interface RefundPolicy {
  enabled: boolean;
  periodDays: number;
  conditions: string[];
  process: 'automatic' | 'manual' | 'case_by_case';
}

export interface Requirements {
  minVersion: string;
  maxVersion?: string;
  dependencies: Dependency[];
  permissions: Permission[];
  resources: ResourceRequirement[];
  environment: EnvironmentRequirement[];
  integrations: IntegrationRequirement[];
}

export interface Dependency {
  name: string;
  version: string;
  type: 'npm' | 'pip' | 'maven' | 'gradle' | 'cargo' | 'go' | 'docker' | 'system' | 'custom';
  optional: boolean;
  purpose: string;
}

export interface Permission {
  resource: string;
  actions: string[];
  scope: 'global' | 'organization' | 'project' | 'custom';
}

export interface ResourceRequirement {
  type: 'cpu' | 'memory' | 'gpu' | 'storage' | 'network' | 'custom';
  minimum: string;
  recommended: string;
  unit: string;
}

export interface EnvironmentRequirement {
  variable: string;
  required: boolean;
  default?: string;
  description: string;
}

export interface IntegrationRequirement {
  name: string;
  type: 'api' | 'database' | 'message_queue' | 'storage' | 'auth' | 'monitoring' | 'custom';
  required: boolean;
  version?: string;
  configuration: Record<string, any>;
}

export interface CompatibilityInfo {
  platforms: ('linux' | 'windows' | 'macos' | 'kubernetes' | 'docker' | 'serverless' | 'edge' | 'mobile')[];
  architectures: ('x64' | 'arm64' | 'armv7' | 'riscv64')[];
  runtimes: RuntimeRequirement[];
  frameworks: FrameworkRequirement[];
  cloudProviders: ('aws' | 'gcp' | 'azure' | 'alibaba' | 'oracle' | 'on_premise' | 'hybrid')[];
  kubernetesVersions: string[];
}

export interface RuntimeRequirement {
  name: string;
  version: string;
  required: boolean;
}

export interface FrameworkRequirement {
  name: string;
  version: string;
  required: boolean;
}

export interface Screenshot {
  url: string;
  caption: string;
  alt: string;
  order: number;
}

export interface Video {
  url: string;
  thumbnailUrl: string;
  title: string;
  description: string;
  duration: number;
  type: 'demo' | 'tutorial' | 'walkthrough' | 'testimonial' | 'changelog';
}

export interface DocumentationLink {
  title: string;
  url: string;
  type: 'readme' | 'api' | 'guide' | 'tutorial' | 'reference' | 'changelog' | 'faq' | 'license' | 'security' | 'compliance';
  version: string;
  language: string;
}

export interface ChangelogEntry {
  version: string;
  date: Date;
  type: 'added' | 'changed' | 'deprecated' | 'removed' | 'fixed' | 'security';
  changes: string[];
  breaking: boolean;
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  content: string;
  pros: string[];
  cons: string[];
  version: string;
  verified: boolean;
  helpful: number;
  createdAt: Date;
  updatedAt: Date;
  response?: ReviewResponse;}

export interface ReviewResponse {
  content: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
}
