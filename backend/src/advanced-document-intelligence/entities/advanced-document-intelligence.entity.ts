import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DocumentProcessingJob } from './document-processing-job.entity';
import { DocumentModel } from './document-model.entity';
import { DocumentExtraction } from './document-extraction.entity';
import { DocumentClassification } from './document-classification.entity';
import { DocumentValidation } from './document-validation.entity';

export enum DocumentIntelligenceType {
  OCR = 'ocr',
  IDP = 'idp',
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  VALIDATION = 'validation',
  ENRICHMENT = 'enrichment',
  SUMMARIZATION = 'summarization',
  TRANSLATION = 'translation',
  REDACTION = 'redaction',
  COMPARISON = 'comparison',
  SPLITTING = 'splitting',
  MERGING = 'merging',
  CONVERSION = 'conversion',
  CUSTOM = 'custom',
}

export enum DocumentIntelligenceStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  TRAINING = 'training',
  TESTING = 'testing',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('advanced_document_intelligence')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class AdvancedDocumentIntelligence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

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

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DocumentIntelligenceType,
    default: DocumentIntelligenceType.IDP,
  })
  type: DocumentIntelligenceType;

  @Column({
    type: 'simple-enum',
    enum: DocumentIntelligenceStatus,
    default: DocumentIntelligenceStatus.DRAFT,
  })
  status: DocumentIntelligenceStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    engine: 'tesseract' | 'paddleocr' | 'azure' | 'aws' | 'google' | 'custom';
    languages: string[];
    preprocessing: {
      deskew: boolean;
      denoise: boolean;
      binarize: boolean;
      enhance: boolean;
      crop: boolean;
    };
    postprocessing: {
      spellCheck: boolean;
      formatPreservation: boolean;
      tableExtraction: boolean;
      formExtraction: boolean;
      signatureDetection: boolean;
      stampDetection: boolean;
    };
    confidenceThreshold: number;
    maxPages: number;
    maxFileSizeMb: number;
    supportedFormats: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  model: {
    modelId: string | null;
    modelVersion: string | null;
    customModel: boolean;
    trainingData: {
      documentCount: number;
      annotationCount: number;
      lastTrainedAt: string | null;
      accuracy: number;
      f1Score: number;
    };
    validationSet: {
      documentCount: number;
      accuracy: number;
      f1Score: number;
      lastEvaluatedAt: string | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  extraction: {
    fields: Array<{
      name: string;
      type: 'text' | 'number' | 'date' | 'currency' | 'percentage' | 'boolean' | 'table' | 'list' | 'key_value';
      label: string;
      required: boolean;
      validation: Record<string, unknown>;
      examples: string[];
      location: { page: number; x: number; y: number; width: number; height: number } | null;
    }>;
    tables: Array<{
      name: string;
      columns: Array<{ name: string; type: string; required: boolean }>;
      detectionMode: 'auto' | 'template' | 'ai';
      templateId: string | null;
    }>;
    keyValuePairs: Array<{
      key: string;
      valueType: string;
      required: boolean;
      multiple: boolean;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  classification: {
    categories: Array<{
      id: string;
      name: string;
      description: string;
      keywords: string[];
      sampleDocuments: string[];
      confidenceThreshold: number;
    }>;
    multiLabel: boolean;
    hierarchy: Array<{ parent: string; children: string[] }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  validation: {
    rules: Array<{
      id: string;
      name: string;
      type: 'format' | 'range' | 'cross_field' | 'database' | 'custom';
      field: string;
      condition: string;
      errorMessage: string;
      severity: 'error' | 'warning' | 'info';
    }>;
    databases: Array<{ name: string; connection: string; query: string }>;
    customValidators: Array<{ name: string; code: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  enrichment: {
    enabled: boolean;
    sources: Array<{
      type: 'internal' | 'external' | 'api' | 'database';
      name: string;
      config: Record<string, unknown>;
      fields: string[];
    }>;
    entityResolution: { enabled: boolean; threshold: number };
    sentimentAnalysis: { enabled: boolean; aspects: string[] };
    topicModeling: { enabled: boolean; numTopics: number };
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    storage: Array<{ type: string; config: Record<string, unknown> }>;
    messaging: Array<{ type: string; config: Record<string, unknown> }>;
    workflow: Array<{ type: string; config: Record<string, unknown> }>;
    webhooks: Array<{ url: string; events: string[]; secret: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalDocumentsProcessed: number;
    successfulExtractions: number;
    failedExtractions: number;
    averageProcessingTimeMs: number;
    averageConfidence: number;
    throughputPerHour: number;
    errorRate: number;
    lastProcessedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    currentMonthDocuments: number;
    currentMonthPages: number;
    currentMonthCost: number;
    quotaDocuments: number;
    quotaPages: number;
    quotaCost: number;
  };

  @OneToMany(() => DocumentProcessingJob, (job) => job.intelligence)
  jobs: DocumentProcessingJob[];

  @OneToMany(() => DocumentModel, (model) => model.intelligence)
  models: DocumentModel[];

  @OneToMany(() => DocumentExtraction, (extraction) => extraction.intelligence)
  extractions: DocumentExtraction[];

  @OneToMany(() => DocumentClassification, (classification) => classification.intelligence)
  classifications: DocumentClassification[];

  @OneToMany(() => DocumentValidation, (validation) => validation.intelligence)
  validations: DocumentValidation[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}