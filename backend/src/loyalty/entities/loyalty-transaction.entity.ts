import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOYALTY_TRANSACTION_TYPE = [
  'earn',
  'spend',
  'expire',
  'adjust',
  'refund',
] as const;
export type LoyaltyTransactionType = (typeof LOYALTY_TRANSACTION_TYPE)[number];

export const LOYALTY_TRANSACTION_STATUS = [
  'pending',
  'completed',
  'reversed',
  'failed',
] as const;
export type LoyaltyTransactionStatus = (typeof LOYALTY_TRANSACTION_STATUS)[number];

/**
 * Immutable ledger of every points movement. Each row is append-only so
 * balances can always be reconstructed and audited;
 */
@Entity('loyalty_transactions')
@Check(
  "CHK_loyalty_txn_type",
  "type IN ('earn','spend','expire','adjust','refund')",
)
@Check(
  "CHK_loyalty_txn_status",
  "status IN ('pending','completed','reversed','failed')",
)
@Index('IDX_loyalty_txn_account', ['loyalty_account_id', 'created_at'])
@Index('IDX_loyalty_txn_org_status', ['organization_id', 'status'])
@Index('IDX_loyalty_txn_ref', ['reference_type', 'reference_id'])
export class LoyaltyTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  loyalty_account_id: string;

  @Column({ type: 'varchar', length: 20 })
  type: LoyaltyTransactionType;

  @Column({ type: 'varchar', length: 20, default: 'completed' })
  status: LoyaltyTransactionStatus;

  @Column('int')
  points: number;

  @Column('int', { default: 0 })
  balance_before: number;

  @Column('int', { default: 0 })
  balance_after: number;

  @Column({ length: 100, nullable: true })
  reference_type: string | null;

  @Column({ length: 100, nullable: true })
  reference_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

