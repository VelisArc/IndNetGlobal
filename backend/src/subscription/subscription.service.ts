import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './entities/subscription.entity';
import { AuditService } from '../audit/audit.service';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { NotificationService } from '../notifications/services/notification.service';
import { Product } from '../catalog/entities/product.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { User } from '../iam/entities/user.entity';

const PLAN_FEATURES: Record<string, string[]> = {
  free: [
    'browse_suppliers',
    'view_profiles',
    'send_3_inquiries_per_month',
    'basic_search',
  ],
  premium: [
    'browse_suppliers',
    'view_profiles',
    'unlimited_inquiries',
    'advanced_search',
    'priority_listing',
    'verified_badge',
    'analytics_dashboard',
    'team_members_5',
    'export_data',
  ],
  enterprise: [
    'browse_suppliers',
    'view_profiles',
    'unlimited_inquiries',
    'advanced_search',
    'priority_listing',
    'verified_badge',
    'analytics_dashboard',
    'team_members_unlimited',
    'export_data',
    'api_access',
    'custom_branding',
    'dedicated_support',
  ],
};

const PLAN_LIMITS: Record<string, any> = {
  free: {
    max_products: 10,
    max_inquiries: 3,
    max_team_members: 1,
    max_storage_mb: 100,
  },
  premium: {
    max_products: 100,
    max_inquiries: -1,
    max_team_members: 5,
    max_storage_mb: 5000,
  },
  enterprise: {
    max_products: -1,
    max_inquiries: -1,
    max_team_members: -1,
    max_storage_mb: 50000,
  },
};

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(InquiryReply)
    private readonly replyRepo: Repository<InquiryReply>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductImage)
    private readonly productImageRepo: Repository<ProductImage>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly paymentGatewayService: PaymentGatewayService,
    private readonly notificationService: NotificationService,
  ) {}

  async getSubscription(orgId: string): Promise<Subscription> {
    let sub = await this.subRepo.findOne({ where: { organization_id: orgId } });
    if (!sub) {
      sub = this.subRepo.create({
        organization_id: orgId,
        plan: 'free',
        status: 'active',
        start_date: new Date().toISOString().split('T')[0],
        features: PLAN_FEATURES.free,
        limits: PLAN_LIMITS.free,
      });
      sub = await this.subRepo.save(sub);
    }
    return sub;
  }

  async upgradeToPremium(orgId: string, notes?: string): Promise<Subscription> {
    const sub = await this.getSubscription(orgId);
    const startDate = new Date();
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 1);

    sub.plan = 'premium';
    sub.status = 'active';
    sub.start_date = startDate.toISOString().split('T')[0];
    sub.end_date = endDate.toISOString().split('T')[0];
    sub.features = PLAN_FEATURES.premium;
    sub.limits = PLAN_LIMITS.premium;
    if (notes) sub.notes = notes;

    return this.subRepo.save(sub);
  }

  async checkInquiryLimit(
    orgId: string,
  ): Promise<{ allowed: boolean; remaining: number }> {
    const sub = await this.getSubscription(orgId);
    const limit = sub.limits?.max_inquiries;
    if (limit === -1) return { allowed: true, remaining: -1 };

    const now = new Date();
    const monthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
    ).toISOString();
    const count = await this.inquiryRepo.count({
      where: { buyer_org_id: orgId, created_at: new Date(monthStart) },
    });
    return { allowed: count < limit, remaining: Math.max(0, limit - count) };
  }

  // ==================== INQUIRY OPERATIONS ====================

  async createInquiry(dto: {
    buyer_org_id: string;
    buyer_user_id: string;
    supplier_org_id: string;
    subject: string;
    message: string;
    product_name?: string;
    quantity?: number;
    unit?: string;
    metadata?: Record<string, any>;
  }): Promise<Inquiry> {
    const limitCheck = await this.checkInquiryLimit(dto.buyer_org_id);
    if (!limitCheck.allowed) {
      throw new BadRequestException(
        'Inquiry limit reached. Upgrade to premium for unlimited inquiries.',
      );
    }

    const inquiry = this.inquiryRepo.create({
      ...dto,
      status: 'pending',
    });

    if (dto.product_name) {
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

    const saved = await this.inquiryRepo.save(inquiry);

    await this.auditService.log({
      organization_id: dto.buyer_org_id,
      actor_user_id: dto.buyer_user_id,
      action: 'inquiry.create',
      resource_type: 'inquiry',
      resource_id: saved.id,
      metadata: { supplier_org_id: dto.supplier_org_id },
    });
    await this.notificationService.broadcast(dto.supplier_org_id, {
      type: 'inquiry_received',
      title: 'New product request received',
      body: `${dto.subject} is waiting for supplier response.`,
      priority: 'normal',
      metadata: {
        inquiry_id: saved.id,
        buyer_org_id: dto.buyer_org_id,
        action: '/workspace/inquiries?as=supplier',
      },
    });

    return saved;
  }

  async getMyInquiries(
    orgId: string,
    as: 'buyer' | 'supplier' = 'buyer',
  ): Promise<Inquiry[]> {
    const where =
      as === 'buyer' ? { buyer_org_id: orgId } : { supplier_org_id: orgId };
    const inquiries = await this.inquiryRepo.find({
      where,
      relations: ['buyer_organization', 'supplier_organization'],
      order: { created_at: 'DESC' },
    });

    for (const inq of inquiries) {
      if (inq.product_name) {
        try {
          const product = await this.productRepo.findOne({
            where: {
              name: inq.product_name,
              organization_id: inq.supplier_org_id,
            },
            relations: ['images'],
          });
          if (product) {
            inq.metadata = {
              ...(inq.metadata || {}),
              product_price: product.base_price,
              product_currency: product.currency,
              product_image: product.images?.[0]?.url || null,
              product_id: product.id,
            };
          }
        } catch (err) {
          this.logger.error(`Failed to enrich inquiry ${inq.id} with product details`, err);
        }
      }
    }

    return inquiries;
  }

  async getInquiryDetails(orgId: string, inquiryId: string): Promise<Inquiry> {
    const inquiry = await this.inquiryRepo.findOne({
      where: { id: inquiryId },
      relations: ['buyer_organization', 'supplier_organization'],
    });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    if (inquiry.buyer_org_id !== orgId && inquiry.supplier_org_id !== orgId) {
      throw new NotFoundException('Inquiry not accessible');
    }

    if (inquiry.product_name) {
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
        this.logger.error(`Failed to enrich inquiry ${inquiry.id} with product details`, err);
      }
    }

    return inquiry;
  }

  async replyToInquiry(
    orgId: string,
    userId: string,
    inquiryId: string,
    message: string,
  ): Promise<InquiryReply> {
    const inquiry = await this.getInquiryDetails(orgId, inquiryId);

    const reply = this.replyRepo.create({
      inquiry_id: inquiryId,
      sender_user_id: userId,
      sender_org_id: orgId,
      message,
    });
    const saved = await this.replyRepo.save(reply);

    if (inquiry.status === 'pending' && orgId !== inquiry.buyer_org_id) {
      inquiry.status = 'responded';
      await this.inquiryRepo.save(inquiry);
    }

    return saved;
  }

  async getInquiryReplies(
    orgId: string,
    inquiryId: string,
  ): Promise<any[]> {
    await this.getInquiryDetails(orgId, inquiryId);
    const replies = await this.replyRepo.find({
      where: { inquiry_id: inquiryId },
      order: { created_at: 'ASC' },
    });

    return Promise.all(
      replies.map(async (reply) => {
        let senderUser = null;
        if (reply.sender_user_id) {
          senderUser = await this.userRepo.findOne({
            where: { id: reply.sender_user_id },
            select: ['id', 'first_name', 'last_name', 'email', 'avatar_url', 'role'] as any,
          });
        }
        return {
          ...reply,
          sender_user: senderUser,
        };
      }),
    );
  }

  async updateInquiryStatus(
    orgId: string,
    inquiryId: string,
    status: string,
  ): Promise<Inquiry> {
    const allowedStatuses = ['pending', 'viewed', 'responded', 'closed'];
    if (!allowedStatuses.includes(status)) {
      throw new Error(`Invalid status: ${status}. Allowed: ${allowedStatuses.join(', ')}`);
    }
    const inquiry = await this.getInquiryDetails(orgId, inquiryId);
    inquiry.status = status;
    return this.inquiryRepo.save(inquiry);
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
      },
    ];
    return [...base, ...Array.from(this.customPlans.values())];
  }

  createPlan(plan: {
    id: string;
    name: string;
    price: number;
    currency?: string;
    interval?: 'monthly' | 'yearly';
    features: string[];
    limits: any;
  }): any {
    if (this.customPlans.has(plan.id))
      throw new BadRequestException(`Plan ${plan.id} already exists`);
    const newPlan = {
      id: plan.id,
      name: plan.name,
      price: plan.price,
      currency: plan.currency || 'INR',
      interval: plan.interval || 'monthly',
      features: plan.features,
      limits: plan.limits,
      is_active: true,
    };
    this.customPlans.set(plan.id, newPlan);
    return newPlan;
  }

  updatePlan(
    planId: string,
    updates: Partial<{
      name: string;
      price: number;
      features: string[];
      limits: any;
      is_active: boolean;
    }>,
  ): any {
    if (['free', 'premium', 'enterprise'].includes(planId))
      throw new BadRequestException(
        'Cannot modify base plans via this endpoint',
      );
    const existing = this.customPlans.get(planId);
    if (!existing) throw new NotFoundException(`Plan ${planId} not found`);
    Object.assign(existing, updates);
    this.customPlans.set(planId, existing);
    return existing;
  }

  deletePlan(planId: string): boolean {
    if (['free', 'premium', 'enterprise'].includes(planId))
      throw new BadRequestException('Cannot delete base plans');
    return this.customPlans.delete(planId);
  }

  // ============================================================
  // Plan Switching (Upgrade / Downgrade)
  // ============================================================

  async createRazorpayCheckout(
    orgId: string,
    actorId: string,
    data: { plan_id?: string; interval?: 'monthly' | 'yearly' },
  ): Promise<any> {
    const interval = data.interval === 'yearly' ? 'yearly' : 'monthly';
    const targetPlan = this.getActivePlan(data.plan_id || 'premium');
    if (Number(targetPlan.price) <= 0) {
      throw new BadRequestException('Free plan does not require checkout');
    }

    const sub = await this.getSubscription(orgId);
    if (
      sub.plan === targetPlan.id &&
      sub.status === 'active' &&
      !sub.billing?.cancel_at_period_end
    ) {
      throw new BadRequestException(`${targetPlan.name} plan is already active`);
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
    );

    const amountSubunits = Number(order.metadata?.amount_subunits || amount * 100);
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
    await this.subRepo.save(sub);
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
    });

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
      throw new BadRequestException('Payment order expired. Start checkout again.');
    }

    const validSignature =
      this.paymentGatewayService.verifyRazorpayPaymentSignature(
        data.razorpay_order_id,
        data.razorpay_payment_id,
        data.razorpay_signature,
      );
    if (!validSignature) {
      pendingPayment.status = 'failed';
      this.setPendingPayment(sub, pendingPayment);
      await this.subRepo.save(sub);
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
      throw new BadRequestException('Razorpay payment does not match the order');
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
    if (!secret) throw new BadRequestException('Razorpay webhook is not configured');
    const valid = await this.paymentGatewayService.verifyWebhookSignature(
      'razorpay',
      rawPayload,
      signature,
      secret,
    );
    if (!valid) throw new BadRequestException('Invalid Razorpay webhook signature');

    let payload: any;
    try {
      payload = JSON.parse(rawPayload);
    } catch {
      throw new BadRequestException('Invalid Razorpay webhook payload');
    }

    const payment = payload?.payload?.payment?.entity;
    const orderId = payment?.order_id;
    const orgId = payment?.notes?.org_id;
    if (payload?.event === 'payment.captured' && orgId && orderId) {
      const sub = await this.getSubscription(orgId);
      const pendingPayment = sub.billing?.pending_payment;
      const alreadyApplied = sub.billing?.last_payment?.payment_id === payment.id;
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

    return { received: true };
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
    },
  ): Promise<Subscription> {
    const now = new Date();
    const nextBillingDate = this.computeNextBillingDate(payment.interval);

    sub.plan = plan.id;
    sub.status = 'active';
    sub.start_date = now.toISOString().split('T')[0];
    sub.end_date = nextBillingDate.toISOString().split('T')[0];
    sub.features = plan.features;
    sub.limits = plan.limits;
    sub.billing = {
      plan_id: plan.id,
      amount: payment.amount,
      currency: payment.currency,
      interval: payment.interval,
      next_billing_date: nextBillingDate.toISOString().split('T')[0],
      last_payment: {
        provider: 'razorpay',
        order_id: payment.order_id,
        payment_id: payment.payment_id,
        amount: payment.amount,
        amount_subunits: payment.amount_subunits,
        currency: payment.currency,
        status: payment.status,
        paid_at: now.toISOString(),
      },
    };
    const saved = await this.subRepo.save(sub);
    await this.auditService.log({
      organization_id: sub.organization_id,
      actor_user_id: payment.actor_user_id,
      action: 'subscription.razorpay_payment_verified',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: {
        plan: plan.id,
        interval: payment.interval,
        order_id: payment.order_id,
        payment_id: payment.payment_id,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
      },
    });
    return saved;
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
    const targetPlan = allPlans.find((p) => p.id === newPlanId);
    if (!targetPlan) throw new NotFoundException(`Plan ${newPlanId} not found`);
    if (Number(targetPlan.price) > 0) {
      throw new BadRequestException(
        'Paid plans require Razorpay checkout. Use /subscription/checkout/razorpay.',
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
    sub.end_date = null as any;
    sub.features = targetPlan.features;
    sub.limits = targetPlan.limits;
    sub.billing = {
      plan_id: newPlanId,
      amount: targetPlan.price,
      currency: targetPlan.currency,
      interval,
      next_billing_date: this.computeNextBillingDate(interval)
        .toISOString()
        .split('T')[0],
    };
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

  private computeNextBillingDate(interval: 'monthly' | 'yearly'): Date {
    const d = new Date();
    if (interval === 'monthly') d.setMonth(d.getMonth() + 1);
    else d.setFullYear(d.getFullYear() + 1);
    return d;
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
    if (immediately) {
      sub.status = 'cancelled';
      sub.plan = 'free';
      sub.features = PLAN_FEATURES.free;
      sub.limits = PLAN_LIMITS.free;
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
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [products, teamMembers, inquiries, storage] = await Promise.all([
      this.productRepo.count({ where: { organization_id: orgId, is_active: true } }),
      this.userRepo.count({ where: { organization_id: orgId, status: 'active' } }),
      this.inquiryRepo
        .createQueryBuilder('inquiry')
        .where('inquiry.buyer_org_id = :orgId', { orgId })
        .andWhere('inquiry.created_at >= :monthStart', { monthStart })
        .getCount(),
      this.productImageRepo
        .createQueryBuilder('image')
        .innerJoin('image.product', 'product')
        .select('COALESCE(SUM(image.size_bytes), 0)', 'bytes')
        .where('product.organization_id = :orgId', { orgId })
        .andWhere('product.is_active = :active', { active: true })
        .andWhere('image.is_active = :imageActive', { imageActive: true })
        .getRawOne(),
    ]);
    const usage = {
      ...(sub.usage || {}),
      products,
      inquiries,
      team_members: teamMembers,
      storage_mb: Math.ceil(Number(storage?.bytes || 0) / 1024 / 1024),
      last_reset: new Date(),
    };
    const limits = sub.limits || PLAN_LIMITS.free;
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
    const sub = await this.getSubscription(orgId);
    if (!sub.usage)
      sub.usage = {
        products: 0,
        inquiries: 0,
        team_members: 0,
        storage_mb: 0,
        last_reset: new Date(),
      };
    (sub.usage as any)[resource] = ((sub.usage as any)[resource] || 0) + amount;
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
    const sub = await this.getSubscription(orgId);
    const usage = sub.usage || {
      products: 0,
      inquiries: 0,
      team_members: 0,
      storage_mb: 0,
      last_reset: new Date(),
    };
    const limit = (sub.limits as any)[`max_${resource}`] || 0;
    const current = (usage as any)[resource] || 0;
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
    const sub = await this.getSubscription(orgId);
    const trialEnd = new Date(Date.now() + durationDays * 86400000);
    const allPlans = this.listAllPlans();
    const targetPlan = allPlans.find((p) => p.id === planId);
    if (!targetPlan) throw new NotFoundException(`Plan ${planId} not found`);
    sub.plan = planId;
    sub.status = 'trial';
    sub.features = targetPlan.features;
    sub.limits = targetPlan.limits;
    sub.start_date = new Date().toISOString().split('T')[0];
    sub.end_date = trialEnd.toISOString().split('T')[0];
    sub.billing = {
      plan_id: planId,
      amount: 0,
      currency: 'INR',
      interval: 'monthly',
      next_billing_date: trialEnd.toISOString().split('T')[0],
      trial_end: trialEnd.toISOString(),
    };
    await this.subRepo.save(sub);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'subscription.trial_start',
      resource_type: 'subscription',
      resource_id: sub.id,
      metadata: { duration_days: durationDays, plan: planId },
    });
    return sub;
  }

  async endExpiredTrials(): Promise<{ expired_count: number }> {
    const today = new Date().toISOString().split('T')[0];
    const subs = await this.subRepo.find({ where: { status: 'trial' } });
    let expiredCount = 0;
    for (const sub of subs) {
      if (sub.end_date && sub.end_date <= today) {
        sub.status = 'active';
        sub.plan = 'free';
        sub.features = PLAN_FEATURES.free;
        sub.limits = PLAN_LIMITS.free;
        await this.subRepo.save(sub);
        expiredCount++;
      }
    }
    return { expired_count: expiredCount };
  }

  // ============================================================
  // Dunning for failed subscription payments
  // ============================================================

  async runSubscriptionDunning(): Promise<{
    retried: number;
    downgraded: number;
  }> {
    const today = new Date();
    const subs = await this.subRepo.find({ where: { status: 'past_due' } });
    let retried = 0;
    let downgraded = 0;
    for (const sub of subs) {
      const lastRetry = (sub as any).last_dunning_retry
        ? new Date((sub as any).last_dunning_retry)
        : new Date(0);
      const daysSinceLastRetry = Math.floor(
        (today.getTime() - lastRetry.getTime()) / 86400000,
      );
      if (daysSinceLastRetry >= 3) {
        (sub as any).dunning_attempts =
          ((sub as any).dunning_attempts || 0) + 1;
        (sub as any).last_dunning_retry = today.toISOString();
        if ((sub as any).dunning_attempts >= 3) {
          sub.status = 'active';
          sub.plan = 'free';
          sub.features = PLAN_FEATURES.free;
          sub.limits = PLAN_LIMITS.free;
          downgraded++;
        } else {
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
    return this.listAllPlans().map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      currency: p.currency,
      interval: p.interval,
      features: p.features,
      limits: p.limits,
      is_active: p.is_active,
    }));
  }
}
