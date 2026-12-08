import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { MLModelVersion } from './ml-model-version.entity';

export enum MLModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  RECOMMENDATION = 'recommendation',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  CUSTOM = 'custom',
}

export enum MLModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  TRAINED = 'trained',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export enum MLFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  HUGGING_FACE = 'hugging_face',
  ONNX = 'onnx',
  CUSTOM = 'custom',
}

@Entity('ml_models')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['modelType', 'status'])
export class MLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: MLModelType })
  modelType: MLModelType;

  @Column({ type: 'enum', enum: MLFramework })
  framework: MLFramework;

  @Column({ type: 'enum', enum: MLModelStatus, default: MLModelStatus.DRAFT })
  status: MLModelStatus;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  modelMetadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputSchema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outputSchema: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  modelPath: string;

  @Column({ type: 'text', nullable: true })
  artifactPath: string;

  @Column({ type: 'bigint', nullable: true })
  modelSizeBytes: number;

  @Column({ type: 'jsonb', nullable: true })
  trainingMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  validationMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  testMetrics: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  deployedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'deployed_by_id' })
  deployedBy: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployedAt: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parentModelId: string;

  @ManyToOne(() => MLModel, { nullable: true })
  @JoinColumn({ name: 'parent_model_id' })
  parentModel: MLModel;

  @OneToMany(() => MLModel, (model) => model.parentModel)
  childModels: MLModel[];

  @OneToMany(() => MLModelVersion, (version) => version.model)
  versions: MLModelVersion[];

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  labels: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  deploymentConfig: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  archivedAt: Date;
}