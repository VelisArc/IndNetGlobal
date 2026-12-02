import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  ApEvent,
  ApInvoice,
  ApInvoiceLine,
  ApMatchResult,
  ApPaymentRun,
  ApPaymentRunItem,
  InvoiceStatus,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  agingSummary,
  dueStatus,
  earlyPaymentDecision,
  groupInvoicesForPayment,
  invoiceFingerprint,
  invoiceTotals,
  lineTotal,
  payablesStats,
  resolveDueDate,
  round2,
  threeWayMatch,
} from './ap-math.util';

export interface ApActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const OPEN_STATUSES: InvoiceStatus[] = ['draft', 'pending_approval', 'approved', 'scheduled', 'on_hold'];

/**
 * Enterprise accounts-payable engine. Invoices are tenant-scoped and governed
 * through draft -> approval -> scheduling -> payment. Three-way matching,
 * early-payment discount optimisation and payment-run grouping are derived from
 * live data; every mutation is audited and emits a webhook domain event.
 */
@Injectable()
export class AccountsPayableService {
  private readonly logger = new Logger(AccountsPayableService.name);

  constructor(
    @InjectRepository(ApInvoice)
    private readonly invoices: Repository<ApInvoice>,
    @InjectRepository(ApInvoiceLine)
    private readonly lines: Repository<ApInvoiceLine>,
    @InjectRepository(ApMatchResult)
    private readonly matches: Repository<ApMatchResult>,
    @InjectRepository(ApPaymentRun)
    private readonly runs: Repository<ApPaymentRun>,
    @InjectRepository(ApPaymentRunItem)
    private readonly runItems: Repository<ApPaymentRunItem>,
    @InjectRepository(ApEvent)
    private readonly events: Repository<ApEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): ApActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: ApActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`AP audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`AP event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private async invoiceOrThrow(organizationId: string, id: string) {
    const invoice = await this.invoices.findOne({ where: { id, organizationId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  private async linesFor(organizationId: string, invoiceId: string) {
    return this.lines.find({
      where: { organizationId, invoiceId },
      order: { lineNumber: 'ASC' },
    });
  }

  // ------------------------------------------------------------------ Invoices

  async createInvoice(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const vendorRef = String(input.vendor_ref || '').trim();
    const invoiceNumber = String(input.invoice_number || '').trim();
    if (!vendorRef) throw new BadRequestException('vendor_ref is required');
    if (!invoiceNumber) throw new BadRequestException('invoice_number is required');
    if (!input.invoice_date) throw new BadRequestException('invoice_date is required');
    const rawLines = Array.isArray(input.lines) ? input.lines : [];
    if (rawLines.length === 0) throw new BadRequestException('At least one line is required');

    const fingerprint = invoiceFingerprint(vendorRef, invoiceNumber);
    const duplicate = await this.invoices.findOne({
      where: { organizationId, vendorRef, invoiceNumber },
    });
    if (duplicate) {
      throw new ConflictException(
        `Invoice ${invoiceNumber} already exists for vendor ${vendorRef}`,
      );
    }

    const taxRate = Number(input.tax_rate) || 0;
    const totals = invoiceTotals(rawLines, taxRate);
    const dueDate = input.due_date
      ? String(input.due_date).slice(0, 10)
      : resolveDueDate(input.invoice_date, input.payment_terms).toISOString().slice(0, 10);

    const invoice = await this.dataSource.transaction(async (manager) => {
      const created = manager.create(ApInvoice, {
        organizationId,
        vendorRef,
        vendorName: input.vendor_name || null,
        invoiceNumber,
        invoiceDate: String(input.invoice_date).slice(0, 10),
        dueDate,
        currency: String(input.currency || 'USD').trim().toUpperCase().slice(0, 3),
        paymentTerms: input.payment_terms || null,
        subtotal: totals.subtotal,
        taxAmount: totals.tax,
        totalAmount: totals.total,
        taxRate,
        status: 'draft',
        poRef: input.po_ref || null,
        receiptRef: input.receipt_ref || null,
        earlyDiscountPct: Number(input.early_discount_pct) || 0,
        earlyDiscountDays: Number(input.early_discount_days) || 0,
        earlyDiscountNetDays: Number(input.early_discount_net_days) || 0,
        notes: input.notes || null,
        createdBy: actor.id,
      });
      const saved = await manager.save(created);

      let lineNumber = 1;
      for (const raw of rawLines) {
        const quantity = Math.max(0, Number(raw.quantity) || 0);
        const unitPrice = Math.max(0, Number(raw.unit_price) || 0);
        const line = manager.create(ApInvoiceLine, {
          organizationId,
          invoiceId: saved.id,
          lineNumber: lineNumber++,
          description: String(raw.description || `Line ${lineNumber}`).slice(0, 255),
          quantity,
          unitPrice,
          lineTotal: lineTotal(quantity, unitPrice),
          glAccount: raw.gl_account || null,
          orderedQuantity: raw.ordered_quantity != null ? Number(raw.ordered_quantity) : null,
          orderedUnitPrice: raw.ordered_unit_price != null ? Number(raw.ordered_unit_price) : null,
          receivedQuantity: raw.received_quantity != null ? Number(raw.received_quantity) : null,
        });
        await manager.save(line);
      }

      const event = manager.create(ApEvent, {
        organizationId,
        entityType: 'invoice',
        entityId: saved.id,
        action: 'created',
        detail: `${invoiceNumber} · ${fingerprint}`,
        actorId: actor.id,
      });
      await manager.save(event);
      return saved;
    });

    await this.log(actor, 'ap.invoice.created', 'ap_invoice', invoice.id, {
      invoice_number: invoiceNumber,
      vendor_ref: vendorRef,
      total: totals.total,
    });
    await this.emit(organizationId, 'ap.invoice.created', {
      invoice_id: invoice.id,
      invoice_number: invoiceNumber,
      vendor_ref: vendorRef,
      total: totals.total,
      currency: invoice.currency,
    });
    return this.getInvoice(organizationId, invoice.id);
  }

  async listInvoices(
    organizationId: string,
    filters: {
      status?: string;
      vendorRef?: string;
      dueState?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.invoices
      .createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.vendorRef) {
      qb.andWhere('i.vendor_ref = :vendorRef', { vendorRef: filters.vendorRef });
    }
    const [items, total] = await qb
      .orderBy('i.invoice_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const asOf = new Date();
    let decorated = items.map((invoice) => ({
      ...invoice,
      due_state: dueStatus(invoice.dueDate, asOf).state,
    }));
    if (filters.dueState && filters.dueState !== 'all') {
      decorated = decorated.filter((invoice) => invoice.due_state === filters.dueState);
    }
    return { items: decorated, total, page, limit };
  }

  async getInvoice(organizationId: string, id: string) {
    const invoice = await this.invoiceOrThrow(organizationId, id);
    const [lines, match, timeline] = await Promise.all([
      this.linesFor(organizationId, id),
      this.matches.findOne({ where: { organizationId, invoiceId: id }, order: { matchedAt: 'DESC' } }),
      this.events.find({
        where: { organizationId, entityType: 'invoice', entityId: id },
        order: { createdAt: 'ASC' },
      }),
    ]);
    const decision = earlyPaymentDecision({
      invoice_total: invoice.totalAmount,
      discount_pct: invoice.earlyDiscountPct,
      discount_days: invoice.earlyDiscountDays,
      net_days: invoice.earlyDiscountNetDays,
    });
    return {
      ...invoice,
      lines,
      match: match || null,
      timeline,
      early_payment: decision,
      due_state: dueStatus(invoice.dueDate).state,
    };
  }

  async updateInvoice(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (invoice.status !== 'draft') {
      throw new BadRequestException('Only a draft invoice can be edited');
    }
    const whitelist = [
      'vendor_name',
      'invoice_date',
      'due_date',
      'payment_terms',
      'tax_rate',
      'early_discount_pct',
      'early_discount_days',
      'early_discount_net_days',
      'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (invoice as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (input.tax_rate !== undefined || changed.length > 0) {
      const totals = invoiceTotals(
        await this.linesFor(organizationId, id).then((rows) =>
          rows.map((row) => ({ quantity: row.quantity, unit_price: row.unitPrice })),
        ),
        Number(invoice.taxRate) || 0,
      );
      invoice.subtotal = totals.subtotal;
      invoice.taxAmount = totals.tax;
      invoice.totalAmount = totals.total;
    }
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(organizationId, actor.id, 'invoice', id, 'updated', changed.join(','));
    await this.log(actor, 'ap.invoice.updated', 'ap_invoice', id, { changed });
    return this.getInvoice(organizationId, id);
  }

  async submitForApproval(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (invoice.status !== 'draft') {
      throw new BadRequestException('Only a draft invoice can be submitted');
    }
    if (Number(invoice.totalAmount) <= 0) {
      throw new BadRequestException('An invoice with a zero total cannot be submitted');
    }
    invoice.status = 'pending_approval';
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(organizationId, actor.id, 'invoice', id, 'submitted');
    await this.log(actor, 'ap.invoice.submitted', 'ap_invoice', id);
    await this.emit(organizationId, 'ap.invoice.pending_approval', {
      invoice_id: id,
      invoice_number: invoice.invoiceNumber,
      total: invoice.totalAmount,
    });
    return saved;
  }

  async approveInvoice(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (invoice.status !== 'pending_approval') {
      throw new BadRequestException('Only a pending invoice can be approved');
    }
    if (invoice.createdBy && invoice.createdBy === actor.id) {
      throw new ForbiddenException('An invoice cannot be approved by its creator');
    }
    invoice.status = 'approved';
    invoice.approvedBy = actor.id;
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(organizationId, actor.id, 'invoice', id, 'approved');
    await this.log(actor, 'ap.invoice.approved', 'ap_invoice', id);
    await this.emit(organizationId, 'ap.invoice.approved', {
      invoice_id: id,
      invoice_number: invoice.invoiceNumber,
      approved_by: actor.id,
    });
    return saved;
  }

  async rejectInvoice(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (!['pending_approval', 'on_hold'].includes(invoice.status)) {
      throw new BadRequestException('Only a pending or on-hold invoice can be rejected');
    }
    if (!String(reason || '').trim()) {
      throw new BadRequestException('A rejection reason is required');
    }
    invoice.status = 'rejected';
    invoice.notes = `${invoice.notes ? `${invoice.notes}\n` : ''}Rejected: ${String(reason).trim()}`;
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(organizationId, actor.id, 'invoice', id, 'rejected', reason);
    await this.log(actor, 'ap.invoice.rejected', 'ap_invoice', id, { reason });
    await this.emit(organizationId, 'ap.invoice.rejected', { invoice_id: id, reason });
    return saved;
  }

  async setHold(userId: string, organizationId: string, id: string, onHold: boolean) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (onHold) {
      if (!OPEN_STATUSES.includes(invoice.status) || invoice.status === 'on_hold') {
        throw new BadRequestException('This invoice cannot be placed on hold');
      }
      invoice.status = 'on_hold';
    } else {
      if (invoice.status !== 'on_hold') {
        throw new BadRequestException('Only an on-hold invoice can be released');
      }
      invoice.status = 'approved';
      invoice.approvedBy = invoice.approvedBy || actor.id;
    }
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(organizationId, actor.id, 'invoice', id, onHold ? 'on_hold' : 'released');
    await this.log(actor, onHold ? 'ap.invoice.on_hold' : 'ap.invoice.released', 'ap_invoice', id);
    return saved;
  }

  // ------------------------------------------------------------- Three-way match

  async runMatch(userId: string, organizationId: string, id: string, input: any = {}) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    const lines = await this.linesFor(organizationId, id);
    if (lines.length === 0) throw new BadRequestException('Invoice has no lines to match');

    const summary = threeWayMatch(
      lines.map((line) => ({
        line_number: line.lineNumber,
        invoice_quantity: line.quantity,
        invoice_price: line.unitPrice,
        ordered_quantity: line.orderedQuantity,
        ordered_price: line.orderedUnitPrice,
        received_quantity: line.receivedQuantity,
      })),
      {
        quantityTolerancePct: Number(input.quantity_tolerance_pct) || 0,
        amountTolerancePct: Number(input.amount_tolerance_pct) || 0,
      },
    );

    const match = await this.dataSource.transaction(async (manager) => {
      const record = manager.create(ApMatchResult, {
        organizationId,
        invoiceId: id,
        status: summary.status,
        invoiceTotal: summary.invoice_total,
        orderedTotal: summary.ordered_total,
        receivedTotal: summary.received_total,
        amountVariance: summary.amount_variance,
        maxAmountVariance: summary.max_amount_variance,
        unmatchedLines: summary.unmatched_lines,
        quantityTolerancePct: summary.tolerance.quantityTolerancePct || 0,
        amountTolerancePct: summary.tolerance.amountTolerancePct || 0,
        matchedBy: actor.id,
        matchedAt: new Date(),
      });
      const saved = await manager.save(record);
      const event = manager.create(ApEvent, {
        organizationId,
        entityType: 'invoice',
        entityId: id,
        action: 'matched',
        detail: summary.status,
        actorId: actor.id,
      });
      await manager.save(event);
      return saved;
    });

    await this.log(actor, 'ap.invoice.matched', 'ap_invoice', id, { status: summary.status });
    await this.emit(organizationId, 'ap.invoice.matched', {
      invoice_id: id,
      status: summary.status,
      amount_variance: summary.amount_variance,
    });
    return { match, summary };
  }

  // -------------------------------------------------------- Early-payment helper

  earlyPayment(input: any) {
    return earlyPaymentDecision({
      invoice_total: input.invoice_total,
      discount_pct: input.discount_pct,
      discount_days: input.discount_days,
      net_days: input.net_days,
      cost_of_capital_pct: input.cost_of_capital_pct ?? 0,
    });
  }

  // --------------------------------------------------------------- Payment runs

  async createPaymentRun(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const invoiceIds: string[] = Array.isArray(input.invoice_ids) ? input.invoice_ids : [];
    if (invoiceIds.length === 0) throw new BadRequestException('At least one invoice is required');

    const invoices = await this.invoices.find({ where: { organizationId } });
    const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
    const selected = invoiceIds
      .map((invoiceId) => byId.get(invoiceId))
      .filter((invoice): invoice is ApInvoice => Boolean(invoice));
    if (selected.length !== invoiceIds.length) {
      throw new BadRequestException('One or more invoices were not found');
    }

    const payable = selected.filter((invoice) => invoice.status === 'approved');
    if (payable.length === 0) {
      throw new BadRequestException('No approved invoices are available for payment');
    }

    const currencies = new Set(payable.map((invoice) => invoice.currency));
    if (currencies.size > 1 && !input.currency) {
      throw new BadRequestException(
        'Invoices span multiple currencies; specify a currency or split the run',
      );
    }
    const currency = String(input.currency || payable[0].currency).trim().toUpperCase();

    const groups = groupInvoicesForPayment(
      payable.map((invoice) => ({
        invoice_id: invoice.id,
        invoice_number: invoice.invoiceNumber,
        vendor_ref: invoice.vendorRef,
        vendor_name: invoice.vendorName,
        currency: invoice.currency,
        total_amount: invoice.totalAmount,
        discount_pct: invoice.earlyDiscountPct,
        discount_days: invoice.earlyDiscountDays,
        net_days: invoice.earlyDiscountNetDays,
      })),
    ).filter((group) => group.currency === currency);

    const grossTotal = round2(groups.reduce((sum, group) => sum + group.gross_total, 0));
    const discountTotal = round2(groups.reduce((sum, group) => sum + group.discount_total, 0));
    const itemCount = groups.reduce((sum, group) => sum + group.invoice_count, 0);

    const run = await this.dataSource.transaction(async (manager) => {
      const created = manager.create(ApPaymentRun, {
        organizationId,
        name,
        currency,
        scheduledDate: input.scheduled_date ? String(input.scheduled_date).slice(0, 10) : null,
        status: 'draft',
        totalAmount: grossTotal,
        discountTotal,
        itemCount,
        createdBy: actor.id,
      });
      const saved = await manager.save(created);

      for (const group of groups) {
        for (const item of group.items) {
          if (!item.invoice_id) continue;
          const runItem = manager.create(ApPaymentRunItem, {
            organizationId,
            paymentRunId: saved.id,
            invoiceId: item.invoice_id,
            invoiceNumber: item.invoice_number,
            grossAmount: item.gross_amount,
            discountAmount: item.discount_amount,
            netAmount: item.net_amount,
          });
          await manager.save(runItem);
          const invoice = byId.get(item.invoice_id)!;
          invoice.status = 'scheduled';
          await manager.save(ApInvoice, invoice);
        }
      }

      const event = manager.create(ApEvent, {
        organizationId,
        entityType: 'payment_run',
        entityId: saved.id,
        action: 'created',
        detail: `${itemCount} invoices · ${currency}`,
        actorId: actor.id,
      });
      await manager.save(event);
      return saved;
    });

    await this.log(actor, 'ap.payment_run.created', 'ap_payment_run', run.id, {
      item_count: itemCount,
      total: grossTotal,
      discount: discountTotal,
      currency,
    });
    await this.emit(organizationId, 'ap.payment_run.created', {
      payment_run_id: run.id,
      item_count: itemCount,
      total: grossTotal,
      currency,
    });
    return this.getPaymentRun(organizationId, run.id);
  }

  async listPaymentRuns(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.runs
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getPaymentRun(organizationId: string, id: string) {
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    const items = await this.runItems.find({
      where: { organizationId, paymentRunId: id },
      order: { createdAt: 'ASC' },
    });
    return { ...run, items };
  }

  async approvePaymentRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'draft') {
      throw new BadRequestException('Only a draft payment run can be approved');
    }
    if (run.createdBy && run.createdBy === actor.id) {
      throw new ForbiddenException('A payment run cannot be approved by its creator');
    }
    run.status = 'approved';
    run.approvedBy = actor.id;
    const saved = await this.runs.save(run);
    await this.recordEvent(organizationId, actor.id, 'payment_run', id, 'approved');
    await this.log(actor, 'ap.payment_run.approved', 'ap_payment_run', id);
    await this.emit(organizationId, 'ap.payment_run.approved', { payment_run_id: id });
    return this.getPaymentRun(organizationId, id);
  }

  async payPaymentRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'approved') {
      throw new BadRequestException('Only an approved payment run can be paid');
    }
    await this.dataSource.transaction(async (manager) => {
      const items = await manager.find(ApPaymentRunItem, {
        where: { organizationId, paymentRunId: id },
      });
      for (const item of items) {
        const invoice = await manager.findOne(ApInvoice, {
          where: { id: item.invoiceId, organizationId },
        });
        if (invoice && invoice.status === 'scheduled') {
          invoice.status = 'paid';
          invoice.paidAt = new Date();
          await manager.save(ApInvoice, invoice);
        }
      }
      run.status = 'paid';
      run.paidAt = new Date();
      await manager.save(ApPaymentRun, run);
      const event = manager.create(ApEvent, {
        organizationId,
        entityType: 'payment_run',
        entityId: id,
        action: 'paid',
        detail: `${run.itemCount} invoices`,
        actorId: actor.id,
      });
      await manager.save(event);
    });

    await this.log(actor, 'ap.payment_run.paid', 'ap_payment_run', id, {
      total: run.totalAmount,
      currency: run.currency,
    });
    await this.emit(organizationId, 'ap.payment_run.paid', {
      payment_run_id: id,
      total: run.totalAmount,
      discount: run.discountTotal,
      currency: run.currency,
    });
    return this.getPaymentRun(organizationId, id);
  }

  async cancelPaymentRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (['paid', 'cancelled'].includes(run.status)) {
      throw new BadRequestException('This payment run is already closed');
    }
    await this.dataSource.transaction(async (manager) => {
      const items = await manager.find(ApPaymentRunItem, {
        where: { organizationId, paymentRunId: id },
      });
      for (const item of items) {
        const invoice = await manager.findOne(ApInvoice, {
          where: { id: item.invoiceId, organizationId },
        });
        if (invoice && invoice.status === 'scheduled') {
          invoice.status = 'approved';
          await manager.save(ApInvoice, invoice);
        }
      }
      run.status = 'cancelled';
      await manager.save(ApPaymentRun, run);
      const event = manager.create(ApEvent, {
        organizationId,
        entityType: 'payment_run',
        entityId: id,
        action: 'cancelled',
        actorId: actor.id,
      });
      await manager.save(event);
    });

    await this.log(actor, 'ap.payment_run.cancelled', 'ap_payment_run', id);
    await this.emit(organizationId, 'ap.payment_run.cancelled', { payment_run_id: id });
    return this.getPaymentRun(organizationId, id);
  }

  // ----------------------------------------------------------- Analytics & export

  async findDuplicates(organizationId: string, vendorRef?: string, invoiceNumber?: string) {
    if (vendorRef && invoiceNumber) {
      const fingerprint = invoiceFingerprint(vendorRef, invoiceNumber);
      const matches = await this.invoices.find({ where: { organizationId } });
      const bucket = new Map<string, ApInvoice[]>();
      for (const invoice of matches) {
        const key = invoiceFingerprint(invoice.vendorRef, invoice.invoiceNumber);
        bucket.set(key, [...(bucket.get(key) || []), invoice]);
      }
      return (bucket.get(fingerprint) || []).map((invoice) => ({ invoice, fingerprint }));
    }
    const invoices = await this.invoices.find({ where: { organizationId } });
    const bucket = new Map<string, ApInvoice[]>();
    for (const invoice of invoices) {
      const key = invoiceFingerprint(invoice.vendorRef, invoice.invoiceNumber);
      bucket.set(key, [...(bucket.get(key) || []), invoice]);
    }
    return Array.from(bucket.entries())
      .filter(([, group]) => group.length > 1)
      .map(([fingerprint, group]) => ({ fingerprint, invoices: group }));
  }

  async aging(organizationId: string, asOf?: string) {
    const invoices = await this.invoices.find({ where: { organizationId } });
    const open = invoices.filter((invoice) => OPEN_STATUSES.includes(invoice.status));
    return agingSummary(
      open.map((invoice) => ({ due_date: invoice.dueDate, total_amount: invoice.totalAmount })),
      asOf || new Date(),
    );
  }

  async getDashboard(organizationId: string) {
    const [invoices, runs] = await Promise.all([
      this.invoices.find({ where: { organizationId } }),
      this.runs.find({ where: { organizationId } }),
    ]);
    const stats = payablesStats(
      invoices.map((invoice) => ({
        status: invoice.status,
        total_amount: invoice.totalAmount,
        due_date: invoice.dueDate,
      })),
    );
    const open = invoices.filter((invoice) => OPEN_STATUSES.includes(invoice.status));
    return {
      stats,
      aging: agingSummary(
        open.map((invoice) => ({
          due_date: invoice.dueDate,
          total_amount: invoice.totalAmount,
        })),
      ),
      payment_runs: {
        total: runs.length,
        draft: runs.filter((run) => run.status === 'draft').length,
        approved: runs.filter((run) => run.status === 'approved').length,
        paid: runs.filter((run) => run.status === 'paid').length,
      },
    };
  }

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async exportInvoicesCsv(organizationId: string) {
    const invoices = await this.invoices.find({ where: { organizationId } });
    const escape = (value: any) => {
      const text = value == null ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      ['Invoice', 'Vendor', 'Number', 'Date', 'Due', 'Currency', 'Total', 'Status'],
      ...invoices.map((invoice) => [
        invoice.id,
        invoice.vendorRef,
        invoice.invoiceNumber,
        invoice.invoiceDate,
        invoice.dueDate || '',
        invoice.currency,
        Number(invoice.totalAmount),
        invoice.status,
      ]),
    ];
    return {
      filename: `ap-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }
}