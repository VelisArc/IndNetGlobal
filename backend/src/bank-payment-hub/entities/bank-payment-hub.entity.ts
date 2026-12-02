import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type BankAccountType = 'operating' | 'savings' | 'deposit' | 'foreign_currency';
export type BankAccountStatus = 'active' | 'frozen' | 'closed' | 'pending';
export type ConnectionStatus = 'connected' | 'disconnected' | 'error' | 'pending';
export type PaymentFileStatus = 'draft' | 'generated' | 'sent' | 'acknowledged' | 'rejected';
export type PaymentInstructionStatus =
  | 'draft'
  | 'approved'
  | 'in_payment'
  | 'executed'
  | 'failed'
  | 'reversed';
export type StatementStatus = 'open' | 'reconciled' | 'closed';
export type ReconciliationStatus = 'matched' | 'partial' | 'unmatched';

/** Company bank account registry. */
@Entity('bank_accounts')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'accountNumber'], { unique: true })
@Index(['organizationId', 'currency'])
export class BankAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  bankName!: string;

  @Column({ name: 'account_number', length: 60 })
  accountNumber!: string;

  @Column({ name: 'iban', length: 34, nullable: true })
  iban?: string | null;

  @Column({ name: 'swift_bic', length: 11, nullable: true })
  swiftBic?: string | null;

  @Column({ name: 'routing_number', length: 20, nullable: true })
  routingNumber?: string | null;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'operating' })
  accountType!: BankAccountType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: BankAccountStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  currentBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  availableBalance!: number;

  @Column({ name: 'default_account', default: false })
  defaultAccount!: boolean;

  @Column({ name: 'last_statement_at', type: Date, nullable: true })
  lastStatementAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Bank connectivity configuration (EBICS / host-to-host / API). */
@Entity('bank_connections')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'bankAccountId'])
export class BankConnection {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'bank_account_id', type: 'uuid' })
  bankAccountId!: string;

  @Column({ length: 40 })
  channel!: 'ebics' | 'host_to_host' | 'api' | 'file' | 'swift';

  @Column({ name: 'endpoint_url', length: 300 })
  endpointUrl!: string;

  @Column({ name: 'subscriber_id', length: 100, nullable: true })
  subscriberId?: string | null;

  @Column({ name: 'operator_id', length: 100, nullable: true })
  operatorId?: string | null;

  @Column({ name: 'partner_id', length: 100, nullable: true })
  partnerId?: string | null;

  @Column({ name: 'credentials_ref', length: 100, nullable: true })
  credentialsRef?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: ConnectionStatus;

  @Column({ name: 'last_connected_at', type: Date, nullable: true })
  lastConnectedAt?: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A batch payment file (e.g. ISO 20022 pain.001) sent to a bank. */
@Entity('payment_files')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'bankAccountId'])
@Index(['organizationId', 'createdAt'])
export class PaymentFile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'bank_account_id', type: 'uuid' })
  bankAccountId!: string;

  @Column({ length: 60 })
  fileName!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PaymentFileStatus;

  @Column({ type: 'int', default: 0 })
  paymentCount!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  fileContent?: string | null;

  @Column({ length: 100, nullable: true })
  bankReference?: string | null;

  @Column({ name: 'sent_at', type: Date, nullable: true })
  sentAt?: Date | null;

  @Column({ name: 'acknowledged_at', type: Date, nullable: true })
  acknowledgedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An individual payment instruction within a batch. */
@Entity('payment_instructions')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'paymentFileId'])
@Index(['organizationId', 'beneficiaryName'])
export class PaymentInstruction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'payment_file_id', type: 'uuid', nullable: true })
  paymentFileId?: string | null;

  @Column({ length: 60 })
  paymentReference!: string;

  @Column({ name: 'beneficiary_name', length: 200 })
  beneficiaryName!: string;

  @Column({ name: 'beneficiary_account', length: 60 })
  beneficiaryAccount!: string;

  @Column({ name: 'beneficiary_iban', length: 34, nullable: true })
  beneficiaryIban?: string | null;

  @Column({ name: 'beneficiary_swift', length: 11, nullable: true })
  beneficiarySwift?: string | null;

  @Column({ name: 'beneficiary_bank', length: 100, nullable: true })
  beneficiaryBank?: string | null;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ name: 'value_date', type: Date })
  valueDate!: Date;

  @Column({ name: 'instruction_type', length: 30, default: 'credit_transfer' })
  instructionType!: string;

  @Column({ type: 'text', nullable: true })
  remittanceInfo?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: PaymentInstructionStatus;

  @Column({ length: 100, nullable: true })
  bankReference?: string | null;

  @Column({ name: 'executed_at', type: Date, nullable: true })
  executedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  failureReason?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A bank statement (e.g. camt.053) received from a bank. */
@Entity('bank_statements')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'statementDate'])
@Index(['organizationId', 'bankAccountId'])
export class BankStatement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'bank_account_id', type: 'uuid' })
  bankAccountId!: string;

  @Column({ name: 'statement_number', length: 40 })
  statementNumber!: string;

  @Column({ name: 'statement_date', type: Date })
  statementDate!: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  openingBalance!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  closingBalance!: number;

  @Column({ length: 10 })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: StatementStatus;

  @Column({ type: 'text', nullable: true })
  fileContent?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An individual transaction parsed from a bank statement. */
@Entity('statement_transactions')
@Index(['organizationId'])
@Index(['organizationId', 'statementId'])
@Index(['organizationId', 'transactionDate'])
@Index(['organizationId', 'status'])
export class StatementTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'statement_id', type: 'uuid' })
  statementId!: string;

  @Column({ name: 'bank_reference', length: 100 })
  bankReference!: string;

  @Column({ name: 'transaction_date', type: Date })
  transactionDate!: Date;

  @Column({ name: 'value_date', type: Date })
  valueDate!: Date;

  @Column({ name: 'debit_credit', length: 4 })
  debitCredit!: 'DBIT' | 'CRDT';

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ length: 10 })
  currency!: string;

  @Column({ name: 'counterparty_name', length: 200, nullable: true })
  counterpartyName?: string | null;

  @Column({ name: 'counterparty_account', length: 60, nullable: true })
  counterpartyAccount?: string | null;

  @Column({ name: 'bank_transaction_code', length: 20, nullable: true })
  bankTransactionCode?: string | null;

  @Column({ name: 'remittance_info', type: 'text', nullable: true })
  remittanceInfo?: string | null;

  @Column({ name: 'balance_after', type: 'decimal', precision: 18, scale: 2 })
  balanceAfter!: number;

  @Column({ type: 'varchar', length: 20, default: 'unmatched' })
  status!: ReconciliationStatus;

  @Column({ name: 'matched_payment_id', type: 'uuid', nullable: true })
  matchedPaymentId?: string | null;

  @Column({ name: 'matched_at', type: Date, nullable: true })
  matchedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Links a payment instruction to a bank statement transaction (reconciliation). */
@Entity('payment_reconciliations')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'paymentInstructionId'])
@Index(['organizationId', 'statementTransactionId'])
export class PaymentReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'payment_instruction_id', type: 'uuid' })
  paymentInstructionId!: string;

  @Column({ name: 'statement_transaction_id', type: 'uuid' })
  statementTransactionId!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amountMatched!: number;

  @Column({ type: 'varchar', length: 20 })
  status!: ReconciliationStatus;

  @Column({ name: 'reconciled_at', type: Date })
  reconciledAt!: Date;

  @Column({ name: 'reconciled_by', length: 100, nullable: true })
  reconciledBy?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
