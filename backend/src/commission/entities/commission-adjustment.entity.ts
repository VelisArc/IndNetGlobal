import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const ADJUSTMENT_KINDS = ['credit', 'debit'] as const;
export type AdjustmentKind = (typeof ADJUSTMENT_KINDS)[number];

/**
 * A manual commission adjustment — a sign-on bonus, a spiff, or a correction.
 *
 * Amounts are always positive; the kind decides the direction. Adjustments are
 * attached to a user + period so they are picked up by the next statement run
 * for that period.
 */
@Entity('commission_adjustments')
@Check('CHK_commission_adjustment_kind', "kind IN ('credit','debit')")
@Check('CHK_commission_adjustment_amount', 'amount >= 0')
@Index('IDX_commission_adjustment_org_user', ['organization_id', 'user_id', 'period'])
export class CommissionAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ length: 64 })
  user_id: string;

  @Column({ length: 64, nullable: true })
  plan_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'credit' })
  kind: AdjustmentKind;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}