import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ModelVersionEntity } from './model-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ArtifactType {
  MODEL_WEIGHTS = 'model_weights',
  MODEL_CONFIG = 'model_config',
  TOKENIZER = 'tokenizer',
  PREPROCESSOR = 'preprocessor',
  POSTPROCESSOR = 'postprocessor',
  FEATURE_STORE = 'feature_store',
  DATASET = 'dataset',
  EVALUATION_REPORT = 'evaluation_report',
  EXPLANATION = 'explanation',
  DOCUMENTATION = 'documentation',
  DOCKERFILE = 'dockerfile',
  REQUIREMENTS = 'requirements',
  CUSTOM = 'custom',
}

export enum ArtifactStorage {
  LOCAL = 'local',
  S3 = 's3',
  GCS = 'gcs',
  AZURE_BLOB = 'azure_blob',
  MLFLOW = 'mlflow',
  WANDB = 'wandb',
  NEPTUNE = 'neptune',
  CUSTOM = 'custom',
}

@Entity('ai_model_artifacts')
@Index(['version_id', 'type'])
@Index(['storage_type', 'storage_path'])
export class ModelArtifactEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  version_id: string;

  @ManyToOne(() => ModelVersionEntity, (version) => version.artifacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'version_id' })
  version: ModelVersionEntity;

  @Column({ type: 'varchar', length: 50 })
  type: ArtifactType;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  storage_type: ArtifactStorage;

  @Column({ type: 'text' })
  storage_path: string;

  @Column({ type: 'bigint', nullable: true })
  file_size_bytes: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  checksum_sha256: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  mime_type: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    dimensions?: number[];
    data_type?: string;
    compression?: string;
    encryption?: boolean;
    version?: string;
    framework_specific?: Record<string, any>;
  };

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  uploaded_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'uploaded_by' })
  uploader: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'int', default: 0 })
  download_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_accessed_at: Date;
}