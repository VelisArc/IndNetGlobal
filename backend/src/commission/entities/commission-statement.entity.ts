import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const STATEMENT_STATUSES = ['draft', 'approved', 'paid', 'cancelled'] as const;
export type StatementStatus = (typeof STATEMENT_STATUSES)[number];

export const STATEMENT_TRANSITIONS: Record<StatementStatus, StatementStatus[]> = {
  draft: ['approved', 'cancelled'],
  approved: ['paid', 'cancelled'],
  paid: [],
  cancelled: [],
};

/**
 * A per-user commission statement for one quota period.
 *
 * The statement is a snapshot: `lines` freezes which deals earned what, so a
 * later deal edit cannot silently change an already-approved payout.
 */
@Entity('commission_statements')
@Check('CHK_commission_statement_status', "status IN ('draft','approved','paid','cancelled')")
@Check('CHK_commission_statement_amounts', 'gross_amount >= 0 AND net_amount >= 0 AND payout_amount >= 0')
@Check('CHK_commission_statement_attainment', 'attainment_percent >= 0')
@Index('UQ_commission_statement_period_user', ['organization_id', 'period', 'user_id'], { unique: true })
@Index('IDX_commission_statement_org_status', ['organization_id', 'status', 'period'])
export class CommissionStatement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ length: 64 })
  user_id: string;

  @Column({ length: 200, default: '' })
  user_name: string;

  @Column({ length: 64 })
  plan_id: string;

  @Column({ length: 200, default: '' })
  plan_name: string;

  /** Revenue that entered the calculation. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  qualifying_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  gross_amount: number;

  /** Manual credits/debits applied on top of the tier computation. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  adjustment_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  clawback_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  net_amount: number;

  /** The amount actually released, equal to `net_amount` once approved. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  payout_amount: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  attainment_percent: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  quota_amount: number;

  @Column({ type: 'simple-json', nullable: true })
  lines: Array<Record<string, unknown>>;

  @Column({ type: 'simple-json', nullable: true })
  tier_breakdown: Array<Record<string, unknown>>;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: StatementStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ length: 64, nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}