import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ModelEntity } from './model.entity';
import { ModelVersionEntity } from './model-version.entity';
import { ModelDeploymentEntity } from './model-deployment.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum MetricType {
  PERFORMANCE = 'performance',
  LATENCY = 'latency',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  ACCURACY = 'accuracy',
  PRECISION = 'precision',
  RECALL = 'recall',
  F1_SCORE = 'f1_score',
  AUC_ROC = 'auc_roc',
  AUC_PR = 'auc_pr',
  CUSTOM = 'custom',
  BUSINESS = 'business',
  DRIFT = 'drift',
  DATA_QUALITY = 'data_quality',
  RESOURCE = 'resource',
  COST = 'cost',
}

export enum MetricAggregation {
  RAW = 'raw',
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

@Entity('ai_model_metrics')
@Index(['model_id', 'metric_type', 'timestamp'])
@Index(['deployment_id', 'metric_type', 'timestamp'])
@Index(['version_id', 'metric_type', 'timestamp'])
@Index(['organization_id', 'timestamp'])
export class ModelMetricsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => ModelEntity)
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;

  @Column({ type: 'uuid', nullable: true })
  version_id: string;

  @ManyToOne(() => ModelVersionEntity)
  @JoinColumn({ name: 'version_id' })
  version: ModelVersionEntity;

  @Column({ type: 'uuid', nullable: true })
  deployment_id: string;

  @ManyToOne(() => ModelDeploymentEntity, (deployment) => deployment.metrics)
  @JoinColumn({ name: 'deployment_id' })
  deployment: ModelDeploymentEntity;

  @Column({ type: 'varchar', length: 50 })
  metric_type: MetricType;

  @Column({ type: 'varchar', length: 100 })
  metric_name: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit: string;

  @Column({ type: 'varchar', length: 20, default: MetricAggregation.RAW })
  aggregation: MetricAggregation;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  labels: Record<string, string>;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'recorded_at' })
  recorded_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    sample_count?: number;
    min_value?: number;
    max_value?: number;
    std_deviation?: number;
    percentile_50?: number;
    percentile_90?: number;
    percentile_95?: number;
    percentile_99?: number;
    threshold_breached?: boolean;
    threshold_value?: number;
    alert_triggered?: boolean;
    alert_severity?: 'info' | 'warning' | 'critical';
    psi_value?: number;
    ks_value?: number;
    distribution?: Record<string, any>;
    source?: string;
    [key: string]: any;
  };
}