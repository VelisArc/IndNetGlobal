import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FORECAST_MODELS = ['holt', 'wma'] as const;
export type ForecastModel = (typeof FORECAST_MODELS)[number];

export const FORECAST_GRADES = [
  'insufficient_data',
  'provisional',
  'reliable',
] as const;
export type ForecastGrade = (typeof FORECAST_GRADES)[number];

export const FORECAST_STATUSES = ['fresh', 'stale', 'superseded'] as const;
export type ForecastStatus = (typeof FORECAST_STATUSES)[number];

export interface ForecastPointRecord {
  period: number;
  period_key: string;
  value: number;
  upper: number;
  lower: number;
  seasonal_factor: number;
}

/**
 * One demand forecast for a single inventory item (optionally scoped to a
 * warehouse). Forecasts are immutable once a newer run supersedes them, so the
 * accuracy of a past recommendation can always be reconstructed;
 */
@Entity('demand_forecasts')
@Check(
  'CHK_demand_forecast_model',
  "model IN ('holt','wma')",
)
@Check(
  'CHK_demand_forecast_grade',
  "grade IN ('insufficient_data','provisional','reliable')",
)
@Index('UQ_demand_forecast_item_run', ['organization_id', 'item_id', 'run_id'], {
  unique: true,
})
@Index('IDX_demand_forecasts_org_item', [
  'organization_id',
  'item_id',
  'created_at',
])
export class DemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  item_id: string;

  @Column('uuid', { nullable: true })
  warehouse_id: string | null;

  /** Identifier of the run that produced this forecast (audit correlation). */
  @Column({ length: 60 })
  run_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300, default: '' })
  item_name: string;

  @Column({ type: 'varchar', length: 20, default: 'holt' })
  model: ForecastModel;

  @Column({ type: 'varchar', length: 20, default: 'provisional' })
  grade: ForecastGrade;

  @Column({ type: 'varchar', length: 20, default: 'fresh' })
  status: ForecastStatus;

  @Column({ length: 20, default: 'INR' })
  currency: string;

  /** Number of historical periods fed into the model. */
  @Column({ default: 0 })
  history_periods: number;

  /** Forecast horizon in periods (months). */
  @Column({ default: 6 })
  horizon: number;

  @Column('simple-json', { default: '[]' })
  points: ForecastPointRecord[];

  /** Average base (deseasonalised) demand per period. */
  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  base_demand: number;

  /** Per-period demand standard deviation. */
  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  sigma: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  trend: number;

  /** Seasonal factors per calendar month (12 entries). */
  @Column('simple-json', { nullable: true })
  seasonal_factors: number[] | null;

  @Column('decimal', { precision: 8, scale: 4, default: 1 })
  seasonal_confidence: number;

  /** Hold-out backtest summary captured at run time. */
  @Column('simple-json', { nullable: true })
  backtest: {
    mape: number;
    bias: number;
    hit_rate: number;
    periods: number;
  } | null;

  /** Manually applied adjustment (units per period), layered on the model. */
  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  manual_adjustment: number;

  /** Actual consumption observed (for accuracy calculation) */
  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  actual_consumption: number | null;

  /** Forecast quantity for this period */
  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  forecast_quantity: number | null;

  /** On-hand quantity at forecast time */
  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  on_hand_quantity: number | null;

  /** Forecast date (when this forecast was generated) */
  @Column({ nullable: true })
  forecast_date: Date;

  @Column({ length: 200, default: '' })
  notes: string;

  @Column({ nullable: true })
  run_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
