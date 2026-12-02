import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface ItemPolicyOverride {
  item_id: string;
  service_level?: number;
  review_period?: number;
  lead_time?: number;
  sigma_lead_time?: number;
  ordering_cost?: number;
  holding_rate?: number;
  model?: 'holt' | 'wma';
  horizon?: number;
  manual_adjustment?: number;
  enabled?: boolean;
}

/**
 * Organization-level forecasting policy. One row per organization; it is
 * created lazily with safe defaults the first time a workspace touches the
 * forecasting module;
 */
@Entity('forecasting_policies')
@Index('UQ_forecasting_policy_org', ['organization_id'], { unique: true })
export class ForecastingPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Target cycle service level (0.5–0.999). */
  @Column('decimal', { precision: 5, scale: 4, default: 0.95 })
  service_level: number;

  /** Review period in periods (1 = continuous review). */
  @Column({ default: 1 })
  review_period: number;

  /** Forecast horizon in periods. */
  @Column({ default: 6 })
  horizon: number;

  /** Demand history length used to fit the model (periods). */
  @Column({ default: 18 })
  history_window: number;

  /** Fixed cost per purchase order in currency units. */
  @Column('decimal', { precision: 14, scale: 2, default: 500 })
  ordering_cost: number;

  /** Annual carrying cost as a fraction of unit value (0.25 = 25%). */
  @Column('decimal', { precision: 5, scale: 4, default: 0.25 })
  holding_rate: number;

  /** Supplier lead time in periods used when the item has no history. */
  @Column({ default: 1 })
  default_lead_time: number;

  @Column({ default: true })
  auto_recommend: boolean;

  /** Only recommend when projected stock falls below this many cover periods. */
  @Column({ default: 0 })
  min_cover_periods: number;

  /** Skip items whose total history demand is below this threshold. */
  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  min_demand_threshold: number;

  @Column({ default: false })
  paused: boolean;

  @Column('simple-json', { default: '[]' })
  item_overrides: ItemPolicyOverride[];

  @Column({ length: 20, default: 'INR' })
  currency: string;

  @Column({ nullable: true })
  last_sweep_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
