import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditService } from '../audit/audit.service';
import { getClientIp } from '../utils/request-client.util';
import { requireDate, requireFields, requireNumber, requireString, requireUuid, optionalUuid } from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  generatePortalToken,
  hashPortalToken,
  inviteIsUsable,
  sanitizePermissions,
} from './portal.util';
import {
  PORTAL_INVOICE_STATUSES,
  type PortalAsnLine,
  PortalAccessLog,
  PortalAsn,
  PortalInvite,
  PortalInvoiceSubmission,
  PortalMessage,
} from './entities/portal.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

const INVITE_WRITE_FIELDS = ['supplier_name', 'contact_email', 'label', 'permissions', 'expires_at'] as const;

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    'Workspace member'
  );
}

function sanitizeLines(raw: unknown): PortalAsnLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 100).map((item: any, idx: number) => ({
    sku: String(item?.sku || '').slice(0, 120),
    item_name: requireString(item?.item_name || `Line ${idx + 1}`, `line_items[${idx}].item_name`, {
      min: 1,
      max: 240,
    })!,
    quantity: Math.max(0, Number(item?.quantity) || 0),
    po_line_reference: String(item?.po_line_reference || '').slice(0, 120),
  }));
}

@Injectable()
export class PortalService {
  private readonly logger = new Logger(PortalService.name);

  constructor(
    @InjectRepository(PortalInvite)
    private readonly inviteRepo: Repository<PortalInvite>,
    @InjectRepository(PortalAccessLog)
    private readonly logRepo: Repository<PortalAccessLog>,
    @InjectRepository(PortalAsn)
    private readonly asnRepo: Repository<PortalAsn>,
    @InjectRepository(PortalInvoiceSubmission)
    private readonly invoiceRepo: Repository<PortalInvoiceSubmission>,
    @InjectRepository(PortalMessage)
    private readonly messageRepo: Repository<PortalMessage>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------- invite management

  async listInvites(actor: Actor) {
    return this.inviteRepo.find({
      where: { organization_id: actor.organization_id },
      order: { created_at: 'DESC' },
    });
  }

  private async logAccess(
    orgId: string,
    inviteId: string,
    action: string,
    context: { resource_type?: string; resource_id?: string; actor_label?: string; ip?: string; user_agent?: string; detail?: string },
  ) {
    const entry = this.logRepo.create({
      organization_id: orgId,
      invite_id: inviteId,
      action,
      resource_type: context.resource_type || '',
      resource_id: context.resource_id || '',
      actor_label: context.actor_label || '',
      ip_address: context.ip || '',
      user_agent: (context.user_agent || '').slice(0, 300),
      detail: (context.detail || '').slice(0, 2000),
    });
    await this.logRepo.save(entry).catch((err) => {
      this.logger.warn(`Portal access log write failed: ${err?.message || err}`);
    });
  }

  /** Creates a scoped supplier invite. The raw token is returned exactly once. */
  async createInvite(actor: Actor, body: any) {
    requireFields(body, ['supplier_name'], 'invite');
    const supplierName = requireString(body.supplier_name, 'supplier_name', {
      min: 2,
      max: 200,
    })!;
    const permissions = sanitizePermissions(body.permissions);
    if (!permissions.length) {
      throw new BadRequestException(
        'permissions must include at least one valid portal permission',
      );
    }
    const { token, tokenHash } = generatePortalToken();
    const invite = this.inviteRepo.create({
      organization_id: actor.organization_id,
      token: tokenHash,
      supplier_name: supplierName,
      supplier_id: body.supplier_id ? String(body.supplier_id).slice(0, 100) : null,
      contact_email: requireString(body.contact_email, 'contact_email', { max: 180 }) || '',
      label: requireString(body.label, 'label', { max: 200 }) || '',
      permissions,
      status: 'active',
      expires_at: body.expires_at ? new Date(String(body.expires_at)) : null,
      created_by: actor.id,
      created_by_name: actorName(actor),
    });
    const saved = await this.inviteRepo.save(invite);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'portal.invite_created',
      resource_type: 'portal_invite',
      resource_id: saved.id,
      metadata: { supplier_name: supplierName, permissions },
    });
    await this.webhooks?.dispatchEvent(actor.organization_id, 'portal.invite_created', {
      invite_id: saved.id,
      supplier_name: supplierName,
      permissions,
    });
    return { invite: saved, token };
  }

  async revokeInvite(actor: Actor, id: string) {
    const invite = await this.inviteRepo.findOne({ where: { id } });
    if (!invite || invite.organization_id !== actor.organization_id) {
      throw new NotFoundException('Portal invite not found');
    }
    if (invite.status === 'revoked') {
      throw new ConflictException('Invite is already revoked');
    }
    invite.status = 'revoked';
    const saved = await this.inviteRepo.save(invite);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'portal.invite_revoked',
      resource_type: 'portal_invite',
      resource_id: saved.id,
      metadata: { supplier_name: saved.supplier_name },
    });
    await this.webhooks?.dispatchEvent(actor.organization_id, 'portal.invite_revoked', {
      invite_id: saved.id,
      supplier_name: saved.supplier_name,
    });
    return saved;
  }

  /** Reissues credentials for the same supplier scope; the old token dies. */
  async regenerateInvite(actor: Actor, id: string) {
    const invite = await this.inviteRepo.findOne({ where: { id } });
    if (!invite || invite.organization_id !== actor.organization_id) {
      throw new NotFoundException('Portal invite not found');
    }
    if (invite.status !== 'active') {
      throw new ConflictException('Revoked invites cannot be regenerated');
    }
    const { token, tokenHash } = generatePortalToken();
    invite.token = tokenHash;
    invite.access_count = 0;
    invite.last_accessed_at = null;
    const saved = await this.inviteRepo.save(invite);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'portal.invite_regenerated',
      resource_type: 'portal_invite',
      resource_id: saved.id,
      metadata: { supplier_name: saved.supplier_name },
    });
    return { invite: saved, token };
  }

  async listInviteLogs(actor: Actor, inviteId: string, limit = 100) {
    return this.logRepo
      .createQueryBuilder('log')
      .where('log.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('log.invite_id = :inviteId', { inviteId })
      .orderBy('log.created_at', 'DESC')
      .take(Math.min(300, Math.max(1, limit)))
      .getMany();
  }

  async getSummary(actor: Actor) {
    const orgId = actor.organization_id;
    const [invites, asns, invoices, unreadMessages] = await Promise.all([
      this.inviteRepo.find({ where: { organization_id: orgId } }),
      this.asnRepo.find({ where: { organization_id: orgId, status: 'submitted' } }),
      this.invoiceRepo.find({ where: { organization_id: orgId, status: 'submitted' } }),
      this.messageRepo
        .createQueryBuilder('msg')
        .where('msg.organization_id = :orgId', { orgId })
        .andWhere('msg.direction = :dir', { dir: 'supplier' })
        .andWhere('msg.read_by_buyer = false')
        .getCount(),
    ]);
    return {
      invites: {
        total: invites.length,
        active: invites.filter((i) => i.status === 'active').length,
      },
      pending_asns: asns.length,
      pending_invoice_references: invoices.length,
      unread_supplier_messages: unreadMessages,
    };
  }

  // ------------------------------------------------------ supplier-side data

  async listAsns(actor: Actor) {
    return this.asnRepo.find({
      where: { organization_id: actor.organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async confirmAsn(actor: Actor, id: string) {
    const asn = await this.asnRepo.findOne({ where: { id } });
    if (!asn || asn.organization_id !== actor.organization_id) {
      throw new NotFoundException('Advance shipping notice not found');
    }
    if (asn.status !== 'submitted') {
      throw new ConflictException('Only a submitted ASN can be confirmed');
    }
    asn.status = 'confirmed';
    const saved = await this.asnRepo.save(asn);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'portal.asn_confirmed',
      resource_type: 'portal_asn',
      resource_id: saved.id,
      metadata: { po_number: saved.po_number },
    });
    return saved;
  }

  async listInvoiceSubmissions(actor: Actor) {
    return this.invoiceRepo.find({
      where: { organization_id: actor.organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async reviewInvoiceSubmission(actor: Actor, id: string, accept: boolean, notes?: string) {
    const submission = await this.invoiceRepo.findOne({ where: { id } });
    if (!submission || submission.organization_id !== actor.organization_id) {
      throw new NotFoundException('Invoice reference not found');
    }
    if (submission.status !== 'submitted') {
      throw new ConflictException('This invoice reference has already been reviewed');
    }
    if (!PORTAL_INVOICE_STATUSES.includes(accept ? 'accepted' : 'rejected')) {
      throw new BadRequestException('Invalid review outcome');
    }
    submission.status = accept ? 'accepted' : 'rejected';
    submission.review_notes = requireString(notes, 'notes', { max: 2000 }) || '';
    submission.reviewed_at = new Date();
    const saved = await this.invoiceRepo.save(submission);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `portal.invoice_${saved.status}`,
      resource_type: 'portal_invoice_submission',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, amount: saved.amount },
    });
    return saved;
  }

  async listMessages(actor: Actor, inviteId?: string) {
    const qb = this.messageRepo
      .createQueryBuilder('msg')
      .where('msg.organization_id = :orgId', { orgId: actor.organization_id });
    if (inviteId) {
      optionalUuid(inviteId, 'invite_id');
      qb.andWhere('msg.invite_id = :inviteId', { inviteId });
    }
    return qb.orderBy('msg.created_at', 'DESC').take(200).getMany();
  }

  async replyToSupplier(actor: Actor, body: any) {
    requireFields(body, ['invite_id', 'subject'], 'message');
    const inviteId = String(body.invite_id);
    requireUuid(inviteId, 'invite_id');
    const invite = await this.inviteRepo.findOne({ where: { id: inviteId } });
    if (!invite || invite.organization_id !== actor.organization_id) {
      throw new NotFoundException('Portal invite not found');
    }
    const message = this.messageRepo.create({
      organization_id: actor.organization_id,
      invite_id: invite.id,
      direction: 'buyer',
      subject: requireString(body.subject, 'subject', { min: 2, max: 300 })!,
      body: requireString(body.body, 'body', { max: 4000 }) || '',
      author: actorName(actor),
      read_by_buyer: true,
    });
    const saved = await this.messageRepo.save(message);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'portal.message_sent',
      resource_type: 'portal_message',
      resource_id: saved.id,
      metadata: { invite_id: invite.id },
    });
    return saved;
  }

  async markMessagesRead(actor: Actor, inviteId: string) {
    optionalUuid(inviteId, 'invite_id');
    const result = await this.messageRepo
      .createQueryBuilder()
      .update(PortalMessage)
      .set({ read_by_buyer: true })
      .where('organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('invite_id = :inviteId', { inviteId })
      .andWhere('read_by_buyer = false')
      .execute();
    return { updated: result.affected || 0 };
  }

  // ---------------------------------------------------------------- supplier

  /** Resolve a raw token to a live invite, recording the redemption. */
  private async resolveInvite(rawToken: string, context: { ip?: string; user_agent?: string }) {
    const token = String(rawToken || '');
    if (!token || token.length > 120) {
      throw new NotFoundException('Portal link not found');
    }
    const invite = await this.inviteRepo.findOne({
      where: { token: hashPortalToken(token) },
    });
    if (!invite || !inviteIsUsable(invite)) {
      throw new NotFoundException('Portal link is not active');
    }
    invite.access_count += 1;
    invite.last_accessed_at = new Date();
    await this.inviteRepo.save(invite);
    await this.logAccess(
      invite.organization_id,
      invite.id,
      'token_redeemed',
      { ip: context.ip, user_agent: context.user_agent },
    );
    return invite;
  }

  private assertPermission(invite: PortalInvite, permission: string) {
    if (!invite.permissions.includes(permission as any)) {
      throw new BadRequestException('This portal link does not include that permission');
    }
  }

  async supplierOverview(rawToken: string, context: { ip?: string; user_agent?: string }) {
    const invite = await this.resolveInvite(rawToken, context);
    const [pos, asns, invoices, messages] = await Promise.all([
      this.poRepo
        .createQueryBuilder('po')
        .where('po.organization_id = :orgId', { orgId: invite.organization_id })
        .andWhere('(po.supplier_id = :supplierId OR lower(po.supplier_name) = lower(:supplierName))', {
          supplierId: invite.supplier_id || null,
          supplierName: invite.supplier_name,
        })
        .orderBy('po.created_at', 'DESC')
        .getMany(),
      this.asnRepo.find({
        where: { organization_id: invite.organization_id, invite_id: invite.id },
        order: { created_at: 'DESC' },
      }),
      this.invoiceRepo.find({
        where: { organization_id: invite.organization_id, invite_id: invite.id },
        order: { created_at: 'DESC' },
      }),
      this.messageRepo.find({
        where: { organization_id: invite.organization_id, invite_id: invite.id },
        order: { created_at: 'DESC' },
        take: 50,
      }),
    ]);
    return {
      supplier_name: invite.supplier_name,
      permissions: invite.permissions,
      purchase_orders: invite.permissions.includes('view_purchase_orders')
        ? pos.map((po) => ({
            id: po.id,
            po_number: po.po_number,
            status: po.status,
            total_amount: po.total_amount,
            currency: po.currency,
            expected_delivery_date: po.expected_delivery_date,
            created_at: po.created_at,
          }))
        : [],
      asns,
      invoice_references: invoices,
      messages,
    };
  }

  async supplierAcknowledgePo(
    rawToken: string,
    poId: string,
    body: any,
    context: { ip?: string; user_agent?: string },
  ) {
    const invite = await this.resolveInvite(rawToken, context);
    this.assertPermission(invite, 'acknowledge_purchase_orders');
    requireUuid(poId, 'po_id');
    const expectedDispatch = body?.expected_dispatch_date
      ? requireDate(String(body.expected_dispatch_date), 'expected_dispatch_date')
      : null;
    const po = await this.poRepo.findOne({ where: { id: poId } });
    if (!po || po.organization_id !== invite.organization_id) {
      throw new NotFoundException('Purchase order not found');
    }
    const matches =
      po.supplier_id === invite.supplier_id ||
      (invite.supplier_name &&
        String(po.supplier_name).toLowerCase() === invite.supplier_name.toLowerCase());
    if (!matches) {
      throw new NotFoundException('Purchase order not found for this supplier');
    }
    await this.logAccess(
      invite.organization_id,
      invite.id,
      'po_acknowledged',
      {
        resource_type: 'purchase_order',
        resource_id: po.id,
        actor_label: invite.contact_email || invite.supplier_name,
        ip: context.ip,
        user_agent: context.user_agent,
        detail: expectedDispatch
          ? `expected dispatch ${expectedDispatch.toISOString().slice(0, 10)}`
          : 'no dispatch date supplied',
      },
    );
    await this.auditService.log({
      organization_id: invite.organization_id,
      action: 'portal.po_acknowledged',
      resource_type: 'purchase_order',
      resource_id: po.id,
      metadata: {
        invite_id: invite.id,
        supplier_name: invite.supplier_name,
        expected_dispatch: expectedDispatch
          ? expectedDispatch.toISOString().slice(0, 10)
          : null,
      },
    });
    await this.webhooks?.dispatchEvent(
      invite.organization_id,
      'portal.po_acknowledged',
      {
        invite_id: invite.id,
        po_id: po.id,
        po_number: po.po_number,
        supplier_name: invite.supplier_name,
        expected_dispatch: expectedDispatch
          ? expectedDispatch.toISOString().slice(0, 10)
          : null,
      },
    );
    return { acknowledged: true, po_number: po.po_number };
  }

  async submitAsn(rawToken: string, body: any, context: { ip?: string; user_agent?: string }) {
    const invite = await this.resolveInvite(rawToken, context);
    this.assertPermission(invite, 'submit_asn');
    requireFields(body, ['po_number'], 'asn');

    const poNumber = requireString(body.po_number, 'po_number', { min: 1, max: 100 })!;
    const po = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId: invite.organization_id })
      .andWhere('po.po_number = :poNumber', { poNumber })
      .getOne();
    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }
    const matches =
      po.supplier_id === invite.supplier_id ||
      (invite.supplier_name &&
        String(po.supplier_name).toLowerCase() === invite.supplier_name.toLowerCase());
    if (!matches) {
      throw new NotFoundException('Purchase order not found for this supplier');
    }

    const asn = this.asnRepo.create({
      organization_id: invite.organization_id,
      invite_id: invite.id,
      supplier_name: invite.supplier_name,
      purchase_order_id: po.id,
      po_number: po.po_number,
      carrier_name: requireString(body.carrier_name, 'carrier_name', { max: 200 }) || '',
      tracking_number: requireString(body.tracking_number, 'tracking_number', { max: 120 }) || '',
      expected_dispatch_date: body.expected_dispatch_date
        ? new Date(String(body.expected_dispatch_date))
        : null,
      expected_delivery_date: body.expected_delivery_date
        ? new Date(String(body.expected_delivery_date))
        : null,
      line_items: sanitizeLines(body.line_items),
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      status: 'submitted',
      submitted_by: invite.contact_email || invite.supplier_name,
    });
    const saved = await this.asnRepo.save(asn);
    await this.logAccess(
      invite.organization_id,
      invite.id,
      'asn_submitted',
      {
        resource_type: 'portal_asn',
        resource_id: saved.id,
        actor_label: invite.contact_email || invite.supplier_name,
        ip: context.ip,
        user_agent: context.user_agent,
      },
    );
    await this.auditService.log({
      organization_id: invite.organization_id,
      action: 'portal.asn_submitted',
      resource_type: 'portal_asn',
      resource_id: saved.id,
      metadata: { po_number: saved.po_number, lines: saved.line_items.length },
    });
    await this.webhooks?.dispatchEvent(invite.organization_id, 'portal.asn_submitted', {
      invite_id: invite.id,
      asn_id: saved.id,
      po_number: saved.po_number,
      carrier_name: saved.carrier_name,
      tracking_number: saved.tracking_number,
    });
    return saved;
  }

  async submitInvoiceReference(
    rawToken: string,
    body: any,
    context: { ip?: string; user_agent?: string },
  ) {
    const invite = await this.resolveInvite(rawToken, context);
    this.assertPermission(invite, 'submit_invoice_reference');
    requireFields(body, ['invoice_number', 'amount'], 'invoice');

    const amount = requireNumber(body.amount, 'amount', { min: 0 })!;
    if (!(amount > 0)) throw new BadRequestException('amount must be positive');

    let purchaseOrderId: string | null = null;
    let poNumber = '';
    if (body.po_number) {
      poNumber = requireString(body.po_number, 'po_number', { min: 1, max: 100 })!;
      const po = await this.poRepo
        .createQueryBuilder('po')
        .where('po.organization_id = :orgId', { orgId: invite.organization_id })
        .andWhere('po.po_number = :poNumber', { poNumber })
        .getOne();
      if (!po) throw new NotFoundException('Purchase order not found');
      const matches =
        po.supplier_id === invite.supplier_id ||
        (invite.supplier_name &&
          String(po.supplier_name).toLowerCase() === invite.supplier_name.toLowerCase());
      if (!matches) throw new NotFoundException('Purchase order not found for this supplier');
      purchaseOrderId = po.id;
    }

    const submission = this.invoiceRepo.create({
      organization_id: invite.organization_id,
      invite_id: invite.id,
      supplier_name: invite.supplier_name,
      invoice_number: requireString(body.invoice_number, 'invoice_number', {
        min: 1,
        max: 120,
      })!,
      purchase_order_id: purchaseOrderId,
      po_number: poNumber,
      amount,
      currency: requireString(body.currency, 'currency', { max: 10 }) || 'INR',
      invoice_date: body.invoice_date ? new Date(String(body.invoice_date)) : null,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      status: 'submitted',
      submitted_by: invite.contact_email || invite.supplier_name,
    });
    const saved = await this.invoiceRepo.save(submission);
    await this.logAccess(
      invite.organization_id,
      invite.id,
      'invoice_reference_submitted',
      {
        resource_type: 'portal_invoice_submission',
        resource_id: saved.id,
        actor_label: invite.contact_email || invite.supplier_name,
        ip: context.ip,
        user_agent: context.user_agent,
      },
    );
    await this.auditService.log({
      organization_id: invite.organization_id,
      action: 'portal.invoice_submitted',
      resource_type: 'portal_invoice_submission',
      resource_id: saved.id,
      metadata: { invoice_number: saved.invoice_number, amount: saved.amount },
    });
    await this.webhooks?.dispatchEvent(
      invite.organization_id,
      'portal.invoice_submitted',
      {
        invite_id: invite.id,
        invoice_number: saved.invoice_number,
        amount: saved.amount,
        po_number: saved.po_number,
      },
    );
    return saved;
  }

  async supplierMessages(rawToken: string, context: { ip?: string; user_agent?: string }) {
    const invite = await this.resolveInvite(rawToken, context);
    this.assertPermission(invite, 'messages');
    return this.messageRepo.find({
      where: { organization_id: invite.organization_id, invite_id: invite.id },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  async supplierSendMessage(
    rawToken: string,
    body: any,
    context: { ip?: string; user_agent?: string },
  ) {
    const invite = await this.resolveInvite(rawToken, context);
    this.assertPermission(invite, 'messages');
    requireFields(body, ['subject'], 'message');
    const message = this.messageRepo.create({
      organization_id: invite.organization_id,
      invite_id: invite.id,
      direction: 'supplier',
      subject: requireString(body.subject, 'subject', { min: 2, max: 300 })!,
      body: requireString(body.body, 'body', { max: 4000 }) || '',
      author: invite.contact_email || invite.supplier_name,
      read_by_supplier: true,
    });
    const saved = await this.messageRepo.save(message);
    await this.logAccess(
      invite.organization_id,
      invite.id,
      'message_sent',
      {
        resource_type: 'portal_message',
        resource_id: saved.id,
        actor_label: invite.contact_email || invite.supplier_name,
        ip: context.ip,
        user_agent: context.user_agent,
      },
    );
    return saved;
  }
}
