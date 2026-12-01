import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type ModelStatus = 'draft' | 'active' | 'archived';

/**
 * A discovered process model — a directly-follows graph plus metadata — built
 * from event logs for a given process scope (e.g. "procure-to-pay").
 */
@Entity('pm_process_models')
@Index(['organization_id', 'process_scope', 'is_active'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class ProcessModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 100 })
  process_scope: string;

  /**
   * Directly-follows graph: adjacency list of activity -> { next activities with counts }.
   * Also persisted as a serialised graph for fast rendering.
   */
  @Column('simple-json')
  directly_follows_graph: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  start_activities: string[];

  @Column({ type: 'simple-json', nullable: true })
  end_activities: string[];

  @Column({ type: 'int', default: 0 })
  case_count: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  median_cycle_time_hours: number;

  @Column({ length: 20, default: 'draft' })
  status: ModelStatus;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: Date, nullable: true })
  discovered_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
