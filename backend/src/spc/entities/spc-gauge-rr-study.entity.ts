import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const GAUGE_VERDICTS = [
  'acceptable',
  'marginal',
  'unacceptable',
  'undefined',
] as const;
export type GaugeVerdict = (typeof GAUGE_VERDICTS)[number];

/**
 * A measurement-system analysis (Gauge R&R) study.
 *
 * Gauge R&R answers "can we trust our measurements?". It is the bridge
 * between SPC and the existing asset/calibration subsystem: a study can be
 * linked to the instrument that produced the readings, and the readings are
 * only trustworthy while that instrument's calibration certificate is valid.
 */
@Entity('spc_gauge_rr_studies')
@Check(
  'CHK_spc_gauge_verdict',
  "verdict IN ('acceptable','marginal','unacceptable','undefined')",
)
@Check('CHK_spc_gauge_parts', 'part_count >= 0 AND operator_count >= 0')
@Index('IDX_spc_gauge_org_chart', [
  'organization_id',
  'chart_id',
  'created_at',
])
@Index('IDX_spc_gauge_org_asset', ['organization_id', 'asset_id'])
export class SpcGaugeRrStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  chart_id: string;

  @Column({ length: 80 })
  study_code: string;

  /** Instrument that produced the readings (optional but recommended). */
  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column({ length: 200, default: '' })
  instrument_name: string;

  @Column({ length: 120, default: '' })
  measurement_method: string;

  @Column({ type: 'int', default: 0 })
  part_count: number;

  @Column({ type: 'int', default: 0 })
  operator_count: number;

  @Column({ type: 'int', default: 0 })
  measurement_count: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  percent_study_variation: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  percent_tolerance: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  repeatability_std_dev: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  reproducibility_std_dev: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  total_std_dev: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  part_to_part_std_dev: number | null;

  /** Number of distinct categories the measurement system can resolve. */
  @Column({ type: 'int', nullable: true })
  ndc: number | null;

  /**
   * Measurement-system verdict.
   *
   * The column type is declared explicitly: TypeScript emits `Object` for a
   * string-literal union in decorator metadata, and TypeORM cannot map
   * `Object` to a column type under SQLite `synchronize()`.
   */
  @Column({ length: 20, type: 'varchar', default: 'undefined' })
  verdict: GaugeVerdict;

  @Column({ type: 'text', default: '' })
  rationale: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
