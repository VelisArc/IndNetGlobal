import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A process variant — a distinct activity sequence observed across cases —
 * with frequency and timing statistics. Variants reveal the "happy path" and
 * exceptional routes through a process.
 */
@Entity('pm_process_variants')
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'frequency', 'DESC'])
@Index(['created_at'])
export class ProcessVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  model_id: string;

  /**
   * The activity sequence, e.g. ["po.created","po.approved","po.sent","goods.received","invoice.matched","po.paid"].
   */
  @Column('simple-json')
  variant_trace: string[];

  @Column({ type: 'int', default: 0 })
  frequency: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  median_duration_hours: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  p90_duration_hours: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  percent_of_cases: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
