import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const METRIC_TYPES = [
  'defect_rate',
  'yield_rate',
  'scrap_rate',
  'rework_rate',
  'ncr_frequency',
  'ncr_severity_index',
  'cycle_time',
  'first_pass_yield',
  'process_capability',
  'cost_of_quality',
  'supplier_quality_score',
  'inspection_pass_rate',
] as const;

export type MetricType = (typeof METRIC_TYPES)[number];

@Index('IDX_quality_metrics_org_type_date', ['organization_id', 'metric_type', 'date'])
@Index('IDX_quality_metrics_product', ['organization_id', 'product_id'])
@Entity('quality_metrics')
export class QualityMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  metric_type: MetricType;

  @Column({ length: 200 })
  metric_name: string;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  value: number;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  upper_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  lower_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  target_value: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  tolerance: number | null;

  @Column({ length: 120, nullable: true })
  product_id: string | null;

  @Column({ length: 120, nullable: true })
  product_sku: string | null;

  @Column({ length: 300, nullable: true })
  product_name: string | null;

  @Column({ length: 120, nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, nullable: true })
  supplier_name: string | null;

  @Column({ length: 120, nullable: true })
  location_id: string | null;

  @Column({ length: 300, nullable: true })
  location_name: string | null;

  @Column({ type: 'simple-json', nullable: true })
  dimensions: Record<string, any> | null;

  @Column({ nullable: true })
  sample_size: number | null;

  @Column({ nullable: true })
  units: string | null;

  @Column({ default: 0 })
  is_anomaly: boolean;

  @Column({ nullable: true })
  anomaly_score: number | null;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[] | null;

  @Column({ nullable: true })
  created_by_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}