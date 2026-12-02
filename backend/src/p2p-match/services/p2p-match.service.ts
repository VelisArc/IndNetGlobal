import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

import {
  SupplierInvoice,
  InvoiceStatus,
} from '../entities/supplier-invoice.entity';
import { P2PMatch, MatchStatus, ExceptionReason } from '../entities/p2p-match.entity';
import { P2PPayment } from '../entities/p2p-payment.entity';
import { P2PMatchToleranceRule } from '../entities/p2p-match-tolerance-rule.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { InboundPlan } from '../../inbound/entities/inbound.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationService } from '../../notifications/services/notification.service';

export interface CreateInvoiceInput {
  organizationId: string;
  userId: string;
  poId?: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  currency?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  referenceDocument?: string;
  notes?: string;
  lineItems: Array<{
    id: string;
    poLineId?: string;
    componentName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    receivedQuantity?: number;
    invoicedQuantity: number;
  }>;
}

export interface MatchInput {
  invoiceId: string;
  quantityTolerancePct?: number;
  priceTolerancePct?: number;
  amountTolerance?: number;
}

export interface ResolveExceptionInput {
  matchId: string;
  matchStatus: MatchStatus;
  resolutionNotes?: string;
}

export interface ApprovePaymentInput {
  invoiceId: string;
  amount: number;
  currency?: string;
  paymentReference?: string;
  notes?: string;
}

@Injectable()
export class P2PMatchService {
  constructor(
    @InjectRepository(SupplierInvoice)
    private readonly invoiceRepo: Repository<SupplierInvoice>,
    @InjectRepository(P2PMatch)
    private readonly matchRepo: Repository<P2PMatch>,
    @InjectRepository(P2PPayment)
    private readonly paymentRepo: Repository<P2PPayment>,
    @InjectRepository(P2PMatchToleranceRule)
    private readonly toleranceRepo: Repository<P2PMatchToleranceRule>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(InboundPlan)
    private readonly inboundRepo: Repository<InboundPlan>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly notificationService: NotificationService,
  ) {}

  async createInvoice(input: CreateInvoiceInput): Promise<SupplierInvoice> {
    const org = await this.orgRepo.findOneByOrFail({ id: input.organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: input.userId });

    const existing = await this.invoiceRepo.findOne({
      where: {
        organization_id: input.organizationId,
        invoice_number: input.invoiceNumber,
        supplier_id: input.supplierId,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Invoice ${input.invoiceNumber} already exists for supplier ${input.supplierId}`,
      );
    }

    let po: PurchaseOrder | null = null;
    if (input.poId) {
      po = await this.poRepo.findOneByOrFail({
        id: input.poId,
        organization_id: input.organizationId,
      });
    }

    const invoice = this.invoiceRepo.create({
      organization_id: input.organizationId,
      poId: input.poId || null,
      purchase_order: po || undefined,
      invoice_number: input.invoiceNumber,
      supplier_id: input.supplierId,
      supplier_name: input.supplierName,
      total_amount: input.totalAmount,
      currency: input.currency || 'INR',
      invoiceDate: input.invoiceDate || null,
      dueDate: input.dueDate || null,
      referenceDocument: input.referenceDocument || null,
      lineItems: input.lineItems.map((li) => ({
        ...li,
        received_quantity: li.receivedQuantity || 0,
      })),
      status: InvoiceStatus.DRAFT,
      matched_amount: 0,
      exception_amount: 0,
      notes: input.notes || null,
    });

    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: input.organizationId,
      actor_user_id: input.userId,
      action: 'p2p.invoice.created',
      resource_type: 'supplier_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        supplier: saved.supplier_name,
        total_amount: saved.total_amount,
        poId: saved.po_id,
      },
    });

    await this.activityService.record({
      organization_id: input.organizationId,
      actor_user_id: input.userId,
      method: 'POST',
      path: '/private/p2p/invoices',
      action: 'invoice_created',
      resource_type: 'supplier_invoice',
      resource_id: saved.id,
    });

    return saved;
  }

  async getInvoices(
    organizationId: string,
    options: {
      status?: InvoiceStatus | 'all';
      supplierId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplierInvoice[]; total: number }> {
    const {
      status = 'all',
      supplierId,
      page = 1,
      limit = 20,
    } = options;
    const qb = this.invoiceRepo.createQueryBuilder('inv')
      .where('inv.organization_id = :organizationId', { organizationId });

    if (status !== 'all') {
      qb.andWhere('inv.status = :status', { status });
    }
    if (supplierId) {
      qb.andWhere('inv.supplier_id = :supplierId', { supplierId });
    }

    qb.orderBy('inv.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getInvoiceById(
    organizationId: string,
    invoiceId: string,
  ): Promise<SupplierInvoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organization_id: organizationId },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return invoice;
  }

  async submitForMatching(
    organizationId: string,
    invoiceId: string,
    userId: string,
  ): Promise<SupplierInvoice> {
    const invoice = await this.getInvoiceById(organizationId, invoiceId);
    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new ConflictException('Only draft invoices can be submitted');
    }

    invoice.status = InvoiceStatus.SUBMITTED;
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'p2p.invoice.submitted',
      resource_type: 'supplier_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number },
    });

    return saved;
  }

  async runThreeWayMatch(
    organizationId: string,
    userId: string,
    input: MatchInput,
  ): Promise<{ invoice: SupplierInvoice; matches: P2PMatch[] }> {
    const invoice = await this.getInvoiceById(organizationId, input.invoiceId);
    if (invoice.status !== InvoiceStatus.SUBMITTED) {
      throw new ConflictException('Only submitted invoices can be matched');
    }

    invoice.status = InvoiceStatus.MATCHING;

    const po = invoice.po_id
      ? await this.poRepo.findOneBy({ id: invoice.po_id })
      : null;

    const tolerance = await this.getToleranceRules(
      organizationId,
      input.quantityTolerancePct,
      input.priceTolerancePct,
      input.amountTolerance,
    );

    const matches: P2PMatch[] = [];
    let matchedAmount = 0;
    let exceptionAmount = 0;
    const exceptions: Array<{
      po_line_id: string;
      component_name: string;
      reason: ExceptionReason;
      po_quantity: number;
      received_quantity: number;
      invoiced_quantity: number;
      po_unit_price: number;
      invoiced_unit_price: number;
      quantity_variance: number;
      price_variance: number;
      amount_variance: number;
    }> = [];

    const lineItems = (invoice.line_items || []) as Array<{
      id: string;
      po_line_id?: string | null;
      component_name: string;
      quantity: number;
      unit_price: number;
      total_price: number;
      received_quantity?: number | null;
      invoiced_quantity: number;
    }>;

    for (const line of lineItems) {
      let poLine: OrderItem | null = null;
      if (line.po_line_id) {
        poLine = await this.orderItemRepo.findOneBy({
          id: line.po_line_id,
          purchase_order_id: invoice.po_id || '',
        });
      } else if (invoice.po_id) {
        poLine = await this.orderItemRepo.findOne({
          where: {
            purchase_order_id: invoice.po_id,
            component_name: line.component_name,
          },
        });
      }

      const poQuantity = poLine?.quantity ?? line.quantity;
      const poUnitPrice = poLine?.unit_price ?? line.unit_price;
      const poAmount = poQuantity * poUnitPrice;

      let receivedQuantity = line.received_quantity ?? 0;
      if (poLine?.id && invoice.po_id) {
        const receipt = await this.inboundRepo.findOne({
          where: {
            organization_id: organizationId,
            purchase_order_id: invoice.po_id,
            order_line_id: poLine.id,
          },
          order: { created_at: 'DESC' },
        });
        if (receipt) {
          receivedQuantity = receipt.accepted_quantity;
        }
      }

      const invoicedQuantity = line.invoiced_quantity;
      const invoicedUnitPrice = line.unit_price;
      const invoicedAmount = invoicedQuantity * invoicedUnitPrice;

      const quantityVariance = Math.abs(invoicedQuantity - receivedQuantity);
      const priceVariance = Math.abs(invoicedUnitPrice - poUnitPrice);
      const amountVariance = Math.abs(invoicedAmount - poAmount);

      const exceptionReasons: ExceptionReason[] = [];

      const qtyToleranceAmount = (poQuantity * tolerance.quantity_tolerance_pct) / 100;
      if (quantityVariance > qtyToleranceAmount) {
        if (invoicedQuantity > receivedQuantity) {
          exceptionReasons.push('quantity_over_billed');
        } else {
          exceptionReasons.push('quantity_under_received');
        }
      }

      const priceToleranceAmount = (poUnitPrice * tolerance.price_tolerance_pct) / 100;
      if (priceVariance > priceToleranceAmount) {
        exceptionReasons.push('price_variance');
      }

      if (amountVariance > tolerance.amount_tolerance) {
        exceptionReasons.push('amount_variance');
      }

      if (!po) {
        exceptionReasons.push('no_po');
      }

      const matchStatus = exceptionReasons.length > 0 ? 'exception' : 'matched';

      const match = this.matchRepo.create({
        organization_id: organizationId,
        invoice_id: invoice.id,
        poId: invoice.po_id || null,
        po_quantity: poQuantity,
        received_quantity: receivedQuantity,
        invoiced_quantity: invoicedQuantity,
        po_unit_price: poUnitPrice,
        invoiced_unit_price: invoicedUnitPrice,
        po_amount: poAmount,
        invoiced_amount: invoicedAmount,
        quantity_variance: quantityVariance,
        price_variance: priceVariance,
        amount_variance: amountVariance,
        match_status: matchStatus,
        exceptionReasons:
          exceptionReasons.length > 0 ? exceptionReasons : null,
        toleranceUsed: {
          quantity_tolerance_pct: tolerance.quantity_tolerance_pct,
          price_tolerance_pct: tolerance.price_tolerance_pct,
          amount_tolerance: tolerance.amount_tolerance,
        },
      });

      const savedMatch = await this.matchRepo.save(match);
      matches.push(savedMatch);

      if (matchStatus === 'matched') {
        matchedAmount += invoicedAmount;
      } else {
        exceptionAmount += invoicedAmount;
        exceptions.push({
          po_line_id: line.po_line_id || line.id,
          component_name: line.component_name,
          reason: exceptionReasons[0],
          po_quantity: poQuantity,
          received_quantity: receivedQuantity,
          invoiced_quantity: invoicedQuantity,
          po_unit_price: poUnitPrice,
          invoiced_unit_price: invoicedUnitPrice,
          quantity_variance: quantityVariance,
          price_variance: priceVariance,
          amount_variance: amountVariance,
        });
      }
    }

    const overallMatchStatus =
      exceptions.length > 0 ? MatchStatus.EXCEPTION : MatchStatus.MATCHED;

    invoice.status = overallMatchStatus === 'matched'
      ? InvoiceStatus.MATCHED
      : InvoiceStatus.EXCEPTION;
    invoice.match_result = {
      match_status: overallMatchStatus,
      matched_at: new Date(),
      exceptions,
      tolerance,
    } as any;
    invoice.matched_amount = matchedAmount;
    invoice.exception_amount = exceptionAmount;

    const savedInvoice = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'p2p.invoice.matched',
      resource_type: 'supplier_invoice',
      resource_id: savedInvoice.id,
      metadata: {
        match_status: overallMatchStatus,
        match_count: matches.length,
        exception_count: exceptions.length,
        matched_amount: matchedAmount,
        exception_amount: exceptionAmount,
      },
    });

    await this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: `/private/p2p/invoices/${invoice.id}/match`,
      action: 'invoice_matched',
      resource_type: 'supplier_invoice',
      resource_id: invoice.id,
    });

    if (exceptions.length > 0) {
      await this.notificationService.sendNotification({
        organization_id: organizationId,
        type: 'p2p.match.exception',
        channel: 'in_app',
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.invoice_number,
          exception_count: exceptions.length,
        },
      });
    }

    return { invoice: savedInvoice, matches };
  }

  async resolveException(
    organizationId: string,
    userId: string,
    input: ResolveExceptionInput,
  ): Promise<P2PMatch> {
    const match = await this.matchRepo.findOne({
      where: { id: input.matchId, organization_id: organizationId },
    });
    if (!match) {
      throw new NotFoundException('Match record not found');
    }

    match.match_status = input.matchStatus;
    match.resolved_by = userId;
    match.resolved_at = new Date();
    match.resolution_notes = input.resolutionNotes || null;

    const saved = await this.matchRepo.save(match);

    const invoice = await this.invoiceRepo.findOneByOrFail({ id: match.invoice_id });
    const allMatches = await this.matchRepo.find({
      where: { invoice_id: invoice.id },
    });
    const hasException = allMatches.some((m) => m.match_status === 'exception');

    if (hasException) {
      invoice.status = InvoiceStatus.EXCEPTION;
    } else {
      invoice.status = InvoiceStatus.MATCHED;
      invoice.matched_amount = allMatches.reduce(
        (sum, m) => sum + m.invoiced_amount,
        0,
      );
      invoice.exception_amount = 0;
    }
    await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'p2p.match.resolved',
      resource_type: 'p2p_match',
      resource_id: match.id,
      metadata: {
        match_status: input.matchStatus,
        invoice_id: invoice.id,
        resolutionNotes: input.resolutionNotes,
      },
    });

    return saved;
  }

  async approveForPayment(
    organizationId: string,
    userId: string,
    input: ApprovePaymentInput,
  ): Promise<{ invoice: SupplierInvoice; payment: P2PPayment }> {
    const invoice = await this.getInvoiceById(organizationId, input.invoiceId);
    if (invoice.status !== InvoiceStatus.MATCHED) {
      throw new ConflictException('Only matched invoices can be approved for payment');
    }

    const amount = input.amount > 0 ? input.amount : invoice.matched_amount;

    invoice.status = InvoiceStatus.APPROVED_FOR_PAYMENT;
    invoice.approved_by = userId;
    invoice.approved_at = new Date();
    const savedInvoice = await this.invoiceRepo.save(invoice);

    const payment = this.paymentRepo.create({
      organization_id: organizationId,
      invoice_id: invoice.id,
      amount,
      currency: input.currency || invoice.currency,
      status: 'pending',
      paymentReference: input.paymentReference || null,
      paymentDate: null,
      paymentMethod: null,
      notes: input.notes || null,
    });
    const savedPayment = await this.paymentRepo.save(payment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'p2p.invoice.approved_for_payment',
      resource_type: 'supplier_invoice',
      resource_id: savedInvoice.id,
      metadata: {
        invoice_number: savedInvoice.invoice_number,
        amount,
        payment_id: savedPayment.id,
      },
    });

    await this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: '/private/p2p/payments',
      action: 'payment_approved',
      resource_type: 'p2p_payment',
      resource_id: savedPayment.id,
    });

    return { invoice: savedInvoice, payment: savedPayment };
  }

  async getMatches(
    organizationId: string,
    options: {
      invoiceId?: string;
      matchStatus?: MatchStatus | 'all';
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: P2PMatch[]; total: number }> {
    const {
      invoiceId,
      matchStatus = 'all',
      page = 1,
      limit = 20,
    } = options;
    const qb = this.matchRepo.createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId });

    if (invoiceId) {
      qb.andWhere('m.invoice_id = :invoiceId', { invoiceId });
    }
    if (matchStatus !== 'all') {
      qb.andWhere('m.match_status = :matchStatus', { matchStatus });
    }

    qb.orderBy('m.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getPayments(
    organizationId: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: P2PPayment[]; total: number }> {
    const qb = this.paymentRepo.createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId })
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getToleranceRules(
    organizationId: string,
    qtyOverride?: number,
    priceOverride?: number,
    amountOverride?: number,
  ) {
    let rule = await this.toleranceRepo.findOne({
      where: { organization_id: organizationId, enabled: true },
    });
    if (!rule) {
      rule = await this.toleranceRepo.findOne({
        where: { is_default: true, enabled: true },
      });
    }
    if (!rule) {
      return {
        quantity_tolerance_pct: qtyOverride ?? 2,
        price_tolerance_pct: priceOverride ?? 2,
        amount_tolerance: amountOverride ?? 0,
      };
    }

    return {
      quantity_tolerance_pct: qtyOverride ?? rule.quantity_tolerance_pct,
      price_tolerance_pct: priceOverride ?? rule.price_tolerance_pct,
      amount_tolerance: amountOverride ?? rule.amount_tolerance,
    };
  }

  async setToleranceRule(
    organizationId: string,
    userId: string,
    data: {
      organizationId?: string;
      isDefault?: boolean;
      quantityTolerancePct?: number;
      priceTolerancePct?: number;
      amountTolerance?: number;
      enabled?: boolean;
    },
  ): Promise<P2PMatchToleranceRule> {
    const targetOrg = data.organizationId || organizationId;

    if (data.isDefault) {
      await this.toleranceRepo.update(
        { is_default: true },
        { is_default: false },
      );
    }

    const rule = this.toleranceRepo.create({
      organization_id: targetOrg,
      is_default: data.isDefault ?? false,
      quantity_tolerance_pct: data.quantityTolerancePct ?? 2,
      price_tolerance_pct: data.priceTolerancePct ?? 2,
      amount_tolerance: data.amountTolerance ?? 0,
      enabled: data.enabled ?? true,
    });
    const saved = await this.toleranceRepo.save(rule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'p2p.tolerance.rule_set',
      resource_type: 'p2p_match_tolerance_rule',
      resource_id: saved.id,
      metadata: {
        organization_id: targetOrg,
        is_default: saved.is_default,
        quantity_tolerance_pct: saved.quantity_tolerance_pct,
        price_tolerance_pct: saved.price_tolerance_pct,
        amount_tolerance: saved.amount_tolerance,
      },
    });

    return saved;
  }

  async getDashboardStats(organizationId: string) {
    const [invoices, invTotal] = await this.invoiceRepo.findAndCount({
      where: { organization_id: organizationId },
    });
    const byStatus = invoices.reduce(
      (acc, inv) => {
        acc[inv.status] = (acc[inv.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    const matchedTotal = invoices
      .filter((i) => i.status === InvoiceStatus.MATCHED)
      .reduce((sum, i) => sum + Number(i.matched_amount || 0), 0);
    const exceptionTotal = invoices
      .filter((i) => i.status === InvoiceStatus.EXCEPTION)
      .reduce((sum, i) => sum + Number(i.exception_amount || 0), 0);

    const [matches] = await this.matchRepo.findAndCount({
      where: { organization_id: organizationId },
    });
    const matchExceptions = matches.filter(
      (m) => m.match_status === 'exception',
    ).length;

    const [payments] = await this.paymentRepo.findAndCount({
      where: { organization_id: organizationId },
    });
    const paidTotal = payments
      .filter((p) => p.status === 'completed')
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      total_invoices: invTotal,
      by_status: byStatus,
      matched_amount: matchedTotal,
      exception_amount: exceptionTotal,
      total_matches: matches.length,
      match_exceptions: matchExceptions,
      total_payments: payments.length,
      paid_amount: paidTotal,
    };
  }
}
