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

export enum ExtractionStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
  NEEDS_REVIEW = 'needs_review',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Entity('document_extractions')
@Index(['intelligenceId', 'status'])
@Index(['jobId', 'fileId'])
@Index(['organizationId', 'createdAt'])
export class DocumentExtraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  intelligenceId: string;

  @ManyToOne(() => AdvancedDocumentIntelligence, (i) => i.extractions, { onDelete: 'CASCADE' })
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
    enum: ExtractionStatus,
    default: ExtractionStatus.PENDING,
  })
  status: ExtractionStatus;

  @Column({ type: 'simple-json', default: '{}' })
  fields: Array<{
    name: string;
    label: string;
    type: string;
    value: unknown;
    confidence: number;
    normalizedValue: unknown | null;
    location: { page: number; x: number; y: number; width: number; height: number } | null;
    alternatives: Array<{ value: unknown; confidence: number }>;
    validation: { passed: boolean; errors: string[]; warnings: string[] };
    metadata: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  tables: Array<{
    id: string;
    name: string;
    page: number;
    rows: number;
    columns: number;
    headers: string[];
    data: unknown[][];
    confidence: number;
    location: { x: number; y: number; width: number; height: number };
    metadata: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  keyValuePairs: Array<{
    key: string;
    value: unknown;
    confidence: number;
    keyLocation: { page: number; x: number; y: number; width: number; height: number } | null;
    valueLocation: { page: number; x: number; y: number; width: number; height: number } | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  entities: Array<{
    type: string;
    text: string;
    confidence: number;
    location: { page: number; x: number; y: number; width: number; height: number };
    normalized: string | null;
    metadata: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  relationships: Array<{
    sourceId: string;
    targetId: string;
    type: string;
    confidence: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  quality: {
    overallConfidence: number;
    fieldConfidences: Record<string, number>;
    completeness: number;
    accuracy: number | null;
    issues: Array<{ type: string; severity: string; message: string; field: string | null }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    required: boolean;
    reviewer: string | null;
    reviewedAt: string | null;
    corrections: Array<{
      field: string;
      originalValue: unknown;
      correctedValue: unknown;
      reason: string;
    }>;
    approved: boolean;
    approvalNotes: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  processing: {
    modelVersion: string;
    processingTimeMs: number;
    apiCalls: number;
    tokensUsed: number;
    cost: number;
    warnings: string[];
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}