import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { ModelEntity } from './model.entity';
import { ModelArtifactEntity } from './model-artifact.entity';
import { ModelDeploymentEntity } from './model-deployment.entity';
import { ModelMetricsEntity } from './model-metrics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ModelVersionStatus {
  PENDING = 'pending',
  TRAINING = 'training',
  TRAINED = 'trained',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

@Entity('ai_model_versions')
@Index(['model_id', 'version'], { unique: true })
@Index(['model_id', 'status'])
@Index(['created_by'])
export class ModelVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => ModelEntity, (model) => model.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ type: 'varchar', length: 100 })
  version: string;

  @Column({ type: 'int', default: 1 })
  version_number: number;

  @Column({ type: 'varchar', length: 50, default: ModelVersionStatus.PENDING })
  status: ModelVersionStatus;

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  training_config: {
    dataset_id?: string;
    dataset_version?: string;
    train_split?: number;
    val_split?: number;
    test_split?: number;
    epochs?: number;
    batch_size?: number;
    learning_rate?: number;
    optimizer?: string;
    loss_function?: string;
    early_stopping?: boolean;
    early_stopping_patience?: number;
    distributed_training?: boolean;
    num_workers?: number;
    mixed_precision?: boolean;
    gradient_accumulation_steps?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  training_metrics: {
    train_loss?: number;
    val_loss?: number;
    test_loss?: number;
    train_accuracy?: number;
    val_accuracy?: number;
    test_accuracy?: number;
    custom_metrics?: Record<string, number>;
    epoch_metrics?: any[];
    training_time_seconds?: number;
    peak_memory_mb?: number;
    gpu_utilization?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  evaluation_results: {
    metrics: Record<string, number>;
    confusion_matrix?: number[][];
    roc_auc?: number;
    precision_recall_curve?: any;
    feature_importance?: Record<string, number>;
    prediction_distribution?: any;
    error_analysis?: any;
    fairness_metrics?: Record<string, number>;
    bias_metrics?: Record<string, number>;
    robustness_metrics?: Record<string, number>;
    privacy_metrics?: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data_lineage: {
    dataset_ids: string[];
    dataset_versions: Record<string, string>;
    preprocessing_steps: any[];
    feature_engineering: any[];
    data_quality_checks: Record<string, boolean>;
  };

  @Column({ type: 'jsonb', nullable: true })
  model_artifacts: {
    model_file_path?: string;
    model_file_size?: number;
    model_format?: string;
    checksum?: string;
    additional_files?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  environment: {
    python_version?: string;
    dependencies?: Record<string, string>;
    conda_env?: string;
    docker_image?: string;
    runtime_config?: Record<string, any>;
  };

  @Column({ type: 'text', nullable: true })
  training_logs: string;

  @Column({ type: 'text', nullable: true })
  validation_notes: string;

  @Column({ type: 'uuid', nullable: true })
  parent_version_id: string;

  @ManyToOne(() => ModelVersionEntity)
  @JoinColumn({ name: 'parent_version_id' })
  parent_version: ModelVersionEntity;

  @Column({ type: 'boolean', default: false })
  is_baseline: boolean;

  @Column({ type: 'boolean', default: false })
  is_champion: boolean;

  @Column({ type: 'boolean', default: false })
  is_challenger: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  validated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ type: 'timestamp', nullable: true })
  validated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @OneToMany(() => ModelArtifactEntity, (artifact) => artifact.version)
  artifacts: ModelArtifactEntity[];

  @OneToMany(() => ModelDeploymentEntity, (deployment) => deployment.version)
  deployments: ModelDeploymentEntity[];

  @OneToMany(() => ModelMetricsEntity, (metrics) => metrics.version)
  metrics: ModelMetricsEntity[];

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  custom_metadata: Record<string, any>;

  metadata?: Record<string, any>;
}