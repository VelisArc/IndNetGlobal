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

export type AnomalyType = 'spike' | 'drop' | 'deviation' | 'trend_change' | 'pattern_breaking';
export type AnomalySeverity = 'low' | 'medium' | 'high' | 'critical';
export type AnomalyStatus = 'open' | 'confirmed' | 'mitigated' | 'resolved' | 'escalated';

@Entity('ai_performance_anomalies')
@Index(['organization_id', 'anomaly_type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'resolved'])
@Index(['organization_id', 'detected_at'])
@Index(['metric_name'])
export class AiPerformanceAnomaly {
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

  @Column({ type: 'varchar', length: 30 })
  @Index()
  anomaly_type!: string;

  @Column({ type: 'varchar', length: 20 })
  @Index()
  severity!: string;

  @Column({ type: 'timestamp' })
  @Index()
  detected_at!: Date;

  @Column({ type: 'timestamp', nullable: true })
  measured_at?: Date;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  expected_value?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  actual_value!: number;

  @Column({ type: 'decimal', precision: 8, scale: 4 })
  deviation_percent!: number;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  process_id?: string;

  @Column({ type: 'uuid', nullable: true })
  task_id?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reported_by?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to?: string;

  @Column({ type: 'simple-json', nullable: true })
  evidence?: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  @Index()
  resolved!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at?: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes?: string;

  @Column({ type: 'simple-json', nullable: true })
  mitigation_actions?: Array<{
    action: string;
    status: 'pending' | 'in_progress' | 'completed';
    planned_date?: Date;
    completed_date?: Date;
  }>;

  @Column({ type: 'boolean', default: false })
  is_confirmed?: boolean;

  @Column({ type: 'boolean', default: false })
  is_auto_detected?: boolean;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}