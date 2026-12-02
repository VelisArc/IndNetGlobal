import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, ILike, Between } from 'typeorm';
import { SaaSTenant, SaaSTenantStatus, SaaSTenantTier } from '../entities/saas-tenant.entity';
import { SaaSSubscription, SaaSSubscriptionStatus, SaaSBillingInterval } from '../entities/saas-tenant.entity';
import { SaaSPlan } from '../entities/saas-tenant.entity';
import { SaaSUsageRecord } from '../entities/saas-tenant.entity';
import { SaaSInvoice } from '../entities/saas-tenant.entity';
import { SaaSFeatureFlag } from '../entities/saas-tenant.entity';
import { SaaSWebhook, SaaSWebhookDelivery } from '../entities/saas-tenant.entity';
import { SaaSApiKey } from '../entities/saas-tenant.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateSaaSTenantDto, CreateSaaSSubscriptionDto, CreateSaaSPlanDto, RecordUsageDto, CreateSaaSFeatureFlagDto, CreateSaaSWebhookDto, CreateSaaSApiKeyDto } from '../dto/create-saas.dto';
import * as crypto from 'crypto';

@Injectable()
export class SaaSPlatformService {
  constructor(
    @InjectRepository(SaaSTenant)
    private readonly tenantRepository: Repository<SaaSTenant>,
    @InjectRepository(SaaSSubscription)
    private readonly subscriptionRepository: Repository<SaaSSubscription>,
    @InjectRepository(SaaSPlan)
    private readonly planRepository: Repository<SaaSPlan>,
    @InjectRepository(SaaSUsageRecord)
    private readonly usageRepository: Repository<SaaSUsageRecord>,
    @InjectRepository(SaaSInvoice)
    private readonly invoiceRepository: Repository<SaaSInvoice>,
    @InjectRepository(SaaSFeatureFlag)
    private readonly featureFlagRepository: Repository<SaaSFeatureFlag>,
    @InjectRepository(SaaSWebhook)
    private readonly webhookRepository: Repository<SaaSWebhook>,
    @InjectRepository(SaaSWebhookDelivery)
    private readonly webhookDeliveryRepository: Repository<SaaSWebhookDelivery>,
    @InjectRepository(SaaSApiKey)
    private readonly apiKeyRepository: Repository<SaaSApiKey>,
  ) {}

  // ==================== Tenants ====================

  async createTenant(
    organizationId: string,
    userId: string,
    createTenantDto: CreateSaaSTenantDto,
  ): Promise<SaaSTenant> {
    // Check if domain/subdomain already exists
    if (createTenantDto.domain) {
      const existing = await this.tenantRepository.findOne({ where: { domain: createTenantDto.domain } });
      if (existing) throw new ConflictException('Domain already in use');
    }
    if (createTenantDto.subdomain) {
      const existing = await this.tenantRepository.findOne({ where: { subdomain: createTenantDto.subdomain } });
      if (existing) throw new ConflictException('Subdomain already in use');
    }

    // Get free plan for defaults
    const freePlan = await this.planRepository.findOne({ where: { tier: SaaSTenantTier.FREE, isActive: true } });

    const tenant = this.tenantRepository.create({
      ...createTenantDto,
      organizationId,
      createdById: userId,
      status: SaaSTenantStatus.TRIAL,
      tier: SaaSTenantTier.FREE,
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days trial
      features: freePlan?.features || {},
      limits: freePlan?.limits || {},
      usage: {},
    });
    return this.tenantRepository.save(tenant);
  }

  async findTenants(
    organizationId?: string,
    filters: { status?: SaaSTenantStatus; tier?: SaaSTenantTier; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: SaaSTenant[]; total: number }> {
    const query = this.tenantRepository.createQueryBuilder('tenant');

    if (organizationId) {
      query.where('tenant.organizationId = :organizationId', { organizationId });
    }

    if (filters.status) {
      query.andWhere('tenant.status = :status', { status: filters.status });
    }
    if (filters.tier) {
      query.andWhere('tenant.tier = :tier', { tier: filters.tier });
    }
    if (filters.search) {
      query.andWhere(
        '(tenant.domain ILIKE :search OR tenant.subdomain ILIKE :search OR tenant.organizationId IN (SELECT id FROM organizations WHERE name ILIKE :search))',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('tenant.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findTenantById(tenantId: string): Promise<SaaSTenant> {
    const tenant = await this.tenantRepository.findOne({
      where: { id: tenantId },
      relations: ['organization', 'createdBy', 'subscriptions', 'subscriptions.plan'],
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async findTenantByOrganization(organizationId: string): Promise<SaaSTenant | null> {
    return this.tenantRepository.findOne({ where: { organizationId } });
  }

  async findTenantByDomain(domain: string): Promise<SaaSTenant | null> {
    return this.tenantRepository.findOne({ where: { domain } });
  }

  async findTenantBySubdomain(subdomain: string): Promise<SaaSTenant | null> {
    return this.tenantRepository.findOne({ where: { subdomain } });
  }

  async updateTenant(
    tenantId: string,
    updateData: Partial<SaaSTenant>,
  ): Promise<SaaSTenant> {
    const tenant = await this.findTenantById(tenantId);
    Object.assign(tenant, updateData);
    return this.tenantRepository.save(tenant);
  }

  async updateTenantStatus(
    tenantId: string,
    status: SaaSTenantStatus,
    reason?: string,
  ): Promise<SaaSTenant> {
    const tenant = await this.findTenantById(tenantId);
    tenant.status = status;
    if (status === SaaSTenantStatus.SUSPENDED) {
      tenant.suspendedAt = new Date();
      tenant.suspensionReason = reason;
    } else if (status === SaaSTenantStatus.CANCELLED) {
      tenant.cancelledAt = new Date();
    }
    return this.tenantRepository.save(tenant);
  }

  async upgradeTenant(
    tenantId: string,
    newTier: SaaSTenantTier,
    customConfig?: Record<string, any>,
  ): Promise<SaaSTenant> {
    const tenant = await this.findTenantById(tenantId);
    const plan = await this.planRepository.findOne({ where: { tier: newTier, isActive: true } });
    
    tenant.tier = newTier;
    tenant.features = plan?.features || {};
    tenant.limits = plan?.limits || {};
    if (customConfig) tenant.customTierConfig = customConfig;
    
    return this.tenantRepository.save(tenant);
  }

  async checkLimit(tenantId: string, limitKey: string, currentUsage: number): Promise<{ allowed: boolean; limit: number; remaining: number }> {
    const tenant = await this.findTenantById(tenantId);
    const limit = tenant.limits?.[limitKey] ?? -1;
    
    if (limit === -1) return { allowed: true, limit: -1, remaining: -1 };
    
    return {
      allowed: currentUsage < limit,
      limit,
      remaining: Math.max(0, limit - currentUsage),
    };
  }

  // ==================== Plans ====================

  async createPlan(createPlanDto: CreateSaaSPlanDto): Promise<SaaSPlan> {
    const plan = this.planRepository.create(createPlanDto);
    return this.planRepository.save(plan);
  }

  async findPlans(filters: { tier?: SaaSTenantTier; isActive?: boolean } = {}): Promise<SaaSPlan[]> {
    const query = this.planRepository.createQueryBuilder('plan');
    
    if (filters.tier) {
      query.where('plan.tier = :tier', { tier: filters.tier });
    }
    if (filters.isActive !== undefined) {
      query.andWhere('plan.isActive = :isActive', { isActive: filters.isActive });
    }
    
    query.orderBy('plan.sortOrder', 'ASC').addOrderBy('plan.monthlyPrice', 'ASC');
    return query.getMany();
  }

  async findPlanById(planId: string): Promise<SaaSPlan> {
    const plan = await this.planRepository.findOne({ where: { id: planId } });
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  async updatePlan(planId: string, updateData: Partial<SaaSPlan>): Promise<SaaSPlan> {
    const plan = await this.findPlanById(planId);
    Object.assign(plan, updateData);
    return this.planRepository.save(plan);
  }

  // ==================== Subscriptions ====================

  async createSubscription(
    tenantId: string,
    createSubscriptionDto: CreateSaaSSubscriptionDto,
  ): Promise<SaaSSubscription> {
    const tenant = await this.findTenantById(tenantId);
    const plan = await this.findPlanById(createSubscriptionDto.planId);

    const now = new Date();
    const periodEnd = new Date(now);
    if (createSubscriptionDto.billingInterval === SaaSBillingInterval.MONTHLY) {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    } else if (createSubscriptionDto.billingInterval === SaaSBillingInterval.QUARTERLY) {
      periodEnd.setMonth(periodEnd.getMonth() + 3);
    } else if (createSubscriptionDto.billingInterval === SaaSBillingInterval.ANNUALLY) {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    }

    const subscription = this.subscriptionRepository.create({
      ...createSubscriptionDto,
      tenantId,
      planId: plan.id,
      price: createSubscriptionDto.billingInterval === SaaSBillingInterval.MONTHLY ? plan.monthlyPrice : plan.annualPrice,
      currency: plan.currency,
      status: SaaSSubscriptionStatus.TRIALING,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt: createSubscriptionDto.trialConfig?.enabled ? new Date(Date.now() + (createSubscriptionDto.trialConfig.days || 14) * 24 * 60 * 60 * 1000) : null,
    });
    return this.subscriptionRepository.save(subscription);
  }

  async findSubscriptions(
    tenantId: string,
    filters: { status?: SaaSSubscriptionStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: SaaSSubscription[]; total: number }> {
    const query = this.subscriptionRepository
      .createQueryBuilder('sub')
      .where('sub.tenantId = :tenantId', { tenantId })
      .leftJoinAndSelect('sub.plan', 'plan');

    if (filters.status) {
      query.andWhere('sub.status = :status', { status: filters.status });
    }

    query.orderBy('sub.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findActiveSubscription(tenantId: string): Promise<SaaSSubscription | null> {
    return this.subscriptionRepository.findOne({
      where: { tenantId, status: In([SaaSSubscriptionStatus.ACTIVE, SaaSSubscriptionStatus.TRIALING]) },
      relations: ['plan'],
      order: { createdAt: 'DESC' },
    });
  }

  async cancelSubscription(
    subscriptionId: string,
    cancelAtPeriodEnd = true,
    reason?: string,
  ): Promise<SaaSSubscription> {
    const subscription = await this.subscriptionRepository.findOne({ where: { id: subscriptionId } });
    if (!subscription) throw new NotFoundException('Subscription not found');

    subscription.cancelAtPeriodEnd = cancelAtPeriodEnd;
    subscription.cancellationReason = reason;
    if (!cancelAtPeriodEnd) {
      subscription.status = SaaSSubscriptionStatus.CANCELLED;
      subscription.cancelledAt = new Date();
    }
    return this.subscriptionRepository.save(subscription);
  }

  async renewSubscription(subscriptionId: string): Promise<SaaSSubscription> {
    const subscription = await this.subscriptionRepository.findOne({ where: { id: subscriptionId }, relations: ['plan'] });
    if (!subscription) throw new NotFoundException('Subscription not found');

    const now = new Date();
    const periodEnd = new Date(now);
    if (subscription.billingInterval === SaaSBillingInterval.MONTHLY) {
      periodEnd.setMonth(periodEnd.getMonth() + 1);
    } else if (subscription.billingInterval === SaaSBillingInterval.QUARTERLY) {
      periodEnd.setMonth(periodEnd.getMonth() + 3);
    } else if (subscription.billingInterval === SaaSBillingInterval.ANNUALLY) {
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    }

    subscription.status = SaaSSubscriptionStatus.ACTIVE;
    subscription.currentPeriodStart = now;
    subscription.currentPeriodEnd = periodEnd;
    subscription.cancelAtPeriodEnd = false;
    subscription.cancelledAt = null;
    
    return this.subscriptionRepository.save(subscription);
  }

  // ==================== Usage Tracking ====================

  async recordUsage(
    tenantId: string,
    recordUsageDto: RecordUsageDto,
  ): Promise<SaaSUsageRecord> {
    const tenant = await this.findTenantById(tenantId);
    const subscription = await this.findActiveSubscription(tenantId);

    const usage = this.usageRepository.create({
      ...recordUsageDto,
      tenantId,
      subscriptionId: subscription?.id,
    });
    return this.usageRepository.save(usage);
  }

  async getUsage(
    tenantId: string,
    metric: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<SaaSUsageRecord[]> {
    return this.usageRepository.find({
      where: {
        tenantId,
        metric,
        periodStart: Between(periodStart, periodEnd),
      },
      order: { periodStart: 'ASC' },
    });
  }

  async getAggregatedUsage(
    tenantId: string,
    metric: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<number> {
    const result = await this.usageRepository
      .createQueryBuilder('usage')
      .select('SUM(usage.quantity)', 'total')
      .where('usage.tenantId = :tenantId', { tenantId })
      .andWhere('usage.metric = :metric', { metric })
      .andWhere('usage.periodStart >= :periodStart', { periodStart })
      .andWhere('usage.periodEnd <= :periodEnd', { periodEnd })
      .getRawOne();
    
    return parseInt(result?.total || '0', 10);
  }

  async checkAndRecordUsage(
    tenantId: string,
    metric: string,
    quantity: number,
    dimensions?: Record<string, any>,
  ): Promise<{ allowed: boolean; usage: SaaSUsageRecord; limitCheck: any }> {
    const tenant = await this.findTenantById(tenantId);
    const currentUsage = await this.getAggregatedUsage(tenantId, metric, new Date(new Date().setDate(1)), new Date());
    const limitCheck = await this.checkLimit(tenantId, metric, currentUsage + quantity);

    if (!limitCheck.allowed) {
      return { allowed: false, usage: null, limitCheck };
    }

    const periodStart = new Date(new Date().setDate(1));
    const periodEnd = new Date(periodStart);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const usage = await this.recordUsage(tenantId, { metric, quantity, periodStart, periodEnd, dimensions });
    return { allowed: true, usage, limitCheck };
  }

  // ==================== Feature Flags ====================

  async createFeatureFlag(
    tenantId: string,
    createFeatureFlagDto: CreateSaaSFeatureFlagDto,
  ): Promise<SaaSFeatureFlag> {
    const flag = this.featureFlagRepository.create({
      ...createFeatureFlagDto,
      tenantId,
    });
    return this.featureFlagRepository.save(flag);
  }

  async findFeatureFlags(tenantId: string): Promise<SaaSFeatureFlag[]> {
    return this.featureFlagRepository.find({ where: { tenantId } });
  }

  async getFeatureFlag(tenantId: string, flagKey: string): Promise<SaaSFeatureFlag | null> {
    return this.featureFlagRepository.findOne({ where: { tenantId, flagKey } });
  }

  async evaluateFeatureFlag(
    tenantId: string,
    flagKey: string,
    context: Record<string, any> = {},
  ): Promise<{ enabled: boolean; variant?: any }> {
    const flag = await this.getFeatureFlag(tenantId, flagKey);
    if (!flag || !flag.isEnabled) return { enabled: false };

    // Check targeting rules
    if (flag.targetingRules) {
      // Implement targeting logic here
      // For now, return default variant
      return { enabled: true, variant: flag.defaultVariant };
    }

    return { enabled: true, variant: flag.defaultVariant };
  }

  async updateFeatureFlag(
    tenantId: string,
    flagKey: string,
    updateData: Partial<SaaSFeatureFlag>,
  ): Promise<SaaSFeatureFlag> {
    const flag = await this.featureFlagRepository.findOne({ where: { tenantId, flagKey } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    
    Object.assign(flag, updateData);
    return this.featureFlagRepository.save(flag);
  }

  // ==================== Webhooks ====================

  async createWebhook(
    organizationId: string,
    createWebhookDto: CreateSaaSWebhookDto,
  ): Promise<SaaSWebhook> {
    const secret = crypto.randomBytes(32).toString('hex');
    const webhook = this.webhookRepository.create({
      ...createWebhookDto,
      organizationId,
      secret,
    });
    return this.webhookRepository.save(webhook);
  }

  async findWebhooks(organizationId: string): Promise<SaaSWebhook[]> {
    return this.webhookRepository.find({ where: { organizationId } });
  }

  async deliverWebhook(
    webhookId: string,
    event: string,
    payload: Record<string, any>,
  ): Promise<SaaSWebhookDelivery> {
    const webhook = await this.webhookRepository.findOne({ where: { id: webhookId } });
    if (!webhook || !webhook.isActive) {
      throw new NotFoundException('Webhook not found or inactive');
    }

    const delivery = this.webhookDeliveryRepository.create({
      webhookId,
      event,
      payload,
      status: 'pending',
      attempt: 1,
    });
    return this.webhookDeliveryRepository.save(delivery);
  }

  async retryWebhookDelivery(deliveryId: string): Promise<SaaSWebhookDelivery> {
    const delivery = await this.webhookDeliveryRepository.findOne({ where: { id: deliveryId }, relations: ['webhook'] });
    if (!delivery) throw new NotFoundException('Delivery not found');

    delivery.status = 'retrying';
    delivery.attempt += 1;
    delivery.nextRetryAt = new Date(Date.now() + Math.min(1000 * Math.pow(2, delivery.attempt), 300000));
    return this.webhookDeliveryRepository.save(delivery);
  }

  // ==================== API Keys ====================

  async createApiKey(
    tenantId: string,
    createApiKeyDto: CreateSaaSApiKeyDto,
  ): Promise<{ apiKey: SaaSApiKey; plainKey: string }> {
    const tenant = await this.findTenantById(tenantId);
    const plainKey = `sk_${tenant.subdomain || tenant.id.slice(0, 8)}_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = plainKey.slice(0, 20);
    const keyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
    const lastFourChars = plainKey.slice(-4);

    const apiKey = this.apiKeyRepository.create({
      ...createApiKeyDto,
      tenantId,
      keyPrefix,
      keyHash,
      lastFourChars,
    });
    await this.apiKeyRepository.save(apiKey);

    return { apiKey, plainKey };
  }

  async findApiKeys(tenantId: string): Promise<SaaSApiKey[]> {
    return this.apiKeyRepository.find({ where: { tenantId } });
  }

  async validateApiKey(keyPrefix: string, keyHash: string): Promise<SaaSApiKey | null> {
    const apiKey = await this.apiKeyRepository.findOne({ 
      where: { keyPrefix, keyHash, isActive: true },
      relations: ['tenant'],
    });
    
    if (apiKey && apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return null;
    }
    
    return apiKey;
  }

  async revokeApiKey(tenantId: string, apiKeyId: string): Promise<void> {
    const apiKey = await this.apiKeyRepository.findOne({ where: { id: apiKeyId, tenantId } });
    if (!apiKey) throw new NotFoundException('API key not found');
    
    apiKey.isActive = false;
    await this.apiKeyRepository.save(apiKey);
  }

  // ==================== Invoicing ====================

  async generateInvoice(
    tenantId: string,
    subscriptionId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<SaaSInvoice> {
    const tenant = await this.findTenantById(tenantId);
    const subscription = await this.subscriptionRepository.findOne({ 
      where: { id: subscriptionId }, 
      relations: ['plan'] 
    });
    
    if (!subscription) throw new NotFoundException('Subscription not found');

    const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    // Calculate line items
    const lineItems = [
      {
        description: `${subscription.plan.name} Plan (${subscription.billingInterval})`,
        quantity: subscription.quantity,
        unitPrice: subscription.price,
        total: subscription.price * subscription.quantity,
      },
    ];

    // Add usage-based charges
    const usageMetrics = await this.usageRepository.find({ where: { subscriptionId, periodStart, periodEnd } });
    for (const usage of usageMetrics) {
      const pricing = subscription.plan.usagePricing?.[usage.metric];
      if (pricing) {
        const unitPrice = pricing.pricePerUnit || 0;
        lineItems.push({
          description: `Usage: ${usage.metric}`,
          quantity: usage.quantity,
          unitPrice,
          total: usage.quantity * unitPrice,
        });
      }
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
    const tax = subtotal * 0.1; // 10% tax example
    const total = subtotal + tax;

    const invoice = this.invoiceRepository.create({
      tenantId,
      subscriptionId,
      invoiceNumber,
      status: 'open',
      subtotal,
      tax,
      total,
      currency: subscription.currency,
      periodStart,
      periodEnd,
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      lineItems,
    });

    return this.invoiceRepository.save(invoice);
  }

  async findInvoices(
    tenantId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: SaaSInvoice[]; total: number }> {
    const query = this.invoiceRepository
      .createQueryBuilder('invoice')
      .where('invoice.tenantId = :tenantId', { tenantId });

    if (filters.status) {
      query.andWhere('invoice.status = :status', { status: filters.status });
    }

    query.orderBy('invoice.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }
}