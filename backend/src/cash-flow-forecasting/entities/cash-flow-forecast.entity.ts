import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CASH_FLOW_FORECAST_STATUS = [
  'draft',
  'computing',
  'completed',
  'failed',
  'archived',
] as const;
export type CashFlowForecastStatus = (typeof CASH_FLOW_FORECAST_STATUS)[number];

export interface CashFlowDataPoint {
  period: string;
  date: string;
  inflow: number;
  outflow: number;
  net_flow: number;
  cumulative_balance: number;
  predicted: boolean;
  confidence_score: number;
}

export interface CashFlowScenario {
  name: string;
  description: string;
  inflow_adjustment: number;
  outflow_adjustment: number;
  payment_delay_days: number;
  data_points: CashFlowDataPoint[];
}

@Entity('cash_flow_forecasts')
@Index('IDX_cash_flow_forecasts_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_cash_flow_forecasts_org_date', [
  'organization_id',
  'forecast_start_date',
  'forecast_end_date',
])
export class CashFlowForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CashFlowForecastStatus;

  @Column({ type: 'simple-json', default: '[]' })
  historical_data: CashFlowDataPoint[];

  @Column({ type: 'simple-json', default: '[]' })
  scenarios: CashFlowScenario[];

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_predicted_inflow: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_predicted_outflow: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_predicted_cash_flow: number;

  @Column({ type: Date, nullable: true })
  forecast_start_date: string | null;

  @Column({ type: Date, nullable: true })
  forecast_end_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  model_performance: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  liquidity_metrics: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
