import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Account } from './account.entity';
import { Payment } from './payment.entity';
import { BankReconciliation } from './bank-reconciliation.entity';

export enum BankAccountType {
  CHECKING = 'checking',
  SAVINGS = 'savings',
  CREDIT_CARD = 'credit_card',
  LOAN = 'loan',
  INVESTMENT = 'investment',
  MONEY_MARKET = 'money_market',
  ESCROW = 'escrow',
  PETTY_CASH = 'petty_cash',
  OTHER = 'other',
}

export enum BankAccountStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  CLOSED = 'closed',
  FROZEN = 'frozen',
  PENDING_VERIFICATION = 'pending_verification',
}

@Entity('bank_accounts')
@Index(['organization_id', 'account_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_primary'])
export class BankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  account_number: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  routing_number: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  iban: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  swift_bic: string;

  @Column({
    type: 'enum',
    enum: BankAccountType,
    default: BankAccountType.CHECKING,
  })
  type: BankAccountType;

  @Column({
    type: 'enum',
    enum: BankAccountStatus,
    default: BankAccountStatus.PENDING_VERIFICATION,
  })
  status: BankAccountStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  bank_name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  bank_address: string;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  ledger_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  opening_balance: number;

  @Column({ type: 'date', nullable: true })
  opening_balance_date: Date;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'boolean', default: true })
  allow_payments: boolean;

  @Column({ type: 'boolean', default: true })
  allow_receipts: boolean;

  @Column({ type: 'boolean', default: false })
  enable_bank_feed: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  bank_feed_provider: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  bank_feed_credentials: string;

  @Column({ type: 'timestamp', nullable: true })
  last_bank_feed_sync: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  gl_account_id: string;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'gl_account_id' })
  gl_account: Account;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  credit_card_gl_account_id: string;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'credit_card_gl_account_id' })
  credit_card_gl_account: Account;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Payment, (payment) => payment.bank_account)
  payments: Payment[];

  @OneToMany(() => BankReconciliation, (recon) => recon.bank_account)
  reconciliations: BankReconciliation[];

  // Computed properties
  get is_active(): boolean {
    return this.status === BankAccountStatus.ACTIVE;
  }

  get display_name(): string {
    const last4 = this.account_number?.slice(-4) || '****';
    return `${this.name} (${last4})`;
  }
}
