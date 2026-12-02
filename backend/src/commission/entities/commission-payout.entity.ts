import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const PAYOUT_METHODS = ['bank_transfer', 'payroll', 'cheque', 'upi', 'other'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

/**
 * A released payment against an approved statement.
 *
 * One statement can be paid in instalments, so the statement's paid amount is
 * derived from its payouts rather than stored — no double-payment window.
 */
@Entity('commission_payouts')
@Check('CHK_commission_payout_method', "method IN ('bank_transfer','payroll','cheque','upi','other')")
@Check('CHK_commission_payout_amount', 'amount > 0')
@Index('IDX_commission_payout_org_paid', ['organization_id', 'paid_at'])
export class CommissionPayout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 64 })
  @Index()
  statement_id: string;

  @Column({ length: 64 })
  user_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ type: 'varchar', length: 20, default: 'bank_transfer' })
  method: PayoutMethod;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 120, default: '' })
  reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ length: 64, nullable: true })
  paid_by: string | null;

  @Column({ type: Date, nullable: true })
  paid_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}