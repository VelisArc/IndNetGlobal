import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  AccountType,
  AccountSubType,
  TransactionType,
  TransactionStatus,
  InvoiceStatus,
  BillStatus,
  PaymentMethod,
  TaxType,
  TaxJurisdiction,
  ReportingPeriod,
  FinancialReportType,
  FMChartOfAccount,
  FMJournalEntry,
  FMJournalEntryLine,
  FMInvoice,
  FMBill,
  FMPayment,
  FMInvoiceCreditNote,
  FMTaxCode,
  FMTaxReturn,
  FMBudget,
  FMFinancialReport,
} from '../entities/financial-management.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';

export interface JournalEntryData {
  type: TransactionType;
  transactionDate: Date;
  description?: string;
  memo?: string;
  lines: Array<{
    accountId: string;
    debit?: number;
    credit?: number;
    description?: string;
    dimensions?: Record<string, any>;
  }>;
  sourceDocumentId?: string;
  sourceDocumentType?: string;
  isRecurring?: boolean;
  recurringConfig?: Record<string, any>;
}

export interface InvoiceData {
  customerId: string;
  customerName: string;
  customerAddress?: Record<string, any>;
  billingAddress?: Record<string, any>;
  shippingAddress?: Record<string, any>;
  invoiceDate: Date;
  dueDate: Date;
  currency?: string;
  exchangeRate?: number;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxCodeId?: string;
    discount?: number;
    accountId?: string;
  }>;
  notes?: string;
  termsAndConditions?: string;
  salesOrderId?: string;
  quoteId?: string;
}

export interface BillData {
  vendorId: string;
  vendorName: string;
  vendorAddress?: Record<string, any>;
  billDate: Date;
  dueDate: Date;
  currency?: string;
  exchangeRate?: number;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxCodeId?: string;
    accountId?: string;
  }>;
  notes?: string;
  purchaseOrderId?: string;
}

export interface PaymentData {
  method: PaymentMethod;
  amount: number;
  currency?: string;
  exchangeRate?: number;
  paymentDate: Date;
  invoiceId?: string;
  billId?: string;
  customerId?: string;
  vendorId?: string;
  paymentDetails?: Record<string, any>;
  gatewayResponse?: Record<string, any>;
  reference?: string;
  notes?: string;
}

@Injectable()
export class FinancialManagementService {
  private readonly logger = new Logger(FinancialManagementService.name);

  constructor(
    @InjectRepository(FMChartOfAccount)
    private readonly accountRepo: Repository<FMChartOfAccount>,
    @InjectRepository(FMJournalEntry)
    private readonly journalEntryRepo: Repository<FMJournalEntry>,
    @InjectRepository(FMJournalEntryLine)
    private readonly journalEntryLineRepo: Repository<FMJournalEntryLine>,
    @InjectRepository(FMInvoice)
    private readonly invoiceRepo: Repository<FMInvoice>,
    @InjectRepository(FMBill)
    private readonly billRepo: Repository<FMBill>,
    @InjectRepository(FMPayment)
    private readonly paymentRepo: Repository<FMPayment>,
    @InjectRepository(FMInvoiceCreditNote)
    private readonly creditNoteRepo: Repository<FMInvoiceCreditNote>,
    @InjectRepository(FMTaxCode)
    private readonly taxCodeRepo: Repository<FMTaxCode>,
    @InjectRepository(FMTaxReturn)
    private readonly taxReturnRepo: Repository<FMTaxReturn>,
    @InjectRepository(FMBudget)
    private readonly budgetRepo: Repository<FMBudget>,
    @InjectRepository(FMFinancialReport)
    private readonly reportRepo: Repository<FMFinancialReport>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== CHART OF ACCOUNTS ====================

  async createAccount(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      type: AccountType;
      subType: AccountSubType;
      parentId?: string;
      metadata?: Record<string, any>;
      taxConfig?: Record<string, any>;
    },
  ): Promise<FMChartOfAccount> {
    const existing = await this.accountRepo.findOne({ where: { code: data.code, organizationId } });
    if (existing) {
      throw new BadRequestException('Account with this code already exists');
    }

    if (data.parentId) {
      const parent = await this.accountRepo.findOne({ where: { id: data.parentId, organizationId } });
      if (!parent) throw new NotFoundException('Parent account not found');
    }

    const account = this.accountRepo.create({
      ...data,
      organizationId,
      createdById: userId,
    });

    const saved = await this.accountRepo.save(account);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_account.create',
      entityType: 'fm_chart_of_accounts',
      entityId: saved.id,
      metadata: { code: saved.code, name: saved.name, type: saved.type },
    });

    return saved;
  }

  async getAccount(accountId: string, organizationId: string): Promise<FMChartOfAccount> {
    const account = await this.accountRepo.findOne({
      where: { id: accountId, organizationId },
      relations: ['parent', 'children'],
    });
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  async listAccounts(
    organizationId: string,
    filters?: { type?: AccountType; isActive?: boolean; parentId?: string },
  ): Promise<FMChartOfAccount[]> {
    const query = this.accountRepo.createQueryBuilder('a').where('a.organizationId = :organizationId', { organizationId });
    if (filters?.type) query.andWhere('a.type = :type', { type: filters.type });
    if (filters?.isActive !== undefined) query.andWhere('a.isActive = :isActive', { isActive: filters.isActive });
    if (filters?.parentId) query.andWhere('a.parentId = :parentId', { parentId: filters.parentId });
    return query.orderBy('a.code', 'ASC').getMany();
  }

  async getAccountHierarchy(organizationId: string): Promise<FMChartOfAccount[]> {
    const accounts = await this.accountRepo.find({
      where: { organizationId, isActive: true },
      order: { code: 'ASC' },
    });

    // Build hierarchy
    const accountMap = new Map(accounts.map((a) => [a.id, { ...a, children: [] as FMChartOfAccount[] }]));
    const roots: FMChartOfAccount[] = [];

    for (const account of accounts) {
      const node = accountMap.get(account.id)!;
      if (account.parentId) {
        const parent = accountMap.get(account.parentId);
        if (parent) parent.children.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  // ==================== JOURNAL ENTRIES ====================

  async createJournalEntry(
    organizationId: string,
    userId: string,
    data: JournalEntryData,
  ): Promise<FMJournalEntry> {
    // Validate lines balance
    const totalDebit = data.lines.reduce((sum, l) => sum + (l.debit || 0), 0);
    const totalCredit = data.lines.reduce((sum, l) => sum + (l.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new BadRequestException('Journal entry must balance: total debits must equal total credits');
    }

    // Validate accounts exist
    for (const line of data.lines) {
      const account = await this.accountRepo.findOne({ where: { id: line.accountId, organizationId, isActive: true } });
      if (!account) throw new NotFoundException(`Account ${line.accountId} not found or inactive`);
    }

    const referenceNumber = await this.generateReferenceNumber(organizationId, data.type);

    const entry = this.journalEntryRepo.create({
      referenceNumber,
      type: data.type,
      transactionDate: data.transactionDate,
      description: data.description,
      memo: data.memo,
      totalDebit,
      totalCredit,
      sourceDocumentId: data.sourceDocumentId,
      sourceDocumentType: data.sourceDocumentType,
      isRecurring: data.isRecurring || false,
      recurringConfig: data.recurringConfig,
      organizationId,
      createdById: userId,
      status: TransactionStatus.DRAFT,
    });

    const saved = await this.journalEntryRepo.save(entry);

    // Create lines
    const lines = data.lines.map((line, index) =>
      this.journalEntryLineRepo.create({
        journalEntryId: saved.id,
        accountId: line.accountId,
        debit: line.debit || 0,
        credit: line.credit || 0,
        description: line.description,
        dimensions: line.dimensions,
        lineNumber: index + 1,
        organizationId,
      }),
    );
    await this.journalEntryLineRepo.save(lines);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_journal_entry.create',
      entityType: 'fm_journal_entries',
      entityId: saved.id,
      metadata: { referenceNumber: saved.referenceNumber, type: saved.type, totalDebit, totalCredit },
    });

    return saved;
  }

  async postJournalEntry(
    entryId: string,
    organizationId: string,
    userId: string,
    postingDate?: Date,
  ): Promise<FMJournalEntry> {
    const entry = await this.journalEntryRepo.findOne({
      where: { id: entryId, organizationId },
      relations: ['lines', 'lines.account'],
    });
    if (!entry) throw new NotFoundException('Journal entry not found');
    if (entry.status !== TransactionStatus.DRAFT) {
      throw new BadRequestException('Only draft entries can be posted');
    }

    entry.status = TransactionStatus.POSTED;
    entry.postingDate = postingDate || new Date();
    entry.postedById = userId;
    const saved = await this.journalEntryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_journal_entry.post',
      entityType: 'fm_journal_entries',
      entityId: entryId,
      metadata: { referenceNumber: entry.referenceNumber, postingDate: entry.postingDate },
    });

    this.eventEmitter.emit('fm.journal_entry.posted', { entry: saved });
    return saved;
  }

  async voidJournalEntry(
    entryId: string,
    organizationId: string,
    userId: string,
    reason: string,
  ): Promise<FMJournalEntry> {
    const entry = await this.journalEntryRepo.findOne({ where: { id: entryId, organizationId } });
    if (!entry) throw new NotFoundException('Journal entry not found');
    if (entry.status !== TransactionStatus.POSTED) {
      throw new BadRequestException('Only posted entries can be voided');
    }

    entry.status = TransactionStatus.VOIDED;
    const saved = await this.journalEntryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_journal_entry.void',
      entityType: 'fm_journal_entries',
      entityId: entryId,
      metadata: { reason },
    });

    return saved;
  }

  async reverseJournalEntry(
    entryId: string,
    organizationId: string,
    userId: string,
    reversalDate: Date,
    reason: string,
  ): Promise<FMJournalEntry> {
    const entry = await this.journalEntryRepo.findOne({
      where: { id: entryId, organizationId },
      relations: ['lines'],
    });
    if (!entry) throw new NotFoundException('Journal entry not found');
    if (entry.status !== TransactionStatus.POSTED) {
      throw new BadRequestException('Only posted entries can be reversed');
    }

    // Create reversal entry
    const reversalLines = entry.lines.map((line) => ({
      accountId: line.accountId,
      debit: line.credit,
      credit: line.debit,
      description: `Reversal: ${line.description || ''}`,
      dimensions: line.dimensions,
    }));

    const reversal = await this.createJournalEntry(organizationId, userId, {
      type: TransactionType.REVERSAL,
      transactionDate: reversalDate,
      description: `Reversal of ${entry.referenceNumber}: ${reason}`,
      lines: reversalLines,
      sourceDocumentId: entry.id,
      sourceDocumentType: 'journal_entry',
    });

    entry.status = TransactionStatus.REVERSED;
    entry.reversedEntryId = reversal.id;
    await this.journalEntryRepo.save(entry);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_journal_entry.reverse',
      entityType: 'fm_journal_entries',
      entityId: entryId,
      metadata: { reversalId: reversal.id, reason },
    });

    return reversal;
  }

  async getJournalEntry(entryId: string, organizationId: string): Promise<FMJournalEntry> {
    const entry = await this.journalEntryRepo.findOne({
      where: { id: entryId, organizationId },
      relations: ['lines', 'lines.account', 'createdBy', 'postedBy', 'approvedBy'],
    });
    if (!entry) throw new NotFoundException('Journal entry not found');
    return entry;
  }

  async listJournalEntries(
    organizationId: string,
    filters?: { status?: TransactionStatus; type?: TransactionType; dateRange?: { start: Date; end: Date }; accountId?: string },
  ): Promise<FMJournalEntry[]> {
    const query = this.journalEntryRepo.createQueryBuilder('je').where('je.organizationId = :organizationId', { organizationId });
    if (filters?.status) query.andWhere('je.status = :status', { status: filters.status });
    if (filters?.type) query.andWhere('je.type = :type', { type: filters.type });
    if (filters?.dateRange) {
      query.andWhere('je.transactionDate BETWEEN :start AND :end', {
        start: filters.dateRange.start,
        end: filters.dateRange.end,
      });
    }
    if (filters?.accountId) {
      query.innerJoin('je.lines', 'line').andWhere('line.accountId = :accountId', { accountId: filters.accountId });
    }
    return query.orderBy('je.transactionDate', 'DESC').addOrderBy('je.createdAt', 'DESC').getMany();
  }

  private async generateReferenceNumber(organizationId: string, type: TransactionType): Promise<string> {
    const prefix = type.substring(0, 3).toUpperCase();
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.journalEntryRepo.count({
      where: { organizationId, createdAt: MoreThan(new Date(new Date().setHours(0, 0, 0, 0))) },
    });
    return `${prefix}-${date}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== INVOICES ====================

  async createInvoice(
    organizationId: string,
    userId: string,
    data: InvoiceData,
  ): Promise<FMInvoice> {
    const invoiceNumber = await this.generateInvoiceNumber(organizationId);

    // Calculate totals
    let subtotal = 0;
    let taxAmount = 0;
    const taxBreakdown: Record<string, number> = {};

    for (const item of data.lineItems) {
      const itemSubtotal = item.quantity * item.unitPrice;
      const discount = item.discount || 0;
      const itemTotal = itemSubtotal - discount;
      subtotal += itemTotal;

      if (item.taxCodeId) {
        const taxCode = await this.taxCodeRepo.findOne({ where: { id: item.taxCodeId, organizationId } });
        if (taxCode) {
          const itemTax = (itemTotal * taxCode.rate) / 100;
          taxAmount += itemTax;
          taxBreakdown[taxCode.code] = (taxBreakdown[taxCode.code] || 0) + itemTax;
        }
      }
    }

    const totalAmount = subtotal + taxAmount;

    const invoice = this.invoiceRepo.create({
      ...data,
      invoiceNumber,
      subtotal,
      taxAmount,
      totalAmount,
      amountDue: totalAmount,
      taxBreakdown: Object.entries(taxBreakdown).map(([code, amount]) => ({ code, amount })),
      organizationId,
      createdById: userId,
      status: InvoiceStatus.DRAFT,
    });

    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_invoice.create',
      entityType: 'fm_invoices',
      entityId: saved.id,
      metadata: { invoiceNumber: saved.invoiceNumber, customerId: saved.customerId, totalAmount },
    });

    return saved;
  }

  async sendInvoice(invoiceId: string, organizationId: string, userId: string): Promise<FMInvoice> {
    const invoice = await this.invoiceRepo.findOne({ where: { id: invoiceId, organizationId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException('Only draft invoices can be sent');
    }

    invoice.status = InvoiceStatus.SENT;
    invoice.sentAt = new Date();
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_invoice.send',
      entityType: 'fm_invoices',
      entityId: invoiceId,
    });

    // Create journal entry for revenue recognition
    await this.createRevenueJournalEntry(invoice, organizationId, userId);

    return saved;
  }

  async getInvoice(invoiceId: string, organizationId: string): Promise<FMInvoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organizationId },
      relations: ['payments', 'creditNotes'],
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async listInvoices(
    organizationId: string,
    filters?: { status?: InvoiceStatus; customerId?: string; dateRange?: { start: Date; end: Date } },
  ): Promise<FMInvoice[]> {
    const query = this.invoiceRepo.createQueryBuilder('i').where('i.organizationId = :organizationId', { organizationId });
    if (filters?.status) query.andWhere('i.status = :status', { status: filters.status });
    if (filters?.customerId) query.andWhere('i.customerId = :customerId', { customerId: filters.customerId });
    if (filters?.dateRange) {
      query.andWhere('i.invoiceDate BETWEEN :start AND :end', {
        start: filters.dateRange.start,
        end: filters.dateRange.end,
      });
    }
    return query.orderBy('i.invoiceDate', 'DESC').getMany();
  }

  private async createRevenueJournalEntry(invoice: FMInvoice, organizationId: string, userId: string): Promise<void> {
    const revenueAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.REVENUE, subType: AccountSubType.OPERATING_REVENUE, isActive: true },
    });
    const receivableAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.ASSET, subType: AccountSubType.CURRENT_ASSET, code: '1200', isActive: true },
    });

    if (!revenueAccount || !receivableAccount) {
      this.logger.warn('Default revenue/receivable accounts not configured');
      return;
    }

    const lines = [
      { accountId: receivableAccount.id, debit: invoice.totalAmount, description: `Invoice ${invoice.invoiceNumber}` },
      { accountId: revenueAccount.id, credit: invoice.subtotal, description: `Revenue from ${invoice.invoiceNumber}` },
    ];

    // Add tax lines
    for (const tax of invoice.taxBreakdown || []) {
      const taxAccount = await this.accountRepo.findOne({
        where: { organizationId, type: AccountType.LIABILITY, subType: AccountSubType.CURRENT_LIABILITY, code: '2100', isActive: true },
      });
      if (taxAccount) {
        lines.push({ accountId: taxAccount.id, credit: tax.amount, description: `Tax ${tax.code} from ${invoice.invoiceNumber}` });
      }
    }

    await this.createJournalEntry(organizationId, userId, {
      type: TransactionType.INVOICE,
      transactionDate: invoice.invoiceDate,
      description: `Revenue recognition for invoice ${invoice.invoiceNumber}`,
      lines,
      sourceDocumentId: invoice.id,
      sourceDocumentType: 'invoice',
    });
  }

  private async generateInvoiceNumber(organizationId: string): Promise<string> {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.invoiceRepo.count({
      where: { organizationId, createdAt: MoreThan(new Date(new Date().setHours(0, 0, 0, 0))) },
    });
    return `INV-${date}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== BILLS ====================

  async createBill(
    organizationId: string,
    userId: string,
    data: BillData,
  ): Promise<FMBill> {
    const billNumber = await this.generateBillNumber(organizationId);

    let subtotal = 0;
    let taxAmount = 0;
    const taxBreakdown: Record<string, number> = {};

    for (const item of data.lineItems) {
      const itemSubtotal = item.quantity * item.unitPrice;
      subtotal += itemSubtotal;

      if (item.taxCodeId) {
        const taxCode = await this.taxCodeRepo.findOne({ where: { id: item.taxCodeId, organizationId } });
        if (taxCode) {
          const itemTax = (itemSubtotal * taxCode.rate) / 100;
          taxAmount += itemTax;
          taxBreakdown[taxCode.code] = (taxBreakdown[taxCode.code] || 0) + itemTax;
        }
      }
    }

    const totalAmount = subtotal + taxAmount;

    const bill = this.billRepo.create({
      ...data,
      billNumber,
      subtotal,
      taxAmount,
      totalAmount,
      amountDue: totalAmount,
      taxBreakdown: Object.entries(taxBreakdown).map(([code, amount]) => ({ code, amount })),
      organizationId,
      createdById: userId,
      status: BillStatus.DRAFT,
    });

    const saved = await this.billRepo.save(bill);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_bill.create',
      entityType: 'fm_bills',
      entityId: saved.id,
      metadata: { billNumber: saved.billNumber, vendorId: saved.vendorId, totalAmount },
    });

    return saved;
  }

  async approveBill(billId: string, organizationId: string, userId: string): Promise<FMBill> {
    const bill = await this.billRepo.findOne({ where: { id: billId, organizationId } });
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Only draft bills can be approved');
    }

    bill.status = BillStatus.APPROVED;
    bill.approvedAt = new Date();
    bill.approvedById = userId;
    const saved = await this.billRepo.save(bill);

    // Create journal entry for expense recognition
    await this.createExpenseJournalEntry(bill, organizationId, userId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_bill.approve',
      entityType: 'fm_bills',
      entityId: billId,
    });

    return saved;
  }

  async getBill(billId: string, organizationId: string): Promise<FMBill> {
    const bill = await this.billRepo.findOne({
      where: { id: billId, organizationId },
      relations: ['payments'],
    });
    if (!bill) throw new NotFoundException('Bill not found');
    return bill;
  }

  async listBills(
    organizationId: string,
    filters?: { status?: BillStatus; vendorId?: string; dateRange?: { start: Date; end: Date } },
  ): Promise<FMBill[]> {
    const query = this.billRepo.createQueryBuilder('b').where('b.organizationId = :organizationId', { organizationId });
    if (filters?.status) query.andWhere('b.status = :status', { status: filters.status });
    if (filters?.vendorId) query.andWhere('b.vendorId = :vendorId', { vendorId: filters.vendorId });
    if (filters?.dateRange) {
      query.andWhere('b.billDate BETWEEN :start AND :end', {
        start: filters.dateRange.start,
        end: filters.dateRange.end,
      });
    }
    return query.orderBy('b.billDate', 'DESC').getMany();
  }

  private async createExpenseJournalEntry(bill: FMBill, organizationId: string, userId: string): Promise<void> {
    const payableAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.LIABILITY, subType: AccountSubType.CURRENT_LIABILITY, code: '2000', isActive: true },
    });

    if (!payableAccount) {
      this.logger.warn('Default payable account not configured');
      return;
    }

    const lines: Array<any> = [
      { accountId: payableAccount.id, credit: bill.totalAmount, description: `Bill ${bill.billNumber}` },
    ];

    // Add expense lines
    for (const item of bill.lineItems) {
      const expenseAccount = await this.accountRepo.findOne({
        where: { id: item.accountId, organizationId, isActive: true },
      });
      if (expenseAccount) {
        lines.push({
          accountId: expenseAccount.id,
          debit: item.quantity * item.unitPrice,
          description: `Expense from ${bill.billNumber}: ${item.description}`,
        });
      }
    }

    // Add tax lines
    for (const tax of bill.taxBreakdown || []) {
      const taxAccount = await this.accountRepo.findOne({
        where: { organizationId, type: AccountType.ASSET, subType: AccountSubType.CURRENT_ASSET, code: '1300', isActive: true },
      });
      if (taxAccount) {
        lines.push({ accountId: taxAccount.id, debit: tax.amount, description: `Input tax ${tax.code} from ${bill.billNumber}` });
      }
    }

    await this.createJournalEntry(organizationId, userId, {
      type: TransactionType.BILL,
      transactionDate: bill.billDate,
      description: `Expense recognition for bill ${bill.billNumber}`,
      lines,
      sourceDocumentId: bill.id,
      sourceDocumentType: 'bill',
    });
  }

  private async generateBillNumber(organizationId: string): Promise<string> {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.billRepo.count({
      where: { organizationId, createdAt: MoreThan(new Date(new Date().setHours(0, 0, 0, 0))) },
    });
    return `BILL-${date}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== PAYMENTS ====================

  async createPayment(
    organizationId: string,
    userId: string,
    data: PaymentData,
  ): Promise<FMPayment> {
    const paymentNumber = await this.generatePaymentNumber(organizationId);

    const payment = this.paymentRepo.create({
      ...data,
      paymentNumber,
      organizationId,
      createdById: userId,
      status: 'pending',
    });

    const saved = await this.paymentRepo.save(payment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_payment.create',
      entityType: 'fm_payments',
      entityId: saved.id,
      metadata: { paymentNumber: saved.paymentNumber, amount: saved.amount, method: saved.method },
    });

    return saved;
  }

  async processPayment(paymentId: string, organizationId: string, userId: string): Promise<FMPayment> {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId, organizationId },
      relations: ['invoice', 'bill'],
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== 'pending') {
      throw new BadRequestException('Only pending payments can be processed');
    }

    // In production, integrate with payment gateway
    // For now, mark as completed
    payment.status = 'completed';
    payment.processedAt = new Date();
    const saved = await this.paymentRepo.save(payment);

    // Update invoice/bill
    if (payment.invoice) {
      payment.invoice.amountPaid += payment.amount;
      payment.invoice.amountDue = Math.max(0, payment.invoice.totalAmount - payment.invoice.amountPaid);
      if (payment.invoice.amountDue === 0) {
        payment.invoice.status = InvoiceStatus.PAID;
        payment.invoice.paidAt = new Date();
      } else if (payment.invoice.amountPaid > 0) {
        payment.invoice.status = InvoiceStatus.PARTIAL;
      }
      await this.invoiceRepo.save(payment.invoice);

      // Create journal entry for receipt
      await this.createReceiptJournalEntry(payment, organizationId, userId);
    }

    if (payment.bill) {
      payment.bill.amountPaid += payment.amount;
      payment.bill.amountDue = Math.max(0, payment.bill.totalAmount - payment.bill.amountPaid);
      if (payment.bill.amountDue === 0) {
        payment.bill.status = BillStatus.PAID;
      }
      await this.billRepo.save(payment.bill);

      // Create journal entry for payment
      await this.createPaymentJournalEntry(payment, organizationId, userId);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'fm_payment.process',
      entityType: 'fm_payments',
      entityId: paymentId,
    });

    return saved;
  }

  private async createReceiptJournalEntry(payment: FMPayment, organizationId: string, userId: string): Promise<void> {
    const bankAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.ASSET, subType: AccountSubType.CURRENT_ASSET, code: '1000', isActive: true },
    });
    const receivableAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.ASSET, subType: AccountSubType.CURRENT_ASSET, code: '1200', isActive: true },
    });

    if (!bankAccount || !receivableAccount) return;

    await this.createJournalEntry(organizationId, userId, {
      type: TransactionType.RECEIPT,
      transactionDate: payment.paymentDate,
      description: `Payment received for invoice ${payment.invoice?.invoiceNumber}`,
      lines: [
        { accountId: bankAccount.id, debit: payment.amount, description: `Payment via ${payment.method}` },
        { accountId: receivableAccount.id, credit: payment.amount, description: `Receipt for ${payment.invoice?.invoiceNumber}` },
      ],
      sourceDocumentId: payment.id,
      sourceDocumentType: 'payment',
    });
  }

  private async createPaymentJournalEntry(payment: FMPayment, organizationId: string, userId: string): Promise<void> {
    const bankAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.ASSET, subType: AccountSubType.CURRENT_ASSET, code: '1000', isActive: true },
    });
    const payableAccount = await this.accountRepo.findOne({
      where: { organizationId, type: AccountType.LIABILITY, subType: AccountSubType.CURRENT_LIABILITY, code: '2000', isActive: true },
    });

    if (!bankAccount || !payableAccount) return;

    await this.createJournalEntry(organizationId, userId, {
      type: TransactionType.PAYMENT,
      transactionDate: payment.paymentDate,
      description: `Payment made for bill ${payment.bill?.billNumber}`,
      lines: [
        { accountId: payableAccount.id, debit: payment.amount, description: `Payment for ${payment.bill?.billNumber}` },
        { accountId: bankAccount.id, credit: payment.amount, description: `Payment via ${payment.method}` },
      ],
      sourceDocumentId: payment.id,
      sourceDocumentType: 'payment',
    });
  }

  private async generatePaymentNumber(organizationId: string): Promise<string> {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.paymentRepo.count({
      where: { organizationId, createdAt: MoreThan(new Date(new Date().setHours(0, 0, 0, 0))) },
    });
    return `PMT-${date}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== TAX MANAGEMENT ====================

  async createTaxCode(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      type: TaxType;
      jurisdiction: TaxJurisdiction;
      rate: number;
      applicability?: Record<string, any>;
      exemptions?: Record<string, any>;
    },
  ): Promise<FMTaxCode> {
    const existing = await this.taxCodeRepo.findOne({ where: { code: data.code, organizationId } });
    if (existing) throw new BadRequestException('Tax code already exists');

    const taxCode = this.taxCodeRepo.create({ ...data, organizationId });
    return this.taxCodeRepo.save(taxCode);
  }

  async getTaxCodes(organizationId: string): Promise<FMTaxCode[]> {
    return this.taxCodeRepo.find({ where: { organizationId, isActive: true }, order: { code: 'ASC' } });
  }

  async calculateTax(
    organizationId: string,
    data: { amount: number; taxCodeIds: string[] },
  ): Promise<{ totalTax: number; breakdown: Array<{ taxCodeId: string; code: string; rate: number; amount: number }> }> {
    let totalTax = 0;
    const breakdown: Array<{ taxCodeId: string; code: string; rate: number; amount: number }> = [];

    for (const taxCodeId of data.taxCodeIds) {
      const taxCode = await this.taxCodeRepo.findOne({ where: { id: taxCodeId, organizationId } });
      if (taxCode) {
        const amount = (data.amount * taxCode.rate) / 100;
        totalTax += amount;
        breakdown.push({ taxCodeId, code: taxCode.code, rate: taxCode.rate, amount });
      }
    }

    return { totalTax, breakdown };
  }

  // ==================== FINANCIAL REPORTS ====================

  async generateReport(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      type: FinancialReportType;
      period: ReportingPeriod;
      periodStart: Date;
      periodEnd: Date;
      parameters?: Record<string, any>;
    },
  ): Promise<FMFinancialReport> {
    const report = this.reportRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      status: 'generating',
    });

    const saved = await this.reportRepo.save(report);

    // Generate report asynchronously
    this.executeReportGeneration(saved.id).catch((err) => {
      this.logger.error(`Report generation ${saved.id} failed:`, err);
    });

    return saved;
  }

  private async executeReportGeneration(reportId: string): Promise<void> {
    const report = await this.reportRepo.findOne({ where: { id: reportId } });
    if (!report) return;

    try {
      let data: Record<string, any> = {};

      switch (report.type) {
        case FinancialReportType.BALANCE_SHEET:
          data = await this.generateBalanceSheet(report.organizationId, report.periodEnd);
          break;
        case FinancialReportType.INCOME_STATEMENT:
          data = await this.generateIncomeStatement(report.organizationId, report.periodStart, report.periodEnd);
          break;
        case FinancialReportType.CASH_FLOW:
          data = await this.generateCashFlow(report.organizationId, report.periodStart, report.periodEnd);
          break;
        case FinancialReportType.TRIAL_BALANCE:
          data = await this.generateTrialBalance(report.organizationId, report.periodEnd);
          break;
        case FinancialReportType.AGED_RECEIVABLES:
          data = await this.generateAgedReceivables(report.organizationId, report.periodEnd);
          break;
        case FinancialReportType.AGED_PAYABLES:
          data = await this.generateAgedPayables(report.organizationId, report.periodEnd);
          break;
      }

      report.status = 'completed';
      report.data = data;
      report.completedAt = new Date();
      await this.reportRepo.save(report);
    } catch (error) {
      report.status = 'failed';
      report.errorMessage = error.message;
      await this.reportRepo.save(report);
    }
  }

  private async generateBalanceSheet(organizationId: string, asOfDate: Date): Promise<Record<string, any>> {
    const accounts = await this.accountRepo.find({ where: { organizationId, isActive: true } });
    const balances = await this.getAccountBalances(organizationId, asOfDate);

    const assets: Record<string, any> = { current: [], fixed: [], intangible: [], total: 0 };
    const liabilities: Record<string, any> = { current: [], longTerm: [], total: 0 };
    const equity: Record<string, any> = { accounts: [], total: 0 };

    for (const account of accounts) {
      const balance = balances.get(account.id) || 0;
      const accountData = { ...account, balance };

      if (account.type === AccountType.ASSET) {
        if (account.subType === AccountSubType.CURRENT_ASSET) assets.current.push(accountData);
        else if (account.subType === AccountSubType.FIXED_ASSET) assets.fixed.push(accountData);
        else if (account.subType === AccountSubType.INTANGIBLE_ASSET) assets.intangible.push(accountData);
        assets.total += balance;
      } else if (account.type === AccountType.LIABILITY) {
        if (account.subType === AccountSubType.CURRENT_LIABILITY) liabilities.current.push(accountData);
        else if (account.subType === AccountSubType.LONG_TERM_LIABILITY) liabilities.longTerm.push(accountData);
        liabilities.total += balance;
      } else if (account.type === AccountType.EQUITY) {
        equity.accounts.push(accountData);
        equity.total += balance;
      }
    }

    return { assets, liabilities, equity, asOfDate, balanced: Math.abs(assets.total - (liabilities.total + equity.total)) < 0.01 };
  }

  private async generateIncomeStatement(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Record<string, any>> {
    const accounts = await this.accountRepo.find({
      where: { organizationId, type: In([AccountType.REVENUE, AccountType.EXPENSE]), isActive: true },
    });
    const balances = await this.getAccountBalancesForPeriod(organizationId, startDate, endDate);

    const revenue: Record<string, any> = { operating: [], nonOperating: [], total: 0 };
    const expenses: Record<string, any> = { operating: [], cogs: [], depreciation: [], interest: [], tax: [], total: 0 };

    for (const account of accounts) {
      const balance = balances.get(account.id) || 0;
      const accountData = { ...account, balance };

      if (account.type === AccountType.REVENUE) {
        if (account.subType === AccountSubType.OPERATING_REVENUE) revenue.operating.push(accountData);
        else revenue.nonOperating.push(accountData);
        revenue.total += balance;
      } else if (account.type === AccountType.EXPENSE) {
        if (account.subType === AccountSubType.OPERATING_EXPENSE) expenses.operating.push(accountData);
        else if (account.subType === AccountSubType.COGS) expenses.cogs.push(accountData);
        else if (account.subType === AccountSubType.DEPRECIATION) expenses.depreciation.push(accountData);
        else if (account.subType === AccountSubType.INTEREST_EXPENSE) expenses.interest.push(accountData);
        else if (account.subType === AccountSubType.TAX_EXPENSE) expenses.tax.push(accountData);
        expenses.total += balance;
      }
    }

    return { revenue, expenses, netIncome: revenue.total - expenses.total, period: { start: startDate, end: endDate } };
  }

  private async generateCashFlow(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Record<string, any>> {
    // Simplified cash flow - in production, use indirect method
    const entries = await this.journalEntryLineRepo
      .createQueryBuilder('line')
      .innerJoin('line.journalEntry', 'je')
      .where('je.organizationId = :organizationId', { organizationId })
      .andWhere('je.status = :status', { status: TransactionStatus.POSTED })
      .andWhere('je.transactionDate BETWEEN :start AND :end', { start: startDate, end: endDate })
      .innerJoin('line.account', 'account')
      .where('account.type = :type', { type: AccountType.ASSET })
      .andWhere('account.subType = :subType', { subType: AccountSubType.CURRENT_ASSET })
      .andWhere('account.code = :code', { code: '1000' }) // Cash account
      .getMany();

    const cashIn = entries.filter((e) => e.debit > 0).reduce((sum, e) => sum + e.debit, 0);
    const cashOut = entries.filter((e) => e.credit > 0).reduce((sum, e) => sum + e.credit, 0);

    return {
      operating: { cashIn, cashOut, net: cashIn - cashOut },
      investing: { cashIn: 0, cashOut: 0, net: 0 },
      financing: { cashIn: 0, cashOut: 0, net: 0 },
      netChange: cashIn - cashOut,
      period: { start: startDate, end: endDate },
    };
  }

  private async generateTrialBalance(organizationId: string, asOfDate: Date): Promise<Record<string, any>> {
    const accounts = await this.accountRepo.find({ where: { organizationId, isActive: true } });
    const balances = await this.getAccountBalances(organizationId, asOfDate);

    const lines = accounts.map((account) => {
      const balance = balances.get(account.id) || 0;
      return {
        accountCode: account.code,
        accountName: account.name,
        debit: balance > 0 ? balance : 0,
        credit: balance < 0 ? Math.abs(balance) : 0,
      };
    });

    const totalDebit = lines.reduce((sum, l) => sum + l.debit, 0);
    const totalCredit = lines.reduce((sum, l) => sum + l.credit, 0);

    return { lines, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.01, asOfDate };
  }

  private async generateAgedReceivables(organizationId: string, asOfDate: Date): Promise<Record<string, any>> {
    const invoices = await this.invoiceRepo.find({
      where: { organizationId, status: In([InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE]) },
    });

    const buckets = {
      current: [] as any[],
      '1-30': [] as any[],
      '31-60': [] as any[],
      '61-90': [] as any[],
      '90+': [] as any[],
    };

    for (const invoice of invoices) {
      const daysOverdue = Math.floor((asOfDate.getTime() - invoice.dueDate.getTime()) / (1000 * 60 * 60 * 24));
      let bucket = 'current';
      if (daysOverdue > 0 && daysOverdue <= 30) bucket = '1-30';
      else if (daysOverdue > 30 && daysOverdue <= 60) bucket = '31-60';
      else if (daysOverdue > 60 && daysOverdue <= 90) bucket = '61-90';
      else if (daysOverdue > 90) bucket = '90+';

      buckets[bucket].push({
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        dueDate: invoice.dueDate,
        amountDue: invoice.amountDue,
        daysOverdue,
      });
    }

    return { buckets, asOfDate };
  }

  private async generateAgedPayables(organizationId: string, asOfDate: Date): Promise<Record<string, any>> {
    const bills = await this.billRepo.find({
      where: { organizationId, status: In([BillStatus.APPROVED, BillStatus.SCHEDULED, BillStatus.OVERDUE, BillStatus.DISPUTED]) },
    });

    const buckets = {
      current: [] as any[],
      '1-30': [] as any[],
      '31-60': [] as any[],
      '61-90': [] as any[],
      '90+': [] as any[],
    };

    for (const bill of bills) {
      const daysOverdue = Math.floor((asOfDate.getTime() - bill.dueDate.getTime()) / (1000 * 60 * 60 * 24));
      let bucket = 'current';
      if (daysOverdue > 0 && daysOverdue <= 30) bucket = '1-30';
      else if (daysOverdue > 30 && daysOverdue <= 60) bucket = '31-60';
      else if (daysOverdue > 60 && daysOverdue <= 90) bucket = '61-90';
      else if (daysOverdue > 90) bucket = '90+';

      buckets[bucket].push({
        billNumber: bill.billNumber,
        vendorName: bill.vendorName,
        dueDate: bill.dueDate,
        amountDue: bill.amountDue,
        daysOverdue,
      });
    }

    return { buckets, asOfDate };
  }

  private async getAccountBalances(organizationId: string, asOfDate: Date): Promise<Map<string, number>> {
    const lines = await this.journalEntryLineRepo
      .createQueryBuilder('line')
      .innerJoin('line.journalEntry', 'je')
      .where('je.organizationId = :organizationId', { organizationId })
      .andWhere('je.status = :status', { status: TransactionStatus.POSTED })
      .andWhere('je.transactionDate <= :asOfDate', { asOfDate })
      .select('line.accountId', 'accountId')
      .addSelect('SUM(line.debit - line.credit)', 'balance')
      .groupBy('line.accountId')
      .getRawMany();

    const balances = new Map<string, number>();
    for (const line of lines) {
      balances.set(line.accountId, parseFloat(line.balance) || 0);
    }
    return balances;
  }

  private async getAccountBalancesForPeriod(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Map<string, number>> {
    const lines = await this.journalEntryLineRepo
      .createQueryBuilder('line')
      .innerJoin('line.journalEntry', 'je')
      .where('je.organizationId = :organizationId', { organizationId })
      .andWhere('je.status = :status', { status: TransactionStatus.POSTED })
      .andWhere('je.transactionDate BETWEEN :start AND :end', { start: startDate, end: endDate })
      .select('line.accountId', 'accountId')
      .addSelect('SUM(line.debit - line.credit)', 'balance')
      .groupBy('line.accountId')
      .getRawMany();

    const balances = new Map<string, number>();
    for (const line of lines) {
      balances.set(line.accountId, parseFloat(line.balance) || 0);
    }
    return balances;
  }

  // ==================== BUDGETS ====================

  async createBudget(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      fiscalYear: number;
      period: number;
      accountId: string;
      budgetedAmount: number;
    },
  ): Promise<FMBudget> {
    const budget = this.budgetRepo.create({ ...data, organizationId, createdById: userId });
    return this.budgetRepo.save(budget);
  }

  async getBudgets(organizationId: string, fiscalYear?: number): Promise<FMBudget[]> {
    const query = this.budgetRepo.createQueryBuilder('b').where('b.organizationId = :organizationId', { organizationId });
    if (fiscalYear) query.andWhere('b.fiscalYear = :fiscalYear', { fiscalYear });
    return query.orderBy('b.fiscalYear', 'DESC').addOrderBy('b.period', 'ASC').getMany();
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkOverdueInvoices(): Promise<void> {
    const overdueInvoices = await this.invoiceRepo.find({
      where: { status: In([InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIAL]), dueDate: LessThan(new Date()) },
    });

    for (const invoice of overdueInvoices) {
      invoice.status = InvoiceStatus.OVERDUE;
      await this.invoiceRepo.save(invoice);

      await this.notifyOrganizationUsers(invoice.organizationId, {
        type: 'fm_invoice_overdue',
        title: `Invoice Overdue: ${invoice.invoiceNumber}`,
        body: `Invoice ${invoice.invoiceNumber} for ${invoice.customerName} is overdue by ${Math.floor((new Date().getTime() - invoice.dueDate.getTime()) / (1000 * 60 * 60 * 24))} days`,
        priority: 'high',
        action_data: { invoiceId: invoice.id },
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkOverdueBills(): Promise<void> {
    const overdueBills = await this.billRepo.find({
      where: { status: In([BillStatus.APPROVED, BillStatus.SCHEDULED]), dueDate: LessThan(new Date()) },
    });

    for (const bill of overdueBills) {
      bill.status = BillStatus.OVERDUE;
      await this.billRepo.save(bill);

      await this.notifyOrganizationUsers(bill.organizationId, {
        type: 'fm_bill_overdue',
        title: `Bill Overdue: ${bill.billNumber}`,
        body: `Bill ${bill.billNumber} from ${bill.vendorName} is overdue`,
        priority: 'high',
        action_data: { billId: bill.id },
      });
    }
  }

  private async notifyOrganizationUsers(
    organizationId: string,
    notification: {
      type: string;
      title: string;
      body: string;
      priority?: string;
      action_data?: Record<string, any>;
    },
  ): Promise<void> {
    const users = await this.userRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      select: ['id'],
    });
    await Promise.all(users.map((user) => this.notificationsService.createNotification({
      userId: user.id,
      ...notification,
    })));
  }
}
