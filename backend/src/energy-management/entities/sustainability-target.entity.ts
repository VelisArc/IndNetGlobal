import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Sustainability / carbon reduction targets set by an organization, with
 * progress tracking against actual emissions.
 */
@Entity('sustainability_targets')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'target_type'])
export class SustainabilityTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Target type: 'carbon_reduction', 'energy_reduction', 'renewable_share'. */
  @Column({ length: 50 })
  target_type: string;

  /** Target value (e.g. 40 for 40% reduction). */
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  target_value: number;

  /** Unit: 'percent', 'tons_co2e', 'mwh'. */
  @Column({ length: 30 })
  unit: string;

  /** Baseline period start. */
  @Column({ type: Date })
  baseline_start: Date;

  /** Baseline period end. */
  @Column({ type: Date })
  baseline_end: Date;

  /** Target achievement deadline. */
  @Column({ type: Date })
  target_date: Date;

  @Column({ length: 50, default: 'active' })
  status: string; // active, achieved, missed, archived

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
