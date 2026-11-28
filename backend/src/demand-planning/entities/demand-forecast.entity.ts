import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum ForecastMethod {
  MOVING_AVERAGE = 'moving_average',
  WEIGHTED_MOVING_AVERAGE = 'weighted_moving_average',
  EXPONENTIAL_SMOOTHING = 'exponential_smoothing',
  HOLT_WINTERS = 'holt_winters',
  ARIMA = 'arima',
  PROPHET = 'prophet',
  MACHINE_LEARNING = 'machine_learning',
  MANUAL = 'manual',
  SEASONAL_DECOMPOSITION = 'seasonal_decomposition',
  REGRESSION = 'regression',
  ENSEMBLE = 'ensemble',
}

export enum ForecastStatus {
  DRAFT = 'draft',
  GENERATED = 'generated',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ForecastHorizon {
  SHORT_TERM = 'short_term',
  MEDIUM_TERM = 'medium_term',
  LONG_TERM = 'long_term',
}

@Entity('digital_twin_demand_forecasts')
@Index(['organization_id', 'forecast_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'method'])
@Index(['organization_id', 'forecast_start_date'])
export class DemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  forecast_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ForecastMethod,
    default: ForecastMethod.MOVING_AVERAGE,
  })
  method: ForecastMethod;

  @Column({
    type: 'enum',
    enum: ForecastStatus,
    default: ForecastStatus.DRAFT,
  })
  status: ForecastStatus;

  @Column({
    type: 'enum',
    enum: ForecastHorizon,
    default: ForecastHorizon.MEDIUM_TERM,
  })
  horizon: ForecastHorizon;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  warehouse_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  warehouse_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'date' })
  @Index()
  forecast_start_date: Date;

  @Column({ type: 'date' })
  forecast_end_date: Date;

  @Column({ type: 'int', default: 12 })
  forecast_periods: number;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  period_type: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 95.00 })
  confidence_level: number;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  model_metrics: {
    mae?: number;
    mape?: number;
    rmse?: number;
    r2?: number;
    bias?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  historical_data: Array<{
    period: string;
    actual: number;
    forecast?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  forecast_data: Array<{
    period: string;
    forecast: number;
    lower_bound?: number;
    upper_bound?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  seasonality: {
    has_seasonality: boolean;
    period?: number;
    strength?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  trend: {
    has_trend: boolean;
    direction?: 'increasing' | 'decreasing' | 'stable';
    strength?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  generated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'generated_by_id' })
  generated_by: User;

  @Column({ type: 'timestamp', nullable: true })
  generated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get total_forecast(): number {
    if (!this.forecast_data) return 0;
    return this.forecast_data.reduce((sum, d) => sum + (d.forecast || 0), 0);
  }

  get average_forecast(): number {
    if (!this.forecast_data || this.forecast_data.length === 0) return 0;
    return this.total_forecast / this.forecast_data.length;
  }

  get accuracy(): number | null {
    if (!this.model_metrics || this.model_metrics.mape === undefined) return null;
    return 100 - this.model_metrics.mape;
  }
}
