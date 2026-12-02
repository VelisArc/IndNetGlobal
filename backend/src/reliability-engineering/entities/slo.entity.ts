import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/** What the SLO actually measures. */
export type SloKind = 'availability' | 'latency' | 'error_rate' | 'throughput' | 'saturation';

/** Rolling window the objective is evaluated over. */
export type SloWindow = '1h' | '6h' | '24h' | '7d' | '28d' | '30d';

/** Comparison used to decide whether an observation is good. */
export type SloComparison = 'lte' | 'gte';

/** Operators compute `good / total` or `fast / total` for availability/latency SLIs. */
export type SliAggregation = 'ratio' | 'percentile' | 'mean';

/**
 * A Service Level Objective plus its derived error budget.
 *
 * `good_events` / `total_events` are the rolling SLI counters that the service
 * appends to; the error budget is `1 - (good/total) - objective`, i.e. how much
 * unreliability is left before the target is breached.
 */
@Entity('reliability_slos')
@Index(['organization_id', 'service_name', 'window'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class Slo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Owning service / deployable, e.g. "order-api". */
  @Column({ length: 120 })
  service_name: string;

  /** User journey or operation this objective protects, e.g. "checkout.submit". */
  @Column({ length: 160 })
  sli_name: string;

  @Column({ length: 20 })
  kind: SloKind;

  @Column({ length: 20 })
  window: SloWindow;

  @Column({ length: 10 })
  comparison: SloComparison;

  @Column({ length: 20 })
  aggregation: SliAggregation;

  /** Target as a ratio for availability/error-rate, or as ms for latency. */
  @Column({ type: 'decimal', precision: 12, scale: 6 })
  target: number;

  /** Rolling observations used to compute the realised SLI. */
  @Column({ type: 'int', default: 0 })
  good_events: number;

  @Column({ type: 'int', default: 0 })
  total_events: number;

  /** Percentage of the total window that is still allowed to fail. */
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  error_budget_remaining: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, nullable: true })
  realised_value: number;

  /** Burn rate: observed failure rate divided by the budgeted failure rate. */
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  burn_rate: number;

  @Column({ length: 20, default: 'healthy' })
  status: 'healthy' | 'at_risk' | 'breached' | 'frozen';

  /** Last time a burn-rate alert fired, so alerts do not repeat every tick. */
  @Column({ type: Date, nullable: true })
  last_alerted_at: Date;

  @Column({ type: Date, nullable: true })
  window_started_at: Date;

  @Column({ type: Date, nullable: true })
  last_evaluated_at: Date;

  @Column({ length: 500, nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}