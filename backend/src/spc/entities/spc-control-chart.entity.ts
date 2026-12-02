import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  SPC_CHART_STATUSES,
  SPC_CHART_TYPES,
  type SpcChartStatus,
  type SpcChartType,
} from '../spc-math.util';

export { SPC_CHART_STATUSES } from '../spc-math.util';
export type { SpcChartStatus } from '../spc-math.util';

/**
 * A Statistical Process Control chart.
 *
 * The chart definition owns the *specification* limits (LSL/USL/target) that
 * come from the customer or design authority. The *control* limits are
 * derived from the observations and are stored on the latest analysis so a
 * chart can be rendered without recomputation; the authoritative recompute
 * always happens server-side.
 */
@Entity('spc_control_charts')
@Check(
  'CHK_spc_chart_type',
  "chart_type IN ('xbar_r','xbar_s','i_mr','c','u','p','np')",
)
@Check(
  'CHK_spc_chart_status',
  "status IN ('draft','active','paused','archived')",
)
@Check('CHK_spc_chart_subgroup', 'subgroup_size >= 1 AND subgroup_size <= 25')
@Check(
  'CHK_spc_chart_spec_limits',
  'lower_spec_limit IS NULL OR upper_spec_limit IS NULL OR upper_spec_limit > lower_spec_limit',
)
@Index('UQ_spc_chart_code', ['organization_id', 'chart_code'], { unique: true })
@Index('IDX_spc_charts_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_spc_charts_org_process', [
  'organization_id',
  'process_name',
])
export class SpcControlChart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  chart_code: string;

  @Column({ length: 250 })
  title: string;

  /**
   * The chart family.
   *
   * The column type is declared explicitly: TypeScript emits `Object` for a
   * string-literal union in decorator metadata, and TypeORM cannot map
   * `Object` to a column type under SQLite `synchronize()`.
   */
  @Column({ length: 30, type: 'varchar' })
  chart_type: SpcChartType;

  @Column({ length: 40, default: '' })
  process_name: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ length: 250, default: '' })
  characteristic: string;

  @Column({ length: 30, default: '' })
  unit: string;

  /** Subgroup size for X-bar charts; 1 for I-MR and attribute charts. */
  @Column({ type: 'int', default: 1 })
  subgroup_size: number;

  /** Lifecycle state. The column type is explicit for the reason above. */
  @Column({ length: 20, type: 'varchar', default: 'draft' })
  status: SpcChartStatus;

  // ---- Specification limits (design / customer authority) ----
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_spec_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  target_value: number | null;

  // ---- Latest computed control limits (Phase I estimate) ----
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  center_line: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_control_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_control_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  process_sigma: number | null;

  @Column({ type: 'int', default: 0 })
  observation_count: number;

  @Column({ type: 'int', default: 0 })
  violation_count: number;

  /** Which Western Electric rules are active for this chart. */
  @Column({ type: 'simple-json', default: '[]' })
  enabled_rules: string[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: Date, nullable: true })
  last_analyzed_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** Guard used by the service layer to validate a chart type before use. */
export function isSpcChartType(value: unknown): value is SpcChartType {
  return (
    typeof value === 'string' &&
    (SPC_CHART_TYPES as readonly string[]).includes(value)
  );
}
