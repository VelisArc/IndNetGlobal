import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { Repository, Between, MoreThan, DataSource, EntityManager, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  Invoice,
  PaymentTransaction,
  PaymentTerm,
  CurrencyExchangeRate,
  RecurringInvoiceSchedule,
  DunningLog,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { NotificationService } from '../notifications/services/notification.service';
import { invoiceCents, purchaseInvoiceLine } from './invoice-money';
import { csvFilename, serializeCsv } from '../utils/csv.util';
import { isUniqueViolation } from '../utils/db-error.util';
import {
  optionalDate,
  pickDefined,
  requireDate,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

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
  shipping_address?: Invoice['shipping_address'];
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
    @InjectRepository(DunningLog)
    private readonly dunningRepo: Repository<DunningLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly notificationService: NotificationService,
  ) {}

  private readonly ALLOWED_INVOICE_TRANSITIONS: Record<string, string[]> = {
    draft: ['issued', 'sent', 'cancelled'],
    issued: ['sent', 'partial', 'paid', 'overdue', 'cancelled'],
    sent: ['partial', 'paid', 'overdue', 'cancelled'],
    overdue: ['partial', 'paid', 'cancelled'],
    partial: ['paid', 'overdue', 'cancelled'],
    paid: ['refunded'],
    cancelled: [],
    refunded: [],
  };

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
    if (dto.type && dto.type !== 'standard') {
      throw new BadRequestException('Use the dedicated recurring invoice, credit note or debit note workflow');
    }
    const cents = (value: unknown, field: string) => {
      const amount = invoiceCents(value);
      if (amount === undefined)
        throw new BadRequestException(field + ' must be a nonnegative amount with at most two decimal places');
      return amount;
    };
    const total = cents(dto.total_amount, 'total_amount');
    const tax = cents(dto.tax_amount ?? 0, 'tax_amount');
    const shipping = cents(dto.shipping_amount ?? dto.shipping_cost ?? 0, 'shipping_amount');
    const discount = cents(dto.discount_amount ?? dto.discount ?? 0, 'discount_amount');
    const subtotal = dto.subtotal === undefined
      ? total - tax - shipping + discount
      : cents(dto.subtotal, 'subtotal');
    if (subtotal < 0n || subtotal >= 1_000_000_000_000_000n || subtotal + tax + shipping - discount !== total) {
      throw new BadRequestException('Invoice subtotal, charges and discount must add up to the total');
    }

    let purchaseOrder: PurchaseOrder | null = null;
    let lines = dto.line_items;
    if (dto.po_id !== undefined && dto.po_id !== null && dto.po_id !== '') {
      requireUuid(dto.po_id, 'po_id');
      purchaseOrder = await this.dataSource.getRepository(PurchaseOrder).findOne({
        where: { id: dto.po_id, organization_id: dto.organization_id },
        relations: ['order_items'],
      });
      if (!purchaseOrder) throw new NotFoundException('Purchase order not found');
      if (lines !== undefined) {
        if (!Array.isArray(lines) || lines.length === 0 || lines.length > 500)
          throw new BadRequestException('A linked invoice must have 1 to 500 lines');
        const allowedLines = new Set(purchaseOrder.order_items.map((item) => item.id));
        let lineSubtotal = 0n;
        lines = lines.map((input) => {
          const line = purchaseInvoiceLine(input);
          if (!line || !allowedLines.delete(line.order_item_id)) {
            throw new BadRequestException('Each invoice line must reference a unique line on the purchase order with a valid quantity and unit price');
          }
          lineSubtotal += cents(input.unit_price, 'unit_price') * BigInt(line.quantity);
          return line;
        });
        if (lineSubtotal !== subtotal)
          throw new BadRequestException('The invoice subtotal must equal the sum of its line amounts');
      }
    }
    const currency = requireString(dto.currency ?? purchaseOrder?.currency ?? 'INR', 'currency', {
      required: true, max: 3,
    }).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException('Currency must be a three-letter code');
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
    const number = requireString(dto.invoice_number, 'invoice_number', { max: 100 });
    const invoice = this.invoiceRepo.create({
      organization_id: dto.organization_id,
      po_id: purchaseOrder?.id ?? null,
      // Standalone (non-PO) invoices are valid; generate the human-readable
      // number and dates when the caller omits them.
      invoice_number:
        number || 'INV-' + invoiceDate.toISOString().slice(0, 10).replace(/-/g, '') + '-' + randomUUID().slice(0, 12),
      invoice_date: invoiceDate.toISOString().slice(0, 10),
      due_date: dueDate?.toISOString().slice(0, 10) ?? null,
      subtotal: Number(subtotal) / 100,
      tax_amount: Number(tax) / 100,
      shipping_amount: Number(shipping) / 100,
      discount_amount: Number(discount) / 100,
      total_amount: Number(total) / 100,
      currency,
      supplier_name: requireString(dto.supplier_name, 'supplier_name', { max: 300 }) || purchaseOrder?.supplier_name,
      notes: requireString(dto.notes, 'notes', { max: 10000 }),
      shipping_address: dto.shipping_address,
      line_items: lines,
      status: 'draft',
      amount_paid: 0,
      amount_remaining: Number(total) / 100,
    });
    try {
      return await this.dataSource.transaction(async manager => {
        const saved = await manager.getRepository(Invoice).save(invoice);
        await this.auditService.log({
          organization_id: dto.organization_id,
          actor_user_id: actorId,
          action: 'invoice.create',
          resource_type: 'invoice',
          resource_id: saved.id,
          metadata: { po_id: purchaseOrder?.id, total: saved.total_amount },
        }, manager);
        return saved;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An invoice with that number already exists in this workspace');
      }
      throw error;
    }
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
    if (!orgId) throw new BadRequestException('Workspace required');
    return this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(Invoice);
      const invoice = await repo.findOne({ where: { id, organization_id: orgId },
        ...(this.dataSource.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.status === status) return invoice;
      const allowedNext =
        this.ALLOWED_INVOICE_TRANSITIONS[invoice.status] || [];
      if (!allowedNext.includes(status)) {
        throw new BadRequestException(
          `Cannot transition invoice from '${invoice.status}' to '${status}'`,
        );
      }
      invoice.status = status;
      if (status === 'paid') {
        // Keep the balance consistent when an invoice is marked paid manually.
        invoice.amount_paid = Number(invoice.total_amount || 0);
        invoice.amount_remaining = 0;
        invoice.paid_at = new Date();
      }
      if (status === 'refunded' || status === 'cancelled') {
        invoice.amount_remaining = 0;
      }
      const saved = await repo.save(invoice);
      await this.auditService.log({
        organization_id: invoice.organization_id,
        actor_user_id: actorId,
        action: `invoice.${status}`,
        resource_type: 'invoice',
        resource_id: id,
      }, manager);
      return saved;
    });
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
        if (['draft', 'cancelled', 'refunded'].includes(invoice.status)) {
          throw new BadRequestException(
            `Cannot record a payment against a '${invoice.status}' invoice. Issue the invoice first.`,
          );
        }
        const totalCents = invoiceCents(invoice.total_amount) ?? 0n;
        const paidCents = invoiceCents(invoice.amount_paid) ?? 0n;
        const paymentCents = invoiceCents(amount);
        if (paymentCents === undefined || paymentCents <= 0n) {
          throw new BadRequestException(
            'Payment amount must be a positive amount with at most two decimal places',
          );
        }
        const outstandingCents =
          totalCents > paidCents ? totalCents - paidCents : 0n;
        if (paymentCents > outstandingCents) {
          throw new BadRequestException(
            `Payment exceeds the outstanding amount (${(Number(outstandingCents) / 100).toFixed(2)})`,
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
          `PAY-${Date.now()}-${randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'completed',
        payment_date: dto.payment_date || new Date(),
      } as any);
      const saved = (await txnRepo.save(txn)) as unknown as PaymentTransaction;

      if (invoice) {
        const paidCents = Math.round(Number(invoice.amount_paid || 0) * 100) + Math.round(Number(amount) * 100);
        const totalCents = Math.round(Number(invoice.total_amount || 0) * 100);
        const remainingCents = Math.max(0, totalCents - paidCents);
        invoice.amount_paid = paidCents / 100;
        invoice.amount_remaining = remainingCents / 100;
        invoice.status = remainingCents <= 0 ? 'paid' : 'partial';
        if (invoice.status === 'paid') {
          invoice.paid_at = new Date();
        }
        await invoiceRepo.save(invoice);
        await this.auditService.log({
          organization_id: dto.organization_id, actor_user_id: actorId,
          action: 'invoice.balance_changed', resource_type: 'invoice', resource_id: invoice.id,
          metadata: { status: invoice.status, payment_id: saved.id },
        }, manager);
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
      }, manager);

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
    transactionManager?: EntityManager,
  ): Promise<Invoice> {
    // Both writes (the note and the original invoice update) must commit or
    // fail together; a crash between them left the ledger inconsistent.
    const useLock = this.dataSource.options.type === 'postgres';
    const issue = async (manager: EntityManager): Promise<Invoice> => {
      const invoiceRepo = manager.getRepository(Invoice);
      const original = await invoiceRepo.findOne({
        where: { id: data.original_invoice_id, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!original) throw new NotFoundException('Original invoice not found');
      if (original.type && original.type !== 'standard') {
        throw new BadRequestException(
          'Credit notes may only be issued against standard invoices',
        );
      }
      if (['draft', 'cancelled', 'refunded'].includes(original.status)) {
        throw new BadRequestException(
          `Cannot issue a credit note against a '${original.status}' invoice`,
        );
      }
      const creditCents = invoiceCents(data.amount);
      if (creditCents === undefined || creditCents <= 0n) {
        throw new BadRequestException(
          'Credit amount must be a positive value with at most two decimal places',
        );
      }
      const creditAmount = Number(creditCents) / 100;
      const origTotalCents = invoiceCents(original.total_amount) ?? 0n;
      const origPaidCents = invoiceCents(original.amount_paid) ?? 0n;
      const outstandingCents =
        origTotalCents > origPaidCents ? origTotalCents - origPaidCents : 0n;
      if (creditCents > outstandingCents) {
        throw new BadRequestException(
          `Credit amount exceeds the outstanding balance (${(Number(outstandingCents) / 100).toFixed(2)})`,
        );
      }
      const creditNote = invoiceRepo.create({
        organization_id: orgId,
        po_id: original.po_id,
        invoice_number: `CN-${original.invoice_number}-${randomUUID().slice(0, 8).toUpperCase()}`,
        type: 'credit_note',
        original_invoice_id: original.id,
        supplier_name: original.supplier_name,
        currency: original.currency || 'INR',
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
      const nextPaidCents = origPaidCents + creditCents;
      const nextRemainingCents =
        origTotalCents > nextPaidCents ? origTotalCents - nextPaidCents : 0n;
      original.amount_paid = Number(nextPaidCents) / 100;
      original.amount_remaining = Number(nextRemainingCents) / 100;
      if (nextRemainingCents === 0n) {
        original.status = 'paid';
        original.paid_at = original.paid_at || new Date();
      } else {
        original.status = 'partial';
      }
      await invoiceRepo.save(original);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId,
        action: 'invoice.balance_changed', resource_type: 'invoice', resource_id: original.id,
        metadata: { status: original.status, credit_note_id: saved.id },
      }, manager);
      await this.auditService.log(
        {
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
        },
        manager,
      );
      return saved;
    };
    return transactionManager
      ? issue(transactionManager)
      : this.dataSource.transaction(issue);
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
      if (original.type && original.type !== 'standard') {
        throw new BadRequestException(
          'Debit notes may only be issued against standard invoices',
        );
      }
      if (['draft', 'cancelled', 'refunded'].includes(original.status)) {
        throw new BadRequestException(
          `Cannot issue a debit note against a '${original.status}' invoice`,
        );
      }
      const debitCents = invoiceCents(data.amount);
      if (debitCents === undefined || debitCents <= 0n) {
        throw new BadRequestException(
          'Debit amount must be a positive value with at most two decimal places',
        );
      }
      const debitAmount = Number(debitCents) / 100;
      const debitNote = invoiceRepo.create({
        organization_id: orgId,
        po_id: original.po_id,
        invoice_number: `DN-${original.invoice_number}-${randomUUID().slice(0, 8).toUpperCase()}`,
        type: 'debit_note',
        original_invoice_id: original.id,
        supplier_name: original.supplier_name,
        currency: original.currency || 'INR',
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
      const nextTotalCents =
        (invoiceCents(original.total_amount) ?? 0n) + debitCents;
      const origPaidCents = invoiceCents(original.amount_paid) ?? 0n;
      const nextRemainingCents =
        nextTotalCents > origPaidCents ? nextTotalCents - origPaidCents : 0n;
      original.total_amount = Number(nextTotalCents) / 100;
      original.amount_remaining = Number(nextRemainingCents) / 100;
      if (nextRemainingCents > 0n && original.status === 'paid') {
        original.status = 'partial';
      }
      await invoiceRepo.save(original);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId,
        action: 'invoice.balance_changed', resource_type: 'invoice', resource_id: original.id,
        metadata: { status: original.status, debit_note_id: saved.id },
      }, manager);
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
      }, manager);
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
          ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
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
          await this.auditService.log({
            organization_id: orgId, actor_user_id: actorId,
            action: 'invoice.balance_changed', resource_type: 'invoice', resource_id: invoice.id,
            metadata: { status: invoice.status, refund_id: savedRefund.id },
          }, manager);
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
      }, manager);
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
    const taxType = requireString(data?.tax_type, 'tax_type', { required: true, max: 100 });
    const rate = invoiceCents(data?.tax_rate);
    const base = invoiceCents(data?.taxable_amount);
    const notes = requireString(data?.notes, 'notes', { max: 1000 });
    if (rate === undefined || rate > 10000n || base === undefined)
      throw new BadRequestException('Tax rate must be 0 to 100 and taxable amount must be nonnegative, with at most two decimal places');
    const taxCents = (base * rate + 5000n) / 10000n;
    return this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(Invoice);
      const invoice = await repo.findOne({ where: { id: invoiceId, organization_id: orgId },
        ...(this.dataSource.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.type !== 'standard' || ['paid', 'cancelled', 'refunded'].includes(invoice.status))
        throw new ConflictException('Tax lines cannot be added to this invoice');
      const previousTax = invoiceCents(invoice.tax_amount) ?? 0n;
      const total = (invoiceCents(invoice.total_amount) ?? 0n) + taxCents;
      const paid = invoiceCents(invoice.amount_paid) ?? 0n;
      if (total >= 1_000_000_000_000_000n || paid > total)
        throw new BadRequestException('Invoice balance is outside the supported range');
      const taxAmount = Number(taxCents) / 100;
      invoice.line_items = [...(Array.isArray(invoice.line_items) ? invoice.line_items : []), {
        type: 'tax', tax_type: taxType, tax_rate: Number(rate) / 100,
        taxable_amount: Number(base) / 100, tax_amount: taxAmount, notes, added_at: new Date().toISOString(),
      }];
      invoice.tax_amount = Number(previousTax + taxCents) / 100;
      invoice.total_amount = Number(total) / 100;
      invoice.amount_remaining = Number(total - paid) / 100;
      const saved = await repo.save(invoice);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'invoice.tax_line',
        resource_type: 'invoice', resource_id: invoiceId,
        metadata: { tax_type: taxType, tax_rate: Number(rate) / 100, amount: taxAmount },
      }, manager);
      return saved;
    });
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
    options: { notify?: boolean } = {},
  ): Promise<{
    run_id: string;
    reminders_sent: number;
    notified_users: number;
    notices: any[];
  }> {
    const runId = randomUUID();
    const invoices = await this.invoiceRepo.find({
      where: {
        organization_id: orgId,
        status: In(['sent', 'issued', 'partial', 'overdue']),
      },
    });
    const notices: any[] = [];
    const logsToSave: Partial<DunningLog>[] = [];
    for (const inv of invoices) {
      const dueDate = inv.due_date ? new Date(inv.due_date) : null;
      if (!dueDate) continue;
      if (Number(inv.amount_remaining) <= 0) continue;
      const daysOverdue = Math.floor(
        (Date.now() - dueDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (daysOverdue <= 0) continue;
      let level = 'reminder';
      if (daysOverdue > 60) level = 'final_notice';
      else if (daysOverdue > 30) level = 'second_notice';
      else if (daysOverdue > 7) level = 'first_notice';
      const notice = {
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        days_overdue: daysOverdue,
        level,
        amount: Number(inv.amount_remaining),
        currency: inv.currency || 'INR',
        supplier: inv.supplier_name,
      };
      notices.push(notice);
      logsToSave.push({
        organization_id: orgId,
        run_id: runId,
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        supplier_name: inv.supplier_name || null,
        level,
        days_overdue: daysOverdue,
        amount_remaining: Number(inv.amount_remaining),
        currency: inv.currency || 'INR',
        notified_count: 0,
        triggered_by: actorId || null,
      });
    }

    let notifiedUsers = 0;
    if (options.notify !== false && logsToSave.length > 0) {
      const recipients = await this.userRepo.find({
        where: {
          organization_id: orgId,
          status: 'active',
          role: In([
            'owner',
            'super_admin',
            'workspace_owner',
            'org_admin',
            'finance_viewer',
            'procurement_manager',
          ]),
        },
        select: ['id'],
      });
      for (const recipient of recipients) {
        try {
          await this.notificationService.createNotification({
            user_id: recipient.id,
            type: 'payment_dunning',
            title: `${logsToSave.length} overdue invoice reminder(s)`,
            body: `Dunning run flagged ${logsToSave.length} overdue invoice(s) including ${logsToSave
              .slice(0, 3)
              .map((l) => l.invoice_number)
              .join(', ')}.`,
            priority: logsToSave.some((l) => l.level === 'final_notice')
              ? 'high'
              : 'normal',
            action_data: { action: '/workspace/payments', run_id: runId },
          });
          notifiedUsers++;
        } catch (err) {
          this.logger.warn(
            `Dunning notification failed for user ${recipient.id}: ${(err as Error)?.message || err}`,
          );
        }
      }
      for (const log of logsToSave) {
        log.notified_count = notifiedUsers;
      }
    }

    if (logsToSave.length > 0) {
      await this.dunningRepo.save(logsToSave);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.dunning_run',
      resource_type: 'invoice',
      resource_id: runId,
      metadata: {
        notices: notices.length,
        notified_users: notifiedUsers,
        levels: notices.reduce((a: any, n: any) => {
          a[n.level] = (a[n.level] || 0) + 1;
          return a;
        }, {}),
      },
    });
    return {
      run_id: runId,
      reminders_sent: notices.length,
      notified_users: notifiedUsers,
      notices,
    };
  }

  async getDunningHistory(orgId: string, page = 1, limit = 30) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    const [items, total] = await this.dunningRepo.findAndCount({
      where: { organization_id: orgId },
      order: { created_at: 'DESC', id: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });
    return {
      items,
      total,
      page: safePage,
      pages: Math.ceil(total / safeLimit),
    };
  }

  async getSummaryByCurrency(orgId: string) {
    const invoices = await this.invoiceRepo.find({
      where: { organization_id: orgId },
    });
    const today = new Date().toISOString().slice(0, 10);
    const byCurrency: Record<
      string,
      {
        currency: string;
        billed: number;
        collected: number;
        outstanding: number;
        overdue: number;
        overdue_count: number;
        credit_notes: number;
        debit_notes: number;
        invoice_count: number;
      }
    > = {};
    for (const inv of invoices) {
      const currency = (inv.currency || 'INR').toUpperCase();
      if (!byCurrency[currency]) {
        byCurrency[currency] = {
          currency,
          billed: 0,
          collected: 0,
          outstanding: 0,
          overdue: 0,
          overdue_count: 0,
          credit_notes: 0,
          debit_notes: 0,
          invoice_count: 0,
        };
      }
      const bucket = byCurrency[currency];
      if (inv.type === 'credit_note') {
        bucket.credit_notes += Math.abs(Number(inv.total_amount || 0));
        continue;
      }
      if (inv.type === 'debit_note') {
        bucket.debit_notes += Math.abs(Number(inv.total_amount || 0));
        continue;
      }
      if (['cancelled', 'refunded'].includes(inv.status)) continue;
      bucket.invoice_count++;
      bucket.billed += Number(inv.total_amount || 0);
      bucket.collected += Number(inv.amount_paid || 0);
      const remaining = Number(inv.amount_remaining || 0);
      bucket.outstanding += remaining;
      if (
        remaining > 0 &&
        inv.due_date &&
        inv.due_date < today &&
        inv.status !== 'draft'
      ) {
        bucket.overdue += remaining;
        bucket.overdue_count++;
      }
    }
    return { currencies: Object.values(byCurrency) };
  }

  async exportInvoicesCsv(
    orgId: string,
    filters: { status?: string; poId?: string },
    actorId?: string,
  ) {
    const where: any = { organization_id: orgId };
    if (filters.status) where.status = filters.status;
    if (filters.poId) where.po_id = filters.poId;
    const limit = 10_000;
    const rows = await this.invoiceRepo.find({
      where,
      order: { created_at: 'DESC', id: 'DESC' },
      take: limit + 1,
    });
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit);
    const content = serializeCsv(
      [
        { header: 'Invoice Number', key: 'invoice_number' },
        { header: 'Type', key: 'type' },
        { header: 'Status', key: 'status' },
        { header: 'Supplier', key: 'supplier_name' },
        { header: 'Currency', key: 'currency' },
        { header: 'Subtotal', key: 'subtotal' },
        { header: 'Tax', key: 'tax_amount' },
        { header: 'Shipping', key: 'shipping_amount' },
        { header: 'Discount', key: 'discount_amount' },
        { header: 'Total', key: 'total_amount' },
        { header: 'Paid', key: 'amount_paid' },
        { header: 'Remaining', key: 'amount_remaining' },
        { header: 'Invoice Date', key: 'invoice_date' },
        { header: 'Due Date', key: 'due_date' },
        { header: 'PO ID', key: 'po_id' },
        { header: 'Reason', key: 'reason' },
        { header: 'Notes', key: 'notes' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.exported',
      resource_type: 'invoice',
      resource_id: 'export',
      metadata: { count: data.length, truncated },
    });
    return {
      filename: csvFilename('invoices'),
      content,
      count: data.length,
      truncated,
    };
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
    const template = await this.invoiceRepo.findOne({
      where: { id: data.template_invoice_id, organization_id: orgId },
    });
    if (!template) throw new NotFoundException('Template invoice not found');
    const schedule = this.recurringRepo.create({
      organization_id: orgId,
      template_invoice_id: template.id,
      frequency: data.frequency,
      start_date: data.start_date,
      end_date: data.end_date,
      day_of_month: data.day_of_month,
      supplier_name: data.supplier_name || template.supplier_name,
      next_run: data.start_date,
      runs_count: 0,
      is_active: true,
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

  async listExchangeRates(): Promise<CurrencyExchangeRate[]> {
    return this.exchangeRateRepo.find({
      order: { from_currency: 'ASC', to_currency: 'ASC' },
    });
  }

  async upsertExchangeRate(
    orgId: string,
    data: { from_currency: string; to_currency: string; rate: number },
    actorId?: string,
  ): Promise<CurrencyExchangeRate> {
    const from = requireString(data.from_currency, 'from_currency', {
      required: true,
      max: 3,
    }).toUpperCase();
    const to = requireString(data.to_currency, 'to_currency', {
      required: true,
      max: 3,
    }).toUpperCase();
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      throw new BadRequestException('Currencies must be 3-letter ISO codes');
    }
    if (from === to) {
      throw new BadRequestException('Source and target currencies must differ');
    }
    const rate = requireNumber(data.rate, 'rate', {
      required: true,
      min: 0.000001,
    });
    let existing = await this.exchangeRateRepo.findOne({
      where: { from_currency: from, to_currency: to },
    });
    if (existing) {
      existing.rate = rate;
    } else {
      existing = this.exchangeRateRepo.create({
        from_currency: from,
        to_currency: to,
        rate,
      });
    }
    const saved = await this.exchangeRateRepo.save(existing);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'currency_rate.upsert',
      resource_type: 'exchange_rate',
      resource_id: saved.id,
      metadata: { from, to, rate },
    });
    return saved;
  }

  async deleteExchangeRate(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const rate = await this.exchangeRateRepo.findOne({ where: { id } });
    if (!rate) throw new NotFoundException('Exchange rate not found');
    await this.exchangeRateRepo.remove(rate);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'currency_rate.delete',
      resource_type: 'exchange_rate',
      resource_id: id,
      metadata: { from: rate.from_currency, to: rate.to_currency },
    });
  }

  async listRecurringInvoices(orgId: string) {
    const schedules = await this.recurringRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    const templateIds = [
      ...new Set(schedules.map((s) => s.template_invoice_id).filter(Boolean)),
    ];
    const templates = templateIds.length
      ? await this.invoiceRepo.find({
          where: { id: In(templateIds), organization_id: orgId },
          select: ['id', 'invoice_number', 'total_amount', 'currency', 'status'],
        })
      : [];
    const byId = new Map(templates.map((t) => [t.id, t]));
    return schedules.map((s) => ({
      ...s,
      template_invoice: byId.get(s.template_invoice_id) || null,
    }));
  }

  async getRecurringInvoice(orgId: string, id: string) {
    const schedule = await this.recurringRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!schedule) {
      throw new NotFoundException('Recurring invoice schedule not found');
    }
    return schedule;
  }

  async updateRecurringInvoice(
    orgId: string,
    id: string,
    data: Partial<{
      frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
      end_date: string | null;
      next_run: string;
      day_of_month: number | null;
      supplier_name: string;
      is_active: boolean;
    }>,
    actorId?: string,
  ) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(RecurringInvoiceSchedule);
      const query = repo.createQueryBuilder('schedule').where('schedule.id = :id AND schedule.organization_id = :org', { id, org: orgId });
      if (this.dataSource.options.type === 'postgres') query.setLock('pessimistic_write');
      const schedule = await query.getOne();
      if (!schedule) throw new NotFoundException('Recurring invoice schedule not found');
    if (data.frequency !== undefined) {
      if (!['weekly', 'monthly', 'quarterly', 'yearly'].includes(data.frequency)) {
        throw new BadRequestException('Invalid recurring frequency');
      }
      schedule.frequency = data.frequency;
    }
    if (data.end_date !== undefined) {
      schedule.end_date = data.end_date
        ? requireDate(data.end_date, 'end_date').toISOString().slice(0, 10)
        : null;
    }
    if (data.next_run !== undefined) {
      schedule.next_run = requireDate(data.next_run, 'next_run')
        .toISOString()
        .slice(0, 10);
    }
    if (data.day_of_month !== undefined) {
      if (
        data.day_of_month !== null &&
        (!Number.isInteger(data.day_of_month) ||
          data.day_of_month < 1 ||
          data.day_of_month > 28)
      ) {
        throw new BadRequestException('day_of_month must be between 1 and 28');
      }
      schedule.day_of_month = data.day_of_month;
    }
    if (data.supplier_name !== undefined) {
      schedule.supplier_name = requireString(
        data.supplier_name,
        'supplier_name',
        { max: 300 },
      );
    }
    if (typeof data.is_active === 'boolean') {
      schedule.is_active = data.is_active;
    }
      return repo.save(schedule);
    });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.recurring_update',
      resource_type: 'recurring_invoice',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active, frequency: saved.frequency },
    });
    return saved;
  }

  async deleteRecurringInvoice(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const schedule = await this.getRecurringInvoice(orgId, id);
    await this.recurringRepo.remove(schedule);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'invoice.recurring_delete',
      resource_type: 'recurring_invoice',
      resource_id: id,
    });
  }

  async processRecurringInvoices(): Promise<{ generated: number }> {
    const today = new Date().toISOString().slice(0, 10);
    const schedules = await this.recurringRepo.find({
      where: { is_active: true },
      select: ['id'],
    });
    let generated = 0;
    for (const candidate of schedules) {
      try {
        const created = await this.dataSource.transaction(async (manager) => {
          const repo = manager.getRepository(RecurringInvoiceSchedule);
          const query = repo.createQueryBuilder('schedule')
            .where('schedule.id = :id AND schedule.is_active = :active', {
              id: candidate.id, active: true,
            });
          if (this.dataSource.options.type === 'postgres') {
            query.setLock('pessimistic_write').setOnLocked('skip_locked');
          }
          const schedule = await query.getOne();
          if (!schedule || !schedule.next_run || schedule.next_run > today) return false;
          if (schedule.end_date && schedule.next_run > schedule.end_date) {
            schedule.is_active = false;
            await repo.save(schedule);
            return false;
          }
          const invoices = manager.getRepository(Invoice);
          const template = await invoices.findOne({
            where: { id: schedule.template_invoice_id, organization_id: schedule.organization_id },
          });
          if (!template || ['cancelled', 'refunded'].includes(template.status)) return false;
          const next = this.nextRecurringDate(schedule.next_run, schedule.frequency, schedule.day_of_month);
          const inv = invoices.create({
            organization_id: schedule.organization_id,
            po_id: template.po_id,
            invoice_number: template.invoice_number + '-R' + (schedule.runs_count + 1) + '-' + randomUUID().slice(0, 4).toUpperCase(),
            type: 'recurring',
            supplier_name: schedule.supplier_name,
            subtotal: template.subtotal,
            tax_amount: template.tax_amount,
            shipping_amount: template.shipping_amount,
            discount_amount: template.discount_amount,
            total_amount: template.total_amount,
            currency: template.currency,
            status: 'issued',
            invoice_date: today,
            due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
            line_items: template.line_items,
            amount_paid: 0,
            amount_remaining: template.total_amount,
          } as any);
          const saved = (await invoices.save(inv)) as unknown as Invoice;
          await this.auditService.log({
            organization_id: schedule.organization_id, action: 'invoice.create',
            resource_type: 'invoice', resource_id: saved.id,
            metadata: { recurring_schedule_id: schedule.id, template_invoice_id: template.id },
          }, manager);
          schedule.runs_count += 1;
          schedule.last_run = new Date().toISOString();
          schedule.next_run = next;
          if (schedule.end_date && next > schedule.end_date) schedule.is_active = false;
          await repo.save(schedule);
          return true;
        });
        if (created) generated += 1;
      } catch (error) {
        this.logger.warn('Recurring invoice schedule failed: ' + candidate.id);
      }
    }
    return { generated };
  }

  private nextRecurringDate(date: string, frequency: string, day?: number): string {
    const current = new Date(date + 'T00:00:00.000Z');
    if (!Number.isFinite(current.getTime()) || current.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException('Invalid recurring schedule date');
    }
    if (frequency === 'weekly') {
      current.setUTCDate(current.getUTCDate() + 7);
    } else {
      const intervals: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
      const months = intervals[frequency];
      if (!months) throw new BadRequestException('Invalid recurring frequency');
      const targetDay = day || current.getUTCDate();
      current.setUTCDate(1);
      current.setUTCMonth(current.getUTCMonth() + months);
      const last = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 0)).getUTCDate();
      current.setUTCDate(Math.min(targetDay, last));
    }
    return current.toISOString().slice(0, 10);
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
}
