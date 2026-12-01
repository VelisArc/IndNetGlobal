import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type BottleneckSeverity = 'low' | 'medium' | 'high' | 'critical';

/**
 * A detected bottleneck — a transition between two activities where cases wait
 * longer than expected — with severity and case impact.
 */
@Entity('pm_process_bottlenecks')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'activity_from', 'activity_to'])
@Index(['created_at'])
export class ProcessBottleneck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  model_id: string;

  @Column({ length: 100 })
  activity_from: string;

  @Column({ length: 100 })
  activity_to: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  median_wait_time_hours: number;

  @Column({ type: 'int', default: 0 })
  case_count: number;

  @Column({ length: 20, default: 'medium' })
  severity: BottleneckSeverity;

  @Column({ type: 'text', nullable: true })
  root_cause_hint: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  improvement_potential_hours: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
