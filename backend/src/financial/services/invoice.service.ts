import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Invoice, InvoiceType, InvoiceStatus, InvoiceBillingType } from '../entities/invoice.entity';
import { InvoiceLine } from '../entities/invoice-line.entity';
import { Account } from '../entities/account.entity';
import { TaxRate } from '../entities/tax-rate.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { FinancialTransaction, TransactionType, TransactionStatus, TransactionSource } from '../entities/financial-transaction.entity';
import { CreateInvoiceDto, UpdateInvoiceDto, InvoiceQueryDto, ApproveInvoiceDto, SendInvoiceDto, CancelInvoiceDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<Invoice> {
    return manager
      .getRepository(Invoice)
      .createQueryBuilder('invoice')
      .where('invoice.organization_id = :org', { org: this.org(actor) });
  }

  private async getInvoice(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<Invoice> {
    const invoice = await this.base(actor, manager)
      .andWhere('invoice.id = :id', { id })
      .getOne();

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return invoice;
  }

  async list(actor: Actor, query: InvoiceQueryDto) {
    const qb = this.base(actor);

    if (query.type) qb.andWhere('invoice.type = :type', { type: query.type });
    if (query.status) qb.andWhere('invoice.status = :status', { status: query.status });
    if (query.start_date) qb.andWhere('invoice.issue_date >= :start_date', { start_date: query.start_date });
    if (query.end_date) qb.andWhere('invoice.issue_date <= :end_date', { end_date: query.end_date });
    if (query.due_start_date) qb.andWhere('invoice.due_date >= :due_start_date', { due_start_date: query.due_start_date });
    if (query.due_end_date) qb.andWhere('invoice.due_date <= :due_end_date', { due_end_date: query.due_end_date });
    if (query.customer_id) qb.andWhere('invoice.customer_id = :customer_id', { customer_id: query.customer_id });
    if (query.vendor_id) qb.andWhere('invoice.vendor_id = :vendor_id', { vendor_id: query.vendor_id });
    if (query.project_id) qb.andWhere('invoice.project_id = :project_id', { project_id: query.project_id });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(invoice.invoice_number) LIKE :search OR LOWER(invoice.reference_number) LIKE :search OR LOWER(invoice.customer_name) LIKE :search OR LOWER(invoice.vendor_name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('invoice.created_by', 'creator')
      .leftJoinAndSelect('invoice.approved_by', 'approver')
      .orderBy('invoice.issue_date', 'DESC')
      .addOrderBy('invoice.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async detail(actor: Actor, id: string) {
    const invoice = await this.getInvoice(actor, id);

    const lines = await this.db
      .getRepository(InvoiceLine)
      .createQueryBuilder('line')
      .leftJoinAndSelect('line.product', 'product')
      .leftJoinAndSelect('line.tax_rate', 'tax_rate')
      .where('line.invoice_id = :id AND line.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('line.line_number', 'ASC')
      .getMany();

    const payments = await this.db
      .getRepository('payments')
      .createQueryBuilder('payment')
      .where('payment.invoice_id = :id AND payment.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('payment.payment_date', 'DESC')
      .getMany();

    const creditNotes = await this.db
      .getRepository('credit_notes')
      .createQueryBuilder('cn')
      .where('cn.invoice_id = :id AND cn.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('cn.issue_date', 'DESC')
      .getMany();

    return {
      ...invoice,
      lines,
      payments,
      credit_notes: creditNotes,
    };
  }

  private async generateInvoiceNumber(actor: Actor, manager: EntityManager, type: InvoiceType): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = type === InvoiceType.PURCHASE ? `PI-${year}-` : `SI-${year}-`;

    const lastInvoice = await manager
      .getRepository(Invoice)
      .createQueryBuilder('inv')
      .where('inv.organization_id = :org', { org: this.org(actor) })
      .andWhere('inv.type = :type', { type })
      .andWhere('inv.invoice_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('inv.invoice_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastInvoice) {
      const lastSeq = parseInt(lastInvoice.invoice_number.replace(prefix, ''), 10);
      if (!isNaN(lastSeq)) {
        sequence = lastSeq + 1;
      }
    }

    return `${prefix}${sequence.toString().padStart(6, '0')}`;
  }

  private calculateLineTotals(line: CreateInvoiceDto['lines'][0], currency: string, exchangeRate: number): {
    discount_amount: number;
    base_discount_amount: number;
    tax_amount: number;
    base_tax_amount: number;
    line_total: number;
    base_line_total: number;
  } {
    const quantity = Number(line.quantity);
    const unitPrice = Number(line.unit_price);
    const discountPercent = Number(line.discount_percent || 0);
    const discountAmount = Number(line.discount_amount || 0);
    const taxPercent = Number(line.tax_percent || 0);

    const grossAmount = quantity * unitPrice;
    const calculatedDiscount = discountAmount > 0 ? discountAmount : (grossAmount * discountPercent / 100);
    const netAmount = grossAmount - calculatedDiscount;
    const calculatedTax = netAmount * taxPercent / 100;
    const lineTotal = netAmount + calculatedTax;

    const baseUnitPrice = currency !== 'USD' ? unitPrice * exchangeRate : unitPrice;
    const baseGrossAmount = quantity * baseUnitPrice;
    const baseCalculatedDiscount = discountAmount > 0 ? (discountAmount * exchangeRate) : (baseGrossAmount * discountPercent / 100);
    const baseNetAmount = baseGrossAmount - baseCalculatedDiscount;
    const baseCalculatedTax = baseNetAmount * taxPercent / 100;
    const baseLineTotal = baseNetAmount + baseCalculatedTax;

    return {
      discount_amount: calculatedDiscount,
      base_discount_amount: baseCalculatedDiscount,
      tax_amount: calculatedTax,
      base_tax_amount: baseCalculatedTax,
      line_total: lineTotal,
      base_line_total: baseLineTotal,
    };
  }

  async create(actor: Actor, dto: CreateInvoiceDto) {
    return this.db.transaction(async (manager) => {
      const invoiceNumber = await this.generateInvoiceNumber(actor, manager, dto.type);

      // Validate customer/vendor
      if (dto.type === InvoiceType.SALES || dto.type === InvoiceType.PROFORMA || dto.type === InvoiceType.RECURRING) {
        if (!dto.customer_id && !dto.customer_name) {
          throw new BadRequestException('Customer is required for sales invoices');
        }
      }

      if (dto.type === InvoiceType.PURCHASE) {
        if (!dto.vendor_id && !dto.vendor_name) {
          throw new BadRequestException('Vendor is required for purchase invoices');
        }
      }

      // Calculate totals
      let subtotal = 0;
      let taxAmount = 0;
      let discountAmount = 0;
      let baseSubtotal = 0;
      let baseTaxAmount = 0;
      let baseDiscountAmount = 0;
      let lineDiscountAmount = 0;
      let baseLineDiscountAmount = 0;

      const linesWithTotals = dto.lines.map((line, index) => {
        const totals = this.calculateLineTotals(line, dto.currency || 'USD', dto.exchange_rate || 1);
        subtotal += totals.line_total - totals.tax_amount + totals.discount_amount;
        taxAmount += totals.tax_amount;
        discountAmount += totals.discount_amount;
        lineDiscountAmount += totals.discount_amount;
        baseSubtotal += totals.base_line_total - totals.base_tax_amount + totals.base_discount_amount;
        baseTaxAmount += totals.base_tax_amount;
        baseDiscountAmount += totals.base_discount_amount;
        baseLineDiscountAmount += totals.base_discount_amount;

        return {
          ...line,
          line_number: index + 1,
          ...totals,
        };
      });

      const shippingAmount = Number(dto.shipping_amount || 0);
      const baseShippingAmount = shippingAmount * (dto.exchange_rate || 1);
      const discountPercent = Number(dto.discount_percent || 0);
      discountAmount = lineDiscountAmount + (subtotal - lineDiscountAmount) * discountPercent / 100;
      baseDiscountAmount = baseLineDiscountAmount + (baseSubtotal - baseLineDiscountAmount) * discountPercent / 100;
      const totalAmount = subtotal + taxAmount + shippingAmount - discountAmount;
      const baseTotalAmount = baseSubtotal + baseTaxAmount + baseShippingAmount - baseDiscountAmount;

      const invoice = manager.getRepository(Invoice).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        invoice_number: invoiceNumber,
        type: dto.type,
        billing_type: dto.billing_type || InvoiceBillingType.FIXED,
        status: InvoiceStatus.DRAFT,
        issue_date: new Date(dto.issue_date),
        due_date: new Date(dto.due_date),
        delivery_date: dto.delivery_date ? new Date(dto.delivery_date) : null,
        currency: dto.currency || 'USD',
        exchange_rate: dto.exchange_rate || 1,
        subtotal,
        tax_amount: taxAmount,
        discount_amount: discountAmount,
        discount_percent: discountPercent,
        shipping_amount: shippingAmount,
        total_amount: totalAmount,
        base_subtotal: baseSubtotal,
        base_tax_amount: baseTaxAmount,
        base_discount_amount: baseDiscountAmount,
        base_shipping_amount: baseShippingAmount,
        base_total_amount: baseTotalAmount,
        amount_due: totalAmount,
        base_amount_due: baseTotalAmount,
        notes: dto.notes || '',
        terms_and_conditions: dto.terms_and_conditions || '',
        internal_notes: dto.internal_notes || '',
        customer_id: dto.customer_id || null,
        customer_name: dto.customer_name || '',
        customer_address: dto.customer_address || '',
        customer_email: dto.customer_email || '',
        customer_tax_id: dto.customer_tax_id || '',
        vendor_id: dto.vendor_id || null,
        vendor_name: dto.vendor_name || '',
        vendor_address: dto.vendor_address || '',
        vendor_email: dto.vendor_email || '',
        vendor_tax_id: dto.vendor_tax_id || '',
        purchase_order_id: dto.purchase_order_id || null,
        purchase_order_number: dto.purchase_order_number || '',
        sales_order_id: dto.sales_order_id || null,
        sales_order_number: dto.sales_order_number || '',
        project_id: dto.project_id || null,
        contract_id: dto.contract_id || null,
        recurring_template_id: dto.recurring_template_id || null,
      });

      const savedInvoice = await manager.getRepository(Invoice).save(invoice);

      // Create lines
      const lines = linesWithTotals.map((line) =>
        manager.getRepository(InvoiceLine).create({
          organization_id: this.org(actor),
          invoice_id: savedInvoice.id,
          line_number: line.line_number,
          description: line.description,
          detailed_description: line.detailed_description,
          quantity: line.quantity,
          unit_of_measure: line.unit_of_measure,
          unit_price: line.unit_price,
          base_unit_price: line.unit_price || line.unit_price * (dto.exchange_rate || 1),
          discount_percent: line.discount_percent,
          discount_amount: line.discount_amount,
          base_discount_amount: line.base_discount_amount,
          tax_percent: line.tax_percent,
          tax_amount: line.tax_amount,
          base_tax_amount: line.base_tax_amount,
          line_total: line.line_total,
          base_line_total: line.base_line_total,
          product_id: line.product_id,
          tax_rate_id: line.tax_rate_id,
          account_code: line.account_code,
          project_id: line.project_id,
          cost_center_id: line.cost_center_id,
        })
      );

      await manager.getRepository(InvoiceLine).save(lines);

      return this.getInvoice(actor, savedInvoice.id, manager);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateInvoiceDto) {
    return this.db.transaction(async (manager) => {
      const invoice = await this.getInvoice(actor, id, manager);

      if (invoice.status !== InvoiceStatus.DRAFT && invoice.status !== InvoiceStatus.PENDING_APPROVAL) {
        throw new BadRequestException('Can only update draft or pending approval invoices');
      }

      if (dto.lines) {
        // Recalculate totals
        let subtotal = 0;
        let taxAmount = 0;
        let discountAmount = 0;
        let baseSubtotal = 0;
        let baseTaxAmount = 0;
        let baseDiscountAmount = 0;

        const linesWithTotals = dto.lines.map((line, index) => {
          const totals = this.calculateLineTotals(line, dto.currency || invoice.currency, dto.exchange_rate || invoice.exchange_rate);
          subtotal += totals.line_total - totals.tax_amount + totals.discount_amount;
          taxAmount += totals.tax_amount;
          discountAmount += totals.discount_amount;
          baseSubtotal += totals.base_line_total - totals.base_tax_amount + totals.base_discount_amount;
          baseTaxAmount += totals.base_tax_amount;
          baseDiscountAmount += totals.base_discount_amount;

          return {
            ...line,
            line_number: index + 1,
            ...totals,
          };
        });

        const shippingAmount = Number(dto.shipping_amount ?? invoice.shipping_amount);
        const baseShippingAmount = shippingAmount * (dto.exchange_rate || invoice.exchange_rate);
        const totalAmount = subtotal + taxAmount + shippingAmount - discountAmount;
        const baseTotalAmount = baseSubtotal + baseTaxAmount + baseShippingAmount - baseDiscountAmount;

        // Update invoice totals
        invoice.subtotal = subtotal;
        invoice.tax_amount = taxAmount;
        invoice.discount_amount = discountAmount;
        invoice.shipping_amount = shippingAmount;
        invoice.total_amount = totalAmount;
        invoice.base_subtotal = baseSubtotal;
        invoice.base_tax_amount = baseTaxAmount;
        invoice.base_discount_amount = baseDiscountAmount;
        invoice.base_shipping_amount = baseShippingAmount;
        invoice.base_total_amount = baseTotalAmount;
        invoice.amount_due = totalAmount - invoice.amount_paid;
        invoice.base_amount_due = baseTotalAmount - invoice.base_amount_paid;

        // Delete existing lines and create new ones
        await manager.getRepository(InvoiceLine).delete({
          invoice_id: id,
          organization_id: this.org(actor),
        });

        const lines = linesWithTotals.map((line) =>
          manager.getRepository(InvoiceLine).create({
            organization_id: this.org(actor),
            invoice_id: invoice.id,
            line_number: line.line_number,
            description: line.description,
            detailed_description: line.detailed_description,
            quantity: line.quantity,
            unit_of_measure: line.unit_of_measure,
            unit_price: line.unit_price,
            base_unit_price: line.unit_price || line.unit_price * (dto.exchange_rate || invoice.exchange_rate),
            discount_percent: line.discount_percent,
            discount_amount: line.discount_amount,
            base_discount_amount: line.base_discount_amount,
            tax_percent: line.tax_percent,
            tax_amount: line.tax_amount,
            base_tax_amount: line.base_tax_amount,
            line_total: line.line_total,
            base_line_total: line.base_line_total,
            product_id: line.product_id,
            tax_rate_id: line.tax_rate_id,
            account_code: line.account_code,
            project_id: line.project_id,
            cost_center_id: line.cost_center_id,
          })
        );

        await manager.getRepository(InvoiceLine).save(lines);
      }

      // Update other fields
      if (dto.issue_date) invoice.issue_date = new Date(dto.issue_date);
      if (dto.due_date) invoice.due_date = new Date(dto.due_date);
      if (dto.delivery_date) invoice.delivery_date = new Date(dto.delivery_date);
      if (dto.currency) invoice.currency = dto.currency;
      if (dto.exchange_rate) invoice.exchange_rate = dto.exchange_rate;
      if (dto.discount_percent !== undefined) invoice.discount_percent = dto.discount_percent;
      if (dto.shipping_amount !== undefined) invoice.shipping_amount = dto.shipping_amount;
      if (dto.notes !== undefined) invoice.notes = dto.notes || '';
      if (dto.terms_and_conditions !== undefined) invoice.terms_and_conditions = dto.terms_and_conditions || '';
      if (dto.internal_notes !== undefined) invoice.internal_notes = dto.internal_notes || '';
      if (dto.customer_id !== undefined) invoice.customer_id = dto.customer_id;
      if (dto.customer_name !== undefined) invoice.customer_name = dto.customer_name;
      if (dto.customer_address !== undefined) invoice.customer_address = dto.customer_address;
      if (dto.customer_email !== undefined) invoice.customer_email = dto.customer_email;
      if (dto.customer_tax_id !== undefined) invoice.customer_tax_id = dto.customer_tax_id;

      const lineDiscounts = await manager.getRepository(InvoiceLine).find({
        where: { invoice_id: invoice.id, organization_id: this.org(actor) },
        select: ['discount_amount', 'base_discount_amount'],
      });
      const lineDiscountAmount = lineDiscounts.reduce((sum, line) => sum + Number(line.discount_amount || 0), 0);
      const baseLineDiscountAmount = lineDiscounts.reduce((sum, line) => sum + Number(line.base_discount_amount || 0), 0);
      const discountPercent = Number(invoice.discount_percent || 0);
      invoice.discount_amount = lineDiscountAmount + (Number(invoice.subtotal || 0) - lineDiscountAmount) * discountPercent / 100;
      invoice.base_discount_amount = baseLineDiscountAmount + (Number(invoice.base_subtotal || 0) - baseLineDiscountAmount) * discountPercent / 100;
      invoice.total_amount = Number(invoice.subtotal || 0) + Number(invoice.tax_amount || 0) + Number(invoice.shipping_amount || 0) - invoice.discount_amount;
      invoice.base_total_amount = Number(invoice.base_subtotal || 0) + Number(invoice.base_tax_amount || 0) + Number(invoice.base_shipping_amount || 0) - invoice.base_discount_amount;
      invoice.amount_due = invoice.total_amount - Number(invoice.amount_paid || 0);
      invoice.base_amount_due = invoice.base_total_amount - Number(invoice.base_amount_paid || 0);

      return manager.getRepository(Invoice).save(invoice);
    });
  }

  async approve(actor: Actor, id: string, dto: ApproveInvoiceDto) {
    return this.db.transaction(async (manager) => {
      const invoice = await this.getInvoice(actor, id, manager);

      if (invoice.status !== InvoiceStatus.DRAFT && invoice.status !== InvoiceStatus.PENDING_APPROVAL) {
        throw new BadRequestException('Can only approve draft or pending approval invoices');
      }

      invoice.status = InvoiceStatus.APPROVED;
      invoice.approved_by_id = actor.id;
      invoice.approved_at = new Date();

      return manager.getRepository(Invoice).save(invoice);
    });
  }

  async send(actor: Actor, id: string, dto: SendInvoiceDto) {
    return this.db.transaction(async (manager) => {
      const invoice = await this.getInvoice(actor, id, manager);

      if (invoice.status !== InvoiceStatus.APPROVED && invoice.status !== InvoiceStatus.DRAFT) {
        throw new BadRequestException('Can only send approved or draft invoices');
      }

      invoice.status = InvoiceStatus.SENT;
      invoice.sent_by_id = actor.id;
      invoice.sent_at = new Date();

      // TODO: Send email notification
      // await this.notificationService.sendInvoiceEmail(invoice, dto.additional_recipients, dto.message);

      return manager.getRepository(Invoice).save(invoice);
    });
  }

  async cancel(actor: Actor, id: string, dto: CancelInvoiceDto) {
    return this.db.transaction(async (manager) => {
      const invoice = await this.getInvoice(actor, id, manager);

      if (invoice.status === InvoiceStatus.PAID) {
        throw new BadRequestException('Cannot cancel a paid invoice. Create a credit note instead.');
      }

      if (invoice.status === InvoiceStatus.CANCELLED || invoice.status === InvoiceStatus.VOIDED) {
        throw new BadRequestException('Invoice is already cancelled');
      }

      invoice.status = InvoiceStatus.CANCELLED;
      invoice.cancelled_by_id = actor.id;
      invoice.cancelled_at = new Date();
      invoice.cancellation_reason = dto.cancellation_reason;

      return manager.getRepository(Invoice).save(invoice);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const invoice = await this.getInvoice(actor, id, manager);

      if (invoice.status !== InvoiceStatus.DRAFT) {
        throw new BadRequestException('Can only delete draft invoices');
      }

      await manager.getRepository(InvoiceLine).delete({
        invoice_id: id,
        organization_id: this.org(actor),
      });

      await manager.getRepository(Invoice).remove(invoice);

      return { success: true };
    });
  }

  async getAgingReport(actor: Actor, asOfDate?: Date) {
    const date = asOfDate || new Date();
    const dateStr = date.toISOString().split('T')[0];

    const invoices = await this.base(actor)
      .andWhere('invoice.type = :type', { type: InvoiceType.SALES })
      .andWhere('invoice.status IN (:...statuses)', {
        statuses: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE],
      })
      .andWhere('invoice.amount_due > 0')
      .getMany();

    const aging = {
      current: { count: 0, amount: 0 },
      '1-30': { count: 0, amount: 0 },
      '31-60': { count: 0, amount: 0 },
      '61-90': { count: 0, amount: 0 },
      '90+': { count: 0, amount: 0 },
    };

    for (const invoice of invoices) {
      const dueDate = new Date(invoice.due_date);
      const diffTime = date.getTime() - dueDate.getTime();
      const daysOverdue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const amount = Number(invoice.amount_due);

      if (daysOverdue <= 0) {
        aging.current.count++;
        aging.current.amount += amount;
      } else if (daysOverdue <= 30) {
        aging['1-30'].count++;
        aging['1-30'].amount += amount;
      } else if (daysOverdue <= 60) {
        aging['31-60'].count++;
        aging['31-60'].amount += amount;
      } else if (daysOverdue <= 90) {
        aging['61-90'].count++;
        aging['61-90'].amount += amount;
      } else {
        aging['90+'].count++;
        aging['90+'].amount += amount;
      }
    }

    return {
      as_of_date: dateStr,
      aging,
      total_outstanding: invoices.reduce((sum, inv) => sum + Number(inv.amount_due), 0),
      total_invoices: invoices.length,
    };
  }
}
