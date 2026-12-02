import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgentVersion } from './ai-agent-version.entity';
import { AiAgentReview } from './ai-agent-review.entity';
import { AiAgentInstallation } from './ai-agent-installation.entity';

export enum AgentCategory {
  PROCUREMENT = 'procurement',
  SUPPLY_CHAIN = 'supply_chain',
  FINANCE = 'finance',
  HR = 'hr',
  CUSTOMER_SERVICE = 'customer_service',
  MARKETING = 'marketing',
  SALES = 'sales',
  OPERATIONS = 'operations',
  COMPLIANCE = 'compliance',
  SECURITY = 'security',
  DATA_ANALYSIS = 'data_analysis',
  AUTOMATION = 'automation',
  INTEGRATION = 'integration',
  CUSTOM = 'custom',
}

export enum AgentPricingModel {
  FREE = 'free',
  SUBSCRIPTION = 'subscription',
  USAGE_BASED = 'usage_based',
  ONE_TIME = 'one_time',
  FREEMIUM = 'freemium',
}

export enum AgentStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum AgentVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  PARTNER = 'partner',
}

@Entity('ai_agent_templates')
@Index(['organizationId', 'status'])
@Index(['category', 'status'])
@Index(['visibility', 'status'])
@Index(['authorId', 'status'])
export class AiAgentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('text', { nullable: true })
  longDescription: string;

  @Column({
    type: 'simple-enum',
    enum: AgentCategory,
    default: AgentCategory.CUSTOM,
  })
  category: AgentCategory;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    version: string;
    author: string;
    license: string;
    repository?: string;
    documentation?: string;
    changelog?: string;
    minPlatformVersion: string;
    maxPlatformVersion?: string;
    dependencies: Array<{
      name: string;
      version: string;
      optional: boolean;
    }>;
    capabilities: string[];
    supportedLanguages: string[];
    requiredPermissions: string[];
    resourceRequirements: {
      cpu: string;
      memory: string;
      storage: string;
      gpu?: boolean;
    };
  };

  @Column({
    type: 'simple-enum',
    enum: AgentPricingModel,
    default: AgentPricingModel.FREE,
  })
  pricingModel: AgentPricingModel;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  price: number;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  subscriptionPrice: number;

  @Column({ type: 'simple-json', nullable: true })
  pricingTiers: Array<{
    name: string;
    price: number;
    features: string[];
    usageLimits: Record<string, number>;
  }>;

  @Column({
    type: 'simple-enum',
    enum: AgentStatus,
    default: AgentStatus.DRAFT,
  })
  status: AgentStatus;

  @Column({
    type: 'simple-enum',
    enum: AgentVisibility,
    default: AgentVisibility.PRIVATE,
  })
  visibility: AgentVisibility;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    schema: Record<string, any>;
    defaults: Record<string, any>;
    validation: Record<string, any>;
    uiSchema?: Record<string, any>;
    secrets: string[];
    environmentVariables: Record<string, string>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  manifest: {
    entryPoint: string;
    runtime: 'node' | 'python' | 'wasm' | 'container';
    version: string;
    files: Array<{
      path: string;
      size: number;
      checksum: string;
      type: 'code' | 'config' | 'asset' | 'model';
    }>;
    apis: Array<{
      name: string;
      endpoint: string;
      method: string;
      description: string;
      inputSchema: Record<string, any>;
      outputSchema: Record<string, any>;
    }>;
    events: Array<{
      name: string;
      description: string;
      payloadSchema: Record<string, any>;
    }>;
    schedules: Array<{
      name: string;
      cron: string;
      timezone: string;
      enabled: boolean;
    }>;
    webhooks: Array<{
      name: string;
      url: string;
      events: string[];
      secret: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    totalInstalls: number;
    activeInstalls: number;
    totalExecutions: number;
    successRate: number;
    averageExecutionTime: number;
    averageRating: number;
    totalReviews: number;
    revenue: number;
    lastExecutionAt?: Date;
    trends: {
      daily: Array<{ date: string; installs: number; executions: number }>;
      weekly: Array<{ week: string; installs: number; executions: number }>;
      monthly: Array<{ month: string; installs: number; executions: number }>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  branding: {
    icon?: string;
    banner?: string;
    screenshots: string[];
    videoUrl?: string;
    colorScheme?: {
      primary: string;
      secondary: string;
      accent: string;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  support: {
    email?: string;
    slack?: string;
    discord?: string;
    documentationUrl?: string;
    issueTrackerUrl?: string;
    sla?: {
      responseTime: string;
      resolutionTime: string;
      availability: string;
    };
  };

  @Column({ nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  authorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ nullable: true })
  reviewerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ nullable: true })
  reviewedAt: Date;

  @Column({ nullable: true })
  publishedAt: Date;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  seo: {
    title?: string;
    description?: string;
    keywords: string[];
    ogImage?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    certifications: string[];
    dataProcessingAgreement: boolean;
    gdprCompliant: boolean;
    soc2Compliant: boolean;
    hipaaCompliant: boolean;
    iso27001Compliant: boolean;
    dataResidency: string[];
    encryptionAtRest: boolean;
    encryptionInTransit: boolean;
  };

  @OneToMany(() => AiAgentVersion, (version) => version.template)
  versions: AiAgentVersion[];

  @OneToMany(() => AiAgentReview, (review) => review.template)
  reviews: AiAgentReview[];

  @OneToMany(() => AiAgentInstallation, (installation) => installation.template)
  installations: AiAgentInstallation[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}