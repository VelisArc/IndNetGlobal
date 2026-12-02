import {
  Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';

export const AGGREGATIONS = ['sum', 'count', 'max', 'last', 'unique_count'] as const;
export type Aggregation = (typeof AGGREGATIONS)[number];

export const BILLING_PERIODS = ['daily', 'weekly', 'monthly'] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

@Entity('usage_meters')
@Check('CHK_usage_meter_aggregation', "aggregation IN ('sum','count','max','last','unique_count')")
@Check('CHK_usage_meter_period', "billing_period IN ('daily','weekly','monthly')")
@Check('CHK_usage_meter_amounts', 'unit_price >= 0 AND quota_per_period >= 0')
@Index('UQ_usage_meter_code', ['organization_id', 'meter_code'], { unique: true })
@Index('IDX_usage_meter_org', ['organization_id', 'is_active'])
export class UsageMeter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  meter_code: string;

  @Column({ length: 240 })
  name: string;

  @Column({ length: 120 })
  event_name: string;

  @Column({ type: 'varchar', length: 16 })
  aggregation: Aggregation;

  @Column({ length: 40, default: 'units' })
  unit: string;

  @Column({ type: 'varchar', length: 12, default: 'monthly' })
  billing_period: BillingPeriod;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quota_per_period: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
