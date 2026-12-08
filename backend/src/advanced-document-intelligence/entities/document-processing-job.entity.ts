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
import { AdvancedDocumentIntelligence } from './advanced-document-intelligence.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum JobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PREPROCESSING = 'preprocessing',
  PROCESSING = 'processing',
  POSTPROCESSING = 'postprocessing',
  VALIDATING = 'validating',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIAL = 'partial',
}

export enum JobPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('document_processing_jobs')
@Index(['intelligenceId', 'status'])
@Index(['organizationId', 'status'])
@Index(['createdById', 'createdAt'])
@Index(['correlationId'])
export class DocumentProcessingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  intelligenceId: string;

  @ManyToOne(() => AdvancedDocumentIntelligence, (i) => i.jobs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'intelligence_id' })
  intelligence: AdvancedDocumentIntelligence;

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
    files: Array<{
      id: string;
      name: string;
      type: string;
      size: number;
      url: string;
      pages: number | null;
      checksum: string;
    }>;
    parameters: Record<string, unknown>;
    options: {
      language: string | null;
      enhance: boolean;
      extractTables: boolean;
      extractForms: boolean;
      classify: boolean;
      validate: boolean;
      enrich: boolean;
    };
  };

  @Column({ type: 'simple-json', nullable: true })
  output: {
    documents: Array<{
      id: string;
      fileId: string;
      pages: number;
      status: 'success' | 'partial' | 'failed';
      processingTimeMs: number;
      confidence: number;
      extractions: Record<string, unknown>;
      classifications: Array<{ category: string; confidence: number }>;
      validations: Array<{ rule: string; passed: boolean; message: string }>;
      enrichedData: Record<string, unknown>;
      outputFiles: Array<{ type: string; url: string; size: number }>;
      errors: Array<{ page: number; message: string; code: string }>;
    }>;
    summary: {
      totalFiles: number;
      successfulFiles: number;
      failedFiles: number;
      totalPages: number;
      processedPages: number;
      averageConfidence: number;
      totalProcessingTimeMs: number;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  progress: {
    stage: string;
    percentage: number;
    currentFile: number;
    totalFiles: number;
    currentPage: number;
    totalPages: number;
    processedPages: number;
    estimatedTimeRemainingMs: number;
    messages: Array<{ timestamp: string; level: string; message: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    queueTimeMs: number;
    preprocessingTimeMs: number;
    processingTimeMs: number;
    postprocessingTimeMs: number;
    validationTimeMs: number;
    totalTimeMs: number;
    memoryUsedMb: number;
    cpuTimeMs: number;
    apiCalls: number;
    tokensUsed: number;
    cost: number;
  };

  // The service records either a plain message or a structured failure so the
  // controller can surface the code alongside the text.
  @Column({ type: 'simple-json', nullable: true })
  error: string | { message: string; code: string } | null;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: {
    code: string;
    message: string;
    stage: string;
    fileId: string | null;
    page: number | null;
    recoverable: boolean;
    retryCount: number;
    stack: string | null;
  };

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'uuid', nullable: true })
  parentJobId: string;

  @ManyToOne(() => DocumentProcessingJob, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_job_id' })
  parentJob: DocumentProcessingJob;

  @Column({ type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  // Flat document-processing fields used by the service layer when a job is
  // created from a single uploaded file rather than a job envelope.
  @Column({ type: 'uuid', nullable: true })
  documentId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fileName: string;

  @Column({ type: 'int', nullable: true })
  fileSize: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  mimeType: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  documentType: string;

  @Column({ type: 'uuid', nullable: true })
  triggeredById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({ type: 'simple-json', nullable: true })
  configuration: {
    extractEntities?: boolean;
    extractKeyValuePairs?: boolean;
    extractTables?: boolean;
    validate?: boolean;
    generateSummary?: boolean;
    outputFormat?: 'json' | 'markdown' | 'txt';
  } & Record<string, unknown>;

  @Column({ type: 'simple-json', nullable: true })
  extractionResult: Record<string, unknown>;

  @Column({ type: 'simple-json', nullable: true })
  validationResult: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  summary: string;

  @Column({ type: 'int', nullable: true })
  duration: number;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}