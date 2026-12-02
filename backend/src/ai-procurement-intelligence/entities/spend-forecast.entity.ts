import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum ForecastModel {
  ARIMA = 'arima',
  PROPHET = 'prophet',
  HOLT_WINTERS = 'holt_winters',
  LINEAR_REGRESSION = 'linear_regression',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  ENSEMBLE = 'ensemble',
  NEURAL_NETWORK = 'neural_network',
}

export enum ForecastHorizon {
  SHORT_TERM = 'short_term',
  MEDIUM_TERM = 'medium_term',
  LONG_TERM = 'long_term',
}

export enum ForecastStatus {
  GENERATED = 'generated',
  VALIDATED = 'validated',
  APPROVED = 'approved',
  IN_USE = 'in_use',
  ARCHIVED = 'archived',
  SUPERSEDED = 'superseded',
}

@Entity('ai_spend_forecasts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'forecast_period_start'])
export class SpendForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'product_id', type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'model', type: 'simple-enum', enum: ForecastModel })
  model: ForecastModel;

  @Column({ name: 'horizon', type: 'simple-enum', enum: ForecastHorizon })
  horizon: ForecastHorizon;

  @Column({ name: 'status', type: 'simple-enum', enum: ForecastStatus, default: ForecastStatus.GENERATED })
  status: ForecastStatus;

  @Column({ name: 'forecast_period_start', type: Date })
  forecast_period_start: Date;

  @Column({ name: 'forecast_period_end', type: Date })
  forecast_period_end: Date;

  @Column({ name: 'training_period_start', type: Date })
  training_period_start: Date;

  @Column({ name: 'training_period_end', type: Date })
  training_period_end: Date;

  @Column({ name: 'forecast_frequency', type: 'varchar', length: 20, default: 'monthly' })
  forecast_frequency: string;

  @Column({ name: 'predicted_values', type: 'simple-json', default: '[]' })
  predicted_values: any[];

  @Column({ name: 'lower_bounds', type: 'simple-json', default: '[]' })
  lower_bounds: any[];

  @Column({ name: 'upper_bounds', type: 'simple-json', default: '[]' })
  upper_bounds: any[];

  @Column({ name: 'confidence_intervals', type: 'simple-json', default: '[]' })
  confidence_intervals: any[];

  @Column({ name: 'total_predicted_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_predicted_spend: number;

  @Column({ name: 'mape', type: 'decimal', precision: 5, scale: 2, nullable: true })
  mape: number;

  @Column({ name: 'rmse', type: 'decimal', precision: 18, scale: 4, nullable: true })
  rmse: number;

  @Column({ name: 'mae', type: 'decimal', precision: 18, scale: 4, nullable: true })
  mae: number;

  @Column({ name: 'bias', type: 'decimal', precision: 10, scale: 4, nullable: true })
  bias: number;

  @Column({ name: 'model_parameters', type: 'simple-json', default: '{}' })
  model_parameters: Record<string, any>;

  @Column({ name: 'feature_importance', type: 'simple-json', default: '{}' })
  feature_importance: Record<string, any>;

  @Column({ name: 'seasonality_detected', type: 'boolean', default: false })
  seasonality_detected: boolean;

  @Column({ name: 'trend_detected', type: 'boolean', default: false })
  trend_detected: boolean;

  @Column({ name: 'trend_direction', type: 'varchar', length: 20, nullable: true })
  trend_direction: string;

  @Column({ name: 'trend_strength', type: 'decimal', precision: 5, scale: 4, nullable: true })
  trend_strength: number;

  @Column({ name: 'drivers', type: 'simple-json', default: '[]' })
  drivers: any[];

  @Column({ name: 'scenarios', type: 'simple-json', default: '{}' })
  scenarios: Record<string, any>;

  @Column({ name: 'validated_by', type: 'uuid', nullable: true })
  validated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ name: 'validated_at', type: Date, nullable: true })
  validated_at: Date;

  @Column({ name: 'validation_notes', type: 'text', nullable: true })
  validation_notes: string;

  @Column({ name: 'accuracy_tracking', type: 'simple-json', default: '[]' })
  accuracy_tracking: any[];

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}
