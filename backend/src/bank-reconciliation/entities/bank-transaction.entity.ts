import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BANK_TRANSACTION_TYPE = ['credit', 'debit'] as const;
export type BankTransactionType = (typeof BANK_TRANSACTION_TYPE)[number];

export const BANK_TRANSACTION_STATUS = [
  'unreconciled',
  'matched',
  'matched_partial',
  'ignored',
] as const;
export type BankTransactionStatus = (typeof BANK_TRANSACTION_STATUS)[number];

@Entity('bank_transactions')
@Check(
  "CHK_bank_transaction_type",
  "type IN ('credit','debit')",
)
@Check(
  "CHK_bank_transaction_status",
  "status IN ('unreconciled','matched','matched_partial','ignored')",
)
@Index('IDX_bank_transaction_statement', ['bank_statement_id'])
@Index('IDX_bank_transaction_org_date', ['organization_id', 'transaction_date', 'created_at'])
@Index('IDX_bank_transaction_status', ['organization_id', 'status'])
@Index('IDX_bank_transaction_cheque', ['cheque_number'])
@Index('IDX_bank_transaction_utr', ['utr_number'])
export class BankTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  bank_statement_id: string;

  @Column({ length: 30 })
  transaction_ref: string;

  @Column({ type: Date })
  transaction_date: string;

  @Column({ type: 'varchar', length: 10, default: 'credit' })
  type: BankTransactionType;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 200, default: '' })
  description: string;

  @Column({ length: 100, default: '' })
  counterparty_name: string;

  @Column({ length: 40, default: '' })
  counterparty_account: string;

  @Column({ length: 40, default: '' })
  cheque_number: string;

  @Column({ length: 40, default: '' })
  utr_number: string;

  @Column({ type: 'varchar', length: 24, default: 'unreconciled' })
  status: BankTransactionStatus;

  @Column({ type: 'simple-json', default: '{}' })
  raw_record: Record<string, unknown>;

  @Column('uuid', { nullable: true })
  matched_invoice_id: string | null;

  @Column('uuid', { nullable: true })
  matched_payment_id: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  matched_amount: number;

  @Column({ nullable: true })
  matched_at: Date | null;

  @Column({ type: 'text', default: '' })
  match_reason: string;

  @Column({ default: 0 })
  match_confidence: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
