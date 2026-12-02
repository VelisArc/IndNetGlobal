import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AdvancedDocumentIntelligence } from './advanced-document-intelligence.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { DocumentProcessingJob } from './document-processing-job.entity';

export enum ClassificationStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  NEEDS_REVIEW = 'needs_review',
  REVIEWED = 'reviewed',
}

@Entity('document_classifications')
@Index(['intelligenceId', 'status'])
@Index(['jobId', 'fileId'])
@Index(['organizationId', 'createdAt'])
@Index(['predictedCategory'])
export class DocumentClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  intelligenceId: string;

  @ManyToOne(() => AdvancedDocumentIntelligence, (i) => i.classifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'intelligence_id' })
  intelligence: AdvancedDocumentIntelligence;

  @Column({ type: 'uuid', nullable: true })
  jobId: string;

  @ManyToOne(() => DocumentProcessingJob, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'job_id' })
  job: DocumentProcessingJob;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  fileId: string;

  @Column({ length: 255 })
  fileName: string;

  @Column({ type: 'int' })
  pageCount: number;

  @Column({
    type: 'simple-enum',
    enum: ClassificationStatus,
    default: ClassificationStatus.PENDING,
  })
  status: ClassificationStatus;

  @Column({ length: 255 })
  predictedCategory: string;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  confidence: number;

  @Column({ type: 'simple-json', default: '[]' })
  allPredictions: Array<{
    category: string;
    confidence: number;
    metadata: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  features: {
    keywords: Array<{ term: string; score: number }>;
    entities: Array<{ type: string; text: string; count: number }>;
    layout: { type: string; complexity: number; tables: number; forms: number };
    language: { code: string; confidence: number };
    statistics: { characters: number; words: number; lines: number; paragraphs: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  routing: {
    suggestedWorkflow: string | null;
    suggestedAssignee: string | null;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    tags: string[];
    metadata: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    required: boolean;
    reviewer: string | null;
    reviewedAt: string | null;
    correctedCategory: string | null;
    reason: string | null;
    approved: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  processing: {
    modelVersion: string;
    processingTimeMs: number;
    apiCalls: number;
    tokensUsed: number;
    cost: number;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}