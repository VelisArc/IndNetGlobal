import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  TenantEntity,
  TenantStatus,
  BillingModel,
  PlanInterval,
  PlanEntity,
  SubscriptionEntity,
  SubscriptionStatus,
  InvoiceEntity,
  InvoiceStatus,
  PaymentEntity,
  PaymentStatus,
  UsageRecordEntity,
  CreditEntity,
  WebhookEntity,
  DunningPolicyEntity,
} from '../entities/billing.entity';

import {
  CreateTenantDto,
  UpdateTenantDto,
  CreatePlanDto,
  CreateSubscriptionDto,
  UpdateSubscriptionDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  RecordUsageDto,
  BulkUsageDto,
  CreditDto,
  WebhookDto,
  DunningPolicyDto,
} from '../dto/billing.dto';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(TenantEntity)
    private readonly tenantRepository: Repository<TenantEntity>,
    @InjectRepository(PlanEntity)
    private readonly planRepository: Repository<PlanEntity>,
    @InjectRepository(SubscriptionEntity)
    private readonly subscriptionRepository: Repository<SubscriptionEntity>,
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepository: Repository<InvoiceEntity>,
    @InjectRepository(PaymentEntity)
    private readonly paymentRepository: Repository<PaymentEntity>,
    @InjectRepository(UsageRecordEntity)
    private readonly usageRepository: Repository<UsageRecordEntity>,
    @InjectRepository(CreditEntity)
    private readonly creditRepository: Repository<CreditEntity>,
    @InjectRepository(WebhookEntity)
    private readonly webhookRepository: Repository<WebhookEntity>,
    @InjectRepository(DunningPolicyEntity)
    private readonly dunningRepository: Repository<DunningPolicyEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== TENANT MANAGEMENT ====================

  async createTenant(dto: CreateTenantDto): Promise<TenantEntity> {
    const existing = await this.tenantRepository.findOne({
      where: [{ slug: dto.slug }, { name: dto.name }],
    });

    if (existing) {
      throw new ConflictException(`Tenant with slug '${dto.slug}' or name '${dto.name}' already exists`);
    }

    const tenant = this.tenantRepository.create({
      ...dto,
      settings: dto.settings || {
        timezone: 'UTC',
        currency: 'USD',
        language: 'en',
        dateFormat: 'YYYY-MM-DD',
        numberFormat: 'en-US',
        features: [],
        limits: {},
        ssoEnabled: false,
        mfaRequired: false,
      },
      branding: dto.branding || {},
      metadata: dto.metadata || {},
      billingContact: dto.billingContact,
      status: dto.status || TenantStatus.TRIAL,
      trialEndsAt: dto.trialEndsAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
    });

    const saved = await this.tenantRepository.save(tenant);

    // Create default subscription if plan specified
    // Would be done via separate API call

    this.eventEmitter.emit('tenant.created', {
      tenantId: saved.id,
      name: saved.name,
      slug: saved.slug,
    });

    this.logger.log(`Created tenant: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getTenant(id: string): Promise<TenantEntity> {
    const tenant = await this.tenantRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['subscriptions', 'invoices', 'payments', 'usageRecords', 'credits'],
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant with id '${id}' not found`);
    }

    return tenant;
  }

  async getTenantBySlug(slug: string): Promise<TenantEntity> {
    const tenant = await this.tenantRepository.findOne({
      where: { slug, deletedAt: IsNull() },
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant with slug '${slug}' not found`);
    }

    return tenant;
  }

  async listTenants(filters?: {
    status?: TenantStatus;
    billingModel?: BillingModel;
    limit?: number;
    offset?: number;
  }): Promise<{ items: TenantEntity[]; total: number }> {
    const qb = this.tenantRepository.createQueryBuilder('t')
      .where('t.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('t.status = :status', { status: filters.status });
    }

    if (filters?.billingModel) {
      qb.andWhere('t.billingModel = :billingModel', { billingModel: filters.billingModel });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('t.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateTenant(id: string, dto: UpdateTenantDto): Promise<TenantEntity> {
    const tenant = await this.getTenant(id);

    Object.assign(tenant, dto);

    if (dto.settings) {
      tenant.settings = { ...tenant.settings, ...dto.settings };
    }

    if (dto.branding) {
      tenant.branding = { ...tenant.branding, ...dto.branding };
    }

    if (dto.metadata) {
      tenant.metadata = { ...tenant.metadata, ...dto.metadata };
    }

    if (dto.billingContact) {
      tenant.billingContact = { ...tenant.billingContact, ...dto.billingContact };
    }

    const saved = await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('tenant.updated', {
      tenantId: saved.id,
      changes: dto,
    });

    return saved;
  }

  async suspendTenant(id: string, reason: string): Promise<TenantEntity> {
    const tenant = await this.getTenant(id);

    if (tenant.status === TenantStatus.CANCELLED) {
      throw new BadRequestException('Cannot suspend a cancelled tenant');
    }

    tenant.status = TenantStatus.SUSPENDED;
    tenant.suspendedAt = new Date();
    tenant.metadata = {
      ...tenant.metadata,
      suspensionReason: reason,
    };

    const saved = await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('tenant.suspended', {
      tenantId: saved.id,
      reason,
    });

    return saved;
  }

  async cancelTenant(id: string, reason: string): Promise<TenantEntity> {
    const tenant = await this.getTenant(id);

    if (tenant.status === TenantStatus.CANCELLED) {
      throw new BadRequestException('Tenant is already cancelled');
    }

    tenant.status = TenantStatus.CANCELLED;
    tenant.cancelledAt = new Date();
    tenant.metadata = {
      ...tenant.metadata,
      cancellationReason: reason,
    };

    // Cancel active subscriptions
    const activeSubscriptions = await this.subscriptionRepository.find({
      where: { tenantId: id, status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING]) },
    });

    for (const sub of activeSubscriptions) {
      sub.status = SubscriptionStatus.CANCELLED;
      sub.cancelledAt = new Date();
      await this.subscriptionRepository.save(sub);
    }

    const saved = await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('tenant.cancelled', {
      tenantId: saved.id,
      reason,
    });

    return saved;
  }

  // ==================== PLAN MANAGEMENT ====================

  async createPlan(dto: CreatePlanDto): Promise<PlanEntity> {
    const existing = await this.planRepository.findOne({
      where: [{ slug: dto.slug }, { name: dto.name }],
    });

    if (existing) {
      throw new ConflictException(`Plan with slug '${dto.slug}' or name '${dto.name}' already exists`);
    }

    const plan = this.planRepository.create({
      ...dto,
      pricing: dto.pricing,
      features: dto.features || { included: [], limits: {}, addOns: [] },
      metadata: dto.metadata || {},
      sortOrder: dto.sortOrder || 0,
      status: 'active',
    });

    const saved = await this.planRepository.save(plan);

    this.eventEmitter.emit('plan.created', {
      planId: saved.id,
      name: saved.name,
      slug: saved.slug,
    });

    return saved;
  }

  async getPlan(id: string): Promise<PlanEntity> {
    const plan = await this.planRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!plan) {
      throw new NotFoundException(`Plan with id '${id}' not found`);
    }

    return plan;
  }

  async listPlans(filters?: {
    status?: string;
    interval?: PlanInterval;
    billingModel?: BillingModel;
  }): Promise<PlanEntity[]> {
    const qb = this.planRepository.createQueryBuilder('p')
      .where('p.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }

    if (filters?.interval) {
      qb.andWhere('p.pricing->>\'interval\' = :interval', { interval: filters.interval });
    }

    if (filters?.billingModel) {
      qb.andWhere('p.pricing->>\'model\' = :billingModel', { billingModel: filters.billingModel });
    }

    return qb.orderBy('p.sortOrder', 'ASC').addOrderBy('p.createdAt', 'ASC').getMany();
  }

  // ==================== SUBSCRIPTION MANAGEMENT ====================

  async createSubscription(dto: CreateSubscriptionDto): Promise<SubscriptionEntity> {
    const tenant = await this.getTenant(dto.tenantId);
    const plan = await this.getPlan(dto.planId);

    const subscription = this.subscriptionRepository.create({
      ...dto,
      tenantId: dto.tenantId,
      planId: dto.planId,
      pricing: dto.pricing || {
        basePrice: plan.pricing.basePrice,
        currency: plan.pricing.currency,
        interval: plan.pricing.interval,
        intervalCount: plan.pricing.intervalCount,
        discounts: [],
        taxes: [],
      },
      usage: {
        currentPeriod: {},
        previousPeriod: {},
        lifetime: {},
      },
      status: dto.status || SubscriptionStatus.INCOMPLETE,
      currentPeriodStart: new Date(),
      currentPeriodEnd: this.calculatePeriodEnd(new Date(), plan.pricing.interval, plan.pricing.intervalCount),
      trialStart: dto.trialEnd ? new Date() : null,
      trialEnd: dto.trialEnd || (plan.pricing.trialDays ? new Date(Date.now() + plan.pricing.trialDays * 24 * 60 * 60 * 1000) : null),
      metadata: { quantity: dto.quantity || 1 },
    });

    const saved = await this.subscriptionRepository.save(subscription);

    // Update tenant next billing date
    tenant.nextBillingAt = subscription.currentPeriodEnd;
    await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('subscription.created', {
      subscriptionId: saved.id,
      tenantId: dto.tenantId,
      planId: dto.planId,
    });

    return saved;
  }

  async getSubscription(id: string): Promise<SubscriptionEntity> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['tenant', 'plan', 'invoices'],
    });

    if (!subscription) {
      throw new NotFoundException(`Subscription with id '${id}' not found`);
    }

    return subscription;
  }

  async listSubscriptions(tenantId: string, filters?: {
    status?: SubscriptionStatus;
  }): Promise<SubscriptionEntity[]> {
    const qb = this.subscriptionRepository.createQueryBuilder('s')
      .where('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }

    return qb.orderBy('s.createdAt', 'DESC').getMany();
  }

  async updateSubscription(id: string, dto: UpdateSubscriptionDto): Promise<SubscriptionEntity> {
    const subscription = await this.getSubscription(id);

    if (dto.planId && dto.planId !== subscription.planId) {
      // Handle plan change
      const newPlan = await this.getPlan(dto.planId);
      const oldPlan = await this.getPlan(subscription.planId);

      subscription.metadata = {
        ...subscription.metadata,
        upgradeDowngradeHistory: [
          ...(subscription.metadata?.upgradeDowngradeHistory || []),
          {
            fromPlanId: oldPlan.id,
            toPlanId: newPlan.id,
            effectiveDate: new Date(),
            proration: true,
          },
        ],
      };
      subscription.planId = newPlan.id;
    }

    Object.assign(subscription, dto);

    if (dto.metadata) {
      subscription.metadata = { ...subscription.metadata, ...dto.metadata };
    }

    const saved = await this.subscriptionRepository.save(subscription);

    this.eventEmitter.emit('subscription.updated', {
      subscriptionId: saved.id,
      changes: dto,
    });

    return saved;
  }

  async cancelSubscription(id: string, atPeriodEnd = true): Promise<SubscriptionEntity> {
    const subscription = await this.getSubscription(id);

    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException('Subscription is already cancelled');
    }

    if (atPeriodEnd) {
      subscription.cancelAtPeriodEnd = true;
    } else {
      subscription.status = SubscriptionStatus.CANCELLED;
      subscription.cancelledAt = new Date();
    }

    const saved = await this.subscriptionRepository.save(subscription);

    this.eventEmitter.emit('subscription.cancelled', {
      subscriptionId: saved.id,
      atPeriodEnd,
    });

    return saved;
  }

  // ==================== INVOICE MANAGEMENT ====================

  async createInvoice(dto: CreateInvoiceDto): Promise<InvoiceEntity> {
    const tenant = await this.getTenant(dto.tenantId);

    let subscription: SubscriptionEntity | null = null;
    if (dto.subscriptionId) {
      subscription = await this.getSubscription(dto.subscriptionId);
      if (subscription.tenantId !== tenant.id) {
        throw new BadRequestException('Subscription does not belong to this tenant');
      }
    }

    // Calculate totals
    let subtotal = 0;
    let taxTotal = 0;
    let discountTotal = 0;

    const lineItems = dto.lineItems.map((item, index) => {
      const amount = item.quantity * item.unitPrice;
      const taxAmount = amount * (item.taxRate / 100);
      subtotal += amount;
      taxTotal += taxAmount;

      return {
        id: `item_${index + 1}`,
        ...item,
        amount,
        taxAmount,
      };
    });

    const total = subtotal + taxTotal - discountTotal;

    const invoice = this.invoiceRepository.create({
      tenantId: dto.tenantId,
      subscriptionId: dto.subscriptionId,
      invoiceNumber: await this.generateInvoiceNumber(tenant.id),
      lineItems,
      totals: {
        subtotal,
        taxTotal,
        discountTotal,
        total,
        currency: tenant.settings?.currency || 'USD',
      },
      dueDate: dto.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      billingPeriod: dto.billingPeriod || {
        start: new Date(),
        end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      status: InvoiceStatus.DRAFT,
      metadata: dto.metadata || {},
    });

    const saved = await this.invoiceRepository.save(invoice);

    this.eventEmitter.emit('invoice.created', {
      invoiceId: saved.id,
      tenantId: dto.tenantId,
      total: saved.totals.total,
    });

    return saved;
  }

  async finalizeInvoice(invoiceId: string): Promise<InvoiceEntity> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId, deletedAt: IsNull() },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with id '${invoiceId}' not found`);
    }

    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException('Only draft invoices can be finalized');
    }

    invoice.status = InvoiceStatus.PENDING;
    const saved = await this.invoiceRepository.save(invoice);

    this.eventEmitter.emit('invoice.finalized', {
      invoiceId: saved.id,
    });

    return saved;
  }

  async sendInvoice(invoiceId: string): Promise<InvoiceEntity> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId, deletedAt: IsNull() },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with id '${invoiceId}' not found`);
    }

    if (invoice.status !== InvoiceStatus.PENDING) {
      throw new BadRequestException('Only pending invoices can be sent');
    }

    invoice.status = InvoiceStatus.SENT;
    const saved = await this.invoiceRepository.save(invoice);

    // Trigger webhook
    await this.triggerWebhook(invoice.tenantId, 'invoice.sent', { invoiceId: saved.id });

    this.eventEmitter.emit('invoice.sent', {
      invoiceId: saved.id,
    });

    return saved;
  }

  async voidInvoice(invoiceId: string, reason: string): Promise<InvoiceEntity> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId, deletedAt: IsNull() },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with id '${invoiceId}' not found`);
    }

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Cannot void a paid invoice');
    }

    invoice.status = InvoiceStatus.VOIDED;
    invoice.voidedAt = new Date();
    invoice.metadata = {
      ...invoice.metadata,
      voidReason: reason,
    };

    const saved = await this.invoiceRepository.save(invoice);

    this.eventEmitter.emit('invoice.voided', {
      invoiceId: saved.id,
      reason,
    });

    return saved;
  }

  private async generateInvoiceNumber(tenantId: string): Promise<string> {
    const count = await this.invoiceRepository.count({
      where: { tenantId },
    });
    const tenant = await this.getTenant(tenantId);
    const prefix = tenant.slug.toUpperCase().substring(0, 4);
    return `${prefix}-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== PAYMENT MANAGEMENT ====================

  async recordPayment(dto: CreatePaymentDto): Promise<PaymentEntity> {
    const tenant = await this.getTenant(dto.tenantId);

    let invoice: InvoiceEntity | null = null;
    if (dto.invoiceId) {
      invoice = await this.invoiceRepository.findOne({
        where: { id: dto.invoiceId, deletedAt: IsNull() },
      });
      if (!invoice || invoice.tenantId !== tenant.id) {
        throw new BadRequestException('Invoice does not belong to this tenant');
      }
    }

    const payment = this.paymentRepository.create({
      ...dto,
      tenantId: dto.tenantId,
      invoiceId: dto.invoiceId,
      status: PaymentStatus.PENDING,
    });

    const saved = await this.paymentRepository.save(payment);

    // Process payment (in production, call payment provider)
    await this.processPayment(saved.id);

    return saved;
  }

  private async processPayment(paymentId: string): Promise<void> {
    const payment = await this.paymentRepository.findOne({ where: { id: paymentId } });
    if (!payment) return;

    // Simulate payment processing
    payment.status = PaymentStatus.SUCCEEDED;
    payment.processedAt = new Date();
    await this.paymentRepository.save(payment);

    // Update invoice if linked
    if (payment.invoiceId) {
      const invoice = await this.invoiceRepository.findOne({
        where: { id: payment.invoiceId, deletedAt: IsNull() },
      });

      if (invoice) {
        const totalPaid = await this.getTotalPaidForInvoice(invoice.id);
        if (totalPaid >= invoice.totals.total) {
          invoice.status = InvoiceStatus.PAID;
          invoice.paidAt = new Date();
        } else if (totalPaid > 0) {
          invoice.status = InvoiceStatus.PARTIALLY_PAID;
        }
        await this.invoiceRepository.save(invoice);
      }
    }

    // Update tenant last payment
    const tenant = await this.getTenant(payment.tenantId);
    tenant.lastPaymentAt = new Date();
    await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('payment.succeeded', {
      paymentId,
      tenantId: payment.tenantId,
      amount: payment.amount.amount,
    });
  }

  private async getTotalPaidForInvoice(invoiceId: string): Promise<number> {
    const payments = await this.paymentRepository.find({
      where: { invoiceId, status: PaymentStatus.SUCCEEDED },
    });
    return payments.reduce((sum, p) => sum + p.amount.amount, 0);
  }

  async refundPayment(paymentId: string, amount?: number, reason?: string): Promise<PaymentEntity> {
    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId, deletedAt: IsNull() },
    });

    if (!payment) {
      throw new NotFoundException(`Payment with id '${paymentId}' not found`);
    }

    if (payment.status !== PaymentStatus.SUCCEEDED) {
      throw new BadRequestException('Only successful payments can be refunded');
    }

    payment.status = PaymentStatus.REFUNDED;
    payment.refundedAt = new Date();
    payment.metadata = {
      ...payment.metadata,
      refundAmount: amount || payment.amount.amount,
      refundReason: reason,
    };

    const saved = await this.paymentRepository.save(payment);

    // Update invoice status
    if (payment.invoiceId) {
      const invoice = await this.invoiceRepository.findOne({
        where: { id: payment.invoiceId, deletedAt: IsNull() },
      });
      if (invoice) {
        const totalPaid = await this.getTotalPaidForInvoice(invoice.id);
        if (totalPaid === 0) {
          invoice.status = InvoiceStatus.SENT; // or PENDING
        } else if (totalPaid < invoice.totals.total) {
          invoice.status = InvoiceStatus.PARTIALLY_PAID;
        }
        await this.invoiceRepository.save(invoice);
      }
    }

    this.eventEmitter.emit('payment.refunded', {
      paymentId: saved.id,
      amount: amount || payment.amount.amount,
    });

    return saved;
  }

  // ==================== USAGE RECORDING ====================

  async recordUsage(dto: RecordUsageDto): Promise<UsageRecordEntity> {
    const tenant = await this.getTenant(dto.tenantId);

    if (dto.subscriptionId) {
      const subscription = await this.getSubscription(dto.subscriptionId);
      if (subscription.tenantId !== tenant.id) {
        throw new BadRequestException('Subscription does not belong to this tenant');
      }
    }

    const usage = this.usageRepository.create({
      ...dto,
      tenantId: dto.tenantId,
    });

    const saved = await this.usageRepository.save(usage);

    // Update subscription usage
    if (dto.subscriptionId) {
      const subscription = await this.getSubscription(dto.subscriptionId);
      subscription.usage = subscription.usage || { currentPeriod: {}, previousPeriod: {}, lifetime: {} };
      subscription.usage.currentPeriod[dto.metric] = (subscription.usage.currentPeriod[dto.metric] || 0) + dto.quantity;
      subscription.usage.lifetime[dto.metric] = (subscription.usage.lifetime[dto.metric] || 0) + dto.quantity;
      await this.subscriptionRepository.save(subscription);
    }

    // Update tenant usage
    tenant.usageRecords = tenant.usageRecords || [];
    // Note: Not adding to tenant.usageRecords to avoid loading all records

    this.eventEmitter.emit('usage.recorded', {
      tenantId: dto.tenantId,
      metric: dto.metric,
      quantity: dto.quantity,
    });

    return saved;
  }

  async recordBulkUsage(dto: BulkUsageDto): Promise<UsageRecordEntity[]> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const results: UsageRecordEntity[] = [];

      for (const recordDto of dto.records) {
        const usage = this.usageRepository.create({
          ...recordDto,
          tenantId: recordDto.tenantId,
        });
        const saved = await queryRunner.manager.save(usage);
        results.push(saved);
      }

      await queryRunner.commitTransaction();

      this.eventEmitter.emit('usage.bulkRecorded', {
        count: results.length,
      });

      return results;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getUsageSummary(tenantId: string, metric: string, periodStart: Date, periodEnd: Date): Promise<{
    total: number;
    records: UsageRecordEntity[];
  }> {
    const records = await this.usageRepository
      .createQueryBuilder('u')
      .where('u.tenantId = :tenantId', { tenantId })
      .andWhere('u.metric = :metric', { metric })
      .andWhere('u.periodStart >= :periodStart', { periodStart })
      .andWhere('u.periodEnd <= :periodEnd', { periodEnd })
      .getMany();

    const total = records.reduce((sum, r) => sum + r.quantity, 0);

    return { total, records };
  }

  // ==================== CREDITS ====================

  async issueCredit(dto: CreditDto): Promise<CreditEntity> {
    const tenant = await this.getTenant(dto.tenantId);

    const credit = this.creditRepository.create({
      ...dto,
      tenantId: dto.tenantId,
      status: 'available',
      usage: {
        consumed: 0,
        history: [],
      },
    });

    const saved = await this.creditRepository.save(credit);

    this.eventEmitter.emit('credit.issued', {
      creditId: saved.id,
      tenantId: dto.tenantId,
      amount: dto.amount.amount,
    });

    return saved;
  }

  async applyCredit(tenantId: string, amount: number, invoiceId: string): Promise<CreditEntity[]> {
    const credits = await this.creditRepository.find({
      where: { tenantId, status: 'available' },
      order: { expiresAt: 'ASC' },
    });

    let remaining = amount;
    const applied: CreditEntity[] = [];

    for (const credit of credits) {
      if (remaining <= 0) break;

      const available = credit.amount.amount - credit.usage.consumed;
      const toApply = Math.min(available, remaining);

      credit.usage.consumed += toApply;
      credit.usage.history.push({
        invoiceId,
        amount: toApply,
        date: new Date(),
      });

      if (credit.usage.consumed >= credit.amount.amount) {
        credit.status = 'consumed';
      }

      await this.creditRepository.save(credit);
      applied.push(credit);
      remaining -= toApply;
    }

    if (remaining > 0) {
      throw new BadRequestException(`Insufficient credits available. Missing: ${remaining}`);
    }

    return applied;
  }

  // ==================== WEBHOOKS ====================

  async createWebhook(dto: WebhookDto): Promise<WebhookEntity> {
    const webhook = this.webhookRepository.create({
      ...dto,
      tenantId: dto.tenantId,
      status: 'active',
      retryPolicy: dto.retryPolicy || {
        maxRetries: 3,
        backoffMultiplier: 2,
        maxBackoffSeconds: 300,
      },
    });

    const saved = await this.webhookRepository.save(webhook);
    return saved;
  }

  async triggerWebhook(tenantId: string, event: string, payload: any): Promise<void> {
    const webhooks = await this.webhookRepository.find({
      where: [
        { tenantId, status: 'active', events: In([event, '*']) },
        { tenantId: IsNull(), status: 'active', events: In([event, '*']) }, // Global webhooks
      ],
    });

    for (const webhook of webhooks) {
      // In production, send HTTP request with retry logic
      this.logger.debug(`Triggering webhook ${webhook.id} for event ${event}`);

      webhook.lastTriggeredAt = new Date();
      await this.webhookRepository.save(webhook);
    }
  }

  // ==================== DUNNING ====================

  async createDunningPolicy(dto: DunningPolicyDto): Promise<DunningPolicyEntity> {
    const policy = this.dunningRepository.create({
      ...dto,
      tenantId: dto.tenantId,
    });

    const saved = await this.dunningRepository.save(policy);
    return saved;
  }

  // ==================== BILLING CYCLE ====================

  private calculatePeriodEnd(start: Date, interval: PlanInterval, intervalCount: number): Date {
    const end = new Date(start);
    switch (interval) {
      case PlanInterval.DAILY:
        end.setDate(end.getDate() + intervalCount);
        break;
      case PlanInterval.WEEKLY:
        end.setDate(end.getDate() + intervalCount * 7);
        break;
      case PlanInterval.MONTHLY:
        end.setMonth(end.getMonth() + intervalCount);
        break;
      case PlanInterval.YEARLY:
        end.setFullYear(end.getFullYear() + intervalCount);
        break;
      default:
        end.setMonth(end.getMonth() + 1);
    }
    return end;
  }

  async runBillingCycle(): Promise<void> {
    this.logger.log('Running billing cycle');

    // Find subscriptions due for renewal
    const dueSubscriptions = await this.subscriptionRepository
      .createQueryBuilder('s')
      .where('s.status IN (:...statuses)', {
        statuses: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING],
      })
      .andWhere('s.currentPeriodEnd <= :now', { now: new Date() })
      .andWhere('s.deletedAt IS NULL')
      .getMany();

    for (const subscription of dueSubscriptions) {
      try {
        await this.renewSubscription(subscription.id);
      } catch (error) {
        this.logger.error(`Failed to renew subscription ${subscription.id}: ${error.message}`);
      }
    }
  }

  async renewSubscription(subscriptionId: string): Promise<InvoiceEntity> {
    const subscription = await this.getSubscription(subscriptionId);

    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException('Cannot renew cancelled subscription');
    }

    if (subscription.cancelAtPeriodEnd) {
      subscription.status = SubscriptionStatus.CANCELLED;
      subscription.cancelledAt = new Date();
      await this.subscriptionRepository.save(subscription);
      throw new BadRequestException('Subscription set to cancel at period end');
    }

    // Create invoice for next period
    const plan = await this.getPlan(subscription.planId);

    const invoice = await this.createInvoice({
      tenantId: subscription.tenantId,
      subscriptionId: subscription.id,
      lineItems: [
        {
          description: `${plan.name} (${plan.pricing.interval})`,
          quantity: subscription.metadata?.quantity || 1,
          unitPrice: subscription.pricing?.basePrice || plan.pricing.basePrice,
          taxRate: 0,
        },
      ],
      billingPeriod: {
        start: subscription.currentPeriodEnd,
        end: this.calculatePeriodEnd(subscription.currentPeriodEnd, plan.pricing.interval, plan.pricing.intervalCount),
      },
    });

    // Update subscription periods
    subscription.currentPeriodStart = subscription.currentPeriodEnd;
    subscription.currentPeriodEnd = invoice.billingPeriod!.end;
    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.usage = {
      currentPeriod: {},
      previousPeriod: subscription.usage.currentPeriod,
      lifetime: subscription.usage.lifetime,
    };
    await this.subscriptionRepository.save(subscription);

    // Finalize and send invoice
    await this.finalizeInvoice(invoice.id);
    await this.sendInvoice(invoice.id);

    this.eventEmitter.emit('subscription.renewed', {
      subscriptionId,
      invoiceId: invoice.id,
    });

    return invoice;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async dailyBillingTasks(): Promise<void> {
    this.logger.debug('Running daily billing tasks');

    // Check for overdue invoices
    const overdueInvoices = await this.invoiceRepository
      .createQueryBuilder('i')
      .where('i.status = :status', { status: InvoiceStatus.SENT })
      .andWhere('i.dueDate < :now', { now: new Date() })
      .andWhere('i.deletedAt IS NULL')
      .getMany();

    for (const invoice of overdueInvoices) {
      invoice.status = InvoiceStatus.OVERDUE;
      await this.invoiceRepository.save(invoice);

      // Trigger dunning
      await this.triggerDunning(invoice.id);

      this.eventEmitter.emit('invoice.overdue', {
        invoiceId: invoice.id,
        tenantId: invoice.tenantId,
      });
    }

    // Check trial expirations
    const expiringTrials = await this.tenantRepository
      .createQueryBuilder('t')
      .where('t.status = :status', { status: TenantStatus.TRIAL })
      .andWhere('t.trialEndsAt <= :soon', { soon: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) })
      .andWhere('t.deletedAt IS NULL')
      .getMany();

    for (const tenant of expiringTrials) {
      this.eventEmitter.emit('trial.expiring', {
        tenantId: tenant.id,
        daysLeft: Math.ceil((tenant.trialEndsAt!.getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
      });
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async hourlyBillingTasks(): Promise<void> {
    // Run billing cycle for subscriptions due now
    await this.runBillingCycle();
  }

  private async triggerDunning(invoiceId: string): Promise<void> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId, deletedAt: IsNull() },
      relations: ['tenant'],
    });

    if (!invoice) return;

    // Get dunning policy
    const policy = await this.dunningRepository.findOne({
      where: [
        { tenantId: invoice.tenantId, isDefault: true },
        { tenantId: IsNull(), isDefault: true },
      ],
    });

    if (!policy) return;

    const daysPastDue = Math.floor((Date.now() - invoice.dueDate!.getTime()) / (24 * 60 * 60 * 1000));

    for (const rule of policy.rules) {
      if (daysPastDue >= rule.daysPastDue) {
        // Execute dunning action
        this.logger.log(`Executing dunning rule for invoice ${invoiceId}: ${rule.action}`);

        this.eventEmitter.emit('dunning.action', {
          invoiceId,
          action: rule.action,
          daysPastDue,
        });

        if (rule.action === 'email') {
          // Send dunning email
        } else if (rule.action === 'webhook' && rule.webhookUrl) {
          await this.triggerWebhook(invoice.tenantId, 'dunning.action', {
            invoiceId,
            action: rule.action,
          });
        } else if (rule.action === 'suspend' && rule.retryPayment) {
          // Attempt payment retry
        }
      }
    }
  }
}