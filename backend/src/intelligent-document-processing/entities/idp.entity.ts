import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

/**
 * Document Processing Jobs - Track document processing pipeline
 */
@Entity('idp_processing_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'document_type'])
@Index(['organization_id', 'source_id'])
@Index(['organization_id', 'created_at'])
export class IDPProcessingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  document_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_id: string; // Reference to source entity (invoice_id, po_id, etc.)

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_type: string; // 'invoice', 'purchase_order', etc;

  @Column({ type: 'varchar', length: 300 })
  original_filename: string;

  @Column({ type: 'varchar', length: 100 })
  file_extension: string;

  @Column({ type: 'bigint' })
  file_size_bytes: number;

  @Column({ type: 'varchar', length: 100 })
  mime_type: string;

  @Column({ type: 'varchar', length: 500 })
  storage_path: string; // S3/GCS path

  @Column({ type: 'varchar', length: 30, default: 'uploaded' })
  status: 'uploaded' | 'queued' | 'preprocessing' | 'ocr' | 'extracting' | 'validating' | 'validated' | 'posting' | 'posted' | 'failed' | 'manual_review' | 'rejected';

  @Column({ type: 'simple-json', default: '{}' })
  preprocessing: {
    pages: number;
    rotation_corrected: boolean;
    deskewed: boolean;
    denoised: boolean;
    contrast_enhanced: boolean;
    quality_score: number;
    preprocessing_time_ms: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  ocr_results: {
    engine: 'tesseract' | 'aws_textract' | 'azure_form_recognizer' | 'google_document_ai' | 'abbyy' | 'custom';
    language: string;
    full_text: string;
    confidence: number;
    page_confidences: number[];
    bounding_boxes: Array<{ page: number; x: number; y: number; width: number; height: number; text: string; confidence: number }>;
    ocr_time_ms: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  extracted_fields: Record<string, {
    value: any;
    confidence: number;
    normalized_value?: any;
    validation_status: 'valid' | 'invalid' | 'warning' | 'pending';
    validation_message?: string;
    source_location?: { page: number; x: number; y: number; width: number; height: number };
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  line_items: Array<{
    line_number: number;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    total_price: number;
    tax_rate: number;
    tax_amount: number;
    product_code?: string;
    hs_code?: string;
    confidence: number;
    validation_status: 'valid' | 'invalid' | 'warning' | 'pending';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  validation_results: {
    schema_valid: boolean;
    business_rules_passed: boolean;
    cross_reference_checks: Array<{
      check: string;
      passed: boolean;
      expected: any;
      actual: any;
      message: string;
    }>;
    duplicate_check: { is_duplicate: boolean; duplicate_of?: string };
    totals_match: { expected: number; actual: number; variance: number; passed: boolean };
    tax_validation: { passed: boolean; details: string };
    po_matching: { matched: boolean; po_id?: string; match_score: number; discrepancies: string[] };
    contract_matching: { matched: boolean; contract_id?: string; match_score: number };
    overall_status: 'passed' | 'failed' | 'warning' | 'pending_review';
    score: number; // 0-100
  };

  @Column({ type: 'simple-json', default: '{}' })
  posting_results: {
    posted: boolean;
    posted_at: string;
    posted_by: string;
    target_entity_type: string;
    target_entity_id: string;
    posting_errors: string[];
    reversal_id?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  human_review: {
    required: boolean;
    reviewer_id: string;
    reviewed_at: string;
    decision: 'approve' | 'reject' | 'modify';
    modifications: Record<string, any>;
    comments: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    source_channel: 'email' | 'portal' | 'api' | 'ftp' | 'mobile' | 'scan' | 'webhook';
    sender_email?: string;
    sender_domain?: string;
    received_at: string;
    processing_priority: 'low' | 'normal' | 'high' | 'urgent';
    tags: string[];
    custom_fields: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '[]' })
  processing_log: Array<{
    stage: string;
    started_at: string;
    completed_at: string;
    duration_ms: number;
    status: 'success' | 'failed' | 'skipped';
    message?: string;
    error?: string;
  }>;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;
}

/**
 * Document Templates - Define extraction templates for different document types
 */
@Entity('idp_document_templates')
@Index(['organization_id', 'document_type', 'is_active'])
@Unique(['organization_id', 'name', 'version'])
export class IDPDocumentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'varchar', length: 50 })
  document_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_id: string; // Optional: supplier-specific template

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  field_definitions: Array<{
    field_name: string;
    field_label: string;
    data_type: 'string' | 'number' | 'date' | 'currency' | 'percentage' | 'boolean' | 'array';
    required: boolean;
    extraction_method: 'ocr' | 'regex' | 'keyword' | 'table' | 'ml_model' | 'fixed_position';
    extraction_config: Record<string, any>; // regex pattern, keyword list, table config, model_id, coordinates
    validation_rules: Array<{
      type: 'required' | 'format' | 'range' | 'cross_reference' | 'custom';
      config: Record<string, any>;
      error_message: string;
    }>;
    normalization: {
      type: 'none' | 'uppercase' | 'lowercase' | 'trim' | 'date_format' | 'currency_format' | 'number_format' | 'custom';
      config: Record<string, any>;
    };
    confidence_threshold: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  table_definitions: Array<{
    table_name: string;
    description: string;
    detection_method: 'header_keywords' | 'fixed_position' | 'ml_model';
    detection_config: Record<string, any>;
    columns: Array<{
      column_name: string;
      header_keywords: string[];
      data_type: string;
      required: boolean;
      validation_rules: Record<string, any>;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  classification: {
    model_id: string;
    keywords: string[];
    layout_signatures: string[];
    sender_domains: string[];
    minimum_confidence: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  preprocessing: {
    auto_rotate: boolean;
    auto_deskew: boolean;
    denoise: boolean;
    enhance_contrast: boolean;
    remove_borders: boolean;
    target_dpi: number;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  avg_accuracy: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * OCR Engine Configurations
 */
@Entity('idp_ocr_engines')
@Index(['organization_id', 'is_active'])
export class IDPOCREngine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  engine_name: string;

  @Column({ type: 'varchar', length: 50 })
  engine_type: 'tesseract' | 'aws_textract' | 'azure_form_recognizer' | 'google_document_ai' | 'abbyy' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    endpoint?: string;
    api_key_encrypted?: string;
    region?: string;
    language_codes: string[];
    features: string[]; // 'tables', 'forms', 'key_value_pairs', 'handwriting', 'layout'
    timeout_seconds: number;
    max_file_size_mb: number;
    supported_formats: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  pricing: {
    model: 'per_page' | 'per_document' | 'per_month' | 'per_api_call';
    cost_per_unit: number;
    currency: string;
    monthly_quota: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    avg_accuracy: number;
    avg_processing_time_ms: number;
    success_rate: number;
    last_benchmark: string;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number; // Lower = higher priority

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Validation Rules - Business rules for document validation
 */
@Entity('idp_validation_rules')
@Index(['organization_id', 'document_type', 'is_active'])
export class IDPValidationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  document_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'varchar', length: 30 })
  rule_type: 'schema' | 'business_logic' | 'cross_reference' | 'duplicate' | 'totals' | 'tax' | 'po_match' | 'contract_match' | 'custom';

  @Column({ type: 'simple-json', default: '{}' })
  rule_config: {
    field_path: string;
    condition: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains' | 'matches_regex' | 'in_list' | 'not_in_list' | 'custom_function';
    expected_value: any;
    custom_function?: string; // JavaScript function as string
    error_message: string;
    warning_message?: string;
    severity: 'error' | 'warning' | 'info';
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Document Classification - ML-based document type classification
 */
@Entity('idp_document_classifications')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'predicted_type'])
export class IDPDocumentClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  processing_job_id: string;

  @ManyToOne(() => IDPProcessingJob)
  @JoinColumn({ name: 'processing_job_id' })
  processingJob: IDPProcessingJob;

  @Column({ type: 'varchar', length: 50 })
  predicted_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  confidence: number;

  @Column({ type: 'simple-json', default: '{}' })
  all_predictions: Array<{ type: string; confidence: number }>;

  @Column({ type: 'simple-json', default: '{}' })
  features_used: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'auto' })
  status: 'auto' | 'manual_override' | 'corrected';

  @Column({ type: 'varchar', length: 50, nullable: true })
  corrected_type: string;

  @Column({ type: 'uuid', nullable: true })
  corrected_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'corrected_by' })
  corrector: User;

  @Column({ type: Date, nullable: true })
  corrected_at: Date;

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Extraction Models - ML models for field extraction
 */
@Entity('idp_extraction_models')
@Index(['organization_id', 'document_type', 'status'])
export class IDPExtractionModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'varchar', length: 50 })
  document_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'varchar', length: 50 })
  model_type: 'layoutlm' | 'donut' | 'custom_transformer' | 'rule_based' | 'hybrid';

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    base_model: string;
    fine_tuned: boolean;
    training_data_size: number;
    fields_targeted: string[];
    languages: string[];
    input_resolution: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    field_level_f1: Record<string, number>;
    overall_accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    last_evaluated: string;
  };

  @Column({ type: 'varchar', length: 500 })
  model_path: string; // S3/GCS path to model artifacts

  @Column({ type: 'varchar', length: 30, default: 'training' })
  status: 'training' | 'validating' | 'staging' | 'production' | 'deprecated' | 'archived';

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    endpoint_url: string;
    api_key_encrypted: string;
    scaling_config: Record<string, any>;
    monitoring_alerts: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  deployed_at: Date;
}

/**
 * Processing Queue - For async document processing
 */
@Entity('idp_processing_queue')
@Index(['organization_id', 'status', 'priority'])
@Index(['organization_id', 'scheduled_at'])
export class IDPProcessingQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  processing_job_id: string;

  @ManyToOne(() => IDPProcessingJob)
  @JoinColumn({ name: 'processing_job_id' })
  processingJob: IDPProcessingJob;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retry' | 'dead_letter';

  @Column({ type: 'int', default: 5 })
  priority: number; // 1 = highest, 10 = lowest

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'int', default: 3 })
  max_attempts: number;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'uuid', nullable: true })
  worker_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * IDP Analytics - Processing metrics and analytics
 */
@Entity('idp_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'document_type'])
export class IDPAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'varchar', length: 50 })
  document_type: 'invoice' | 'purchase_order' | 'contract' | 'receipt' | 'delivery_note' | 'quality_certificate' | 'insurance' | 'customs' | 'bank_statement' | 'other';

  @Column({ type: 'int', default: 0 })
  documents_received: number;

  @Column({ type: 'int', default: 0 })
  documents_processed: number;

  @Column({ type: 'int', default: 0 })
  documents_failed: number;

  @Column({ type: 'int', default: 0 })
  documents_manual_review: number;

  @Column({ type: 'int', default: 0 })
  documents_auto_posted: number;

  @Column({ type: 'numeric', precision: 10, scale: 2, default: 0 })
  avg_processing_time_ms: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  avg_ocr_confidence: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  avg_extraction_accuracy: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  auto_processing_rate: number; // % of docs fully auto-processed

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  straight_through_processing_rate: number; // % with no human touch

  @Column({ type: 'numeric', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', default: '{}' })
  by_source_channel: Record<string, {
    received: number;
    processed: number;
    failed: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  by_template: Record<string, {
    used: number;
    accuracy: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  error_breakdown: Record<string, number>;

  @CreateDateColumn()
  created_at: Date;
}

export * from './idp.entity';
