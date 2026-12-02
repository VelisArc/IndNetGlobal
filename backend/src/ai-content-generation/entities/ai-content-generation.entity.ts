import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ContentGenerationJob } from './content-generation-job.entity';
import { ContentTemplate } from './content-template.entity';
import { ContentAsset } from './content-asset.entity';
import { ContentReview } from './content-review.entity';

export enum ContentType {
  TEXT = 'text',
  MARKDOWN = 'markdown',
  HTML = 'html',
  EMAIL = 'email',
  SOCIAL_POST = 'social_post',
  BLOG_POST = 'blog_post',
  ARTICLE = 'article',
  PRODUCT_DESCRIPTION = 'product_description',
  PROPOSAL = 'proposal',
  CONTRACT = 'contract',
  REPORT = 'report',
  SUMMARY = 'summary',
  TRANSLATION = 'translation',
  CODE = 'code',
  SCRIPT = 'script',
  AD_COPY = 'ad_copy',
  LANDING_PAGE = 'landing_page',
  NEWSLETTER = 'newsletter',
  PRESS_RELEASE = 'press_release',
  WHITE_PAPER = 'white_paper',
  CASE_STUDY = 'case_study',
  FAQ = 'faq',
  CHATBOT_RESPONSE = 'chatbot_response',
  CUSTOM = 'custom',
}

export enum ContentGenerationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  TESTING = 'testing',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('ai_content_generators')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class AiContentGeneration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ContentType,
    default: ContentType.TEXT,
  })
  type: ContentType;

  @Column({
    type: 'simple-enum',
    enum: ContentGenerationStatus,
    default: ContentGenerationStatus.DRAFT,
  })
  status: ContentGenerationStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    model: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    systemPrompt: string;
    responseFormat: 'text' | 'json' | 'markdown' | 'html';
    structuredOutputSchema: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  brandVoice: {
    tone: 'professional' | 'casual' | 'friendly' | 'authoritative' | 'conversational' | 'custom';
    style: 'concise' | 'detailed' | 'persuasive' | 'informative' | 'creative' | 'technical';
    vocabulary: 'simple' | 'moderate' | 'sophisticated' | 'industry_specific';
    personality: string[];
    doNotUse: string[];
    mustUse: string[];
    examples: Array<{ context: string; good: string; bad: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  guardrails: {
    contentFilter: boolean;
    piiDetection: boolean;
    toxicityThreshold: number;
    bannedTopics: string[];
    bannedWords: string[];
    requiredDisclaimers: string[];
    factChecking: boolean;
    citationRequired: boolean;
    maxLength: number;
    minLength: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  seo: {
    enabled: boolean;
    targetKeywords: string[];
    keywordDensity: number;
    metaDescription: boolean;
    headingStructure: boolean;
    internalLinks: Array<{ anchor: string; url: string }>;
    externalLinks: Array<{ anchor: string; url: string }>;
    schemaMarkup: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  localization: {
    sourceLanguage: string;
    targetLanguages: string[];
    translateAutomatically: boolean;
    preserveFormatting: boolean;
    glossary: Array<{ term: string; translations: Record<string, string> }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  workflow: {
    requiresReview: boolean;
    reviewers: Array<{ userId: string; role: string; order: number }>;
    approvalThreshold: number;
    autoPublish: boolean;
    publishChannels: string[];
    scheduling: { enabled: boolean; timezone: string; defaultTime: string };
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    cms: Array<{ type: string; config: Record<string, unknown> }>;
    social: Array<{ platform: string; config: Record<string, unknown> }>;
    email: Array<{ provider: string; config: Record<string, unknown> }>;
    webhooks: Array<{ url: string; events: string[]; secret: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalGenerations: number;
    successfulGenerations: number;
    failedGenerations: number;
    averageGenerationTimeMs: number;
    averageQualityScore: number;
    totalTokensUsed: number;
    totalCost: number;
    lastGeneratedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    currentMonthGenerations: number;
    currentMonthTokens: number;
    currentMonthCost: number;
    quotaGenerations: number;
    quotaTokens: number;
    quotaCost: number;
  }

  @OneToMany(() => ContentGenerationJob, (job) => job.generator)
  jobs: ContentGenerationJob[];

  @OneToMany(() => ContentTemplate, (template) => template.generator)
  templates: ContentTemplate[];

  @OneToMany(() => ContentAsset, (asset) => asset.generator)
  assets: ContentAsset[];

  @OneToMany(() => ContentReview, (review) => review.generator)
  reviews: ContentReview[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}