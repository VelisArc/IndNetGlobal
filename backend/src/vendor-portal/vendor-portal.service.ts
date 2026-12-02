import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalDate,
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { VendorPortalUser, VENDOR_PORTAL_USER_ROLE, VENDOR_PORTAL_USER_STATUS, VendorPortalUserRole, VendorPortalUserStatus } from './entities/vendor-portal-user.entity';
import { VendorPortalInvoice, VENDOR_PORTAL_INVOICE_STATUS, VendorPortalInvoiceStatus } from './entities/vendor-portal-invoice.entity';
import { VendorPortalPoAck, PO_ACK_STATUS, PoAckStatus } from './entities/vendor-portal-po-ack.entity';
import { VendorCatalogUpdateRequest, CATALOG_UPDATE_STATUS, CatalogUpdateStatus } from './entities/vendor-catalog-update.entity';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function validateEmail(email: string): boolean {
  return EMAIL_RE.test(email);
}

@Injectable()
export class VendorPortalService {
  constructor(
    @InjectRepository(VendorPortalUser)
    private readonly userRepo: Repository<VendorPortalUser>,
    @InjectRepository(VendorPortalInvoice)
    private readonly invoiceRepo: Repository<VendorPortalInvoice>,
    @InjectRepository(VendorPortalPoAck)
    private readonly poAckRepo: Repository<VendorPortalPoAck>,
    @InjectRepository(VendorCatalogUpdateRequest)
    private readonly catalogRepo: Repository<VendorCatalogUpdateRequest>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ========================================================================
  // Portal users
  // ========================================================================

  async getSummary(orgId: string) {
    const [users, invoices, poAcks, catalogRequests] = await Promise.all([
      this.userRepo.find({ where: { organization_id: orgId } }),
      this.invoiceRepo.find({ where: { organization_id: orgId } }),
      this.poAckRepo.find({ where: { organization_id: orgId } }),
      this.catalogRepo.find({ where: { organization_id: orgId } }),
    ]);

    return {
      total_portal_users: users.length,
      active_portal_users: users.filter((u) => u.status === 'active').length,
      invited_portal_users: users.filter((u) => u.status === 'invited').length,
      total_invoices: invoices.length,
      submitted_invoices: invoices.filter((i) => i.status === 'submitted').length,
      approved_invoices: invoices.filter((i) => i.status === 'approved').length,
      paid_invoices: invoices.filter((i) => i.status === 'paid').length,
      pending_po_acks: poAcks.filter((a) => a.status === 'pending').length,
      acknowledged_po_acks: poAcks.filter((a) => a.status === 'acknowledged').length,
      total_catalog_requests: catalogRequests.length,
      pending_catalog_requests: catalogRequests.filter(
        (c) => c.status === 'submitted',
      ).length,
    };
  }

  async listUsers(orgId: string) {
    return this.userRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async inviteUser(
    actor: any,
    body: {
      email: string;
      full_name: string;
      role?: VendorPortalUserRole;
      supplier_id?: string;
    },
  ): Promise<VendorPortalUser> {
    const orgId = actor.organization_id;
    requireFields(body, ['email', 'full_name']);

    const email = String(body.email).trim().toLowerCase();
    if (!validateEmail(email)) {
      throw new BadRequestException('Invalid email address');
    }
    const fullName = requireString(body.full_name, 'full_name', {
      min: 2,
      max: 120,
    })!;

    const role: VendorPortalUserRole =
      body.role && VENDOR_PORTAL_USER_ROLE.includes(body.role)
        ? body.role
        : 'vendor_user';

    const existing = await this.userRepo.findOne({
      where: { organization_id: orgId, email },
    });
    if (existing) {
      throw new ConflictException(`User ${email} already invited`);
    }

    const invitationToken = crypto.randomBytes(24).toString('hex');
    const invitationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const saved = await this.userRepo.save(
      this.userRepo.create({
        organization_id: orgId,
        supplier_id: body.supplier_id || null,
        email,
        full_name: fullName,
        role,
        status: 'invited',
        invitation_token: invitationToken,
        invitation_expires_at: invitationExpiresAt,
        login_count: 0,
        permissions: [],
        created_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.user_invite',
      resource_type: 'vendor_portal_user',
      resource_id: saved.id,
      metadata: { email: saved.email, role: saved.role },
    });

    await this.webhooks?.dispatchEvent(orgId, 'vendor_portal.user_invited', {
      user_id: saved.id,
      email: saved.email,
      role: saved.role,
      invitation_token: invitationToken,
    });

    return saved;
  }

  async activateUser(actor: any, userId: string) {
    const orgId = actor.organization_id;
    const user = await this.userRepo.findOne({
      where: { id: userId, organization_id: orgId },
    });
    if (!user) throw new NotFoundException('Portal user not found');
    if (user.status !== 'invited') {
      throw new ConflictException(`User is in status ${user.status}`);
    }

    user.status = 'active';
    user.invitation_token = '';
    user.invitation_expires_at = null;
    const saved = await this.userRepo.save(user);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.user_activate',
      resource_type: 'vendor_portal_user',
      resource_id: saved.id,
      metadata: { email: saved.email },
    });

    return saved;
  }

  async deactivateUser(actor: any, userId: string) {
    const orgId = actor.organization_id;
    const user = await this.userRepo.findOne({
      where: { id: userId, organization_id: orgId },
    });
    if (!user) throw new NotFoundException('Portal user not found');
    if (user.status === 'deactivated') {
      throw new ConflictException('User is already deactivated');
    }

    user.status = 'deactivated';
    user.deactivated_at = new Date();
    const saved = await this.userRepo.save(user);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.user_deactivate',
      resource_type: 'vendor_portal_user',
      resource_id: saved.id,
      metadata: { email: saved.email },
    });

    return saved;
  }

  // ========================================================================
  // Vendor invoices
  // ========================================================================

  async listInvoices(orgId: string) {
    return this.invoiceRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async submitInvoice(
    actor: any,
    body: {
      supplier_id: string;
      invoice_number: string;
      invoice_date?: string;
      due_date?: string;
      currency?: string;
      po_number?: string;
      po_id?: string;
      line_items: Array<{
        description: string;
        quantity: number;
        unit_price: number;
        gst_rate?: number;
      }>;
      invoice_file_url?: string;
    },
  ): Promise<VendorPortalInvoice> {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_id', 'invoice_number', 'line_items']);

    requireUuid(body.supplier_id, 'supplier_id');
    const supplierId = String(body.supplier_id);

    const invoiceNumber = requireString(body.invoice_number, 'invoice_number', {
      min: 2,
      max: 60,
    })!;

    const existing = await this.invoiceRepo.findOne({
      where: { organization_id: orgId, invoice_number: invoiceNumber },
    });
    if (existing) {
      throw new ConflictException(`Invoice ${invoiceNumber} already exists`);
    }

    const invoiceDate = (optionalDate(body.invoice_date, 'invoice_date') || new Date())
      .toISOString()
      .slice(0, 10);
    const dueDate = optionalDate(body.due_date, 'due_date')
      ? optionalDate(body.due_date, 'due_date')!.toISOString().slice(0, 10)
      : null;

    if (!Array.isArray(body.line_items) || body.line_items.length === 0) {
      throw new BadRequestException('At least one line item is required');
    }

    const lineItems = body.line_items.slice(0, 500).map((line, i) => {
      const description = requireString(
        line?.description,
        `line_items[${i}].description`,
        { min: 1, max: 300 },
      )!;
      const quantity = requireNumber(line?.quantity, `line_items[${i}].quantity`, {
        min: 0.001,
        required: true,
      })!;
      const unitPrice = requireNumber(
        line?.unit_price,
        `line_items[${i}].unit_price`,
        { min: 0, required: true },
      )!;
      const gstRate = requireNumber(line?.gst_rate ?? 0, `line_items[${i}].gst_rate`, {
        min: 0,
        max: 100,
      })!;
      const totalAmount = round2(quantity * unitPrice);
      return {
        description,
        quantity,
        unit_price: round2(unitPrice),
        total_amount: round2(totalAmount + (totalAmount * gstRate) / 100),
        gst_rate: round2(gstRate),
      };
    });

    const subtotal = round2(
      lineItems.reduce((s, li) => s + Number(li.unit_price) * Number(li.quantity), 0),
    );
    const taxAmount = round2(
      lineItems.reduce(
        (s, li) => s + Number(li.total_amount) - Number(li.unit_price) * Number(li.quantity),
        0,
      ),
    );
    const grandTotal = round2(subtotal + taxAmount);

    const saved = await this.invoiceRepo.save(
      this.invoiceRepo.create({
        organization_id: orgId,
        supplier_id: supplierId,
        invoice_number: invoiceNumber,
        status: 'submitted',
        invoice_date: invoiceDate,
        due_date: dueDate,
        currency: String(body.currency || 'INR').trim().toUpperCase().slice(0, 10),
        subtotal,
        tax_amount: taxAmount,
        grand_total: grandTotal,
        po_number: String(body.po_number || '').trim().slice(0, 60),
        po_id: body.po_id || '',
        line_items: lineItems,
        invoice_file_url: String(body.invoice_file_url || '').trim().slice(0, 500),
        version: 1,
        submitted_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.invoice_submit',
      resource_type: 'vendor_portal_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, grand_total: grandTotal },
    });

    await this.webhooks?.dispatchEvent(orgId, 'vendor_portal.invoice_submitted', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      supplier_id: supplierId,
      grand_total: grandTotal,
    });

    return saved;
  }

  async approveInvoice(actor: any, invoiceId: string) {
    const orgId = actor.organization_id;
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status !== 'submitted' && invoice.status !== 'under_review') {
      throw new ConflictException(`Cannot approve invoice in status ${invoice.status}`);
    }

    invoice.status = 'approved';
    invoice.approved_at = new Date();
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.invoice_approve',
      resource_type: 'vendor_portal_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number },
    });

    await this.webhooks?.dispatchEvent(orgId, 'vendor_portal.invoice_approved', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
    });

    return saved;
  }

  async rejectInvoice(
    actor: any,
    invoiceId: string,
    reason: string,
  ) {
    const orgId = actor.organization_id;
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'paid' || invoice.status === 'rejected') {
      throw new ConflictException(`Cannot reject invoice in status ${invoice.status}`);
    }

    invoice.status = 'rejected';
    invoice.rejection_reason = String(reason).trim().slice(0, 500);
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.invoice_reject',
      resource_type: 'vendor_portal_invoice',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, reason },
    });

    return saved;
  }

  // ========================================================================
  // PO acknowledgements
  // ========================================================================

  async listPoAcks(orgId: string) {
    return this.poAckRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async acknowledgePo(
    actor: any,
    body: {
      supplier_id: string;
      po_number: string;
      po_id?: string;
      expected_delivery_date?: string;
      acknowledgement_notes?: string;
      line_items_ack: Array<{
        po_line_id: string;
        sku: string;
        acknowledged_quantity: number;
        confirmed_delivery_date: string;
      }>;
    },
  ): Promise<VendorPortalPoAck> {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_id', 'po_number', 'line_items_ack']);

    requireUuid(body.supplier_id, 'supplier_id');
    const supplierId = String(body.supplier_id);

    const poNumber = requireString(body.po_number, 'po_number', {
      min: 2,
      max: 60,
    })!;

    const existing = await this.poAckRepo.findOne({
      where: { organization_id: orgId, po_number: poNumber },
    });
    if (existing) {
      throw new ConflictException(`PO ${poNumber} already acknowledged`);
    }

    const parsedDeliveryDate = optionalDate(body.expected_delivery_date, 'expected_delivery_date');
    const expectedDeliveryDate = parsedDeliveryDate
      ? parsedDeliveryDate.toISOString().slice(0, 10)
      : null;

    if (!Array.isArray(body.line_items_ack) || body.line_items_ack.length === 0) {
      throw new BadRequestException('At least one line item acknowledgement is required');
    }

    const lineItemsAck = body.line_items_ack.map((line, i) => {
      const poLineId = requireString(
        line?.po_line_id,
        `line_items_ack[${i}].po_line_id`,
        { min: 1 },
      )!;
      const sku = requireString(line?.sku, `line_items_ack[${i}].sku`, {
        min: 1,
        max: 100,
      })!;
      const acknowledgedQuantity = requireNumber(
        line?.acknowledged_quantity,
        `line_items_ack[${i}].acknowledged_quantity`,
        { min: 0.001, required: true },
      )!;
      const confirmedDeliveryDate = requireString(
        line?.confirmed_delivery_date,
        `line_items_ack[${i}].confirmed_delivery_date`,
        { min: 1 },
      )!;
      return {
        po_line_id: poLineId,
        sku,
        acknowledged_quantity: round2(acknowledgedQuantity),
        confirmed_delivery_date: confirmedDeliveryDate,
      };
    });

    const saved = await this.poAckRepo.save(
      this.poAckRepo.create({
        organization_id: orgId,
        supplier_id: supplierId,
        po_number: poNumber,
        po_id: body.po_id || '',
        status: 'acknowledged',
        acknowledged_date: new Date().toISOString().slice(0, 10),
        expected_delivery_date: expectedDeliveryDate,
        acknowledgement_notes: String(body.acknowledgement_notes || '').trim().slice(0, 1000),
        line_items_ack: lineItemsAck,
        acknowledged_by: actor.id || 'system',
        acknowledged_at: new Date(),
        version: 1,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.po_acknowledge',
      resource_type: 'vendor_portal_po_ack',
      resource_id: saved.id,
      metadata: { po_number: saved.po_number },
    });

    await this.webhooks?.dispatchEvent(orgId, 'vendor_portal.po_acknowledged', {
      po_ack_id: saved.id,
      po_number: saved.po_number,
      supplier_id: supplierId,
    });

    return saved;
  }

  // ========================================================================
  // Catalog update requests
  // ========================================================================

  async listCatalogRequests(orgId: string) {
    return this.catalogRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async submitCatalogRequest(
    actor: any,
    body: {
      supplier_id: string;
      product_name: string;
      sku?: string;
      hsn_code?: string;
      unit_price?: number;
      unit?: string;
      description?: string;
      attachments?: string[];
    },
  ): Promise<VendorCatalogUpdateRequest> {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_id', 'product_name']);

    requireUuid(body.supplier_id, 'supplier_id');
    const supplierId = String(body.supplier_id);

    const productName = requireString(body.product_name, 'product_name', {
      min: 2,
      max: 120,
    })!;

    const unitPrice = requireNumber(body.unit_price ?? 0, 'unit_price', {
      min: 0,
    })!;

    const saved = await this.catalogRepo.save(
      this.catalogRepo.create({
        organization_id: orgId,
        supplier_id: supplierId,
        product_name: productName,
        sku: String(body.sku || '').trim().slice(0, 100),
        hsn_code: String(body.hsn_code || '').trim().slice(0, 40),
        unit_price: round2(unitPrice),
        unit: String(body.unit || 'pcs').trim().slice(0, 20),
        description: String(body.description || '').trim().slice(0, 1000),
        status: 'submitted',
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        version: 1,
        submitted_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.catalog_request_submit',
      resource_type: 'vendor_catalog_update_request',
      resource_id: saved.id,
      metadata: { product_name: saved.product_name },
    });

    return saved;
  }

  async reviewCatalogRequest(
    actor: any,
    requestId: string,
    body: { status: CatalogUpdateStatus; rejection_reason?: string },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['status']);
    requireEnum(body.status, 'status', CATALOG_UPDATE_STATUS);

    const request = await this.catalogRepo.findOne({
      where: { id: requestId, organization_id: orgId },
    });
    if (!request) throw new NotFoundException('Catalog request not found');
    if (request.status !== 'submitted' && request.status !== 'under_review') {
      throw new ConflictException(
        `Cannot review request in status ${request.status}`,
      );
    }

    request.status = body.status;
    if (body.status === 'rejected') {
      request.rejection_reason = String(body.rejection_reason || '').trim().slice(0, 500);
    }
    request.reviewed_at = new Date();
    request.reviewed_by = actor.id || null;
    const saved = await this.catalogRepo.save(request);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'vendor_portal.catalog_request_review',
      resource_type: 'vendor_catalog_update_request',
      resource_id: saved.id,
      metadata: { status: saved.status, product_name: saved.product_name },
    });

    return saved;
  }
}
