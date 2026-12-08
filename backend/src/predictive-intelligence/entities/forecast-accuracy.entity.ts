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
import { ForecastEntity } from './forecast.entity';

export enum AccuracyPeriod {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  CUSTOM = 'custom',
}

@Entity('forecast_accuracy')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'forecast_id'])
@Index(['organization_id', 'period_start', 'period_end'])
export class ForecastAccuracyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'model_id' })
  model_id: string;

  @ManyToOne(() => PredictiveModelEntity, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: PredictiveModelEntity;

  @Column({ name: 'forecast_id', nullable: true })
  forecast_id: string;

  @ManyToOne(() => ForecastEntity, { nullable: true })
  @JoinColumn({ name: 'forecast_id' })
  forecast: ForecastEntity;

  @Column({
    name: 'period_type',
    type: 'enum',
    enum: AccuracyPeriod,
  })
  period_type: AccuracyPeriod;

  @Column({ name: 'period_start', type: 'date' })
  period_start: Date;

  @Column({ name: 'period_end', type: 'date' })
  period_end: Date;

  @Column({ name: 'mae', type: 'decimal', precision: 20, scale: 6, nullable: true })
  mae: number;

  @Column({ name: 'mse', type: 'decimal', precision: 20, scale: 6, nullable: true })
  mse: number;

  @Column({ name: 'rmse', type: 'decimal', precision: 20, scale: 6, nullable: true })
  rmse: number;

  @Column({ name: 'mape', type: 'decimal', precision: 10, scale: 4, nullable: true })
  mape: number;

  @Column({ name: 'smape', type: 'decimal', precision: 10, scale: 4, nullable: true })
  smape: number;

  @Column({ name: 'mase', type: 'decimal', precision: 10, scale: 4, nullable: true })
  mase: number;

  @Column({ name: 'r2', type: 'decimal', precision: 10, scale: 4, nullable: true })
  r2: number;

  @Column({ name: 'bias', type: 'decimal', precision: 20, scale: 6, nullable: true })
  bias: number;

  @Column({ name: 'tracking_signal', type: 'decimal', precision: 10, scale: 4, nullable: true })
  tracking_signal: number;

  @Column({ name: 'within_confidence_interval_pct', type: 'decimal', precision: 5, scale: 2, nullable: true })
  within_confidence_interval_pct: number;

  @Column({ name: 'directional_accuracy_pct', type: 'decimal', precision: 5, scale: 2, nullable: true })
  directional_accuracy_pct: number;

  @Column({ name: 'horizon_accuracy', type: 'jsonb', default: {} })
  horizon_accuracy: Record<string, {
    mae: number;
    mape: number;
    rmse: number;
  }>;

  @Column({ name: 'segment_accuracy', type: 'jsonb', default: {} })
  segment_accuracy: Record<string, {
    segment: string;
    mae: number;
    mape: number;
    count: number;
  }>;

  @Column({ name: 'total_forecasts', type: 'int', default: 0 })
  total_forecasts: number;

  @Column({ name: 'accurate_forecasts', type: 'int', default: 0 })
  accurate_forecasts: number;

  @Column({ name: 'over_forecasts', type: 'int', default: 0 })
  over_forecasts: number;

  @Column({ name: 'under_forecasts', type: 'int', default: 0 })
  under_forecasts: number;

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