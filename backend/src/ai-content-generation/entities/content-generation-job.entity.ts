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

export enum JobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  GENERATING = 'generating',
  REVIEWING = 'reviewing',
  REVISING = 'revising',
  COMPLETED = 'completed',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum JobPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('content_generation_jobs')
@Index(['generatorId', 'status'])
@Index(['organizationId', 'status'])
@Index(['createdById', 'createdAt'])
@Index(['scheduledFor'])
export class ContentGenerationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  generatorId: string;

  @ManyToOne(() => AiContentGeneration, (g) => g.jobs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'generator_id' })
  generator: AiContentGeneration;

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

  @Column({ type: 'uuid', nullable: true })
  templateId: string;

  @Column({
    type: 'simple-enum',
    enum: JobStatus,
    default: JobStatus.PENDING,
  })
  status: JobStatus;

  @Column({
    type: 'simple-enum',
    enum: JobPriority,
    default: JobPriority.NORMAL,
  })
  priority: JobPriority;

  @Column({ type: 'simple-json', default: '{}' })
  input: {
    prompt: string;
    context: Record<string, unknown>;
    variables: Record<string, unknown>;
    references: Array<{ type: string; id: string; content: string }>;
    constraints: Record<string, unknown>;
    examples: Array<{ input: string; output: string }>;
  };

  @Column({ type: 'text' })
  prompt: string;

  @Column({ type: 'uuid', nullable: true })
  triggeredById: string;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, unknown>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  referenceId: string;

  @Column({ type: 'timestamp', nullable: true })
  startTime: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  endTime: Date | null;

  @Column({ type: 'int', nullable: true })
  duration: number | null;

  @Column({ type: 'simple-json', nullable: true })
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  cost: number | null;

  @Column({ type: 'boolean', nullable: true })
  success: boolean | null;

  @Column({ type: 'simple-json', nullable: true })
  output: {
    content: string;
    format: string;
    wordCount: number;
    characterCount: number;
    readingTimeMinutes: number;
    qualityScore: number;
    seoScore: number | null;
    readabilityScore: number | null;
    metadata: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  iterations: Array<{
    iteration: number;
    content: string;
    feedback: string | null;
    qualityScore: number;
    tokensUsed: number;
    cost: number;
    createdAt: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    required: boolean;
    reviewers: Array<{
      userId: string;
      role: string;
      status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
      feedback: string | null;
      reviewedAt: string | null;
    }>;
    currentReviewer: number;
    status: 'not_required' | 'pending' | 'in_progress' | 'approved' | 'rejected';
    decidedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  publishing: {
    scheduled: boolean;
    scheduledFor: string | null;
    publishedAt: string | null;
    channels: Array<{
      platform: string;
      status: 'pending' | 'published' | 'failed';
      url: string | null;
      externalId: string | null;
      error: string | null;
      publishedAt: string | null;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    tokensUsed: number;
    promptTokens: number;
    completionTokens: number;
    cost: number;
    generationTimeMs: number;
    modelUsed: string;
    apiCalls: number;
  };

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    stage: string;
    recoverable: boolean;
    retryCount: number;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  scheduledFor: Date;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

}