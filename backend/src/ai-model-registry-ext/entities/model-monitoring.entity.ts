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

export enum MonitoringStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  DEGRADED = 'degraded',
}

export enum DataType {
  TABULAR = 'tabular',
  TEXT = 'text',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  TIME_SERIES = 'time_series',
  MULTIMODAL = 'multimodal',
}

export enum MetricAggregationMode {
  REAL_TIME = 'real_time',
  BATCHED = 'batched',
  SAMPLED = 'sampled',
}

@Entity('model_monitoring_config')
@Index(['organization_id', 'model_id'])
export class ModelMonitoringConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'enum', enum: DataType, array: true })
  data_types: DataType[];

  @Column({ type: 'enum', enum: MonitoringStatus, default: MonitoringStatus.ACTIVE })
  status: MonitoringStatus;

  @Column({ type: 'jsonb', nullable: true })
  alerting_config: {
    enabled: boolean;
    channels: string[];
    thresholds: {
      accuracy_drop: number;
      latency_increase: number;
      error_rate_spike: number;
      drift_threshold: number;
    };
    cooldown_minutes: number;
  };

  @Column({ type: 'enum', enum: MetricAggregationMode, default: MetricAggregationMode.REAL_TIME })
  aggregation_mode: MetricAggregationMode;

  @Column({ type: 'int', nullable: true })
  sampling_rate: number; // 0-100 for sampling

  @Column({ type: 'timestamp', nullable: true })
  last_check_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_check_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  custom_metrics: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_performance_snapshot')
@Index(['organization_id', 'model_id', 'timestamp'])
export class ModelPerformanceSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'jsonb' })
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    auc_roc: number;
    mse: number;
    rmse: number;
    mae: number;
    latency_ms: number;
    throughput_rps: number;
    error_rate: number;
    prediction_distribution?: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  data_drift_metrics: {
    feature_drift_detected: boolean[];
    statistical_tests: Record<string, { statistic: number; p_value: number; drift_detected: boolean }>;
    population_stability_index: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  input_features: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_samples: string[];

  @Column({ type: 'int', nullable: true })
  sample_count: number;

  @CreateDateColumn()
  created_at: Date;
}