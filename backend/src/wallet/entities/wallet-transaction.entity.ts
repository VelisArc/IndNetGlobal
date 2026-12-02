import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type {
  WalletTransactionStatus,
  WalletTransactionType,
} from './customer-wallet.entity';

/**
 * Append-only ledger of every wallet movement. Balances are always
 * reconstructable from this ledger; rows are never updated or deleted;
 */
@Entity('wallet_transactions')
@Check(
  "CHK_wallet_txn_type",
  "type IN ('credit','debit','refund','adjust','expire')",
)
@Check(
  "CHK_wallet_txn_status",
  "status IN ('pending','completed','reversed','failed')",
)
@Index('IDX_wallet_txn_wallet', ['customer_wallet_id', 'created_at'])
@Index('IDX_wallet_txn_org_status', ['organization_id', 'status'])
@Index('IDX_wallet_txn_ref', ['reference_type', 'reference_id'])
export class WalletTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  customer_wallet_id: string;

  @Column({ type: 'varchar', length: 20 })
  type: WalletTransactionType;

  @Column({ type: 'varchar', length: 20, default: 'completed' })
  status: WalletTransactionStatus;

  @Column('decimal', { precision: 14, scale: 2 })
  amount_minor_units: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  balance_before_minor_units: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  balance_after_minor_units: number;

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

