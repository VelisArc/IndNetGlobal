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
import { ModelEntity } from './model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelVersionEntity } from './model-version.entity';

export enum ExperimentStatus {
  CREATED = 'created',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  STOPPED = 'stopped',
  ARCHIVED = 'archived',
}

export enum ExperimentType {
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  ARCHITECTURE_SEARCH = 'architecture_search',
  DATA_AUGMENTATION = 'data_augmentation',
  FEATURE_ENGINEERING = 'feature_engineering',
  ENSEMBLE = 'ensemble',
  DISTILLATION = 'distillation',
  QUANTIZATION = 'quantization',
  PRUNING = 'pruning',
  TRANSFER_LEARNING = 'transfer_learning',
  FEW_SHOT = 'few_shot',
  PROMPT_ENGINEERING = 'prompt_engineering',
  RAG_CONFIGURATION = 'rag_configuration',
  AGENT_WORKFLOW = 'agent_workflow',
  CUSTOM = 'custom',
}

@Entity('ai_model_experiments')
@Index(['model_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['created_by'])
export class ModelExperimentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: ExperimentType;

  @Column({ type: 'varchar', length: 50, default: ExperimentStatus.CREATED })
  status: ExperimentStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    search_space?: Record<string, any>;
    algorithm?: string;
    algorithm_config?: Record<string, any>;
    max_trials?: number;
    max_parallel_trials?: number;
    max_duration_hours?: number;
    early_stopping?: {
      enabled: boolean;
      metric?: string;
      patience?: number;
      min_delta?: number;
    };
    resource_budget?: {
      cpu_hours?: number;
      gpu_hours?: number;
      memory_gb_hours?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  base_version: {
    version_id: string;
    version_tag: string;
    metrics: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  best_trial: {
    trial_id: string;
    parameters: Record<string, any>;
    metrics: Record<string, number>;
    artifacts: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  trials_summary: {
    total: number;
    completed: number;
    failed: number;
    running: number;
    best_metrics: Record<string, number>;
    worst_metrics: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    leaderboard: any[];
    parameter_importance: Record<string, number>;
    correlation_matrix: Record<string, Record<string, number>>;
    convergence_plot: any;
    pareto_frontier: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  winning_version_id: string;

  @ManyToOne(() => ModelVersionEntity)
  @JoinColumn({ name: 'winning_version_id' })
  winning_version: ModelVersionEntity;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  custom_metadata: Record<string, any>;
}