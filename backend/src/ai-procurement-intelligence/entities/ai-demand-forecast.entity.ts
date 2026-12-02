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
import { Organization } from '../../iam/entities/organization.entity';

export enum ForecastMethod {
  ARIMA = 'arima',
  PROPHET = 'prophet',
  LSTM = 'lstm',
  XGBOOST = 'xgboost',
  HOLT_WINTERS = 'holt_winters',
  MOVING_AVERAGE = 'moving_average',
  ENSEMBLE = 'ensemble',
}

export enum ForecastGranularity {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
}

export enum ForecastStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('ai_demand_forecasts')
@Index(['organizationId', 'productId', 'status'])
@Index(['organizationId', 'categoryId', 'forecastDate'])
@Index(['organizationId', 'method', 'status'])
export class AiDemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'product_id', nullable: true })
  productId: string;

  @Column({ name: 'category_id', nullable: true })
  categoryId: string;

  @Column({ name: 'supplier_id', nullable: true })
  supplierId: string;

  @Column({ name: 'warehouse_id', nullable: true })
  warehouseId: string;

  @Column({
    type: 'enum',
    enum: ForecastMethod,
  })
  method: ForecastMethod;

  @Column({
    type: 'enum',
    enum: ForecastGranularity,
    default: ForecastGranularity.MONTHLY,
  })
  granularity: ForecastGranularity;

  @Column({ name: 'forecast_date', type: Date })
  forecastDate: Date;

  @Column({ name: 'forecast_horizon', default: 12 })
  forecastHorizon: number;

  @Column('decimal', { precision: 15, scale: 4, nullable: true })
  predictedQuantity: number;

  @Column('decimal', { precision: 15, scale: 4, nullable: true })
  lowerBound: number;

  @Column('decimal', { precision: 15, scale: 4, nullable: true })
  upperBound: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  confidenceInterval: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  mape: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  rmse: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  mae: number;

  @Column('jsonb', { nullable: true })
  modelParameters: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  featureImportance: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  seasonalityComponents: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  trendComponents: Record<string, unknown>;

  @Column('jsonb', { nullable: true })
  actualVsPredicted: Record<string, unknown>[];

  @Column('jsonb', { nullable: true })
  anomalies: Record<string, unknown>[];

  @Column({
    type: 'enum',
    enum: ForecastStatus,
    default: ForecastStatus.PENDING,
  })
  status: ForecastStatus;

  @Column('text', { nullable: true })
  errorMessage: string;

  @Column({ name: 'trained_at', nullable: true })
  trainedAt: Date;

  @Column({ name: 'training_duration_ms', nullable: true })
  trainingDurationMs: number;

  @Column({ name: 'data_points_used', nullable: true })
  dataPointsUsed: number;

  @Column({ name: 'generated_by', nullable: true })
  generatedBy: string;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
