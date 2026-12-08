import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt } from 'class-validator';

export enum DocumentType {
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  CONTRACT = 'contract',
  RECEIPT = 'receipt',
  SHIPPING_DOCUMENT = 'shipping_document',
  CUSTOMS_DOCUMENT = 'customs_document',
  CERTIFICATE = 'certificate',
  IDENTITY_DOCUMENT = 'identity_document',
  FINANCIAL_STATEMENT = 'financial_statement',
  LEGAL_DOCUMENT = 'legal_document',
  TECHNICAL_SPEC = 'technical_spec',
  EMAIL = 'email',
  REPORT = 'report',
  FORM = 'form',
  CUSTOM = 'custom',
}

export enum DocumentStatus {
  UPLOADED = 'uploaded',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  CLASSIFIED = 'classified',
  EXTRACTED = 'extracted',
  VALIDATED = 'validated',
  ENRICHED = 'enriched',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
  REQUIRES_REVIEW = 'requires_review',
}

export enum ProcessingStage {
  INGESTION = 'ingestion',
  PREPROCESSING = 'preprocessing',
  CLASSIFICATION = 'classification',
  OCR = 'ocr',
  EXTRACTION = 'extraction',
  VALIDATION = 'validation',
  ENRICHMENT = 'enrichment',
  ROUTING = 'routing',
  COMPLETION = 'completion',
}

export enum ExtractionMethod {
  OCR = 'ocr',
  LAYOUT_ANALYSIS = 'layout_analysis',
  TABLE_EXTRACTION = 'table_extraction',
  KEY_VALUE = 'key_value',
  NLP = 'nlp',
  LLM = 'llm',
  TEMPLATE = 'template',
  HYBRID = 'hybrid',
}

export enum ValidationStatus {
  PASSED = 'passed',
  FAILED = 'failed',
  WARNING = 'warning',
  PENDING = 'pending',
  MANUAL_REVIEW = 'manual_review',
}

@Entity('idp_documents')
@Index(['status'])
@Index(['type'])
@Index(['source', 'sourceId'])
@Index(['correlationId'])
@Index(['createdAt'])
export class DocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DocumentType,
  })
  type: DocumentType;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.UPLOADED,
  })
  status: DocumentStatus;

  @Column({ length: 100, nullable: true })
  source: string; // email, api, upload, scanner, webhook

  @Column({ length: 255, nullable: true })
  sourceId: string;

  @Column({ length: 255, nullable: true })
  correlationId: string; // For tracking related documents

  @Column({ type: 'jsonb', nullable: true })
  fileInfo: {
    originalName: string;
    mimeType: string;
    size: number;
    hash: string; // SHA-256
    pages?: number;
    dimensions?: { width: number; height: number };
    encoding?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    provider: 's3' | 'gcs' | 'azure' | 'local';
    bucket: string;
    key: string;
    region?: string;
    cdnUrl?: string;
    signedUrl?: string;
    signedUrlExpiresAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  classification: {
    predictedType: DocumentType;
    confidence: number;
    allPredictions: Array<{ type: DocumentType; confidence: number }>;
    method: 'ml' | 'rule_based' | 'llm' | 'hybrid';
    modelVersion: string;
    classifiedAt: Date;
    verified: boolean;
    verifiedBy?: string;
    verifiedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  preprocessing: {
    steps: Array<{
      name: string;
      status: 'completed' | 'failed' | 'skipped';
      durationMs: number;
      output?: any;
      error?: string;
    }>;
    totalDurationMs: number;
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  ocr: {
    engine: 'tesseract' | 'aws_textract' | 'google_vision' | 'azure_form_recognizer' | 'custom';
    language: string;
    confidence: number;
    pagesProcessed: number;
    totalPages: number;
    text: string;
    layout: Array<{
      page: number;
      blocks: Array<{
        type: 'text' | 'table' | 'figure' | 'form' | 'key_value';
        bbox: [number, number, number, number];
        text?: string;
        confidence: number;
        data?: any;
      }>;
    }>;
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  extraction: {
    method: ExtractionMethod;
    modelVersion: string;
    fields: Array<{
      name: string;
      value: any;
      confidence: number;
      bbox?: [number, number, number, number];
      page?: number;
      dataType: 'string' | 'number' | 'date' | 'currency' | 'percentage' | 'boolean' | 'array' | 'object';
      validationStatus: ValidationStatus;
      validationError?: string;
    }>;
    tables: Array<{
      page: number;
      rows: number;
      columns: number;
      headers: string[];
      data: any[][];
      confidence: number;
    }>;
    keyValuePairs: Array<{
      key: string;
      value: any;
      confidence: number;
      bbox?: [number, number, number, number];
    }>;
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  validation: {
    rules: Array<{
      name: string;
      type: 'required' | 'format' | 'range' | 'cross_field' | 'business_logic' | 'external_lookup';
      status: ValidationStatus;
      message?: string;
      field?: string;
      expectedValue?: any;
      actualValue?: any;
    }>;
    overallStatus: ValidationStatus;
    passedCount: number;
    failedCount: number;
    warningCount: number;
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  enrichment: {
    lookups: Array<{
      field: string;
      source: string;
      matched: boolean;
      enrichedData: Record<string, any>;
      confidence: number;
    }>;
    entityLinking: Array<{
      text: string;
      entityType: string;
      entityId: string;
      confidence: number;
      metadata: Record<string, any>;
    }>;
    nlpAnalysis: {
      language: string;
      entities: Array<{ text: string; type: string; confidence: number }>;
      keyPhrases: string[];
      sentiment?: { score: number; magnitude: number };
      categories?: Array<{ name: string; confidence: number }>;
    };
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  routing: {
    destination: string;
    destinationType: 'system' | 'queue' | 'webhook' | 'email' | 'api' | 'human_review';
    payload: Record<string, any>;
    status: 'pending' | 'delivered' | 'failed';
    deliveredAt?: Date;
    error?: string;
    retryCount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: {
    overallQualityScore: number; // 0-100
    readabilityScore: number;
    completenessScore: number;
    accuracyScore: number;
    consistencyScore: number;
    issues: Array<{
      type: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      location?: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    department?: string;
    projectId?: string;
    businessUnit?: string;
    complianceLabels?: string[];
    retentionDays?: number;
    customFields?: Record<string, any>;
  };

  @Column({ nullable: true })
  processingStartedAt: Date;

  @Column({ nullable: true })
  processingCompletedAt: Date;

  @Column({ name: 'processingDurationMs', nullable: true })
  processingDurationMs: number;

  @Column({ nullable: true })
  currentStage: ProcessingStage;

  @Column({ type: 'jsonb', nullable: true })
  stageHistory: Array<{
    stage: ProcessingStage;
    startedAt: Date;
    completedAt?: Date;
    status: 'completed' | 'failed' | 'skipped';
    durationMs?: number;
    error?: string;
  }>;

  @Column({ default: 0 })
  retryCount: number;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => DocumentProcessingJobEntity, (job) => job.document)
  processingJobs: DocumentProcessingJobEntity[];

  @OneToMany(() => DocumentAnnotationEntity, (annotation) => annotation.document)
  annotations: DocumentAnnotationEntity[];

  @OneToMany(() => DocumentVersionEntity, (version) => version.document)
  versions: DocumentVersionEntity[];
}

@Entity('idp_document_processing_jobs')
@Index(['documentId', 'status'])
@Index(['documentId', 'stage'])
@Index(['status', 'startedAt'])
export class DocumentProcessingJobEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'documentId' })
  documentId: string;

  @Column({ length: 100 })
  stage: ProcessingStage;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled', 'retrying'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ name: 'durationMs', nullable: true })
  durationMs: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ default: 0 })
  retryCount: number;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    cpuUsage?: number;
    memoryUsage?: number;
    networkIO?: number;
    diskIO?: number;
  }

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => DocumentEntity, (doc) => doc.processingJobs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'documentId' })
  document: DocumentEntity;
}

@Entity('idp_document_annotations')
@Index(['documentId', 'page'])
@Index(['documentId', 'annotatorId'])
export class DocumentAnnotationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'documentId' })
  documentId: string;

  @Column({ length: 100 })
  annotatorId: string;

  @Column({ length: 255 })
  annotatorName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  page?: number;

  @Column({ type: 'jsonb' })
  annotation: {
    type: 'highlight' | 'rectangle' | 'polygon' | 'text' | 'sticky_note' | 'stamp' | 'signature' | 'redaction';
    bbox: [number, number, number, number];
    color?: string;
    text?: string;
    metadata?: Record<string, any>;
  }

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    reviewStatus?: 'pending' | 'approved' | 'rejected';
    reviewedBy?: string;
    reviewedAt?: Date;
    tags?: string[];
  }

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => DocumentEntity, (doc) => doc.annotations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'documentId' })
  document: DocumentEntity;
}

@Entity('idp_document_versions')
@Index(['documentId', 'version'])
export class DocumentVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'documentId' })
  documentId: string;

  @Column()
  version: number;

  @Column({ type: 'jsonb' })
  snapshot: Record<string, any>;

  @Column({ length: 100, name: 'createdBy' })
  createdBy: string;

  @Column({ length: 255, name: 'createdByName' })
  createdByName: string;

  @Column({ type: 'text', nullable: true })
  changeDescription: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => DocumentEntity, (doc) => doc.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'documentId' })
  document: DocumentEntity;
}

@Entity('idp_extraction_models')
@Index(['name'], { unique: true })
@Index(['documentType', 'status'])
export class ExtractionModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DocumentType,
  })
  documentType: DocumentType;

  @Column({
    type: 'enum',
    enum: ['layoutlm', 'donut', 'tesseract', 'custom_llm', 'template', 'hybrid'],
  })
  modelType: string;

  @Column({
    type: 'enum',
    enum: ['training', 'validated', 'deployed', 'deprecated', 'failed'],
    default: 'training',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
      description?: string;
      validation?: Record<string, any>;
    }>;
    tables: boolean;
    keyValuePairs: boolean;
    language: string;
    hyperparameters: Record<string, any>;
  }

  @Column({ type: 'jsonb', nullable: true })
  training: {
    datasetSize: number;
    trainTestSplit: number;
    trainingDurationMs: number;
    startedAt: Date;
    completedAt?: Date;
    error?: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  performance: {
    fieldLevelF1: Record<string, number>;
    overallF1: number;
    precision: number;
    recall: number;
    tableExtractionAccuracy?: number;
    keyValueAccuracy?: number;
  }

  @Column({ nullable: true })
  deployedAt: Date;

  @Column({ nullable: true })
  lastRetrainedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    createdBy?: string;
    version?: string;
    tags?: string[];
    documentationUrl?: string;
  }

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('idp_processing_pipelines')
@Index(['name'], { unique: true })
@Index(['status'])
export class ProcessingPipelineEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  stages: Array<{
    name: ProcessingStage;
    enabled: boolean;
    configuration: Record<string, any>;
    timeoutSeconds: number;
    retryPolicy: {
      maxRetries: number;
      backoffMultiplier: number;
      maxBackoffSeconds: number;
    };
    fallbackStage?: string;
  }>;

  @Column({
    type: 'enum',
    enum: ['active', 'inactive', 'draft', 'deprecated'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  triggers: {
    documentTypes: DocumentType[];
    sources: string[];
    metadataFilters: Record<string, any>;
  }

  @Column({ type: 'jsonb', nullable: true })
  routing: {
    defaultDestination: string;
    rules: Array<{
      condition: string;
      destination: string;
      priority: number;
    }>;
  }

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    environment?: string;
    documentationUrl?: string;
  }

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalDocuments: number;
    successRate: number;
    avgProcessingTimeMs: number;
    avgCostPerDocument: number;
  }

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('idp_document_batches')
@Index(['status'])
@Index(['pipelineId', 'createdAt'])
export class DocumentBatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ name: 'pipelineId' })
  pipelineId: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'processing', 'completed', 'failed', 'partial'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    documentId: string;
    status: string;
    error?: string;
  }>;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    total: number;
    completed: number;
    failed: number;
    avgProcessingTimeMs: number;
  }

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}