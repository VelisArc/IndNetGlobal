import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, IsNull, Brackets, EntityManager, In } from 'typeorm';
import { createHash } from 'node:crypto';
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './entities/subscription.entity';
import { SubscriptionPlan } from './entities/subscription-plan.entity';
import { RazorpayWebhookEvent } from './entities/razorpay-webhook-event.entity';
import { claimWebhookReceipt, completeWebhookReceipt } from './webhook-receipt';
import { SubscriptionPayment } from './entities/subscription-payment.entity';
import { AuditService } from '../audit/audit.service';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { NotificationService } from '../notifications/services/notification.service';
import { Product } from '../catalog/entities/product.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { Document } from '../document/entities';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { v4 as uuidv4 } from 'uuid';
import {
  optionalUuid,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { PLAN_FEATURES, PLAN_LIMITS } from './plan-catalog';
import { PLATFORM_ORGANIZATION_ID } from '../admin/platform-team.constants';
import { workspaceStorageMb } from '../entitlements/workspace-storage';
import { subscriptionPayUCallback } from '../utils/subscription-checkout-policy';
import { matchesPayUAmount } from '../payment/payu-amount';
import { withSubscriptionCheckoutLock } from './checkout-lock';

function inquiryRequestHash(value: unknown): string {
  const canonical = (item: any): any => {
    if (Array.isArray(item)) return item.map(canonical);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, canonical(item[key])]));
    }
    return item;
  };
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}

@Injectable()
export class SubscriptionService implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(RazorpayWebhookEvent)
    private readonly webhookEventRepo: Repository<RazorpayWebhookEvent>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(InquiryReply)
    private readonly replyRepo: Repository<InquiryReply>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductImage)
    private readonly productImageRepo: Repository<ProductImage>,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly paymentGatewayService: PaymentGatewayService,
    private readonly notificationService: NotificationService,
  ) {}

  async getSubscription(orgId: string, manager?: EntityManager, forCheckout = false): Promise<Subscription> {
    const repo = manager ? manager.getRepository(Subscription) : this.subRepo;
    let sub = await repo.findOne({
      where: { organization_id: orgId },
      ...(manager?.connection.options.type === 'postgres'
        ? { lock: { mode: forCheckout ? 'pessimistic_write' as const : 'pessimistic_read' as const } } : {}),
    });
    if (!sub) {
      sub = repo.create({
        organization_id: orgId,
        plan: 'free',
        status: 'active',
        start_date: new Date().toISOString().split('T')[0],
        end_date: null,
        features: PLAN_FEATURES.free,
        limits: PLAN_LIMITS.free,
        billing: this.createFreeBilling(),
      });
      sub = await repo.save(sub);
    } else {
      const normalized = this.normalizeSubscriptionEntitlement(sub);
      if (normalized) sub = await repo.save(sub);
    }
    return sub;
  }

  async upgradeToPremium(orgId: string, notes?: string): Promise<Subscription> {
    void orgId;
    void notes;
    throw new BadRequestException(
      'Premium requires Razorpay checkout. Paid plans cannot be activated manually.',
    );
  }

  private normalizeSubscriptionEntitlement(sub: Subscription): boolean {
    let changed = false;
    const plan = this.getPlanOrNull(sub.plan);
    const isPaidPlan = Number(plan?.price || 0) > 0;

    if (!plan) {
      sub.plan = 'free';
      sub.status = 'active';
      sub.end_date = null;
      sub.features = PLAN_FEATURES.free;
      sub.limits = PLAN_LIMITS.free;
      sub.billing = this.createFreeBilling(
        sub.billing?.pending_payment,
        sub.billing?.interval,
      );
      return true;
    }

    if (isPaidPlan && !this.hasValidPaidEntitlement(sub)) {
      sub.plan = 'free';
      sub.status = 'active';
      sub.end_date = null;
      sub.features = PLAN_FEATURES.free;
      sub.limits = PLAN_LIMITS.free;
      sub.billing = this.createFreeBilling(
        sub.billing?.pending_payment,
        sub.billing?.interval,
      );
      changed = true;
    }

    if (sub.plan === 'free') {
      const nextBillingDate = sub.billing?.next_billing_date || '';
      const hasFreeShape =
        sub.status === 'active' &&
        sub.end_date === null &&
        this.arraysMatch(sub.features || [], PLAN_FEATURES.free) &&
        JSON.stringify(sub.limits || {}) === JSON.stringify(PLAN_LIMITS.free) &&
        sub.billing?.plan_id === 'free' &&
        Number(sub.billing?.amount || 0) === 0 &&
        !nextBillingDate;
      if (!hasFreeShape) {
        sub.status = 'active';
        sub.end_date = null;
        sub.features = PLAN_FEATURES.free;
        sub.limits = PLAN_LIMITS.free;
        sub.billing = this.createFreeBilling(
          sub.billing?.pending_payment,
          sub.billing?.interval,
        );
        changed = true;
      }
    }

    return changed;
  }

  private createFreeBilling(
    pendingPayment?: NonNullable<Subscription['billing']>['pending_payment'],
    interval: 'monthly' | 'yearly' = 'monthly',
  ): NonNullable<Subscription['billing']> {
    return {
      plan_id: 'free',
      amount: 0,
      currency: 'INR',
      interval,
      next_billing_date: '',
      ...(pendingPayment ? { pending_payment: pendingPayment } : {}),
    };
  }

  private getPlanOrNull(planId: string): { price: number } | null {
    return this.listAllPlans().find((p) => p.id === planId) || null;
  }

  private hasValidPaidEntitlement(sub: Subscription): boolean {
    const billing = sub.billing;
    // Platform-granted plans are legitimate entitlements even though no
    // Razorpay payment exists; the override window is the end date.
    if (billing?.manual_override) {
      return this.isDateTodayOrFuture(sub.end_date);
    }
    const lastPayment = billing?.last_payment;
    const hasCapturedPayment =
      (lastPayment?.provider === 'razorpay' ||
        lastPayment?.provider === 'payu') &&
      Boolean(lastPayment.order_id) &&
      Boolean(lastPayment.payment_id) &&
      Number(lastPayment.amount || 0) > 0 &&
      Number(billing?.amount || 0) > 0;
    if (!hasCapturedPayment) return false;

    const paidUntil =
      billing?.current_period_end ||
      billing?.paid_until ||
      billing?.next_billing_date ||
      sub.end_date;
    return this.isDateTodayOrFuture(paidUntil);
  }

  private isDateTodayOrFuture(value?: string | null): boolean {
    if (!value) return false;
    const date = new Date(value.includes('T') ? value : `${value}T23:59:59Z`);
    return Number.isFinite(date.getTime()) && date.getTime() >= Date.now();
  }

  private arraysMatch(a: string[], b: string[]): boolean {
    return (
      a.length === b.length && a.every((value, index) => value === b[index])
    );
  }

  async checkInquiryLimit(
    orgId: string,
    manager?: EntityManager,
  ): Promise<{ allowed: boolean; remaining: number }> {
    if (orgId === PLATFORM_ORGANIZATION_ID) return { allowed: true, remaining: -1 };
    const sub = await this.getSubscription(orgId, manager);
    const limit = sub.limits?.max_inquiries ?? PLAN_LIMITS.free.max_inquiries;
    if (limit === -1) return { allowed: true, remaining: -1 };

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const repo = manager ? manager.getRepository(Inquiry) : this.inquiryRepo;
    const count = await repo.count({
      where: {
        buyer_org_id: orgId,
        created_at: MoreThanOrEqual(monthStart),
      },
    });
    return { allowed: count < limit, remaining: Math.max(0, limit - count) };
  }

  // ==================== INQUIRY OPERATIONS ====================

  async createInquiry(dto: {
    buyer_org_id: string;
    buyer_user_id: string;
    client_request_id?: string;
    supplier_org_id?: string | null;
    subject: string;
    message: string;
    product_name?: string;
    quantity?: number;
    unit?: string;
    metadata?: Record<string, any>;
  }): Promise<Inquiry> {
    const isOpenSourcingRequest =
      dto.metadata?.request_type === 'b2b_sourcing_request' &&
      !dto.supplier_org_id;
    requireFields(
      dto,
      isOpenSourcingRequest
        ? ['subject', 'message']
        : ['supplier_org_id', 'subject', 'message'],
    );
    if (dto.supplier_org_id) {
      requireUuid(dto.supplier_org_id, 'supplier_org_id');
      if (dto.supplier_org_id === dto.buyer_org_id) {
        throw new BadRequestException(
          'You cannot send an inquiry to your own organization',
        );
      }
      const supplierOrg = await this.orgRepo.findOne({
        where: { id: dto.supplier_org_id },
        select: ['id', 'is_active'],
      });
      if (!supplierOrg || !supplierOrg.is_active) {
        throw new NotFoundException('Supplier organization not found');
      }
    } else if (!isOpenSourcingRequest) {
      throw new BadRequestException('supplier_org_id is required');
    }
    requireUuid(dto.buyer_org_id, 'buyer_org_id');
    requireUuid(dto.buyer_user_id, 'buyer_user_id');
    if (dto.client_request_id) requireUuid(dto.client_request_id, 'client_request_id');
    const subject = requireString(dto.subject, 'subject', {
      min: 2,
      max: 300,
    });
    const message = requireString(dto.message, 'message', {
      min: 2,
      max: 5000,
    });
    requireNumber(dto.quantity, 'quantity', { min: 1 });
    optionalUuid((dto as any).product_id, 'product_id');
    optionalUuid(dto.metadata?.product_id, 'product_id');
    if (dto.metadata && (typeof dto.metadata !== 'object' || Array.isArray(dto.metadata) ||
        JSON.stringify(dto.metadata).length > 16000)) {
      throw new BadRequestException('Inquiry metadata must be an object of at most 16000 characters');
    }
    const productName = dto.product_name
      ? requireString(dto.product_name, 'product_name', { max: 100 }) : undefined;
    const unit = dto.unit ? requireString(dto.unit, 'unit', { max: 50 }) : undefined;
    const requestHash = dto.client_request_id ? inquiryRequestHash({
      buyer_user_id: dto.buyer_user_id, supplier_org_id: dto.supplier_org_id || null,
      subject, message, product_name: productName || null, quantity: dto.quantity ?? null,
      unit: unit || null, metadata: dto.metadata || null,
    }) : null;
    const inquiry = this.inquiryRepo.create({
      buyer_org_id: dto.buyer_org_id,
      buyer_user_id: dto.buyer_user_id,
      supplier_org_id: dto.supplier_org_id || null,
      client_request_id: dto.client_request_id || null,
      request_hash: requestHash,
      product_name: productName,
      quantity: dto.quantity,
      unit,
      metadata: dto.metadata,
      subject,
      message,
      status: 'pending',
    });

    if (dto.supplier_org_id && dto.product_name) {
      try {
        const product = await this.productRepo.findOne({
          where: {
            name: dto.product_name,
            organization_id: dto.supplier_org_id,
          },
          relations: ['images'],
        });
        if (product) {
          inquiry.metadata = {
            ...(inquiry.metadata || {}),
            product_price: product.base_price,
            product_currency: product.currency,
            product_image: product.images?.[0]?.url || null,
            product_id: product.id,
          };
        }
      } catch (err) {
        this.logger.error(`Failed to pre-enrich inquiry during creation`, err);
      }
    }

    const { saved, staged } = await this.inquiryRepo.manager.transaction(async manager => {
      // Serialize quota checks and inserts for each buyer across API instances.
      const buyer = await manager.getRepository(Organization).findOne({
        where: { id: dto.buyer_org_id }, select: ['id'],
        ...(manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!buyer) throw new NotFoundException('Buyer organization not found');
      const repo = manager.getRepository(Inquiry);
      if (dto.client_request_id) {
        const existing = await repo.createQueryBuilder('inquiry')
          .addSelect('inquiry.request_hash')
          .where('inquiry.buyer_org_id = :org AND inquiry.client_request_id = :request', {
            org: dto.buyer_org_id, request: dto.client_request_id,
          }).getOne();
        if (existing) {
          if (existing.request_hash !== requestHash) {
            throw new ConflictException('This inquiry request ID was already used with different details');
          }
          delete existing.request_hash;
          return { saved: existing, staged: null };
        }
      }
      const limitCheck = await this.checkInquiryLimit(dto.buyer_org_id, manager);
      if (!limitCheck.allowed) throw new BadRequestException(
        'Inquiry limit reached. Upgrade to premium for unlimited inquiries.',
      );
      const saved = await repo.save(inquiry);
      await this.auditService.log({
        organization_id: dto.buyer_org_id,
        actor_user_id: dto.buyer_user_id,
        action: 'inquiry.create',
        resource_type: 'inquiry',
        resource_id: saved.id,
        metadata: {
          supplier_org_id: dto.supplier_org_id || null,
          open_pool: !dto.supplier_org_id,
        },
      }, manager);
      const staged = dto.supplier_org_id
        ? await this.notificationService.stageWorkspaceNotification(manager, dto.supplier_org_id, {
          type: 'inquiry_received', title: 'New product request received',
          body: `${subject} is waiting for supplier response.`, priority: 'normal',
          metadata: { inquiry_id: saved.id, buyer_org_id: dto.buyer_org_id,
            action: `/workspace/inquiries?as=supplier&id=${saved.id}` },
        }) : null;
      delete saved.request_hash;
      return { saved, staged };
    });
    if (staged) await this.notificationService.publishStaged([staged]);
    return saved;
  }

  /**
   * Inquiry partners only need the public identity of the counterparty.
   * Returning the full organization entity leaked tax ids, registration
   * numbers, contact details, settings and internal metadata to any supplier
   * that could see an inquiry or an open sourcing request.
   */
  private publicOrganizationView(org?: Organization | null) {
    if (!org) return null;
    return {
      id: org.id,
      name: org.name,
      type: org.type,
      status: org.status,
      verification_status: org.verification_status,
      logo_url: org.logo_url,
      city: org.city,
      country: org.country,
      website: org.website,
      description: org.description,
    };
  }

  private sanitizeInquiryPartners<T extends Inquiry>(inquiry: T): T {
    (inquiry as any).buyer_organization = this.publicOrganizationView(
      inquiry.buyer_organization,
    );
    (inquiry as any).supplier_organization = this.publicOrganizationView(
      inquiry.supplier_organization,
    );
    return inquiry;
  }

  async getMyInquiries(
    orgId: string,
    as: 'buyer' | 'supplier' = 'buyer',
  ): Promise<Inquiry[]> {
    if (!orgId) return [];
    const where =
      as === 'buyer' ? { buyer_org_id: orgId } : { supplier_org_id: orgId };
    const inquiries = await this.inquiryRepo.find({
      where,
      relations: ['buyer_organization', 'supplier_organization'],
      order: { created_at: 'DESC' },
    });

    const productLookups: Array<{ name: string; orgId: string }> = [];
    for (const inq of inquiries) {
      if (inq.product_name && inq.supplier_org_id) {
        productLookups.push({
          name: inq.product_name,
          orgId: inq.supplier_org_id,
        });
      }
    }
    if (productLookups.length > 0) {
      const orConditions = productLookups
        .map(
          (_, i) => `(p.name = :name${i} AND p.organization_id = :orgId${i})`,
        )
        .join(' OR ');
      const params = productLookups.reduce((acc, lookup, i) => {
        acc[`name${i}`] = lookup.name;
        acc[`orgId${i}`] = lookup.orgId;
        return acc;
      }, {});
      const products = await this.productRepo
        .createQueryBuilder('p')
        .leftJoinAndSelect('p.images', 'img')
        .where(orConditions, params)
        .getMany();
      const productByKey = new Map(
        products.map((p) => [`${p.name}::${p.organization_id}`, p]),
      );
      for (const inq of inquiries) {
        if (inq.product_name) {
          const key = `${inq.product_name}::${inq.supplier_org_id}`;
          const product = productByKey.get(key);
          if (product) {
            inq.metadata = {
              ...(inq.metadata || {}),
              product_price: product.base_price,
              product_currency: product.currency,
              product_image: product.images?.[0]?.url || null,
              product_id: product.id,
            };
          }
        }
      }
    }

    return inquiries.map((inquiry) => this.sanitizeInquiryPartners(inquiry));
  }

  async getInquiryDetails(orgId: string, inquiryId: string): Promise<Inquiry> {
    const inquiry = await this.inquiryRepo.findOne({
      where: { id: inquiryId },
      relations: ['buyer_organization', 'supplier_organization'],
    });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    if (!orgId || (inquiry.buyer_org_id !== orgId && inquiry.supplier_org_id !== orgId)) {
      throw new NotFoundException('Inquiry not accessible');
    }

    if (inquiry.product_name && inquiry.supplier_org_id) {
      try {
        const product = await this.productRepo.findOne({
          where: {
            name: inquiry.product_name,
            organization_id: inquiry.supplier_org_id,
          },
          relations: ['images'],
        });
        if (product) {
          inquiry.metadata = {
            ...(inquiry.metadata || {}),
            product_price: product.base_price,
            product_currency: product.currency,
            product_image: product.images?.[0]?.url || null,
            product_id: product.id,
          };
        }
      } catch (err) {
        this.logger.error(
          `Failed to enrich inquiry ${inquiry.id} with product details`,
          err,
        );
      }
    }

    return this.sanitizeInquiryPartners(inquiry);
  }

  async replyToInquiry(
    orgId: string, userId: string, inquiryId: string, message: string,
  ): Promise<InquiryReply> {
    const result = await this.inquiryRepo.manager.transaction(async manager => {
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      if (!orgId || (inquiry.buyer_org_id !== orgId && inquiry.supplier_org_id !== orgId)) {
        throw new NotFoundException('Inquiry not accessible');
      }
      if (inquiry.status === 'closed' || inquiry.metadata?.cancelled) {
        throw new ConflictException('Closed inquiries cannot receive replies');
      }
      const replies = manager.getRepository(InquiryReply);
      const saved = await replies.save(replies.create({
        inquiry_id: inquiryId, sender_user_id: userId, sender_org_id: orgId, message,
      }));
      if (inquiry.status === 'pending' && orgId !== inquiry.buyer_org_id) {
        inquiry.status = 'responded';
        await manager.getRepository(Inquiry).save(inquiry);
      }
      await this.auditService.log({
        organization_id: orgId, actor_user_id: userId, action: 'inquiry.reply',
        resource_type: 'inquiry', resource_id: inquiryId,
      }, manager);
      const recipient = orgId === inquiry.buyer_org_id ? inquiry.supplier_org_id : inquiry.buyer_org_id;
      const staged = recipient ? await this.notificationService.stageWorkspaceNotification(manager, recipient, {
        type: 'inquiry_reply', title: 'New inquiry reply',
        body: `A reply was added to ${inquiry.subject}.`, priority: 'normal',
        metadata: { inquiry_id: inquiryId, action: `/workspace/inquiries?id=${inquiryId}` },
      }) : null;
      return { saved, staged };
    });
    if (result.staged) await this.notificationService.publishStaged([result.staged]);
    return result.saved;
  }

  async getInquiryReplies(orgId: string, inquiryId: string): Promise<any[]> {
    const inquiry = await this.getInquiryDetails(orgId, inquiryId);
    const replies = await this.replyRepo.find({
      where: { inquiry_id: inquiryId },
      order: { created_at: 'ASC', id: 'ASC' },
    });
    if (!replies.length) return [];
    // Resolve only identities belonging to the organization recorded on the reply.
    // Never expose private email addresses to the counterparty.
    const byOrganization = new Map<string, Set<string>>();
    for (const reply of replies) {
      if (!reply.sender_user_id || !reply.sender_org_id ||
          ![inquiry.buyer_org_id, inquiry.supplier_org_id].includes(reply.sender_org_id)) continue;
      const ids = byOrganization.get(reply.sender_org_id) || new Set<string>();
      ids.add(reply.sender_user_id);
      byOrganization.set(reply.sender_org_id, ids);
    }
    const users = byOrganization.size ? await this.userRepo.find({
      where: [...byOrganization].map(([organization_id, ids]) => ({
        organization_id, id: In([...ids]),
      })),
      select: ['id', 'organization_id', 'first_name', 'last_name', 'avatar_url'],
    }) : [];
    const identities = new Map(users.map(user => [
      `${user.organization_id}:${user.id}`, {
        first_name: user.first_name, last_name: user.last_name, avatar_url: user.avatar_url,
      },
    ]));
    return replies.map(reply => ({
      ...reply, sender_user: identities.get(`${reply.sender_org_id}:${reply.sender_user_id}`) || null,
    }));
  }

  async updateInquiryStatus(
    orgId: string, inquiryId: string, status: string,
  ): Promise<Inquiry> {
    const allowedStatuses = ['pending', 'viewed', 'responded', 'closed'];
    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException(`Invalid status: ${status}. Allowed: ${allowedStatuses.join(', ')}`);
    }
    await this.inquiryRepo.manager.transaction(async manager => {
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      if (!orgId || (inquiry.buyer_org_id !== orgId && inquiry.supplier_org_id !== orgId)) {
        throw new NotFoundException('Inquiry not accessible');
      }
      if (inquiry.status === status) return;
      if (inquiry.status === 'closed' || inquiry.metadata?.cancelled ||
          allowedStatuses.indexOf(status) < allowedStatuses.indexOf(inquiry.status)) {
        throw new ConflictException('Inquiry status cannot move backwards or reopen');
      }
      if (this.isProductSourcingRequest(inquiry) && status === 'closed') {
        throw new ConflictException('Use the sourcing decision or cancellation workflow to close this request');
      }
      inquiry.status = status;
      await manager.getRepository(Inquiry).save(inquiry);
    });
    return this.getInquiryDetails(orgId, inquiryId);
  }

  // ==================== PRODUCT SOURCING ECOSYSTEM ====================

  /**
   * Product Ecosystem combines the three sides of a product sourcing request:
   * requests this organisation raised, requests assigned to it as a supplier,
   * and the open pool every verified supplier can claim.
   */
  async getProductEcosystem(orgId: string): Promise<{
    buyer: Inquiry[];
    supplier: Inquiry[];
    open: Inquiry[];
    open_pool_enabled: boolean;
  }> {
    if (!orgId) {
      return { buyer: [], supplier: [], open: [], open_pool_enabled: false };
    }
    const [buyer, supplier] = await Promise.all([
      this.getMyInquiries(orgId, 'buyer'),
      this.getMyInquiries(orgId, 'supplier'),
    ]);
    const openPool = await this.getOpenSourcingRequests(orgId).catch(
      () => [] as Inquiry[],
    );
    return {
      buyer: buyer.filter((inquiry) => this.isProductSourcingRequest(inquiry)),
      supplier: supplier.filter((inquiry) =>
        this.isProductSourcingRequest(inquiry),
      ),
      open: openPool,
      open_pool_enabled:
        openPool.length > 0 || (await this.canClaimOpenPool(orgId)),
    };
  }

  private isProductSourcingRequest(inquiry: Inquiry): boolean {
    const metadata = inquiry.metadata || {};
    return (
      metadata.request_type === 'b2b_sourcing_request' ||
      Boolean(metadata.supplier_product_id) ||
      Boolean(metadata.supplier_product)
    );
  }

  private async canClaimOpenPool(orgId: string): Promise<boolean> {
    if (!orgId) return false;
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (!org || org.is_active === false) return false;
    if (String(org.type || '').toLowerCase() === 'personal') return false;
    if (
      ['suspended', 'blocked', 'deactivated', 'deleted'].includes(
        String(org.status || '').toLowerCase(),
      )
    ) {
      return false;
    }
    if (String(org.verification_status || '').toLowerCase() === 'verified') {
      return true;
    }
    // Active sellers without a verification badge still need access to the
    // sourcing pool; their public catalogue is the practical proof that they
    // can quote.
    const publicProducts = await this.productRepo.count({
      where: {
        organization_id: orgId,
        is_active: true,
        status: 'active',
        visibility: 'public',
      },
    });
    return publicProducts > 0;
  }

  async getOpenSourcingRequests(orgId: string): Promise<Inquiry[]> {
    if (!(await this.canClaimOpenPool(orgId))) return [];
    const rows = await this.inquiryRepo
      .createQueryBuilder('inquiry')
      .leftJoinAndSelect('inquiry.buyer_organization', 'buyer_organization')
      .where('inquiry.supplier_org_id IS NULL')
      .andWhere('inquiry.status = :status', { status: 'pending' })
      .andWhere('inquiry.buyer_org_id != :orgId', { orgId })
      // Only product sourcing requests belong to the pool. Filtering in SQL
      // keeps the 100-row window from being filled by legacy direct inquiries.
      .andWhere(
        new Brackets((sub) => {
          sub
            .where('inquiry.metadata LIKE :requestType', {
              requestType: '%"request_type":"b2b_sourcing_request"%',
            })
            .orWhere('inquiry.metadata LIKE :supplierProduct', {
              supplierProduct: '%"supplier_product_id"%',
            });
        }),
      )
      .orderBy('inquiry.created_at', 'DESC')
      .take(100)
      .getMany();
    return rows
      .filter((inquiry) => this.isProductSourcingRequest(inquiry))
      .map((inquiry) => this.sanitizeInquiryPartners(inquiry));
  }

  /** Serialize all sourcing transitions on the same inquiry row. */
  private async lockedInquiry(manager: EntityManager, id: string): Promise<Inquiry> {
    const inquiry = await manager.getRepository(Inquiry).findOne({
      where: { id },
      ...(manager.connection.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!inquiry) throw new NotFoundException('Sourcing request not found');
    return inquiry;
  }

  private requireSourcing(inquiry: Inquiry) {
    if (!this.isProductSourcingRequest(inquiry)) {
      throw new BadRequestException('Only product sourcing requests are supported');
    }
  }

  async claimSourcingRequest(orgId: string, userId: string, inquiryId: string): Promise<Inquiry> {
    if (!(await this.canClaimOpenPool(orgId))) {
      throw new BadRequestException('Only active supplier accounts can claim open sourcing requests');
    }
    const staged = await this.inquiryRepo.manager.transaction(async manager => {
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      this.requireSourcing(inquiry);
      if (inquiry.buyer_org_id === orgId) throw new BadRequestException('You cannot claim your own request');
      if (inquiry.supplier_org_id || inquiry.status !== 'pending' || inquiry.metadata?.cancelled) {
        throw new ConflictException('This sourcing request is no longer open for claims');
      }
      inquiry.supplier_org_id = orgId;
      await manager.getRepository(Inquiry).save(inquiry);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: userId, action: 'inquiry.claimed',
        resource_type: 'inquiry', resource_id: inquiryId,
        metadata: { buyer_org_id: inquiry.buyer_org_id, mode: 'open_pool' },
      }, manager);
      return this.notificationService.stageWorkspaceNotification(manager, inquiry.buyer_org_id, {
        type: 'inquiry_claimed', title: 'A supplier picked up your sourcing request',
        body: `${inquiry.subject} is now being reviewed by a supplier.`, priority: 'normal',
        metadata: { inquiry_id: inquiryId, supplier_org_id: orgId, action: '/workspace/connections?tab=products' },
      });
    });
    await this.notificationService.publishStaged([staged]);
    return this.getInquiryDetails(orgId, inquiryId);
  }

  /** Buyers can assign only requests that remain open and unclaimed. */
  async assignSourcingRequest(
    orgId: string, userId: string, inquiryId: string, supplierOrgId: string,
  ): Promise<Inquiry> {
    if (!orgId) throw new ForbiddenException('Missing organization context');
    requireUuid(supplierOrgId, 'supplier_org_id');
    if (supplierOrgId === orgId) throw new BadRequestException('You cannot assign your own organisation');
    const staged = await this.inquiryRepo.manager.transaction(async manager => {
      const supplier = await manager.getRepository(Organization).findOne({ where: { id: supplierOrgId } });
      if (!supplier || supplier.is_active === false) throw new NotFoundException('Supplier organization not found');
      if (String(supplier.type || '').toLowerCase() === 'personal') {
        throw new BadRequestException('Selected account cannot be a supplier');
      }
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      this.requireSourcing(inquiry);
      if (inquiry.buyer_org_id !== orgId) throw new BadRequestException('Only the buyer can assign a supplier');
      if (inquiry.status === 'closed' || inquiry.metadata?.cancelled || inquiry.supplier_org_id) {
        throw new ConflictException('This sourcing request is no longer open for assignment');
      }
      inquiry.supplier_org_id = supplierOrgId;
      await manager.getRepository(Inquiry).save(inquiry);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: userId, action: 'inquiry.supplier_assigned',
        resource_type: 'inquiry', resource_id: inquiryId,
        metadata: { supplier_org_id: supplierOrgId, mode: 'buyer_assignment' },
      }, manager);
      return this.notificationService.stageWorkspaceNotification(manager, supplierOrgId, {
        type: 'inquiry_received', title: 'New sourcing request received',
        body: `${inquiry.subject} is waiting for your response.`, priority: 'normal',
        metadata: { inquiry_id: inquiryId, buyer_org_id: orgId, action: '/workspace/connections?tab=products' },
      });
    });
    await this.notificationService.publishStaged([staged]);
    return this.getInquiryDetails(orgId, inquiryId);
  }

  async decideSourcingRequest(
    orgId: string, userId: string, inquiryId: string,
    decision: 'approved' | 'rejected', feedback?: string,
  ): Promise<Inquiry> {
    if (!['approved', 'rejected'].includes(decision)) throw new BadRequestException('decision must be approved or rejected');
    const result = await this.inquiryRepo.manager.transaction(async manager => {
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      this.requireSourcing(inquiry);
      if (inquiry.buyer_org_id !== orgId) throw new BadRequestException('Only the buyer can decide a sourcing request');
      if (inquiry.metadata?.cancelled || inquiry.metadata?.decision === 'approved') {
        throw new ConflictException('This sourcing request can no longer be decided');
      }
      if (!inquiry.supplier_org_id) throw new BadRequestException('Assign a supplier before deciding');
      const feedbackText = (feedback || '').trim().slice(0, 2000);
      inquiry.metadata = { ...(inquiry.metadata || {}), decision, feedback: feedbackText || null,
        decided_by: userId, decided_at: new Date().toISOString() };
      inquiry.status = decision === 'approved' ? 'closed' : 'responded';
      await manager.getRepository(Inquiry).save(inquiry);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: userId, action: `inquiry.${decision}`,
        resource_type: 'inquiry', resource_id: inquiryId,
        metadata: { supplier_org_id: inquiry.supplier_org_id, feedback: feedbackText || null },
      }, manager);
      const staged = await this.notificationService.stageWorkspaceNotification(manager, inquiry.supplier_org_id, {
        type: `inquiry_${decision}`, title: decision === 'approved' ? 'Sourcing request approved' : 'Sourcing request needs changes',
        body: feedbackText ? feedbackText.slice(0, 160) : `${inquiry.subject} was ${decision} by the buyer.`,
        priority: 'normal', metadata: { inquiry_id: inquiryId, buyer_org_id: orgId, action: '/workspace/connections?tab=products' },
      });
      return { staged };
    });
    await this.notificationService.publishStaged([result.staged]);
    return this.getInquiryDetails(orgId, inquiryId);
  }

  async cancelSourcingRequest(
    orgId: string, userId: string, inquiryId: string, reason?: string,
  ): Promise<Inquiry> {
    const staged = await this.inquiryRepo.manager.transaction(async manager => {
      const inquiry = await this.lockedInquiry(manager, inquiryId);
      this.requireSourcing(inquiry);
      if (inquiry.buyer_org_id !== orgId) throw new BadRequestException('Only the buyer can cancel a sourcing request');
      if (inquiry.metadata?.cancelled) return null;
      if (inquiry.metadata?.decision === 'approved') throw new ConflictException('An approved request cannot be cancelled');
      const note = (reason || '').trim().slice(0, 500);
      inquiry.metadata = { ...(inquiry.metadata || {}), cancelled: true, cancel_reason: note || null,
        cancelled_by: userId, cancelled_at: new Date().toISOString() };
      inquiry.status = 'closed';
      await manager.getRepository(Inquiry).save(inquiry);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: userId, action: 'inquiry.cancelled',
        resource_type: 'inquiry', resource_id: inquiryId,
        metadata: { supplier_org_id: inquiry.supplier_org_id || null, reason: note || null },
      }, manager);
      if (!inquiry.supplier_org_id) return null;
      return this.notificationService.stageWorkspaceNotification(manager, inquiry.supplier_org_id, {
        type: 'inquiry_cancelled', title: 'Sourcing request cancelled',
        body: note ? note.slice(0, 160) : `${inquiry.subject} was cancelled by the buyer.`,
        priority: 'normal', metadata: { inquiry_id: inquiryId, buyer_org_id: orgId, action: '/workspace/connections?tab=products' },
      });
    });
    if (staged) await this.notificationService.publishStaged([staged]);
    return this.getInquiryDetails(orgId, inquiryId);
  }

  // ============================================================
  // Plan CRUD (admin)
  // ============================================================

  private readonly customPlans: Map<
    string,
    {
      id: string;
      name: string;
      price: number;
      currency: string;
      interval: 'monthly' | 'yearly';
      features: string[];
      limits: any;
      is_active: boolean;
    }
  > = new Map();

  async onModuleInit(): Promise<void> {
    try {
      const persisted = await this.planRepo.find();
      for (const plan of persisted) {
        this.customPlans.set(plan.id, {
          id: plan.id,
          name: plan.name,
          price: Number(plan.price),
          currency: plan.currency,
          interval: plan.interval,
          features: Array.isArray(plan.features) ? plan.features : [],
          limits: plan.limits || {},
          is_active: plan.is_active,
        });
      }
      if (persisted.length > 0) {
        this.logger.log(
          `Loaded ${persisted.length} custom subscription plan(s)`,
        );
      }
    } catch (err) {
      this.logger.warn(
        `Could not load persisted subscription plans: ${(err as Error).message}`,
      );
    }
  }

  listAllPlans(): any[] {
    const base = [
      {
        id: 'free',
        name: 'Free',
        price: 0,
        currency: 'INR',
        interval: 'monthly',
        features: PLAN_FEATURES.free,
        limits: PLAN_LIMITS.free,
        is_active: true,
      },
      {
        id: 'premium',
        name: 'Premium',
        price: 2999,
        currency: 'INR',
        interval: 'monthly',
        features: PLAN_FEATURES.premium,
        limits: PLAN_LIMITS.premium,
        is_active: true,
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        price: 24999,
        currency: 'INR',
        interval: 'monthly',
        features: PLAN_FEATURES.enterprise,
        limits: PLAN_LIMITS.enterprise,
        is_active: true,
        // Enterprise is a negotiated engagement: it must never be bought
        // through self-serve checkout. Admins can still grant it manually.
        contact_only: true,
      },
    ];
    return [...base, ...Array.from(this.customPlans.values())];
  }

  async createPlan(plan: {
    id?: string;
    name: string;
    price: number;
    currency?: string;
    interval?: 'monthly' | 'yearly';
    features: string[];
    limits: any;
    is_active?: boolean;
  }): Promise<any> {
    if (!plan.name || !plan.name.trim()) {
      throw new BadRequestException('Plan name is required');
    }
    if (
      plan.price === undefined ||
      plan.price === null ||
      !Number.isFinite(Number(plan.price)) ||
      Number(plan.price) < 0
    ) {
      throw new BadRequestException('A valid non-negative price is required');
    }
    if (plan.interval && !['monthly', 'yearly'].includes(plan.interval)) {
      throw new BadRequestException(
        'interval must be either monthly or yearly',
      );
    }
    if (plan.features !== undefined && !Array.isArray(plan.features)) {
      throw new BadRequestException('features must be an array');
    }
    const planId = (plan.id || '').trim() || uuidv4();
    if (!/^[a-zA-Z0-9_-]{2,50}$/.test(planId)) {
      throw new BadRequestException(
        'Plan id must be 2-50 characters (letters, numbers, dash, underscore)',
      );
    }
    if (
      ['free', 'premium', 'enterprise'].includes(planId) ||
      this.customPlans.has(planId)
    ) {
      throw new BadRequestException(`Plan ${planId} already exists`);
    }
    const newPlan = {
      id: planId,
      name: plan.name.trim(),
      price: Number(plan.price),
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: Array.isArray(plan.features) ? plan.features : [],
      limits: plan.limits || {},
      // Honour the caller's active flag (the admin console sends it); default
      // to active only when it was omitted. Previously this was hard-coded to
      // true, so a plan created as "deactivated" silently went live.
      is_active: plan.is_active !== false,
    };
    await this.planRepo.save(this.planRepo.create(newPlan));
    this.customPlans.set(planId, newPlan);
    return newPlan;
  }

  async updatePlan(
    planId: string,
    updates: Partial<{
      name: string;
      price: number;
      features: string[];
      limits: any;
      is_active: boolean;
      currency: string;
      interval: 'monthly' | 'yearly';
    }>,
  ): Promise<any> {
    if (['free', 'premium', 'enterprise'].includes(planId))
      throw new BadRequestException(
        'Cannot modify base plans via this endpoint',
      );
    const existing = this.customPlans.get(planId);
    if (!existing) throw new NotFoundException(`Plan ${planId} not found`);

    const allowed: Array<keyof typeof existing> = [
      'name',
      'price',
      'currency',
      'interval',
      'features',
      'limits',
      'is_active',
    ];
    for (const key of allowed) {
      if ((updates as any)[key] === undefined) continue;
      if (key === 'price') {
        const price = Number((updates as any).price);
        if (!Number.isFinite(price) || price < 0) {
          throw new BadRequestException(
            'A valid non-negative price is required',
          );
        }
        existing.price = price;
      } else if (key === 'features') {
        if (!Array.isArray((updates as any).features)) {
          throw new BadRequestException('features must be an array');
        }
        existing.features = (updates as any).features;
      } else if (key === 'interval') {
        if (!['monthly', 'yearly'].includes((updates as any).interval)) {
          throw new BadRequestException(
            'interval must be either monthly or yearly',
          );
        }
        existing.interval = (updates as any).interval;
      } else if (key === 'is_active') {
        existing.is_active = Boolean((updates as any).is_active);
      } else {
        (existing as any)[key] = (updates as any)[key];
      }
    }

    await this.planRepo.save(this.planRepo.create(existing));
    this.customPlans.set(planId, existing);
    return existing;
  }

  async deletePlan(planId: string): Promise<boolean> {
    if (['free', 'premium', 'enterprise'].includes(planId))
      throw new BadRequestException('Cannot delete base plans');
    const existed = this.customPlans.delete(planId);
    if (existed) await this.planRepo.delete({ id: planId });
    return existed;
  }

  // ============================================================
  // Plan Switching (Upgrade / Downgrade)
  // ============================================================

  async createRazorpayCheckout(
    orgId: string,
    actorId: string,
    data: { plan_id?: string; interval?: 'monthly' | 'yearly' },
  ): Promise<any> {
    return withSubscriptionCheckoutLock(this.subRepo, orgId,
      manager => this.createRazorpayCheckoutLocked(orgId, actorId, data, manager));
  }

  private async createRazorpayCheckoutLocked(
    orgId: string,
    actorId: string,
    data: { plan_id?: string; interval?: 'monthly' | 'yearly' },
    manager?: EntityManager,
  ): Promise<any> {
    const interval = data.interval === 'yearly' ? 'yearly' : 'monthly';
    const targetPlan = this.getActivePlan(data.plan_id || 'premium');
    if (targetPlan.contact_only) {
      throw new BadRequestException(
        'Enterprise plans are arranged with our sales team. Please use the Contact page.',
      );
    }
    if (Number(targetPlan.price) <= 0) {
      throw new BadRequestException('Free plan does not require checkout');
    }

    const sub = await this.getSubscription(orgId, manager, true);
    const subscriptions = manager?.getRepository(Subscription) ?? this.subRepo;
    if (
      sub.plan === targetPlan.id &&
      sub.status === 'active' &&
      !sub.billing?.cancel_at_period_end
    ) {
      throw new BadRequestException(
        `${targetPlan.name} plan is already active`,
      );
    }

    // Razorpay orders stay payable for ~15 minutes. Creating a second order
    // replaced the first, so paying the earlier one captured money without
    // activating anything. Reuse the live checkout instead of superseding it.
    const livePending = sub.billing?.pending_payment;
    const pendingIsLive =
      Boolean(livePending?.order_id) &&
      String(livePending?.status) === 'created' &&
      (!livePending?.expires_at ||
        new Date(livePending.expires_at).getTime() > Date.now());
    if (pendingIsLive && livePending && livePending.provider !== 'razorpay') {
      // A live PayU (or other provider) checkout must not be silently
      // superseded either — paying that form would capture money unactivated.
      throw new BadRequestException(
        'Another plan checkout is still pending. Complete it or wait for it to expire before starting a different plan.',
      );
    }
    if (
      livePending?.order_id &&
      livePending.provider === 'razorpay' &&
      livePending.order_id.startsWith('order_') &&
      String(livePending.status) === 'created' &&
      (!livePending.expires_at ||
        new Date(livePending.expires_at).getTime() > Date.now())
    ) {
      if (
        livePending.plan_id === targetPlan.id &&
        livePending.interval === interval
      ) {
        return {
          provider: 'razorpay',
          key_id: this.paymentGatewayService.getRazorpayCheckoutKey(),
          order_id: livePending.order_id,
          amount: livePending.amount_subunits,
          display_amount: livePending.amount,
          currency: livePending.currency,
          name: 'IndNetGlobal',
          description: `${targetPlan.name} ${interval} subscription`,
          reused: true,
          plan: { id: targetPlan.id, name: targetPlan.name, interval },
        };
      }
      throw new BadRequestException(
        'Another plan checkout is still pending. Complete it or wait for it to expire before starting a different plan.',
      );
    }

    const amount = this.getPlanAmount(targetPlan, interval);
    const order = await this.paymentGatewayService.createOrder(
      orgId,
      {
        provider: 'razorpay',
        amount,
        currency: targetPlan.currency,
        metadata: {
          purpose: 'subscription',
          plan_id: targetPlan.id,
          interval,
        },
      },
      actorId,
      manager,
    );

    const amountSubunits = Number(
      order.metadata?.amount_subunits || amount * 100,
    );
    sub.billing = {
      ...(sub.billing || {
        plan_id: sub.plan,
        amount: 0,
        currency: targetPlan.currency,
        interval,
        next_billing_date: '',
      }),
      pending_payment: {
        provider: 'razorpay',
        order_id: order.order_id,
        amount,
        amount_subunits: amountSubunits,
        currency: targetPlan.currency,
        plan_id: targetPlan.id,
        interval,
        receipt: order.metadata?.receipt,
        status: 'created',
        created_at: new Date().toISOString(),
        expires_at: order.expires_at,
      },
    };
    await subscriptions.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.razorpay_checkout_created',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: {
        plan: targetPlan.id,
        interval,
        amount,
        currency: targetPlan.currency,
        order_id: order.order_id,
      },
    }, manager);

    return {
      provider: 'razorpay',
      key_id: this.paymentGatewayService.getRazorpayCheckoutKey(),
      order_id: order.order_id,
      amount: amountSubunits,
      display_amount: amount,
      currency: targetPlan.currency,
      name: 'IndNetGlobal',
      description: `${targetPlan.name} ${interval} subscription`,
      plan: {
        id: targetPlan.id,
        name: targetPlan.name,
        interval,
      },
    };
  }

  async verifyRazorpayCheckout(
    orgId: string,
    actorId: string,
    data: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    },
  ): Promise<{ subscription: Subscription; payment: any }> {
    if (
      !data.razorpay_order_id ||
      !data.razorpay_payment_id ||
      !data.razorpay_signature
    ) {
      throw new BadRequestException('Razorpay payment response is incomplete');
    }

    const sub = await this.getSubscription(orgId);
    const pendingPayment = sub.billing?.pending_payment;
    const lastPayment = sub.billing?.last_payment;
    if (lastPayment?.provider === 'razorpay' &&
      lastPayment.order_id === data.razorpay_order_id &&
      lastPayment.payment_id === data.razorpay_payment_id &&
      this.paymentGatewayService.verifyRazorpayPaymentSignature(
        data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature,
      )) {
      return { subscription: sub, payment: lastPayment };
    }
    if (!pendingPayment || pendingPayment.order_id !== data.razorpay_order_id) {
      throw new BadRequestException('No matching pending Razorpay order found');
    }
    if (
      pendingPayment.expires_at &&
      new Date(pendingPayment.expires_at).getTime() < Date.now()
    ) {
      pendingPayment.status = 'failed';
      this.setPendingPayment(sub, pendingPayment);
      await this.subRepo.save(sub);
      throw new BadRequestException(
        'Payment order expired. Start checkout again.',
      );
    }

    const validSignature =
      this.paymentGatewayService.verifyRazorpayPaymentSignature(
        data.razorpay_order_id,
        data.razorpay_payment_id,
        data.razorpay_signature,
      );
    if (!validSignature) {
      // Do not mark pendingPayment as 'failed' on an unverified client payload;
      // otherwise a forged request could invalidate an in-flight genuine payment.
      this.logger.warn(
        `Invalid Razorpay checkout signature ignored for org ${orgId}, order ${data.razorpay_order_id}`,
      );
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'subscription.razorpay_signature_failed',
        resource_type: 'subscription',
        resource_id: sub.id,
        metadata: {
          order_id: data.razorpay_order_id,
          payment_id: data.razorpay_payment_id,
        },
      });
      throw new BadRequestException('Razorpay payment verification failed');
    }

    let payment = await this.paymentGatewayService.fetchRazorpayPayment(
      data.razorpay_payment_id,
    );
    if (payment.order_id && payment.order_id !== data.razorpay_order_id) {
      throw new BadRequestException(
        'Razorpay payment does not match the order',
      );
    }
    if (Number(payment.amount) !== Number(pendingPayment.amount_subunits)) {
      throw new BadRequestException('Razorpay payment amount mismatch');
    }
    if (
      String(payment.currency || '').toUpperCase() !==
      String(pendingPayment.currency).toUpperCase()
    ) {
      throw new BadRequestException('Razorpay payment currency mismatch');
    }
    if (payment.status === 'authorized') {
      payment = await this.paymentGatewayService.captureRazorpayPayment(
        data.razorpay_payment_id,
        pendingPayment.amount_subunits,
        pendingPayment.currency,
      );
    }
    if (payment.status !== 'captured') {
      throw new BadRequestException('Razorpay payment has not been captured');
    }

    const targetPlan = this.getActivePlan(pendingPayment.plan_id);
    const subscription = await this.activatePaidSubscription(sub, targetPlan, {
      interval: pendingPayment.interval,
      order_id: data.razorpay_order_id,
      payment_id: data.razorpay_payment_id,
      amount: pendingPayment.amount,
      amount_subunits: pendingPayment.amount_subunits,
      currency: pendingPayment.currency,
      status: payment.status,
      actor_user_id: actorId,
    });

    return {
      subscription,
      payment: {
        provider: 'razorpay',
        order_id: data.razorpay_order_id,
        payment_id: data.razorpay_payment_id,
        amount: pendingPayment.amount,
        currency: pendingPayment.currency,
        status: payment.status,
      },
    };
  }

  async handleRazorpayWebhook(
    rawPayload: string,
    signature: string,
    eventId?: string,
  ): Promise<{ received: boolean }> {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret)
      throw new BadRequestException('Razorpay webhook is not configured');
    const valid = await this.paymentGatewayService.verifyWebhookSignature(
      'razorpay',
      rawPayload,
      signature,
      secret,
    );
    if (!valid)
      throw new BadRequestException('Invalid Razorpay webhook signature');

    let payload: any;
    try {
      payload = JSON.parse(rawPayload);
    } catch {
      throw new BadRequestException('Invalid Razorpay webhook payload');
    }

    // Refunds have their own durable ledger and idempotent final-state handling.
    if (payload?.event === 'refund.processed' || payload?.event === 'refund.failed') {
      await this.paymentGatewayService.handleVerifiedRazorpayRefund(payload);
      return { received: true };
    }

    const payment = payload?.payload?.payment?.entity;
    const orderId = payment?.order_id;
    const orgId = payment?.notes?.org_id;

    // Durable idempotency: Razorpay can deliver the same event more than once.
    // The unique event id makes the second delivery a no-op; a failed attempt
    // removes its receipt so the provider's retry is processed normally.
    const eventKey = String(
      eventId ||
        `${payload?.event || 'razorpay.event'}:${
          payment?.id || orderId || 'unknown'
        }`,
    )
      .trim()
      .slice(0, 200);
    const receipt = await claimWebhookReceipt(this.webhookEventRepo, {
      event_id: eventKey,
      event_type: payload?.event || null,
      order_id: orderId || null,
      payment_id: payment?.id || null,
    });
    if ('duplicate' in receipt) return { received: true };

    try {
      if (payload?.event === 'payment.captured' && orgId && orderId) {
        const sub = await this.getSubscription(orgId);
        const pendingPayment = sub.billing?.pending_payment;
        const alreadyApplied =
          sub.billing?.last_payment?.payment_id === payment.id;
        if (pendingPayment?.order_id === orderId && !alreadyApplied &&
          (!payment.id || payment.status !== 'captured' ||
            Number(payment.amount) !== Number(pendingPayment.amount_subunits) ||
            String(payment.currency || '').toUpperCase() !== pendingPayment.currency.toUpperCase())) {
          throw new BadRequestException('Captured payment does not match the subscription checkout');
        }
        if (
          pendingPayment?.order_id === orderId &&
          !alreadyApplied &&
          Number(payment.amount) === Number(pendingPayment.amount_subunits)
        ) {
          const targetPlan = this.getActivePlan(pendingPayment.plan_id);
          await this.activatePaidSubscription(sub, targetPlan, {
            interval: pendingPayment.interval,
            order_id: orderId,
            payment_id: payment.id,
            amount: pendingPayment.amount,
            amount_subunits: pendingPayment.amount_subunits,
            currency: pendingPayment.currency,
            status: payment.status,
          });
        }
        await this.auditService.log({
          organization_id: orgId,
          action: 'subscription.razorpay_webhook_received',
          resource_type: 'razorpay_webhook',
          resource_id: eventId || payment.id || orderId,
          metadata: {
            event: payload.event,
            order_id: orderId,
            payment_id: payment.id,
            status: payment.status,
          },
        });
      }

      await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'processed');
    } catch (error) {
      await this.webhookEventRepo
        .delete({ id: receipt.id, status: 'processing' })
        .catch(() => undefined);
      throw error;
    }

    return { received: true };
  }

  async createPayUCheckout(
    orgId: string,
    actorId: string,
    data: {
      plan_id?: string;
      interval?: 'monthly' | 'yearly';
      customer_name?: string;
      customer_email?: string;
      customer_phone?: string;
      surl?: string;
      furl?: string;
    },
  ): Promise<any> {
    return withSubscriptionCheckoutLock(this.subRepo, orgId,
      manager => this.createPayUCheckoutLocked(orgId, actorId, data, manager));
  }

  private async createPayUCheckoutLocked(
    orgId: string,
    actorId: string,
    data: {
      plan_id?: string;
      interval?: 'monthly' | 'yearly';
      customer_name?: string;
      customer_email?: string;
      customer_phone?: string;
      surl?: string;
      furl?: string;
    },
    manager?: EntityManager,
  ): Promise<any> {
    const interval = data.interval === 'yearly' ? 'yearly' : 'monthly';
    const targetPlan = this.getActivePlan(data.plan_id || 'premium');
    if ((targetPlan.currency || 'INR').toUpperCase() !== 'INR')
      throw new BadRequestException('PayU checkout requires an INR plan');
    if (targetPlan.contact_only) {
      throw new BadRequestException(
        'Enterprise plans are arranged with our sales team. Please use the Contact page.',
      );
    }
    if (Number(targetPlan.price) <= 0) {
      throw new BadRequestException('Free plan does not require checkout');
    }

    const sub = await this.getSubscription(orgId, manager, true);
    const subscriptions = manager?.getRepository(Subscription) ?? this.subRepo;
    if (
      sub.plan === targetPlan.id &&
      sub.status === 'active' &&
      !sub.billing?.cancel_at_period_end
    ) {
      throw new BadRequestException(
        `${targetPlan.name} plan is already active`,
      );
    }

    // A PayU hosted-checkout form stays payable until the order expires.
    // Creating a second checkout replaced the first, so paying the earlier
    // form captured money without activating anything (the webhook matches
    // billing.pending_payment.order_id). Reuse the live checkout instead.
    const livePending = sub.billing?.pending_payment;
    const pendingIsLive =
      Boolean(livePending?.order_id) &&
      String(livePending?.status) === 'created' &&
      (!livePending?.expires_at ||
        new Date(livePending.expires_at).getTime() > Date.now());
    if (pendingIsLive && livePending) {
      if (livePending.provider !== 'payu') {
        throw new BadRequestException(
          'Another plan checkout is still pending. Complete it or wait for it to expire before starting a different plan.',
        );
      }
      const existing = await this.paymentGatewayService.getOrderForCheckout(
        orgId,
        livePending.order_id,
        manager,
      );
      if (existing?.status === 'captured') {
        throw new BadRequestException(
          'A payment for the pending checkout was already received. Plan activation is in progress — refresh the page in a moment.',
        );
      }
      if (
        existing &&
        (existing.status === 'created' || existing.status === 'pending') &&
        existing.metadata?.hash
      ) {
        if (
          livePending.plan_id === targetPlan.id &&
          livePending.interval === interval
        ) {
          return this.buildPayUCheckoutResponse(
            existing,
            targetPlan,
            interval,
            true,
          );
        }
        throw new BadRequestException(
          'Another plan checkout is still pending. Complete it or wait for it to expire before starting a different plan.',
        );
      }
      // The previous order failed, was cancelled or vanished: allow a new one.
    }

    const amount = this.getPlanAmount(targetPlan, interval);
    const order = await this.paymentGatewayService.createOrder(
      orgId,
      {
        provider: 'payu',
        amount,
        currency: targetPlan.currency || 'INR',
        customer_email: data.customer_email,
        customer_phone: data.customer_phone,
        metadata: {
          purpose: 'subscription',
          plan_id: targetPlan.id,
          interval,
          firstname: data.customer_name || 'Customer',
          email: data.customer_email,
          phone: data.customer_phone,
          productinfo: `IndNet_${targetPlan.id}_Plan`,
          surl: data.surl,
          furl: data.furl,
        },
      },
      actorId,
      manager,
    );

    const amountSubunits = Math.round(amount * 100);
    sub.billing = {
      ...(sub.billing || {
        plan_id: sub.plan,
        amount: 0,
        currency: targetPlan.currency || 'INR',
        interval,
        next_billing_date: '',
      }),
      pending_payment: {
        provider: 'payu',
        order_id: order.order_id,
        amount,
        amount_subunits: amountSubunits,
        currency: targetPlan.currency || 'INR',
        plan_id: targetPlan.id,
        interval,
        status: 'created',
        created_at: new Date().toISOString(),
        expires_at: order.expires_at,
      },
    };
    await subscriptions.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.payu_checkout_created',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: {
        plan: targetPlan.id,
        interval,
        amount,
        currency: targetPlan.currency,
        order_id: order.order_id,
      },
    }, manager);

    // createOrder sanitizes tenant-facing metadata; the signed hosted-checkout
    // form fields are fetched server-side and only ever sent to the payer's
    // browser as the PayU form POST.
    const rawOrder = await this.paymentGatewayService.getOrderForCheckout(
      orgId,
      order.order_id,
      manager,
    );
    return this.buildPayUCheckoutResponse(
      rawOrder || order,
      targetPlan,
      interval,
    );
  }

  private buildPayUCheckoutResponse(
    order: {
      order_id: string;
      amount: number;
      metadata?: Record<string, any>;
    },
    targetPlan: { id: string; name: string },
    interval: 'monthly' | 'yearly',
    reused = false,
  ): any {
    const isTest =
      String(
        process.env.PAYU_ENV ||
          (process.env.NODE_ENV === 'production' ? 'prod' : 'test'),
      ).toLowerCase() === 'test';
    return {
      provider: 'payu',
      order_id: order.order_id,
      action_url:
        order.metadata?.action_url ||
        (isTest
          ? 'https://test.payu.in/_payment'
          : 'https://secure.payu.in/_payment'),
      params: {
        key: order.metadata?.key,
        txnid: order.order_id,
        amount: Number(order.amount).toFixed(2),
        productinfo: order.metadata?.productinfo,
        firstname: order.metadata?.firstname,
        email: order.metadata?.email,
        phone: order.metadata?.phone,
        surl: subscriptionPayUCallback(order.metadata?.surl),
        furl: subscriptionPayUCallback(order.metadata?.surl),
        hash: order.metadata?.hash,
        udf1: order.metadata?.udf1 || '',
        udf2: order.metadata?.udf2 || '',
        udf3: order.metadata?.udf3 || '',
        udf4: '',
        udf5: '',
      },
      ...(reused ? { reused: true } : {}),
      plan: { id: targetPlan.id, name: targetPlan.name, interval },
    };
  }

  async handlePayUWebhook(
    payload: any,
  ): Promise<{ status: string; message?: string }> {
    const salt = process.env.PAYU_MERCHANT_SALT;
    if (!salt) {
      throw new BadRequestException(
        'PayU merchant credentials are not configured',
      );
    }

    const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
    const receivedHash = data.hash || data.signature;
    if (!receivedHash) {
      throw new BadRequestException('Missing PayU hash signature');
    }

    const valid = this.paymentGatewayService.verifyPayUWebhookHash(
      data,
      receivedHash,
      salt,
    );
    if (!valid) {
      throw new BadRequestException('Invalid PayU webhook signature');
    }

    const orderId = data.txnid;
    const paymentId = data.mihpayid || data.txnid;
    const orgId = data.udf1;
    const status = String(data.status || '').toLowerCase();

    // Durable idempotency receipt
    const eventKey = `payu:${paymentId || orderId}:${status}`.slice(0, 200);
    const receipt = await claimWebhookReceipt(this.webhookEventRepo, {
      event_id: eventKey,
      event_type: `payu.payment.${status}`,
      order_id: orderId || null,
      payment_id: paymentId || null,
    });
    if ('duplicate' in receipt) {
      return receipt.duplicate === 'rejected'
        ? { status: 'rejected', message: 'PayU amount does not match the pending payment' }
        : { status: 'success', message: 'Event already processed' };
    }

    try {
      if (status === 'success' && (!orderId || !paymentId)) {
        await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'rejected');
        return { status: 'rejected', message: 'PayU payment reference is missing' };
      }
      if (orderId) {
        await this.paymentGatewayService.handlePayUWebhookStatus(
          orderId,
          status,
          data,
          orgId,
        );
      }

      if (status === 'success' && !orgId) {
        await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'rejected');
        return { status: 'rejected', message: 'PayU subscription workspace is missing' };
      }
      if (status === 'success' && orgId) {
        const sub = await this.subRepo.findOne({ where: { organization_id: orgId } });
        if (!sub) {
          await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'rejected');
          return { status: 'rejected', message: 'PayU subscription workspace was not found' };
        }
        if (sub) {
          const pendingPayment = sub.billing?.pending_payment;
          const alreadyApplied =
            sub.billing?.last_payment?.payment_id === paymentId &&
            sub.billing?.last_payment?.order_id === orderId &&
            sub.billing?.last_payment?.provider === 'payu';
          if (!alreadyApplied && (pendingPayment?.order_id !== orderId || pendingPayment?.provider !== 'payu')) {
            await this.auditService.log({ organization_id: orgId, action: 'subscription.payu_unmatched_payment',
              resource_type: 'payu_webhook', resource_id: paymentId || orderId,
              metadata: { order_id: orderId, payment_id: paymentId } });
            await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'rejected');
            return { status: 'rejected', message: 'PayU payment does not match the pending subscription' };
          }
          if (pendingPayment?.order_id === orderId && !alreadyApplied) {
            // The signed amount must match what the server quoted. PayU signs
            // the payload, but a provider-side or checkout manipulation should
            // never activate a larger plan for a smaller payment.
            const expectedAmount = Number(pendingPayment.amount);
            if (!matchesPayUAmount(data.amount, expectedAmount, pendingPayment.amount_subunits)) {
              await this.auditService.log({
                organization_id: orgId,
                action: 'subscription.payu_webhook_amount_mismatch',
                resource_type: 'payu_webhook',
                resource_id: paymentId || orderId,
                metadata: {
                  status,
                  order_id: orderId,
                  paid_amount: data.amount,
                  expected_amount: pendingPayment.amount,
                },
              });
              await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'rejected');
              // A distinct status so the browser-return handler never reports
              // `payment=success` for a rejected (amount-mismatched) payment.
              return {
                status: 'rejected',
                message: 'PayU amount does not match the pending payment',
              };
            }

            const planId = pendingPayment.plan_id || data.udf3 || 'premium';
            const targetPlan = this.getActivePlan(planId);
            await this.activatePaidSubscription(sub, targetPlan, {
              interval: pendingPayment.interval || 'monthly',
              order_id: orderId,
              payment_id: paymentId,
              amount: expectedAmount,
              amount_subunits:
                pendingPayment.amount_subunits ||
                Math.round(expectedAmount * 100),
              currency: 'INR',
              status: 'captured',
              provider: 'payu',
            });
          }
        }

        await this.auditService.log({
          organization_id: orgId,
          action: 'subscription.payu_webhook_received',
          resource_type: 'payu_webhook',
          resource_id: paymentId || orderId,
          metadata: {
            status,
            order_id: orderId,
            payment_id: paymentId,
            amount: data.amount,
          },
        });
      } else if ((status === 'failure' || status === 'failed') && orgId) {
        await this.auditService.log({
          organization_id: orgId,
          action: 'subscription.payu_webhook_failed',
          resource_type: 'payu_webhook',
          resource_id: paymentId || orderId,
          metadata: {
            status,
            order_id: orderId,
            error_message: data.error_Message || data.error,
          },
        });
      }

      await completeWebhookReceipt(this.webhookEventRepo, receipt.id, 'processed');
    } catch (error) {
      await this.webhookEventRepo
        .delete({ id: receipt.id, status: 'processing' })
        .catch(() => undefined);
      throw error;
    }

    return { status: 'success' };
  }

  /**
   * Verify the PayU browser return (surl/furl) response server-side.
   *
   * PayU hosted checkout posts the signed payment result back to the browser
   * return URL; a separate server webhook is optional and frequently not
   * configured. The frontend callback forwards that signed payload here so the
   * plan activates reliably without ever exposing the merchant salt to the
   * browser. This reuses the same hash verification, amount guard and
   * idempotency receipt as the webhook, so calling both is safe.
   */
  async verifyPayUBrowserResponse(payload: any): Promise<{
    status: string;
    verified: boolean;
    message?: string;
  }> {
    let data: any;
    try {
      data = typeof payload === 'string' ? JSON.parse(payload) : payload || {};
    } catch {
      return { status: 'failed', verified: false, message: 'Invalid payload' };
    }
    const status = String(data.status || '').toLowerCase();
    if (!data.hash && !data.signature) {
      return {
        status: status || 'unknown',
        verified: false,
        message: 'Missing PayU signature',
      };
    }
    try {
      const result = await this.handlePayUWebhook(data);
      // handlePayUWebhook can acknowledge PayU while refusing to activate (for
      // example an amount mismatch, reported as status "rejected"). The browser
      // callback must not turn that acknowledgement into a verified success.
      const rejected =
        result.status === 'rejected' ||
        /does not match|rejected/i.test(result.message || '');
      return {
        status: rejected
          ? 'failed'
          : status === 'success'
            ? 'success'
            : status || 'failed',
        verified: !rejected,
        message: result.message,
      };
    } catch (error) {
      return {
        status: 'failed',
        verified: false,
        message: (error as Error)?.message || 'PayU verification failed',
      };
    }
  }

  private setPendingPayment(
    sub: Subscription,
    pendingPayment: NonNullable<Subscription['billing']>['pending_payment'],
  ): void {
    const current = sub.billing;
    sub.billing = {
      plan_id: current?.plan_id || sub.plan,
      amount: current?.amount || pendingPayment?.amount || 0,
      currency: current?.currency || pendingPayment?.currency || 'INR',
      interval: current?.interval || pendingPayment?.interval || 'monthly',
      next_billing_date: current?.next_billing_date || '',
      purchased_at: current?.purchased_at,
      current_period_start: current?.current_period_start,
      current_period_end: current?.current_period_end,
      paid_until: current?.paid_until,
      trial_end: current?.trial_end,
      cancel_at_period_end: current?.cancel_at_period_end,
      cancelled_at: current?.cancelled_at,
      last_payment: current?.last_payment,
      pending_payment: pendingPayment,
    };
  }

  private getActivePlan(planId: string): any {
    const plan = this.listAllPlans().find((p) => p.id === planId);
    if (!plan || !plan.is_active) {
      throw new NotFoundException(`Plan ${planId} not found`);
    }
    return plan;
  }

  private getPlanAmount(
    plan: { price: number },
    interval: 'monthly' | 'yearly',
  ): number {
    return interval === 'yearly'
      ? Math.round(Number(plan.price) * 10)
      : Number(plan.price);
  }

  private async activatePaidSubscription(
    sub: Subscription,
    plan: any,
    payment: {
      interval: 'monthly' | 'yearly';
      order_id: string;
      payment_id: string;
      amount: number;
      amount_subunits: number;
      currency: string;
      status: string;
      actor_user_id?: string;
      provider?: 'razorpay' | 'payu';
    },
  ): Promise<Subscription> {
    const provider = payment.provider || 'razorpay';
    const result = await this.subRepo.manager.transaction(async manager => {
      const subscriptions = manager.getRepository(Subscription);
      const receipts = manager.getRepository(SubscriptionPayment);
      const current = await subscriptions.findOne({
        where: { id: sub.id, organization_id: sub.organization_id },
        ...(manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!current) throw new NotFoundException('Subscription not found');
      const existing = await receipts.findOne({
        where: [{ provider, payment_id: payment.payment_id }, { provider, order_id: payment.order_id }],
      });
      if (existing) {
        if (existing.organization_id !== current.organization_id ||
          existing.subscription_id !== current.id || existing.payment_id !== payment.payment_id ||
          existing.order_id !== payment.order_id || existing.amount_subunits !== payment.amount_subunits ||
          existing.currency !== payment.currency) {
          throw new ConflictException('Payment is already associated with another checkout');
        }
        return current;
      }
      const pending = current.billing?.pending_payment;
      if (!pending || pending.provider !== provider || pending.order_id !== payment.order_id ||
        pending.plan_id !== plan.id || pending.interval !== payment.interval ||
        Number(pending.amount_subunits) !== Number(payment.amount_subunits) ||
        pending.currency !== payment.currency) {
        throw new ConflictException('Payment no longer matches the pending subscription checkout');
      }
      const now = new Date();
      const periodStart = this.toDateOnly(now);
      const periodEnd = this.toDateOnly(this.computeNextBillingDate(payment.interval, now));
      await receipts.save(receipts.create({
        organization_id: current.organization_id, subscription_id: current.id, provider,
        order_id: payment.order_id, payment_id: payment.payment_id, plan_id: plan.id,
        interval: payment.interval, amount_subunits: payment.amount_subunits,
        currency: payment.currency, period_start: periodStart, period_end: periodEnd,
        actor_user_id: payment.actor_user_id || null,
      }));
      current.plan = plan.id;
      current.status = 'active';
      current.start_date = periodStart;
      current.end_date = periodEnd;
      current.features = plan.features;
      current.limits = plan.limits;
      current.billing = {
        plan_id: plan.id, amount: payment.amount, currency: payment.currency,
        interval: payment.interval, next_billing_date: periodEnd, purchased_at: now.toISOString(),
        current_period_start: periodStart, current_period_end: periodEnd, paid_until: periodEnd,
        last_payment: {
          provider, order_id: payment.order_id, payment_id: payment.payment_id,
          amount: payment.amount, amount_subunits: payment.amount_subunits,
          currency: payment.currency, status: payment.status, paid_at: now.toISOString(),
        },
      };
      const saved = await subscriptions.save(current);
      await this.auditService.log({
        organization_id: saved.organization_id,
        actor_user_id: payment.actor_user_id,
        action: `subscription.${provider}_payment_verified`,
        resource_type: 'subscription',
        resource_id: saved.id,
        metadata: {
          plan: plan.id,
          interval: payment.interval,
          order_id: payment.order_id,
          payment_id: payment.payment_id,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
        },
      }, manager);
      return saved;
    });
    return result;
  }

  async getPaymentHistory(orgId: string, offset = 0): Promise<{ payments: any[]; next_offset: number | null }> {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
      throw new BadRequestException('Invalid payment history offset');
    const receipts = await this.subRepo.manager.getRepository(SubscriptionPayment).find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC', id: 'DESC' },
      skip: offset, take: 51,
    });
    return { payments: receipts.slice(0, 50).map(receipt => ({
      id: receipt.id,
      order_id: receipt.order_id, payment_id: receipt.payment_id, provider: receipt.provider,
      plan_id: receipt.plan_id, interval: receipt.interval, amount: receipt.amount_subunits / 100,
      currency: receipt.currency, status: 'captured', created_at: receipt.created_at,
      period_start: receipt.period_start, period_end: receipt.period_end,
    })), next_offset: receipts.length > 50 ? offset + 50 : null };
  }

  async getPaymentReceipt(orgId: string, id: string) {
    if (!orgId) throw new ForbiddenException('Workspace required');
    const receipt = await this.subRepo.manager.getRepository(SubscriptionPayment)
      .findOne({ where: { id, organization_id: orgId } });
    if (!receipt) throw new NotFoundException('Payment receipt not found');
    const amount = BigInt(receipt.amount_subunits);
    return {
      id: receipt.id, organization_id: receipt.organization_id, provider: receipt.provider,
      order_id: receipt.order_id, payment_id: receipt.payment_id, plan_id: receipt.plan_id,
      interval: receipt.interval, currency: receipt.currency, status: 'captured',
      amount: (amount / 100n).toString() + '.' + (amount % 100n).toString().padStart(2, '0'),
      period_start: receipt.period_start, period_end: receipt.period_end, recorded_at: receipt.created_at,
    };
  }

  async switchPlan(
    orgId: string,
    newPlanId: string,
    interval: 'monthly' | 'yearly' = 'monthly',
    actorId?: string,
  ): Promise<{
    subscription: Subscription;
    proration_credit: number;
    amount_due: number;
  }> {
    const sub = await this.getSubscription(orgId);
    const allPlans = this.listAllPlans();
    // Deactivated plans must not be selectable, even when the caller knows the
    // plan id. `getActivePlan` throws a 404 for missing/inactive plans.
    const targetPlan = this.getActivePlan(newPlanId);
    if (targetPlan.contact_only) {
      throw new BadRequestException(
        'Enterprise plans are arranged with our sales team. Please use the Contact page.',
      );
    }
    if (Number(targetPlan.price) > 0) {
      throw new BadRequestException(
        'Paid plans require Razorpay checkout. Use POST /api/v1/subscription/checkout/razorpay.',
      );
    }
    const oldPlan = allPlans.find((p) => p.id === sub.plan);
    const proration_credit = oldPlan
      ? this.calculateProration(sub, oldPlan.price)
      : 0;
    const amount_due = Math.max(0, targetPlan.price - proration_credit);
    sub.plan = newPlanId;
    sub.status = 'active';
    sub.start_date = new Date().toISOString().split('T')[0];
    sub.end_date = null;
    sub.features = targetPlan.features;
    sub.limits = targetPlan.limits;
    sub.billing = this.createFreeBilling(undefined, interval);
    await this.subRepo.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.switch_plan',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: {
        from: oldPlan?.id,
        to: newPlanId,
        proration_credit,
        amount_due,
      },
    });
    return { subscription: sub, proration_credit, amount_due };
  }

  private calculateProration(sub: Subscription, oldPlanPrice: number): number {
    if (!sub.end_date) return 0;
    const endDate = new Date(sub.end_date);
    const today = new Date();
    if (endDate <= today) return 0;
    const totalDays = 30;
    const remainingDays = Math.max(
      0,
      Math.ceil((endDate.getTime() - today.getTime()) / 86400000),
    );
    return Math.round((oldPlanPrice * remainingDays) / totalDays);
  }

  private computeNextBillingDate(
    interval: 'monthly' | 'yearly',
    baseDate = new Date(),
  ): Date {
    const d = new Date(baseDate);
    if (interval === 'monthly') d.setMonth(d.getMonth() + 1);
    else d.setFullYear(d.getFullYear() + 1);
    return d;
  }

  private toDateOnly(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  // ============================================================
  // Cancel / Resume
  // ============================================================

  async cancelSubscription(
    orgId: string,
    immediately: boolean = false,
    actorId?: string,
  ): Promise<Subscription> {
    const sub = await this.getSubscription(orgId);
    if (sub.status === 'cancelled') return sub;
    if (sub.plan === 'free') {
      return sub;
    }
    if (!this.hasValidPaidEntitlement(sub)) {
      sub.plan = 'free';
      sub.status = 'active';
      sub.end_date = null;
      sub.features = PLAN_FEATURES.free;
      sub.limits = PLAN_LIMITS.free;
      sub.billing = this.createFreeBilling();
      await this.subRepo.save(sub);
      return sub;
    }
    if (immediately) {
      sub.status = 'cancelled';
      sub.plan = 'free';
      sub.end_date = null;
      sub.features = PLAN_FEATURES.free;
      sub.limits = PLAN_LIMITS.free;
      sub.billing = this.createFreeBilling();
    } else {
      sub.billing = {
        ...(sub.billing || {
          plan_id: sub.plan,
          amount: 0,
          currency: 'INR',
          interval: 'monthly',
          next_billing_date: '',
        }),
        cancel_at_period_end: true,
        cancelled_at: new Date().toISOString(),
      };
    }
    await this.subRepo.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.cancel',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: { immediately },
    });
    return sub;
  }

  async resumeSubscription(
    orgId: string,
    actorId?: string,
  ): Promise<Subscription> {
    const sub = await this.getSubscription(orgId);
    if (sub.billing && sub.billing.cancel_at_period_end) {
      sub.billing.cancel_at_period_end = false;
      sub.billing.cancelled_at = undefined;
    }
    sub.status = 'active';
    await this.subRepo.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.resume',
      resource_type: 'subscription',
      resource_id: sub.id,
    });
    return sub;
  }

  // ============================================================
  // Usage Metering
  // ============================================================

  async getUsage(
    orgId: string,
  ): Promise<{ usage: any; limits: any; utilization: Record<string, number> }> {
    const sub = await this.getSubscription(orgId);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [products, teamMembers, inquiries, storageMb] =
      await Promise.all([
        this.productRepo.count({
          where: { organization_id: orgId, is_active: true },
        }),
        // Seats mirror EntitlementsService: every member of the org occupies
        // a seat regardless of profile status.
        this.userRepo.count({ where: { organization_id: orgId } }),
        this.inquiryRepo
          .createQueryBuilder('inquiry')
          .where('inquiry.buyer_org_id = :orgId', { orgId })
          .andWhere('inquiry.created_at >= :monthStart', { monthStart })
          .getCount(),
        workspaceStorageMb(this.documentRepo.manager, orgId),
      ]);
    const usage = {
      ...(sub.usage || {}),
      products,
      inquiries,
      team_members: teamMembers,
      storage_mb: Math.ceil(storageMb),
      last_reset: new Date(),
    };
    const limits =
      orgId === PLATFORM_ORGANIZATION_ID
        ? PLAN_LIMITS.enterprise
        : sub.limits || PLAN_LIMITS.free;
    const utilization: Record<string, number> = {};
    for (const key of ['products', 'inquiries', 'team_members', 'storage_mb']) {
      const u = (usage as any)[key] || 0;
      const l = limits[`max_${key}`];
      utilization[key] = l > 0 ? Math.round((u / l) * 100) : 0;
    }
    return { usage, limits, utilization };
  }

  async incrementUsage(
    orgId: string,
    resource: 'products' | 'inquiries' | 'team_members' | 'storage_mb',
    amount: number = 1,
  ): Promise<{ usage: any; limit_exceeded: boolean }> {
    const allowedResources = [
      'products',
      'inquiries',
      'team_members',
      'storage_mb',
    ];
    if (!allowedResources.includes(resource)) {
      throw new BadRequestException(
        `Unknown usage resource. Allowed: ${allowedResources.join(', ')}`,
      );
    }
    const delta = Number(amount);
    if (!Number.isFinite(delta) || delta <= 0 || delta > 10000) {
      throw new BadRequestException(
        'Usage increment must be between 0 and 10000',
      );
    }
    const sub = await this.getSubscription(orgId);
    if (!sub.usage)
      sub.usage = {
        products: 0,
        inquiries: 0,
        team_members: 0,
        storage_mb: 0,
        last_reset: new Date(),
      };
    (sub.usage as any)[resource] = ((sub.usage as any)[resource] || 0) + delta;
    const limit = (sub.limits as any)[`max_${resource}`];
    const limit_exceeded = limit > 0 && (sub.usage as any)[resource] > limit;
    await this.subRepo.save(sub);
    return { usage: sub.usage, limit_exceeded };
  }

  async resetUsage(orgId: string): Promise<Subscription> {
    const sub = await this.getSubscription(orgId);
    sub.usage = {
      products: 0,
      inquiries: 0,
      team_members: 0,
      storage_mb: 0,
      last_reset: new Date(),
    };
    return this.subRepo.save(sub);
  }

  async checkResourceLimit(
    orgId: string,
    resource: 'products' | 'inquiries' | 'team_members' | 'storage_mb',
  ): Promise<{
    allowed: boolean;
    current: number;
    limit: number;
    remaining: number;
  }> {
    if (!['products', 'inquiries', 'team_members', 'storage_mb'].includes(resource)) {
      throw new BadRequestException('Unknown usage resource');
    }
    const { usage, limits } = await this.getUsage(orgId);
    const limit = limits?.[`max_${resource}`] ?? 0;
    const current = usage[resource] || 0;
    return {
      allowed: limit === -1 || current < limit,
      current,
      limit,
      remaining: limit === -1 ? -1 : Math.max(0, limit - current),
    };
  }

  // ============================================================
  // Trial Management
  // ============================================================

  async startTrial(
    orgId: string,
    durationDays: number = 14,
    planId: string = 'premium',
    actorId?: string,
  ): Promise<Subscription> {
    void orgId;
    void durationDays;
    void planId;
    void actorId;
    throw new BadRequestException(
      'Premium trial is disabled. Paid plans require Razorpay checkout.',
    );
  }

  async endExpiredTrials(): Promise<{ expired_count: number }> {
    const today = new Date().toISOString().split('T')[0];
    const result = await this.subRepo
      .createQueryBuilder()
      .update(Subscription)
      .set({
        status: 'active',
        plan: 'free',
        end_date: null,
        features: PLAN_FEATURES.free,
        limits: PLAN_LIMITS.free,
        billing: this.createFreeBilling(),
      })
      .where('status = :status', { status: 'trial' })
      .andWhere('end_date IS NOT NULL')
      .andWhere('end_date <= :today', { today })
      .execute();
    return { expired_count: result.affected || 0 };
  }

  // ============================================================
  // Dunning for failed subscription payments
  // ============================================================

  async runSubscriptionDunning(): Promise<{
    retried: number;
    downgraded: number;
  }> {
    const today = new Date();
    const subs = await this.subRepo.find({
      where: { status: 'past_due' },
      order: { updated_at: 'ASC' },
      take: 200,
    });
    let retried = 0;
    let downgraded = 0;
    for (const sub of subs) {
      const billing = sub.billing || ({} as Subscription['billing']);
      const lastRetry = billing.last_dunning_retry
        ? new Date(billing.last_dunning_retry)
        : new Date(0);
      const daysSinceLastRetry = Math.floor(
        (today.getTime() - lastRetry.getTime()) / 86400000,
      );
      if (daysSinceLastRetry >= 3) {
        const attempts = Number(billing.dunning_attempts || 0) + 1;
        if (attempts >= 3) {
          sub.status = 'active';
          sub.plan = 'free';
          sub.end_date = null;
          sub.features = PLAN_FEATURES.free;
          sub.limits = PLAN_LIMITS.free;
          sub.billing = this.createFreeBilling();
          downgraded++;
        } else {
          sub.billing = {
            ...billing,
            dunning_attempts: attempts,
            last_dunning_retry: today.toISOString(),
          };
          retried++;
        }
        await this.subRepo.save(sub);
      }
    }
    return { retried, downgraded };
  }

  // ============================================================
  // Plan Comparison
  // ============================================================

  comparePlans(): any {
    // Advertise the full catalogue but keep the contact-only flag so clients
    // never render a self-serve checkout action for negotiated plans.
    return this.listAllPlans()
      .filter((p) => p.is_active)
      .map((p) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        currency: p.currency,
        interval: p.interval,
        features: p.features,
        limits: p.limits,
        is_active: p.is_active,
        contact_only: p.contact_only === true,
      }));
  }
}
