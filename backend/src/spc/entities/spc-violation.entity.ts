import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SPC_VIOLATION_STATUSES = [
  'open',
  'investigating',
  'contained',
  'closed',
  'dismissed',
] as const;
export type SpcViolationStatus = (typeof SPC_VIOLATION_STATUSES)[number];

export const SPC_VIOLATION_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type SpcViolationSeverity = (typeof SPC_VIOLATION_SEVERITIES)[number];

/**
 * A detected Western Electric rule violation.
 *
 * Violations are the operational signal of an SPC programme: each one is a
 * candidate special cause that must be investigated, contained and closed
 * out. They deliberately do not modify the chart — the chart is the evidence.
 */
@Entity('spc_violations')
@Check(
  'CHK_spc_violation_status',
  "status IN ('open','investigating','contained','closed','dismissed')",
)
@Check(
  'CHK_spc_violation_severity',
  "severity IN ('low','medium','high','critical')",
)
@Check(
  'CHK_spc_violation_rule',
  "rule IN ('rule_1','rule_2','rule_3','rule_4','rule_5','rule_6','rule_7')",
)
@Check('CHK_spc_violation_index', 'start_index >= 0 AND end_index >= start_index')
@Index('IDX_spc_violations_org_status', [
  'organization_id',
  'status',
  'severity',
  'created_at',
])
@Index('IDX_spc_violations_chart', ['organization_id', 'chart_id', 'created_at'])
export class SpcViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  chart_id: string;

  @Column({ length: 20 })
  rule: string;

  /**
   * Operational severity.
   *
   * The column type is declared explicitly: TypeScript emits `Object` for a
   * string-literal union in decorator metadata, and TypeORM cannot map
   * `Object` to a column type under SQLite `synchronize()`.
   */
  @Column({ length: 20, type: 'varchar', default: 'medium' })
  severity: SpcViolationSeverity;

  /** Lifecycle state. The column type is explicit for the reason above. */
  @Column({ length: 20, type: 'varchar', default: 'open' })
  status: SpcViolationStatus;

  @Column({ type: 'int' })
  start_index: number;

  @Column({ type: 'int' })
  end_index: number;

  @Column({ type: 'int', default: 1 })
  point_count: number;

  @Column({ type: 'text' })
  description: string;

  /** The plotted value that triggered the rule, when applicable. */
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  trigger_value: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  center_line: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_control_limit: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_control_limit: number | null;

  /** NCR opened automatically from this violation, when applicable. */
  @Column('uuid', { nullable: true })
  ncr_id: string | null;

  @Column('uuid', { nullable: true })
  operation_task_id: string | null;

  @Column({ type: 'text', default: '' })
  investigation_notes: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
