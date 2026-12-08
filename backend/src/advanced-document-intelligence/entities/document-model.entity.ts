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

export enum ModelType {
  OCR = 'ocr',
  LAYOUT = 'layout',
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  TABLE = 'table',
  FORM = 'form',
  SIGNATURE = 'signature',
  STAMP = 'stamp',
  HANDWRITING = 'handwriting',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ModelFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  ONNX = 'onnx',
  SKLEARN = 'sklearn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CUSTOM = 'custom',
}

@Entity('document_models')
@Index(['intelligenceId', 'status'])
@Index(['organizationId', 'type'])
@Index(['name', 'version'], { unique: true })
export class DocumentModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  intelligenceId: string;

  @ManyToOne(() => AdvancedDocumentIntelligence, (i) => i.models, { onDelete: 'CASCADE' })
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

  @Column({ length: 255 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'simple-enum',
    enum: ModelType,
    default: ModelType.CUSTOM,
  })
  type: ModelType;

  @Column({
    type: 'simple-enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column({
    type: 'simple-enum',
    enum: ModelFramework,
    default: ModelFramework.CUSTOM,
  })
  framework: ModelFramework;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  architecture: {
    baseModel: string | null;
    layers: Array<{ type: string; config: Record<string, unknown> }>;
    inputShape: number[];
    outputShape: number[];
    parameters: number;
    sizeMb: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  training: {
    dataset: {
      train: { documents: number; annotations: number; sizeMb: number };
      validation: { documents: number; annotations: number; sizeMb: number };
      test: { documents: number; annotations: number; sizeMb: number };
    };
    hyperparameters: Record<string, unknown>;
    epochs: number;
    batchSize: number;
    learningRate: number;
    optimizer: string;
    lossFunction: string;
    metrics: string[];
    augmentation: Record<string, unknown>;
    hardware: { gpu: string; memoryGb: number; count: number };
    durationMinutes: number | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  evaluation: {
    accuracy: number | null;
    precision: number | null;
    recall: number | null;
    f1Score: number | null;
    auc: number | null;
    perClassMetrics: Record<string, { precision: number; recall: number; f1: number }>;
    confusionMatrix: number[][] | null;
    evaluatedAt: string | null;
    evaluatedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    endpoint: string | null;
    runtime: 'local' | 'cloud' | 'edge' | 'serverless';
    scaling: { minInstances: number; maxInstances: number; targetCpuPercent: number };
    resources: { cpu: string; memory: string; gpu: string | null };
    healthCheck: { path: string; intervalSeconds: number; timeoutSeconds: number };
    deployedAt: string | null;
    deployedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    totalPredictions: number;
    successfulPredictions: number;
    failedPredictions: number;
    averageLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    throughputRps: number;
    errorRate: number;
    lastPredictedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  drift: {
    monitored: boolean;
    dataDriftScore: number | null;
    conceptDriftScore: number | null;
    lastCheckedAt: string | null;
    alerts: Array<{ type: string; score: number; threshold: number; at: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    parentVersion: string | null;
    changelog: string;
    breakingChanges: boolean;
    deprecated: boolean;
    deprecationDate: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  performanceMetrics: {
    totalProcessed: number;
    averageAccuracy: number;
    averageProcessingTime: number;
    errorCount: number;
    lastUsedAt: string | null;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}