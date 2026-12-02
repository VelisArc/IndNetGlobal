import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiContentGeneration } from './ai-content-generation.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AssetType {
  TEXT = 'text',
  MARKDOWN = 'markdown',
  HTML = 'html',
  PDF = 'pdf',
  DOCX = 'docx',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  CODE = 'code',
  DATA = 'data',
  ARCHIVE = 'archive',
}

export enum AssetStatus {
  DRAFT = 'draft',
  GENERATED = 'generated',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

@Entity('content_assets')
@Index(['generatorId', 'status'])
@Index(['organizationId', 'type'])
@Index(['jobId'])
export class ContentAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  generatorId: string;

  @ManyToOne(() => AiContentGeneration, (g) => g.assets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'generator_id' })
  generator: AiContentGeneration;

  @Column({ type: 'uuid', nullable: true })
  jobId: string;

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
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AssetType,
    default: AssetType.TEXT,
  })
  type: AssetType;

  @Column({
    type: 'simple-enum',
    enum: AssetStatus,
    default: AssetStatus.DRAFT,
  })
  status: AssetStatus;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'text', nullable: true })
  fileUrl: string;

  @Column({ type: 'bigint', nullable: true })
  fileSize: number;

  @Column({ type: 'text', nullable: true })
  mimeType: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    wordCount: number | null;
    characterCount: number | null;
    readingTimeMinutes: number | null;
    language: string | null;
    format: string | null;
    dimensions: { width: number; height: number } | null;
    duration: number | null;
    pages: number | null;
    encoding: string | null;
    checksum: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  seo: {
    title: string | null;
    description: string | null;
    keywords: string[];
    canonicalUrl: string | null;
    ogTitle: string | null;
    ogDescription: string | null;
    ogImage: string | null;
    twitterCard: string | null;
    schemaMarkup: Record<string, unknown> | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  quality: {
    overallScore: number;
    readabilityScore: number | null;
    grammarScore: number | null;
    seoScore: number | null;
    originalityScore: number | null;
    brandVoiceScore: number | null;
    issues: Array<{ type: string; severity: string; message: string; location: string | null }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versions: Array<{
    version: number;
    content: string | null;
    fileUrl: string | null;
    changedBy: string;
    changedAt: string;
    changelog: string;
    qualityScore: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  publishing: {
    published: boolean;
    publishedAt: string | null;
    publishedBy: string | null;
    channels: Array<{
      platform: string;
      url: string | null;
      externalId: string | null;
      status: 'pending' | 'published' | 'failed';
      publishedAt: string | null;
      error: string | null;
      metrics: Record<string, unknown>;
    }>;
    scheduledFor: string | null;
    expiresAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    views: number;
    uniqueViews: number;
    downloads: number;
    shares: number;
    likes: number;
    comments: number;
    conversions: number;
    revenue: number;
    lastViewedAt: string | null;
    topReferrers: Array<{ source: string; count: number }>;
    topCountries: Array<{ country: string; count: number }>;
    devices: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  localization: {
    sourceLanguage: string;
    translations: Array<{
      language: string;
      title: string;
      content: string | null;
      fileUrl: string | null;
      status: 'pending' | 'completed' | 'reviewed';
      translatedAt: string | null;
      translatedBy: string | null;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  access: {
    visibility: 'private' | 'team' | 'organization' | 'public';
    allowedUsers: string[];
    allowedTeams: string[];
    allowedRoles: string[];
    passwordProtected: boolean;
    passwordHash: string | null;
    expiresAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}