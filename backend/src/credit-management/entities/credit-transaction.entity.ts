import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const CREDIT_TXN_TYPES = [
  'charge',
  'payment',
  'limit_change',
  'adjustment',
  'hold',
  'release',
] as const;
export type CreditTxnType = (typeof CREDIT_TXN_TYPES)[number];

/**
 * Append-only ledger for a credit account. `exposure_after` snapshots the
 * account exposure after this movement so the balance is verifiable by
 * replaying the ledger in created_at order.
 */
@Entity('credit_transactions')
@Check(
  'CHK_credit_txn_type',
  "txn_type IN ('charge','payment','limit_change','adjustment','hold','release')",
)
@Check('CHK_credit_txn_exposure', 'exposure_after >= 0')
@Index('UQ_credit_txn_number', ['organization_id', 'txn_number'], {
  unique: true,
})
@Index('IDX_credit_txn_account', ['organization_id', 'account_id', 'created_at'])
@Index('IDX_credit_txn_reference', ['organization_id', 'reference_type', 'reference_id'])
export class CreditTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  txn_number: string;

  @Column('uuid')
  account_id: string;

  @Column({ type: 'varchar', length: 16 })
  txn_type: CreditTxnType;

  /** Signed amount of the movement (charges positive, payments negative). */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  exposure_after: number;

  @Column({ length: 40, default: '' })
  reference_type: string;

  @Column('uuid', { nullable: true })
  reference_id: string | null;

  @Column({ type: 'text', default: '' })
  note: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
