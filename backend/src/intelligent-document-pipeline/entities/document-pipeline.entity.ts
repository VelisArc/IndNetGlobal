import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum PipelineType {
  INVOICE_PROCESSING = 'invoice_processing',
  CONTRACT_REVIEW = 'contract_review',
  RESUME_SCREENING = 'resume_screening',
  CUSTOMER_ONBOARDING = 'customer_onboarding',
  CLAIMS_PROCESSING = 'claims_processing',
  COMPLIANCE_REVIEW = 'compliance_review',
  GENERIC_DOCUMENT = 'generic_document',
}

export enum PipelineStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum DocumentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REVIEW_REQUIRED = 'review_required',
}

export enum ExtractionStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  PARTIAL = 'partial',
  FAILED = 'failed',
}

@Entity('document_pipelines')
@Index(['organization_id', 'status'])
@Index(['pipeline_type'])
@Index(['created_at'])
export class DocumentPipeline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PipelineType })
  pipeline_type: PipelineType;

  @Column({ type: 'enum', enum: PipelineStatus, default: PipelineStatus.DRAFT })
  status: PipelineStatus;

  @Column({ type: 'jsonb', default: {} })
  pipeline_config: any;

  @Column({ type: 'jsonb', default: {} })
  extraction_rules: any;

  @Column({ type: 'jsonb', default: [] })
  validation_rules: any[];

  @Column({ type: 'jsonb', default: [] })
  routing_rules: any[];

  @Column({ type: 'jsonb', default: {} })
  ai_model_config: any;

  @Column({ type: 'jsonb', default: [] })
  supported_formats: string[];

  @Column({ type: 'jsonb', default: [] })
  supported_languages: string[];

  @Column({ type: 'integer', default: 0 })
  max_file_size_mb: number;

  @Column({ type: 'integer', default: 0 })
  total_documents: number;

  @Column({ type: 'integer', default: 0 })
  completed_documents: number;

  @Column({ type: 'integer', default: 0 })
  failed_documents: number;

  @Column({ type: 'integer', default: 0 })
  pending_documents: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_processing_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  success_rate: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('pipeline_documents')
@Index(['organization_id', 'pipeline_id'])
@Index(['document_status'])
@Index(['extraction_status'])
@Index(['created_at'])
export class PipelineDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  pipeline_id: string;

  @Column({ type: 'varchar' })
  filename: string;

  @Column({ type: 'text', nullable: true })
  original_filename: string;

  @Column({ type: 'varchar' })
  file_type: string;

  @Column({ type: 'integer' })
  file_size_bytes: number;

  @Column({ type: 'text', nullable: true })
  file_url: string;

  @Column({ type: 'enum', enum: DocumentStatus, default: DocumentStatus.PENDING })
  document_status: DocumentStatus;

  @Column({ type: 'enum', enum: ExtractionStatus, default: ExtractionStatus.PENDING })
  extraction_status: ExtractionStatus;

  @Column({ type: 'jsonb', default: {} })
  extracted_fields: any;

  @Column({ type: 'jsonb', default: {} })
  validation_results: any;

  @Column({ type: 'jsonb', default: [] })
  errors: any[];

  @Column({ type: 'jsonb', default: [] })
  warnings: any[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'integer', default: 0 })
  processing_time_ms: number;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  processed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;
}
