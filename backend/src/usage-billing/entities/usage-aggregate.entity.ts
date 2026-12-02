import {
  Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';

export const AGGREGATE_STATUSES = ['open', 'closed', 'invoiced'] as const;
export type AggregateStatus = (typeof AGGREGATE_STATUSES)[number];

/** Materialised aggregation window, unique per meter/subject/window. */
@Entity('usage_aggregates')
@Check('CHK_usage_aggregate_status', "status IN ('open','closed','invoiced')")
@Check('CHK_usage_aggregate_values', 'total_quantity >= 0 AND event_count >= 0 AND rated_amount >= 0')
@Index(
  'UQ_usage_aggregate_window',
  ['organization_id', 'meter_id', 'subject_type', 'subject_id', 'window_start'],
  { unique: true },
)
@Index('IDX_usage_aggregate_meter', ['organization_id', 'meter_id', 'window_start'])
export class UsageAggregate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  meter_id: string;

  @Column({ length: 24, default: 'organization' })
  subject_type: string;

  @Column('uuid')
  subject_id: string;

  @Column({ type: Date })
  window_start: Date;

  @Column({ type: Date })
  window_end: Date;

  @Column({ length: 40, default: '' })
  period_label: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_quantity: number;

  @Column({ type: 'integer', default: 0 })
  event_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  overage_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quota: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  rated_amount: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 12, default: 'open' })
  status: AggregateStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
