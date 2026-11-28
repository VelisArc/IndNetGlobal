import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Document } from '../../document/entities';

export enum DocumentClassification {
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  CONTRACT = 'contract',
  PACKING_SLIP = 'packing_slip',
  BILL_OF_LADING = 'bill_of_lading',
  CUSTOMS_DECLARATION = 'customs_declaration',
  CERTIFICATE_OF_ORIGIN = 'certificate_of_origin',
  INSURANCE_CERTIFICATE = 'insurance_certificate',
  QUALITY_CERTIFICATE = 'quality_certificate',
  MATERIAL_SAFETY_DATA_SHEET = 'msds',
  TECHNICAL_DRAWING = 'technical_drawing',
  SPECIFICATION_SHEET = 'specification_sheet',
  COMPLIANCE_CERTIFICATE = 'compliance_certificate',
  BANK_GUARANTEE = 'bank_guarantee',
  LETTER_OF_CREDIT = 'letter_of_credit',
  RECEIPT = 'receipt',
  CREDIT_NOTE = 'credit_note',
  DEBIT_NOTE = 'debit_note',
  STATEMENT = 'statement',
  TAX_DOCUMENT = 'tax_document',
  LEGAL_DOCUMENT = 'legal_document',
  HR_DOCUMENT = 'hr_document',
  FINANCIAL_REPORT = 'financial_report',
  EMAIL = 'email',
  SPREADSHEET = 'spreadsheet',
  PRESENTATION = 'presentation',
  IMAGE = 'image',
  SCAN = 'scan',
  OTHER = 'other',
}

export enum ProcessingPipeline {
  STANDARD = 'standard',
  HIGH_ACCURACY = 'high_accuracy',
  FAST = 'fast',
  HANDWRITING = 'handwriting',
  TABLE_HEAVY = 'table_heavy',
  MULTI_LANGUAGE = 'multi_language',
  CUSTOM = 'custom',
}

export enum ProcessingStage {
  INGESTED = 'ingested',
  CLASSIFYING = 'classifying',
  PREPROCESSING = 'preprocessing',
  OCR = 'ocr',
  LAYOUT_ANALYSIS = 'layout_analysis',
  FIELD_EXTRACTION = 'field_extraction',
  TABLE_EXTRACTION = 'table_extraction',
  ENTITY_RECOGNITION = 'entity_recognition',
  VALIDATION = 'validation',
  HUMAN_REVIEW = 'human_review',
  ENRICHMENT = 'enrichment',
  EXPORT = 'export',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum ValidationLevel {
  NONE = 'none',
  AUTOMATIC = 'automatic',
  RULE_BASED = 'rule_based',
  ML_BASED = 'ml_based',
  HUMAN_REVIEW = 'human_review',
  MULTI_LEVEL = 'multi_level',
}

export enum ExtractionConfidence {
  VERY_LOW = 'very_low',    // 0-40%
  LOW = 'low',              // 40-60%
  MEDIUM = 'medium',        // 60-80%
  HIGH = 'high',            // 80-95%
  VERY_HIGH = 'very_high',  // 95-100%
}

@Entity('intelligent_idp_documents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'document_classification'])
@Index(['organization_id', 'created_at'])
@Index(['source_document_id'])
@Index(['batch_id'])
export class IDPDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'source_document_id', type: 'uuid', nullable: true })
  source_document_id: string;

  @ManyToOne(() => Document, { nullable: true })
  @JoinColumn({ name: 'source_document_id' })
  sourceDocument: Document;

  @Column({ name: 'batch_id', type: 'uuid', nullable: true })
  batch_id: string;

  @Column({ length: 255 })
  original_filename: string;

  @Column({ length: 100 })
  mime_type: string;

  @Column({ name: 'file_size_bytes', type: 'bigint', nullable: true })
  file_size_bytes: number;

  @Column({
    type: 'enum',
    enum: DocumentClassification,
    default: DocumentClassification.OTHER,
  })
  document_classification: DocumentClassification;

  @Column({
    type: 'enum',
    enum: DocumentClassification,
    nullable: true,
  })
  predicted_classification: DocumentClassification;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  classification_confidence: number;

  @Column({
    type: 'enum',
    enum: ProcessingPipeline,
    default: ProcessingPipeline.STANDARD,
  })
  processing_pipeline: ProcessingPipeline;

  @Column({
    type: 'enum',
    enum: ProcessingStage,
    default: ProcessingStage.INGESTED,
  })
  status: ProcessingStage;

  @Column({ name: 'current_stage', type: 'enum', enum: ProcessingStage, nullable: true })
  current_stage: ProcessingStage;

  @Column({ name: 'stage_progress', type: 'int', default: 0 })
  stage_progress: number;

  @Column({ type: 'jsonb', nullable: true })
  preprocessing_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  ocr_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  extraction_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validation_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  enrichment_config: Record<string, any>;

  // OCR Results
  @Column({ type: 'text', nullable: true })
  full_text: string;

  @Column({ type: 'jsonb', nullable: true })
  ocr_results: {
    pages: Array<{
      page_number: number;
      text: string;
      confidence: number;
      language: string;
      rotation: number;
      width: number;
      height: number;
      dpi: number;
      blocks: Array<{
        id: string;
        type: 'text' | 'table' | 'figure' | 'formula' | 'header' | 'footer';
        bbox: [number, number, number, number];
        text: string;
        confidence: number;
        language: string;
      }>;
      lines: Array<{
        id: string;
        text: string;
        confidence: number;
        bbox: [number, number, number, number];
      }>;
      words: Array<{
        id: string;
        text: string;
        confidence: number;
        bbox: [number, number, number, number];
      }>;
    }>;
    overall_confidence: number;
    detected_languages: string[];
    processing_time_ms: number;
  };

  // Layout Analysis Results
  @Column({ type: 'jsonb', nullable: true })
  layout_analysis: {
    pages: Array<{
      page_number: number;
      regions: Array<{
        id: string;
        type: 'header' | 'footer' | 'body' | 'table' | 'figure' | 'list' | 'form' | 'signature' | 'stamp' | 'watermark';
        bbox: [number, number, number, number];
        confidence: number;
        reading_order: number;
      }>;
      tables: Array<{
        id: string;
        bbox: [number, number, number, number];
        rows: number;
        columns: number;
        has_header: boolean;
        confidence: number;
      }>;
      forms: Array<{
        id: string;
        bbox: [number, number, number, number];
        fields: Array<{
          id: string;
          label: string;
          value: string;
          type: 'text' | 'checkbox' | 'radio' | 'select' | 'date' | 'number' | 'signature';
          bbox: [number, number, number, number];
          confidence: number;
        }>;
      }>;
    }>;
    document_structure: {
      has_toc: boolean;
      has_index: boolean;
      sections: Array<{
        title: string;
        level: number;
        page_start: number;
        page_end: number;
      }>;
    };
  };

  // Field Extraction Results
  @Column({ type: 'jsonb', nullable: true })
  extracted_fields: Record<string, {
    value: any;
    normalized_value: any;
    confidence: number;
    confidence_level: ExtractionConfidence;
    source: 'ocr' | 'layout' | 'ml' | 'rule' | 'human';
    bbox?: [number, number, number, number];
    page_number?: number;
    validation_status?: 'pending' | 'valid' | 'invalid' | 'warning';
    validation_message?: string;
    metadata?: Record<string, any>;
  }>;

  // Table Extraction Results
  @Column({ type: 'jsonb', nullable: true })
  extracted_tables: Array<{
    id: string;
    page_number: number;
    bbox: [number, number, number, number];
    headers: Array<{
      text: string;
      confidence: number;
      column_index: number;
      merged_cells?: boolean;
    }>;
    rows: Array<{
      row_index: number;
      cells: Array<{
        column_index: number;
        text: string;
        confidence: number;
        bbox: [number, number, number, number];
        is_header: boolean;
        row_span: number;
        col_span: number;
        data_type?: 'text' | 'number' | 'currency' | 'date' | 'percentage' | 'boolean';
        normalized_value?: any;
      }>;
    }>;
    confidence: number;
    structure_type: 'simple' | 'complex' | 'nested' | 'multi_header';
    metadata?: Record<string, any>;
  }>;

  // Key-Value Pairs
  @Column({ type: 'jsonb', nullable: true })
  extracted_key_values: Array<{
    id: string;
    key: string;
    value: string;
    confidence: number;
    bbox: [number, number, number, number];
    page_number: number;
    key_type: 'label' | 'field' | 'header' | 'footer';
    validation_status?: 'pending' | 'valid' | 'invalid' | 'warning';
  }>;

  // Entity Recognition
  @Column({ type: 'jsonb', nullable: true })
  recognized_entities: Array<{
    id: string;
    text: string;
    type: string;
    subtype?: string;
    confidence: number;
    bbox: [number, number, number, number];
    page_number: number;
    normalized_value?: any;
    linked_field?: string;
    metadata?: Record<string, any>;
  }>;

  // Validation Results
  @Column({ name: 'validation_level', type: 'enum', enum: ValidationLevel, default: ValidationLevel.AUTOMATIC })
  validation_level: ValidationLevel;

  @Column({ type: 'jsonb', nullable: true })
  validation_results: Array<{
    rule_id: string;
    rule_name: string;
    field_path: string;
    status: 'passed' | 'failed' | 'warning' | 'skipped';
    expected: any;
    actual: any;
    message: string;
    severity: 'info' | 'warning' | 'error' | 'critical';
    auto_fix_applied?: boolean;
    auto_fix_value?: any;
  }>;

  @Column({ name: 'validation_status', type: 'enum', enum: ['pending', 'valid', 'invalid', 'warning', 'requires_review'], default: 'pending' })
  validation_status: 'pending' | 'valid' | 'invalid' | 'warning' | 'requires_review';

  @Column({ name: 'validation_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  validation_score: number;

  // Human Review
  @Column({ name: 'requires_human_review', type: 'boolean', default: false })
  requires_human_review: boolean;

  @Column({ name: 'review_priority', type: 'enum', enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' })
  review_priority: 'low' | 'medium' | 'high' | 'urgent';

  @Column({ name: 'assigned_reviewer_id', type: 'uuid', nullable: true })
  assigned_reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_reviewer_id' })
  assignedReviewer: User;

  @Column({ name: 'review_deadline', type: 'timestamp', nullable: true })
  review_deadline: Date;

  @Column({ name: 'review_started_at', type: 'timestamp', nullable: true })
  review_started_at: Date;

  @Column({ name: 'review_completed_at', type: 'timestamp', nullable: true })
  review_completed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  review_annotations: Array<{
    id: string;
    field_path: string;
    type: 'correction' | 'confirmation' | 'comment' | 'flag';
    original_value: any;
    corrected_value: any;
    comment?: string;
    reviewer_id: string;
    timestamp: Date;
  }>;

  // Enrichment
  @Column({ type: 'jsonb', nullable: true })
  enrichment_results: {
    supplier_match?: {
      supplier_id: string;
      supplier_name: string;
      match_confidence: number;
      match_type: 'exact' | 'fuzzy' | 'alias' | 'domain';
    };
    product_matches?: Array<{
      product_id: string;
      product_name: string;
      match_confidence: number;
      matched_field: string;
    }>;
    contract_match?: {
      contract_id: string;
      contract_number: string;
      match_confidence: number;
    };
    po_match?: {
      po_id: string;
      po_number: string;
      match_confidence: number;
    };
    tax_validation?: {
      valid: boolean;
      tax_id: string;
      country: string;
      details: Record<string, any>;
    };
    sanctions_check?: {
      checked: boolean;
      flagged: boolean;
      details?: any;
    };
    compliance_check?: {
      checked: boolean;
      compliant: boolean;
      regulations: string[];
      issues: string[];
    };
    currency_conversion?: {
      from_currency: string;
      to_currency: string;
      rate: number;
      converted_amount: number;
      rate_date: Date;
    };
    custom_enrichments?: Record<string, any>;
  };

  // Export / Output
  @Column({ type: 'jsonb', nullable: true })
  export_formats: {
    json?: string;
    xml?: string;
    csv?: string;
    excel?: string;
    pdf?: string;
    edi?: string;
    custom?: Record<string, string>;
  };

  @Column({ name: 'exported_at', type: 'timestamp', nullable: true })
  exported_at: Date;

  @Column({ name: 'exported_by', type: 'uuid', nullable: true })
  exported_by: string;

  // Quality Metrics
  @Column({ name: 'overall_confidence', type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_confidence: number;

  @Column({ name: 'field_confidence_avg', type: 'decimal', precision: 5, scale: 2, nullable: true })
  field_confidence_avg: number;

  @Column({ name: 'table_confidence_avg', type: 'decimal', precision: 5, scale: 2, nullable: true })
  table_confidence_avg: number;

  @Column({ name: 'ocr_confidence_avg', type: 'decimal', precision: 5, scale: 2, nullable: true })
  ocr_confidence_avg: number;

  @Column({ name: 'extraction_completeness', type: 'decimal', precision: 5, scale: 2, nullable: true })
  extraction_completeness: number;

  @Column({ name: 'processing_time_ms', type: 'bigint', default: 0 })
  processing_time_ms: number;

  @Column({ name: 'stage_timings', type: 'jsonb', nullable: true })
  stage_timings: Record<string, number>;

  // Versioning
  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'parent_document_id', type: 'uuid', nullable: true })
  parent_document_id: string;

  @Column({ name: 'is_latest_version', type: 'boolean', default: true })
  is_latest_version: boolean;

  @Column({ name: 'change_summary', type: 'text', nullable: true })
  change_summary: string;

  // Metadata
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ name: 'failed_at', type: 'timestamp', nullable: true })
  failed_at: Date;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count: number;

  @Column({ name: 'max_retries', type: 'int', default: 3 })
  max_retries: number;
}

export interface IDPProcessingRequest {
  organization_id: string;
  source_document_id?: string;
  file_buffer?: Buffer;
  file_base64?: string;
  filename?: string;
  mime_type?: string;
  document_classification?: DocumentClassification;
  processing_pipeline?: ProcessingPipeline;
  preprocessing_config?: Record<string, any>;
  ocr_config?: Record<string, any>;
  extraction_config?: Record<string, any>;
  validation_config?: Record<string, any>;
  enrichment_config?: Record<string, any>;
  business_rules?: ValidationRule[];
  auto_validate?: boolean;
  auto_enrich?: boolean;
  require_human_review?: boolean;
  review_priority?: 'low' | 'medium' | 'high' | 'urgent';
  assigned_reviewer_id?: string;
  review_deadline_hours?: number;
  metadata?: Record<string, any>;
  tags?: string[];
  parent_document_id?: string;
}

export interface IDPBatchRequest {
  organization_id: string;
  items: IDPProcessingRequest[];
  batch_name?: string;
  parallel_processing?: boolean;
  max_parallel?: number;
  notification_webhook?: string;
}

export interface IDPExtractionResult {
  document: IDPDocument;
  fields: IDPDocument['extracted_fields'];
  tables: IDPDocument['extracted_tables'];
  key_values: IDPDocument['extracted_key_values'];
  entities: IDPDocument['recognized_entities'];
  confidence: number;
  validation: IDPDocument['validation_results'];
  enrichment: IDPDocument['enrichment_results'];
}

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  field_path: string;
  rule_type: 'required' | 'format' | 'range' | 'cross_field' | 'custom' | 'database_lookup' | 'ml_model';
  parameters: Record<string, any>;
  severity: 'info' | 'warning' | 'error' | 'critical';
  auto_fix?: boolean;
  auto_fix_config?: Record<string, any>;
}

export interface IDPValidationRequest {
  organization_id: string;
  document_id: string;
  validation_results: Array<{
    rule_id: string;
    rule_name?: string;
    field_path: string;
    status: 'passed' | 'failed' | 'warning' | 'skipped';
    expected: any;
    actual: any;
    message: string;
    severity: 'info' | 'warning' | 'error' | 'critical';
  }>;
  business_rules_results?: Array<{
    rule_id: string;
    status: 'passed' | 'failed' | 'warning';
    message: string;
  }>;
  validated_by: string;
  review_annotations?: Array<{
    field_path: string;
    type: 'correction' | 'confirmation' | 'comment' | 'flag';
    original_value: any;
    corrected_value: any;
    comment?: string;
  }>;
}

export interface IDPSearchRequest {
  organization_id: string;
  query?: string;
  document_classification?: DocumentClassification;
  status?: ProcessingStage;
  validation_status?: string;
  date_from?: Date;
  date_to?: Date;
  tags?: string[];
  min_confidence?: number;
  max_confidence?: number;
  has_human_review?: boolean;
  reviewer_id?: string;
  page?: number;
  limit?: number;
  sort_by?: 'created_at' | 'completed_at' | 'confidence' | 'filename';
  sort_order?: 'asc' | 'desc';
}

export interface IDPAnalytics {
  total_documents: number;
  by_classification: Record<DocumentClassification, number>;
  by_status: Record<ProcessingStage, number>;
  by_pipeline: Record<ProcessingPipeline, number>;
  by_validation_status: Record<string, number>;
  avg_processing_time_ms: number;
  avg_overall_confidence: number;
  avg_field_confidence: number;
  avg_table_confidence: number;
  success_rate: number;
  human_review_rate: number;
  auto_validation_rate: number;
  enrichment_success_rate: number;
  processing_volume_by_day: Array<{ date: string; count: number }>;
  classification_accuracy: number;
  extraction_accuracy_by_field: Record<string, number>;
  top_errors: Array<{ error: string; count: number }>;
  pipeline_performance: Record<ProcessingPipeline, {
    avg_time_ms: number;
    avg_confidence: number;
    success_rate: number;
  }>;
}
