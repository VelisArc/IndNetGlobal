import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RevenueForecast } from './revenue-forecast.entity';

export const REVENUE_SCENARIO_TYPE = [
  'conservative',
  'base',
  'optimistic',
  'stress_test',
  'custom',
] as const;
export type RevenueScenarioType = (typeof REVENUE_SCENARIO_TYPE)[number];

@Entity('revenue_forecast_scenarios')
@Index('IDX_revenue_scenarios_forecast', ['revenue_forecast_id'])
@Index('IDX_revenue_scenarios_org_type', [
  'organization_id',
  'scenario_type',
])
export class RevenueForecastScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  revenue_forecast_id: string;

  @ManyToOne(() => RevenueForecast, (f) => f.scenarios, { onDelete: 'CASCADE' })
  forecast: RevenueForecast;

  @Column({ type: 'varchar', length: 40 })
  scenario_type: RevenueScenarioType;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  growth_rate_adjustment: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  seasonality_multiplier: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  risk_factor: number;

  @Column({ type: 'simple-json', default: '[]' })
  data_points: any[];

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_predicted_revenue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  probability_weight: number;

  @Column({ type: 'simple-json', default: '{}' })
  assumptions: Record<string, unknown>;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
