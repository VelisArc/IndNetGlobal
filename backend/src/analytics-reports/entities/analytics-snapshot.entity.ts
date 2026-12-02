import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type AnalyticsMetricCategory = 'sales' | 'procurement' | 'inventory' | 'quality' | 'support' | 'finance' | 'operations';

@Entity('analytics_snapshots')
@Index(['organization_id', 'category', 'metric_name', 'captured_at'])
@Index(['organization_id', 'captured_at'])
export class AnalyticsSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 40 })
  category: AnalyticsMetricCategory = 'sales';

  @Column({ type: 'varchar', length: 100 })
  metric_name!: string;

  @Column({ type: 'float' })
  value!: number;

  @Column({ type: 'varchar', length: 20, default: 'count' })
  unit!: string;

  @Column({ type: 'simple-json', nullable: true })
  dimensions?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  meta?: Record<string, any>;

  @Column({ type: Date })
  captured_at!: Date;

  @CreateDateColumn()
  created_at!: Date;
}
