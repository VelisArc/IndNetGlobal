import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A single measured observation on a control chart.
 *
 * For variable charts `value` is the measured characteristic. For attribute
 * charts (`c`, `u`, `p`, `np`) `value` holds the defect count and
 * `units_inspected` holds the number of inspected units for the subgroup.
 */
@Entity('spc_observations')
@Check('CHK_spc_obs_value', 'value IS NOT NULL')
@Check('CHK_spc_obs_units', 'units_inspected IS NULL OR units_inspected >= 0')
@Check(
  'CHK_spc_obs_source',
  "source IN ('manual','inspection','sensor','import','api')",
)
@Index('IDX_spc_obs_chart_seq', ['organization_id', 'chart_id', 'sequence'])
@Index('IDX_spc_obs_chart_time', ['organization_id', 'chart_id', 'observed_at'])
export class SpcObservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  chart_id: string;

  /** Monotonic sequence within the chart; gaps are tolerated but not reordered. */
  @Column({ type: 'int' })
  sequence: number;

  /** Measured value (or defect count for attribute charts). */
  @Column({ type: 'decimal', precision: 18, scale: 6 })
  value: number;

  /** Number of units inspected (attribute charts only). */
  @Column({ type: 'int', nullable: true })
  units_inspected: number | null;

  /** Lot / batch / serial reference the observation came from. */
  @Column({ length: 120, default: '' })
  lot_number: string;

  @Column({ length: 200, default: '' })
  operator_name: string;

  @Column({ length: 30, default: 'manual' })
  source: string;

  /** Optional link to the quality inspection that produced this reading. */
  @Column('uuid', { nullable: true })
  inspection_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: Date })
  observed_at: Date;

  @Column('uuid', { nullable: true })
  recorded_by: string | null;

  @Column({ length: 200, default: '' })
  recorded_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
