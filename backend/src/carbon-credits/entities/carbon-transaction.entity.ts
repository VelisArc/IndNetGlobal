import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum TransactionType {
  PURCHASE = 'purchase',
  SALE = 'sale',
  TRANSFER = 'transfer',
  RETIREMENT = 'retirement',
  CANCELLATION = 'cancellation',
  LISTING = 'listing',
  DELISTING = 'delisting',
  BID = 'bid',
  ASK = 'ask',
  TRADE = 'trade',
}

export enum TransactionStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  SETTLED = 'settled',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  DISPUTED = 'disputed',
}

export enum SettlementType {
  IMMEDIATE = 'immediate',
  T_PLUS_1 = 't_plus_1',
  T_PLUS_2 = 't_plus_2',
  T_PLUS_3 = 't_plus_3',
  CUSTOM = 'custom',
  BLOCKCHAIN = 'blockchain',
}

@Entity('carbon_transactions')
@Index(['organization_id', 'created_at'])
@Index(['counterparty_id', 'created_at'])
@Index(['status', 'created_at'])
@Index(['transaction_hash'], { unique: true, where: '"transaction_hash" IS NOT NULL' })
export class CarbonTransactionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  counterparty_id: string;

  @Column({
    type: 'enum',
    enum: TransactionType,
  })
  type: TransactionType;

  @Column({
    type: 'enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @Column({ type: 'uuid', nullable: true })
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  credit_id: string;

  @Column('numeric', { precision: 20, scale: 3 })
  quantity_tco2e: number;

  @Column('numeric', { precision: 20, scale: 2 })
  price_per_tonne_usd: number;

  @Column('numeric', { precision: 20, scale: 2 })
  total_value_usd: number;

  @Column({ nullable: true })
  vintage: number;

  @Column({
    type: 'enum',
    enum: SettlementType,
    default: SettlementType.IMMEDIATE,
  })
  settlement_type: SettlementType;

  @Column({ nullable: true })
  settlement_date: Date;

  @Column({ nullable: true })
  settled_at: Date;

  @Column({ length: 100, nullable: true })
  transaction_hash: string; // Blockchain transaction hash if applicable

  // Blockchain heights can exceed JavaScript's safe integer range.
  @Column({ type: 'bigint', nullable: true })
  block_number: string;

  @Column({ length: 100, nullable: true })
  registry_transaction_id: string; // Registry-specific transaction ID

  @Column({ type: 'jsonb', nullable: true })
  registry_details: {
    from_account: string;
    to_account: string;
    registry: string;
    transfer_type: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  payment_details: {
    method: 'wire' | 'ach' | 'credit_card' | 'crypto' | 'escrow' | 'platform_balance';
    reference: string;
    status: 'pending' | 'completed' | 'failed' | 'refunded';
    fees_usd: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  fees: {
    platform_fee_usd: number;
    registry_fee_usd: number;
    broker_fee_usd: number;
    total_fees_usd: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  counterparty_info: {
    name: string;
    type: 'organization' | 'individual' | 'broker' | 'exchange';
    registry_account?: string;
    country?: string;
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
