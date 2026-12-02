import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export const METRIC_DIMENSION_GRANULARITY = ['hour', 'day', 'week', 'month'] as const;
export type MetricGranularity = (typeof METRIC_DIMENSION_GRANULARITY)[number];

@Entity('command_center_metric_snapshots')
@Index(['organization_id'])
@Index(['metric_name'])
@Index(['module'])
@Index(['recorded_at'])
export class MetricSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 150 })
  metric_name: string;

  @Column({ length: 50, nullable: true })
  module: string | null;

  @Column('decimal', { precision: 18, scale: 4, default: 0 })
  value: number;

  @Column({ length: 20, nullable: true })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  dimension: Record<string, any>;

  @Column({
    type: 'enum',
    enum: METRIC_DIMENSION_GRANULARITY,
    default: 'day',
  })
  granularity: MetricGranularity;

  @Column({ type: Date })
  recorded_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
