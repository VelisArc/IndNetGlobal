import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WALLET_STATUS = ['active', 'suspended', 'closed'] as const;
export type WalletStatus = (typeof WALLET_STATUS)[number];

export const WALLET_TRANSACTION_TYPE = [
  'credit',
  'debit',
  'refund',
  'adjust',
  'expire',
] as const;
export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPE)[number];

export const WALLET_TRANSACTION_STATUS = [
  'pending',
  'completed',
  'reversed',
  'failed',
] as const;
export type WalletTransactionStatus = (typeof WALLET_TRANSACTION_STATUS)[number];

/**
 * Per-customer store-credit wallet. Holds a monetary balance (minor units)
 * that customers can earn (refunds, loyalty conversion, promotions) and spend
 * at checkout. Fully auditable, append-only ledger;
 */
@Entity('customer_wallets')
@Check("CHK_wallet_status", "status IN ('active','suspended','closed')")
@Index('UQ_customer_wallet_org_customer', ['organization_id', 'customer_id'], {
  unique: true,
})
@Index('IDX_customer_wallet_org_status', ['organization_id', 'status'])
export class CustomerWallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  customer_id: string;

  @Column({ length: 200, nullable: true })
  customer_email: string | null;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: WalletStatus;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  balance_minor_units: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  pending_minor_units: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  lifetime_credited_minor_units: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  lifetime_debited_minor_units: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

