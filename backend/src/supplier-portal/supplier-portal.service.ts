import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

import {
  SupplierPortalUser,
  SupplierPortalUserRole,
  SupplierPortalUserStatus,
  SupplierRFQ,
  RFQStatus,
  SupplierQuote,
  QuoteStatus,
  SupplierOrderAcknowledgment,
  OrderAcknowledgmentStatus,
  SupplierShipment,
  ShipmentStatus,
  SupplierInvoice,
  InvoiceStatus,
  SupplierPayment,
  PaymentStatus,
  SupplierDocument,
  DocumentType,
  SupplierPerformanceReview,
  SupplierPortalNotification,
  NotificationType,
  SupplierPortalAnalytics,
  SupplierPortalSettings,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';

@Injectable()
export class SupplierPortalService {
  private readonly logger = new Logger(SupplierPortalService.name);

  constructor(
    @InjectRepository(SupplierPortalUser)
    private readonly portalUserRepo: Repository<SupplierPortalUser>,
    @InjectRepository(SupplierRFQ)
    private readonly rfqRepo: Repository<SupplierRFQ>,
    @InjectRepository(SupplierQuote)
    private readonly quoteRepo: Repository<SupplierQuote>,
    @InjectRepository(SupplierOrderAcknowledgment)
    private readonly ackRepo: Repository<SupplierOrderAcknowledgment>,
    @InjectRepository(SupplierShipment)
    private readonly shipmentRepo: Repository<SupplierShipment>,
    @InjectRepository(SupplierInvoice)
    private readonly invoiceRepo: Repository<SupplierInvoice>,
    @InjectRepository(SupplierPayment)
    private readonly paymentRepo: Repository<SupplierPayment>,
    @InjectRepository(SupplierDocument)
    private readonly documentRepo: Repository<SupplierDocument>,
    @InjectRepository(SupplierPerformanceReview)
    private readonly reviewRepo: Repository<SupplierPerformanceReview>,
    @InjectRepository(SupplierPortalNotification)
    private readonly notificationRepo: Repository<SupplierPortalNotification>,
    @InjectRepository(SupplierPortalAnalytics)
    private readonly analyticsRepo: Repository<SupplierPortalAnalytics>,
    @InjectRepository(SupplierPortalSettings)
    private readonly settingsRepo: Repository<SupplierPortalSettings>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(TaxInvoice)
    private readonly invoiceEntityRepo: Repository<TaxInvoice>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== PORTAL USER MANAGEMENT ====================

  async invitePortalUser(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      title?: string;
      department?: string;
      role: SupplierPortalUserRole;
      permissions?: SupplierPortalUser['permissions'];
    },
  ): Promise<SupplierPortalUser> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.portalUserRepo.findOne({
      where: { organization_id: organizationId, email: data.email },
    });
    if (existing) throw new BadRequestException('User with this email already exists');

    const portalUser = this.portalUserRepo.create({
      organization_id: organizationId,
      supplier_profile_id: data.supplierProfileId,
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      phone: data.phone,
      title: data.title,
      department: data.department,
      role: data.role,
      permissions: data.permissions || this.getDefaultPermissions(data.role),
      status: SupplierPortalUserStatus.INVITED,
      invited_at: new Date(),
      invited_by_id: userId,
      created_by_id: userId,
    });

    const saved = await this.portalUserRepo.save(portalUser);

    // Send invitation email
    await this.sendInvitationEmail(saved);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_portal_user_invited',
      resource_type: 'supplier_portal_user',
      resource_id: saved.id,
      metadata: { email: data.email, role: data.role },
    });

    return saved;
  }

  async getPortalUsers(
    organizationId: string,
    filters?: { supplierProfileId?: string; status?: SupplierPortalUserStatus; role?: SupplierPortalUserRole },
  ): Promise<SupplierPortalUser[]> {
    const qb = this.portalUserRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.supplierProfile', 'sp')
      .leftJoinAndSelect('u.invitedBy', 'inviter')
      .where('u.organization_id = :orgId', { orgId: organizationId });

    if (filters?.supplierProfileId) qb.andWhere('u.supplier_profile_id = :supplierProfileId', { supplierProfileId: filters.supplierProfileId });
    if (filters?.status) qb.andWhere('u.status = :status', { status: filters.status });
    if (filters?.role) qb.andWhere('u.role = :role', { role: filters.role });

    return qb.orderBy('u.created_at', 'DESC').getMany();
  }

  async activatePortalUser(organizationId: string, userId: string, portalUserId: string): Promise<SupplierPortalUser> {
    const portalUser = await this.portalUserRepo.findOne({
      where: { id: portalUserId, organization_id: organizationId },
    });
    if (!portalUser) throw new NotFoundException('Portal user not found');

    portalUser.status = SupplierPortalUserStatus.ACTIVE;
    portalUser.activated_at = new Date();
    await this.portalUserRepo.save(portalUser);

    return portalUser;
  }

  private getDefaultPermissions(role: SupplierPortalUserRole): SupplierPortalUser['permissions'] {
    const base = {
      rfq: { view: true, respond: false, manage: false },
      quotes: { view: true, create: false, submit: false, manage: false },
      orders: { view: true, acknowledge: false, manage: false },
      shipments: { view: true, create: false, update: false, manage: false },
      invoices: { view: true, create: false, submit: false, manage: false },
      payments: { view: true, manage: false },
      documents: { view: true, upload: false, manage: false },
      analytics: { view: false, export: false },
      users: { view: false, invite: false, manage: false },
      settings: { view: false, manage: false },
    };

    switch (role) {
      case SupplierPortalUserRole.ADMIN:
        return Object.keys(base).reduce((acc, key) => {
          acc[key] = Object.keys(base[key]).reduce((a, k) => ({ ...a, [k]: true }), {});
          return acc;
        }, {} as SupplierPortalUser['permissions']);
      case SupplierPortalUserRole.SALES_MANAGER:
        return { ...base, quotes: { ...base.quotes, create: true, submit: true, manage: true }, rfq: { ...base.rfq, respond: true } };
      case SupplierPortalUserRole.ACCOUNT_MANAGER:
        return { ...base, orders: { ...base.orders, acknowledge: true }, shipments: { ...base.shipments, create: true, update: true }, invoices: { ...base.invoices, create: true, submit: true } };
      case SupplierPortalUserRole.OPERATIONS:
        return { ...base, shipments: { ...base.shipments, create: true, update: true, manage: true }, orders: { ...base.orders, acknowledge: true } };
      case SupplierPortalUserRole.FINANCE:
        return { ...base, invoices: { ...base.invoices, create: true, submit: true, manage: true }, payments: { ...base.payments, manage: true }, documents: { ...base.documents, upload: true } };
      default:
        return base;
    }
  }

  private async sendInvitationEmail(portalUser: SupplierPortalUser): Promise<void> {
    // Implementation would send email with activation link
    this.logger.log(`Sending invitation to ${portalUser.email}`);
  }

  // ==================== RFQ MANAGEMENT ====================

  async createRFQ(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      title: string;
      description?: string;
      lineItems: SupplierRFQ['line_items'];
      evaluationCriteria?: SupplierRFQ['evaluation_criteria'];
      commercialTerms?: SupplierRFQ['commercial_terms'];
      responseDeadline: Date;
      attachments?: SupplierRFQ['attachments'];
    },
  ): Promise<SupplierRFQ> {
    await this.validateOrgAccess(userId, organizationId);

    const rfqNumber = await this.generateRFQNumber(organizationId);

    const rfq = this.rfqRepo.create({
      organization_id: organizationId,
      rfq_number: rfqNumber,
      title: data.title,
      description: data.description,
      supplier_profile_id: data.supplierProfileId,
      line_items: data.lineItems,
      evaluation_criteria: data.evaluationCriteria,
      commercial_terms: data.commercialTerms,
      response_deadline: data.responseDeadline,
      attachments: data.attachments,
      status: RFQStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.rfqRepo.save(rfq);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_rfq_created',
      resource_type: 'supplier_rfq',
      resource_id: saved.id,
      metadata: { rfq_number: rfqNumber, supplier_id: data.supplierProfileId },
    });

    return saved;
  }

  async publishRFQ(organizationId: string, rfqId: string, userId: string): Promise<SupplierRFQ> {
    const rfq = await this.rfqRepo.findOne({ where: { id: rfqId, organization_id: organizationId } });
    if (!rfq) throw new NotFoundException('RFQ not found');

    rfq.status = RFQStatus.PUBLISHED;
    rfq.published_at = new Date();
    await this.rfqRepo.save(rfq);

    // Notify supplier portal users
    await this.notifySupplierUsers(rfq.supplier_profile_id, {
      type: NotificationType.RFQ_RECEIVED,
      title: `New RFQ: ${rfq.title}`,
      message: `RFQ ${rfq.rfq_number} has been published for your response.`,
      data: { rfq_id: rfq.id },
    });

    return rfq;
  }

  async getRFQs(
    organizationId: string,
    filters?: { supplierProfileId?: string; status?: RFQStatus; fromDate?: Date; toDate?: Date },
  ): Promise<SupplierRFQ[]> {
    const qb = this.rfqRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.supplierProfile', 'sp')
      .leftJoinAndSelect('r.createdBy', 'creator')
      .where('r.organization_id = :orgId', { orgId: organizationId });

    if (filters?.supplierProfileId) qb.andWhere('r.supplier_profile_id = :supplierProfileId', { supplierProfileId: filters.supplierProfileId });
    if (filters?.status) qb.andWhere('r.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('r.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('r.created_at <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('r.created_at', 'DESC').getMany();
  }

  private async generateRFQNumber(organizationId: string): Promise<string> {
    const count = await this.rfqRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `RFQ-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== QUOTE MANAGEMENT ====================

  async createQuote(
    organizationId: string,
    userId: string,
    data: {
      rfqId: string;
      supplierProfileId: string;
      lineItems: SupplierQuote['line_items'];
      totals: SupplierQuote['totals'];
      commercialTerms: SupplierQuote['commercial_terms'];
      technicalCompliance?: SupplierQuote['technical_compliance'];
      validUntil: Date;
      attachments?: SupplierQuote['attachments'];
    },
  ): Promise<SupplierQuote> {
    await this.validateOrgAccess(userId, organizationId);

    const rfq = await this.rfqRepo.findOne({ where: { id: data.rfqId, organization_id: organizationId } });
    if (!rfq) throw new NotFoundException('RFQ not found');

    const quoteNumber = await this.generateQuoteNumber(organizationId);

    const quote = this.quoteRepo.create({
      organization_id: organizationId,
      quote_number: quoteNumber,
      rfq_id: data.rfqId,
      supplier_profile_id: data.supplierProfileId,
      line_items: data.lineItems,
      totals: data.totals,
      commercial_terms: data.commercialTerms,
      technical_compliance: data.technicalCompliance,
      valid_until: data.validUntil,
      attachments: data.attachments,
      status: QuoteStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.quoteRepo.save(quote);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_quote_created',
      resource_type: 'supplier_quote',
      resource_id: saved.id,
      metadata: { rfq_id: data.rfqId, quote_number: quoteNumber },
    });

    return saved;
  }

  async submitQuote(organizationId: string, quoteId: string, userId: string): Promise<SupplierQuote> {
    const quote = await this.quoteRepo.findOne({ where: { id: quoteId, organization_id: organizationId } });
    if (!quote) throw new NotFoundException('Quote not found');

    quote.status = QuoteStatus.SUBMITTED;
    quote.submitted_at = new Date();
    await this.quoteRepo.save(quote);

    // Notify buyer
    await this.notifyBuyer(quote.rfq_id, {
      type: NotificationType.QUOTE_REQUESTED,
      title: 'New Quote Submitted',
      message: `Quote ${quote.quote_number} has been submitted for RFQ.`,
      data: { quote_id: quote.id, rfq_id: quote.rfq_id },
    });

    return quote;
  }

  async getQuotes(
    organizationId: string,
    filters?: { rfqId?: string; supplierProfileId?: string; status?: QuoteStatus },
  ): Promise<SupplierQuote[]> {
    const qb = this.quoteRepo
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.rfq', 'r')
      .leftJoinAndSelect('q.supplierProfile', 'sp')
      .leftJoinAndSelect('q.createdBy', 'creator')
      .where('q.organization_id = :orgId', { orgId: organizationId });

    if (filters?.rfqId) qb.andWhere('q.rfq_id = :rfqId', { rfqId: filters.rfqId });
    if (filters?.supplierProfileId) qb.andWhere('q.supplier_profile_id = :supplierProfileId', { supplierProfileId: filters.supplierProfileId });
    if (filters?.status) qb.andWhere('q.status = :status', { status: filters.status });

    return qb.orderBy('q.created_at', 'DESC').getMany();
  }

  private async generateQuoteNumber(organizationId: string): Promise<string> {
    const count = await this.quoteRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `QTE-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== ORDER ACKNOWLEDGMENT ====================

  async createOrderAcknowledgment(
    organizationId: string,
    userId: string,
    data: {
      purchaseOrderId: string;
      supplierProfileId: string;
      lineItems: SupplierOrderAcknowledgment['line_items'];
      headerChanges?: SupplierOrderAcknowledgment['header_changes'];
    },
  ): Promise<SupplierOrderAcknowledgment> {
    await this.validateOrgAccess(userId, organizationId);

    const po = await this.poRepo.findOne({ where: { id: data.purchaseOrderId, organization_id: organizationId } });
    if (!po) throw new NotFoundException('Purchase order not found');

    const ack = this.ackRepo.create({
      organization_id: organizationId,
      purchase_order_id: data.purchaseOrderId,
      supplier_profile_id: data.supplierProfileId,
      line_items: data.lineItems,
      header_changes: data.headerChanges,
      status: OrderAcknowledgmentStatus.PENDING,
    });

    const saved = await this.ackRepo.save(ack);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_order_ack_created',
      resource_type: 'supplier_order_acknowledgment',
      resource_id: saved.id,
      metadata: { po_id: data.purchaseOrderId },
    });

    return saved;
  }

  async acknowledgeOrder(
    organizationId: string,
    ackId: string,
    userId: string,
    status: OrderAcknowledgmentStatus.ACKNOWLEDGED | OrderAcknowledgmentStatus.REJECTED | OrderAcknowledgmentStatus.PARTIAL,
    rejectionReason?: string,
  ): Promise<SupplierOrderAcknowledgment> {
    const ack = await this.ackRepo.findOne({ where: { id: ackId, organization_id: organizationId } });
    if (!ack) throw new NotFoundException('Order acknowledgment not found');

    ack.status = status;
    ack.acknowledged_at = new Date();
    ack.acknowledged_by_id = userId;
    if (rejectionReason) ack.rejection_reason = rejectionReason;

    await this.ackRepo.save(ack);

    return ack;
  }

  // ==================== SHIPMENT MANAGEMENT ====================

  async createShipment(
    organizationId: string,
    userId: string,
    data: {
      purchaseOrderId: string;
      supplierProfileId: string;
      acknowledgmentId?: string;
      lineItems: SupplierShipment['line_items'];
      packaging?: SupplierShipment['packaging'];
      shipDate: Date;
      estimatedDeliveryDate: Date;
      carrier?: SupplierShipment['carrier'];
      origin?: SupplierShipment['origin'];
      destination?: SupplierShipment['destination'];
      documents?: SupplierShipment['documents'];
    },
  ): Promise<SupplierShipment> {
    await this.validateOrgAccess(userId, organizationId);

    const shipmentNumber = await this.generateShipmentNumber(organizationId);

    const shipment = this.shipmentRepo.create({
      organization_id: organizationId,
      shipment_number: shipmentNumber,
      purchase_order_id: data.purchaseOrderId,
      supplier_profile_id: data.supplierProfileId,
      acknowledgment_id: data.acknowledgmentId,
      line_items: data.lineItems,
      packaging: data.packaging,
      ship_date: data.shipDate,
      estimated_delivery_date: data.estimatedDeliveryDate,
      carrier: data.carrier,
      origin: data.origin,
      destination: data.destination,
      documents: data.documents,
      status: ShipmentStatus.PLANNED,
      created_by_id: userId,
    });

    const saved = await this.shipmentRepo.save(shipment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_shipment_created',
      resource_type: 'supplier_shipment',
      resource_id: saved.id,
      metadata: { shipment_number: shipmentNumber, po_id: data.purchaseOrderId },
    });

    return saved;
  }

  async updateShipmentStatus(
    organizationId: string,
    shipmentId: string,
    userId: string,
    status: ShipmentStatus,
    trackingData?: { trackingNumber?: string; trackingEvents?: SupplierShipment['tracking_events'] },
  ): Promise<SupplierShipment> {
    const shipment = await this.shipmentRepo.findOne({ where: { id: shipmentId, organization_id: organizationId } });
    if (!shipment) throw new NotFoundException('Shipment not found');

    shipment.status = status;
    if (trackingData?.trackingNumber && shipment.carrier) {
      shipment.carrier.tracking_number = trackingData.trackingNumber;
    }
    if (trackingData?.trackingEvents) {
      shipment.tracking_events = trackingData.trackingEvents;
    }
    if (status === ShipmentStatus.DELIVERED) {
      shipment.actual_delivery_date = new Date();
    }

    await this.shipmentRepo.save(shipment);

    // Notify buyer
    await this.notifyBuyer(shipment.purchase_order_id, {
      type: NotificationType.SHIPMENT_UPDATE,
      title: `Shipment ${shipment.shipment_number} Status Update`,
      message: `Shipment status changed to ${status}.`,
      data: { shipment_id: shipment.id, status },
    });

    return shipment;
  }

  private async generateShipmentNumber(organizationId: string): Promise<string> {
    const count = await this.shipmentRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `SHP-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== INVOICE MANAGEMENT ====================

  async createInvoice(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      purchaseOrderId?: string;
      shipmentId?: string;
      invoiceDate: Date;
      dueDate: Date;
      currency: string;
      lineItems: SupplierInvoice['line_items'];
      totals: SupplierInvoice['totals'];
      taxDetails?: SupplierInvoice['tax_details'];
      paymentTerms?: SupplierInvoice['payment_terms'];
      attachments?: SupplierInvoice['attachments'];
    },
  ): Promise<SupplierInvoice> {
    await this.validateOrgAccess(userId, organizationId);

    const invoiceNumber = await this.generateInvoiceNumber(organizationId);

    const invoice = this.invoiceRepo.create({
      organization_id: organizationId,
      invoice_number: invoiceNumber,
      supplier_profile_id: data.supplierProfileId,
      purchase_order_id: data.purchaseOrderId,
      shipment_id: data.shipmentId,
      invoice_date: data.invoiceDate,
      due_date: data.dueDate,
      currency: data.currency,
      line_items: data.lineItems,
      totals: data.totals,
      tax_details: data.taxDetails,
      payment_terms: data.paymentTerms,
      attachments: data.attachments,
      status: InvoiceStatus.DRAFT,
      created_by_id: userId,
    });

    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_invoice_created',
      resource_type: 'supplier_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: invoiceNumber, supplier_id: data.supplierProfileId },
    });

    return saved;
  }

  async submitInvoice(organizationId: string, invoiceId: string, userId: string): Promise<SupplierInvoice> {
    const invoice = await this.invoiceRepo.findOne({ where: { id: invoiceId, organization_id: organizationId } });
    if (!invoice) throw new NotFoundException('Invoice not found');

    invoice.status = InvoiceStatus.SUBMITTED;
    invoice.submitted_at = new Date();
    await this.invoiceRepo.save(invoice);

    // Perform 3-way match if PO and shipment exist
    if (invoice.purchase_order_id && invoice.shipment_id) {
      await this.performThreeWayMatch(invoice);
    }

    return invoice;
  }

  private async performThreeWayMatch(invoice: SupplierInvoice): Promise<void> {
    // Implementation would match PO, receipt, and invoice
    // For now, set default matching results
    invoice.matching_results = {
      po_match: 'full',
      receipt_match: 'full',
      price_variance: 0,
      quantity_variance: 0,
      exceptions: [],
    };
    await this.invoiceRepo.save(invoice);
  }

  async getInvoices(
    organizationId: string,
    filters?: { supplierProfileId?: string; status?: InvoiceStatus; fromDate?: Date; toDate?: Date; overdue?: boolean },
  ): Promise<SupplierInvoice[]> {
    const qb = this.invoiceRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.supplierProfile', 'sp')
      .leftJoinAndSelect('i.purchaseOrder', 'po')
      .leftJoinAndSelect('i.shipment', 's')
      .where('i.organization_id = :orgId', { orgId: organizationId });

    if (filters?.supplierProfileId) qb.andWhere('i.supplier_profile_id = :supplierProfileId', { supplierProfileId: filters.supplierProfileId });
    if (filters?.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('i.invoice_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('i.invoice_date <= :toDate', { toDate: filters.toDate });
    if (filters?.overdue) {
      qb.andWhere('i.due_date < :now', { now: new Date() });
      qb.andWhere('i.status NOT IN (:...statuses)', { statuses: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED] });
    }

    return qb.orderBy('i.invoice_date', 'DESC').getMany();
  }

  private async generateInvoiceNumber(organizationId: string): Promise<string> {
    const count = await this.invoiceRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `INV-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== PAYMENT MANAGEMENT ====================

  async createPayment(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      invoiceAllocations: SupplierPayment['invoice_allocations'];
      totalAmount: number;
      currency: string;
      paymentDate: Date;
      paymentMethod: SupplierPayment['payment_method'];
      fees?: SupplierPayment['fees'];
    },
  ): Promise<SupplierPayment> {
    await this.validateOrgAccess(userId, organizationId);

    const paymentNumber = await this.generatePaymentNumber(organizationId);

    const payment = this.paymentRepo.create({
      organization_id: organizationId,
      payment_number: paymentNumber,
      supplier_profile_id: data.supplierProfileId,
      invoice_allocations: data.invoiceAllocations,
      total_amount: data.totalAmount,
      currency: data.currency,
      payment_date: data.paymentDate,
      payment_method: data.paymentMethod,
      fees: data.fees,
      status: PaymentStatus.PENDING,
      created_by_id: userId,
    });

    const saved = await this.paymentRepo.save(payment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_payment_created',
      resource_type: 'supplier_payment',
      resource_id: saved.id,
      metadata: { payment_number: paymentNumber, amount: data.totalAmount },
    });

    return saved;
  }

  async processPayment(organizationId: string, paymentId: string, userId: string): Promise<SupplierPayment> {
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId, organization_id: organizationId } });
    if (!payment) throw new NotFoundException('Payment not found');

    payment.status = PaymentStatus.PROCESSING;
    await this.paymentRepo.save(payment);

    // Simulate payment processing
    await new Promise(resolve => setTimeout(resolve, 2000));

    payment.status = PaymentStatus.COMPLETED;
    payment.processed_at = new Date();
    payment.settled_at = new Date();
    await this.paymentRepo.save(payment);

    // Update invoice statuses
    for (const alloc of payment.invoice_allocations) {
      await this.invoiceRepo.update(alloc.invoice_id, { status: InvoiceStatus.PAID });
    }

    // Notify supplier
    await this.notifySupplierUsers(payment.supplier_profile_id, {
      type: NotificationType.PAYMENT_RECEIVED,
      title: 'Payment Received',
      message: `Payment ${payment.payment_number} of ${payment.total_amount} ${payment.currency} has been processed.`,
      data: { payment_id: payment.id },
    });

    return payment;
  }

  private async generatePaymentNumber(organizationId: string): Promise<string> {
    const count = await this.paymentRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `PMT-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  async uploadDocument(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      name: string;
      documentType: DocumentType;
      description?: string;
      file: SupplierDocument['file'];
      issuedDate?: Date;
      expiryDate?: Date;
      metadata?: Record<string, any>;
      requestedById?: string;
    },
  ): Promise<SupplierDocument> {
    await this.validateOrgAccess(userId, organizationId);

    const document = this.documentRepo.create({
      organization_id: organizationId,
      supplier_profile_id: data.supplierProfileId,
      name: data.name,
      document_type: data.documentType,
      description: data.description,
      file: data.file,
      issued_date: data.issuedDate,
      expiry_date: data.expiryDate,
      metadata: data.metadata,
      requested_by_id: data.requestedById,
      uploaded_by_id: userId,
      status: 'active',
    });

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_document_uploaded',
      resource_type: 'supplier_document',
      resource_id: saved.id,
      metadata: { document_type: data.documentType, supplier_id: data.supplierProfileId },
    });

    return saved;
  }

  async getDocuments(
    organizationId: string,
    filters?: { supplierProfileId?: string; documentType?: DocumentType; status?: string },
  ): Promise<SupplierDocument[]> {
    const qb = this.documentRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.supplierProfile', 'sp')
      .leftJoinAndSelect('d.uploadedBy', 'uploader')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (filters?.supplierProfileId) qb.andWhere('d.supplier_profile_id = :supplierProfileId', { supplierProfileId: filters.supplierProfileId });
    if (filters?.documentType) qb.andWhere('d.document_type = :documentType', { documentType: filters.documentType });
    if (filters?.status) qb.andWhere('d.status = :status', { status: filters.status });

    return qb.orderBy('d.created_at', 'DESC').getMany();
  }

  // ==================== PERFORMANCE REVIEWS ====================

  async createPerformanceReview(
    organizationId: string,
    userId: string,
    data: {
      supplierProfileId: string;
      period: string;
      periodStart: Date;
      periodEnd: Date;
      scores: SupplierPerformanceReview['scores'];
      metrics?: SupplierPerformanceReview['metrics'];
      qualitativeFeedback?: SupplierPerformanceReview['qualitative_feedback'];
      actionItems?: SupplierPerformanceReview['action_items'];
    },
  ): Promise<SupplierPerformanceReview> {
    await this.validateOrgAccess(userId, organizationId);

    const review = this.reviewRepo.create({
      organization_id: organizationId,
      supplier_profile_id: data.supplierProfileId,
      period: data.period,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      scores: data.scores,
      metrics: data.metrics,
      qualitative_feedback: data.qualitativeFeedback,
      action_items: data.actionItems,
      status: 'draft',
    });

    const saved = await this.reviewRepo.save(review);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_performance_review_created',
      resource_type: 'supplier_performance_review',
      resource_id: saved.id,
      metadata: { supplier_id: data.supplierProfileId, period: data.period },
    });

    return saved;
  }

  // ==================== NOTIFICATIONS ====================

  private async notifySupplierUsers(
    supplierProfileId: string,
    notification: { type: NotificationType; title: string; message: string; data?: Record<string, any> },
  ): Promise<void> {
    const users = await this.portalUserRepo.find({
      where: { supplier_profile_id: supplierProfileId, status: SupplierPortalUserStatus.ACTIVE },
    });

    for (const user of users) {
      const notif = this.notificationRepo.create({
        organization_id: user.organization_id,
        supplier_profile_id: supplierProfileId,
        recipient_user_id: user.id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        data: notification.data,
      });
      await this.notificationRepo.save(notif);

      // Send email notification
      await this.notificationsService.sendNotification({
        organization_id: user.organization_id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        resource_type: 'supplier_portal_notification',
        resource_id: notif.id,
        action_data: { recipient_user_id: user.id },
      }).catch(() => {});
    }
  }

  private async notifyBuyer(
    rfqOrPoId: string,
    notification: { type: NotificationType; title: string; message: string; data?: Record<string, any> },
  ): Promise<void> {
    // Implementation would notify buyer organization users
    this.logger.log(`Notifying buyer for ${rfqOrPoId}: ${notification.title}`);
  }

  // ==================== ANALYTICS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    // Aggregate daily analytics for all supplier portals
    this.logger.log('Aggregating daily supplier portal analytics');
  }

  // ==================== SETTINGS ====================

  async getSettings(organizationId: string, supplierProfileId: string): Promise<SupplierPortalSettings> {
    let settings = await this.settingsRepo.findOne({
      where: { organization_id: organizationId, supplier_profile_id: supplierProfileId },
    });

    if (!settings) {
      settings = this.settingsRepo.create({
        organization_id: organizationId,
        supplier_profile_id: supplierProfileId,
      });
      await this.settingsRepo.save(settings);
    }

    return settings;
  }

  async updateSettings(
    organizationId: string,
    userId: string,
    supplierProfileId: string,
    data: Partial<SupplierPortalSettings>,
  ): Promise<SupplierPortalSettings> {
    await this.validateOrgAccess(userId, organizationId);

    let settings = await this.getSettings(organizationId, supplierProfileId);
    Object.assign(settings, data);
    settings.updated_by_id = userId;

    return this.settingsRepo.save(settings);
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}