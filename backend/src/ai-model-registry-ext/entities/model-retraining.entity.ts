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

import { ModelEntity } from '../../ai-model-registry/entities/model.entity';

export enum RetrainingTriggerType {
  PERFORMANCE_DEGRADATION = 'performance_degradation',
  DATA_DRIFT = 'data_drift',
  SCHEDULED = 'scheduled',
  MANUAL = 'manual',
  COST_OPTIMIZATION = 'cost_optimization',
  NEW_DATA_AVAILABLE = 'new_data_available',
  BUSINESS_OBJECTIVE_CHANGE = 'business_objective_change',
}

export enum RetrainingStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}

export enum RetrainingStrategy {
  INCREMENTAL = 'incremental',
  FULL = 'full',
  CONTINUOUS = 'continuous',
  FINE_TUNING = 'fine_tuning',
  DISTILLATION = 'distillation',
}

@Entity('model_retraining_jobs')
@Index(['organization_id', 'model_id', 'status'])
export class ModelRetrainingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'uuid', nullable: true })
  parent_job_id: string | null;

  @Column({ type: 'enum', enum: RetrainingTriggerType })
  trigger_type: RetrainingTriggerType;

  @Column({ type: 'enum', enum: RetrainingStatus })
  status: RetrainingStatus;

  @Column({ type: 'enum', enum: RetrainingStrategy })
  strategy: RetrainingStrategy;

  @Column({ type: 'jsonb', nullable: true })
  trigger_config: {
    accuracy_threshold: number;
    drift_threshold: number;
    time_window_hours: number;
    consecutive_failures: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  data_config: {
    start_date: Date;
    end_date: Date;
    sample_size: number;
    sampling_strategy: 'recent' | 'stratified' | 'random';
    feature_selection: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  hyperparameters: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  priority: number;

  @Column({ type: 'timestamp', nullable: true })
  scheduled_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', nullable: true })
  result: {
    new_model_version_id: string;
    metrics_comparison: Record<string, any>;
    improvements: Record<string, number>;
    recommendations: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  allocated_resources: {
    cpu: number;
    memory_gb: number;
    gpu?: number;
    gpu_type?: string;
  };

  @Column({ type: 'int', nullable: true })
  retry_count: number;

  @Column({ type: 'int', nullable: true })
  max_retries: number;

  @Column({ type: 'int', nullable: true })
  estimated_duration_minutes: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_auto_retrain_policy')
@Index(['organization_id', 'model_id'])
export class ModelAutoRetrainPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'jsonb' })
  conditions: {
    accuracy_drop_threshold: number;
    min_accuracy: number;
    data_drift_threshold: number;
    prediction_drift_threshold: number;
    latency_degradation_threshold: number;
    error_rate_threshold: number;
    consecutive_violations: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  training_config: {
    strategy: RetrainingStrategy;
    hyperparameters: Record<string, any>;
    data_window_days: number;
    sample_size: number;
    validation_split: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  cost_constraints: {
    max_budget_usd: number;
    max_duration_hours: number;
    preferred_time_window: {
      start: string;
      end: string;
    };
    resource_limits: {
      max_cpu: number;
      max_memory_gb: number;
      max_gpu: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  notification_config: {
    on_trigger: boolean;
    on_completion: boolean;
    on_failure: boolean;
    channels: string[];
    recipients: string[];
  };

  @Column({ type: 'timestamp', nullable: true })
  last_triggered_at: Date;

  @Column({ type: 'int', nullable: true })
  cooldown_hours: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}