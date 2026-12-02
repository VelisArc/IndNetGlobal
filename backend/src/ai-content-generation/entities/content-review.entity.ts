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
import { ContentAsset } from './content-asset.entity';

export enum ReviewStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  CHANGES_REQUESTED = 'changes_requested',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SKIPPED = 'skipped',
}

export enum ReviewType {
  CONTENT = 'content',
  BRAND_VOICE = 'brand_voice',
  SEO = 'seo',
  LEGAL = 'legal',
  COMPLIANCE = 'compliance',
  TECHNICAL = 'technical',
  FACT_CHECK = 'fact_check',
  ACCESSIBILITY = 'accessibility',
  CUSTOM = 'custom',
}

@Entity('content_reviews')
@Index(['generatorId', 'status'])
@Index(['assetId', 'status'])
@Index(['reviewerId', 'status'])
@Index(['organizationId', 'createdAt'])
export class ContentReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  generatorId: string;

  @ManyToOne(() => AiContentGeneration, (g) => g.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'generator_id' })
  generator: AiContentGeneration;

  @Column({ type: 'uuid', nullable: true })
  assetId: string;

  @ManyToOne(() => ContentAsset, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'asset_id' })
  asset: ContentAsset;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  reviewerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({
    type: 'simple-enum',
    enum: ReviewType,
    default: ReviewType.CONTENT,
  })
  type: ReviewType;

  @Column({
    type: 'simple-enum',
    enum: ReviewStatus,
    default: ReviewStatus.PENDING,
  })
  status: ReviewStatus;

  @Column({ type: 'simple-json', default: '{}' })
  criteria: Array<{
    id: string;
    name: string;
    description: string;
    weight: number;
    passed: boolean | null;
    score: number | null;
    feedback: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  feedback: {
    overall: string | null;
    strengths: string[];
    weaknesses: string[];
    suggestions: Array<{
      section: string;
      issue: string;
      suggestion: string;
      priority: 'low' | 'medium' | 'high';
    }>;
    inlineComments: Array<{
      position: { start: number; end: number };
      text: string;
      type: 'comment' | 'suggestion' | 'correction';
      resolved: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  scores: {
    overall: number | null;
    criteria: Record<string, number>;
    weightedScore: number | null;
    previousScore: number | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  decision: {
    action: 'approve' | 'request_changes' | 'reject' | 'skip';
    reason: string | null;
    conditions: string[] | null;
    decidedAt: string | null;
    decidedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  workflow: {
    order: number;
    totalReviewers: number;
    previousReviewer: string | null;
    nextReviewer: string | null;
    isFinal: boolean;
    canApprove: boolean;
    canReject: boolean;
    canRequestChanges: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    timeSpentMinutes: number | null;
    commentsCount: number;
    suggestionsCount: number;
    issuesFound: number;
  };

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}