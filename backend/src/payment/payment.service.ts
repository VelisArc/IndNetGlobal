import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThan, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  Invoice,
  PaymentTransaction,
  PaymentTerm,
  CurrencyExchangeRate,
  RecurringInvoiceSchedule,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import {
  optionalDate,
  pickDefined,
  requireDate,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  nextRecurringDate,
  recurringDateOnly,
  RecurringFrequency,
} from './recurring-invoice.util';

export interface CreateInvoiceDto {
  organization_id: string;
  po_id?: string;
  invoice_number?: string;
  invoice_date?: string;
  due_date?: string;
  subtotal?: number;
  tax_amount?: number;
  shipping_amount?: number;
  discount_amount?: number;
  total_amount: number;
  currency?: string;
  notes?: string;
  line_items?: any[];
  type?: string;
  supplier_name?: string;
  shipping_cost?: number;
  discount?: number;
}

export interface RecordPaymentDto {
  organization_id: string;
  invoice_id?: string;
  po_id?: string;
  amount: number;
  currency?: string;
  payment_method: string;
  transaction_reference: string;
  bank_reference?: string;
  payment_date?: Date;
  notes?: string;
  reference?: string;
  transaction_type?: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(PaymentTransaction)
    private readonly txnRepo: Repository<PaymentTransaction>,
    @InjectRepository(PaymentTerm)
    private readonly termRepo: Repository<PaymentTerm>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(CurrencyExchangeRate)
    private readonly exchangeRateRepo: Repository<CurrencyExchangeRate>,
    @InjectRepository(RecurringInvoiceSchedule)
    private readonly recurringRepo: Repository<RecurringInvoiceSchedule>,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Payment Term Operations
  // ============================================================

  async createPaymentTerm(data: {
    organization_id: string;
    name: string;
    type: string;
    days: number;
    is_default?: boolean;
  }): Promise<PaymentTerm> {
    requireFields(data, ['name', 'type']);
    const name = requireString(data.name, 'name', { min: 2, max: 100 });
    const type = requireString(data.type, 'type', { max: 50 });
    const days = requireNumber(data.days ?? 0, 'days', {
      min: 0,
      max: 3650,
      required: true,
    });
    if (data.is_default) {
      await this.termRepo.update(
        { organization_id: data.organization_id, is_default: true },
        { is_default: false },
      );
    }
    const term = this.termRepo.create({
      ...data,
      name,
      type,
      days,
    } as any);
    const saved = (await this.termRepo.save(term)) as unknown as PaymentTerm;
    await this.auditService.log({
      organization_id: data.organization_id,
      action: 'payment_term.create',
      resource_type: 'payment_term',
      resource_id: saved.id,
    });
    return saved;
  }

  async getPaymentTerms(orgId: string): Promise<PaymentTerm[]> {
    return this.termRepo.find({
      where: { organization_id: orgId },
      order: { is_default: 'DESC', name: 'ASC' },
    });
  }

  async getPaymentTermById(id: string, orgId?: string): Promise<PaymentTerm> {
    const term = await this.termRepo.findOne({
      where: orgId ? { id, organization_id: orgId } : { id },
    });
    if (!term) throw new NotFoundException('Payment term not found');
    return term;
  }

  async updatePaymentTerm(
    id: string,
    data: Partial<PaymentTerm>,
    actorId?: string,
    orgId?: string,
  ): Promise<PaymentTerm> {
    const term = await this.getPaymentTermById(id, orgId);
    // The controller forwards the raw body, so copy only the fields a client
    // may edit. Ownership (`organization_id`), the id and timestamps stay
    // authoritative on the existing row.
    const changes = pickDefined<PaymentTerm>(data, [
      'name',
      'type',
      'days',
      'is_default',
      'is_active',
    ]);
    if (changes.is_default) {
      await this.termRepo.update(
        { organization_id: term.organization_id, is_default: true },
        { is_default: false },
      );
    }
    Object.assign(term, changes);
    const saved = await this.termRepo.save(term);
    await this.auditService.log({
      organization_id: term.organization_id,
      actor_user_id: actorId,
      action: 'payment_term.update',
      resource_type: 'payment_term',
      resource_id: id,
    });
    return saved;
  }

  async deletePaymentTerm(
    id: string,
    actorId?: string,
    orgId?: string,
  ): Promise<void> {
    const term = await this.getPaymentTermById(id, orgId);
    await this.termRepo.remove(term);
    await this.auditService.log({
      organization_id: term.organization_id,
      actor_user_id: actorId,
      action: 'payment_term.delete',
      resource_type: 'payment_term',
      resource_id: id,
    });
  }

  // ============================================================
  // Invoice Operations
  // ============================================================

  async createInvoice(
    dto: CreateInvoiceDto,
    actorId?: string,
  ): Promise<Invoice> {
    requireFields(dto, ['total_amount']);
    const total = requireNumber(dto.total_amount, 'total_amount', {
      min: 0,
      max: 1_000_000_000_000,
      required: true,
    });
    const subtotal =
      dto.subtotal === undefined
        ? total
        : requireNumber(dto.subtotal, 'subtotal', { min: 0 });
    const taxAmount = requireNumber(dto.tax_amount, 'tax_amount', {
      min: 0,
    });
    const shippingAmount = requireNumber(
      dto.shipping_amount,
      'shipping_amount',
      { min: 0 },
    );
    const discountAmount = requireNumber(
      dto.discount_amount,
      'discount_amount',
      { min: 0 },
    );
    const invoiceDate = requireDate(
      dto.invoice_date || new Date().toISOString().slice(0, 10),
      'invoice_date',
    );
    const dueDate = optionalDate(dto.due_date, 'due_date');
    if (dueDate && dueDate < invoiceDate) {
      throw new BadRequestException(
        'due_date cannot be earlier than invoice_date',
      );
    }
    const invoice = this.invoiceRepo.create({
      ...dto,
      po_id: dto.po_id || null,
      // Standalone (non-PO) invoices are valid; generate the human-readable
      // number and dates when the caller omits them.
      invoice_number:
        dto.invoice_number ||
        `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now()
          .toString()
          .slice(-6)}`,
      invoice_date: invoiceDate.toISOString().slice(0, 10),
      due_date: dueDate ? dueDate.toISOString().slice(0, 10) : dto.due_date,
      subtotal,
      tax_amount: taxAmount ?? dto.tax_amount,
      shipping_amount: shippingAmount ?? dto.shipping_amount,
      discount_amount: discountAmount ?? dto.discount_amount,
      total_amount: total,
      currency: dto.currency || 'INR',
      status: 'draft',
      amount_paid: 0,
      amount_remaining: total,
    } as any);
    const saved = (await this.invoiceRepo.save(invoice)) as unknown as Invoice;
    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_user_id: actorId,
      action: 'invoice.create',
      resource_type: 'invoice',
      resource_id: saved.id,
      metadata: { po_id: dto.po_id, total: dto.total_amount },
    });
    await this.webhooks?.dispatchEvent(dto.organization_id, 'invoice.created', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      po_id: saved.po_id,
      total_amount: saved.total_amount,
      currency: saved.currency,
      status: saved.status,
    });
    return saved;
  }

  async getInvoices(
    orgId: string,
    filters: { status?: string; poId?: string } = {},
  ): Promise<Invoice[]> {
    const where: any = { organization_id: orgId };
    if (filters.status) where.status = filters.status;
    if (filters.poId) where.po_id = filters.poId;
    return this.invoiceRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async getInvoiceById(id: string, orgId?: string): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: orgId ? { id, organization_id: orgId } : { id },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async updateInvoiceStatus(
    id: string,
    status: string,
    actorId?: string,
    orgId?: string,
  ): Promise<Invoice> {
    const allowedStatuses = [
      'draft',
      'issued',
      'sent',
      'partial',
      'paid',
      'overdue',
      'cancelled',
      'refunded',
    ];
    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException('Invalid invoice status');
    }
    const invoice = await this.getInvoiceById(id, orgId);
    invoice.status = status;
    if (status === 'paid') {
      // Keep the money fields consistent with the status. Marking an invoice
      // paid without a recorded transaction used to leave the full balance
      // outstanding, which allowed a second full payment to be recorded.
      invoice.amount_paid = Number(invoice.total_amount || 0);
      invoice.amount_remaining = 0;
      invoice.paid_at = new Date();
    }
    if (status === 'refunded') {
      invoice.amount_remaining = 0;
    }
    const saved = await this.invoiceRepo.save(invoice);
    await this.auditService.log({
      organization_id: invoice.organization_id,
      actor_user_id: actorId,
      action: `invoice.${status}`,
      resource_type: 'invoice',
      resource_id: id,
    });
    if (status === 'paid') {
      await this.webhooks?.dispatchEvent(
        invoice.organization_id,
        'invoice.paid',
        {
          invoice_id: saved.id,
          invoice_number: saved.invoice_number,
          po_id: saved.po_id,
          total_amount: saved.total_amount,
          currency: saved.currency,
          status: saved.status,
        },
      );
    }
    return saved;
  }

  // ============================================================
  // Payment Transaction Operations
  // ============================================================

  async recordPayment(
    dto: RecordPaymentDto,
    actorId?: string,
  ): Promise<PaymentTransaction> {
    return await this.dataSource.transaction(async (manager) => {
      const txnRepo = manager.getRepository(PaymentTransaction);
      const invoiceRepo = manager.getRepository(Invoice);

      const amount = Number(dto.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new BadRequestException(
          'Payment amount must be greater than zero',
        );
      }

      // A payment may only be recorded against an invoice in the caller's
      // organisation. Previously a foreign invoice id was silently ignored,
      // leaving an orphan payment (and later failing on NOT NULL columns).
      let invoice: Invoice | null = null;
      if (dto.invoice_id) {
        // Lock the invoice row so two concurrent payments cannot both pass
        // the outstanding check and push amount_paid past total_amount.
        invoice = await invoiceRepo.findOne({
          where: {
            id: dto.invoice_id,
            organization_id: dto.organization_id,
          },
          ...(this.dataSource.options.type === 'postgres'
            ? { lock: { mode: 'pessimistic_write' as const } }
            : {}),
        });
        if (!invoice) throw new NotFoundException('Invoice not found');
        const outstanding =
          Number(invoice.total_amount || 0) - Number(invoice.amount_paid || 0);
        if (amount > outstanding + 0.005) {
          throw new BadRequestException(
            `Payment exceeds the outstanding amount (${outstanding.toFixed(2)})`,
          );
        }
      }

      // Persist an explicit whitelist instead of spreading the request body:
      // a workspace admin must not be able to inject ledger-only fields such
      // as transaction_type=refund or reference_transaction_id and distorts
      // revenue/refund reporting.
      const txn = txnRepo.create({
        organization_id: dto.organization_id,
        invoice_id: dto.invoice_id || null,
        po_id: dto.po_id || null,
        amount,
        currency: dto.currency || invoice?.currency || 'INR',
        payment_method: dto.payment_method,
        transaction_type: 'payment',
        bank_reference: dto.bank_reference,
        notes: dto.notes,
        // The workspace form calls the bank/UTR field `reference_number`;
        // keep it as the reconcilable reference instead of discarding it.
        reference:
          (dto as any).reference ||
          (dto as any).reference_number ||
          (dto as any).transaction_reference ||
          undefined,
        transaction_reference:
          dto.transaction_reference ||
          `PAY-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)
            .toUpperCase()}`,
        status: 'completed',
        payment_date: dto.payment_date || new Date(),
      } as any);
      const saved = (await txnRepo.save(txn)) as unknown as PaymentTransaction;

      if (invoice) {
        invoice.amount_paid = Number(invoice.amount_paid || 0) + Number(amount);
        invoice.amount_remaining = Math.max(
          0,
          Number(invoice.total_amount || 0) - invoice.amount_paid,
        );
        invoice.status = invoice.amount_remaining <= 0 ? 'paid' : 'partial';
        if (invoice.status === 'paid') {
          invoice.paid_at = new Date();
        }
        await invoiceRepo.save(invoice);
      }

      await this.auditService.log({
        organization_id: dto.organization_id,
        actor_user_id: actorId,
        action: 'payment.record',
        resource_type: 'payment_transaction',
        resource_id: saved.id,
        metadata: {
          amount: dto.amount,
          method: dto.payment_method,
          invoice_id: dto.invoice_id,
        },
      });

      await this.webhooks?.dispatchEvent(dto.organization_id, 'invoice.paid', {
        transaction_id: saved.id,
        invoice_id: dto.invoice_id || null,
        amount: saved.amount,
        currency: saved.currency,
        payment_method: saved.payment_method,
      });

      return saved;
    });
  }

  async getPayments(
    orgId: string,
    filters: { invoiceId?: string; poId?: string } = {},
  ): Promise<PaymentTransaction[]> {
    const where: any = { organization_id: orgId };
    if (filters.invoiceId) where.invoice_id = filters.invoiceId;
    if (filters.poId) where.po_id = filters.poId;
    return this.txnRepo.find({ where, order: { payment_date: 'DESC' } });
  }

  async getPaymentById(
    id: string,
    orgId?: string,
  ): Promise<PaymentTransaction> {
    const txn = await this.txnRepo.findOne({
      where: orgId ? { id, organization_id: orgId } : { id },
    });
    if (!txn) throw new NotFoundException('Payment transaction not found');
    return txn;
  }

  // ============================================================
  // Credit Notes
  // ============================================================

  async createCreditNote(
    orgId: string,
    data: {
      original_invoice_id: string;
      amount: number;
      reason: string;
      notes?: string;
      line_items?: any[];
    },
    actorId?: string,
  ): Promise<Invoice> {
    // Both writes (the note and the original invoice update) must commit or
    // fail together; a crash between them left the ledger inconsistent.
    const useLock = this.dataSource.options.type === 'postgres';
    return await this.dataSource.transaction(async (manager) => {
      const invoiceRepo = manager.getRepository(Invoice);
      const original = await invoiceRepo.findOne({
        where: { id: data.original_invoice_id, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!original) throw new NotFoundException('Original invoice not found');
      const creditAmount = Number(data.amount);
      if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
        throw new BadRequestException(
          'Credit amount must be greater than zero',
        );
      }
      const outstanding =
        Number(original.total_amount || 0) - Number(original.amount_paid || 0);
      if (creditAmount > outstanding + 0.005) {
        throw new BadRequestException(
          `Credit amount exceeds the outstanding balance (${outstanding.toFixed(2)})`,
        );
      }
      const creditNote = invoiceRepo.create({
        organization_id: orgId,
        po_id: original.po_id,
        invoice_number: `CN-${original.invoice_number}-${Date.now()}`,
        type: 'credit_note',
        original_invoice_id: original.id,
        supplier_name: original.supplier_name,
        subtotal: -Math.abs(creditAmount),
        tax_amount: 0,
        total_amount: -Math.abs(creditAmount),
        amount_paid: 0,
        amount_remaining: -Math.abs(creditAmount),
        status: 'issued',
        invoice_date: new Date().toISOString().split('T')[0],
        due_date: new Date().toISOString().split('T')[0],
        notes: data.notes,
        line_items: data.line_items,
        reason: data.reason,
      } as any);
      const saved = (await invoiceRepo.save(creditNote)) as unknown as Invoice;
      original.amount_paid = (Number(original.amount_paid) || 0) + creditAmount;
      original.amount_remaining = Math.max(
        0,
        (Number(original.total_amount) || 0) - original.amount_paid,
      );
      if (original.amount_remaining <= 0) {
        original.status = 'paid';
        original.paid_at = original.paid_at || new Date();
      } else {
        original.status = 'partial';
      }
      await invoiceRepo.save(original);
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'invoice.credit_note',
        resource_type: 'invoice',
        resource_id: saved.id,
        metadata: {
          original_invoice: original.id,
          amount: data.amount,
          reason: data.reason,
        },
      });
      await this.webhooks?.dispatchEvent(orgId, 'adjustment_note.issued', {
        invoice_id: saved.id,
        invoice_number: saved.invoice_number,
        type: 'credit_note',
        original_invoice_id: original.id,
        amount: creditAmount,
      });

      return saved;
    });
  }

  async createDebitNote(
    orgId: string,
    data: {
      original_invoice_id: string;
      amount: number;
      reason: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<Invoice> {
    // Both writes (the note and the original invoice update) must commit or
    // fail together; a crash between them left the ledger inconsistent.
    const useLock = this.dataSource.options.type === 'postgres';
    return await this.dataSource.transaction(async (manager) => {
      const invoiceRepo = manager.getRepository(Invoice);
      const original = await invoiceRepo.findOne({
        where: { id: data.original_invoice_id, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!original) throw new NotFoundException('Original invoice not found');
      const debitAmount = Number(data.amount);
      if (!Number.isFinite(debitAmount) || debitAmount <= 0) {
        throw new BadRequestException('Debit amount must be greater than zero');
      }
      const debitNote = invoiceRepo.create({
        organization_id: orgId,
        po_id: original.po_id,
        invoice_number: `DN-${original.invoice_number}-${Date.now()}`,
        type: 'debit_note',
        original_invoice_id: original.id,
        supplier_name: original.supplier_name,
        subtotal: Math.abs(debitAmount),
        tax_amount: 0,
        total_amount: Math.abs(debitAmount),
        amount_paid: 0,
        amount_remaining: Math.abs(debitAmount),
        status: 'issued',
        invoice_date: new Date().toISOString().split('T')[0],
        due_date: new Date().toISOString().split('T')[0],
        notes: data.notes,
        reason: data.reason,
      } as any);
      const saved = (await invoiceRepo.save(debitNote)) as unknown as Invoice;
      // A debit note increases what the invoice owes. Raise the invoice total
      // (not just the remaining balance) so `recordPayment`'s
      // total_amount - amount_paid invariant does not erase it.
      original.total_amount =
        (Number(original.total_amount) || 0) + debitAmount;
      original.amount_remaining = Math.max(
        0,
        original.total_amount - (Number(original.amount_paid) || 0),
      );
      if (original.amount_remaining > 0 && original.status === 'paid') {
        original.status = 'partial';
      }
      await invoiceRepo.save(original);
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'invoice.debit_note',
        resource_type: 'invoice',
        resource_id: saved.id,
        metadata: {
          original_invoice: original.id,
          amount: data.amount,
          reason: data.reason,
        },
      });
      await this.webhooks?.dispatchEvent(orgId, 'adjustment_note.issued', {
        invoice_id: saved.id,
        invoice_number: saved.invoice_number,
        type: 'debit_note',
        original_invoice_id: original.id,
        amount: debitAmount,
      });

      return saved;
    });
  }

  // ============================================================
  // Refunds
  // ============================================================

  async refundPayment(
    orgId: string,
    transactionId: string,
    data: { amount: number; reason: string },
    actorId?: string,
  ): Promise<PaymentTransaction> {
    // Serialize refunds of the same original payment: without a row lock two
    // concurrent refunds both passed the balance check and over-refunded.
    // SQLite (offline fallback) is single-writer, so the transaction alone is
    // enough there; Postgres takes a pessimistic write lock.
    const useLock = this.dataSource.options.type === 'postgres';
    return await this.dataSource.transaction(async (manager) => {
      const txnRepo = manager.getRepository(PaymentTransaction);
      const invoiceRepo = manager.getRepository(Invoice);
      const original = await txnRepo.findOne({
        where: { id: transactionId, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!original) throw new NotFoundException('Original payment not found');
      const refundAmount = Number(data.amount);
      if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
        throw new BadRequestException(
          'Refund amount must be greater than zero',
        );
      }
      // Count every refund that is not failed/cancelled: a pending gateway
      // refund already claims part of the refundable balance, so ignoring it
      // enabled a second refund of the same money.
      const previousRefunds = await txnRepo.find({
        where: {
          reference_transaction_id: original.id,
          transaction_type: 'refund',
        },
      });
      const alreadyRefunded = previousRefunds
        .filter((txn) => !['failed', 'cancelled'].includes(String(txn.status)))
        .reduce((sum, txn) => sum + Math.abs(Number(txn.amount) || 0), 0);
      if (alreadyRefunded + refundAmount > Number(original.amount) + 0.005) {
        throw new BadRequestException(
          `Refund amount exceeds the refundable balance (${(Number(original.amount) - alreadyRefunded).toFixed(2)})`,
        );
      }
      const refund = txnRepo.create({
        organization_id: orgId,
        invoice_id: original.invoice_id,
        po_id: original.po_id,
        transaction_type: 'refund',
        payment_method: original.payment_method,
        amount: -Math.abs(refundAmount),
        currency: original.currency,
        status: 'completed',
        transaction_reference: `REFUND-${original.reference || original.id}`,
        reference: `REFUND-${original.reference || original.id}`,
        reference_transaction_id: original.id,
        notes: data.reason,
      } as any);
      const savedRefund = (await txnRepo.save(
        refund,
      )) as unknown as PaymentTransaction;
      if (alreadyRefunded + refundAmount >= Number(original.amount) - 0.005) {
        original.status = 'refunded';
        await txnRepo.save(original);
      }
      if (original.invoice_id) {
        const invoice = await invoiceRepo.findOne({
          where: { id: original.invoice_id, organization_id: orgId },
        });
        if (invoice) {
          invoice.amount_paid = Math.max(
            0,
            (Number(invoice.amount_paid) || 0) - refundAmount,
          );
          invoice.amount_remaining = Math.max(
            0,
            (Number(invoice.total_amount) || 0) - invoice.amount_paid,
          );
          if (invoice.amount_remaining <= 0) {
            invoice.status = 'paid';
          } else if (invoice.amount_paid > 0) {
            invoice.status = 'partial';
          } else {
            invoice.status = 'issued';
          }
          await invoiceRepo.save(invoice);
        }
      }
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'payment.refund',
        resource_type: 'payment_transaction',
        resource_id: savedRefund.id,
        metadata: {
          original_txn: transactionId,
          amount: data.amount,
          reason: data.reason,
        },
      });
      return savedRefund;
    });
  }

  // ============================================================
  // Tax Line Items
  // ============================================================

  async addTaxLineItem(
    orgId: string,
    invoiceId: string,
    data: {
      tax_type: string;
      tax_rate: number;
      taxable_amount: number;
      notes?: string;
    },
    actorId?: string,
  ): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const taxAmount = (data.taxable_amount * data.tax_rate) / 100;
    const items = Array.isArray(invoice.line_items) ? invoice.line_items : [];
    items.push({
      type: 'tax',
      tax_type: data.tax_type,
      tax_rate: data.tax_rate,
      taxable_amount: data.taxable_amount,
      tax_amount: taxAmount,
      notes: data.notes,
      added_at: new Date().toISOString(),
    });
    invoice.line_items = items;
    invoice.tax_amount = (Number(invoice.tax_amount) || 0) + taxAmount;
    invoice.total_amount =
      (Number(invoice.subtotal) || 0) +
      invoice.tax_amount +
      (Number(invoice.shipping_amount) || 0) -
      (Number(invoice.discount_amount) || 0);
    invoice.amount_remaining =
      invoice.total_amount - (Number(invoice.amount_paid) || 0);
    const saved = await this.invoiceRepo.save(invoice);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.tax_line',
      resource_type: 'invoice',
      resource_id: invoiceId,
      metadata: {
        tax_type: data.tax_type,
        tax_rate: data.tax_rate,
        amount: taxAmount,
      },
    });
    return saved;
  }

  // ============================================================
  // Aging Report
  // ============================================================

  async getAgingReport(orgId: string, asOfDate?: string): Promise<any> {
    const asOf = asOfDate ? requireDate(asOfDate, 'asOfDate') : new Date();
    const invoices = await this.invoiceRepo.find({
      where: {
        organization_id: orgId,
        status: In(['sent', 'issued', 'partial', 'overdue']),
      },
    });
    const buckets = {
      current: 0,
      days_1_30: 0,
      days_31_60: 0,
      days_61_90: 0,
      days_90_plus: 0,
    };
    const detail: any[] = [];
    for (const inv of invoices) {
      const dueDate = inv.due_date ? new Date(inv.due_date) : null;
      if (!dueDate) continue;
      const daysOverdue = Math.floor(
        (asOf.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      const amount = Number(inv.amount_remaining) || 0;
      if (amount <= 0) continue;
      if (daysOverdue <= 0) buckets.current += amount;
      else if (daysOverdue <= 30) buckets.days_1_30 += amount;
      else if (daysOverdue <= 60) buckets.days_31_60 += amount;
      else if (daysOverdue <= 90) buckets.days_61_90 += amount;
      else buckets.days_90_plus += amount;
      detail.push({
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        due_date: inv.due_date,
        days_overdue: daysOverdue,
        amount,
      });
    }
    const total =
      buckets.current +
      buckets.days_1_30 +
      buckets.days_31_60 +
      buckets.days_61_90 +
      buckets.days_90_plus;
    return {
      as_of_date: asOf.toISOString().split('T')[0],
      total_outstanding: total,
      buckets,
      invoices: detail,
    };
  }

  // ============================================================
  // Dunning
  // ============================================================

  async runDunning(
    orgId: string,
    actorId?: string,
  ): Promise<{ reminders_sent: number; notices: any[] }> {
    const invoices = await this.invoiceRepo.find({
      where: {
        organization_id: orgId,
        status: In(['sent', 'issued', 'partial', 'overdue']),
      },
    });
    const notices: any[] = [];
    for (const inv of invoices) {
      const dueDate = inv.due_date ? new Date(inv.due_date) : null;
      if (!dueDate) continue;
      if (Number(inv.amount_remaining) <= 0) continue;
      const daysOverdue = Math.floor(
        (Date.now() - dueDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (daysOverdue <= 0) continue;
      let level: string = 'reminder';
      if (daysOverdue > 60) level = 'final_notice';
      else if (daysOverdue > 30) level = 'second_notice';
      else if (daysOverdue > 7) level = 'first_notice';
      notices.push({
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        days_overdue: daysOverdue,
        level,
        amount: inv.amount_remaining,
        supplier: inv.supplier_name,
      });
    }
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.dunning_run',
      resource_type: 'invoice',
      resource_id: 'batch',
      metadata: {
        notices: notices.length,
        levels: notices.reduce((a: any, n: any) => {
          a[n.level] = (a[n.level] || 0) + 1;
          return a;
        }, {}),
      },
    });
    return { reminders_sent: notices.length, notices };
  }

  // ============================================================
  // Currency Conversion
  // ============================================================

  async convertCurrency(
    amount: number,
    from: string,
    to: string,
    rates?: Record<string, number>,
  ): Promise<{
    amount: number;
    from: string;
    to: string;
    rate: number;
    converted: number;
    timestamp: string;
  }> {
    if (from === to)
      return {
        amount,
        from,
        to,
        rate: 1,
        converted: amount,
        timestamp: new Date().toISOString(),
      };
    let rate = rates ? rates[`${from}_${to}`] : null;
    if (!rate) {
      const record = await this.exchangeRateRepo.findOne({
        where: { from_currency: from, to_currency: to },
      });
      if (record) {
        rate = Number(record.rate);
      }
    }
    if (!rate)
      throw new BadRequestException(
        `No exchange rate available for ${from} to ${to}`,
      );
    return {
      amount,
      from,
      to,
      rate,
      converted: amount * rate,
      timestamp: new Date().toISOString(),
    };
  }

  // ============================================================
  // Prepayments
  // ============================================================

  async createPrepayment(
    orgId: string,
    data: {
      po_id: string;
      supplier_name: string;
      amount: number;
      currency?: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<PaymentTransaction> {
    requireFields(data, ['po_id', 'supplier_name', 'amount']);
    requireUuid(data.po_id, 'po_id');
    const amount = requireNumber(data.amount, 'amount', {
      min: 0.01,
      required: true,
    });
    const prepayment = this.txnRepo.create({
      organization_id: orgId,
      po_id: data.po_id,
      transaction_type: 'prepayment',
      payment_method: 'bank_transfer',
      amount: -Math.abs(amount),
      currency: data.currency || 'INR',
      status: 'completed',
      transaction_reference: `PREPAY-${data.po_id}-${Date.now()}`,
      reference: `PREPAY-${data.po_id}-${Date.now()}`,
      notes: data.notes || `Prepayment to ${data.supplier_name}`,
    } as any);
    const saved = (await this.txnRepo.save(
      prepayment,
    )) as unknown as PaymentTransaction;
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.prepayment',
      resource_type: 'payment_transaction',
      resource_id: saved.id,
      metadata: { po_id: data.po_id, amount: data.amount },
    });
    return saved;
  }

  // ============================================================
  // Reconciliation
  // ============================================================

  async reconcilePayments(
    orgId: string,
    bankTransactions: Array<{
      reference: string;
      amount: number;
      date: string;
      counterparty?: string;
    }>,
    actorId?: string,
  ): Promise<{ matched: any[]; unmatched: any[]; ambiguous: any[] }> {
    if (!Array.isArray(bankTransactions) || bankTransactions.length === 0) {
      throw new BadRequestException(
        'bank_transactions must be a non-empty array',
      );
    }
    for (const [index, transaction] of bankTransactions.entries()) {
      requireNumber(transaction?.amount, `bank_transactions[${index}].amount`, {
        required: true,
      });
      requireString(
        transaction?.reference,
        `bank_transactions[${index}].reference`,
        { max: 200 },
      );
    }
    const txns = await this.txnRepo.find({
      where: { organization_id: orgId, status: 'completed' },
    });
    const matched: any[] = [];
    const unmatched: any[] = [];
    const ambiguous: any[] = [];
    for (const bt of bankTransactions) {
      const candidates = txns.filter((t) => {
        const amt = Number(t.amount);
        return Math.abs(amt - bt.amount) < 0.01;
      });
      if (candidates.length === 1) {
        matched.push({
          bank: bt,
          transaction: candidates[0],
          match_type: 'exact_amount',
        });
      } else if (candidates.length > 1) {
        const refMatch = candidates.find(
          (inv) =>
            bt.reference &&
            inv.reference &&
            inv.reference.includes(bt.reference),
        );
        if (refMatch)
          matched.push({
            bank: bt,
            transaction: refMatch,
            match_type: 'reference',
          });
        else
          ambiguous.push({
            bank: bt,
            candidates: candidates.map((c) => ({
              id: c.id,
              amount: c.amount,
              reference: c.reference,
            })),
          });
      } else {
        unmatched.push({ bank: bt, reason: 'No matching transaction found' });
      }
    }
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.reconcile',
      resource_type: 'payment_transaction',
      resource_id: 'batch',
      metadata: {
        matched: matched.length,
        unmatched: unmatched.length,
        ambiguous: ambiguous.length,
      },
    });
    return { matched, unmatched, ambiguous };
  }

  // ============================================================
  // Recurring Invoices
  // ============================================================

  async createRecurringInvoice(
    orgId: string,
    data: {
      template_invoice_id: string;
      frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
      start_date: string;
      end_date?: string;
      day_of_month?: number;
      supplier_name?: string;
    },
    actorId?: string,
  ): Promise<any> {
    const allowedFrequencies: readonly RecurringFrequency[] = [
      'weekly',
      'monthly',
      'quarterly',
      'yearly',
    ];
    if (!allowedFrequencies.includes(data.frequency)) {
      throw new BadRequestException(
        `frequency must be one of: ${allowedFrequencies.join(', ')}`,
      );
    }
    const startDate = recurringDateOnly(data.start_date, 'start_date');
    const endDate = data.end_date
      ? recurringDateOnly(data.end_date, 'end_date')
      : undefined;
    if (endDate && endDate < startDate) {
      throw new BadRequestException('end_date cannot be earlier than start_date');
    }
    const isMonthlyCadence =
      data.frequency === 'monthly' || data.frequency === 'quarterly';
    if (!isMonthlyCadence && data.day_of_month !== undefined) {
      throw new BadRequestException(
        'day_of_month is only supported for monthly or quarterly schedules',
      );
    }
    const dayOfMonth = isMonthlyCadence
      ? requireNumber(
          data.day_of_month ?? Number(startDate.slice(8, 10)),
          'day_of_month',
          { required: true, min: 1, max: 31 },
        )
      : undefined;

    const template = await this.invoiceRepo.findOne({
      where: { id: data.template_invoice_id, organization_id: orgId },
    });
    if (!template) throw new NotFoundException('Template invoice not found');
    if (['credit_note', 'debit_note', 'recurring'].includes(template.type)) {
      throw new BadRequestException(
        'Credit notes, debit notes, and generated recurring invoices cannot be used as templates',
      );
    }
    const schedule = this.recurringRepo.create({
      organization_id: orgId,
      template_invoice_id: template.id,
      frequency: data.frequency,
      start_date: startDate,
      anchor_date: startDate,
      end_date: endDate,
      day_of_month: dayOfMonth,
      supplier_name: data.supplier_name || template.supplier_name,
      next_run: startDate,
      runs_count: 0,
      is_active: true,
      last_error: null,
      last_failure_at: null,
    });
    const saved = await this.recurringRepo.save(schedule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.recurring_create',
      resource_type: 'recurring_invoice',
      resource_id: saved.id,
      metadata: { template: template.id, frequency: data.frequency },
    });
    return saved;
  }

  async processRecurringInvoices(
    organizationId?: string,
  ): Promise<{ generated: number }> {
    let generated = 0;
    const schedules = await this.recurringRepo.find({
      where: {
        is_active: true,
        ...(organizationId ? { organization_id: organizationId } : {}),
      },
    });
    const supportsRowLocks = this.dataSource.options.type === 'postgres';
    const today = new Date().toISOString().slice(0, 10);

    for (const candidate of schedules) {
      try {
        const result = await this.dataSource.transaction(async (manager) => {
          const scheduleRepo = manager.getRepository(RecurringInvoiceSchedule);
          const invoiceRepo = manager.getRepository(Invoice);
          const schedule = await scheduleRepo.findOne({
            where: {
              id: candidate.id,
              organization_id: candidate.organization_id,
              is_active: true,
            },
            ...(supportsRowLocks
              ? { lock: { mode: 'pessimistic_write' as const } }
              : {}),
          });
          if (!schedule?.next_run) return null;

          const period = recurringDateOnly(
            String(schedule.next_run).slice(0, 10),
            'next_run',
          );
          const anchorDate = recurringDateOnly(
            schedule.anchor_date || schedule.start_date,
            'anchor_date',
          );
          const endDate = schedule.end_date
            ? recurringDateOnly(String(schedule.end_date).slice(0, 10), 'end_date')
            : undefined;
          if (period > today) return null;
          if (endDate && period > endDate) {
            schedule.is_active = false;
            schedule.last_error = null;
            schedule.last_failure_at = null;
            await scheduleRepo.save(schedule);
            return null;
          }

          const existing = await invoiceRepo.findOne({
            where: {
              organization_id: schedule.organization_id,
              recurring_schedule_id: schedule.id,
              recurring_period: period,
            },
          });
          const template = await invoiceRepo.findOne({
            where: {
              id: schedule.template_invoice_id,
              organization_id: schedule.organization_id,
            },
          });
          if (!template) {
            throw new BadRequestException('Recurring invoice template is unavailable');
          }

          let invoice = existing;
          if (!invoice) {
            const due = new Date(`${period}T00:00:00.000Z`);
            due.setUTCDate(due.getUTCDate() + 30);
            const invoiceNumber = `${template.invoice_number.slice(0, 53)}-R${schedule.id}-${period.replace(/-/g, '')}`;
            const invoiceDraft = invoiceRepo.create({
              organization_id: schedule.organization_id,
              po_id: template.po_id,
              invoice_number: invoiceNumber,
              type: 'recurring',
              recurring_schedule_id: schedule.id,
              recurring_period: period,
              supplier_name: schedule.supplier_name,
              subtotal: template.subtotal,
              tax_amount: template.tax_amount,
              shipping_amount: template.shipping_amount,
              discount_amount: template.discount_amount,
              total_amount: template.total_amount,
              currency: template.currency,
              status: 'issued',
              invoice_date: period,
              due_date: due.toISOString().slice(0, 10),
              line_items: template.line_items,
              amount_paid: 0,
              amount_remaining: template.total_amount,
            });
            invoice = await invoiceRepo.save(invoiceDraft);
          }

          schedule.runs_count += 1;
          schedule.last_run = new Date().toISOString();
          schedule.anchor_date = anchorDate;
          schedule.next_run = nextRecurringDate(
            period,
            schedule.frequency as RecurringFrequency,
            anchorDate,
            schedule.day_of_month,
          );
          if (endDate && schedule.next_run > endDate) {
            schedule.is_active = false;
          }
          schedule.last_error = null;
          schedule.last_failure_at = null;
          await scheduleRepo.save(schedule);
          return { invoice, created: !existing, schedule };
        });

        if (!result?.created) continue;
        generated += 1;
        try {
          await this.auditService.log({
            organization_id: result.schedule.organization_id,
            action: 'invoice.recurring_generate',
            resource_type: 'invoice',
            resource_id: result.invoice.id,
            metadata: {
              recurring_schedule_id: result.schedule.id,
              recurring_period: result.invoice.recurring_period,
              invoice_number: result.invoice.invoice_number,
              total_amount: result.invoice.total_amount,
            },
          });
          await this.webhooks?.dispatchEvent(
            result.schedule.organization_id,
            'invoice.created',
            {
              invoice_id: result.invoice.id,
              invoice_number: result.invoice.invoice_number,
              po_id: result.invoice.po_id,
              total_amount: result.invoice.total_amount,
              currency: result.invoice.currency,
              status: result.invoice.status,
              recurring_schedule_id: result.schedule.id,
              recurring_period: result.invoice.recurring_period,
            },
          );
        } catch {
          this.logger.warn(
            `Recurring invoice ${result.invoice.id} committed; a post-commit audit or webhook action failed`,
          );
        }
      } catch {
        try {
          await this.recurringRepo.update(
            { id: candidate.id, organization_id: candidate.organization_id },
            {
              last_error: 'Invoice generation failed; automatic retry is pending.',
              last_failure_at: new Date(),
            },
          );
        } catch {
          // The hourly runner will retry even when the status update is unavailable.
        }
        this.logger.warn(
          `Recurring invoice schedule ${candidate.id} failed; it will be retried on the next sweep`,
        );
      }
    }
    return { generated };
  }

  // ============================================================
  // Invoice Receipt
  // ============================================================

  async generateInvoiceReceipt(orgId: string, invoiceId: string): Promise<any> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const payments = await this.txnRepo.find({
      where: {
        organization_id: orgId,
        invoice_id: invoiceId,
        status: 'completed',
      },
    });
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    return {
      receipt_id: `RCP-${invoice.invoice_number}-${Date.now()}`,
      generated_at: new Date().toISOString(),
      organization: org ? { id: org.id, name: (org as any).name } : null,
      invoice: {
        id: invoice.id,
        number: invoice.invoice_number,
        type: invoice.type,
        date: invoice.invoice_date,
        due_date: invoice.due_date,
        status: invoice.status,
        line_items: invoice.line_items,
      },
      amounts: {
        subtotal: invoice.subtotal,
        tax: invoice.tax_amount,
        shipping: invoice.shipping_amount,
        discount: invoice.discount_amount,
        total: invoice.total_amount,
        paid: invoice.amount_paid,
        remaining: invoice.amount_remaining,
        currency: invoice.currency,
      },
      payments: payments.map((p) => ({
        id: p.id,
        date: p.payment_date,
        amount: p.amount,
        method: p.payment_method,
        reference: p.reference || p.transaction_reference,
      })),
      notes: invoice.notes,
    };
  }

  async createInvoiceFromPo(
    orgId: string,
    poId: string,
    options: {
      basis?: 'ordered' | 'net_received';
      issue?: boolean;
      due_days?: number;
      tax_amount?: number;
      shipping_amount?: number;
      discount_amount?: number;
      invoice_number?: string;
      notes?: string;
    } = {},
    actorId?: string,
  ): Promise<Invoice> {
    const po = await this.dataSource
      .getRepository('procurement_purchase_orders')
      .findOne({ where: { id: poId, organization_id: orgId } }) as any;
    if (!po) throw new NotFoundException('Purchase order not found');

    const orderItems = (await this.dataSource
      .getRepository('procurement_order_items')
      .find({ where: { purchase_order_id: poId } })) as any[];
    if (!orderItems.length) {
      throw new BadRequestException(
        'Purchase order has no line items to invoice',
      );
    }

    const basis = options.basis === 'net_received' ? 'net_received' : 'ordered';
    const netByLine = new Map<string, number>();
    if (basis === 'net_received') {
      const plans = (await this.dataSource
        .getRepository('inventory_inbound_plans')
        .find({
          where: { purchase_order_id: poId, organization_id: orgId },
        })) as any[];
      const planLine = new Map<string, string>(
        plans
          .filter((p) => p.order_line_id)
          .map((p) => [p.id, p.order_line_id]),
      );
      if (plans.length) {
        const receipts = (await this.dataSource
          .getRepository('inventory_inbound_receipts')
          .find({
            where: { organization_id: orgId, plan_id: In(plans.map((p) => p.id)) },
          })) as any[];
        for (const r of receipts) {
          const lineId = planLine.get(r.plan_id);
          if (!lineId) continue;
          netByLine.set(
            lineId,
            (netByLine.get(lineId) || 0) + Number(r.accepted_quantity || 0),
          );
        }
        const returns = (await this.dataSource
          .getRepository('inventory_inbound_returns')
          .find({
            where: {
              organization_id: orgId,
              plan_id: In(plans.map((p) => p.id)),
              status: 'completed',
            },
          })) as any[];
        for (const ret of returns) {
          if (!ret.order_line_id) continue;
          netByLine.set(
            ret.order_line_id,
            Math.max(
              0,
              (netByLine.get(ret.order_line_id) || 0) -
                Number(ret.quantity || 0),
            ),
          );
        }
      }
    }

    const lineItems = orderItems
      .map((item) => {
        const qty =
          basis === 'net_received'
            ? (netByLine.get(item.id) ?? Number(item.received_quantity || 0))
            : Number(item.quantity || 0);
        const unitPrice = Number(item.unit_price || 0);
        const total = Number((qty * unitPrice).toFixed(2));
        return {
          order_item_id: item.id,
          component_name: item.component_name,
          description: item.component_name,
          quantity: qty,
          unit_price: unitPrice,
          total,
        };
      })
      .filter((line) => line.quantity > 0);

    if (!lineItems.length) {
      throw new BadRequestException(
        basis === 'net_received'
          ? 'No net received quantities exist to invoice for this purchase order'
          : 'No positive line quantities exist on this purchase order',
      );
    }

    const subtotal = Number(
      lineItems.reduce((sum, l) => sum + l.total, 0).toFixed(2),
    );
    const taxAmount = Number(
      options.tax_amount ?? po.tax_details?.tax_amount ?? 0,
    );
    const shippingAmount = Number(
      options.shipping_amount ?? po.tax_details?.shipping_cost ?? 0,
    );
    const discountAmount = Number(
      options.discount_amount ?? po.tax_details?.discounts ?? 0,
    );
    const totalAmount = Math.max(
      0,
      Number((subtotal + taxAmount + shippingAmount - discountAmount).toFixed(2)),
    );
    const invoiceDate = new Date();
    const dueDays = Math.max(0, Math.min(365, Number(options.due_days ?? 30)));
    const dueDate = new Date(
      invoiceDate.getTime() + dueDays * 24 * 60 * 60 * 1000,
    );

    const invoice = this.invoiceRepo.create({
      organization_id: orgId,
      po_id: po.id,
      invoice_number:
        options.invoice_number ||
        `INV-${po.po_number}-${Date.now().toString().slice(-4)}`,
      type: 'standard',
      supplier_name: po.supplier_name || null,
      invoice_date: invoiceDate.toISOString().slice(0, 10),
      due_date: dueDate.toISOString().slice(0, 10),
      subtotal,
      tax_amount: taxAmount,
      shipping_amount: shippingAmount,
      discount_amount: discountAmount,
      total_amount: totalAmount,
      currency: po.currency || 'INR',
      status: options.issue ? 'issued' : 'draft',
      line_items: lineItems,
      amount_paid: 0,
      amount_remaining: totalAmount,
      notes:
        options.notes ||
        `Generated from ${po.po_number} (${basis === 'net_received' ? 'net received' : 'ordered'} quantities)`,
    } as any);
    const saved = (await this.invoiceRepo.save(invoice)) as unknown as Invoice;
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.create_from_po',
      resource_type: 'invoice',
      resource_id: saved.id,
      metadata: {
        po_id: po.id,
        po_number: po.po_number,
        basis,
        line_count: lineItems.length,
        total_amount: totalAmount,
      },
    });
    return saved;
  }

  async getRecurringInvoices(orgId: string): Promise<RecurringInvoiceSchedule[]> {
    return this.recurringRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async toggleRecurringInvoice(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<RecurringInvoiceSchedule> {
    const schedule = await this.recurringRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!schedule) {
      throw new NotFoundException('Recurring invoice schedule not found');
    }
    schedule.is_active = !schedule.is_active;
    const saved = await this.recurringRepo.save(schedule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.recurring_toggle',
      resource_type: 'recurring_invoice',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active },
    });
    return saved;
  }

  async getExchangeRates(): Promise<CurrencyExchangeRate[]> {
    return this.exchangeRateRepo.find({
      order: { from_currency: 'ASC', to_currency: 'ASC' },
    });
  }

  async upsertExchangeRate(
    from: string,
    to: string,
    rate: number,
    orgId?: string,
    actorId?: string,
  ): Promise<CurrencyExchangeRate> {
    const fromCode = requireString(from, 'from_currency', { min: 3, max: 10 }).toUpperCase();
    const toCode = requireString(to, 'to_currency', { min: 3, max: 10 }).toUpperCase();
    if (fromCode === toCode) {
      throw new BadRequestException('Source and target currencies must differ');
    }
    const cleanRate = requireNumber(rate, 'rate', {
      required: true,
      min: 0.000001,
      max: 1_000_000,
    });
    let record = await this.exchangeRateRepo.findOne({
      where: { from_currency: fromCode, to_currency: toCode },
    });
    if (record) {
      record.rate = cleanRate;
    } else {
      record = this.exchangeRateRepo.create({
        from_currency: fromCode,
        to_currency: toCode,
        rate: cleanRate,
      });
    }
    const saved = await this.exchangeRateRepo.save(record);
    if (orgId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'payment.exchange_rate_upsert',
        resource_type: 'currency_exchange_rate',
        resource_id: saved.id,
        metadata: { from: fromCode, to: toCode, rate: cleanRate },
      });
    }
    return saved;
  }

  async getTaxSummary(orgId: string) {
    const invoices = await this.invoiceRepo.find({
      where: { organization_id: orgId },
    });
    const active = invoices.filter(
      (i) => !['draft', 'cancelled'].includes(i.status),
    );
    let taxableSubtotal = 0;
    let standardTaxTotal = 0;
    let creditTaxAdjustment = 0;
    let debitTaxAdjustment = 0;
    const byTaxType = new Map<
      string,
      {
        tax_type: string;
        taxable_amount: number;
        tax_amount: number;
        count: number;
      }
    >();

    for (const inv of active) {
      const sub = Number(inv.subtotal || 0) - Number(inv.discount_amount || 0);
      const tax = Number(inv.tax_amount || 0);
      if (inv.type === 'credit_note') {
        creditTaxAdjustment += Math.abs(tax);
      } else if (inv.type === 'debit_note') {
        debitTaxAdjustment += Math.abs(tax);
      } else {
        taxableSubtotal += sub;
        standardTaxTotal += tax;
      }

      if (Array.isArray(inv.line_items)) {
        for (const line of inv.line_items) {
          if (line?.type !== 'tax') continue;
          const label = String(line.tax_type || 'GST').toUpperCase();
          const cur = byTaxType.get(label) || {
            tax_type: label,
            taxable_amount: 0,
            tax_amount: 0,
            count: 0,
          };
          cur.taxable_amount = Number(
            (cur.taxable_amount + Number(line.taxable_amount || 0)).toFixed(2),
          );
          cur.tax_amount = Number(
            (cur.tax_amount + Number(line.tax_amount || 0)).toFixed(2),
          );
          cur.count += 1;
          byTaxType.set(label, cur);
        }
      }
    }

    const netTax = Number(
      (standardTaxTotal + debitTaxAdjustment - creditTaxAdjustment).toFixed(2),
    );

    return {
      invoice_count: active.length,
      taxable_subtotal: Number(taxableSubtotal.toFixed(2)),
      standard_tax_total: Number(standardTaxTotal.toFixed(2)),
      debit_tax_adjustment: Number(debitTaxAdjustment.toFixed(2)),
      credit_tax_adjustment: Number(creditTaxAdjustment.toFixed(2)),
      net_tax_liability: netTax,
      effective_tax_rate_pct:
        taxableSubtotal > 0
          ? Number(((netTax / taxableSubtotal) * 100).toFixed(2))
          : 0,
      breakdown: Array.from(byTaxType.values()),
    };
  }

  async processBatchPayment(
    orgId: string,
    body: {
      invoice_ids: string[];
      payment_method: string;
      reference_prefix?: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<{
    settled_count: number;
    total_settled: number;
    transactions: PaymentTransaction[];
  }> {
    if (!Array.isArray(body?.invoice_ids) || body.invoice_ids.length === 0) {
      throw new BadRequestException('Select at least one invoice to pay');
    }
    if (body.invoice_ids.length > 50) {
      throw new BadRequestException(
        'Maximum 50 invoices per batch payment run',
      );
    }
    const uniqueIds = Array.from(new Set(body.invoice_ids));
    for (const id of uniqueIds) {
      requireUuid(id, 'invoice_ids');
    }
    const method = requireString(
      body.payment_method || 'wire_transfer',
      'payment_method',
      { min: 2, max: 50 },
    );
    const refPrefix =
      String(body.reference_prefix || 'BATCH')
        .trim()
        .replace(/[^A-Za-z0-9-_]/g, '')
        .slice(0, 24) || 'BATCH';

    const useLock = this.dataSource.options.type === 'postgres';
    const result = await this.dataSource.transaction(async (manager) => {
      const invRepo = manager.getRepository(Invoice);
      const txnRepo = manager.getRepository(PaymentTransaction);
      const qb = invRepo
        .createQueryBuilder('inv')
        .where('inv.organization_id = :orgId AND inv.id IN (:...ids)', {
          orgId,
          ids: uniqueIds,
        })
        .orderBy('inv.id', 'ASC');
      if (useLock) qb.setLock('pessimistic_write');
      const invoices = await qb.getMany();
      if (invoices.length !== uniqueIds.length) {
        throw new NotFoundException(
          'One or more selected invoices were not found',
        );
      }

      const transactions: PaymentTransaction[] = [];
      let totalSettled = 0;

      for (const inv of invoices) {
        if ((inv.type || 'standard') === 'credit_note') {
          throw new BadRequestException(
            `Credit note ${inv.invoice_number} cannot be settled in a payment batch`,
          );
        }
        if (['cancelled', 'refunded', 'paid'].includes(inv.status)) {
          throw new BadRequestException(
            `Invoice ${inv.invoice_number} is already ${inv.status}`,
          );
        }
        const remaining = Number(
          (
            Number(inv.total_amount || 0) - Number(inv.amount_paid || 0)
          ).toFixed(2),
        );
        if (remaining <= 0) {
          throw new BadRequestException(
            `Invoice ${inv.invoice_number} has no remaining balance`,
          );
        }
        const ref = `${refPrefix}-${inv.invoice_number}`.slice(0, 80);
        const txn = txnRepo.create({
          organization_id: orgId,
          invoice_id: inv.id,
          po_id: inv.po_id || null,
          amount: remaining,
          currency: inv.currency || 'INR',
          payment_method: method,
          transaction_type: 'payment',
          reference: ref,
          transaction_reference: `${ref}-${Date.now().toString().slice(-4)}`,
          status: 'completed',
          payment_date: new Date(),
          notes: body.notes?.trim() || `Batch payment run (${refPrefix})`,
        } as any) as unknown as PaymentTransaction;
        const savedTxn = await txnRepo.save(txn);
        transactions.push(savedTxn);

        inv.amount_paid = Number(
          ((Number(inv.amount_paid) || 0) + remaining).toFixed(2),
        );
        inv.amount_remaining = 0;
        inv.status = 'paid';
        inv.paid_at = new Date();
        await invRepo.save(inv);
        totalSettled += remaining;
      }

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'payment.batch_settle',
        resource_type: 'payment_transaction',
        resource_id: transactions[0]?.id || uniqueIds[0],
        metadata: {
          settled_count: transactions.length,
          total_settled: Number(totalSettled.toFixed(2)),
          method,
        },
      });

      return {
        settled_count: transactions.length,
        total_settled: Number(totalSettled.toFixed(2)),
        transactions,
      };
    });

    for (const txn of result.transactions) {
      void this.webhooks?.dispatchEvent(orgId, 'invoice.paid', {
        invoice_id: txn.invoice_id,
        amount: txn.amount,
        currency: txn.currency,
        payment_id: txn.id,
        batch: true,
      });
    }

    return result;
  }
}
