import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REVENUE_FORECAST_MODEL = [
  'linear_regression',
  'arima',
  'prophet',
  'lstm',
  'ensemble',
  'naive',
  'seasonal_naive',
] as const;
export type RevenueForecastModel = (typeof REVENUE_FORECAST_MODEL)[number];

export const REVENUE_FORECAST_STATUS = [
  'draft',
  'computing',
  'completed',
  'failed',
  'archived',
] as const;
export type RevenueForecastStatus = (typeof REVENUE_FORECAST_STATUS)[number];

export interface RevenueForecastDataPoint {
  period: string;
  actual?: number;
  predicted: number;
  lower_bound: number;
  upper_bound: number;
  confidence_interval: number;
}

export interface RevenueForecastScenario {
  name: string;
  description: string;
  growth_rate_adjustment: number;
  seasonality_multiplier: number;
  risk_factor: number;
  data_points: RevenueForecastDataPoint[];
}

@Entity('revenue_forecasts')
@Index('IDX_revenue_forecasts_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_revenue_forecasts_org_model', ['organization_id', 'model_type'])
export class RevenueForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40 })
  model_type: RevenueForecastModel;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: RevenueForecastStatus;

  @Column({ type: 'simple-json', default: '{}' })
  training_metadata: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  historical_data: RevenueForecastDataPoint[];

  @Column({ type: 'simple-json', default: '[]' })
  scenarios: RevenueForecastScenario[];

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_predicted_revenue: number;

  @Column({ type: Date, nullable: true })
  forecast_start_date: string | null;

  @Column({ type: Date, nullable: true })
  forecast_end_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  model_performance: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
