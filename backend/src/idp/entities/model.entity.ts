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

export enum ModelType {
  CLASSIFICATION = 'classification',
  EXTRACTION = 'extraction',
  TABLE_EXTRACTION = 'table_extraction',
  KEY_VALUE_EXTRACTION = 'key_value_extraction',
  LAYOUT_ANALYSIS = 'layout_analysis',
  SIGNATURE_DETECTION = 'signature_detection',
  LOGO_DETECTION = 'logo_detection',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  PYTORCH = 'pytorch',
  TENSORFLOW = 'tensorflow',
  ONNX = 'onnx',
  TENSORRT = 'tensorrt',
  HUGGINGFACE = 'huggingface',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum ModelVersion {
  V1 = 'v1',
  V2 = 'v2',
  V3 = 'v3',
  LATEST = 'latest',
}

@Entity('idp_models')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
export class IDPModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ModelType,
  })
  type: ModelType;

  @Column({
    type: 'enum',
    enum: ModelFramework,
    default: ModelFramework.PYTORCH,
  })
  framework: ModelFramework;

  @Column({ length: 100, nullable: true })
  base_model: string; // e.g., 'microsoft/layoutlmv3-base'

  @Column({ length: 50, nullable: true })
  version: string;

  @Column({
    type: 'enum',
    enum: ModelStatus,
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column('simple-json', { nullable: true })
  labels: string[]; // For classification/extraction models

  @Column('simple-json')
  training_config: {
    epochs: number;
    batch_size: number;
    learning_rate: number;
    optimizer: string;
    scheduler?: string;
    augmentation?: Record<string, any>;
    early_stopping_patience?: number;
  };

  @Column('simple-json', { nullable: true })
  dataset_config: {
    train_split: number;
    val_split: number;
    test_split: number;
    train_dataset_id?: string;
    val_dataset_id?: string;
    test_dataset_id?: string;
  };

  @Column('simple-json', { nullable: true })
  preprocessing: {
    resize?: { width: number; height: number };
    normalize?: { mean: number[]; std: number[] };
    augmentations?: string[];
  };

  // Training Metrics
  @Column({ type: 'int', default: 0 })
  training_samples: number;

  @Column({ type: 'int', default: 0 })
  validation_samples: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  train_loss: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  val_loss: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  accuracy: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  f1_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  precision: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  recall: number;

  @Column('simple-json', { nullable: true })
  per_class_metrics: Record<string, {
    precision: number;
    recall: number;
    f1: number;
    support: number;
  }>;

  @Column('simple-json', { nullable: true })
  confusion_matrix: number[][];

  // Deployment
  @Column({ nullable: true })
  endpoint_url: string;

  @Column({ type: 'int', nullable: true })
  max_batch_size: number;

  @Column({ type: 'int', nullable: true })
  timeout_ms: number;

  @Column({ type: 'int', default: 1 })
  replicas: number;

  @Column('simple-json', { nullable: true })
  resource_requirements: {
    cpu: string;
    memory: string;
    gpu?: string;
  };

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ type: 'int', default: 0 })
  inference_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_latency_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  error_rate: number;

  @Column({ nullable: true })
  last_inference_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface ModelCreateRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: ModelType;
  framework?: ModelFramework;
  base_model?: string;
  labels?: string[];
  training_config: IDPModel['training_config'];
  dataset_config: IDPModel['dataset_config'];
  preprocessing?: IDPModel['preprocessing'];
}

export interface ModelTrainingRequest {
  model_id: string;
  train_dataset_id: string;
  val_dataset_id?: string;
  epochs?: number;
  batch_size?: number;
  learning_rate?: number;
}

export interface ModelInferenceRequest {
  model_id: string;
  inputs: Array<{
    document_id?: string;
    image_data?: string; // base64
    file_url?: string;
  }>;
  parameters?: Record<string, any>;
}

export interface ModelInferenceResult {
  model_id: string;
  predictions: Array<{
    input_index: number;
    results: any;
    confidence: number;
    latency_ms: number;
  }>;
}
