import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  RECOMMENDATION = 'recommendation',
  ANOMALY_DETECTION = 'anomaly_detection',
  NLP = 'nlp',
  TIME_SERIES = 'time_series',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  READY = 'ready',
  DEPLOYED = 'deployed',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum PrivacyLevel {
  DIFFERENTIAL_PRIVACY = 'differential_privacy',
  SECURE_AGGREGATION = 'secure_aggregation',
  HOMOMORPHIC_ENCRYPTION = 'homomorphic_encryption',
  NONE = 'none',
}

@Entity({ name: 'fl_federated_model' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'model_type'])
@Index(['organization_id', 'created_at'])
export class FederatedModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 100, name: 'model_code', unique: true })
  modelCode: string;

  @Column({
    type: 'enum',
    enum: ModelType,
    name: 'model_type',
  })
  modelType: ModelType;

  @Column({
    type: 'enum',
    enum: ModelStatus,
    name: 'status',
    default: ModelStatus.DRAFT,
  })
  status: ModelStatus;

  @Column({ type: 'varchar', length: 100, name: 'algorithm', nullable: true })
  algorithm: string | null;

  @Column({ type: 'jsonb', name: 'hyperparameters', default: '{}' })
  hyperparameters: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'architecture', default: '{}' })
  architecture: Record<string, unknown>;

  @Column({ type: 'text', name: 'model_blob_url', nullable: true })
  modelBlobUrl: string | null;

  @Column({ type: 'varchar', length: 100, name: 'version', nullable: true })
  version: string | null;

  @Column({ type: 'float', name: 'accuracy', default: 0 })
  accuracy: number;

  @Column({ type: 'float', name: 'precision', default: 0 })
  precision: number;

  @Column({ type: 'float', name: 'recall', default: 0 })
  recall: number;

  @Column({ type: 'float', name: 'f1_score', default: 0 })
  f1Score: number;

  @Column({ type: 'float', name: 'loss', default: 0 })
  loss: number;

  @Column({
    type: 'enum',
    enum: PrivacyLevel,
    name: 'privacy_level',
    default: PrivacyLevel.NONE,
  })
  privacyLevel: PrivacyLevel;

  @Column({ type: 'jsonb', name: 'privacy_config', default: '{}' })
  privacyConfig: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'tags', default: '[]' })
  tags: string[];

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @Column({ type: 'varchar', length: 200, name: 'created_by_name', nullable: true })
  createdByName: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
