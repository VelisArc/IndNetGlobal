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
import { DocumentExtraction } from './document-extraction.entity';

export enum ValidationStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PASSED = 'passed',
  FAILED = 'failed',
  WARNING = 'warning',
  NEEDS_REVIEW = 'needs_review',
  REVIEWED = 'reviewed',
  OVERRIDDEN = 'overridden',
}

@Entity('document_validations')
@Index(['intelligenceId', 'status'])
@Index(['jobId', 'fileId'])
@Index(['extractionId'])
@Index(['organizationId', 'createdAt'])
export class DocumentValidation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  intelligenceId: string;

  @ManyToOne(() => AdvancedDocumentIntelligence, (i) => i.validations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'intelligence_id' })
  intelligence: AdvancedDocumentIntelligence;

  @Column({ type: 'uuid', nullable: true })
  jobId: string;

  @ManyToOne(() => DocumentProcessingJob, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'job_id' })
  job: DocumentProcessingJob;

  @Column({ type: 'uuid', nullable: true })
  extractionId: string;

  @ManyToOne(() => DocumentExtraction, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'extraction_id' })
  extraction: DocumentExtraction;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  fileId: string;

  @Column({ length: 255 })
  fileName: string;

  @Column({
    type: 'simple-enum',
    enum: ValidationStatus,
    default: ValidationStatus.PENDING,
  })
  status: ValidationStatus;

  @Column({ type: 'simple-json', default: '{}' })
  results: Array<{
    ruleId: string;
    ruleName: string;
    ruleType: string;
    field: string | null;
    passed: boolean;
    severity: 'error' | 'warning' | 'info';
    message: string;
    expectedValue: unknown | null;
    actualValue: unknown | null;
    details: Record<string, unknown>;
    remediation: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  summary: {
    totalRules: number;
    passedRules: number;
    failedRules: number;
    warningRules: number;
    errorCount: number;
    warningCount: number;
    infoCount: number;
    overallStatus: 'pass' | 'fail' | 'warning';
    score: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  crossFieldValidations: Array<{
    id: string;
    name: string;
    fields: string[];
    condition: string;
    passed: boolean;
    message: string;
    values: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  databaseValidations: Array<{
    id: string;
    name: string;
    database: string;
    query: string;
    passed: boolean;
    message: string;
    expectedCount: number;
    actualCount: number;
    sampleMismatches: Array<Record<string, unknown>>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  customValidations: Array<{
    id: string;
    name: string;
    code: string;
    passed: boolean;
    message: string;
    output: Record<string, unknown>;
    error: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    required: boolean;
    reviewer: string | null;
    reviewedAt: string | null;
    overrides: Array<{
      ruleId: string;
      originalResult: boolean;
      overriddenResult: boolean;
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
  };

  @Column({ type: 'varchar', length: 100, nullable: true })
  documentType: string;

  @Column({ type: 'simple-json', default: '[]' })
  rules: Array<Record<string, unknown>>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}