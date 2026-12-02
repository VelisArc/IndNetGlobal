import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CAPABILITY_VERDICTS = [
  'capable',
  'marginal',
  'incapable',
  'undefined',
] as const;
export type CapabilityVerdict = (typeof CAPABILITY_VERDICTS)[number];

/**
 * An immutable snapshot of a process-capability study.
 *
 * Capability numbers are point-in-time evidence for a customer or auditor, so
 * a study is never edited in place. Re-running creates a new row and the
 * previous study is superseded but retained.
 */
@Entity('spc_capability_studies')
@Check(
  'CHK_spc_cap_verdict',
  "verdict IN ('capable','marginal','incapable','undefined')",
)
@Check('CHK_spc_cap_sample', 'sample_size >= 0')
@Check(
  'CHK_spc_cap_limits',
  'lower_spec_limit IS NULL OR upper_spec_limit IS NULL OR upper_spec_limit > lower_spec_limit',
)
@Index('IDX_spc_cap_org_chart', [
  'organization_id',
  'chart_id',
  'created_at',
])
@Index('IDX_spc_cap_org_verdict', [
  'organization_id',
  'verdict',
  'created_at',
])
export class SpcCapabilityStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  chart_id: string;

  @Column({ length: 80 })
  study_code: string;

  @Column({ type: 'int', default: 0 })
  sample_size: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  observed_mean: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  observed_std_dev: number | null;

  /** Short-term (within-subgroup) sigma used for Cp/Cpk. */
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  within_sigma: number | null;

  /** Long-term (overall) sigma used for Pp/Ppk. */
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  overall_sigma: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  target_value: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  cp: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  cpk: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  pp: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, nullable: true })
  ppk: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  ppm_above: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  ppm_below: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  ppm_out_of_spec: number | null;

  /**
   * Capability verdict.
   *
   * The column type is declared explicitly: TypeScript emits `Object` for a
   * string-literal union in decorator metadata, and TypeORM cannot map
   * `Object` to a column type under SQLite `synchronize()`.
   */
  @Column({ length: 20, type: 'varchar', default: 'undefined' })
  verdict: CapabilityVerdict;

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
