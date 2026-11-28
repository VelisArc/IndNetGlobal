import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Document } from '../../document/entities';

export enum DocumentType {
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  CONTRACT = 'contract',
  PACKING_SLIP = 'packing_slip',
  BILL_OF_LADING = 'bill_of_lading',
  CERTIFICATE = 'certificate',
  BANK_STATEMENT = 'bank_statement',
  TAX_DOCUMENT = 'tax_document',
  SHIPPING_LABEL = 'shipping_label',
  CUSTOMS_DECLARATION = 'customs_declaration',
  INSURANCE_CERTIFICATE = 'insurance_certificate',
  QUALITY_CERTIFICATE = 'quality_certificate',
  MSDS = 'msds', // Material Safety Data Sheet
  TECHNICAL_DRAWING = 'technical_drawing',
  SPECIFICATION_SHEET = 'specification_sheet',
  OTHER = 'other',
}

export enum ProcessingStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  MANUAL_REVIEW = 'manual_review',
  REJECTED = 'rejected',
}

export enum ExtractionMethod {
  OCR = 'ocr',
  LAYOUT_LM = 'layoutlm',
  DONUT = 'donut',
  TABLE_TRANSFORMER = 'table_transformer',
  FORM_RECOGNIZER = 'form_recognizer',
  TEXTRACT = 'textract',
  DOCUMENT_AI = 'document_ai',
  CUSTOM_MODEL = 'custom_model',
  HYBRID = 'hybrid',
}

export enum ValidationStatus {
  NOT_VALIDATED = 'not_validated',
  VALID = 'valid',
  INVALID = 'invalid',
  PARTIAL = 'partial',
  REQUIRES_REVIEW = 'requires_review',
}

@Entity('idp_documents')
@Index(['organization_id', 'document_type'])
@Index(['organization_id', 'status'])
@Index(['source_document_id'])
export class IDPDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  source_document_id: string; // Link to document vault

  @ManyToOne(() => Document, { nullable: true })
  @JoinColumn({ name: 'source_document_id' })
  sourceDocument: Document;

  @Column({ length: 500, nullable: true })
  original_filename: string;

  @Column({ length: 100, nullable: true })
  mime_type: string;

  @Column({ type: 'int', nullable: true })
  file_size_bytes: number;

  @Column({
    type: 'enum',
    enum: DocumentType,
  })
  document_type: DocumentType;

  @Column({
    type: 'enum',
    enum: ProcessingStatus,
    default: ProcessingStatus.PENDING,
  })
  status: ProcessingStatus;

  @Column({
    type: 'enum',
    enum: ExtractionMethod,
  })
  extraction_method: ExtractionMethod;

  @Column({ nullable: true })
  model_version: string;

  @Column('simple-json', { nullable: true })
  extraction_config: Record<string, any>;

  // Extracted Data
  @Column('simple-json', { nullable: true })
  extracted_fields: Record<string, {
    value: any;
    confidence: number;
    bounding_box?: { x: number; y: number; width: number; height: number; page: number };
    source_text?: string;
  }>;

  @Column('simple-json', { nullable: true })
  extracted_tables: Array<{
    page: number;
    headers: string[];
    rows: string[][];
    confidence: number;
    bounding_box?: { x: number; y: number; width: number; height: number };
  }>;

  @Column('simple-json', { nullable: true })
  extracted_key_values: Array<{
    key: string;
    value: string;
    confidence: number;
    page: number;
    bounding_box?: { x: number; y: number; width: number; height: number };
  }>;

  @Column('simple-json', { nullable: true })
  full_text: string;

  @Column({ type: 'int', default: 0 })
  page_count: number;

  @Column('simple-json', { nullable: true })
  page_metadata: Array<{
    page: number;
    width: number;
    height: number;
    rotation: number;
    dpi: number;
  }>;

  // Validation
  @Column({
    type: 'enum',
    enum: ValidationStatus,
    default: ValidationStatus.NOT_VALIDATED,
  })
  validation_status: ValidationStatus;

  @Column('simple-json', { nullable: true })
  validation_results: Array<{
    field: string;
    status: 'valid' | 'invalid' | 'warning';
    expected?: any;
    actual?: any;
    rule: string;
    message: string;
  }>;

  @Column('simple-json', { nullable: true })
  business_rules: Array<{
    name: string;
    description: string;
    passed: boolean;
    details: string;
  }>;

  @Column({ nullable: true })
  validated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ nullable: true })
  validated_at: Date;

  // Processing Metrics
  @Column({ type: 'int', default: 0 })
  processing_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  avg_confidence: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  overall_confidence: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  queued_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface IDPProcessingRequest {
  organization_id: string;
  source_document_id: string;
  document_type: DocumentType;
  extraction_method?: ExtractionMethod;
  model_version?: string;
  extraction_config?: Record<string, any>;
  business_rules?: IDPDocument['business_rules'];
}

export interface IDPExtractionResult {
  document: IDPDocument;
  fields: IDPDocument['extracted_fields'];
  tables: IDPDocument['extracted_tables'];
  key_values: IDPDocument['extracted_key_values'];
  confidence: number;
}

export interface IDPValidationRequest {
  document_id: string;
  validated_by: string;
  validation_results: IDPDocument['validation_results'];
  business_rules_results: IDPDocument['business_rules'];
}

export interface IDPBatchRequest {
  organization_id: string;
  items: Array<{
    source_document_id: string;
    document_type: DocumentType;
    extraction_method?: ExtractionMethod;
  }>;
}
