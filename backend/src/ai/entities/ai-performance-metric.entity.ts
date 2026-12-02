import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('ai_performance_metrics')
@Index(['organization_id', 'metric_name'])
@Index(['organization_id', 'measured_at'])
@Index(['process_id', 'measured_at'])
export class AiPerformanceMetric {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 200 })
  @Index()
  metric_name!: string;

  @Column({ type: 'varchar', length: 20 })
  metric_type!: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  value!: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit?: string;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  baseline_value?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  target_value?: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, nullable: true })
  deviation_percent?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  confidence_interval_lower?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  confidence_interval_upper?: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  process_id?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  task_id?: string;

  @Column({ type: 'timestamp' })
  @Index()
  measured_at!: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  aggregation_period?: string;

  @Column({ type: 'boolean', default: false })
  is_anomaly?: boolean;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}