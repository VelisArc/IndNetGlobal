import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ModelVersionEntity } from './model-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  RECOMMENDATION = 'recommendation',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  MULTIMODAL = 'multimodal',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SCIKIT_LEARN = 'scikit_learn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  ONNX = 'onnx',
  HUGGINGFACE = 'huggingface',
  LANGCHAIN = 'langchain',
  CUSTOM = 'custom',
}

export enum ModelStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  VALIDATING = 'validating',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum ModelVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
}

@Entity('ai_models')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_by'])
export class ModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: ModelType;

  @Column({ type: 'varchar', length: 50 })
  framework: ModelFramework;

  @Column({ type: 'varchar', length: 100, nullable: true })
  framework_version: string;

  @Column({ type: 'varchar', length: 50, default: ModelStatus.DRAFT })
  status: ModelStatus;

  @Column({ type: 'varchar', length: 50, default: ModelVisibility.PRIVATE })
  visibility: ModelVisibility;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    input_schema?: any;
    output_schema?: any;
    feature_requirements?: any[];
    hyperparameters?: Record<string, any>;
    training_config?: any;
    evaluation_metrics?: Record<string, number>;
    resource_requirements?: {
      cpu?: string;
      memory?: string;
      gpu?: string;
      storage?: string;
      latency?: number;
      throughput?: number;
    };
    performance_targets?: {
      latency_ms?: number;
      target_latency_ms?: number;
      target_throughput?: number;
      target_accuracy?: number;
    };
    intended_use?: {
      domain?: string;
      users?: string[];
      out_of_scope?: string[];
      limitations?: string[];
      [key: string]: any;
    };
    monitoring_plan?: Record<string, any>;
    retraining_schedule?: Record<string, any>;
    drift_detection?: Record<string, any>;
    ethical?: {
      fairness_assessed?: boolean;
      bias_tested?: boolean;
      transparency_documented?: boolean;
      [key: string]: any;
    };
    explainability?: {
      supported: boolean;
      methods?: string[];
    };
    fairness?: {
      assessed: boolean;
      metrics?: Record<string, number>;
    };
    bias_mitigation?: {
      applied: boolean;
      techniques?: string[];
    };
    [key: string]: any;
  };

  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    readme?: string;
    api_docs?: string;
    examples?: any[];
    changelog?: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  deleted_at: Date;

  @OneToMany(() => ModelVersionEntity, (version) => version.model)
  versions: ModelVersionEntity[];

  @Column({ type: 'int', default: 0 })
  version_count: number;

  @Column({ type: 'uuid', nullable: true })
  latest_version_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  latest_version_tag: string;

  @Column({ type: 'boolean', default: false })
  is_favorite: boolean;

  @Column({ type: 'int', default: 0 })
  download_count: number;

  @Column({ type: 'int', default: 0 })
  deployment_count: number;

  @Column({ type: 'jsonb', nullable: true })
  governance: {
    approval_required: boolean;
    approved_by?: string;
    approved_at?: Date;
    compliance_checks?: Record<string, boolean>;
    risk_level?: 'low' | 'medium' | 'high' | 'critical';
    data_classification?: 'public' | 'internal' | 'confidential' | 'restricted';
  };
}