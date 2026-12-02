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

export enum AccountType {
  ASSET = 'asset',
  LIABILITY = 'liability',
  EQUITY = 'equity',
  REVENUE = 'revenue',
  EXPENSE = 'expense',
}

export enum AccountSubType {
  // Assets
  CURRENT_ASSET = 'current_asset',
  FIXED_ASSET = 'fixed_asset',
  INTANGIBLE_ASSET = 'intangible_asset',
  // Liabilities
  CURRENT_LIABILITY = 'current_liability',
  LONG_TERM_LIABILITY = 'long_term_liability',
  // Equity
  OWNER_EQUITY = 'owner_equity',
  RETAINED_EARNINGS = 'retained_earnings',
  // Revenue
  OPERATING_REVENUE = 'operating_revenue',
  NON_OPERATING_REVENUE = 'non_operating_revenue',
  // Expenses
  OPERATING_EXPENSE = 'operating_expense',
  COGS = 'cogs',
  DEPRECIATION = 'depreciation',
  INTEREST_EXPENSE = 'interest_expense',
  TAX_EXPENSE = 'tax_expense',
}

export enum TransactionType {
  JOURNAL_ENTRY = 'journal_entry',
  INVOICE = 'invoice',
  BILL = 'bill',
  PAYMENT = 'payment',
  RECEIPT = 'receipt',
  CREDIT_NOTE = 'credit_note',
  DEBIT_NOTE = 'debit_note',
  ADJUSTMENT = 'adjustment',
  TRANSFER = 'transfer',
  PAYROLL = 'payroll',
  TAX = 'tax',
  DEPRECIATION = 'depreciation',
  ACCRUAL = 'accrual',
  REVERSAL = 'reversal',
}

export enum TransactionStatus {
  DRAFT = 'draft',
  POSTED = 'posted',
  VOIDED = 'voided',
  REVERSED = 'reversed',
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  VIEWED = 'viewed',
  PARTIAL = 'partial',
  PAID = 'paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export enum BillStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
  SCHEDULED = 'scheduled',
  PAID = 'paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
  DISPUTED = 'disputed',
}

export enum PaymentMethod {
  BANK_TRANSFER = 'bank_transfer',
  CREDIT_CARD = 'credit_card',
  DEBIT_CARD = 'debit_card',
  CASH = 'cash',
  CHECK = 'check',
  UPI = 'upi',
  WALLET = 'wallet',
  CRYPTO = 'crypto',
  OTHER = 'other',
}

export enum TaxType {
  GST = 'gst',
  VAT = 'vat',
  SALES_TAX = 'sales_tax',
  INCOME_TAX = 'income_tax',
  WITHHOLDING_TAX = 'withholding_tax',
  CUSTOMS_DUTY = 'customs_duty',
  EXCISE = 'excise',
  OTHER = 'other',
}

export enum TaxJurisdiction {
  CENTRAL = 'central',
  STATE = 'state',
  LOCAL = 'local',
  INTERNATIONAL = 'international',
}

export enum ReportingPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  CUSTOM = 'custom',
}

export enum FinancialReportType {
  BALANCE_SHEET = 'balance_sheet',
  INCOME_STATEMENT = 'income_statement',
  CASH_FLOW = 'cash_flow',
  TRIAL_BALANCE = 'trial_balance',
  GENERAL_LEDGER = 'general_ledger',
  AGED_RECEIVABLES = 'aged_receivables',
  AGED_PAYABLES = 'aged_payables',
  TAX_SUMMARY = 'tax_summary',
  PNL_BY_DIMENSION = 'pnl_by_dimension',
  BUDGET_VARIANCE = 'budget_variance',
}

@Entity('fm_chart_of_accounts')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'type'])
@Index(['organizationId', 'parentId'])
export class FMChartOfAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AccountType,
  })
  type: AccountType;

  @Column({
    type: 'simple-enum',
    enum: AccountSubType,
  })
  subType: AccountSubType;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isSystemAccount: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  taxConfig: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => FMChartOfAccount, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: FMChartOfAccount;

  @OneToMany(() => FMChartOfAccount, (account) => account.parent)
  children: FMChartOfAccount[];

  @OneToMany(() => FMJournalEntryLine, (line) => line.account)
  journalEntryLines: FMJournalEntryLine[];
}

@Entity('fm_journal_entries')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'transactionDate'])
@Index(['organizationId', 'referenceNumber'])
@Index(['organizationId', 'type'])
export class FMJournalEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  referenceNumber: string;

  @Column({
    type: 'simple-enum',
    enum: TransactionType,
  })
  type: TransactionType;

  @Column({
    type: 'simple-enum',
    enum: TransactionStatus,
    default: TransactionStatus.DRAFT,
  })
  status: TransactionStatus;

  @Column({ type: Date })
  transactionDate: Date;

  @Column({ type: Date, nullable: true })
  postingDate: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  memo: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  sourceDocumentId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceDocumentType: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalDebit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCredit: number;

  @Column({ type: 'boolean', default: false })
  isRecurring: boolean;

  @Column({ type: 'simple-json', nullable: true })
  recurringConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  reversedEntryId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'posted_by' })
  postedBy: User;

  @Column({ type: 'uuid', nullable: true })
  postedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => FMJournalEntryLine, (line) => line.journalEntry)
  lines: FMJournalEntryLine[];
}

@Entity('fm_journal_entry_lines')
@Index(['journalEntryId'])
@Index(['accountId'])
@Index(['organizationId', 'createdAt'])
export class FMJournalEntryLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => FMJournalEntry)
  @JoinColumn({ name: 'journal_entry_id' })
  journalEntry: FMJournalEntry;

  @Column({ type: 'uuid' })
  journalEntryId: string;

  @ManyToOne(() => FMChartOfAccount)
  @JoinColumn({ name: 'account_id' })
  account: FMChartOfAccount;

  @Column({ type: 'uuid' })
  accountId: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  debit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  credit: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  dimensions: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  lineNumber: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_invoices')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'invoiceNumber'], { unique: true })
@Index(['organizationId', 'customerId'])
@Index(['organizationId', 'invoiceDate'])
@Index(['organizationId', 'dueDate'])
export class FMInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  invoiceNumber: string;

  @Column({
    type: 'simple-enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.DRAFT,
  })
  status: InvoiceStatus;

  @Column({ type: 'uuid' })
  customerId: string;

  @Column({ type: 'varchar', length: 255 })
  customerName: string;

  @Column({ type: 'simple-json', nullable: true })
  customerAddress: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  billingAddress: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  shippingAddress: Record<string, any>;

  @Column({ type: Date })
  invoiceDate: Date;

  @Column({ type: Date })
  dueDate: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  exchangeRate: number;

  @Column({ type: 'simple-json' })
  lineItems: Record<string, any>[];

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amountPaid: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amountDue: number;

  @Column({ type: 'simple-json', nullable: true })
  taxBreakdown: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  termsAndConditions: string;

  @Column({ type: 'uuid', nullable: true })
  salesOrderId: string;

  @Column({ type: 'uuid', nullable: true })
  quoteId: string;

  @Column({ type: Date, nullable: true })
  sentAt: Date;

  @Column({ type: Date, nullable: true })
  viewedAt: Date;

  @Column({ type: Date, nullable: true })
  paidAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => FMPayment, (payment) => payment.invoice)
  payments: FMPayment[];

  @OneToMany(() => FMInvoiceCreditNote, (cn) => cn.invoice)
  creditNotes: FMInvoiceCreditNote[];
}

@Entity('fm_bills')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'billNumber'], { unique: true })
@Index(['organizationId', 'vendorId'])
@Index(['organizationId', 'billDate'])
@Index(['organizationId', 'dueDate'])
export class FMBill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  billNumber: string;

  @Column({
    type: 'simple-enum',
    enum: BillStatus,
    default: BillStatus.DRAFT,
  })
  status: BillStatus;

  @Column({ type: 'uuid' })
  vendorId: string;

  @Column({ type: 'varchar', length: 255 })
  vendorName: string;

  @Column({ type: 'simple-json', nullable: true })
  vendorAddress: Record<string, any>;

  @Column({ type: Date })
  billDate: Date;

  @Column({ type: Date })
  dueDate: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  exchangeRate: number;

  @Column({ type: 'simple-json' })
  lineItems: Record<string, any>[];

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amountPaid: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amountDue: number;

  @Column({ type: 'simple-json', nullable: true })
  taxBreakdown: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  purchaseOrderId: string;

  @Column({ type: Date, nullable: true })
  approvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => FMPayment, (payment) => payment.bill)
  payments: FMPayment[];
}

@Entity('fm_payments')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'paymentNumber'], { unique: true })
@Index(['organizationId', 'paymentDate'])
@Index(['organizationId', 'method'])
export class FMPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  paymentNumber: string;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded'],
    default: 'pending',
  })
  status: string;

  @Column({
    type: 'simple-enum',
    enum: PaymentMethod,
  })
  method: PaymentMethod;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  exchangeRate: number;

  @Column({ type: Date })
  paymentDate: Date;

  @Column({ type: 'uuid', nullable: true })
  invoiceId: string;

  @ManyToOne(() => FMInvoice, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: FMInvoice;

  @Column({ type: 'uuid', nullable: true })
  billId: string;

  @ManyToOne(() => FMBill, { nullable: true })
  @JoinColumn({ name: 'bill_id' })
  bill: FMBill;

  @Column({ type: 'uuid', nullable: true })
  customerId: string;

  @Column({ type: 'uuid', nullable: true })
  vendorId: string;

  @Column({ type: 'simple-json', nullable: true })
  paymentDetails: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  gatewayResponse: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  reference: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: Date, nullable: true })
  processedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_invoice_credit_notes')
@Index(['organizationId', 'creditNoteNumber'], { unique: true })
@Index(['organizationId', 'invoiceId'])
export class FMInvoiceCreditNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  creditNoteNumber: string;

  @ManyToOne(() => FMInvoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice: FMInvoice;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'simple-json', nullable: true })
  lineItems: Record<string, any>[];

  @Column({ type: Date, nullable: true })
  appliedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_tax_codes')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'type'])
export class FMTaxCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: TaxType,
  })
  type: TaxType;

  @Column({
    type: 'simple-enum',
    enum: TaxJurisdiction,
  })
  jurisdiction: TaxJurisdiction;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  rate: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', nullable: true })
  applicability: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  exemptions: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_tax_returns')
@Index(['organizationId', 'taxCodeId'])
@Index(['organizationId', 'periodStart', 'periodEnd'])
@Index(['organizationId', 'status'])
export class FMTaxReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => FMTaxCode)
  @JoinColumn({ name: 'tax_code_id' })
  taxCode: FMTaxCode;

  @Column({ type: 'uuid' })
  taxCodeId: string;

  @Column({ type: Date })
  periodStart: Date;

  @Column({ type: Date })
  periodEnd: Date;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxableAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  inputTaxCredit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  outputTax: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  netTaxPayable: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxPaid: number;

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'filed', 'paid', 'refunded', 'amended'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  filingDetails: Record<string, any>;

  @Column({ type: Date, nullable: true })
  filedAt: Date;

  @Column({ type: Date, nullable: true })
  paidAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_budgets')
@Index(['organizationId', 'fiscalYear'])
@Index(['organizationId', 'accountId'])
export class FMBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'int' })
  fiscalYear: number;

  @Column({ type: 'int' })
  period: number;

  @ManyToOne(() => FMChartOfAccount)
  @JoinColumn({ name: 'account_id' })
  account: FMChartOfAccount;

  @Column({ type: 'uuid' })
  accountId: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  budgetedAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  actualAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  variance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  variancePercentage: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('fm_financial_reports')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'periodStart', 'periodEnd'])
@Index(['organizationId', 'status'])
export class FMFinancialReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: FinancialReportType,
  })
  type: FinancialReportType;

  @Column({
    type: 'simple-enum',
    enum: ReportingPeriod,
  })
  period: ReportingPeriod;

  @Column({ type: Date })
  periodStart: Date;

  @Column({ type: Date })
  periodEnd: Date;

  @Column({ type: 'simple-json' })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  fileUrl: string;

  @Column({
    type: 'simple-enum',
    enum: ['generating', 'completed', 'failed'],
    default: 'generating',
  })
  status: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;
}
