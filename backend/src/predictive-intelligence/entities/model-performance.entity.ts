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
import { PredictiveModelEntity } from './predictive-model.entity';

export enum PerformancePeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  CUSTOM = 'custom',
}

export enum DriftStatus {
  STABLE = 'stable',
  WARNING = 'warning',
  DRIFT_DETECTED = 'drift_detected',
  SEVERE_DRIFT = 'severe_drift',
}

@Entity('model_performance')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['organization_id', 'drift_status'])
export class ModelPerformanceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'model_id' })
  model_id: string;

  @ManyToOne(() => PredictiveModelEntity, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModelEntity;

  @Column({
    name: 'period_type',
    type: 'enum',
    enum: PerformancePeriod,
  })
  period_type: PerformancePeriod;

  @Column({ name: 'period_start', type: 'date' })
  period_start: Date;

  @Column({ name: 'period_end', type: 'date' })
  period_end: Date;

  @Column({ name: 'total_predictions', type: 'int', default: 0 })
  total_predictions: number;

  @Column({ name: 'successful_predictions', type: 'int', default: 0 })
  successful_predictions: number;

  @Column({ name: 'failed_predictions', type: 'int', default: 0 })
  failed_predictions: number;

  @Column({ name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 3, nullable: true })
  avg_latency_ms: number;

  @Column({ name: 'p50_latency_ms', type: 'decimal', precision: 10, scale: 3, nullable: true })
  p50_latency_ms: number;

  @Column({ name: 'p95_latency_ms', type: 'decimal', precision: 10, scale: 3, nullable: true })
  p95_latency_ms: number;

  @Column({ name: 'p99_latency_ms', type: 'decimal', precision: 10, scale: 3, nullable: true })
  p99_latency_ms: number;

  @Column({ name: 'throughput_per_second', type: 'decimal', precision: 10, scale: 2, nullable: true })
  throughput_per_second: number;

  @Column({ name: 'error_rate', type: 'decimal', precision: 5, scale: 4, default: 0 })
  error_rate: number;

  @Column({ name: 'timeout_rate', type: 'decimal', precision: 5, scale: 4, default: 0 })
  timeout_rate: number;

  @Column({ name: 'drift_status', type: 'enum', enum: DriftStatus, default: DriftStatus.STABLE })
  drift_status: DriftStatus;

  @Column({ name: 'data_drift_score', type: 'decimal', precision: 10, scale: 4, nullable: true })
  data_drift_score: number;

  @Column({ name: 'concept_drift_score', type: 'decimal', precision: 10, scale: 4, nullable: true })
  concept_drift_score: number;

  @Column({ name: 'prediction_drift_score', type: 'decimal', precision: 10, scale: 4, nullable: true })
  prediction_drift_score: number;

  @Column({ name: 'feature_drift_details', type: 'jsonb', default: {} })
  feature_drift_details: Record<string, number>;

  @Column({ name: 'retrain_triggered', default: false })
  retrain_triggered: boolean;

  @Column({ name: 'retrain_reason', nullable: true })
  retrain_reason: string;

  @Column({ name: 'resource_usage', type: 'jsonb', default: {} })
  resource_usage: Record<string, any>;

  @Column({ name: 'cost_per_prediction', type: 'decimal', precision: 10, scale: 6, nullable: true })
  cost_per_prediction: number;

  @Column({ name: 'total_cost', type: 'decimal', precision: 10, scale: 2, nullable: true })
  total_cost: number;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}