import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type MetricType = 'counter' | 'gauge' | 'histogram' | 'rate';
export type Aggregation = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'latest';
export type TimeWindow = '1h' | '24h' | '7d' | '30d' | '90d';

@Entity('operational_metrics')
@Index(['organization_id', 'module'])
@Index(['organization_id', 'is_active'])
export class OperationalMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200, nullable: true })
  display_name: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 60 })
  module: string;

  @Column({ type: 'enum', enum: ['counter', 'gauge', 'histogram', 'rate'], default: 'gauge' })
  metric_type: MetricType;

  @Column({ length: 40, default: 'count' })
  unit: string;

  @Column({ length: 100, nullable: true })
  source_entity: string | null;

  @Column({ length: 200, nullable: true })
  source_field: string | null;

  @Column({ type: 'enum', enum: ['sum', 'avg', 'min', 'max', 'count', 'latest'], default: 'count' })
  aggregation: Aggregation;

  @Column({ type: 'enum', enum: ['1h', '24h', '7d', '30d', '90d'], default: '24h' })
  time_window: TimeWindow;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  filters: Record<string, any> | null;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  target_value: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  warning_threshold: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  critical_threshold: number | null;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
