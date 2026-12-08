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

export enum ForecastType {
  POINT = 'point',
  INTERVAL = 'interval',
  PROBABILISTIC = 'probabilistic',
  SCENARIO = 'scenario',
}

export enum ForecastHorizon {
  SHORT_TERM = 'short_term',
  MEDIUM_TERM = 'medium_term',
  LONG_TERM = 'long_term',
  REAL_TIME = 'real_time',
}

export enum ForecastStatus {
  GENERATED = 'generated',
  VALIDATED = 'validated',
  ACTED_UPON = 'acted_upon',
  EXPIRED = 'expired',
  SUPERSEDED = 'superseded',
}

@Entity('forecasts')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['organization_id', 'forecast_for_start', 'forecast_for_end'])
@Index(['organization_id', 'status'])
export class ForecastEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'model_id' })
  model_id: string;

  @ManyToOne(() => PredictiveModelEntity, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModelEntity;

  @Column({ name: 'entity_type', length: 100 })
  entity_type: string;

  @Column({ name: 'entity_id' })
  entity_id: string;

  @Column({ name: 'entity_name', length: 300, nullable: true })
  entity_name: string;

  @Column({
    name: 'forecast_type',
    type: 'enum',
    enum: ForecastType,
    default: ForecastType.POINT,
  })
  forecast_type: ForecastType;

  @Column({
    name: 'horizon',
    type: 'enum',
    enum: ForecastHorizon,
    default: ForecastHorizon.SHORT_TERM,
  })
  horizon: ForecastHorizon;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ForecastStatus,
    default: ForecastStatus.GENERATED,
  })
  status: ForecastStatus;

  @Column({ name: 'forecast_for_start', type: 'timestamptz' })
  forecast_for_start: Date;

  @Column({ name: 'forecast_for_end', type: 'timestamptz' })
  forecast_for_end: Date;

  @Column({ name: 'generated_at', type: 'timestamptz' })
  generated_at: Date;

  @Column({ name: 'point_forecast', type: 'jsonb', nullable: true })
  point_forecast: Record<string, number>;

  @Column({ name: 'lower_bound', type: 'jsonb', nullable: true })
  lower_bound: Record<string, number>;

  @Column({ name: 'upper_bound', type: 'jsonb', nullable: true })
  upper_bound: Record<string, number>;

  @Column({ name: 'confidence_level', type: 'decimal', precision: 5, scale: 2, default: 95 })
  confidence_level: number;

  @Column({ name: 'probabilistic_forecast', type: 'jsonb', nullable: true })
  probabilistic_forecast: Record<string, any>;

  @Column({ name: 'scenarios', type: 'jsonb', default: [] })
  scenarios: Array<{
    name: string;
    probability: number;
    values: Record<string, number>;
  }>;

  @Column({ name: 'trend', type: 'jsonb', nullable: true })
  trend: Record<string, 'increasing' | 'decreasing' | 'stable'>;

  @Column({ name: 'seasonality', type: 'jsonb', nullable: true })
  seasonality: Record<string, any>;

  @Column({ name: 'change_points', type: 'jsonb', default: [] })
  change_points: Array<{ timestamp: Date; description: string; impact: number }>;

  @Column({ name: 'anomalies', type: 'jsonb', default: [] })
  anomalies: Array<{ timestamp: Date; expected: number; actual: number; severity: string }>;

  @Column({ name: 'actual_values', type: 'jsonb', nullable: true })
  actual_values: Record<string, number>;

  @Column({ name: 'accuracy_metrics', type: 'jsonb', nullable: true })
  accuracy_metrics: Record<string, number>;

  @Column({ name: 'validated_at', type: 'timestamptz', nullable: true })
  validated_at: Date;

  @Column({ name: 'validated_by', nullable: true })
  validated_by: string;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}