import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Account } from './account.entity';
import { JournalEntry } from './journal-entry.entity';
import { Invoice } from './invoice.entity';
import { Payment } from './payment.entity';
import { BankAccount } from './bank-account.entity';
import { BankReconciliation } from './bank-reconciliation.entity';
import { CreditNote } from './credit-note.entity';
import { Expense } from './expense.entity';

export enum TransactionType {
  DEBIT = 'debit',
  CREDIT = 'credit',
}

export enum TransactionStatus {
  PENDING = 'pending',
  POSTED = 'posted',
  REVERSED = 'reversed',
  VOIDED = 'voided',
}

export enum TransactionSource {
  MANUAL = 'manual',
  INVOICE = 'invoice',
  PAYMENT = 'payment',
  JOURNAL_ENTRY = 'journal_entry',
  PURCHASE_ORDER = 'purchase_order',
  SALES_ORDER = 'sales_order',
  INVENTORY = 'inventory',
  PAYROLL = 'payroll',
  TAX = 'tax',
  BANK_FEED = 'bank_feed',
  IMPORT = 'import',
  ADJUSTMENT = 'adjustment',
  REVALUATION = 'revaluation',
  DEPRECIATION = 'depreciation',
  AMORTIZATION = 'amortization',
}

@Entity('financial_transactions')
@Index(['organization_id', 'transaction_date'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'source'])
@Index(['account_id', 'transaction_date'])
@Index(['journal_entry_id'])
@Index(['invoice_id'])
@Index(['payment_id'])
@Index(['bank_account_id'])
@Index(['bank_reconciliation_id'])
@Index(['credit_note_id'])
@Index(['expense_id'])
export class FinancialTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  reference_number: string;

  @Column({ type: 'date' })
  @Index()
  transaction_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  posting_date: Date;

  @Column({
    type: 'enum',
    enum: TransactionType,
  })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  memo: string;

  @Column({
    type: 'enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @Column({
    type: 'enum',
    enum: TransactionSource,
  })
  source: TransactionSource;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  source_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  source_line_id: string;

  @Column({ type: 'uuid' })
  @Index()
  account_id: string;

  @ManyToOne(() => Account, (account) => account.transactions)
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  journal_entry_id: string;

  @ManyToOne(() => JournalEntry, (je) => je.transactions, { nullable: true })
  @JoinColumn({ name: 'journal_entry_id' })
  journal_entry: JournalEntry;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invoice_id: string;

  @ManyToOne(() => Invoice, (invoice) => invoice.transactions, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  payment_id: string;

  @ManyToOne(() => Payment, (payment) => payment.transactions, { nullable: true })
  @JoinColumn({ name: 'payment_id' })
  payment: Payment;

  @Column({ type: 'uuid', nullable: true })
  bank_account_id: string;

  @ManyToOne(() => BankAccount, { nullable: true })
  @JoinColumn({ name: 'bank_account_id' })
  bank_account: BankAccount;

  @Column({ type: 'uuid', nullable: true })
  bank_reconciliation_id: string;

  @ManyToOne(() => BankReconciliation, (reconciliation) => reconciliation.matched_transactions, { nullable: true })
  @JoinColumn({ name: 'bank_reconciliation_id' })
  bank_reconciliation: BankReconciliation;

  @Column({ type: 'uuid', nullable: true })
  credit_note_id: string;

  @ManyToOne(() => CreditNote, (creditNote) => creditNote.transactions, { nullable: true })
  @JoinColumn({ name: 'credit_note_id' })
  credit_note: CreditNote;

  @Column({ type: 'uuid', nullable: true })
  expense_id: string;

  @ManyToOne(() => Expense, (expense) => expense.transactions, { nullable: true })
  @JoinColumn({ name: 'expense_id' })
  expense: Expense;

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

  @Column({ type: 'uuid', nullable: true })
  posted_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'posted_by_id' })
  posted_by: User;

  @Column({ type: 'uuid', nullable: true })
  reversed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reversed_by_id' })
  reversed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  posted_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  reversed_at: Date;

  @Column({ type: 'text', nullable: true })
  reversal_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_posted(): boolean {
    return this.status === TransactionStatus.POSTED;
  }

  get is_reversed(): boolean {
    return this.status === TransactionStatus.REVERSED;
  }

  get signed_amount(): number {
    return this.type === TransactionType.DEBIT ? this.amount : -this.amount;
  }

  get base_signed_amount(): number {
    return this.type === TransactionType.DEBIT ? this.base_amount : -this.base_amount;
  }
}
